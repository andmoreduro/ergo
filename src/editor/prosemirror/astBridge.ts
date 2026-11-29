import { Fragment, type Node as PMNode, type Schema } from "prosemirror-model";
import type { ContentSection } from "../../bindings/ContentSection";
import type { DocumentElement } from "../../bindings/DocumentElement";
import type { RichText } from "../../bindings/RichText";
import type { ListItem } from "../../bindings/ListItem";
import { createListItem, createRichText } from "../../state/ast/defaults";
import {
    quoteAttributionFromNodeAttrs,
    quoteElementFromQuoteNode,
    quoteNodeAttributionAttrs,
    richTextQuoteAttributionFields,
} from "../quoteAttribution";
import {
    APPENDIX_BREAK_NODE,
    ATOM_BLOCK_NODES,
    INLINE_EQUATION_NODE,
    INLINE_QUOTE_NODE,
    REFERENCE_NODE,
    type BodySchema,
} from "./schema";

const REFERENCE_KIND = "reference";
const INLINE_EQUATION_KIND = "inlineEquation";
const INLINE_QUOTE_KIND = "quote";

// ---------------------------------------------------------------------------
// Field-offset width — must match Rust `push_rich_text_field` accumulation
// (text → UTF-16 code units, reference → 0, inline equation → source length).
// JS string `.length` is UTF-16 code units, matching Rust `chars().len_utf16()`.
// ---------------------------------------------------------------------------

const spanWidth = (span: RichText): number => {
    if (span.kind === REFERENCE_KIND) {
        return 0;
    }
    if (span.kind === INLINE_EQUATION_KIND) {
        return (span.equation_source ?? "").length;
    }
    if (span.kind === INLINE_QUOTE_KIND) {
        return span.text.length;
    }
    return span.text.length;
};

/** Field-scoped UTF-16 length of a rich-text field, matching the source map. */
export const richTextFieldLength = (content: readonly RichText[]): number =>
    content.reduce((total, span) => total + spanWidth(span), 0);

const atomNodeWidth = (node: PMNode): number => {
    if (node.type.name === INLINE_EQUATION_NODE) {
        return (node.attrs.source ?? "").length;
    }
    if (node.type.name === INLINE_QUOTE_NODE) {
        return (node.attrs.source ?? "").length;
    }
    return 0; // reference (and any other inline atom) is zero width
};

// ---------------------------------------------------------------------------
// RichText[] ↔ ProseMirror inline fragment
// ---------------------------------------------------------------------------

type RichTextSchema = Pick<Schema, "text" | "nodes" | "marks">;

export const richTextToInlineNodes = (
    schema: RichTextSchema,
    content: readonly RichText[],
): PMNode[] => {
    const nodes: PMNode[] = [];
    for (const span of content) {
        if (span.kind === REFERENCE_KIND && span.reference_id) {
            nodes.push(
                schema.nodes.reference.create({
                    referenceId: span.reference_id,
                    label: span.text,
                }),
            );
            continue;
        }
        if (span.kind === INLINE_EQUATION_KIND) {
            nodes.push(
                schema.nodes.inlineEquation.create({
                    source: span.equation_source ?? span.text,
                    syntax: span.equation_syntax,
                    label: span.text,
                }),
            );
            continue;
        }
        if (span.kind === INLINE_QUOTE_KIND) {
            nodes.push(
                schema.nodes.inlineQuote.create({
                    source: span.text,
                    label: span.text,
                    attributionText: span.quote_attribution_text ?? "",
                    attributionReferenceId:
                        span.quote_attribution_reference_id ?? "",
                }),
            );
            continue;
        }
        if (span.text.length === 0) {
            continue;
        }
        const marks = [];
        if (span.bold) marks.push(schema.marks.strong.create());
        if (span.italic) marks.push(schema.marks.em.create());
        if (span.underline) marks.push(schema.marks.underline.create());
        nodes.push(schema.text(span.text, marks));
    }
    return nodes;
};

const textSpanFromNode = (node: PMNode): RichText => ({
    ...createRichText(node.text ?? ""),
    bold: node.marks.some((mark) => mark.type.name === "strong") ? true : null,
    italic: node.marks.some((mark) => mark.type.name === "em") ? true : null,
    underline: node.marks.some((mark) => mark.type.name === "underline") ? true : null,
});

const sameMarks = (a: RichText, b: RichText): boolean =>
    a.bold === b.bold && a.italic === b.italic && a.underline === b.underline;

const mergeAdjacentText = (spans: RichText[]): RichText[] => {
    const merged: RichText[] = [];
    for (const span of spans) {
        const previous = merged[merged.length - 1];
        const bothPlain = previous && !previous.kind && !span.kind;
        if (bothPlain && sameMarks(previous, span)) {
            merged[merged.length - 1] = { ...previous, text: previous.text + span.text };
            continue;
        }
        merged.push(span);
    }
    return merged;
};

