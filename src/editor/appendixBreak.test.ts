import { describe, expect, it } from "vitest";
import type { ContentSection } from "../bindings/ContentSection";
import type { DocumentAST } from "../bindings/DocumentAST";
import type { DocumentElement } from "../bindings/DocumentElement";
import { createAppendixBreak, createParagraph } from "../state/ast/defaults";
import { astReducer } from "../state/ast/reducer";
import { createTestDocumentAST } from "../test/documentAstFixture";
import { planAppendixBreakInsert } from "./appendixBreak";

const withElements = (elements: DocumentElement[]): DocumentAST => {
    const ast = createTestDocumentAST();
    return {
        ...ast,
        sections: ast.sections.map((section) =>
            section.type === "Content" ? { ...section, elements } : section,
        ),
    };
};

const contentOf = (ast: DocumentAST): ContentSection => {
    const section = ast.sections.find((entry) => entry.type === "Content");
    if (!section || section.type !== "Content") {
        throw new Error("content section missing");
    }
    return section;
};

const newIds = { appendixBreakId: "annex-break", paragraphId: "p-new" };

describe("planAppendixBreakInsert", () => {
    it.each([
        {
            name: "after a block with text, with a new paragraph to type in",
            elements: [createParagraph("Body", "p-body")],
            anchor: "p-body",
            order: ["p-body", "annex-break", "p-new"],
            caret: "p-new",
        },
        {
            name: "before the empty paragraph under the caret",
            elements: [createParagraph("Body", "p-body"), createParagraph("", "p-empty")],
            anchor: "p-empty",
            order: ["p-body", "annex-break", "p-empty"],
            caret: "p-empty",
        },
        {
            name: "after the anchor, reusing the empty paragraph that follows",
            elements: [createParagraph("Body", "p-body"), createParagraph("", "p-empty")],
            anchor: "p-body",
            order: ["p-body", "annex-break", "p-empty"],
            caret: "p-empty",
        },
        {
            name: "at the end without an anchor",
            elements: [createParagraph("Body", "p-body")],
            anchor: undefined,
            order: ["p-body", "annex-break", "p-new"],
            caret: "p-new",
        },
    ])("places the marker $name", ({ elements, anchor, order, caret }) => {
        const ast = withElements(elements);
        const plan = planAppendixBreakInsert(ast, contentOf(ast), anchor, newIds);
        if (plan.kind !== "insert") {
            throw new Error("expected an insert plan");
        }

        const next = astReducer(ast, plan.action);
        expect(contentOf(next).elements.map((element) => element.id)).toEqual(order);
        expect(plan.focusParagraphId).toBe(caret);
    });

    it("points at the existing marker instead of inserting a second one", () => {
        const ast = withElements([
            createParagraph("Body", "p-body"),
            createAppendixBreak("existing-break"),
            createParagraph("Annex", "p-annex"),
        ]);

        expect(
            planAppendixBreakInsert(ast, contentOf(ast), "p-body", newIds),
        ).toEqual({ kind: "existing", appendixBreakId: "existing-break" });
    });
});
