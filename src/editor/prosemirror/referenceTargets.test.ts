import { describe, expect, it } from "vitest";
import { bodySchema } from "./schema";
import {
    missingReferenceDecorations,
    setReferenceTargets,
} from "./referenceTargets";

const chip = (referenceId: string) =>
    bodySchema.nodes.reference.create({ referenceId, label: referenceId });

describe("missingReferenceDecorations", () => {
    it("marks only the chips whose target is not in the document", () => {
        const doc = bodySchema.nodes.doc.create(null, [
            bodySchema.nodes.paragraph.create({ id: "p-1" }, [
                bodySchema.text("See "),
                chip("figure-1"),
                bodySchema.text(" and "),
                chip("entry-gone"),
            ]),
        ]);

        setReferenceTargets(new Set(["figure-1"]));
        const marked = missingReferenceDecorations(doc).find();
        expect(marked).toHaveLength(1);
        expect(doc.nodeAt(marked[0]!.from)?.attrs.referenceId).toBe("entry-gone");

        setReferenceTargets(new Set(["figure-1", "entry-gone"]));
        expect(missingReferenceDecorations(doc).find()).toHaveLength(0);
    });
});
