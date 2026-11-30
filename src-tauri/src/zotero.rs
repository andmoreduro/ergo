//! Bibliography lookup in the library of the Zotero desktop application running on
//! this computer, through Zotero's local API (`http://127.0.0.1:23119/api/`).
//!
//! Zotero serves the API only while it is open, and only once the user turns on
//! Settings › Advanced › "Allow other applications on this computer to communicate
//! with Zotero"; until then it answers 403. Reads need no key, and Érgo only reads:
//! it searches the library and asks Zotero to export the chosen item as BibLaTeX.
//! An identifier or a web page that is not in the library cannot be resolved this
//! way; the item is added in Zotero first.

use std::time::Duration;

use ergo_core::core_errors::ErgoError;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The local user's library; `0` stands for whoever is logged in to Zotero.
const LOCAL_LIBRARY: &str = "http://127.0.0.1:23119/api/users/0";
const LOOKUP_TIMEOUT: Duration = Duration::from_secs(10);
const PROBE_TIMEOUT: Duration = Duration::from_secs(1);
/// Most matches offered for one query.
const MAX_CANDIDATES: usize = 25;
/// Zotero's quick-search modes, narrowest first: titles, creators and years, then
/// every field, which is where a DOI or an ISBN is found.
const SEARCH_MODES: [&str; 2] = ["titleCreatorYear", "everything"];
/// Library entries that are not bibliographic items.
const NON_BIBLIOGRAPHIC_ITEM_TYPES: [&str; 3] = ["attachment", "note", "annotation"];

/// Whether Érgo can read the Zotero library right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum ZoteroStatus {
    /// Zotero answers and serves its library.
    Ready,
    /// Zotero is open, but its option to talk to other applications is off.
    AccessDisabled,
    /// Zotero answers, but not with a local API (a version that predates it).
    Unsupported,
    /// Nothing answers on Zotero's port: it is closed or not installed.
    NotRunning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct LookupCandidate {
    /// Zotero item key.
    pub key: String,
    /// Creators, year and title, to tell the matches apart.
    pub title: String,
}

/// Result of a bibliography lookup, discriminated for user-facing messages.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[ts(export)]
pub enum BibliographyLookupOutcome {
    Found { biblatex: String },
    /// Several library items match; the user picks one and its key is exported.
    Ambiguous { candidates: Vec<LookupCandidate> },
    NotFound,
    /// The Zotero search is turned off in Érgo's settings.
    Disabled,
    ZoteroNotRunning,
    ZoteroAccessDisabled,
    Failed { message: String },
}

#[derive(Deserialize)]
struct LibraryItem {
    key: String,
    #[serde(default)]
    data: LibraryItemData,
    #[serde(default)]
    meta: LibraryItemMeta,
}

#[derive(Deserialize, Default)]
struct LibraryItemData {
    #[serde(default, rename = "itemType")]
    item_type: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    creators: Vec<LibraryCreator>,
    #[serde(default)]
    date: String,
}

#[derive(Deserialize, Default)]
struct LibraryItemMeta {
    #[serde(default, rename = "parsedDate")]
    parsed_date: String,
}

#[derive(Deserialize)]
struct LibraryCreator {
    #[serde(default, rename = "lastName")]
    last_name: String,
    /// Single-field creators (institutions) have no first and last name.
    #[serde(default)]
    name: String,
}

