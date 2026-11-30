use crate::document_session_types::{FieldSourceMapEntry, FieldTextSegment};

#[derive(Clone, Debug)]
struct LocalFieldSourceMapEntry {
    element_id: String,
    field_id: String,
    byte_start: usize,
    byte_end: usize,
    segments: Vec<FieldTextSegment>,
    fallback_caret_utf16_offset: Option<usize>,
}

/// How a field's text is written into the Typst source around it.
#[derive(Clone, Copy, PartialEq, Eq)]
enum FieldEscape {
    /// Markup context (`[...]` content blocks, body text).
    Markup,
    /// Inside a string literal (`"..."`).
    String,
    /// Trusted source written verbatim (math).
    Raw,
}

#[derive(Default)]
pub(crate) struct SourceBuilder {
    pub(crate) source: String,
    field_ranges: Vec<LocalFieldSourceMapEntry>,
    uses_latex_math: bool,
}

impl SourceBuilder {
    pub(crate) fn push_literal(&mut self, value: &str) {
        self.source.push_str(value);
    }

    pub(crate) fn clear(&mut self) {
        self.source.clear();
        self.field_ranges.clear();
        self.uses_latex_math = false;
    }

    /// Record that the source calls the LaTeX math functions (`mi`, `mitex`), so the
    /// file that ends up holding it must import them.
    pub(crate) fn mark_latex_math(&mut self) {
        self.uses_latex_math = true;
    }

    pub(crate) fn uses_latex_math(&self) -> bool {
        self.uses_latex_math
    }

    /// Insert `value` before everything written so far, keeping field ranges aligned.
    pub(crate) fn prepend_literal(&mut self, value: &str) {
        let shift = value.len();
        self.source.insert_str(0, value);
        for entry in &mut self.field_ranges {
            entry.byte_start += shift;
            entry.byte_end += shift;
            for segment in &mut entry.segments {
                segment.source_byte_start += shift;
                segment.source_byte_end += shift;
            }
        }
    }

    pub(crate) fn push_builder(&mut self, mut other: SourceBuilder) {
        let base = self.source.len();
        self.uses_latex_math |= other.uses_latex_math;
        self.source.push_str(&other.source);
        for entry in &mut other.field_ranges {
            entry.byte_start += base;
            entry.byte_end += base;
            for segment in &mut entry.segments {
                segment.source_byte_start += base;
                segment.source_byte_end += base;
            }
        }
        self.field_ranges.extend(other.field_ranges);
    }

    pub(crate) fn push_escaped_field(
        &mut self,
        element_id: &str,
        field_id: &str,
        value: &str,
        field_utf16_start: usize,
    ) {
        self.push_field(element_id, field_id, value, field_utf16_start, FieldEscape::Markup);
    }

    /// Field text placed between the quotes of a Typst string literal. Markup
    /// escaping is wrong there: it leaves `"` live and prints its own backslashes.
    pub(crate) fn push_string_field(
        &mut self,
        element_id: &str,
        field_id: &str,
        value: &str,
        field_utf16_start: usize,
    ) {
        self.push_field(element_id, field_id, value, field_utf16_start, FieldEscape::String);
    }

    pub(crate) fn push_raw_field(
        &mut self,
        element_id: &str,
        field_id: &str,
        value: &str,
        field_utf16_start: usize,
    ) {
        self.push_field(element_id, field_id, value, field_utf16_start, FieldEscape::Raw);
    }

    pub(crate) fn push_generated_field_marker(
        &mut self,
        element_id: &str,
        field_id: &str,
        generated: &str,
        fallback_caret_utf16_offset: usize,
    ) {
        let byte_start = self.source.len();
        self.source.push_str(generated);
        let byte_end = self.source.len();
        self.field_ranges.push(LocalFieldSourceMapEntry {
            element_id: element_id.to_string(),
            field_id: field_id.to_string(),
            byte_start,
            byte_end,
            segments: Vec::new(),
            fallback_caret_utf16_offset: Some(fallback_caret_utf16_offset),
        });
    }

    pub(crate) fn push_escaped_generated_field_marker(
        &mut self,
        element_id: &str,
        field_id: &str,
        generated: &str,
        fallback_caret_utf16_offset: usize,
    ) {
        let mut escaped = String::new();
        let mut at_line_start = true;
        for character in generated.chars() {
            if should_escape_typst_text_character(character, at_line_start) {
                escaped.push('\\');
            }
            escaped.push(character);
            at_line_start = character == '\n';
        }
        self.push_generated_field_marker(
            element_id,
            field_id,
            &escaped,
            fallback_caret_utf16_offset,
        );
    }

