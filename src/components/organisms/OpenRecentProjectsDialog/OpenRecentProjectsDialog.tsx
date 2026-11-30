import { useEffect, useId, useRef, useState } from "react";
import { useActionSurface } from "../../../actions/actionSurfaces";
import { TwoLineListPickerItem } from "../../molecules/TwoLineListPickerItem/TwoLineListPickerItem";
import { Dialog } from "../../molecules/Dialog/Dialog";
import { moveReferenceHighlight } from "../InsertReferenceDialog/insertReferenceListKeyboard";
import { twoLineLabelsForProjectPath } from "../../../project/paths";
import { m } from "../../../paraglide/messages.js";import styles from "./OpenRecentProjectsDialog.module.css";

export interface OpenRecentProjectsDialogProps {
    recentProjects: string[];
    onClose: () => void;
    onOpenProject: (path: string) => void;
}

export const OpenRecentProjectsDialog = ({
    recentProjects,
    onClose,
    onOpenProject,
}: OpenRecentProjectsDialogProps) => {
    const titleId = useId();
    const listboxId = useId();
    const listRef = useRef<HTMLUListElement>(null);
    const [highlightedIndex, setHighlightedIndex] = useState(0);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [recentProjects]);

    useEffect(() => {
        if (recentProjects.length > 0) {
            listRef.current?.focus();
        }
    }, [recentProjects.length]);

    useEffect(() => {
        if (recentProjects.length === 0) {
            return;
        }
        const option = document.getElementById(
            `${listboxId}-option-${highlightedIndex}`,
        );
        option?.scrollIntoView({ block: "nearest" });
    }, [highlightedIndex, listboxId, recentProjects.length]);

    const pickHighlighted = () => {
        const path = recentProjects[highlightedIndex];
        if (path) {
            onOpenProject(path);
            onClose();
        }
    };

    const moveHighlight = (step: 1 | -1): boolean => {
        if (recentProjects.length === 0) {
            return false;
        }
        setHighlightedIndex((current) =>
            moveReferenceHighlight(current, step, recentProjects.length),
        );
        return true;
    };

    // The list of projects: the arrows and Tab walk it, confirming opens the
    // highlighted one.
    const listActions = useActionSurface(
        {
            "menu::SelectNext": () => moveHighlight(1),
            "menu::SelectPrevious": () => moveHighlight(-1),
            "core::FocusNext": () => moveHighlight(1),
            "core::FocusPrevious": () => moveHighlight(-1),
            "menu::Confirm": () => {
                if (recentProjects.length === 0) {
                    return false;
                }
                pickHighlighted();
                return true;
            },
        },
        { contexts: ["menu"] },
    );

    const activeOptionId =
        recentProjects.length > 0
            ? `${listboxId}-option-${highlightedIndex}`
            : undefined;

    return (
        <Dialog
            title={m.menubar_open_recent()}
            titleId={titleId}
            size="md"
            cancelAction={{
                label: m.project_new_cancel(),
                onClick: onClose,
            }}
            onBackdropClick={onClose}
        >
            {recentProjects.length > 0 ? (
                <ul
                    ref={listRef}
                    id={listboxId}
                    className={styles.list}
                    role="listbox"
                    aria-labelledby={titleId}
                    aria-activedescendant={activeOptionId}
                    tabIndex={0}
                    {...listActions}
                >
                    {recentProjects.map((path, index) => {
                        const labels = twoLineLabelsForProjectPath(path);
                        return (
                        <li
                            key={path}
                            id={`${listboxId}-option-${index}`}
                            role="option"
                            aria-selected={index === highlightedIndex}
                            className={
                                index === highlightedIndex
                                    ? styles.listItemHighlighted
                                    : undefined
                            }
                        >
                            <TwoLineListPickerItem
                                primary={labels.primary}
                                secondary={labels.secondary}
                                title={labels.title}
                                onSelect={() => {
                                    onOpenProject(path);
                                    onClose();
                                }}
                            />
                        </li>
                        );
                    })}                </ul>
            ) : (
                <p className={styles.empty}>{m.welcome_no_recent_projects()}</p>
            )}
        </Dialog>
    );
};
