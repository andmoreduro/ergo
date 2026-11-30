import type { ActionId, Command, CommandContext } from "./types";
import { CONVERT_TO_KIND } from "../editor/convertToHandlers";
import { canConvertElement } from "../state/ast/convertElement";
import { projectInputElementId } from "../editor/fieldIds";
import { m } from "../paraglide/messages.js";

export type ElementType =
    | "heading"
    | "paragraph"
    | "table"
    | "equation"
    | "inlineEquation"
    | "quote"
    | "diagram"
    | "list"
    | "enumeration"
    | "figure"
    | "appendixBreak";

export type InsertElementOptions = {
    headingLevel?: number;
};

export interface EditorCommandDeps {
    insertElement: (elementType: ElementType, options?: InsertElementOptions) => void;
    applyRichTextMark: (mark: "bold" | "italic" | "underline") => void;
    /**
     * Run an action the editor column owns (it holds the confirm and dialog
     * state) from its context, for invocations that start outside it: the
     * menubar, the context menu.
     */
    runInEditor: (actionId: ActionId) => void;
}

/**
 * Inline atoms (inline equation, citation) go to a text caret in the body or a
 * table cell. The command is offered exactly when the insert would act: not
 * from a template form field, whose focus id says the user is there while the
 * body keeps a caret of its own, and not without a text caret to insert at (a
 * caption being edited, a selected block).
 */
const inlineAtomHasTarget = (context: CommandContext): boolean =>
    context.focusedElementId !== projectInputElementId &&
    context.inlineInsertAvailable;

const convertCommand = (
    id: keyof typeof CONVERT_TO_KIND,
    label: string,
    deps: EditorCommandDeps,
): Command => ({
    id,
    label,
    scope: "editor",
    isEnabled: (context) =>
        canConvertElement(context.focusedElementKind, CONVERT_TO_KIND[id]),
    run: () => deps.runInEditor(id),
});

export const editorCommands = (deps: EditorCommandDeps): Command[] => [
    {
        id: "editor::InsertParagraph",
        label: m.menubar_insert_paragraph(),
        scope: "editor",
        run: () => deps.insertElement("paragraph"),
    },
    {
        id: "editor::InsertHeading",
        label: m.menubar_insert_heading(),
        scope: "editor",
        run: () => deps.insertElement("heading"),
    },
    {
        id: "editor::InsertTable",
        label: m.menubar_insert_table(),
        scope: "editor",
        run: () => deps.insertElement("table"),
    },
    {
        id: "editor::InsertEquation",
        label: m.menubar_insert_equation(),
        scope: "editor",
        run: () => deps.insertElement("equation"),
    },
    {
        id: "editor::InsertBlockEquation",
        label: m.menubar_insert_block_equation(),
        scope: "editor",
        run: () => deps.insertElement("equation"),
    },
    {
        id: "editor::InsertInlineEquation",
        label: m.menubar_insert_inline_equation(),
        scope: "editor",
        isEnabled: inlineAtomHasTarget,
        run: () => deps.insertElement("inlineEquation"),
    },
    {
        id: "editor::InsertQuote",
        label: m.menubar_insert_quote(),
        scope: "editor",
        run: () => deps.insertElement("quote"),
    },
    {
        id: "editor::InsertDiagram",
        label: m.menubar_insert_diagram(),
        scope: "editor",
        run: () => deps.insertElement("diagram"),
    },
    {
        id: "editor::InsertList",
        label: m.menubar_insert_list(),
        scope: "editor",
        run: () => deps.insertElement("list"),
    },
    {
        id: "editor::InsertEnumeration",
        label: m.menubar_insert_enumeration(),
        scope: "editor",
        run: () => deps.insertElement("enumeration"),
    },
    {
        id: "editor::InsertFigure",
        label: m.menubar_insert_figure(),
        scope: "editor",
        run: () => deps.insertElement("figure"),
    },
    {
        id: "editor::InsertAppendixBreak",
        label: m.menubar_insert_appendix_break(),
        scope: "editor",
        run: () => deps.insertElement("appendixBreak"),
    },
    {
        id: "editor::DeleteElement",
        label: m.menubar_delete_element(),
        scope: "editor",
        isEnabled: (context) =>
            context.hasActiveProject &&
            context.focusedElementId !== null &&
            // Template form fields share one focus id and are not deletable.
            context.focusedElementId !== projectInputElementId,
        run: () => deps.runInEditor("editor::DeleteElement"),
    },
    convertCommand(
        "editor::ConvertToParagraph",
        m.action_editor_convert_to_paragraph(),
        deps,
    ),
    convertCommand(
        "editor::ConvertToHeading",
        m.action_editor_convert_to_heading(),
        deps,
    ),
    convertCommand(
        "editor::ConvertToEquation",
        m.action_editor_convert_to_equation(),
        deps,
    ),
    {
        id: "editor::InsertReference",
        label: m.menubar_insert_reference(),
        scope: "editor",
        isEnabled: inlineAtomHasTarget,
        run: () => deps.runInEditor("editor::InsertReference"),
    },
    {
        id: "editor::Bold",
        label: m.menubar_text_bold(),
        scope: "editor",
        run: () => deps.applyRichTextMark("bold"),
    },
    {
        id: "editor::Italic",
        label: m.menubar_text_italic(),
        scope: "editor",
        run: () => deps.applyRichTextMark("italic"),
    },
    {
        id: "editor::Underline",
        label: m.menubar_text_underline(),
        scope: "editor",
        run: () => deps.applyRichTextMark("underline"),
    },
];
