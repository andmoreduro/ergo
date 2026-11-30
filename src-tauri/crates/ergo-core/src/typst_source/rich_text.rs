use std::collections::HashMap;

use crate::ast::{EquationSyntax, RichText};
use crate::document_source_builder::{escape_typst_markup, SourceBuilder};
use crate::quote_policy::{count_words, QuotePolicySpec};

use super::escape_typst_string;
use super::quote_attribution;
use super::references::typst_reference_marker;

pub(crate) fn normalize_math_source(value: &str) -> String {
    value.trim().trim_matches('$').trim().to_string()
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum RichTextEmphasis {
    Full,
    /// Headings are already rendered in bold by Typst; skip weight emphasis delimiters.
    NoWeight,
}

pub(crate) fn push_rich_text_field(
    builder: &mut SourceBuilder,
    element_id: &str,
    field_id: &str,
    content: &[RichText],
    bibliography_keys: &HashMap<String, String>,
) {
    push_rich_text_field_with_emphasis(
        builder,
        element_id,
        field_id,
        content,
        bibliography_keys,
        RichTextEmphasis::Full,
    );
}

pub(crate) fn push_rich_text_field_with_emphasis(
    builder: &mut SourceBuilder,
    element_id: &str,
    field_id: &str,
    content: &[RichText],
    bibliography_keys: &HashMap<String, String>,
    emphasis: RichTextEmphasis,
) {
    let mut field_utf16_offset = 0;
    push_rich_text_spans(
        builder,
        element_id,
        field_id,
        content,
        bibliography_keys,
        emphasis,
        &mut field_utf16_offset,
    );
}

fn utf16_len(text: &str) -> usize {
    text.chars().map(char::len_utf16).sum()
}

/// `#quote(block: …, attribution: …)[text]` for a quotation span, without the
/// `;` an inline call ends with.
fn quote_call(span: &RichText, block: bool, bibliography_keys: &HashMap<String, String>) -> String {
    let mut call = format!("#quote(block: {block}");
    if let Some(attribution) = quote_attribution::format_quote_attribution_param(
        span.quote_attribution_text.as_deref(),
        span.quote_attribution_reference_id.as_deref(),
        bibliography_keys,
    ) {
        call.push_str(&format!(", attribution: {attribution}"));
    }
    call.push_str(&format!(")[{}]", escape_typst_markup(span.text.trim())));
    call
}

/// Whether the template's policy makes this span a block quotation (APA: forty
/// words or more).
fn is_block_quote(span: &RichText, policy: Option<&QuotePolicySpec>) -> bool {
    span.kind.as_deref() == Some("quote")
        && policy.is_some_and(|policy| policy.should_emit_as_block(count_words(&span.text)))
}

/// Generates the text of a paragraph element, wrapped and labelled.
///
/// A quotation the template's policy makes a block cannot sit inside the
/// paragraph: Typst drops a block that occurs in one. It ends the paragraph,
/// stands on its own and the text after it goes on in a paragraph of its own, so
/// one element becomes a run of `#par([…])` and `#quote(block: true, …)[…]`
/// pieces. The label goes on the last one. Pieces without text are left out; an
/// empty `#par([])` would still take a line.
pub(crate) fn push_paragraph(
    builder: &mut SourceBuilder,
    element_id: &str,
    field_id: &str,
    content: &[RichText],
    bibliography_keys: &HashMap<String, String>,
    quote_policy: Option<&QuotePolicySpec>,
    label: &str,
) {
    let mut pieces: Vec<SourceBuilder> = Vec::new();
    let mut field_utf16_offset = 0;

    let push_text_run = |run: &[RichText], offset: &mut usize, pieces: &mut Vec<SourceBuilder>| {
        let mut text = SourceBuilder::default();
        push_rich_text_spans(
            &mut text,
            element_id,
            field_id,
            run,
            bibliography_keys,
            RichTextEmphasis::Full,
            offset,
        );
        if !text.source.trim().is_empty() {
            let mut piece = SourceBuilder::default();
            piece.push_literal("#par([");
            piece.push_builder(text);
            piece.push_literal("])");
            pieces.push(piece);
        }
    };

    let mut run_start = 0;
    for (index, span) in content.iter().enumerate() {
        if !is_block_quote(span, quote_policy) {
            continue;
        }
        push_text_run(&content[run_start..index], &mut field_utf16_offset, &mut pieces);
        let mut quote = SourceBuilder::default();
        quote.push_generated_field_marker(
            element_id,
            field_id,
            &quote_call(span, true, bibliography_keys),
            field_utf16_offset,
        );
        field_utf16_offset += utf16_len(&span.text);
        pieces.push(quote);
        run_start = index + 1;
    }
    push_text_run(&content[run_start..], &mut field_utf16_offset, &mut pieces);

    let last = pieces.len().saturating_sub(1);
    for (index, piece) in pieces.into_iter().enumerate() {
        builder.push_builder(piece);
        if index == last {
            builder.push_literal(&format!(" <{label}>"));
        }
        builder.push_literal("\n\n");
    }
}

/// Emits `content` as inline markup. `field_utf16_offset` is where these spans
/// start inside the field, and is advanced past them.
fn push_rich_text_spans(
    builder: &mut SourceBuilder,
    element_id: &str,
    field_id: &str,
    content: &[RichText],
    bibliography_keys: &HashMap<String, String>,
    emphasis: RichTextEmphasis,
    field_utf16_offset: &mut usize,
) {
    for span in content {
        if span.kind.as_deref() == Some("reference") {
            if let Some(reference_id) = span.reference_id.as_deref() {
                builder.push_generated_field_marker(
                    element_id,
                    field_id,
                    &typst_reference_marker(reference_id, bibliography_keys),
                    *field_utf16_offset,
                );
            }
            continue;
        }

        if span.kind.as_deref() == Some("inlineEquation") {
            if let Some(equation_source) = span.equation_source.as_deref() {
                let source = normalize_math_source(equation_source);
                if !source.is_empty() {
                    // The trailing `;` ends the embedded expression: without it, text
                    // typed right after the equation (`(`, `.word`) would be parsed as a
                    // call or field access on it.
                    let generated = match span.equation_syntax {
                        EquationSyntax::Latex => {
                            builder.mark_latex_math();
                            format!("#mi(\"{}\");", escape_typst_string(&source))
                        }
                        EquationSyntax::Typst => {
                            format!("#math.equation(block: false, ${source}$);")
                        }
                    };
                    builder.push_generated_field_marker(
                        element_id,
                        field_id,
                        &generated,
                        *field_utf16_offset,
                    );
                }
                *field_utf16_offset += utf16_len(equation_source);
            }
            continue;
        }

        if span.kind.as_deref() == Some("quote") {
            if !span.text.trim().is_empty() {
                // The trailing `;` ends the embedded call, like the other embeds.
                builder.push_generated_field_marker(
                    element_id,
                    field_id,
                    &format!("{};", quote_call(span, false, bibliography_keys)),
                    *field_utf16_offset,
                );
            }
            *field_utf16_offset += utf16_len(&span.text);
            continue;
        }

        let bold = emphasis == RichTextEmphasis::Full && span.bold.unwrap_or(false);
        let italic = emphasis == RichTextEmphasis::Full && span.italic.unwrap_or(false);
        let underline = span.underline.unwrap_or(false);

        if underline {
            builder.push_literal("#underline[");
        }
        if bold {
            builder.push_literal("#strong[");
        }
        if italic {
            builder.push_literal("#emph[");
        }
        push_escaped_text_with_linebreaks(
            builder,
            element_id,
            field_id,
            &span.text,
            field_utf16_offset,
        );
        if italic {
            builder.push_literal("]");
        }
        if bold {
            builder.push_literal("]");
        }
        if underline {
            builder.push_literal("]");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document_source_builder::SourceBuilder;
    use crate::ast::{EquationSyntax, RichText};

    fn render_spans(content: &[RichText]) -> String {
        let mut builder = SourceBuilder::default();
        push_rich_text_field(
            &mut builder,
            "el-1",
            "el-1:text",
            content,
            &HashMap::new(),
        );
        builder.source
    }

    fn text(value: &str) -> RichText {
        RichText {
            text: value.to_string(),
            ..Default::default()
        }
    }

    fn quotation(words: usize) -> RichText {
        RichText {
            text: vec!["palabra"; words].join(" "),
            kind: Some("quote".to_string()),
            quote_attribution_text: Some("(Autor, 2020, p. 5)".to_string()),
            ..Default::default()
        }
    }

    fn render_paragraph(content: &[RichText], policy: Option<&QuotePolicySpec>) -> SourceBuilder {
        let mut builder = SourceBuilder::default();
        push_paragraph(
            &mut builder,
            "p-1",
            "p-1:text",
            content,
            &HashMap::new(),
            policy,
            "ergo-p-1",
        );
        builder
    }

    /// Typst drops a block that occurs inside a paragraph, so a quotation the
    /// policy makes a block is generated between paragraph pieces, never in one.
    #[test]
    fn long_quotation_stands_between_the_pieces_of_its_paragraph() {
        let policy = QuotePolicySpec::ThresholdWords(40);
        let long = quotation(40);
        let words = long.text.clone();
        let attribution = "attribution: [(Autor, 2020, p. 5)]";

        let split = render_paragraph(
            &[text("Antes "), long.clone(), text(" después.")],
            Some(&policy),
        );
        assert_eq!(
            split.source,
            format!(
                "#par([Antes ])\n\n#quote(block: true, {attribution})[{words}]\n\n#par([ después.]) <ergo-p-1>\n\n"
            )
        );

        // Text positions keep counting through the quotation.
        let ranges = split.into_absolute_field_ranges("section", "elements/p-1.typ", 0);
        let marker = ranges
            .iter()
            .position(|entry| entry.segments.is_empty())
            .expect("the quotation is mapped as one generated marker");
        assert_eq!(ranges[marker].fallback_caret_utf16_offset, Some("Antes ".len()));
        let after = ranges[marker + 1..]
            .iter()
            .flat_map(|entry| entry.segments.iter())
            .next()
            .expect("the text after the quotation is mapped");
        assert_eq!(after.field_utf16_start, "Antes ".len() + words.len());

        // A piece without text is left out: `#par([])` would take a line.
        assert_eq!(
            render_paragraph(&[long.clone(), text(" ")], Some(&policy)).source,
            format!("#quote(block: true, {attribution})[{words}] <ergo-p-1>\n\n")
        );
    }

    #[test]
    fn quotation_stays_in_the_paragraph_below_the_threshold_or_without_a_policy() {
        let policy = QuotePolicySpec::ThresholdWords(40);
        let short = quotation(39);
        let inline = format!(
            "#par([Antes #quote(block: false, attribution: [(Autor, 2020, p. 5)])[{}]; después.]) <ergo-p-1>\n\n",
            short.text
        );
        assert_eq!(
            render_paragraph(&[text("Antes "), short.clone(), text(" después.")], Some(&policy)).source,
            inline
        );

        let long = quotation(60);
        assert!(render_paragraph(&[text("Antes "), long, text(" después.")], None)
            .source
            .starts_with("#par([Antes #quote(block: false"));
    }

    #[test]
    fn rich_text_uses_function_syntax_for_emphasis() {
        let source = render_spans(&[
            RichText {
                text: "bold".into(),
                bold: Some(true),
                italic: None,
                underline: None,
                kind: None,
                reference_id: None,
                equation_source: None,
                equation_syntax: EquationSyntax::Typst,
                ..Default::default()
            },
            RichText {
                text: "mix".into(),
                bold: Some(true),
                italic: Some(true),
                underline: None,
                kind: None,
                reference_id: None,
                equation_source: None,
                equation_syntax: EquationSyntax::Typst,
                ..Default::default()
            },
            RichText {
                text: "_not a delimiter_".into(),
                bold: Some(true),
                italic: None,
                underline: None,
                kind: None,
                reference_id: None,
                equation_source: None,
                equation_syntax: EquationSyntax::Typst,
                ..Default::default()
            },
        ]);
        assert!(source.contains("#strong[bold]"));
        assert!(source.contains("#strong[#emph[mix]]"));
        assert!(source.contains("#strong[\\_not a delimiter\\_]"));
        assert!(!source.contains('*'));
    }

    #[test]
    fn rich_text_italic_and_underline_use_function_syntax() {
        let source = render_spans(&[RichText {
            text: "line".into(),
            bold: None,
            italic: Some(true),
            underline: Some(true),
            kind: None,
            reference_id: None,
            equation_source: None,
            equation_syntax: EquationSyntax::Typst,
            ..Default::default()
        }]);
        assert_eq!(source, "#underline[#emph[line]]");
    }

    #[test]
    fn rich_text_escapes_leading_equals_sign() {
        let source = render_spans(&[RichText {
            text: "= whatever".into(),
            bold: None,
            italic: None,
            underline: None,
            kind: None,
            reference_id: None,
            equation_source: None,
            equation_syntax: EquationSyntax::Typst,
            ..Default::default()
        }]);
        assert_eq!(source, "\\= whatever");
    }

    #[test]
    fn inline_quote_span_emits_non_block_quote() {
        let source = render_spans(&[RichText {
            text: "they said".into(),
            bold: None,
            italic: None,
            underline: None,
            kind: Some("quote".into()),
            reference_id: None,
            equation_source: None,
            equation_syntax: EquationSyntax::Typst,
            quote_attribution_text: None,
            quote_attribution_reference_id: None,
        }]);
        assert_eq!(source, "#quote(block: false)[they said];");
    }

    #[test]
    fn inline_quote_span_emits_text_attribution() {
        let source = render_spans(&[RichText {
            text: "they said".into(),
            bold: None,
            italic: None,
            underline: None,
            kind: Some("quote".into()),
            reference_id: None,
            equation_source: None,
            equation_syntax: EquationSyntax::Typst,
            quote_attribution_text: Some("(Smith, 2020, p. 4)".into()),
            quote_attribution_reference_id: None,
        }]);
        assert_eq!(
            source,
            "#quote(block: false, attribution: [(Smith, 2020, p. 4)])[they said];"
        );
    }

    #[test]
    fn inline_quote_text_and_attribution_are_escaped_as_markup() {
        let source = render_spans(&[RichText {
            text: "50% #off]".into(),
            kind: Some("quote".into()),
            quote_attribution_text: Some("@smith".into()),
            ..Default::default()
        }]);
        assert_eq!(
            source,
            "#quote(block: false, attribution: [\\@smith])[50\\% \\#off\\]];"
        );
    }

    /// Inline math is a complete embedded expression: `block` takes a boolean and the
    /// trailing `;` keeps following text (`(`, `.word`) from being parsed as a call.
    #[test]
    fn inline_equations_emit_terminated_inline_math() {
        let equation = |syntax| RichText {
            kind: Some("inlineEquation".into()),
            equation_source: Some("x^2".into()),
            equation_syntax: syntax,
            ..Default::default()
        };
        assert_eq!(
            render_spans(&[equation(EquationSyntax::Typst)]),
            "#math.equation(block: false, $x^2$);"
        );
        assert_eq!(render_spans(&[equation(EquationSyntax::Latex)]), "#mi(\"x^2\");");
    }
}

fn push_escaped_text_with_linebreaks(
    builder: &mut SourceBuilder,
    element_id: &str,
    field_id: &str,
    text: &str,
    field_utf16_offset: &mut usize,
) {
    let mut parts = text.split('\n').peekable();
    while let Some(part) = parts.next() {
        if !part.is_empty() {
            builder.push_escaped_field(element_id, field_id, part, *field_utf16_offset);
            *field_utf16_offset += part.chars().map(char::len_utf16).sum::<usize>();
        }
        if parts.peek().is_some() {
            builder.push_literal("#linebreak();");
            *field_utf16_offset += 1;
        }
    }
}
