import {
    createContext,
    type CSSProperties,
    type ReactNode,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { TauriApi } from "../api/tauri";
import { buildActionContextSnapshot } from "../editor/buildActionContextSnapshot";
import {
    isHistoryRedoShortcut,
    isHistoryUndoShortcut,
} from "../editor/historyShortcuts";
import { captureBodyTabKey, getActiveBodyView } from "../editor/prosemirror/activeView";
import { runBodyTab } from "../editor/prosemirror/bodyTabCommand";
import { isActiveTableCellEditing } from "../editor/prosemirror/table/tableCellInsertPolicy";
import {
    isAltGrStyleChord,
    normalizeShortcutKey,
    resolveShortcutKey,
    shortcutChordModifiers,
} from "../editor/shortcutKeyFromKeyboardEvent";
import {
    isClipboardShortcut,
    isElementSettingsShortcut,
    isFindNavShortcut,
    isFindShortcut,
    isMarkShortcut,
    isTableCellNavShortcut,
    isTableMergeShortcut,
    isTableSplitShortcut,
    isZoomShortcut,
} from "../editor/nativeChordGuards";
import type { ActionContextNode } from "../bindings/ActionContextNode";
import type { ActionContextSnapshot } from "../bindings/ActionContextSnapshot";
import type { ActionId } from "../bindings/ActionId";
import type { ActionInvocation } from "../bindings/ActionInvocation";
import type { LogicalKeyEvent } from "../bindings/LogicalKeyEvent";
import type { PayloadOf } from "../commands/actionPayloads";

export type ActionHandler = (
    invocation: ActionInvocation,
) => boolean | void | Promise<boolean | void>;

export type ActionHandlerMap = Partial<Record<ActionId, ActionHandler>>;

/**
 * A handler narrowed to a specific action id's payload type. Register via
 * `typedHandler("editor::RemoveTableRow", (payload) => { ... })` so the
 * payload is typed without a runtime cast. Falls back to `unknown` for
 * unmapped action ids.
 */
export type TypedActionHandler<Id extends ActionId> = (
    payload: PayloadOf<Id> | null,
    invocation: ActionInvocation,
) => boolean | void | Promise<boolean | void>;

/**
 * Wrap a typed handler so it can be registered in an `ActionHandlerMap`.
 * The typed handler receives the narrowed payload; the wrapper handles the
 * `unknown → PayloadOf` cast at the boundary.
 */
export const typedHandler = <Id extends ActionId>(
    _id: Id,
    handler: TypedActionHandler<Id>,
): ActionHandler => (invocation) =>
    handler(invocation.payload as PayloadOf<Id> | null, invocation);

interface RegisteredContextNode extends ActionContextNode {
    handlers: ActionHandlerMap;
}

export interface DispatchActionOptions {
    /**
     * Start the handler walk at this context instead of the focused one. The
     * command palette uses it so a command runs against the context that was
     * focused before the palette opened, not against the palette dialog.
     */
    fromContextId?: string | null;
}

interface ActionRuntimeValue {
    dispatchAction: (
        invocation: ActionInvocation,
        options?: DispatchActionOptions,
    ) => Promise<boolean>;
    registerContext: (node: RegisteredContextNode) => void;
    unregisterContext: (id: string) => void;
    setFocusedContext: (id: string) => void;
    getSnapshot: (options?: { includeInputContext?: boolean }) => ActionContextSnapshot;
}

const ActionRuntimeContext = createContext<ActionRuntimeValue | null>(null);
const ParentActionContext = createContext<string | null>(null);

const contextHostStyle: CSSProperties = { display: "contents" };

const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) {
        return false;
    }

    return Boolean(
        target.closest(
            "input, textarea, select, [contenteditable='true'], [contenteditable='']",
        ),
    );
};

/**
 * Elements that consume raw keystrokes (the keymap recorder) opt out of the
 * runtime with this attribute: no shortcut resolves while they have focus.
 */
export const KEY_CAPTURE_ATTRIBUTE = "data-ergo-key-capture";

export const isKeyCaptureTarget = (target: EventTarget | null): boolean =>
    target instanceof Element &&
    Boolean(target.closest(`[${KEY_CAPTURE_ATTRIBUTE}="true"]`));

