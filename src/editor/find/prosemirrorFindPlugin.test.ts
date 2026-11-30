import { describe, expect, it } from "vitest";
import { EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { bodySchema } from "../prosemirror/schema";
import { replaceProseMirrorMatchAtSelection } from "./prosemirrorFindPlugin";

/** One paragraph; text starts at document position 1. */
const stateWithText = (text: string, from: number, to = from): EditorState => {
    const doc = bodySchema.nodes.doc.create(null, [
        bodySchema.nodes.paragraph.create(
            { elementId: "p1" },
            bodySchema.text(text),
        ),
    ]);
    return EditorState.create({
        doc,
        selection: TextSelection.create(doc, from, to),
    });
};

const replaceAtSelection = (
    state: EditorState,
    query: string,
    replacement: string,
): { replaced: boolean; text: string } => {
    let next = state;
    const replaced = replaceProseMirrorMatchAtSelection(
        state,
        (tr: Transaction) => {
            next = state.apply(tr);
        },
        query,
        replacement,
    );
    return { replaced, text: next.doc.textContent };
};

describe("replaceProseMirrorMatchAtSelection", () => {
    it("replaces the selected match, not an earlier one", () => {
        // "uno dos uno": select the second "uno" (document find navigated there).
        const state = stateWithText("uno dos uno", 9, 12);
        expect(replaceAtSelection(state, "UNO", "tres")).toEqual({
            replaced: true,
            text: "uno dos tres",
        });
    });

    it("falls back to the first match at or after a bare caret", () => {
        // Table cell editors only receive a caret at the match start.
        const state = stateWithText("uno dos uno", 5);
        expect(replaceAtSelection(state, "uno", "tres")).toEqual({
            replaced: true,
            text: "uno dos tres",
        });
    });

    it("leaves the document alone without a match after the caret", () => {
        const state = stateWithText("uno dos", 5);
        expect(replaceAtSelection(state, "uno", "tres")).toEqual({
            replaced: false,
            text: "uno dos",
        });
    });
});
