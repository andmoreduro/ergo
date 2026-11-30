import type { DocumentAST } from "../bindings/DocumentAST";
import type { Quote } from "../bindings/Quote";
import type { RichText } from "../bindings/RichText";

/** Fields that point at a bibliography entry from the document content. */
const RICH_TEXT_CITATION_KEYS = [
    "reference_id",
    "quote_attribution_reference_id",
] as const satisfies readonly (keyof RichText)[];
const QUOTE_CITATION_KEY = "attribution_reference_id" satisfies keyof Quote;

const CITATION_KEYS: readonly string[] = [
    ...RICH_TEXT_CITATION_KEYS,
    QUOTE_CITATION_KEY,
];

/**
 * Whether the document cites the bibliography entry: an inline citation, or a
 * quote attributed to it, anywhere in the body (table cells and figure bodies
 * included) or in the template inputs.
 */
export const isReferenceCited = (ast: DocumentAST, referenceId: string): boolean => {
    const cites = (value: unknown): boolean => {
        if (Array.isArray(value)) {
            return value.some(cites);
        }
        if (value === null || typeof value !== "object") {
            return false;
        }
        const record = value as Record<string, unknown>;
        return (
            CITATION_KEYS.some((key) => record[key] === referenceId) ||
            Object.values(record).some(cites)
        );
    };
    return cites(ast.sections) || cites(ast.inputs);
};
