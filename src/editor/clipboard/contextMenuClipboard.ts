import type { ClipboardOperation } from "../../menus/editMenu";

/**
 * Runs a clipboard operation chosen from the context menu on whatever holds the
 * selection: the menu never takes focus, so the field the user was in still
 * does. The browser's own commands fire the same `cut` / `copy` / `paste`
 * events as the keyboard shortcuts, so the editors treat both alike.
 *
 * Paste depends on the webview letting the page read the clipboard. Where the
 * direct command is refused, the text is read through the async clipboard API
 * (which may ask the user) and typed in; a system that refuses that too makes
 * this return `false`, and the caller says so.
 */
export const runClipboardOperation = async (
    operation: ClipboardOperation,
): Promise<boolean> => {
    if (document.execCommand(operation)) {
        return true;
    }
    if (operation !== "paste") {
        return false;
    }

    try {
        const text = await navigator.clipboard.readText();
        return text.length === 0 || document.execCommand("insertText", false, text);
    } catch {
        return false;
    }
};
