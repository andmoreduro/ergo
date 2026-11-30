import type { EditorView } from "prosemirror-view";
import { TextSelection } from "prosemirror-state";
import { getActiveBodyView, getActiveTableCellEditor } from "./activeView";
import { focusInlineEquationAfterInsert } from "./inlineEquationFocus";
import { focusInlineQuoteAfterInsert } from "./inlineQuoteFocus";
import { bodySchema } from "./schema";
import { tableSchema } from "./table/tableSchema";
import {
    isActiveTableCellEditing,
    subscribeActiveTableCellSession,
} from "./table/tableStructureBridge";

/** An editor whose text caret can take an inline atom. */
export type InlineInsertTarget = EditorView;

const holdsTextCaret = (view: EditorView): boolean =>
    !view.isDestroyed && view.state.selection instanceof TextSelection;

/** DOM focus sits in an editable field other than `view`: the caret is there. */
const caretIsElsewhere = (view: EditorView): boolean => {
    const active = view.dom.ownerDocument.activeElement;
    if (!(active instanceof HTMLElement) || active === view.dom) {
        return false;
    }
    return (
        active.isContentEditable ||
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement
    );
};

/**
 * The editor that takes an inline atom (equation, quote, citation) right now: the
 * table cell being edited, otherwise the body. Only a text caret is a target:
 * - with a block selected (a figure or table, also while one of its own fields is
 *   being edited), replacing the selection would replace the whole block;
 * - while another field holds DOM focus (a caption, a template form field), the
 *   editor's remembered caret is not where the user is typing.
 * Focus on a button or a menu does not move the caret, so toolbar and menubar
 * invocations still resolve to the editor.
 */
export const inlineInsertTarget = (): InlineInsertTarget | null => {
    const view = isActiveTableCellEditing()
        ? getActiveTableCellEditor()
        : getActiveBodyView();
    return view && holdsTextCaret(view) && !caretIsElsewhere(view) ? view : null;
};

/** Whether an inline atom has somewhere to go right now. */
export const hasInlineInsertTarget = (): boolean => inlineInsertTarget() !== null;

/**
 * Notifies when `hasInlineInsertTarget` may have changed, for controls that show
 * it. The answer follows DOM focus and the editors' selections, which move
 * without any application state changing. The listener runs on the next frame,
 * once the editors have handled the event that moved them.
 */
export const subscribeInlineInsertTarget = (listener: () => void): (() => void) => {
    let frame = 0;
    const schedule = (): void => {
        if (frame === 0) {
            frame = requestAnimationFrame(() => {
                frame = 0;
                listener();
            });
        }
    };
    document.addEventListener("selectionchange", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    const unsubscribeCellSession = subscribeActiveTableCellSession(schedule);
    return () => {
        document.removeEventListener("selectionchange", schedule);
        document.removeEventListener("focusin", schedule);
        document.removeEventListener("focusout", schedule);
        unsubscribeCellSession();
        cancelAnimationFrame(frame);
    };
};

/**
 * Insert a citation chip at the text caret of `target`. A picker dialog takes DOM
 * focus while it is open, so its caller resolves the target before opening it.
 */
export const insertBodyReference = (
    referenceId: string,
    label: string,
    target: InlineInsertTarget | null = inlineInsertTarget(),
): boolean => {
    const view = target && holdsTextCaret(target) ? target : null;
    if (!view) {
        return false;
    }
    const schema =
        view.state.schema === tableSchema ? tableSchema : bodySchema;
    const ref = schema.nodes.reference.create({ referenceId, label });
    view.dispatch(view.state.tr.replaceSelectionWith(ref).scrollIntoView());
    view.focus();
    return true;
};

/** Insert an inline equation atom at the current text selection. */
export const insertBodyInlineEquation = (
    source = "",
    syntax: "typst" | "latex" = "typst",
): boolean => {
    const view = inlineInsertTarget();
    if (!view) {
        return false;
    }
    const schema =
        view.state.schema === tableSchema ? tableSchema : bodySchema;
    const node = schema.nodes.inlineEquation.create({
        source,
        syntax,
        label: source,
    });
    view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView());
    focusInlineEquationAfterInsert(view);
    return true;
};

/** Insert an inline quotation atom at the current text selection. */
export const insertBodyInlineQuote = (source = ""): boolean => {
    const view = inlineInsertTarget();
    if (!view) {
        return false;
    }
    const schema =
        view.state.schema === tableSchema ? tableSchema : bodySchema;
    const selectionBefore = view.state.selection;
    if (!view.hasFocus()) {
        view.focus();
    }
    if (
        view.state.selection.from !== selectionBefore.from ||
        view.state.selection.to !== selectionBefore.to
    ) {
        view.dispatch(
            view.state.tr.setSelection(
                TextSelection.create(
                    view.state.doc,
                    selectionBefore.from,
                    selectionBefore.to,
                ),
            ),
        );
    }
    const node = schema.nodes.inlineQuote.create({
        source,
        label: source,
    });
    view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView());
    focusInlineQuoteAfterInsert(view);
    return true;
};