const collectRichTextFromNode = (node: PMNode, spans: RichText[]): void => {
    if (node.type.name === REFERENCE_NODE) {
        spans.push({
            ...createRichText(node.attrs.label),
            kind: REFERENCE_KIND,
            reference_id: node.attrs.referenceId,
        });
        return;
    }
    if (node.type.name === INLINE_EQUATION_NODE) {
        spans.push({
            ...createRichText(node.attrs.label),
            kind: INLINE_EQUATION_KIND,
            equation_source: node.attrs.source,
            equation_syntax: node.attrs.syntax === "latex" ? "latex" : "typst",
        });
        return;
    }
    if (node.type.name === INLINE_QUOTE_NODE) {
        spans.push({
            ...createRichText(node.attrs.source ?? node.attrs.label ?? ""),
            kind: INLINE_QUOTE_KIND,
            ...richTextQuoteAttributionFields(
                quoteAttributionFromNodeAttrs(node.attrs),
            ),
        });
        return;
    }
    if (node.isText) {
        spans.push(textSpanFromNode(node));
        return;
    }
    if (node.type.name === "hard_break") {
        spans.push(createRichText("\n"));
        return;
    }
    if (node.childCount > 0) {
        node.forEach((child) => collectRichTextFromNode(child, spans));
    }
};

export const fragmentToRichText = (fragment: Fragment): RichText[] => {
    const spans: RichText[] = [];
    let first = true;
    fragment.forEach((node) => {
        if (!first && node.isBlock) {
            spans.push(createRichText("\n"));
        }
        first = false;
        collectRichTextFromNode(node, spans);
    });
    return mergeAdjacentText(spans);
};

// ---------------------------------------------------------------------------
// Field caret offset ↔ ProseMirror content position
//
// `posInContent` is the offset relative to the START of a field node's content
// (0 = before the first child). The returned value is the field-scoped UTF-16
// offset that the focus tuple / source map speaks. These are the functions the
// whole preview-sync contract rests on.
// ---------------------------------------------------------------------------

export const fieldCaretOffsetFromNode = (
    fieldNode: PMNode,
    posInContent: number,
): number => {
    let pm = 0;
    let utf16 = 0;
    const fragment = fieldNode.content;
    for (let i = 0; i < fragment.childCount; i += 1) {
        const child = fragment.child(i);
        if (skipListItemBlockChild(fieldNode, child)) {
            continue;
        }
        const size = child.nodeSize;
        if (posInContent <= pm + size) {
            if (child.isText) {
                utf16 += posInContent - pm;
            } else if (posInContent >= pm + size) {
                utf16 += atomNodeWidth(child);
            }
            return utf16;
        }
        utf16 += child.isText ? size : atomNodeWidth(child);
        pm += size;
    }
    return utf16;
};

export const pmPosForFieldCaret = (
    fieldNode: PMNode,
    utf16Target: number,
): number => {
    let pm = 0;
    let utf16 = 0;
    const fragment = fieldNode.content;
    for (let i = 0; i < fragment.childCount; i += 1) {
        const child = fragment.child(i);
        if (skipListItemBlockChild(fieldNode, child)) {
            continue;
        }
        if (child.isText) {
            const width = child.nodeSize;
            if (utf16Target <= utf16 + width) {
                return pm + (utf16Target - utf16);
            }
            utf16 += width;
            pm += width;
        } else {
            const width = atomNodeWidth(child);
            if (utf16Target <= utf16 + width) {
                return utf16Target <= utf16 ? pm : pm + child.nodeSize;
            }
            utf16 += width;
            pm += child.nodeSize;
        }
    }
    return pm;
};

// ---------------------------------------------------------------------------
// DocumentElement ↔ ProseMirror node
// ---------------------------------------------------------------------------

const ATOM_NODE_BY_TYPE: Record<string, string> = {
    Equation: "equation",
    Figure: "figure",
    Diagram: "diagram",
    Custom: "custom",
    AppendixBreak: APPENDIX_BREAK_NODE,
};

const skipListItemBlockChild = (parent: PMNode, child: PMNode): boolean =>
    parent.type.name === "list_item" && child.type.name === "list";

export const listItemParagraph = (itemNode: PMNode): PMNode | null => {
    let paragraph: PMNode | null = null;
    itemNode.forEach((child) => {
        if (child.type.name === "paragraph") {
            paragraph = child;
        }
    });
    return paragraph;
};

export const listItemToNode = (
    schema: BodySchema,
    item: ListItem,
    ordered: boolean,
): PMNode => {
    const children = [
        schema.nodes.paragraph.create(
            { elementId: "" },
            richTextToInlineNodes(schema, item.content),
        ),
    ];
    if (item.children.length > 0) {
        const nestedItems = item.children.map((child) =>
            listItemToNode(schema, child, ordered),
        );
        children.push(
            schema.nodes.list.create({ elementId: "", ordered }, nestedItems),
        );
    }
    return schema.nodes.list_item.create(null, children);
};