/// `Haug, Mädje (2022). Title`: enough to tell two matches apart in a list.
fn candidate_label(item: &LibraryItemData, meta: &LibraryItemMeta) -> String {
    let names: Vec<&str> = item
        .creators
        .iter()
        .map(|creator| {
            if creator.last_name.trim().is_empty() {
                creator.name.trim()
            } else {
                creator.last_name.trim()
            }
        })
        .filter(|name| !name.is_empty())
        .collect();
    let creators = match names.as_slice() {
        [] => String::new(),
        [one] => (*one).to_string(),
        [one, two] => format!("{one}, {two}"),
        [one, ..] => format!("{one} et al."),
    };
    // `parsedDate` is `YYYY[-MM[-DD]]`; the free-form `date` may be anything.
    let year: String = meta.parsed_date.chars().take(4).collect();
    let year = if year.len() == 4 && year.chars().all(|c| c.is_ascii_digit()) {
        year
    } else {
        item.date.trim().to_string()
    };

    let mut label = creators;
    if !year.is_empty() {
        if !label.is_empty() {
            label.push(' ');
        }
        label.push_str(&format!("({year})"));
    }
    let title = item.title.trim();
    if !title.is_empty() {
        if !label.is_empty() {
            label.push_str(". ");
        }
        label.push_str(title);
    }
    label
}

fn http_failure_message(status: u16, body: &str) -> String {
    let detail = body.trim();
    if detail.is_empty() {
        format!("Zotero returned HTTP {status}")
    } else {
        format!("Zotero returned HTTP {status}: {detail}")
    }
}

/// Maps the response to a library search to the matching bibliographic items, or
/// to the outcome that ends the lookup.
pub(crate) fn search_outcome(
    status: u16,
    body: &str,
) -> Result<Vec<LookupCandidate>, BibliographyLookupOutcome> {
    match status {
        200 => {}
        403 => return Err(BibliographyLookupOutcome::ZoteroAccessDisabled),
        _ => {
            return Err(BibliographyLookupOutcome::Failed {
                message: http_failure_message(status, body),
            })
        }
    }

    let items: Vec<LibraryItem> =
        serde_json::from_str(body).map_err(|error| BibliographyLookupOutcome::Failed {
            message: format!("invalid Zotero response: {error}"),
        })?;

    Ok(items
        .into_iter()
        .filter(|item| !NON_BIBLIOGRAPHIC_ITEM_TYPES.contains(&item.data.item_type.as_str()))
        .map(|item| LookupCandidate {
            title: candidate_label(&item.data, &item.meta),
            key: item.key,
        })
        .collect())
}

/// Maps the response to a BibLaTeX export to the final outcome. Zotero answers an
/// unknown key with an empty body.
pub(crate) fn export_outcome(status: u16, body: &str) -> BibliographyLookupOutcome {
    match status {
        200 => {}
        403 => return BibliographyLookupOutcome::ZoteroAccessDisabled,
        _ => {
            return BibliographyLookupOutcome::Failed {
                message: http_failure_message(status, body),
            }
        }
    }

    let biblatex = body.trim();
    if biblatex.is_empty() {
        BibliographyLookupOutcome::NotFound
    } else {
        BibliographyLookupOutcome::Found {
            biblatex: biblatex.to_string(),
        }
    }
}

/// Zotero item keys are short runs of ASCII letters and digits. Anything else is
/// not a key, and must not reach the request URL.
pub(crate) fn is_item_key(key: &str) -> bool {
    !key.is_empty() && key.len() <= 16 && key.chars().all(|c| c.is_ascii_alphanumeric())
}

fn error_chain_message(error: &dyn std::error::Error) -> String {
    let mut message = error.to_string();
    let mut source = error.source();
    while let Some(cause) = source {
        message.push_str(": ");
        message.push_str(&cause.to_string());
        source = cause.source();
    }
    message
}

fn failed(error: &dyn std::error::Error) -> BibliographyLookupOutcome {
    BibliographyLookupOutcome::Failed {
        message: error_chain_message(error),
    }
}

/// Zotero listens on the loopback interface, so a system proxy never applies.
fn local_client(timeout: Duration) -> Result<reqwest::blocking::Client, reqwest::Error> {
    reqwest::blocking::Client::builder()
        .no_proxy()
        .connect_timeout(timeout)
        .timeout(timeout)
        .build()
}

fn read_response(
    result: Result<reqwest::blocking::Response, reqwest::Error>,
) -> Result<(u16, String), BibliographyLookupOutcome> {
    let response = result.map_err(|error| {
        if error.is_connect() {
            BibliographyLookupOutcome::ZoteroNotRunning
        } else {
            failed(&error)
        }
    })?;
    let status = response.status().as_u16();
    let body = response.text().map_err(|error| failed(&error))?;
    Ok((status, body))
}