    pub(crate) fn into_absolute_field_ranges(
        self,
        section_id: &str,
        file_path: &str,
        section_byte_start: usize,
    ) -> Vec<FieldSourceMapEntry> {
        self.field_ranges
            .into_iter()
            .map(|entry| FieldSourceMapEntry {
                element_id: entry.element_id,
                section_id: section_id.to_string(),
                field_id: entry.field_id,
                file_path: file_path.to_string(),
                byte_start: section_byte_start + entry.byte_start,
                byte_end: section_byte_start + entry.byte_end,
                segments: entry
                    .segments
                    .into_iter()
                    .map(|segment| FieldTextSegment {
                        source_byte_start: section_byte_start + segment.source_byte_start,
                        source_byte_end: section_byte_start + segment.source_byte_end,
                        field_utf16_start: segment.field_utf16_start,
                        field_utf16_end: segment.field_utf16_end,
                    })
                    .collect(),
                fallback_caret_utf16_offset: entry.fallback_caret_utf16_offset,
            })
            .collect()
    }

    fn push_field(
        &mut self,
        element_id: &str,
        field_id: &str,
        value: &str,
        field_utf16_start: usize,
        escape: FieldEscape,
    ) {
        let byte_start = self.source.len();
        let mut segments = Vec::new();
        let mut utf16_offset = field_utf16_start;
        let mut at_line_start = true;

        for character in value.chars() {
            let source_byte_start = self.source.len();
            let needs_backslash = match escape {
                FieldEscape::Markup => {
                    should_escape_typst_text_character(character, at_line_start)
                }
                FieldEscape::String => matches!(character, '\\' | '"'),
                FieldEscape::Raw => false,
            };
            if needs_backslash {
                self.source.push('\\');
            }
            self.source.push(character);
            at_line_start = character == '\n';
            let source_byte_end = self.source.len();
            let next_utf16_offset = utf16_offset + character.len_utf16();
            segments.push(FieldTextSegment {
                source_byte_start,
                source_byte_end,
                field_utf16_start: utf16_offset,
                field_utf16_end: next_utf16_offset,
            });
            utf16_offset = next_utf16_offset;
        }

        self.field_ranges.push(LocalFieldSourceMapEntry {
            element_id: element_id.to_string(),
            field_id: field_id.to_string(),
            byte_start,
            byte_end: self.source.len(),
            segments,
            fallback_caret_utf16_offset: Some(field_utf16_start),
        });
    }
}

fn should_escape_typst_text_character(character: char, at_line_start: bool) -> bool {
    if matches!(
        character,
        '\\' | '#' | '$' | '%' | '&' | '_' | '^' | '{' | '}' | '[' | ']'
            | '@' | '*' | '<' | '>' | '`' | '~'
    ) {
        return true;
    }

    at_line_start && matches!(character, '=' | '-' | '+' | '/' | ':')
}

/// Escape text placed verbatim into Typst markup (e.g. inside `[...]` content
/// blocks), applying the same character rule as escaped document fields.
pub(crate) fn escape_typst_markup(value: &str) -> String {
    let mut escaped = String::new();
    let mut at_line_start = true;
    for character in value.chars() {
        if should_escape_typst_text_character(character, at_line_start) {
            escaped.push('\\');
        }
        escaped.push(character);
        at_line_start = character == '\n';
    }
    escaped
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_typst_markup_characters() {
        assert!(should_escape_typst_text_character('#', false));
        assert!(should_escape_typst_text_character('@', false));
        assert!(!should_escape_typst_text_character('=', false));
        assert!(!should_escape_typst_text_character('-', false));
    }

    #[test]
    fn escapes_line_start_markup_characters() {
        assert!(should_escape_typst_text_character('=', true));
        assert!(should_escape_typst_text_character('-', true));
        assert!(should_escape_typst_text_character('+', true));
    }

    #[test]
    fn escape_typst_markup_escapes_active_characters_and_line_starts() {
        assert_eq!(escape_typst_markup("a #b @c"), "a \\#b \\@c");
        assert_eq!(escape_typst_markup("= heading"), "\\= heading");
        assert_eq!(escape_typst_markup("x = y\n- item"), "x = y\n\\- item");
    }

    #[test]
    fn push_escaped_field_escapes_leading_equals_sign() {
        let mut builder = SourceBuilder::default();
        builder.push_escaped_field("el-1", "el-1:text", "= not a heading", 0);
        assert_eq!(builder.source, "\\= not a heading");
    }

    #[test]
    fn push_escaped_field_preserves_midline_equals_sign() {
        let mut builder = SourceBuilder::default();
        builder.push_escaped_field("el-1", "el-1:text", "x = y", 0);
        assert_eq!(builder.source, "x = y");
    }

    #[test]
    fn push_escaped_field_escapes_equals_after_linebreak_segment() {
        let mut builder = SourceBuilder::default();
        builder.push_escaped_field("el-1", "el-1:text", "first line", 0);
        builder.push_literal("#linebreak()");
        builder.push_escaped_field("el-1", "el-1:text", "= second line", 11);
        assert_eq!(
            builder.source,
            "first line#linebreak()\\= second line"
        );
    }
}
