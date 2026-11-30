import { describe, expect, it } from "vitest";
import { DEFAULT_KEYMAP } from "../settings/keymap/defaults";
import { isClipboardShortcut, markKeyFromEvent } from "./nativeChordGuards";

const CLIPBOARD_ACTIONS = new Set(["edit::Cut", "edit::Copy", "edit::Paste"]);

describe("isClipboardShortcut", () => {
    // The handler of a clipboard action asks the WebView for the command. A
    // bundled chord the guard lets through would also run natively: two pastes.
    it("suppresses the native default of every bundled clipboard chord", () => {
        const bindings = DEFAULT_KEYMAP.bindings.filter((binding) =>
            CLIPBOARD_ACTIONS.has(binding.commandId),
        );
        expect(bindings.length).toBeGreaterThan(0);

        for (const binding of bindings) {
            expect(binding.sequence).toHaveLength(1);
            const stroke = binding.sequence[0]!;
            const event = new KeyboardEvent("keydown", {
                key: stroke.key,
                ctrlKey: stroke.modifiers.includes("Control"),
                shiftKey: stroke.modifiers.includes("Shift"),
                altKey: stroke.modifiers.includes("Alt"),
            });
            expect(
                isClipboardShortcut(event, markKeyFromEvent(event)),
                binding.keys,
            ).toBe(true);
        }
    });

    // Ctrl+Shift+V stays the WebView's plain-text paste, and Ctrl+Alt chords are
    // AltGr characters on some layouts.
    it.each([
        ["Ctrl+Shift+V", { key: "V", ctrlKey: true, shiftKey: true }],
        ["Ctrl+Alt+C", { key: "c", ctrlKey: true, altKey: true }],
        ["Delete", { key: "Delete" }],
        ["v", { key: "v" }],
    ])("leaves %s alone", (_name, init) => {
        const event = new KeyboardEvent("keydown", init);
        expect(isClipboardShortcut(event, markKeyFromEvent(event))).toBe(false);
    });
});
