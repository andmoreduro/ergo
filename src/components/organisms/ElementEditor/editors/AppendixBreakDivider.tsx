import { firstAppendixBreakId, templatePlacesAppendices } from "../../../../editor/appendixBreak";
import { m } from "../../../../paraglide/messages.js";
import { useDocumentAstSelector } from "../../../../state/DocumentContext";
import { useTemplateSpecContext } from "../../../../state/TemplateSpecContext";
import type { AppendixBreakElement } from "../types";
import styles from "./AppendixBreakDivider.module.css";

/**
 * Non-editable divider for the `AppendixBreak` marker: what follows it in the
 * body is placed after the references, as the annexes.
 */
export const AppendixBreakDivider = ({
    element,
}: {
    element: AppendixBreakElement;
}) => {
    const { spec } = useTemplateSpecContext();
    const isFirstMarker = useDocumentAstSelector(
        (ast) => firstAppendixBreakId(ast) === element.id,
    );
    // Until the spec loads, assume the template has an appendices section.
    const placesAppendices = spec === null || templatePlacesAppendices(spec);
    const hint = !isFirstMarker
        ? m.editor_appendix_break_duplicate_hint()
        : placesAppendices
          ? m.editor_appendix_break_hint()
          : m.editor_appendix_break_unsupported_hint();

    return (
        <div
            className={styles.divider}
            role="separator"
            aria-label={m.editor_appendix_break_label()}
        >
            <div className={styles.rule}>
                <span className={styles.line} aria-hidden="true" />
                <span className={styles.label}>{m.editor_appendix_break_label()}</span>
                <span className={styles.line} aria-hidden="true" />
            </div>
            <span className={styles.hint}>{hint}</span>
        </div>
    );
};