fn library_url(path: &str, params: &[(&str, &str)]) -> Result<reqwest::Url, BibliographyLookupOutcome> {
    reqwest::Url::parse_with_params(&format!("{LOCAL_LIBRARY}/{path}"), params)
        .map_err(|error| failed(&error))
}

fn search(
    client: &reqwest::blocking::Client,
    query: &str,
    mode: &str,
) -> Result<Vec<LookupCandidate>, BibliographyLookupOutcome> {
    let limit = MAX_CANDIDATES.to_string();
    // Top-level items only: child notes and attachments would match on their own.
    let url = library_url(
        "items/top",
        &[("q", query), ("qmode", mode), ("limit", limit.as_str())],
    )?;
    let (status, body) = read_response(client.get(url).send())?;
    search_outcome(status, &body)
}

fn export(client: &reqwest::blocking::Client, key: &str) -> BibliographyLookupOutcome {
    if !is_item_key(key) {
        return BibliographyLookupOutcome::NotFound;
    }
    let url = match library_url("items", &[("itemKey", key), ("format", "biblatex")]) {
        Ok(url) => url,
        Err(outcome) => return outcome,
    };
    match read_response(client.get(url).send()) {
        Ok((status, body)) => export_outcome(status, &body),
        Err(outcome) => outcome,
    }
}

/// Searches the Zotero library. One match is exported as BibLaTeX right away;
/// several are returned for the user to choose from.
pub fn lookup(enabled: bool, query: &str) -> BibliographyLookupOutcome {
    if !enabled {
        return BibliographyLookupOutcome::Disabled;
    }

    let query = query.trim();
    if query.is_empty() {
        return BibliographyLookupOutcome::NotFound;
    }

    let client = match local_client(LOOKUP_TIMEOUT) {
        Ok(client) => client,
        Err(error) => return failed(&error),
    };

    for mode in SEARCH_MODES {
        let mut candidates = match search(&client, query, mode) {
            Ok(candidates) => candidates,
            Err(outcome) => return outcome,
        };
        match candidates.len() {
            0 => continue,
            1 => return export(&client, &candidates.remove(0).key),
            _ => return BibliographyLookupOutcome::Ambiguous { candidates },
        }
    }

    BibliographyLookupOutcome::NotFound
}

/// Exports the library item the user picked among several matches.
pub fn select_candidate(enabled: bool, key: &str) -> BibliographyLookupOutcome {
    if !enabled {
        return BibliographyLookupOutcome::Disabled;
    }

    match local_client(LOOKUP_TIMEOUT) {
        Ok(client) => export(&client, key),
        Err(error) => failed(&error),
    }
}

/// Probes the local API with the cheapest read it offers.
pub fn status() -> ZoteroStatus {
    let Ok(client) = local_client(PROBE_TIMEOUT) else {
        return ZoteroStatus::NotRunning;
    };
    let url = format!("{LOCAL_LIBRARY}/items/top?limit=1");
    match client.get(url).send() {
        Ok(response) if response.status().is_success() => ZoteroStatus::Ready,
        Ok(response) if response.status().as_u16() == 403 => ZoteroStatus::AccessDisabled,
        Ok(_) => ZoteroStatus::Unsupported,
        Err(_) => ZoteroStatus::NotRunning,
    }
}

#[tauri::command]
pub async fn get_zotero_status() -> Result<ZoteroStatus, ErgoError> {
    crate::ipc::blocking(|| Ok(status())).await
}

#[tauri::command]
pub async fn lookup_bibliography_metadata(
    app: tauri::AppHandle,
    query: String,
) -> Result<BibliographyLookupOutcome, ErgoError> {
    crate::ipc::blocking(move || {
        let enabled = crate::settings::zotero_enabled(&app)?;
        Ok(lookup(enabled, &query))
    })
    .await
}

