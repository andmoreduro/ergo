import type { EditorView } from "prosemirror-view";
import {
    bundledKeyEvent,
    isBundledKeyFor,
    KEY_ACTION_IDS,
    performKeyAction,
} from "../../actions/keyActions";
import type { ActionHandler } from "../../actions/types";
import type { ActionId } from "../../bindings/ActionId";
import { getActiveBodyView, getActiveTableCellEditor } from "./activeView";
import { selectCurrentOrAllElements } from "./bodySelection";
import { runBodyTab } from "./bodyTabCommand";

type EditorHandlers = Partial<Record<ActionId, ActionHandler>>;

const EDITING_HOST = "input, textarea, select, [contenteditable]";

const isEditingHostOf = (view: EditorView, target: EventTarget | null): boolean =>
    target instanceof Element && target.closest(EDITING_HOST) === view.dom;

/**
 * The ProseMirror editor a key is for: the table cell being edited or the
 * body, when it is the editing host under the focus. A field of a block or a
 * chip sits inside the body but is not ProseMirror's to type in.
 */
export const editorViewForKey = (target: EventTarget | null): EditorView | null => {
    const cellView = getActiveTableCellEditor();
    if (cellView && isEditingHostOf(cellView, target)) {
        return cellView;
    }
    const bodyView = getActiveBodyView();
    if (bodyView && isEditingHostOf(bodyView, target)) {
        return bodyView;
    }
    return null;
};

/**
 * A key action in a ProseMirror editor. ProseMirror, its table plugin and the
 * editor's own plugins are driven by key presses, so the action reaches them
 * as the key the bundled keymap gives it:
 *
 * - pressed on that very key, the key is left to arrive by itself;
 * - from any other key or from a menu, the key is delivered to the editor, and
 *   where the editor leaves it to the webview (moving the caret inside a line,
 *   deleting a character) the action is carried out on the selection.
 */
const editorKeyHandler =
    (actionId: ActionId): ActionHandler =>
    (_invocation, trigger) => {
        const view = editorViewForKey(trigger?.event.target ?? document.activeElement);
        if (!view) {
            return false;
        }
        if (trigger && isBundledKeyFor(actionId, trigger.event)) {
            return "native";
        }
        const key = bundledKeyEvent(actionId);
        if (!key) {
            return false;
        }
        view.dom.dispatchEvent(key);
        return key.defaultPrevented ? true : performKeyAction(actionId);
    };

const bodyTab =
    (shiftKey: boolean): ActionHandler =>
    () => {
        const view = getActiveBodyView();
        return view ? runBodyTab(view, { shiftKey }) : false;
    };

const selectAll: ActionHandler = (invocation, trigger) => {
    const view = editorViewForKey(trigger?.event.target ?? document.activeElement);
    if (!view) {
        return false;
    }
    if (view !== getActiveBodyView()) {
        // A table cell selects its own content, the way ProseMirror does.
        return editorKeyHandler("core::SelectAll")(invocation, trigger);
    }
    return selectCurrentOrAllElements(view.state, view.dispatch.bind(view));
};

/** What the body and the table cell being edited do with the key actions. */
export const editorKeyActionHandlers = (): EditorHandlers => {
    const handlers: EditorHandlers = {};
    for (const id of KEY_ACTION_IDS) {
        handlers[id] = editorKeyHandler(id);
    }
    handlers["core::FocusNext"] = bodyTab(false);
    handlers["core::FocusPrevious"] = bodyTab(true);
    handlers["core::SelectAll"] = selectAll;
    return handlers;
};
