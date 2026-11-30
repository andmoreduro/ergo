use std::collections::HashMap;

use super::references::typst_reference_label;
use crate::document_source_builder::escape_typst_markup;

/// Typst `attribution:` argument for `#quote(...)`, from free text or a bibliography entry.
pub(crate) fn format_quote_attribution_param(
    text: Option<&str>,
    reference_id: Option<&str>,
    bibliography_keys: &HashMap<String, String>,
) -> Option<String> {
    if let Some(ref_id) = reference_id.filter(|id| !id.is_empty()) {
        return Some(typst_quote_attribution_reference(ref_id, bibliography_keys));
    }
    if let Some(raw) = text.filter(|value| !value.trim().is_empty()) {
        return Some(format!("[{}]", escape_typst_markup(raw.trim())));
    }
    None
}

/// Bibliography attribution is the entry's label, which the template cites; not
/// an inline citation.
pub(crate) fn typst_quote_attribution_reference(
    reference_id: &str,
    bibliography_keys: &HashMap<String, String>,
) -> String {
    typst_reference_label(reference_id, bibliography_keys)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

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
        let keys = HashMap::from([(
            "ref-1".to_string(),
            "smith2020".to_string(),
        )]);
        assert_eq!(
            format_quote_attribution_param(None, Some("ref-1"), &keys),
            Some(r#"label("smith2020")"#.to_string())
        );
    }

    #[test]
    fn reference_label_falls_back_to_element_label() {
        assert_eq!(
            typst_quote_attribution_reference("ref-uuid", &HashMap::new()),
            r#"label("ergo-ref-uuid")"#
        );
    }

    #[test]
    fn reference_takes_precedence_over_text() {
        let keys = HashMap::from([(
            "ref-1".to_string(),
            "smith2020".to_string(),
        )]);
        assert_eq!(
            format_quote_attribution_param(
                Some("(ignored)"),
                Some("ref-1"),
                &keys,
            ),
            Some(r#"label("smith2020")"#.to_string())
        );
    }
}
