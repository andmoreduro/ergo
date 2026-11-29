import type { DocumentAST } from "../../bindings/DocumentAST";
import type { ProjectSettings } from "../../bindings/ProjectSettings";
import type { ReferenceEntry } from "../../bindings/ReferenceEntry";
import type { AssetEntry } from "../../bindings/AssetEntry";
import type { BundledFile } from "../../api/fileBundle";

export type LoadDocumentAction = {
  type: 'LOAD_DOCUMENT';
  payload: {
    ast: DocumentAST;
    projectFiles?: BundledFile[];
  };
};

export type UpdateProjectTitleAction = {
  type: 'UPDATE_PROJECT_TITLE';
  payload: {
    title: string;
  };
};

export type UpdateProjectSettingsAction = {
  type: 'UPDATE_PROJECT_SETTINGS';
  payload: {
    settings: ProjectSettings;
  };
};

export type UpdateTemplateVariantAction = {
  type: 'UPDATE_TEMPLATE_VARIANT';
  payload: {
    variantId: string;
  };
};

export type UpdateInputAction = {
  type: 'UPDATE_INPUT';
  payload: {
    path: string;
    value: any;
  };
};

export type InsertInputArrayItemAction = {
  type: 'INSERT_INPUT_ARRAY_ITEM';
  payload: {
    path: string;
    index: number;
    value: any;
  };
};

export type RemoveInputArrayItemAction = {
  type: 'REMOVE_INPUT_ARRAY_ITEM';
  payload: {
    path: string;
    index: number;
  };
};

export type UpdateCustomElementFieldAction = {
  type: 'UPDATE_CUSTOM_ELEMENT_FIELD';
  payload: {
    elementId: string;
    field: string;
    value: any;
  };
};

export type AddParagraphAction = {
  type: 'ADD_PARAGRAPH';
  payload: {
    sectionId: string;
    paragraphId: string;
    afterElementId?: string;
  };
};

export type AddHeadingAction = {
  type: 'ADD_HEADING';
  payload: {
    sectionId: string;
    headingId: string;
    level?: number;
    afterElementId?: string;
  };
};

export type AddTableAction = {
  type: 'ADD_TABLE';
  payload: {
    sectionId: string;
    tableId: string;
    afterElementId?: string;
  };
};

export type AddEquationAction = {
  type: 'ADD_EQUATION';
  payload: {
    sectionId: string;
    equationId: string;
    afterElementId?: string;
    syntax?: 'typst' | 'latex';
  };
};

export type AddQuoteAction = {
  type: 'ADD_QUOTE';
  payload: {
    sectionId: string;
    quoteId: string;
    afterElementId?: string;
  };
};

export type AddDiagramAction = {
  type: 'ADD_DIAGRAM';
  payload: {
    sectionId: string;
    diagramId: string;
    afterElementId?: string;
  };
};

export type AddListAction = {
  type: 'ADD_LIST';
  payload: {
    sectionId: string;
    listId: string;
    afterElementId?: string;
  };
};

export type AddEnumerationAction = {
  type: 'ADD_ENUMERATION';
  payload: {
    sectionId: string;
    enumerationId: string;
    afterElementId?: string;
  };
};

export type AddFigureAction = {
  type: 'ADD_FIGURE';
  payload: {
    sectionId: string;
    figureId: string;
    afterElementId?: string;
  };
};

/**
 * Insert the marker that starts the annexes after `afterElementId`. The caret
 * goes to paragraph `paragraphId`: an existing paragraph that follows the
 * marker, or one created empty right after it when the section lacks that id.
 */
export type AddAppendixBreakAction = {
  type: 'ADD_APPENDIX_BREAK';
  payload: {
    sectionId: string;
    appendixBreakId: string;
    paragraphId: string;
    afterElementId?: string;
  };
};

export type UpdateParagraphTextAction = {
  type: 'UPDATE_PARAGRAPH_TEXT';
  payload: {
    paragraphId: string;
    text: string;
  };
};

export type UpdateParagraphContentAction = {
  type: 'UPDATE_PARAGRAPH_CONTENT';
  payload: {
    paragraphId: string;
    content: import('../../bindings/RichText').RichText[];
  };
};

export type UpdateHeadingAction = {
  type: 'UPDATE_HEADING';
  payload: {
    headingId: string;
    text?: string;
    level?: number;
  };
};

export type UpdateHeadingContentAction = {
  type: 'UPDATE_HEADING_CONTENT';
  payload: {
    headingId: string;
    content: import('../../bindings/RichText').RichText[];
    level?: number;
  };
};

export type UpdateEquationAction = {
  type: 'UPDATE_EQUATION';
  payload: {
    equationId: string;
    latexSource?: string;
    isBlock?: boolean;
    syntax?: 'typst' | 'latex';
  };
};

export type UpdateQuoteContentAction = {
  type: 'UPDATE_QUOTE_CONTENT';
  payload: {
    quoteId: string;
    content: import('../../bindings/RichText').RichText[];
  };
};

export type UpdateQuoteAttributionAction = {
  type: 'UPDATE_QUOTE_ATTRIBUTION';
  payload: {
    quoteId: string;
    attributionText: string | null;
    attributionReferenceId: string | null;
  };
};

