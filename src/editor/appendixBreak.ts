import type { ContentSection } from "../bindings/ContentSection";
import type { DocumentAST } from "../bindings/DocumentAST";
import type { DocumentElement } from "../bindings/DocumentElement";
import type { TemplateSpec } from "../bindings/TemplateSpec";
import type { AddAppendixBreakAction, ASTAction } from "../state/ast/actions";
import { createId } from "../state/ast/defaults";
import type { DocumentFocusInput } from "../state/DocumentContext";
import { richTextFieldId } from "./fieldIds";
import { isReplaceableEmptyElement } from "./insertContext";

/**
 * Id of the `AppendixBreak` that starts the annexes: the first one in the
 * content section. Rust generation ignores any later marker.
 */
export const firstAppendixBreakId = (ast: DocumentAST): string | null => {
    for (const section of ast.sections) {
        if (section.type !== "Content") {
            continue;
        }
        const marker = section.elements.find(
            (element) => element.type === "AppendixBreak",
        );
        if (marker) {
            return marker.id;
        }
    }
    return null;
};

/** Whether the template declares an `appendix` section that receives the annexes. */
export const templatePlacesAppendices = (spec: TemplateSpec | null): boolean =>
    spec?.typst.sections.some((section) => section.kind === "appendix") ?? false;

const isEmptyParagraph = (element: DocumentElement | undefined): boolean =>
    element?.type === "Paragraph" && isReplaceableEmptyElement(element);

export type AppendixBreakInsertPlan =
    | { kind: "existing"; appendixBreakId: string }
    | {
          kind: "insert";
          action: AddAppendixBreakAction;
          /** Paragraph right after the marker, where the first annex is typed. */
          focusParagraphId: string;
      };

/**
 * Where the annexes marker goes for a caret on `anchorElementId`. A document
 * holds one marker: with one present the plan points at it instead. Otherwise
 * the marker goes after the anchor block, except that an empty paragraph under
 * the caret becomes the first annex line (the marker goes before it). Either
 * way a paragraph follows the marker so the caret never sits on the atom,
 * where the next keystroke would replace it.
 */
export const planAppendixBreakInsert = (
    ast: DocumentAST,
    section: ContentSection,
    anchorElementId: string | undefined,
    newIds: { appendixBreakId: string; paragraphId: string },
): AppendixBreakInsertPlan => {
    const existing = firstAppendixBreakId(ast);
    if (existing) {
        return { kind: "existing", appendixBreakId: existing };
    }

    const elements = section.elements;
    const anchorIndex = anchorElementId
        ? elements.findIndex((element) => element.id === anchorElementId)
        : -1;
    const anchor = anchorIndex >= 0 ? elements[anchorIndex] : undefined;
    const startsAtAnchor = anchorIndex > 0 && isEmptyParagraph(anchor);
    const afterElementId = startsAtAnchor
        ? elements[anchorIndex - 1].id
        : anchor?.id;
    const following = startsAtAnchor
        ? anchor
        : anchor
          ? elements[anchorIndex + 1]
          : undefined;
    const paragraphId =
        following && isEmptyParagraph(following)
            ? following.id
            : newIds.paragraphId;

    return {
        kind: "insert",
        action: {
            type: "ADD_APPENDIX_BREAK",
            payload: {
                sectionId: section.id,
                appendixBreakId: newIds.appendixBreakId,
                paragraphId,
                afterElementId,
            },
        },
        focusParagraphId: paragraphId,
    };
};

/** Insert the annexes marker (or focus the one already present). */
export const insertAppendixBreak = (
    deps: {
        getAst: () => DocumentAST;
        dispatch: (action: ASTAction) => void;
        setDocumentFocus: (focus: DocumentFocusInput) => void;
    },
    section: ContentSection,
    anchorElementId: string | undefined,
): void => {
    const plan = planAppendixBreakInsert(deps.getAst(), section, anchorElementId, {
        appendixBreakId: createId(),
        paragraphId: createId(),
    });
    const focus = {
        caretUtf16Offset: 0,
        sourceRevision: null,
        anchorPageNumber: null,
        forcePreviewScroll: false,
        focusSource: "programmatic" as const,
    };
    if (plan.kind === "existing") {
        // `fieldId: null` selects the whole marker block in the body editor.
        deps.setDocumentFocus({
            ...focus,
            elementId: plan.appendixBreakId,
            fieldId: null,
            caretUtf16Offset: null,
        });
        return;
    }
    deps.dispatch(plan.action);
    deps.setDocumentFocus({
        ...focus,
        elementId: plan.focusParagraphId,
        fieldId: richTextFieldId(plan.focusParagraphId),
    });
};
