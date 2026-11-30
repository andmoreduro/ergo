import type { ActionId } from "../bindings/ActionId";
import type { ContextMenuEntry } from "../components/organisms/ContextMenu/definitions";

/** Actions of the edit group of the workspace context menu, in menu order. */
export const EDIT_MENU_ACTIONS: ActionId[] = [
    "edit::Undo",
    "edit::Redo",
    "edit::Cut",
    "edit::Copy",
    "edit::Paste",
    "editor::DeleteElement",
];

export const editContextMenuEntries = (): ContextMenuEntry[] =>
    EDIT_MENU_ACTIONS.map((commandId) => ({ type: "command", commandId }));
