import type { EditingCommand } from "../bindings/EditingCommand";
import type { Command } from "./types";
import { m } from "../paraglide/messages.js";

export interface EditCommandDeps {
    canUndo: boolean;
    canRedo: boolean;
    undo: () => void;
    redo: () => void;
    /**
     * Has the webview run one of its own editing commands on the selection of
     * the focused field, as its native shortcut would.
     */
    runEditingCommand: (command: EditingCommand) => Promise<void>;
}

export const editCommands = (deps: EditCommandDeps): Command[] => [
    {
        id: "edit::Undo",
        label: m.menubar_undo(),
        scope: "project",
        isEnabled: () => deps.canUndo,
        run: deps.undo,
    },
    {
        id: "edit::Redo",
        label: m.menubar_redo(),
        scope: "project",
        isEnabled: () => deps.canRedo,
        run: deps.redo,
    },
    {
        id: "edit::Cut",
        label: m.menubar_cut(),
        scope: "global",
        run: () => deps.runEditingCommand("cut"),
    },
    {
        id: "edit::Copy",
        label: m.menubar_copy(),
        scope: "global",
        run: () => deps.runEditingCommand("copy"),
    },
    {
        id: "edit::Paste",
        label: m.menubar_paste(),
        scope: "global",
        run: () => deps.runEditingCommand("paste"),
    },
    {
        id: "edit::PasteAsPlainText",
        label: m.action_edit_paste_as_plain_text(),
        scope: "global",
        run: () => deps.runEditingCommand("paste_as_plain_text"),
    },
];
