import type { ExtraFieldSpec } from "../../../../bindings/ExtraFieldSpec";
import { elementAnnotationFieldId } from "../../../../editor/fieldIds";
import { useElementEnterInsertsParagraph } from "../../../../editor/useInsertParagraphAfterElement";
import { normalizeEditableText } from "../../../../editor/textInput";
import { useEditorFieldBinding } from "../../../../state/EditorFieldRegistry";
import { useTemplateSpecContext } from "../../../../state/TemplateSpecContext";
import { useTemplateTranslation } from "../../../../hooks/useTemplateTranslation";
import type { WrapperHostElement } from "../../../../editor/wrapperFields";
import { TextInput } from "../../../atoms/TextInput/TextInput";
import { ExtraFieldContentInput } from "./ExtraFieldContentInput";

interface ExtraFieldInputProps {
    element: WrapperHostElement;
    field: ExtraFieldSpec;
    committed: string;
    onDraftChange: (value: string) => void;
    onCommit: (value: string | unknown) => void;
}

export const ExtraFieldInput = ({
    element,
    field,
    committed,
    onDraftChange,
    onCommit,
}: ExtraFieldInputProps) => {
    const elementId = element.id;
    const enterActions = useElementEnterInsertsParagraph(elementId);
    const fieldId = elementAnnotationFieldId(elementId, element.type, field.key);
    const { spec: templateSpec } = useTemplateSpecContext();
    const t = useTemplateTranslation(templateSpec);
    const label = t(field.label);

    const handleChange = (raw: string) => {
        const next = normalizeEditableText(raw);
        onDraftChange(next);
        onCommit(next);
    };

    if (field.type === "content") {
        return (
            <ExtraFieldContentInput
                element={element}
                field={field}
                onCommit={onCommit}
            />
        );
    }

    const binding = useEditorFieldBinding<HTMLInputElement>({
        elementId,
        fieldId,
    });

    return (
        <TextInput
            {...binding}
            fullWidth
            label={label}
            placeholder={label}
            value={committed}
            onChange={(event) => handleChange(event.target.value)}
            {...enterActions}
        />
    );
};

