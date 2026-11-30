import { useCallback } from "react";
import { useActionSurface, type ActionSurfaceProps } from "../actions/actionSurfaces";
import { useDocumentActions, useDocumentAstStore } from "../state/DocumentContext";
import { insertParagraphAfterElement } from "./insertParagraphAfterElement";

export const useInsertParagraphAfterElement = (afterElementId: string) => {
    // Read the AST imperatively at call time so element editors don't subscribe
    // to (and re-render on) every AST commit just to hold a fresh snapshot.
    const { dispatch, setDocumentFocus } = useDocumentActions();
    const astStore = useDocumentAstStore();

    return useCallback(() => {
        insertParagraphAfterElement(
            astStore.getSnapshot(),
            dispatch,
            setDocumentFocus,
            afterElementId,
        );
    }, [afterElementId, astStore, dispatch, setDocumentFocus]);
};

/**
 * Action surface for a single-line field of a block element: confirming it
 * (`core::Confirm`, Enter) starts a paragraph after the element.
 */
export const useElementEnterInsertsParagraph = (
    afterElementId: string,
): ActionSurfaceProps => {
    const insertAfter = useInsertParagraphAfterElement(afterElementId);

    return useActionSurface({ "core::Confirm": () => insertAfter() });
};
