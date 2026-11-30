import { normalizeShortcutKey } from "./shortcutKeyFromKeyboardEvent";

/**
 * Chords the WebView would act on by itself when no action takes them, and the
 * app never wants: its find bar on Ctrl+F, its page zoom on Ctrl+=, its own
 * `contenteditable` bold/italic/underline on Ctrl+B/I/U in the body.
 *
 * The keymap decides what a key does; these only name what must not happen
 * when the keymap leaves such a chord without an action (unbound, or bound to
 * an action nothing handled). The action runtime checks them after resolution.
 *
 * Each predicate takes the already-normalized `markKey`
 * (`normalizeShortcutKey(event.key)`).
 */

const hasPrimaryModifier = (event: KeyboardEvent): boolean =>
    event.ctrlKey || event.metaKey;

const ARROW_KEYS = new Set([
    "arrowleft",
    "arrowright",
    "arrowup",
    "arrowdown",
]);

/** Ctrl/Cmd+F — WebView find bar. */
export const isFindShortcut = (event: KeyboardEvent, markKey: string): boolean =>
    hasPrimaryModifier(event) &&
    !event.altKey &&
    !event.shiftKey &&
    markKey === "f";

/** F3 / Shift+F3 — WebView find-again navigation. */
export const isFindNavShortcut = (
    event: KeyboardEvent,
    markKey: string,
): boolean =>
    markKey === "f3" && !event.ctrlKey && !event.metaKey && !event.altKey;

/** Ctrl/Cmd+, — would otherwise be swallowed as a plain character. */
export const isElementSettingsShortcut = (
    event: KeyboardEvent,
    markKey: string,
): boolean =>
    hasPrimaryModifier(event) &&
    !event.altKey &&
    !event.shiftKey &&
    markKey === ",";

/** Ctrl/Cmd+B/I/U — native contenteditable mark toggles. */
export const isMarkShortcut = (event: KeyboardEvent, markKey: string): boolean =>
    hasPrimaryModifier(event) &&
    !event.altKey &&
    !event.shiftKey &&
    (markKey === "b" || markKey === "i" || markKey === "u");

/** Ctrl/Cmd +/-/= (incl. numpad) — WebView page zoom. */
export const isZoomShortcut = (event: KeyboardEvent, markKey: string): boolean =>
    hasPrimaryModifier(event) &&
    !event.altKey &&
    (markKey === "=" ||
        markKey === "+" ||
        markKey === "-" ||
        event.code === "NumpadAdd" ||
        event.code === "NumpadSubtract");

/** Alt+Arrow — caret-word navigation the table grid owns while editing a cell. */
export const isTableCellNavShortcut = (
    event: KeyboardEvent,
    markKey: string,
): boolean =>
    event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    ARROW_KEYS.has(markKey);

/** Ctrl/Cmd+Shift+M — table cell merge. */
export const isTableMergeShortcut = (
    event: KeyboardEvent,
    markKey: string,
): boolean =>
    hasPrimaryModifier(event) &&
    event.shiftKey &&
    !event.altKey &&
    markKey === "m";

/** Ctrl/Cmd+Shift+S — table cell split. */
export const isTableSplitShortcut = (
    event: KeyboardEvent,
    markKey: string,
): boolean =>
    hasPrimaryModifier(event) &&
    event.shiftKey &&
    !event.altKey &&
    markKey === "s";

/** Convenience for callers that have only the raw event. */
export const markKeyFromEvent = (event: KeyboardEvent): string =>
    normalizeShortcutKey(event.key);
