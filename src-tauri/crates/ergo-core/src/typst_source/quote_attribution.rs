use std::collections::HashMap;

use super::references::typst_citation_label;
use crate::document_source_builder::escape_typst_markup;

/// Typst `attribution:` argument for `#quote(...)`: the label of a bibliography
/// entry, which the template cites, or free text. An entry that is no longer in
/// the bibliography gives no label: the template would cite a key that does not
/// exist.
pub(crate) fn format_quote_attribution_param(
    text: Option<&str>,
    reference_id: Option<&str>,
    bibliography_keys: &HashMap<String, String>,
) -> Option<String> {
    if let Some(citation) = reference_id
        .filter(|id| !id.is_empty())
        .and_then(|id| typst_citation_label(id, bibliography_keys))
    {
        return Some(citation);
    }
    if let Some(raw) = text.filter(|value| !value.trim().is_empty()) {
        return Some(format!("[{}]", escape_typst_markup(raw.trim())));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn keys() -> HashMap<String, String> {
        HashMap::from([("ref-1".to_string(), "smith2020".to_string())])
    }

    #[test]
    fn text_attribution_wraps_parenthetical_content() {
        assert_eq!(
            format_quote_attribution_param(
                Some("(Ervin et al., 2018, p. 470)"),
                None,
                &HashMap::new(),
            ),
            Some("[(Ervin et al., 2018, p. 470)]".to_string())
        );
    }

    #[test]
    fn reference_attribution_uses_citation_label() {
        assert_eq!(
            format_quote_attribution_param(None, Some("ref-1"), &keys()),
            Some(r#"label("smith2020")"#.to_string())
        );
    }

    #[test]
    fn reference_takes_precedence_over_text() {
        assert_eq!(
            format_quote_attribution_param(Some("(ignored)"), Some("ref-1"), &keys()),
            Some(r#"label("smith2020")"#.to_string())
        );
    }

    #[test]
    fn entry_missing_from_the_bibliography_is_not_cited() {
        assert_eq!(
            format_quote_attribution_param(None, Some("ref-gone"), &keys()),
            None
        );
        assert_eq!(
            format_quote_attribution_param(Some("(Smith, 2020)"), Some("ref-gone"), &keys()),
            Some("[(Smith, 2020)]".to_string())
        );
    }
}
