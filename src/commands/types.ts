import type { ActionId } from "../bindings/ActionId";
import type { KeyStroke } from "../bindings/KeyStroke";

export type { ActionId };

export type CommandScope = "global" | "project" | "editor";

export interface CommandContext {
    hasActiveProject: boolean;
    focusedElementId: string | null;
    /** Kind of the focused body element (`Paragraph`, `Table`, …), if any. */
    focusedElementKind: string | null;
    /**
     * Whether an inline atom (inline equation, citation) has somewhere to go: a
     * text caret in the body or in a table cell. While a surface that takes DOM
     * focus for itself is open (the command palette), this is the answer from
     * before it opened.
     */
    inlineInsertAvailable: boolean;
}

export interface Command {
    id: ActionId;
    label: string;
    scope: CommandScope;
    run: () => void | Promise<void>;
    isEnabled?: (context: CommandContext) => boolean;
}

export interface KeyBinding {
    commandId: ActionId;
    keys: string;
    scope: CommandScope;
    context: string;
    sequence: KeyStroke[];
    payload?: unknown;
}

export interface KeymapProfile {
    name: string;
    bindings: KeyBinding[];
}
