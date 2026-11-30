import { describe, expect, it, vi } from "vitest";
import type { DocumentElement } from "../bindings/DocumentElement";
import type { ASTAction } from "../state/ast/actions";
import { createTable } from "../state/ast/defaults";
import { convertToHandlers } from "./convertToHandlers";

const paragraph = (id: string): DocumentElement => ({
    type: "Paragraph",
    id,
    content: [],
});

const run = (
    focused: DocumentElement | null,
    actionId: "editor::ConvertToParagraph" | "editor::ConvertToHeading" | "editor::ConvertToEquation",
) => {
    const dispatch = vi.fn();
    const handlers = convertToHandlers(
        () => focused,
        dispatch as unknown as (action: ASTAction) => void,
    );
    const handled = handlers[actionId]?.({ id: actionId, payload: null });
    return { handled, dispatch };
};

describe("convertToHandlers", () => {
    it("converts the focused text block, keeping its id", () => {
        for (const [actionId, targetKind] of [
            ["editor::ConvertToHeading", "Heading"],
            ["editor::ConvertToEquation", "Equation"],
        ] as const) {
            const { handled, dispatch } = run(paragraph("el-1"), actionId);
            expect(handled).toBe(true);
            expect(dispatch).toHaveBeenCalledWith({
                type: "CONVERT_ELEMENT",
                payload: { elementId: "el-1", targetKind },
            });
        }
    });

    // Nothing to convert: no focused element, the same kind, or a block whose
    // content (cells, an image) a conversion would discard.
    it.each([
        ["no focused element", null],
        ["a block of the target kind", paragraph("el-1")],
        ["a table", createTable(2, 2, "table-1")],
    ] as const)("does nothing for %s", (_name, focused) => {
        const { handled, dispatch } = run(focused, "editor::ConvertToParagraph");
        expect(handled).toBe(false);
        expect(dispatch).not.toHaveBeenCalled();
    });
});
