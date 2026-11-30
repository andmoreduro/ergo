import {
    memo,
    useId,
    useMemo,
    useRef,
    type FormHTMLAttributes,
    type HTMLAttributes,
    type ReactNode,
    type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { FocusableActionContext } from "../../../actions/contexts/FocusableActionContext";
import { isBundledKeyFor } from "../../../actions/keyActions";
import type { ActionHandler, ActionHandlerMap } from "../../../actions/runtime";
import { Button } from "../../atoms/Button/Button";
import { focusableElements, useFocusTrap } from "../../../hooks/useFocusTrap";
import styles from "./Dialog.module.css";

export type DialogSize = "sm" | "md" | "lg" | "xl";

export type DialogActionButton = {
    label: string;
    /** Omit when `type` is `submit` and the surrounding dialog is a form. */
    onClick?: () => void;
    disabled?: boolean;
    variant?: "primary" | "secondary" | "danger" | "ghost";
    /** When the dialog is rendered as a form, use `submit` for the confirm control. */
    type?: "button" | "submit";
};

const sizeClass: Record<DialogSize, string> = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg,
    xl: styles.sizeXl,
};

const shouldIgnoreDialogConfirm = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) {
        return false;
    }
    if (target.isContentEditable) {
        return true;
    }
    return target.tagName === "TEXTAREA";
};

/** Every dialog is a `dialog` context, whatever its caller wraps it in. */
const DIALOG_CONTEXTS = ["dialog"];

type DialogPanelProps = {
    title: string;
    titleId: string;
    size?: DialogSize;
    zIndex?: number;
    cancelAction?: DialogActionButton;
    confirmAction?: DialogActionButton;
    headerAction?: ReactNode;
    onBackdropClick?: () => void;
    children: ReactNode;
};

type DialogAsSection = DialogPanelProps & {
    as?: "section";
    panelProps?: HTMLAttributes<HTMLElement>;
};

type DialogAsForm = DialogPanelProps & {
    as: "form";
    panelProps?: FormHTMLAttributes<HTMLFormElement>;
};

export type DialogProps = DialogAsSection | DialogAsForm;

