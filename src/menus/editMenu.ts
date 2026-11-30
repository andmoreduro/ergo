import type { ActionId } from "../bindings/ActionId";
import type { ContextMenuEntry } from "../components/organisms/ContextMenu/definitions";
export type ClipboardOperation = "cut" | "copy" | "paste";

export type EditMenuItem =
    | { kind: "command"; commandId: ActionId }
    | { kind: "clipboard"; operation: ClipboardOperation };

/** Entries of the edit group of the workspace context menu. */
export const EDIT_MENU_ITEMS: EditMenuItem[] = [
    { kind: "command", commandId: "edit::Undo" },
    { kind: "command", commandId: "edit::Redo" },
    { kind: "clipboard", operation: "cut" },
    { kind: "clipboard", operation: "copy" },
    { kind: "clipboard", operation: "paste" },
    { kind: "command", commandId: "editor::DeleteElement" },
];

export const editContextMenuEntries = (): ContextMenuEntry[] =>
    EDIT_MENU_ITEMS.map((item) =>
        item.kind === "command"
            ? { type: "command", commandId: item.commandId }
            : { type: "clipboard", operation: item.operation },
    );
