import type { ActionId } from "../bindings/ActionId";
import {
    resolveShortcutKey,
    shortcutChordModifiers,
} from "../editor/shortcutKeyFromKeyboardEvent";
import { DEFAULT_KEYMAP } from "../settings/keymap/defaults";
import type { ActionHandler } from "./types";

/**
 * Key actions: the actions a text field, a list or a button already performs
 * when its own key is pressed (move the caret, delete a character, start a
 * paragraph, go to the next control). The bundled keymap binds each to that
 * key, so the keymap decides what the key does, and where no surface takes the
 * action the webview's default for the key is the action. On any other key the
 * action is carried out here, on whatever holds the focus.
 */

const strokeSignature = (key: string, modifiers: readonly string[]): string =>
    `${[...modifiers].sort().join("+")}|${key}`;

/** The single strokes the bundled keymap gives each action, in keymap order. */
const bundledStrokes = new Map<ActionId, { key: string; modifiers: string[] }[]>();
for (const binding of DEFAULT_KEYMAP.bindings) {
    const stroke = binding.sequence.length === 1 ? binding.sequence[0] : undefined;
    if (!stroke) {
        continue;
    }
    const strokes = bundledStrokes.get(binding.commandId) ?? [];
    strokes.push({ key: stroke.key, modifiers: [...stroke.modifiers] });
    bundledStrokes.set(binding.commandId, strokes);
}

/** Actions of the `core` family, each with a default the webview performs. */
export const KEY_ACTION_IDS: ActionId[] = Array.from(bundledStrokes.keys()).filter(
    (id) => id.startsWith("core::"),
);

/**
 * Whether `event` is the key the bundled keymap gives `actionId`: the key whose
 * own default in the webview is that action.
 */
export const isBundledKeyFor = (actionId: ActionId, event: KeyboardEvent): boolean => {
    const signature = strokeSignature(
        resolveShortcutKey(event),
        shortcutChordModifiers(event),
    );
    return (bundledStrokes.get(actionId) ?? []).some(
        (stroke) => strokeSignature(stroke.key, stroke.modifiers) === signature,
    );
};

const DOM_KEYS: Record<string, { key: string; keyCode: number }> = {
    arrowleft: { key: "ArrowLeft", keyCode: 37 },
    arrowup: { key: "ArrowUp", keyCode: 38 },
    arrowright: { key: "ArrowRight", keyCode: 39 },
    arrowdown: { key: "ArrowDown", keyCode: 40 },
    home: { key: "Home", keyCode: 36 },
    end: { key: "End", keyCode: 35 },
    pageup: { key: "PageUp", keyCode: 33 },
    pagedown: { key: "PageDown", keyCode: 34 },
    backspace: { key: "Backspace", keyCode: 8 },
    delete: { key: "Delete", keyCode: 46 },
    enter: { key: "Enter", keyCode: 13 },
    escape: { key: "Escape", keyCode: 27 },
    tab: { key: "Tab", keyCode: 9 },
    space: { key: " ", keyCode: 32 },
};

const deliveredKeyEvents = new WeakSet<Event>();

/** A key event made by `bundledKeyEvent`, not pressed: it is not resolved again. */
export const isDeliveredKeyEvent = (event: Event): boolean =>
    deliveredKeyEvents.has(event);

/**
 * The key press the bundled keymap gives `actionId`, as an event. A surface
 * that is driven by keys (ProseMirror and its plugins) takes an action in this
 * form when the action arrived on some other key or from a menu.
 */
export const bundledKeyEvent = (actionId: ActionId): KeyboardEvent | null => {
    const stroke = bundledStrokes.get(actionId)?.[0];
    if (!stroke) {
        return null;
    }
    const named = DOM_KEYS[stroke.key];
    const key = named?.key ?? stroke.key;
    const keyCode = named?.keyCode ?? stroke.key.toUpperCase().charCodeAt(0);
    const event = new KeyboardEvent("keydown", {
        key,
        keyCode,
        which: keyCode,
        ctrlKey: stroke.modifiers.includes("Control"),
        shiftKey: stroke.modifiers.includes("Shift"),
        altKey: stroke.modifiers.includes("Alt"),
        metaKey: stroke.modifiers.includes("Meta"),
        bubbles: true,
        cancelable: true,
    });
    deliveredKeyEvents.add(event);
    return event;
};

type SelectionAlter = "move" | "extend";

const modifySelection =
    (alter: SelectionAlter, direction: string, granularity: string) => (): boolean => {
        const selection = window.getSelection();
        if (!selection) {
            return false;
        }
        selection.modify(alter, direction, granularity);
        return true;
    };

const deleteAfter =
    (direction: "backward" | "forward", granularity: string) => (): boolean => {
        const selection = window.getSelection();
        if (!selection) {
            return false;
        }
        if (selection.isCollapsed) {
            selection.modify("extend", direction, granularity);
        }
        return document.execCommand("delete");
    };

