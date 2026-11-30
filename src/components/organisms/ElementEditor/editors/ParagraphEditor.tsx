import { useActionSurface } from "../../../../actions/actionSurfaces";
import { caretPlainOffsetFromSelection } from "../../../../richText/richText";
import { richTextFieldId } from "../../../../editor/fieldIds";
import { insertParagraphAfterElement } from "../../../../editor/insertParagraphAfterElement";
import { paragraphHasText } from "../../../../editor/fieldNavigation";
import { normalizeRichTextContent } from "../../../../editor/textInput";
import { useDeferredRichTextCommit } from "../../../../editor/useDeferredRichTextCommit";
import { useEditorNavigation } from "../../../../editor/EditorNavigationContext";
import {
    useDocumentActions,
    useDocumentAstStore,
} from "../../../../state/DocumentContext";
import { useEditorFieldBinding } from "../../../../state/EditorFieldRegistry";
import { RichTextField } from "../../../molecules/RichTextField/RichTextField";
import type { ParagraphElement } from "../types";

export const ParagraphEditor = ({ element }: { element: ParagraphElement }) => {
    // Stable actions + imperative AST reads: this editor must not re-render on
    // every body keystroke elsewhere in the document.
    const { dispatch, setDocumentFocus } = useDocumentActions();
    const astStore = useDocumentAstStore();
    const { removeContentElement } = useEditorNavigation();
    const fieldId = richTextFieldId(element.id);
    const { content, setDraft, shouldCommit } = useDeferredRichTextCommit(
        element.id,
        element.content,
    );
    const textField = useEditorFieldBinding<HTMLDivElement>({
        elementId: element.id,
        fieldId,
    });

    const handleEnter = () => {
        if (!paragraphHasText(content)) {
            return;
        }

        insertParagraphAfterElement(
            astStore.getSnapshot(),
            dispatch,
            setDocumentFocus,
            element.id,
        );
    };

    // Deleting backward in an empty paragraph, with the caret at its start,
    // removes the paragraph.
    const removeWhenEmpty = (root: HTMLElement | null): boolean => {
        if (!root || paragraphHasText(content)) {
            return false;
        }

        const selection = document.getSelection();
        if (!selection || !root.contains(selection.anchorNode)) {
            return false;
        }

        if (caretPlainOffsetFromSelection(root, selection) !== 0) {
            return false;
        }

        removeContentElement(astStore.getSnapshot(), element.id);
        return true;
    };

    const actions = useActionSurface({
        "core::Confirm": () => handleEnter(),
        "core::DeleteBackward": (_invocation, trigger) =>
            removeWhenEmpty(
                trigger?.event.target instanceof HTMLElement
                    ? trigger.event.target
                    : null,
            ),
    });

    return (
        <RichTextField
            variant="document"
            content={content}
            fieldBinding={textField}
            onChange={(next) => {
                const normalized = normalizeRichTextContent(next);
                setDraft(normalized);
                if (shouldCommit(normalized)) {
                    dispatch({
                        type: "UPDATE_PARAGRAPH_CONTENT",
                        payload: {
                            paragraphId: element.id,
                            content: next,
                        },
                    });
                }
            }}
            actions={actions}
        />
    );
};

