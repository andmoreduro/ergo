import { elementExtraFieldFieldId } from "../../../../editor/fieldIds";
import { useDeferredTextCommit } from "../../../../editor/useDeferredTextCommit";
import { useElementEnterInsertsParagraph } from "../../../../editor/useInsertParagraphAfterElement";
import { normalizeEditableText } from "../../../../editor/textInput";
import { useEditorFieldBinding } from "../../../../state/EditorFieldRegistry";
import type { useDocumentAst } from "../../../../state/DocumentContext";
import { Textarea } from "../../../atoms/Textarea/Textarea";

export const CustomElementFieldInput = ({
    elementId,
    fieldKey,
    label,
    committed,
    dispatch,
}: {
    elementId: string;
    fieldKey: string;
    label: string;
    committed: string;
    dispatch: ReturnType<typeof useDocumentAst>["dispatch"];
}) => {
    const { draft, setDraft, shouldCommit } = useDeferredTextCommit(committed);
    const enterActions = useElementEnterInsertsParagraph(elementId);
    const fieldId = elementExtraFieldFieldId(elementId, fieldKey);
    const binding = useEditorFieldBinding<HTMLTextAreaElement>({
        elementId,
        fieldId,
    });

    return (
        <Textarea
            {...binding}
            fullWidth
            label={label}
            placeholder={label}
            value={draft}
            {...enterActions}
            onChange={(event) => {
                const next = normalizeEditableText(event.target.value);
                setDraft(next);
                if (shouldCommit(next)) {
                    dispatch({
                        type: "UPDATE_CUSTOM_ELEMENT_FIELD",
                        payload: {
                            elementId,
                            field: fieldKey,
                            value: next,
                        },
                    });
                }
            }}
        />
    );
};