export const Dialog = memo((props: DialogProps) => {
    const {
        title,
        titleId,
        size = "md",
        zIndex = 3200,
        cancelAction,
        confirmAction,
        headerAction,
        onBackdropClick,
        children,
        as = "section",
        panelProps,
    } = props;

    const cancelRef = useRef(cancelAction);
    const confirmRef = useRef(confirmAction);
    // Holds the <section> or the <form> panel; narrowed with `instanceof` where
    // form-only APIs are needed.
    const panelRef = useRef<HTMLElement>(null);
    cancelRef.current = cancelAction;
    confirmRef.current = confirmAction;

    useFocusTrap(panelRef);
    const contextId = `dialog-${useId()}`;

    const dismissViaBackdrop =
        onBackdropClick ?? cancelAction?.onClick ?? confirmAction?.onClick;

    // What the dialog does with the actions that reach it. Read through refs,
    // so the handlers stay the same object while the dialog is open.
    const handlers = useMemo<ActionHandlerMap>(() => {
        // Tab stays inside the dialog: at either end it wraps around, and in
        // between the webview's own focus order does the step.
        const stepFocus =
            (actionId: "core::FocusNext" | "core::FocusPrevious"): ActionHandler =>
            (_invocation, trigger) => {
                const container = panelRef.current;
                if (!container) {
                    return false;
                }
                const elements = focusableElements(container);
                if (elements.length === 0) {
                    return true;
                }
                const backward = actionId === "core::FocusPrevious";
                const current = document.activeElement;
                const index = elements.indexOf(current as HTMLElement);
                const inside = container.contains(current);
                const atEnd = backward ? index === 0 : index === elements.length - 1;

                if (inside && !atEnd && trigger && isBundledKeyFor(actionId, trigger.event)) {
                    return "native";
                }
                if (!inside || atEnd) {
                    elements[backward ? elements.length - 1 : 0]?.focus();
                    return true;
                }
                elements[Math.max(0, index) + (backward ? -1 : 1)]?.focus();
                return true;
            };

        return {
            "core::Cancel": () => {
                const handler = cancelRef.current?.onClick ?? confirmRef.current?.onClick;
                if (!handler) {
                    return false;
                }
                handler();
                return true;
            },
            "dialog::Confirm": (_invocation, trigger) => {
                // In a multi-line field the key belongs to the text.
                if (shouldIgnoreDialogConfirm(trigger?.event.target ?? null)) {
                    return false;
                }
                const confirm = confirmRef.current;
                const panel = panelRef.current;
                if (as === "form" && confirm?.type === "submit") {
                    if (panel instanceof HTMLFormElement) {
                        panel.requestSubmit();
                    }
                    return true;
                }
                const handler = confirm?.onClick ?? cancelRef.current?.onClick;
                if (!handler) {
                    return false;
                }
                handler();
                return true;
            },
            // A form is confirmed with `dialog::Confirm` only: a plain Enter in
            // one of its fields or on one of its buttons does not submit it.
            "core::Confirm": (_invocation, trigger) =>
                as === "form" &&
                !(trigger?.event.target instanceof HTMLTextAreaElement),
            "core::FocusNext": stepFocus("core::FocusNext"),
            "core::FocusPrevious": stepFocus("core::FocusPrevious"),
        };
    }, [as]);

    const panelClassName = [styles.panel, sizeClass[size]].join(" ");

    const header = (
        <header className={styles.header}>
            <h2 id={titleId}>{title}</h2>
            {headerAction ? (
                <div className={styles.headerAction}>{headerAction}</div>
            ) : null}
        </header>
    );

    const body = <div className={styles.body}>{children}</div>;

    const showFooter = Boolean(cancelAction || confirmAction);
    const footerNode = showFooter ? (
        <footer className={styles.footer}>
            {cancelAction ? (
                <Button
                    type="button"
                    size="small"
                    variant={cancelAction.variant ?? "secondary"}
                    disabled={cancelAction.disabled}
                    onClick={cancelAction.onClick}
                >
                    {cancelAction.label}
                </Button>
            ) : null}
            {confirmAction ? (
                <Button
                    type={confirmAction.type ?? "button"}
                    size="small"
                    variant={confirmAction.variant ?? "primary"}
                    disabled={confirmAction.disabled}
                    onClick={
                        confirmAction.type === "submit"
                            ? undefined
                            : confirmAction.onClick
                    }
                >
                    {confirmAction.label}
                </Button>
            ) : null}
        </footer>
    ) : null;

    const panelChildren = (
        <>
            {header}
            {body}
            {footerNode}
        </>
    );

    const panel =
        as === "form" ? (
            <form
                ref={panelRef as RefObject<HTMLFormElement>}
                aria-labelledby={titleId}
                aria-modal="true"
                className={panelClassName}
                role="dialog"
                {...(panelProps as FormHTMLAttributes<HTMLFormElement>)}
            >
                {panelChildren}
            </form>
        ) : (
            <section
                ref={panelRef}
                aria-labelledby={titleId}
                aria-modal="true"
                className={panelClassName}
                role="dialog"
                {...(panelProps as HTMLAttributes<HTMLElement>)}
            >
                {panelChildren}
            </section>
        );

    // Portaled to <body>: a dialog opened from inside a workspace column (the
    // bibliography panel, a block's settings) must cover the whole window, and
    // the columns' `contain: layout` makes them the containing block of any
    // `position: fixed` descendant. React events still bubble through the
    // component tree, so action contexts resolve as before.
    return (
        <FocusableActionContext
            id={contextId}
            contexts={DIALOG_CONTEXTS}
            handlers={handlers}
        >
            {createPortal(
                <div
                    className={styles.backdrop}
                    role="presentation"
                    style={{ zIndex }}
                    onClick={dismissViaBackdrop}
                >
                    <div
                        className={styles.backdropShell}
                        onClick={(event) => event.stopPropagation()}
                    >
                        {panel}
                    </div>
                </div>,
                document.body,
            )}
        </FocusableActionContext>
    );
});

Dialog.displayName = "Dialog";
