import type { ActionHandlerMap } from "../../actions/runtime";
import type { ActionInvocation } from "../../bindings/ActionInvocation";
import type { ElementType } from "../../commands/editorCommands";
import { tryBodyContentInsert, type BodyEditorInsertDeps } from "../bodyContentInsert";
import {
    getActiveBodyView,
    getActiveTableCellEditor,
    getBodyAstDispatch,
} from "./activeView";
import { selectCurrentElement } from "./bodySelection";
import { enterLockedWholeBlock } from "./bodyTableCommands";
import { editorKeyActionHandlers } from "./editorKeyActions";
import {
    isActiveTableCellEditing,
    TABLE_CELL_FORBIDDEN_ACTION_IDS,
} from "./table/tableCellInsertPolicy";
import {
    moveTableCellSelection,
    runMergeTableCells,
    runSplitTableCell,
    type TableCellDirection,
} from "./table/tableCellNavigation";
import { getActiveTableCellCoords } from "./table/tableStructureBridge";

const withBodyView = (
    run: (
        view: NonNullable<ReturnType<typeof getActiveBodyView>>,
    ) => boolean,
): (() => boolean) => {
    return () => {
        const view = getActiveBodyView();
        if (!view) {
            return false;
        }
        if (!view.hasFocus()) {
            view.focus();
        }
        return run(view);
    };
};

const withActiveTableCellEditor = (
    run: (view: NonNullable<ReturnType<typeof getActiveTableCellEditor>>) => boolean,
): (() => boolean) => {
    return () => {
        if (!isActiveTableCellEditing()) {
            return false;
        }
        const cellView = getActiveTableCellEditor();
        if (!cellView) {
            return false;
        }
        if (!cellView.hasFocus()) {
            cellView.focus();
        }
        return run(cellView);
    };
};

const withTableCellMove = (direction: TableCellDirection): (() => boolean) =>
    withActiveTableCellEditor((view) => moveTableCellSelection(view, direction));

const bodyInsertHandler =
    (deps: BodyEditorInsertDeps, elementType: ElementType) =>
    (invocation: ActionInvocation): boolean => {
        if (tryBodyContentInsert(deps, elementType, undefined, invocation.payload)) {
            return true;
        }
        return false;
    };

const insertHandlers = (deps: BodyEditorInsertDeps): ActionHandlerMap => ({
    "editor::InsertParagraph": bodyInsertHandler(deps, "paragraph"),
    "editor::InsertHeading": bodyInsertHandler(deps, "heading"),
    "editor::InsertQuote": bodyInsertHandler(deps, "quote"),
    "editor::InsertList": bodyInsertHandler(deps, "list"),
    "editor::InsertEnumeration": bodyInsertHandler(deps, "enumeration"),
    "editor::InsertTable": bodyInsertHandler(deps, "table"),
    "editor::InsertEquation": bodyInsertHandler(deps, "equation"),
    "editor::InsertBlockEquation": bodyInsertHandler(deps, "equation"),
    "editor::InsertInlineEquation": bodyInsertHandler(deps, "inlineEquation"),
    "editor::InsertFigure": bodyInsertHandler(deps, "figure"),
    "editor::InsertDiagram": bodyInsertHandler(deps, "diagram"),
});

const tableCellForbiddenHandlers = (): ActionHandlerMap => {
    const handlers: ActionHandlerMap = {};
    for (const id of TABLE_CELL_FORBIDDEN_ACTION_IDS) {
        handlers[id] = () => isActiveTableCellEditing();
    }
    return handlers;
};

export const bodyEditorActionHandlers = (
    deps: BodyEditorInsertDeps,
): ActionHandlerMap => ({
    ...insertHandlers(deps),
    ...tableCellForbiddenHandlers(),
    ...editorKeyActionHandlers(),
    "editor::SelectCurrentElement": withBodyView((view) =>
        selectCurrentElement(view.state, view.dispatch.bind(view)),
    ),
    "editor::EnterTable": () => {
        const view = getActiveBodyView();
        if (!view) {
            return false;
        }
        return enterLockedWholeBlock(view);
    },
    "editor::MoveTableCellLeft": withTableCellMove("left"),
    "editor::MoveTableCellRight": withTableCellMove("right"),
    "editor::MoveTableCellUp": withTableCellMove("up"),
    "editor::MoveTableCellDown": withTableCellMove("down"),
    "editor::MergeTableCells": withActiveTableCellEditor(runMergeTableCells),
    "editor::SplitTableCell": withActiveTableCellEditor(runSplitTableCell),
    "editor::AddTableRow": () => {
        const coords = getActiveTableCellCoords();
        const dispatch = getBodyAstDispatch();
        if (!coords || !dispatch) {
            return false;
        }
        dispatch({
            type: "ADD_TABLE_ROW",
            payload: { tableId: coords.tableId, rowIndex: coords.row + 1 },
        });
        return true;
    },
    "editor::AddTableColumn": () => {
        const coords = getActiveTableCellCoords();
        const dispatch = getBodyAstDispatch();
        if (!coords || !dispatch) {
            return false;
        }
        dispatch({
            type: "ADD_TABLE_COLUMN",
            payload: { tableId: coords.tableId, colIndex: coords.col + 1 },
        });
        return true;
    },
    "editor::RemoveTableRow": () => {
        const coords = getActiveTableCellCoords();
        const dispatch = getBodyAstDispatch();
        if (!coords || !dispatch) {
            return false;
        }
        dispatch({
            type: "REMOVE_TABLE_ROW",
            payload: { tableId: coords.tableId, rowIndex: coords.row },
        });
        return true;
    },
    "editor::RemoveTableColumn": () => {
        const coords = getActiveTableCellCoords();
        const dispatch = getBodyAstDispatch();
        if (!coords || !dispatch) {
            return false;
        }
        dispatch({
            type: "REMOVE_TABLE_COLUMN",
            payload: { tableId: coords.tableId, colIndex: coords.col },
        });
        return true;
    },
});
