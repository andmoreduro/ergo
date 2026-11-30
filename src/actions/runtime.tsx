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
import { buildActionContextSnapshot } from "../editor/buildActionContextSnapshot";
import {
    isHistoryRedoShortcut,
    isHistoryUndoShortcut,
} from "../editor/historyShortcuts";
import { getActiveBodyView } from "../editor/prosemirror/activeView";
import { isActiveTableCellEditing } from "../editor/prosemirror/table/tableCellInsertPolicy";
import {
    normalizeShortcutKey,
    resolveShortcutKey,
    shortcutChordModifiers,
} from "../editor/shortcutKeyFromKeyboardEvent";
import {
    isElementSettingsShortcut,
    isFindNavShortcut,
    isFindShortcut,
    isMarkShortcut,
    isTableCellNavShortcut,
    isTableMergeShortcut,
    isTableSplitShortcut,
    isZoomShortcut,
} from "../editor/nativeChordGuards";
import { actionOverlayHandlers, actionSurfacesAround } from "./actionSurfaces";
import { isDeliveredKeyEvent } from "./keyActions";
import { getKeyResolver } from "./keyResolver";
import type { ActionHandler, ActionTrigger } from "./types";
import type { ActionContextNode } from "../bindings/ActionContextNode";
import type { ActionContextSnapshot } from "../bindings/ActionContextSnapshot";
import type { ActionId } from "../bindings/ActionId";
import type { ActionInvocation } from "../bindings/ActionInvocation";
import type { LogicalKeyEvent } from "../bindings/LogicalKeyEvent";
import type { PayloadOf } from "../commands/actionPayloads";

export type { ActionHandler, ActionHandlerResult, ActionTrigger } from "./types";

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
    trigger?: ActionTrigger,
) => ReturnType<ActionHandler>;

/**
 * Wrap a typed handler so it can be registered in an `ActionHandlerMap`.
 * The typed handler receives the narrowed payload; the wrapper handles the
 * `unknown → PayloadOf` cast at the boundary.
 */
export const typedHandler = <Id extends ActionId>(
    _id: Id,
    handler: TypedActionHandler<Id>,
): ActionHandler => (invocation, trigger) =>
    handler(invocation.payload as PayloadOf<Id> | null, invocation, trigger);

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

const eventToLogicalKeyEvent = (event: KeyboardEvent): LogicalKeyEvent => ({
    window_id: "main",
    key: resolveShortcutKey(event),
    modifiers: shortcutChordModifiers(event),
});

/**
 * Keys that are not presses to resolve: the modifiers themselves, and what the
 * system's text input (dead keys, composition) is in the middle of.
 */
const UNRESOLVED_KEYS = new Set([
    "Shift",
    "Control",
    "Alt",
    "Meta",
    "AltGraph",
    "CapsLock",
    "NumLock",
    "ScrollLock",
    "Fn",
    "FnLock",
    "Hyper",
    "Super",
    "Symbol",
    "SymbolLock",
    "Dead",
    "Compose",
    "Process",
    "Unidentified",
]);

/**
 * Typing a character into a text field is text entry, not a key to resolve.
 * A read-only field takes no text, so its keys are resolved like any other.
 */
const isTextEntry = (event: KeyboardEvent): boolean => {
    if (event.key.length !== 1) {
        return false;
    }
    if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (event.getModifierState?.("AltGraph") ?? false)
    ) {
        return false;
    }
    const target = event.target;
    if (
        (target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement) &&
        target.readOnly
    ) {
        return false;
    }
    return isEditableTarget(target);
};

/**
 * What the webview would do by itself with a key that no action took, and the
 * app never wants: its find bar, its page zoom, its own bold and undo inside
 * the body, a browser shortcut while no field has the focus.
 */
const suppressWebviewDefault = (event: KeyboardEvent): void => {
    const markKey = normalizeShortcutKey(event.key);
    const bodyView = getActiveBodyView();
    const inBodySurface =
        bodyView !== null &&
        event.target instanceof Node &&
        bodyView.dom.contains(event.target);

    const unwanted =
        isFindShortcut(event, markKey) ||
        isFindNavShortcut(event, markKey) ||
        isElementSettingsShortcut(event, markKey) ||
        isZoomShortcut(event, markKey) ||
        (!isEditableTarget(event.target) &&
            (event.ctrlKey || event.metaKey || event.altKey)) ||
        (inBodySurface &&
            (isMarkShortcut(event, markKey) ||
                isHistoryUndoShortcut(event, markKey) ||
                isHistoryRedoShortcut(event, markKey))) ||
        (isActiveTableCellEditing() &&
            (isTableCellNavShortcut(event, markKey) ||
                isTableMergeShortcut(event, markKey) ||
                isTableSplitShortcut(event, markKey)));

    if (unwanted) {
        event.preventDefault();
    }
};

type KeyDispatchOutcome = "handled" | "native" | "unhandled";

