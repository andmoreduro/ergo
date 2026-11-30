import { useEffect, useId, useRef } from "react";
import type { ActionId } from "../bindings/ActionId";
import type { ActionHandler } from "./types";

type SurfaceHandlers = Partial<Record<ActionId, ActionHandler>>;

interface ActionSurface {
    /** Read at dispatch time, so a surface always answers with its latest state. */
    handlers: () => SurfaceHandlers;
    /** Context names the surface adds to the keymap context while focus is inside. */
    contexts: readonly string[];
}

/**
 * Marks the element of an action surface. A surface is a piece of the page that
 * takes actions while the focus is inside it: a field, a list of choices, a
 * dialog. Surfaces are the leaves of the action context tree: an action is
 * offered to the surfaces around the focus, innermost first, before the walk
 * goes on through the registered context nodes.
 */
export const ACTION_SURFACE_ATTRIBUTE = "data-action-surface";

const surfaces = new Map<string, ActionSurface>();
let nextSurfaceId = 0;

const registerSurface = (id: string, surface: ActionSurface): (() => void) => {
    surfaces.set(id, surface);
    return () => {
        if (surfaces.get(id) === surface) {
            surfaces.delete(id);
        }
    };
};

export interface ActionSurfaceOptions {
    contexts?: readonly string[];
}

/** What `useActionSurface` returns: spread it on the surface's element. */
export interface ActionSurfaceProps {
    [ACTION_SURFACE_ATTRIBUTE]: string;
}

/**
 * Declares what an element does with the actions that reach it. Spread the
 * returned props on the element:
 *
 *     const surface = useActionSurface({ "core::Confirm": () => add() });
 *     <input {...surface} />
 */
export const useActionSurface = (
    handlers: SurfaceHandlers,
    options: ActionSurfaceOptions = {},
): ActionSurfaceProps => {
    const id = useId();
    const handlersRef = useRef(handlers);
    handlersRef.current = handlers;
    const contextsKey = (options.contexts ?? []).join(" ");

    useEffect(
        () =>
            registerSurface(id, {
                handlers: () => handlersRef.current,
                contexts: contextsKey ? contextsKey.split(" ") : [],
            }),
        [contextsKey, id],
    );

    return { [ACTION_SURFACE_ATTRIBUTE]: id };
};

/** `useActionSurface` for elements built outside React (ProseMirror node views). */
export const attachActionSurface = (
    element: HTMLElement,
    handlers: () => SurfaceHandlers,
    options: ActionSurfaceOptions = {},
): (() => void) => {
    nextSurfaceId += 1;
    const id = `surface-${nextSurfaceId}`;
    element.setAttribute(ACTION_SURFACE_ATTRIBUTE, id);
    const unregister = registerSurface(id, {
        handlers,
        contexts: options.contexts ?? [],
    });
    return () => {
        unregister();
        if (element.getAttribute(ACTION_SURFACE_ATTRIBUTE) === id) {
            element.removeAttribute(ACTION_SURFACE_ATTRIBUTE);
        }
    };
};

/**
 * An overlay is asked before everything else while it is open, wherever the
 * focus is: a context menu sits on top of the page without taking the focus
 * from the field it acts on, and cancelling must close it first.
 */
const overlays: (() => SurfaceHandlers)[] = [];

export const useActionOverlay = (active: boolean, handlers: SurfaceHandlers): void => {
    const handlersRef = useRef(handlers);
    handlersRef.current = handlers;

    useEffect(() => {
        if (!active) {
            return undefined;
        }
        const read = () => handlersRef.current;
        overlays.push(read);
        return () => {
            const index = overlays.indexOf(read);
            if (index !== -1) {
                overlays.splice(index, 1);
            }
        };
    }, [active]);
};

/** The handlers of the open overlays, topmost first. */
export const actionOverlayHandlers = (): SurfaceHandlers[] =>
    overlays.map((read) => read()).reverse();

export interface ActiveSurface {
    id: string;
    handlers: SurfaceHandlers;
    contexts: readonly string[];
}

/** The surfaces around `target`, innermost first. */
export const actionSurfacesAround = (target: EventTarget | null): ActiveSurface[] => {
    const found: ActiveSurface[] = [];
    let element: Element | null =
        target instanceof Element
            ? target
            : target instanceof Node
              ? target.parentElement
              : null;

    while (element) {
        const id = element.getAttribute(ACTION_SURFACE_ATTRIBUTE);
        const surface = id ? surfaces.get(id) : undefined;
        if (id && surface) {
            found.push({
                id,
                handlers: surface.handlers(),
                contexts: surface.contexts,
            });
        }
        element = element.parentElement;
    }

    return found;
};