export const listItemFromNode = (itemNode: PMNode): ListItem => {
    const paragraph = listItemParagraph(itemNode);
    const content = paragraph
        ? fragmentToRichText(paragraph.content)
        : [createRichText("")];
    const children: ListItem[] = [];
    itemNode.forEach((child) => {
        if (child.type.name === "list") {
            child.forEach((nestedItem) => {
                children.push(listItemFromNode(nestedItem));
            });
        }
    });
    return { content, children };
};

const listNode = (
    schema: BodySchema,
    id: string,
    ordered: boolean,
    items: ListItem[],
): PMNode => {
    const source = items.length > 0 ? items : [createListItem()];
    const listItems = source.map((item) => listItemToNode(schema, item, ordered));
    return schema.nodes.list.create({ elementId: id, ordered }, listItems);
};

export const elementToNode = (
    schema: BodySchema,
    element: DocumentElement,
): PMNode => {
    switch (element.type) {
        case "Paragraph":
            return schema.nodes.paragraph.create(
                { elementId: element.id },
                richTextToInlineNodes(schema, element.content),
            );
        case "Heading":
            return schema.nodes.heading.create(
                { elementId: element.id, level: element.level },
                richTextToInlineNodes(schema, element.content),
            );
        case "Quote":
            return schema.nodes.quote.create(
                {
                    elementId: element.id,
                    ...quoteNodeAttributionAttrs(element),
                },
                richTextToInlineNodes(schema, element.content),
            );
        case "List":
            return listNode(schema, element.id, false, element.items);
        case "Enumeration":
            return listNode(schema, element.id, true, element.items);
        case "Table":
            return schema.nodes.table_block.create({
                element,
                elementId: element.id,
            });
        case "Equation":
        case "Figure":
        case "Diagram":
        case "Custom":
        case "AppendixBreak":
            return schema.nodes[ATOM_NODE_BY_TYPE[element.type]].create({
                element,
                elementId: element.id,
            });
    }
};

export const nodeToElement = (node: PMNode): DocumentElement => {
    switch (node.type.name) {
        case "paragraph":
            return {
                type: "Paragraph",
                id: node.attrs.elementId,
                content: fragmentToRichText(node.content),
            };
        case "heading":
            return {
                type: "Heading",
                id: node.attrs.elementId,
                level: node.attrs.level,
                content: fragmentToRichText(node.content),
            };
        case "quote":
            return quoteElementFromQuoteNode(
                node,
                fragmentToRichText(node.content),
            );
        case "list": {
            const items: ListItem[] = [];
            node.content.forEach((item) => items.push(listItemFromNode(item)));
            return node.attrs.ordered
                ? { type: "Enumeration", id: node.attrs.elementId, items }
                : { type: "List", id: node.attrs.elementId, items };
        }
        default:
            if (ATOM_BLOCK_NODES.has(node.type.name)) {
                const element = node.attrs.element as DocumentElement | null;
                if (element) {
                    return element;
                }
                throw new Error(
                    `Atom block ${node.type.name} is missing element payload (id=${node.attrs.elementId})`,
                );
            }
            throw new Error(`Unmapped ProseMirror node type: ${node.type.name}`);
    }
};

// ---------------------------------------------------------------------------
// ContentSection ↔ ProseMirror document
// ---------------------------------------------------------------------------

export const sectionToDoc = (
    schema: BodySchema,
    section: ContentSection,
): PMNode => {
    const blocks = section.elements.map((element) => elementToNode(schema, element));
    if (blocks.length === 0) {
        blocks.push(schema.nodes.paragraph.create({ elementId: "" }));
    }
    return schema.nodes.doc.create(null, blocks);
};

export const docToElements = (doc: PMNode): DocumentElement[] => {
    const elements: DocumentElement[] = [];
    doc.content.forEach((node) => elements.push(nodeToElement(node)));
    return elements;
};

/**
 * The span of top-level blocks that differ between two documents, as a common
 * prefix/suffix split: `start` is the first differing index in both docs and
 * `prevEnd`/`nextEnd` are the exclusive ends of the differing window in the
 * before/after doc respectively. ProseMirror documents are persistent
 * structures, so nodes a transaction did not touch keep their identity; a
 * pointer comparison finds the window without converting any block. Works for
 * multi-step transactions, block splits/merges and multi-block pastes alike; an
 * unchanged document yields an empty window.
 */
export interface ChangedBlockWindow {
    start: number;
    prevEnd: number;
    nextEnd: number;
}

export const changedBlockWindow = (
    before: PMNode,
    after: PMNode,
): ChangedBlockWindow => {
    const beforeCount = before.childCount;
    const afterCount = after.childCount;
    let start = 0;
    while (
        start < beforeCount &&
        start < afterCount &&
        before.child(start) === after.child(start)
    ) {
        start += 1;
    }
    let suffix = 0;
    while (
        suffix < beforeCount - start &&
        suffix < afterCount - start &&
        before.child(beforeCount - 1 - suffix) === after.child(afterCount - 1 - suffix)
    ) {
        suffix += 1;
    }
    return { start, prevEnd: beforeCount - suffix, nextEnd: afterCount - suffix };
};