/** Content column (`ActionContextProvider` id `editor`). Tab must not leave via browser focus navigation. */
const EDITOR_COLUMN_SELECTOR = '[data-action-context-id="editor"]';

const isInEditorColumn = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement &&
    Boolean(target.closest(EDITOR_COLUMN_SELECTOR));

const eventToLogicalKeyEvent = (event: KeyboardEvent): LogicalKeyEvent => ({
    window_id: "main",
    key: resolveShortcutKey(event),
    modifiers: shortcutChordModifiers(event),
});

export const ActionRuntimeProvider = ({ children }: { children: ReactNode }) => {
    const nodesRef = useRef(new Map<string, RegisteredContextNode>());
    const [focusedContextId, setFocusedContextId] = useState<string>("app");
    const pendingFallbackTimeoutRef = useRef<number | null>(null);

    const registerContext = useCallback((node: RegisteredContextNode) => {
        nodesRef.current.set(node.id, node);
    }, []);

    const unregisterContext = useCallback((id: string) => {
        nodesRef.current.delete(id);
    }, []);

    const setFocusedContext = useCallback((id: string) => {
        setFocusedContextId(id);
    }, []);

    const getSnapshot = useCallback(
        (options?: { includeInputContext?: boolean }): ActionContextSnapshot => {
            const nodes = Array.from(nodesRef.current.values()).map(
                ({ handlers: _handlers, ...node }) => node,
            );
            const focusId =
                nodesRef.current.has(focusedContextId) || focusedContextId === "app"
                    ? focusedContextId
                    : "app";

            if (options?.includeInputContext) {
                nodes.push({
                    id: "active-input",
                    parent_id: focusId,
                    contexts: ["input"],
                    attributes: {},
                });

                return {
                    window_id: "main",
                    focused_context_id: "active-input",
                    nodes,
                };
            }

            return {
                window_id: "main",
                focused_context_id: focusId,
                nodes,
            };
        },
        [focusedContextId],
    );

    const dispatchAction = useCallback(
        async (invocation: ActionInvocation, options?: DispatchActionOptions) => {
            let currentId: string | null =
                options?.fromContextId ??
                getSnapshot().focused_context_id ??
                focusedContextId;

            while (currentId) {
                const node = nodesRef.current.get(currentId);
                const handler = node?.handlers[invocation.id];
                if (handler) {
                    const handled = await handler(invocation);
                    if (handled !== false) {
                        return true;
                    }
                }
                currentId = node?.parent_id ?? null;
            }

            return false;
        },
        [focusedContextId, getSnapshot],
    );

    useEffect(() => {
        const clearPendingFallback = () => {
            if (pendingFallbackTimeoutRef.current !== null) {
                window.clearTimeout(pendingFallbackTimeoutRef.current);
                pendingFallbackTimeoutRef.current = null;
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            const markKey = normalizeShortcutKey(event.key);
            const isUndoShortcut = isHistoryUndoShortcut(event, markKey);
            const isRedoShortcut = isHistoryRedoShortcut(event, markKey);

            if (typeof TauriApi.resolveKeyEvent !== "function") {
                return;
            }

            // A key recorder owns every keystroke while focused; resolving
            // shortcuts here would fire the very action being rebound.
            if (isKeyCaptureTarget(event.target)) {
                return;
            }

            clearPendingFallback();

            const tabKey = normalizeShortcutKey(event.key) === "tab";
            const inEditorColumn = isInEditorColumn(event.target);
            if (tabKey) {
                captureBodyTabKey(event);
                if (inEditorColumn) {
                    const view = getActiveBodyView();
                    const targetNode =
                        event.target instanceof Node ? event.target : null;
                    const inBodySurface =
                        view !== null &&
                        targetNode !== null &&
                        view.dom.contains(targetNode);
                    // Run before preventDefault: in WebView, swallowing Tab in capture
                    // can prevent ProseMirror from seeing the key at all (Ctrl+Enter
                    // is not swallowed and worked).
                    if (inBodySurface) {
                        const handled = runBodyTab(view, {
                            shiftKey: event.shiftKey,
                            ctrlKey: event.ctrlKey,
                            metaKey: event.metaKey,
                        });
                        if (handled) {
                            event.preventDefault();
                            event.stopPropagation();
                            return;
                        }
                    }
                    event.preventDefault();
                }
            }

            const logicalEvent = eventToLogicalKeyEvent(event);
            const targetIsEditable = isEditableTarget(event.target);
            // Suppress the browser default for app shortcuts when focus is not on
            // an editable surface. Track that we did this ourselves so the resolver
            // below can still run — its `defaultPrevented` bail is meant to detect a
            // synchronous downstream handler (ProseMirror/input), not our own call.
            let preventedBySelf = false;
            if (
                isFindShortcut(event, markKey) ||
                isFindNavShortcut(event, markKey) ||
                isElementSettingsShortcut(event, markKey)
            ) {
                event.preventDefault();
                preventedBySelf = true;
            }
            if (!targetIsEditable && (event.ctrlKey || event.metaKey || event.altKey)) {
                event.preventDefault();
                preventedBySelf = true;
            }

            // Inside the ProseMirror body, two classes of keystroke are owned by
            // the action runtime and must not also produce native input:
            //  - Bold/Italic/Underline (editor::Bold/Italic/Underline). The
            //    browser's execCommand would also toggle them — Ctrl+U flashed on
            //    (native <u>) then off (the runtime's toggleMark).
            //  - Ctrl+Alt chords (editor::Insert*). On AltGr layouts Ctrl+Alt is
            //    AltGr and types a symbol (Ctrl+Alt+Q -> "@") instead of letting
            //    the runtime insert a quote.
            // Block native ONLY inside the body surface; plain contenteditable
            // fields (captions, template inputs) keep their behavior. Tracked via
            // `preventedBySelf` so the resolver below still runs.
            const isAltGrChord = isAltGrStyleChord(event);
            const bodyView = getActiveBodyView();
            const targetNode =
                event.target instanceof Node ? event.target : null;
            const targetEl =
                event.target instanceof HTMLElement ? event.target : null;
            const inBodySurface =
                bodyView !== null &&
                targetNode !== null &&
                bodyView.dom.contains(targetNode);
            const inBodyEditor =
                inBodySurface ||
                Boolean(targetEl?.closest("[data-ergo-body-editor]"));
            if (inBodySurface && isMarkShortcut(event, markKey)) {
                event.preventDefault();
                preventedBySelf = true;
            }
            if (inBodySurface && (isUndoShortcut || isRedoShortcut)) {
                event.preventDefault();
                preventedBySelf = true;
            }
            if (
                isActiveTableCellEditing() &&
                (isTableCellNavShortcut(event, markKey) ||
                    isTableMergeShortcut(event, markKey) ||
                    isTableSplitShortcut(event, markKey))
            ) {
                event.preventDefault();
                preventedBySelf = true;
            }
            if (isZoomShortcut(event, markKey)) {
                event.preventDefault();
                preventedBySelf = true;
            }
            // Cut, copy and paste are catalog actions: their handler asks the
            // WebView to run the command, so its own default for the chord
            // would run it a second time.
            if (isClipboardShortcut(event, markKey)) {
                event.preventDefault();
                preventedBySelf = true;
            }
            if ((inBodyEditor || inEditorColumn) && isAltGrChord) {
                event.preventDefault();
                preventedBySelf = true;
            }

            const hasShortcutModifiers =
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                (event.getModifierState?.("AltGraph") ?? false);

            const isPlainTextInput =
                targetIsEditable &&
                !hasShortcutModifiers &&
                event.key.length === 1;

            if (isPlainTextInput) {
                return;
            }

            // Body editor insert shortcuts (Ctrl+Alt+P, etc.) are resolved by
            // the Rust keymap resolver below, not by a local hardcoded map. The
            // chord is already preventDefault'd above for Ctrl+Alt/AltGr shapes
            // so ProseMirror does not insert the literal character; the async
            // resolver then dispatches whatever the user actually bound, so
            // keymap overrides are honored (Rust is the sole keymap
            // authority, no frontend fallback resolver).

            // Resolve keys after the target (ProseMirror, inputs, …) runs so synchronous
            // handlers can call preventDefault first. The capture listener used to start
            // async dispatch here, which raced Ctrl+Enter: PM entered edit mode, then
            // `editor::EnterTable` called `view.focus()` and pulled focus off the block.
            queueMicrotask(() => {
                // Tab is always preventDefault'd in the editor column to trap focus;
                // still resolve Shift+Tab (template field) via the action runtime.
                // Anything we preventDefault'd ourselves (`preventedBySelf`) must
                // still resolve — that bail is only for a synchronous downstream
                // handler (ProseMirror/input) that already consumed the event.
                if (event.defaultPrevented && !preventedBySelf && !tabKey) {
                    return;
                }

                const snapshot = buildActionContextSnapshot(
                    event.target,
                    getSnapshot,
                );

                void TauriApi.resolveKeyEvent(logicalEvent, snapshot)
                    .then((resolution) => {
                        if (resolution.status === "matched") {
                            void dispatchAction(resolution.invocation).then((handled) => {
                                if (handled) {
                                    event.preventDefault();
                                }
                            });
                            return;
                        }

                        if (resolution.status === "pendingSequence") {
                            if (resolution.fallback) {
                                pendingFallbackTimeoutRef.current = window.setTimeout(
                                    () => {
                                        void TauriApi.resetKeySequence("main");
                                        void dispatchAction(resolution.fallback!).then(
                                            (handled) => {
                                                if (handled) {
                                                    event.preventDefault();
                                                }
                                            },
                                        );
                                    },
                                    resolution.timeout_ms,
                                );
                            } else {
                                event.preventDefault();
                            }
                        }
                    })
                    .catch(() => undefined);
            });
        };

        window.addEventListener("keydown", handleKeyDown, true);
        return () => {
            clearPendingFallback();
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [dispatchAction, getSnapshot]);

    const value = useMemo<ActionRuntimeValue>(
        () => ({
            dispatchAction,
            registerContext,
            unregisterContext,
            setFocusedContext,
            getSnapshot,
        }),
        [
            dispatchAction,
            getSnapshot,
            registerContext,
            setFocusedContext,
            unregisterContext,
        ],
    );

    return (
        <ActionRuntimeContext.Provider value={value}>
            {children}
        </ActionRuntimeContext.Provider>
    );
};

export interface ActionContextProviderProps {
    id: string;
    contexts: string[];
    attributes?: Record<string, string>;
    handlers?: ActionHandlerMap;
    children: ReactNode;
}

export const ActionContextProvider = ({
    id,
    contexts,
    attributes = {},
    handlers = {},
    children,
}: ActionContextProviderProps) => {
    const runtime = useContext(ActionRuntimeContext);
    const parentId = useContext(ParentActionContext);

    useEffect(() => {
        if (!runtime) {
            return undefined;
        }

        runtime.registerContext({
            id,
            parent_id: parentId,
            contexts,
            attributes,
            handlers,
        });

        return () => runtime.unregisterContext(id);
    }, [attributes, contexts, handlers, id, parentId, runtime]);

    if (!runtime) {
        return <>{children}</>;
    }

    return (
        <ParentActionContext.Provider value={id}>
            <div
                data-action-context-id={id}
                onFocusCapture={() => runtime.setFocusedContext(id)}
                onMouseDownCapture={() => runtime.setFocusedContext(id)}
                style={contextHostStyle}
            >
                {children}
            </div>
        </ParentActionContext.Provider>
    );
};

export const useActionDispatcher = () => {
    const runtime = useContext(ActionRuntimeContext);
    return runtime?.dispatchAction ?? (async () => false);
};

export const useSetFocusedActionContext = () => {
    const runtime = useContext(ActionRuntimeContext);
    return runtime?.setFocusedContext ?? (() => undefined);
};

export const useActiveActionContext = () => {
    const runtime = useContext(ActionRuntimeContext);
    return (
        runtime?.getSnapshot ??
        (() => ({
            window_id: "main",
            focused_context_id: "app",
            nodes: [],
        }))
    );
};