export type UpdateDiagramAction = {
  type: 'UPDATE_DIAGRAM';
  payload: {
    diagramId: string;
    mermaidSource?: string;
    assetId?: string | null;
    caption?: string;
    placement?: string;
  };
};

export type UpdateListItemAction = {
  type: 'UPDATE_LIST_ITEM';
  payload: {
    listId: string;
    itemPath: number[];
    content: import('../../bindings/RichText').RichText[];
  };
};

export type UpdateEnumerationItemAction = {
  type: 'UPDATE_ENUMERATION_ITEM';
  payload: {
    enumerationId: string;
    itemPath: number[];
    content: import('../../bindings/RichText').RichText[];
  };
};

export type UpdateTableCellAction = {
  type: 'UPDATE_TABLE_CELL';
  payload: {
    tableId: string;
    rowIndex: number;
    colIndex: number;
    elements: import('../../bindings/DocumentElement').DocumentElement[];
  };
};

export type AddTableRowAction = {
  type: 'ADD_TABLE_ROW';
  payload: {
    tableId: string;
    rowIndex?: number;
  };
};

export type RemoveTableRowAction = {
  type: 'REMOVE_TABLE_ROW';
  payload: {
    tableId: string;
    rowIndex: number;
  };
};

export type AddTableColumnAction = {
  type: 'ADD_TABLE_COLUMN';
  payload: {
    tableId: string;
    colIndex?: number;
  };
};

export type RemoveTableColumnAction = {
  type: 'REMOVE_TABLE_COLUMN';
  payload: {
    tableId: string;
    colIndex: number;
  };
};

export type UpdateTableColumnSizeAction = {
  type: 'UPDATE_TABLE_COLUMN_SIZE';
  payload: {
    tableId: string;
    colIndex: number;
    size: string;
  };
};

export type UpdateFigureAction = {
  type: 'UPDATE_FIGURE';
  payload: {
    figureId: string;
    caption?: string;
    placement?: string;
    bodyText?: string;
    /** `null` detaches the linked asset; `undefined` leaves it unchanged. */
    assetId?: string | null;
  };
};

export type UpdateElementExtraFieldAction = {
  type: 'UPDATE_ELEMENT_EXTRA_FIELD';
  payload: {
    elementId: string;
    fieldKey: string;
    fieldValue: unknown;
  };
};

export type AddReferenceAction = {
  type: 'ADD_REFERENCE';
  payload: {
    reference: ReferenceEntry;
  };
};

export type UpdateReferenceAction = {
  type: 'UPDATE_REFERENCE';
  payload: {
    reference: ReferenceEntry;
  };
};

export type RemoveReferenceAction = {
  type: 'REMOVE_REFERENCE';
  payload: {
    referenceId: string;
  };
};

export type AddAssetAction = {
  type: 'ADD_ASSET';
  payload: {
    asset: AssetEntry;
  };
};

export type UpdateAssetAction = {
  type: 'UPDATE_ASSET';
  payload: {
    asset: AssetEntry;
  };
};

export type RemoveAssetAction = {
  type: 'REMOVE_ASSET';
  payload: {
    assetId: string;
  };
};

export type RemoveElementAction = {
  type: 'REMOVE_ELEMENT';
  payload: {
    elementId: string;
  };
};

export type DuplicateElementAction = {
  type: 'DUPLICATE_ELEMENT';
  payload: {
    elementId: string;
  };
};

export type ConvertElementAction = {
  type: 'CONVERT_ELEMENT';
  payload: {
    elementId: string;
    targetKind: 'Paragraph' | 'Heading' | 'Table' | 'Equation' | 'Figure' | 'Quote' | 'List' | 'Enumeration';
    headingLevel?: number;
  };
};

export type ASTAction =
  | LoadDocumentAction
  | UpdateProjectTitleAction
  | UpdateProjectSettingsAction
  | UpdateTemplateVariantAction
  | UpdateInputAction
  | InsertInputArrayItemAction
  | RemoveInputArrayItemAction
  | UpdateCustomElementFieldAction
  | AddParagraphAction
  | AddHeadingAction
  | AddTableAction
  | AddEquationAction
  | AddQuoteAction
  | AddDiagramAction
  | AddListAction
  | AddEnumerationAction
  | AddFigureAction
  | AddAppendixBreakAction
  | UpdateParagraphTextAction
  | UpdateParagraphContentAction
  | UpdateHeadingAction
  | UpdateHeadingContentAction
  | UpdateEquationAction
  | UpdateQuoteContentAction
  | UpdateQuoteAttributionAction
  | UpdateDiagramAction
  | UpdateListItemAction
  | UpdateEnumerationItemAction
  | UpdateTableCellAction
  | AddTableRowAction
  | RemoveTableRowAction
  | AddTableColumnAction
  | RemoveTableColumnAction
  | UpdateTableColumnSizeAction
  | UpdateFigureAction
  | UpdateElementExtraFieldAction
  | AddReferenceAction
  | UpdateReferenceAction
  | RemoveReferenceAction
  | AddAssetAction
  | UpdateAssetAction
  | RemoveAssetAction
  | RemoveElementAction
  | DuplicateElementAction
  | ConvertElementAction;
