import {
    memo,
    useEffect,
    useRef,
    type FormHTMLAttributes,
    type HTMLAttributes,
    type KeyboardEvent,
    type ReactNode,
    type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "../../atoms/Button/Button";
import { useFocusTrap } from "../../../hooks/useFocusTrap";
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

/** A key recorder inside the dialog owns Escape / Enter while it is focused. */
const isKeyCaptureTarget = (target: EventTarget | null): boolean =>
    target instanceof Element &&
    Boolean(target.closest('[data-ergo-key-capture="true"]'));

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

    const dismissViaBackdrop =
        onBackdropClick ?? cancelAction?.onClick ?? confirmAction?.onClick;

    useEffect(() => {
        // Native listener on `document`, so this is the DOM event, not React's.
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (isKeyCaptureTarget(event.target)) {
                return;
            }
            if (event.key === "Escape") {
                const cancel = cancelRef.current;
                const confirm = confirmRef.current;
                const handler = cancel?.onClick ?? confirm?.onClick;
                if (!handler) {
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                handler();
                return;
            }
            if (event.key !== "Enter" || event.defaultPrevented) {
                return;
            }
            if (!(event.ctrlKey || event.metaKey)) {
                return;
            }
            if (shouldIgnoreDialogConfirm(event.target)) {
                return;
            }
            const confirm = confirmRef.current;
            const cancel = cancelRef.current;
            if (as === "form" && confirm?.type === "submit") {
                return;
            }
            const handler = confirm?.onClick ?? cancel?.onClick;
            if (!handler) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            handler();
            return;
        };
        document.addEventListener("keydown", onKeyDown, true);
        return () => document.removeEventListener("keydown", onKeyDown, true);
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

    const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key !== "Enter" || event.defaultPrevented) {
            return;
        }
        if (!(event.ctrlKey || event.metaKey)) {
            if (!(event.target instanceof HTMLTextAreaElement)) {
                event.preventDefault();
            }
            return;
        }
        if (shouldIgnoreDialogConfirm(event.target)) {
            return;
        }
        event.preventDefault();
        const confirm = confirmRef.current;
        const cancel = cancelRef.current;
        if (as === "form" && confirm?.type === "submit") {
            const panel = panelRef.current;
            if (panel instanceof HTMLFormElement) {
                panel.requestSubmit();
            }
            return;
        }
        const handler = confirm?.onClick ?? cancel?.onClick;
        handler?.();
    };

    const panel =
        as === "form" ? (
            <form
                ref={panelRef as RefObject<HTMLFormElement>}
                aria-labelledby={titleId}
                aria-modal="true"
                className={panelClassName}
                role="dialog"
                onKeyDown={handleFormKeyDown}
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
    return createPortal(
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
    );
});

Dialog.displayName = "Dialog";
