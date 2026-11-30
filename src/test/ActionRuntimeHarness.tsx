import { useMemo, type ReactNode } from "react";
import { FocusableActionContext } from "../actions/contexts/FocusableActionContext";
import { rootKeyActionHandlers } from "../actions/keyActions";
import {
    ActionContextProvider,
    ActionRuntimeProvider,
    type ActionHandlerMap,
} from "../actions/runtime";
import type { BodyEditorInsertDeps } from "../editor/bodyContentInsert";
import { bodyEditorActionHandlers } from "../editor/prosemirror/bodyEditorActions";

/**
 * The action runtime with the root of the context tree: the key actions end
 * there, where the key's own default in the webview is the action.
 */
export const ActionRuntimeHarness = ({ children }: { children?: ReactNode }) => {
    const rootHandlers = useMemo(() => rootKeyActionHandlers(), []);
    return (
        <ActionRuntimeProvider>
            <ActionContextProvider id="app" contexts={["app"]} handlers={rootHandlers}>
                {children}
            </ActionContextProvider>
        </ActionRuntimeProvider>
    );
};

/** The editor column never lets Tab leave through the webview's focus order. */
const EDITOR_COLUMN_HANDLERS: ActionHandlerMap = {
    "core::FocusNext": () => true,
    "core::FocusPrevious": () => true,
};

const EDITOR_CONTEXTS = ["editor"];
const BODY_CONTEXTS = ["body", "editor"];

/**
 * The context tree around a body editor built outside React: app, the editor
 * column and the body with its real action handlers. The body claims the
 * focused context, as it does while the caret is in it.
 */
export const BodyRuntimeHarness = ({ children }: { children?: ReactNode }) => {
    const bodyHandlers = useMemo(
        () => bodyEditorActionHandlers({} as BodyEditorInsertDeps),
        [],
    );
    return (
        <ActionRuntimeHarness>
            <ActionContextProvider
                id="editor"
                contexts={EDITOR_CONTEXTS}
                handlers={EDITOR_COLUMN_HANDLERS}
            >
                <FocusableActionContext
                    id="body"
                    contexts={BODY_CONTEXTS}
                    handlers={bodyHandlers}
                >
                    {children}
                </FocusableActionContext>
            </ActionContextProvider>
        </ActionRuntimeHarness>
    );
};