export const ActionRuntimeProvider = ({ children }: { children: ReactNode }) => {
    const nodesRef = useRef(new Map<string, RegisteredContextNode>());
    const [focusedContextId, setFocusedContextId] = useState<string>("app");
    const pendingFallbackTimeoutRef = useRef<number | null>(null);
    const sequencePendingRef = useRef(false);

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

    /**
     * Who is asked to take an action, in order: the open overlays, the
     * surfaces around `target` (innermost first), then the context nodes from
     * `startContextId` up to the root.
     */
    const handlerChain = useCallback(
        (target: EventTarget | null, startContextId: string | null): ActionHandlerMap[] => {
            const chain: ActionHandlerMap[] = [
                ...actionOverlayHandlers(),
                ...actionSurfacesAround(target).map((surface) => surface.handlers),
            ];
            let currentId = startContextId;
            while (currentId) {
                const node = nodesRef.current.get(currentId);
                if (node) {
                    chain.push(node.handlers);
                }
                currentId = node?.parent_id ?? null;
            }
            return chain;
        },
        [],
    );

    const dispatchAction = useCallback(
        async (invocation: ActionInvocation, options?: DispatchActionOptions) => {
            const fromContextId = options?.fromContextId ?? null;
            const chain = handlerChain(
                fromContextId ? null : document.activeElement,
                fromContextId ?? getSnapshot().focused_context_id ?? focusedContextId,
            );

            for (const handlers of chain) {
                const handler = handlers[invocation.id];
                if (!handler) {
                    continue;
                }
                const handled = await handler(invocation);
                if (handled !== false && handled !== "native") {
                    return true;
                }
            }

            return false;
        },
        [focusedContextId, getSnapshot, handlerChain],
    );

    /**
     * Dispatches the action a key resolved to, inside the key's own event. A
     * handler that returns a promise has taken the action.
     */
    const dispatchKeyAction = useCallback(
        (invocation: ActionInvocation, event: KeyboardEvent): KeyDispatchOutcome => {
            const trigger: ActionTrigger = { event };
            const chain = handlerChain(
                event.target,
                getSnapshot().focused_context_id ?? focusedContextId,
            );

            for (const handlers of chain) {
                const handler = handlers[invocation.id];
                if (!handler) {
                    continue;
                }
                const result = handler(invocation, trigger);
                if (result === "native") {
                    return "native";
                }
                if (result instanceof Promise) {
                    result.catch((error: unknown) => {
                        console.error(`Action ${invocation.id} failed:`, error);
                    });
                    return "handled";
                }
                if (result !== false) {
                    return "handled";
                }
            }

            return "unhandled";
        },
        [focusedContextId, getSnapshot, handlerChain],
    );

    useEffect(() => {
        const clearPendingFallback = () => {
            if (pendingFallbackTimeoutRef.current !== null) {
                window.clearTimeout(pendingFallbackTimeoutRef.current);
                pendingFallbackTimeoutRef.current = null;
            }
        };

        const take = (event: KeyboardEvent) => {
            event.preventDefault();
            event.stopPropagation();
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            const resolver = getKeyResolver();
            if (!resolver) {
                return;
            }
            // A key an action handler delivers to a key-driven surface is that
            // action already: resolving it again would dispatch it in a loop.
            if (isDeliveredKeyEvent(event)) {
                return;
            }
            // A key recorder owns every keystroke while focused; resolving
            // shortcuts here would fire the very action being rebound.
            if (isKeyCaptureTarget(event.target)) {
                return;
            }
            if (event.isComposing || UNRESOLVED_KEYS.has(event.key)) {
                return;
            }

            clearPendingFallback();

            if (isTextEntry(event)) {
                // Text typed in the middle of a sequence abandons it.
                if (sequencePendingRef.current) {
                    sequencePendingRef.current = false;
                    resolver.resetSequence("main");
                }
                return;
            }

            const logicalEvent = eventToLogicalKeyEvent(event);
            const snapshot = buildActionContextSnapshot(event.target, getSnapshot);
            let resolution = resolver.resolve(logicalEvent, snapshot, performance.now());
            // A key that does not continue the sequence in progress ends it and
            // counts as a key of its own.
            if (resolution.status === "cancelled") {
                resolution = resolver.resolve(logicalEvent, snapshot, performance.now());
            }
            sequencePendingRef.current = resolution.status === "pendingSequence";

            switch (resolution.status) {
                case "matched": {
                    const outcome = dispatchKeyAction(resolution.invocation, event);
                    if (outcome === "handled") {
                        take(event);
                    } else if (outcome === "unhandled") {
                        suppressWebviewDefault(event);
                    }
                    return;
                }
                case "pendingSequence": {
                    take(event);
                    const fallback = resolution.fallback;
                    if (fallback) {
                        pendingFallbackTimeoutRef.current = window.setTimeout(() => {
                            pendingFallbackTimeoutRef.current = null;
                            sequencePendingRef.current = false;
                            resolver.resetSequence("main");
                            void dispatchAction(fallback);
                        }, resolution.timeout_ms);
                    }
                    return;
                }
                case "unbound":
                    // The keymap took this key away from its action here: the
                    // surface under it must not act on the key by itself.
                    take(event);
                    return;
                default:
                    suppressWebviewDefault(event);
            }
        };

        window.addEventListener("keydown", handleKeyDown, true);
        return () => {
            clearPendingFallback();
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [dispatchAction, dispatchKeyAction, getSnapshot]);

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
