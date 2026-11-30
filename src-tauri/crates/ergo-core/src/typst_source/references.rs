use std::collections::HashMap;

use crate::ast::ReferenceEntry;

use super::escape_typst_string;
use super::paths::label_for_id;

pub(crate) fn parse_biblatex_citation_key(biblatex: &str) -> Option<String> {
    let trimmed = biblatex.trim();
    let at = trimmed.find('@')?;
    let open = trimmed[at..].find('{')? + at;
    let after_open = &trimmed[open + 1..];
    let key_end = after_open
        .find(',')
        .unwrap_or_else(|| after_open.find('}').unwrap_or(after_open.len()));
    let key = after_open[..key_end].trim();
    if key.is_empty() {
        None
    } else {
        Some(key.to_string())
    }
}

/// Ensures Typst can parse minimal BibLaTeX entries such as `@book{key}`.
pub(crate) fn normalize_biblatex_entry(biblatex: &str) -> String {
    let trimmed = biblatex.trim();
    if trimmed.is_empty() {
        return String::new();
    }

    let Some(open) = trimmed.find('{') else {
        return trimmed.to_string();
    };
    let Some(close) = trimmed.rfind('}') else {
        return trimmed.to_string();
    };

    let body = trimmed[open + 1..close].trim();
    if body.is_empty() || body.contains(',') {
        return trimmed.to_string();
    }

    format!("{}{},\n}}", &trimmed[..=open], body)
}

pub(crate) fn generate_references_bib(references: &[ReferenceEntry]) -> String {
    if references.is_empty() {
        return String::new();
    }

    let mut source = references
        .iter()
        .map(|reference| normalize_biblatex_entry(reference.biblatex.trim()))
        .filter(|biblatex| !biblatex.is_empty())
        .collect::<Vec<_>>()
        .join("\n\n");

    if !source.ends_with('\n') {
        source.push('\n');
    }

    source
}

pub(crate) fn bibliography_citation_keys(references: &[ReferenceEntry]) -> HashMap<String, String> {
    references
        .iter()
        .filter_map(|reference| {
            let key = parse_biblatex_citation_key(&reference.biblatex)
                .filter(|key| !key.is_empty())
                .unwrap_or_else(|| reference.citation_key.clone());
            if key.is_empty() {
                None
            } else {
                Some((reference.id.clone(), key))
            }
        })
        .collect()
}

/// `label("…")` expression, for code context. Written as a call rather than the
/// `<…>` literal: a BibLaTeX key may hold characters the literal does not allow,
/// and the string form takes any of them.
fn label_expression(name: &str) -> String {
    format!("label(\"{}\")", escape_typst_string(name))
}

/// Label of a bibliography entry (its citation key), or `None` when the entry is
/// not in the bibliography.
pub(crate) fn typst_citation_label(
    reference_id: &str,
    bibliography_keys: &HashMap<String, String>,
) -> Option<String> {
    bibliography_keys
        .get(reference_id)
        .map(|key| label_expression(key))
}

/// Inline citation or cross-reference in markup: a call ending in `;`, not the
/// `@key` shorthand. The shorthand reads the letters, digits, `_`, `-`, `.` and
/// `:` typed right after it as part of the key, so a citation followed by text
/// without a space names a label that does not exist and the document stops
/// compiling.
///
/// A reference outlives its target: the element it points at can be deleted and
/// the bibliography entry removed while the reference stays in the text. Typst
/// refuses to compile a reference to a missing label, so anything that is not an
/// entry of the bibliography is looked up first and printed as `??` when the
/// document has no such label.
pub(crate) fn typst_reference_marker(
    reference_id: &str,
    bibliography_keys: &HashMap<String, String>,
) -> String {
    if let Some(citation) = typst_citation_label(reference_id, bibliography_keys) {
        return format!("#ref({citation});");
    }
    let target = label_expression(&label_for_id(reference_id));
    format!("#context if query({target}).len() > 0 {{ ref({target}) }} else [??];")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_biblatex_adds_comma_after_bare_key() {
        assert_eq!(
            normalize_biblatex_entry("@book{ref-1}"),
            "@book{ref-1,\n}"
        );
    }

    #[test]
    fn parse_biblatex_citation_key_reads_entry_key() {
        assert_eq!(
            parse_biblatex_citation_key("@article{smith2020, title = {Demo}}"),
            Some("smith2020".to_string())
        );
    }

    #[test]
    fn typst_reference_marker_uses_bibliography_citation_key() {
        let keys = HashMap::from([(
            "ref-1".to_string(),
            "smith2020".to_string(),
        )]);
        assert_eq!(
            typst_reference_marker("ref-1", &keys),
            r#"#ref(label("smith2020"));"#
        );
    }

    #[test]
    fn reference_labels_take_any_citation_key() {
        let keys = HashMap::from([("ref-1".to_string(), r#"smith/2020+"a""#.to_string())]);
        assert_eq!(
            typst_citation_label("ref-1", &keys),
            Some(r#"label("smith/2020+\"a\"")"#.to_string())
        );
    }

    #[test]
    fn reference_outside_the_bibliography_is_looked_up_before_it_is_referenced() {
        let marker = typst_reference_marker("fig-1", &HashMap::new());
        let target = format!(r#"label("{}")"#, label_for_id("fig-1"));
        assert_eq!(
            marker,
            format!("#context if query({target}).len() > 0 {{ ref({target}) }} else [??];")
        );
    }

    #[test]
    fn bibliography_keys_prefer_biblatex_entry_key() {
        let references = vec![ReferenceEntry {
            id: "ref-1".to_string(),
            citation_key: "ref-1".to_string(),
            biblatex: "@article{smith2020, title = {Demo}}".to_string(),
        }];
        let keys = bibliography_citation_keys(&references);
        assert_eq!(keys.get("ref-1"), Some(&"smith2020".to_string()));
    }
}