#[tauri::command]
pub async fn select_bibliography_lookup_candidate(
    app: tauri::AppHandle,
    key: String,
) -> Result<BibliographyLookupOutcome, ErgoError> {
    crate::ipc::blocking(move || {
        let enabled = crate::settings::zotero_enabled(&app)?;
        Ok(select_candidate(enabled, &key))
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(key: &str, item_type: &str, title: &str, creators: &str, parsed_date: &str) -> String {
        format!(
            r#"{{"key":"{key}","data":{{"itemType":"{item_type}","title":"{title}","creators":{creators},"date":"{parsed_date}"}},"meta":{{"parsedDate":"{parsed_date}"}}}}"#
        )
    }

    #[test]
    fn search_lists_bibliographic_items_with_a_label_that_tells_them_apart() {
        let body = format!(
            "[{},{},{},{}]",
            item(
                "AAAA1111",
                "journalArticle",
                "First paper",
                r#"[{"lastName":"Haug","firstName":"Martin"},{"lastName":"Mädje","firstName":"Laurenz"}]"#,
                "2022-03-01",
            ),
            item(
                "BBBB2222",
                "report",
                "Annual report",
                r#"[{"name":"World Health Organization"}]"#,
                "",
            ),
            item(
                "CCCC3333",
                "book",
                "Handbook",
                r#"[{"lastName":"One"},{"lastName":"Two"},{"lastName":"Three"}]"#,
                "1984",
            ),
            item("DDDD4444", "note", "A note that matched", "[]", ""),
        );

        assert_eq!(
            search_outcome(200, &body),
            Ok(vec![
                LookupCandidate {
                    key: "AAAA1111".to_string(),
                    title: "Haug, Mädje (2022). First paper".to_string(),
                },
                LookupCandidate {
                    key: "BBBB2222".to_string(),
                    title: "World Health Organization. Annual report".to_string(),
                },
                LookupCandidate {
                    key: "CCCC3333".to_string(),
                    title: "One et al. (1984). Handbook".to_string(),
                },
            ])
        );
    }

    #[test]
    fn search_reports_why_the_library_could_not_be_read() {
        assert_eq!(search_outcome(200, "[]"), Ok(Vec::new()));
        assert_eq!(
            search_outcome(403, "Local API is not enabled"),
            Err(BibliographyLookupOutcome::ZoteroAccessDisabled)
        );
        assert!(matches!(
            search_outcome(404, "No endpoint found"),
            Err(BibliographyLookupOutcome::Failed { message }) if message.contains("404")
        ));
        assert!(matches!(
            search_outcome(200, "<html>"),
            Err(BibliographyLookupOutcome::Failed { .. })
        ));
    }

    #[test]
    fn export_returns_the_entry_or_says_there_is_none() {
        assert_eq!(
            export_outcome(200, "\n@article{key,\n\ttitle = {T},\n}\n"),
            BibliographyLookupOutcome::Found {
                biblatex: "@article{key,\n\ttitle = {T},\n}".to_string(),
            }
        );
        // An unknown key is a 200 with nothing in it.
        assert_eq!(export_outcome(200, "\n\n"), BibliographyLookupOutcome::NotFound);
        assert_eq!(
            export_outcome(403, "Local API is not enabled"),
            BibliographyLookupOutcome::ZoteroAccessDisabled
        );
    }

    #[test]
    fn only_item_keys_reach_the_export_url() {
        assert!(is_item_key("Q383AJJV"));
        assert!(!is_item_key(""));
        assert!(!is_item_key("Q383AJJV&format=json"));
        assert!(!is_item_key("../settings"));
    }

    #[test]
    fn a_lookup_does_nothing_while_the_search_is_turned_off() {
        assert_eq!(lookup(false, "haug"), BibliographyLookupOutcome::Disabled);
        assert_eq!(
            select_candidate(false, "Q383AJJV"),
            BibliographyLookupOutcome::Disabled
        );
    }
}
