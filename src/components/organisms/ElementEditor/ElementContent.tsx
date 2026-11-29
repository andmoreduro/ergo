import type { DocumentElement } from "../../../bindings/DocumentElement";
import { AppendixBreakDivider } from "./editors/AppendixBreakDivider";
import { CustomElementEditor } from "./editors/CustomElementEditor";
import { DiagramEditor } from "./editors/DiagramEditor";
import { EquationEditor } from "./editors/EquationEditor";
import { FigureEditor } from "./editors/FigureEditor";
import { HeadingEditor } from "./editors/HeadingEditor";
import { EnumerationEditor, ListEditor } from "./editors/ListEditors";
import { ParagraphEditor } from "./editors/ParagraphEditor";
import { QuoteEditor } from "./editors/QuoteEditor";

export const ElementContent = ({ element }: { element: DocumentElement }) => {
    if (element.type === "Heading") {
        return <HeadingEditor element={element} />;
    }

    if (element.type === "Paragraph") {
        return <ParagraphEditor element={element} />;
    }

    if (element.type === "Equation") {
        return <EquationEditor element={element} />;
    }

    if (element.type === "Quote") {
        return <QuoteEditor element={element} />;
    }

    if (element.type === "List") {
        return <ListEditor element={element} />;
    }

    if (element.type === "Enumeration") {
        return <EnumerationEditor element={element} />;
    }

    if (element.type === "Custom") {
        return <CustomElementEditor element={element} />;
    }

    if (element.type === "Figure") {
        return <FigureEditor element={element} />;
    }

    if (element.type === "Diagram") {
        return <DiagramEditor element={element} />;
    }

    if (element.type === "AppendixBreak") {
        return <AppendixBreakDivider element={element} />;
    }

    return null;
};

