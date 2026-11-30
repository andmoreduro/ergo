use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};

use crate::ast::{DocumentElement, ListItem, RichText};

pub(crate) fn hash_source(source: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    source.hash(&mut hasher);
    hasher.finish()
}

/// Cache key of an element's generated fragment: everything the fragment is
/// generated from. That is the element's own content and, for each bibliography
/// entry it cites, the citation key the entry resolves to. A fragment whose
/// entry was removed, restored or given another key is generated again even
/// though the element itself did not change.
pub(crate) fn element_content_hash(
    element: &DocumentElement,
    bibliography_keys: &HashMap<String, String>,
) -> u64 {
    let mut hasher = DefaultHasher::new();
    hash_document_element(element, bibliography_keys, &mut hasher);
    hasher.finish()
}

fn hash_document_element(
    element: &DocumentElement,
    keys: &HashMap<String, String>,
    hasher: &mut impl Hasher,
) {
    std::mem::discriminant(element).hash(hasher);
    match element {
        DocumentElement::Heading(h) => {
            h.id.hash(hasher);
            h.level.hash(hasher);
            hash_rich_text_slice(&h.content, keys, hasher);
        }
        DocumentElement::Paragraph(p) => {
            p.id.hash(hasher);
            hash_rich_text_slice(&p.content, keys, hasher);
        }
        DocumentElement::Quote(q) => {
            q.id.hash(hasher);
            hash_rich_text_slice(&q.content, keys, hasher);
            q.attribution_text.hash(hasher);
            hash_reference(q.attribution_reference_id.as_deref(), keys, hasher);
        }
        DocumentElement::List(l) => {
            l.id.hash(hasher);
            for item in &l.items {
                hash_list_item(item, keys, hasher);
            }
        }
        DocumentElement::Enumeration(e) => {
            e.id.hash(hasher);
            for item in &e.items {
                hash_list_item(item, keys, hasher);
            }
        }
        DocumentElement::Equation(e) => {
            e.id.hash(hasher);
            e.latex_source.hash(hasher);
            e.is_block.hash(hasher);
            e.syntax.hash(hasher);
        }
        DocumentElement::Table(t) => {
            t.id.hash(hasher);
            t.rows.hash(hasher);
            t.cols.hash(hasher);
            t.cells.len().hash(hasher);
            for row in &t.cells {
                row.len().hash(hasher);
                for cell in row {
                    for element in &cell.elements {
                        hash_document_element(element, keys, hasher);
                    }
                    cell.row_span.hash(hasher);
                    cell.col_span.hash(hasher);
                }
            }
            t.column_sizes.hash(hasher);
            hash_json_map(&t.extra_fields, hasher);
        }
        DocumentElement::Figure(f) => {
            f.id.hash(hasher);
            f.asset_id.hash(hasher);
            hash_document_element(&f.content, keys, hasher);
            f.caption.hash(hasher);
            f.placement.hash(hasher);
            hash_json_map(&f.extra_fields, hasher);
        }
        DocumentElement::Diagram(d) => {
            d.id.hash(hasher);
            d.mermaid_source.hash(hasher);
            d.asset_id.hash(hasher);
            d.caption.hash(hasher);
            d.placement.hash(hasher);
            hash_json_map(&d.extra_fields, hasher);
        }
        DocumentElement::Custom(c) => {
            c.id.hash(hasher);
            c.element_type.hash(hasher);
            hash_json_map(&c.fields, hasher);
        }
        DocumentElement::AppendixBreak(marker) => {
            marker.id.hash(hasher);
        }
    }
}

fn hash_list_item(item: &ListItem, keys: &HashMap<String, String>, hasher: &mut impl Hasher) {
    hash_rich_text_slice(&item.content, keys, hasher);
    item.children.len().hash(hasher);
    for child in &item.children {
        hash_list_item(child, keys, hasher);
    }
}

fn hash_rich_text_slice(
    content: &[RichText],
    keys: &HashMap<String, String>,
    hasher: &mut impl Hasher,
) {
    content.len().hash(hasher);
    for rt in content {
        rt.text.hash(hasher);
        rt.bold.hash(hasher);
        rt.italic.hash(hasher);
        rt.underline.hash(hasher);
        rt.kind.hash(hasher);
        hash_reference(rt.reference_id.as_deref(), keys, hasher);
        rt.equation_source.hash(hasher);
        rt.equation_syntax.hash(hasher);
        rt.quote_attribution_text.hash(hasher);
        hash_reference(rt.quote_attribution_reference_id.as_deref(), keys, hasher);
    }
}

/// A reference and what it resolves to in the bibliography.
fn hash_reference(
    reference_id: Option<&str>,
    keys: &HashMap<String, String>,
    hasher: &mut impl Hasher,
) {
    reference_id.hash(hasher);
    reference_id.and_then(|id| keys.get(id)).hash(hasher);
}

fn hash_json_map(
    map: &std::collections::HashMap<String, serde_json::Value>,
    hasher: &mut impl Hasher,
) {
    map.len().hash(hasher);
    let mut keys: Vec<&String> = map.keys().collect();
    keys.sort();
    for key in keys {
        key.hash(hasher);
        hash_json_value(&map[key], hasher);
    }
}

fn hash_json_value(value: &serde_json::Value, hasher: &mut impl Hasher) {
    std::mem::discriminant(value).hash(hasher);
    match value {
        serde_json::Value::Null => {}
        serde_json::Value::Bool(b) => b.hash(hasher),
        serde_json::Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                0u8.hash(hasher);
                i.hash(hasher);
            } else if let Some(u) = n.as_u64() {
                1u8.hash(hasher);
                u.hash(hasher);
            } else if let Some(f) = n.as_f64() {
                2u8.hash(hasher);
                f.to_bits().hash(hasher);
            }
        }
        serde_json::Value::String(s) => s.hash(hasher),
        serde_json::Value::Array(arr) => {
            arr.len().hash(hasher);
            for item in arr {
                hash_json_value(item, hasher);
            }
        }
        serde_json::Value::Object(map) => {
            map.len().hash(hasher);
            for (k, v) in map {
                k.hash(hasher);
                hash_json_value(v, hasher);
            }
        }
    }
}