const FOCUSABLE =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

const moveFocus = (step: 1 | -1) => (): boolean => {
    const focusables = Array.from(
        document.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((element) => element.getClientRects().length > 0);
    if (focusables.length === 0) {
        return false;
    }
    const index = focusables.indexOf(document.activeElement as HTMLElement);
    const next =
        focusables[(index + step + focusables.length) % focusables.length];
    next?.focus();
    return Boolean(next);
};

const activeElement = (): HTMLElement | null =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

const confirm = (): boolean => {
    const element = activeElement();
    if (!element) {
        return false;
    }
    if (element.isContentEditable) {
        return document.execCommand("insertParagraph");
    }
    if (element instanceof HTMLTextAreaElement) {
        return document.execCommand("insertLineBreak");
    }
    if (element instanceof HTMLInputElement) {
        return false;
    }
    element.click();
    return true;
};

const activate = (): boolean => {
    const element = activeElement();
    if (!element || element.isContentEditable) {
        return false;
    }
    if (
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement
    ) {
        return false;
    }
    element.click();
    return true;
};

/** Each key action carried out on the focused element, without its key. */
const PERFORM: Partial<Record<ActionId, () => boolean>> = {
    "core::MoveLeft": modifySelection("move", "left", "character"),
    "core::MoveRight": modifySelection("move", "right", "character"),
    "core::MoveUp": modifySelection("move", "backward", "line"),
    "core::MoveDown": modifySelection("move", "forward", "line"),
    "core::MoveWordLeft": modifySelection("move", "left", "word"),
    "core::MoveWordRight": modifySelection("move", "right", "word"),
    "core::MoveBlockUp": modifySelection("move", "backward", "paragraph"),
    "core::MoveBlockDown": modifySelection("move", "forward", "paragraph"),
    "core::MoveToLineStart": modifySelection("move", "backward", "lineboundary"),
    "core::MoveToLineEnd": modifySelection("move", "forward", "lineboundary"),
    "core::MoveToStart": modifySelection("move", "backward", "documentboundary"),
    "core::MoveToEnd": modifySelection("move", "forward", "documentboundary"),
    "core::SelectLeft": modifySelection("extend", "left", "character"),
    "core::SelectRight": modifySelection("extend", "right", "character"),
    "core::SelectUp": modifySelection("extend", "backward", "line"),
    "core::SelectDown": modifySelection("extend", "forward", "line"),
    "core::SelectWordLeft": modifySelection("extend", "left", "word"),
    "core::SelectWordRight": modifySelection("extend", "right", "word"),
    "core::SelectBlockUp": modifySelection("extend", "backward", "paragraph"),
    "core::SelectBlockDown": modifySelection("extend", "forward", "paragraph"),
    "core::SelectToLineStart": modifySelection("extend", "backward", "lineboundary"),
    "core::SelectToLineEnd": modifySelection("extend", "forward", "lineboundary"),
    "core::SelectToStart": modifySelection("extend", "backward", "documentboundary"),
    "core::SelectToEnd": modifySelection("extend", "forward", "documentboundary"),
    "core::DeleteBackward": deleteAfter("backward", "character"),
    "core::DeleteForward": deleteAfter("forward", "character"),
    "core::DeleteWordBackward": deleteAfter("backward", "word"),
    "core::DeleteWordForward": deleteAfter("forward", "word"),
    "core::Confirm": confirm,
    "core::LineBreak": () => document.execCommand("insertLineBreak"),
    "core::FocusNext": moveFocus(1),
    "core::FocusPrevious": moveFocus(-1),
    "core::SelectAll": () => document.execCommand("selectAll"),
    "core::Activate": activate,
};

/** Carries out a key action on the focused element. `false`: nothing to do. */
export const performKeyAction = (actionId: ActionId): boolean =>
    PERFORM[actionId]?.() ?? false;

/**
 * The handler of a key action where no surface took it: the key the bundled
 * keymap gives the action does it by itself, any other trigger has it done.
 */
export const keyActionHandler =
    (actionId: ActionId, perform: () => boolean | void | Promise<void>): ActionHandler =>
    (_invocation, trigger) => {
        if (trigger && isBundledKeyFor(actionId, trigger.event)) {
            return "native";
        }
        const done = perform();
        return done instanceof Promise ? done.then(() => true) : done;
    };

/**
 * The handlers of the key actions at the root of the context tree, where no
 * surface took them.
 */
export const rootKeyActionHandlers = (): Partial<Record<ActionId, ActionHandler>> =>
    Object.fromEntries(
        KEY_ACTION_IDS.map((id) => [id, keyActionHandler(id, () => performKeyAction(id))]),
    );
