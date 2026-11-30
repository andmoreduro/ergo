import type { ActionHandlerMap } from "../actions/runtime";
import type { DocumentElement } from "../bindings/DocumentElement";
import type { ASTAction } from "../state/ast/actions";
import {
    canConvertElement,
    type ConvertibleElementKind,
} from "../state/ast/convertElement";

/**
 * The `editor::ConvertTo*` actions turn the focused text block into another
 * kind through the CONVERT_ELEMENT reducer action, keeping the element id so
 * labels, references and source maps stay valid. They are offered in the
 * command palette and take a shortcut from the keymap settings; none ships with
 * one.
 *
 * The target kind is implicit in the action id (no payload), so this is a
 * fixed mapping rather than a payload parse.
 */
export const CONVERT_TO_KIND = {
    "editor::ConvertToParagraph": "Paragraph",
    "editor::ConvertToHeading": "Heading",
    "editor::ConvertToEquation": "Equation",
} as const satisfies Partial<Record<keyof ActionHandlerMap, ConvertibleElementKind>>;

/**
 * Build the ConvertTo* handler map. Injecting the focused-element lookup and
 * the AST dispatcher keeps this testable without mounting the editor.
 */
export const convertToHandlers = (
    getFocusedElement: () => DocumentElement | null,
    dispatchAst: (action: ASTAction) => void,
): ActionHandlerMap => {
    const handlers: ActionHandlerMap = {};
    for (const [actionId, targetKind] of Object.entries(CONVERT_TO_KIND)) {
        handlers[actionId as keyof typeof CONVERT_TO_KIND] = () => {
            const focused = getFocusedElement();
            if (!focused || !canConvertElement(focused.type, targetKind)) {
                return false;
            }
            dispatchAst({
                type: "CONVERT_ELEMENT",
                payload: { elementId: focused.id, targetKind },
            });
            return true;
        };
    }
    return handlers;
};
