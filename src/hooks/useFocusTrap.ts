import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const isFocusableVisible = (element: HTMLElement): boolean => {
    if (element.closest("[hidden]")) {
        return false;
    }
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
};

/** The controls of `container` the keyboard can reach, in document order. */
export const focusableElements = (container: HTMLElement): HTMLElement[] =>
    Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        isFocusableVisible,
    );

/**
 * Brings keyboard focus into a container while active: focuses its first
 * focusable control on mount and restores the prior focus on cleanup. Keeping
 * Tab inside is the container's answer to `core::FocusNext` /
 * `core::FocusPrevious` (see `Dialog`).
 */
export const useFocusTrap = (
    containerRef: RefObject<HTMLElement | null>,
    active = true,
): void => {
    // Taken while rendering: by the time effects run, a child with `autoFocus`
    // already holds the focus, and restoring to it would restore to nothing.
    const restoreFocusRef = useRef<HTMLElement | null>(null);
    if (
        active &&
        restoreFocusRef.current === null &&
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
    ) {
        restoreFocusRef.current = document.activeElement;
    }

    useEffect(() => {
        if (!active) {
            return;
        }
        const container = containerRef.current;
        if (!container) {
            return;
        }

        const focusFirst = () => {
            const elements = focusableElements(container);
            if (elements.length > 0) {
                elements[0].focus();
                return;
            }
            if (container.tabIndex < 0) {
                container.tabIndex = -1;
            }
            container.focus();
        };

        requestAnimationFrame(focusFirst);

        return () => {
            restoreFocusRef.current?.focus();
        };
    }, [active, containerRef]);
};
