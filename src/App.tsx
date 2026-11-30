import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from "react";
import { Workspace } from "./components/layout/Workspace/Workspace";
import { Menubar } from "./components/layout/Menubar/Menubar";
import { WelcomeScreen } from "./components/screens/WelcomeScreen/WelcomeScreen";
import { ErrorBoundary } from "./components/screens/ErrorBoundary/ErrorBoundary";
import {
    SettingsDialog,
    type SettingsPanel,
} from "./components/organisms/SettingsDialog/SettingsDialog";
import {
    NewProjectDialog,
} from "./components/organisms/NewProjectDialog/NewProjectDialog";
import {
    OpenRecentProjectsDialog,
} from "./components/organisms/OpenRecentProjectsDialog/OpenRecentProjectsDialog";
import {
    DocumentProvider,
    useDocumentActions,
    useDocumentAstSelector,
    useDocumentAstStore,
    useDocumentFocusSelector,
    useDocumentFocusStore,
    useDocumentReconcile,
} from "./state/DocumentContext";
import type { TemplateOverride } from "./bindings/TemplateOverride";
import type { TemplateVariantSpec } from "./bindings/TemplateVariantSpec";
import type { TemplateSpec } from "./bindings/TemplateSpec";
import { useTemplateTranslation } from "./hooks/useTemplateTranslation";
import {
    createEnumeration,
    createEquation,
    createId,
    createList,
    createParagraph,
    createQuote,
} from "./state/ast/defaults";
import { buildInsertInTableCellAction } from "./editor/prosemirror/table/tableCellInsert";
import {
    isTableCellForbiddenInsert,
    resolveTableCellEditContext,
} from "./editor/prosemirror/table/tableCellInsertPolicy";
import {
    defaultFieldIdForElement,
    equationSourceFieldId,
    figureBodyFieldId,
    listItemFieldId,
    projectInputElementId,
    quoteContentFieldId,
    richTextFieldId,
} from "./editor/fieldIds";
import { m } from "./paraglide/messages.js";
import { createCommandRegistry } from "./commands/registry";
import type { ActionId, Command, CommandContext } from "./commands/types";
import { workspaceCommands } from "./commands/workspaceCommands";
import { TauriApi } from "./api/tauri";
import type { EquationSyntax } from "./bindings/EquationSyntax";
import type { ExportFormat } from "./bindings/ExportFormat";
import type { RichText } from "./bindings/RichText";
import { exportPdfFileNameFromProjectPath } from "./project/paths";
import { pageExportFileName, saveExportDialog } from "./platform/export";
import {
    CompilerClient,
    loadDocumentFontsLazy,
    warmupCompiler,
} from "./workers/compilerClient";
import {
    editorCommands,
    type ElementType,
    type InsertElementOptions,
} from "./commands/editorCommands";
import { viewCommands } from "./commands/viewCommands";
import { themeCommands } from "./commands/themeCommands";
import { editCommands } from "./commands/editCommands";
import { settingsCommands } from "./commands/settingsCommands";
import { helpCommands } from "./commands/helpCommands";
import { AboutDialog } from "./components/organisms/AboutDialog/AboutDialog";
import { DOCUMENTATION_URL } from "./appInfo";
import { findContentElement } from "./state/ast/convertElement";
import { bibliographyCommands } from "./commands/bibliographyCommands";
import { findCommands } from "./commands/findCommands";
import type { FindBarHandle } from "./components/organisms/FindBar/FindBar";
import type { PreviewHandle } from "./components/layout/Preview/Preview";
import { saveBibliographyDialog } from "./platform/bibliographyExport";
import { applyRichTextMarkToFocusedField } from "./editor/richTextMarks";
import {
    applyBodyMark,
    getActiveBodyView,
    getActiveTableCellEditor,
} from "./editor/prosemirror/activeView";
import { tryBodyContentInsert, type BodyEditorInsertDeps } from "./editor/bodyContentInsert";
import { resolveContentInsertAnchor } from "./editor/insertContext";
import { insertAppendixBreak } from "./editor/appendixBreak";
import { resolveBodyInsertAnchor } from "./editor/bodyInsertAnchor";
import { parseHeadingInsertLevel } from "./editor/headingInsert";
import { tryApplyHeadingLevelToCurrentBlock } from "./editor/headingToggle";
import { parseListItemFieldPath } from "./editor/listFieldPath";
import { getListItemAtPath } from "./state/ast/listItem";
import {
    hasInlineInsertTarget,
    insertBodyInlineEquation,
    insertBodyInlineQuote,
    subscribeInlineInsertTarget,
} from "./editor/prosemirror/bodyInsert";
import { shouldInsertQuoteAsBlock } from "./editor/quote/quotePolicy";
import { setPendingBlockEdit } from "./editor/prosemirror/pendingBlockEdit";
import {
    insertInlineEquationAtOffset,
    richTextPlainLength,
} from "./richText/richText";
import {
    ActionContextProvider,
    ActionRuntimeProvider,
    useActionDispatcher,
    useActiveActionContext,
} from "./actions/runtime";
import { ContextMenuProvider } from "./components/organisms/ContextMenu/ContextMenuProvider";
import { useCommandPalette } from "./hooks/useCommandPalette";
import { useAppActionHandlers } from "./hooks/useAppActionHandlers";
import { useAutosave } from "./hooks/useAutosave";
import { useScrollRegionReveal } from "./hooks/useScrollRegionReveal";
import {
    SettingsProvider,
    useGlobalSettings,
    useKeymap,
    useSettingsActions,
    useSettingsReady,
    useThemeMode,
    useUiLocale,
} from "./settings/SettingsProvider";
import { LoadingIndicator } from "./components/molecules/LoadingIndicator/LoadingIndicator";
import { useProjectLifecycle } from "./hooks/useProjectLifecycle";
import { usePerfReplay } from "./hooks/usePerfReplay";
import {
    PREVIEW_ZOOM_DEFAULT,
    type PreviewZoomMode,
} from "./preview/previewZoom";
import { CommandPalette } from "./components/organisms/CommandPalette/CommandPalette";
import styles from "./App.module.css";

const AppShellContent = () => {
    // Narrow subscriptions: the app shell must not re-render on every keystroke.
    // Mutators are identity-stable; the live AST/focus are read imperatively in
    // callbacks via the stores; only rarely-changing slices subscribe.
    const {
        dispatch,
        undo,
        redo,
        markSaved,
        setDocumentFocus,
        commitDocumentEvents,
    } = useDocumentActions();
    const { canUndo, canRedo, isDirty } = useDocumentReconcile();
    const astStore = useDocumentAstStore();
    const focusStore = useDocumentFocusStore();
    const getState = useCallback(() => astStore.getSnapshot(), [astStore]);
    const templateId = useDocumentAstSelector((s) => s.metadata.template_id);
    const templateVariantId = useDocumentAstSelector(
        (s) => s.metadata.template_variant_id,
    );
    const focusedElementId = useDocumentFocusSelector((f) => f.elementId);
    const globalSettings = useGlobalSettings();
    const themeMode = useThemeMode();
    const locale = useUiLocale();
    const { keymap } = useKeymap();
    const { setThemeMode, rememberProject, forgetProject } = useSettingsActions();
    const {
        hasActiveProject,
        projectLoading,
        currentProjectPath,
        newProjectInitialName,
        newProjectInitialLocation,
        saveActiveProject,
        showNewProjectDialog,
        createNewProject,
        chooseNewProjectLocation,
        openProject,
        saveProject,
        closeProject,
        ensureActiveProject,
        cancelNewProjectDialog,
    } = useProjectLifecycle({
        dispatch,
        markSaved,
        isDirty,
        globalSettings,
        rememberProject,
    });
    const [settingsPanel, setSettingsPanel] = useState<SettingsPanel | null>(null);
    const [templateSpec, setTemplateSpec] = useState<TemplateSpec | null>(null);
    const [templateVariants, setTemplateVariants] = useState<TemplateVariantSpec[]>([]);
    const [templateDefaultOverrides, setTemplateDefaultOverrides] = useState<
        TemplateOverride[]
    >([]);
    const t = useTemplateTranslation(templateSpec);
    const [previewZoom, setPreviewZoom] = useState(PREVIEW_ZOOM_DEFAULT);
    const [previewZoomMode, setPreviewZoomMode] =
        useState<PreviewZoomMode>("manual");
    usePerfReplay({
        hasActiveProject,
        openProject,
        dispatch,
        ast: astStore.getSnapshot(),
        commitDocumentEvents,
        setPreviewZoom,
        setPreviewZoomManual: useCallback(
            () => setPreviewZoomMode("manual"),
            [],
        ),
    });
    const [isCommandPaletteOpen, setCommandPaletteOpen] = useState(false);
    // `view::OpenCommandPalette` runs from the command list, which is built
    // before the palette hook exists; the ref closes that loop.
    const openPaletteRef = useRef<() => void>(() => setCommandPaletteOpen(true));
    const setCommandPaletteOpenViaContext = useCallback((open: boolean) => {
        if (open) {
            openPaletteRef.current();
        } else {
            setCommandPaletteOpen(false);
        }
    }, []);
    const [isFindBarOpen, setFindBarOpen] = useState(false);
    const findBarRef = useRef<FindBarHandle>(null);
    const previewRef = useRef<PreviewHandle>(null);
    const [isOpenRecentDialogOpen, setOpenRecentDialogOpen] = useState(false);
    const [isAboutOpen, setAboutOpen] = useState(false);
    const [commandQuery, setCommandQuery] = useState("");
    const [systemFonts, setSystemFonts] = useState<string[]>([]);
    const dispatchAction = useActionDispatcher();
    const getActionContextSnapshot = useActiveActionContext();

    // Some editor actions are handled only inside the editor column. Invoked from
    // outside it (menubar, context menu) they are re-dispatched from its context;
    // the guard stops the parent walk from re-entering through the app fallback.
    const editorRedispatchRef = useRef(false);
    const runInEditor = useCallback(
        (actionId: ActionId) => {
            if (editorRedispatchRef.current) {
                return;
            }
            editorRedispatchRef.current = true;
            void dispatchAction(
                { id: actionId, payload: null },
                { fromContextId: "editor" },
            ).finally(() => {
                editorRedispatchRef.current = false;
            });
        },
        [dispatchAction],
    );
    const recentProjects = globalSettings.recent_projects;

    const showOpenRecentProjectsDialog = useCallback(() => {
        setOpenRecentDialogOpen(true);
    }, []);

    useEffect(() => {
        if (!hasActiveProject) {
            setTemplateSpec(null);
            setTemplateVariants([]);
            setTemplateDefaultOverrides([]);
            return;
        }

        let cancelled = false;
        void TauriApi.getTemplateSpec(templateId).then((spec) => {
            if (!cancelled) {
                setTemplateSpec(spec);
                setTemplateVariants(spec.editor.variants);
                setTemplateDefaultOverrides(spec.typst.default_template_overrides ?? []);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [hasActiveProject, templateId]);
    // Enumerate system fonts once a project is open, so the project settings
    // font pickers have their option list ready before the dialog opens.
    useEffect(() => {
        if (!hasActiveProject || systemFonts.length > 0) {
            return;
        }
        let cancelled = false;
        void TauriApi.listSystemFontFamilies().then((fonts) => {
            if (!cancelled) {
                setSystemFonts(fonts);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [hasActiveProject, systemFonts.length]);

    useAutosave({
        globalSettings,
        hasActiveProject,
        currentProjectPath,
        isDirty,
        saveActiveProject,
    });

    useEffect(() => {
        if (!hasActiveProject) {
            setPreviewZoom(PREVIEW_ZOOM_DEFAULT);
            setPreviewZoomMode("manual");
        }
    }, [hasActiveProject]);

    const zoomPreviewIn = useCallback(() => {
        setPreviewZoomMode("manual");
        previewRef.current?.prepareAnchor();
        previewRef.current?.zoomIn();
    }, []);

    const zoomPreviewOut = useCallback(() => {
        setPreviewZoomMode("manual");
        previewRef.current?.prepareAnchor();
        previewRef.current?.zoomOut();
    }, []);

    const fitPreviewWidth = useCallback(() => {
        previewRef.current?.fitWidth();
    }, []);

    const fitPreviewHeight = useCallback(() => {
        previewRef.current?.fitHeight();
    }, []);

    const setZoomPercent = useCallback((percent: number) => {
        previewRef.current?.prepareAnchor();
        previewRef.current?.setZoomPercent(percent);
    }, []);

    const insertInlineEquation = useCallback((syntax: EquationSyntax = "typst") => {
        if (insertBodyInlineEquation("", syntax)) {
            return true;
        }

        const focus = focusStore.getSnapshot();
        const elementId = focus.elementId;
        const fieldId = focus.fieldId;
        if (!elementId || !fieldId) {
            return false;
        }

        const contentSection = getState().sections.find(
            (section) => section.type === "Content",
        );
        if (!contentSection || contentSection.type !== "Content") {
            return false;
        }

        const element = contentSection.elements.find(
            (entry) => entry.id === elementId,
        );
        if (!element) {
            return false;
        }

        const insertAt = (content: RichText[]) =>
            insertInlineEquationAtOffset(
                content,
                focus.caretUtf16Offset ?? richTextPlainLength(content),
                "x",
                syntax,
            );

        if (
            element.type === "Paragraph" &&
            fieldId === richTextFieldId(element.id)
        ) {
            dispatch({
                type: "UPDATE_PARAGRAPH_CONTENT",
                payload: {
                    paragraphId: element.id,
                    content: insertAt(element.content),
                },
            });
            return true;
        }

        if (element.type === "Heading" && fieldId === richTextFieldId(element.id)) {
            dispatch({
                type: "UPDATE_HEADING_CONTENT",
                payload: {
                    headingId: element.id,
                    content: insertAt(element.content),
                },
            });
            return true;
        }

        if (element.type === "Quote" && fieldId === quoteContentFieldId(element.id)) {
            dispatch({
                type: "UPDATE_QUOTE_CONTENT",
                payload: {
                    quoteId: element.id,
                    content: insertAt(element.content),
                },
            });
            return true;
        }

        if (
            element.type === "Figure" &&
            fieldId === figureBodyFieldId(element.id) &&
            element.content.type === "Paragraph"
        ) {
            dispatch({
                type: "UPDATE_PARAGRAPH_CONTENT",
                payload: {
                    paragraphId: element.content.id,
                    content: insertAt(element.content.content),
                },
            });
            return true;
        }

        if (element.type === "List" || element.type === "Enumeration") {
            const itemPath = parseListItemFieldPath(fieldId, element.id);
            if (!itemPath) {
                return false;
            }
            const item = getListItemAtPath(element.items, itemPath);
            if (!item) {
                return false;
            }
            const content = insertAt(item.content);
            if (element.type === "List") {
                dispatch({
                    type: "UPDATE_LIST_ITEM",
                    payload: {
                        listId: element.id,
                        itemPath,
                        content,
                    },
                });
                return true;
            }
            dispatch({
                type: "UPDATE_ENUMERATION_ITEM",
                payload: {
                    enumerationId: element.id,
                    itemPath,
                    content,
                },
            });
            return true;
        }

        return false;
    }, [dispatch, focusStore, getState]);

    const applyRichTextMark = useCallback(
        (mark: "bold" | "italic" | "underline") => {
            // Body/table editing lives in ProseMirror; never run execCommand there
            // (browser underline fights PM marks, especially Ctrl+U).
            if (applyBodyMark(mark)) {
                return;
            }
            if (getActiveBodyView() || getActiveTableCellEditor()) {
                return;
            }
            applyRichTextMarkToFocusedField(mark, focusStore.getSnapshot().fieldId);
        },
        [focusStore],
    );

    const insertElement = useCallback((
        elementType: ElementType,
        options?: InsertElementOptions,
        invocationPayload?: unknown,
    ) => {
        const focus = focusStore.getSnapshot();
        const insertsInline =
            elementType === "inlineEquation" ||
            (elementType === "quote" &&
                !shouldInsertQuoteAsBlock(templateSpec?.editor.quote_policy ?? null));
        if (insertsInline && focus.elementId === projectInputElementId) {
            // Template form fields hold text only. The body keeps its own caret
            // while one of them has focus, and the atom must not land there.
            return;
        }

        const bodyInsertDeps: BodyEditorInsertDeps = {
            getAst: getState,
            dispatch,
            setDocumentFocus,
            defaultEquationSyntax:
                globalSettings.default_equation_syntax ?? "typst",
            quotePolicy: templateSpec?.editor.quote_policy ?? null,
        };
        if (tryBodyContentInsert(bodyInsertDeps, elementType, options, invocationPayload)) {
            return;
        }

        const state = getState();
        const contentSection = state.sections.find(
            (section) => section.type === "Content",
        );
        if (!contentSection || contentSection.type !== "Content") {
            return;
        }

        ensureActiveProject();

        const defaultEquationSyntax: EquationSyntax =
            globalSettings.default_equation_syntax ?? "typst";
        const quotePolicy = templateSpec?.editor.quote_policy ?? null;

        const tableCellCtx = resolveTableCellEditContext(
            state,
            focus.elementId,
            focus.fieldId,
        );
        if (tableCellCtx) {
            if (isTableCellForbiddenInsert(elementType)) {
                return;
            }
            const id = createId();
            let block = null as ReturnType<typeof createParagraph> | null;
            switch (elementType) {
                case "paragraph":
                    block = createParagraph("", id);
                    break;
                case "quote":
                    if (shouldInsertQuoteAsBlock(quotePolicy)) {
                        block = createQuote("", id);
                    } else if (insertBodyInlineQuote("")) {
                        return;
                    }
                    break;
                case "list":
                    block = createList(id);
                    break;
                case "enumeration":
                    block = createEnumeration(id);
                    break;
                case "equation":
                    block = createEquation(id, "", defaultEquationSyntax);
                    break;
                default:
                    break;
            }
            if (block) {
                dispatch(
                    buildInsertInTableCellAction(tableCellCtx, block, {
                        elementId: focus.elementId,
                        fieldId: focus.fieldId,
                    }),
                );
                const focusElementId =
                    block.type === "Paragraph" ? tableCellCtx.tableId : block.id;
                const focusFieldId =
                    block.type === "Paragraph"
                        ? richTextFieldId(block.id)
                        : block.type === "Quote"
                          ? quoteContentFieldId(block.id)
                          : block.type === "Equation"
                            ? equationSourceFieldId(block.id)
                            : listItemFieldId(block.id, 0);
                setDocumentFocus({
                    elementId: focusElementId,
                    fieldId: focusFieldId,
                    caretUtf16Offset: 0,
                    sourceRevision: null,
                    anchorPageNumber: null,
                    forcePreviewScroll: false,
                    focusSource: "programmatic",
                });
                return;
            }
            if (elementType === "inlineEquation") {
                if (insertInlineEquation(defaultEquationSyntax)) {
                    return;
                }
            }
            return;
        }

        const sectionId = contentSection.id;
        const id = elementType === "diagram" ? `diagram-${createId()}` : createId();
        const bodyView = getActiveBodyView();
        const bodyInsertAnchor = resolveBodyInsertAnchor(bodyView);
        const anchorElementId = bodyInsertAnchor
            ? bodyInsertAnchor.afterElementId
            : focus.elementId &&
                focus.elementId !== "project" &&
                focus.elementId !== "inputs"
              ? focus.elementId
              : undefined;
        if (elementType === "appendixBreak") {
            insertAppendixBreak(
                { getAst: getState, dispatch, setDocumentFocus },
                contentSection,
                anchorElementId,
            );
            return;
        }
        const { afterElementId, replaceElementId: replaceTargetId } =
            resolveContentInsertAnchor(contentSection, anchorElementId);

        const finishInsert = (
            rustElementType:
                | "Heading"
                | "Paragraph"
                | "Table"
                | "Equation"
                | "Quote"
                | "Diagram"
                | "List"
                | "Enumeration"
                | "Figure",
        ) => {
            // The new element was inserted right after the empty current line;
            // drop that now-redundant empty block so the insert reads as a
            // replacement.
            if (replaceTargetId) {
                dispatch({
                    type: "REMOVE_ELEMENT",
                    payload: { elementId: replaceTargetId },
                });
            }
            setDocumentFocus({
                elementId: id,
                fieldId: defaultFieldIdForElement({
                    id,
                    type: rustElementType,
                }),
                caretUtf16Offset: 0,
                sourceRevision: null,
                anchorPageNumber: null,
                forcePreviewScroll: false,
                focusSource: "programmatic",
            });
        };

        if (elementType === "heading") {
            const level =
                options?.headingLevel ??
                parseHeadingInsertLevel(invocationPayload) ??
                1;
            if (tryApplyHeadingLevelToCurrentBlock(level, dispatch)) {
                return;
            }
            dispatch({
                type: "ADD_HEADING",
                payload: {
                    sectionId,
                    headingId: id,
                    afterElementId,
                    level,
                },
            });
            finishInsert("Heading");
            return;
        }

        if (elementType === "paragraph") {
            dispatch({
                type: "ADD_PARAGRAPH",
                payload: { sectionId, paragraphId: id, afterElementId },
            });
            finishInsert("Paragraph");
            return;
        }

        if (elementType === "table") {
            dispatch({
                type: "ADD_TABLE",
                payload: { sectionId, tableId: id, afterElementId },
            });
            // Open the new table directly in fine-grained mode so the user can
            // type in the first cell immediately (consumed by the body editor
            // once the table reconciles into the doc).
            setPendingBlockEdit(id);
            finishInsert("Table");
            return;
        }

        if (elementType === "equation") {
            dispatch({
                type: "ADD_EQUATION",
                payload: {
                    sectionId,
                    equationId: id,
                    afterElementId,
                    syntax: defaultEquationSyntax,
                },
            });
            // Open the new equation in fine-grained mode so the caret lands in its
            // source field; otherwise the block stays node-selected and the first
            // keystroke replaces it.
            setPendingBlockEdit(id);
            finishInsert("Equation");
            return;
        }

        if (elementType === "inlineEquation") {
            if (insertInlineEquation(defaultEquationSyntax)) {
                return;
            }
            return;
        }

        if (elementType === "quote") {
            if (shouldInsertQuoteAsBlock(quotePolicy)) {
                dispatch({
                    type: "ADD_QUOTE",
                    payload: { sectionId, quoteId: id, afterElementId },
                });
                finishInsert("Quote");
                return;
            }
            if (insertBodyInlineQuote("")) {
                if (replaceTargetId) {
                    dispatch({
                        type: "REMOVE_ELEMENT",
                        payload: { elementId: replaceTargetId },
                    });
                }
                return;
            }
            return;
        }

        if (elementType === "diagram") {
            dispatch({
                type: "ADD_DIAGRAM",
                payload: { sectionId, diagramId: id, afterElementId },
            });
            finishInsert("Diagram");
            return;
        }

        if (elementType === "list") {
            dispatch({
                type: "ADD_LIST",
                payload: { sectionId, listId: id, afterElementId },
            });
            finishInsert("List");
            return;
        }

        if (elementType === "enumeration") {
            dispatch({
                type: "ADD_ENUMERATION",
                payload: { sectionId, enumerationId: id, afterElementId },
            });
            finishInsert("Enumeration");
            return;
        }

        dispatch({
            type: "ADD_FIGURE",
            payload: { sectionId, figureId: id, afterElementId },
        });
        finishInsert("Figure");
    }, [
        dispatch,
        focusStore,
        getState,
        ensureActiveProject,
        globalSettings.default_equation_syntax,
        insertInlineEquation,
        templateSpec?.editor.quote_policy,
        setDocumentFocus,
    ]);

    const exportDocument = useCallback(
        async (format: ExportFormat) => {
            try {
                const state = getState();
                await loadDocumentFontsLazy(state);
                if (format === "pdf") {
                    const path = await saveExportDialog(
                        "pdf",
                        1,
                        exportPdfFileNameFromProjectPath(currentProjectPath),
                    );
                    if (!path) {
                        return;
                    }
                    const bytes = await CompilerClient.exportPdf();
                    await TauriApi.writeBytesToPath(path, bytes);
                    return;
                }

                const pixelPerPt = 2;
                const pages =
                    format === "png"
                        ? await CompilerClient.exportPngPages(pixelPerPt)
                        : (await CompilerClient.exportSvgPages()).map((svg) =>
                              new TextEncoder().encode(svg),
                          );

                if (pages.length === 0) {
                    throw new Error("Document has no pages to export.");
                }

                const path = await saveExportDialog(format, pages.length);
                if (!path) {
                    return;
                }

                if (pages.length === 1) {
                    await TauriApi.writeBytesToPath(path, pages[0] ?? new Uint8Array());
                    return;
                }

                await TauriApi.writeZipExport(
                    path,
                    pages.map((bytes, index) => ({
                        name: pageExportFileName(format, index + 1),
                        bytes,
                    })),
                );
            } catch (error) {
                window.alert(
                    m.project_export_failed({
                        message:
                            error instanceof Error ? error.message : String(error),
                    }),
                );
            }
        },
        [currentProjectPath, getState],
    );

    const exportBibliography = useCallback(async () => {
        try {
            const references = getState().references;
            const content = await TauriApi.generateReferencesBib(references);
            if (!content) {
                window.alert(m.bibliography_export_empty());
                return;
            }
            const path = await saveBibliographyDialog("references.bib");
            if (!path) {
                return;
            }
            await TauriApi.writeBytesToPath(path, new TextEncoder().encode(content));
        } catch (error) {
            window.alert(
                m.bibliography_export_failed({
                    message:
                        error instanceof Error ? error.message : String(error),
                }),
            );
        }
    }, [getState]);

    // Whether an inline atom has a text caret to go to follows DOM focus and
    // the editors' selections. The command palette takes DOM focus while it is
    // open, so its entries keep the answer from the place it was opened from.
    const inlineInsertTargetNow = useSyncExternalStore(
        subscribeInlineInsertTarget,
        hasInlineInsertTarget,
        () => false,
    );
    const inlineInsertAvailableRef = useRef(inlineInsertTargetNow);
    if (!isCommandPaletteOpen) {
        inlineInsertAvailableRef.current = inlineInsertTargetNow;
    }
    const inlineInsertAvailable = inlineInsertAvailableRef.current;

    const focusedElementKind = useDocumentAstSelector((ast) =>
        focusedElementId
            ? (findContentElement(ast, focusedElementId)?.element.type ?? null)
            : null,
    );

    const commandContext = useMemo<CommandContext>(
        () => ({
            hasActiveProject,
            focusedElementId,
            focusedElementKind,
            inlineInsertAvailable,
        }),
        [
            focusedElementId,
            focusedElementKind,
            hasActiveProject,
            inlineInsertAvailable,
        ],
    );

    const handleCloseProject = useCallback(async () => {
        await closeProject();
        setSettingsPanel(null);
        setCommandPaletteOpen(false);
        setFindBarOpen(false);
        cancelNewProjectDialog();
    }, [cancelNewProjectDialog, closeProject]);

    const commands = useMemo<Command[]>(
        () => [
            ...workspaceCommands({
                showNewProjectDialog,
                openProject,
                saveProject,
                closeProject: handleCloseProject,
                showOpenRecentProjectsDialog,
                exportDocument,
            }),
            ...editorCommands({
                insertElement,
                applyRichTextMark,
                runInEditor,
            }),
            ...viewCommands({
                setCommandPaletteOpen: setCommandPaletteOpenViaContext,
                zoomPreviewIn,
                zoomPreviewOut,
                fitPreviewWidth,
                fitPreviewHeight,
                isPreviewZoomEnabled: () => hasActiveProject,
            }),
            ...themeCommands({
                setThemeMode,
            }),
            ...editCommands({
                canUndo,
                canRedo,
                undo,
                redo,
                runEditingCommand: TauriApi.runEditingCommand,
            }),
            ...settingsCommands({
                setSettingsPanel,
                setCommandPaletteOpen: setCommandPaletteOpenViaContext,
            }),
            ...helpCommands({
                openDocumentation: () => {
                    void TauriApi.openExternalUrl(DOCUMENTATION_URL).catch(
                        () => undefined,
                    );
                },
                openAbout: () => setAboutOpen(true),
            }),
            ...bibliographyCommands({ exportBibliography }),
            ...findCommands({
                openFindBar: () => findBarRef.current?.open(),
                findNext: () => findBarRef.current?.findNext(),
                findPrevious: () => findBarRef.current?.findPrevious(),
            }),
        ],
        [
            setCommandPaletteOpenViaContext,
            handleCloseProject,
            canRedo,
            canUndo,
            applyRichTextMark,
            insertElement,
            runInEditor,
            openProject,
            redo,
            saveProject,
            showNewProjectDialog,
            showOpenRecentProjectsDialog,
            undo,
            exportBibliography,
            exportDocument,
            hasActiveProject,
            zoomPreviewIn,
            zoomPreviewOut,
            fitPreviewWidth,
            fitPreviewHeight,
        ],
    );
    const commandRegistry = useMemo(
        () => createCommandRegistry(commands),
        [commands],
    );

    const {
        filteredCommands,
        runCommand,
        openPalette,
    } = useCommandPalette({
        commandRegistry,
        dispatchAction,
        getSnapshot: getActionContextSnapshot,
        open: isCommandPaletteOpen,
        setOpen: setCommandPaletteOpen,
        query: commandQuery,
        setQuery: setCommandQuery,
    });
    openPaletteRef.current = openPalette;
    const appActionHandlers = useAppActionHandlers({
        getState,
        commandRegistry,
        commandContext,
        setDocumentFocus,
        insertElement,
        closeProject: handleCloseProject,
        setZoomPercent,
        templateSpec,
    });

    const isCommandEnabled = useCallback(
        (commandId: ActionId) => commandRegistry.enabled(commandId, commandContext),
        [commandRegistry, commandContext],
    );

    return (
        <ActionContextProvider
            id="app"
            contexts={["app"]}
            handlers={appActionHandlers}
        >
            <ContextMenuProvider
                commandRegistry={commandRegistry}
                commandContext={commandContext}
                runCommand={runCommand}
            >
                <div
                    className={styles.app}
                    key={locale}
                    data-theme={themeMode === "system" ? undefined : themeMode}
                >
                <Menubar
                    hasActiveProject={hasActiveProject}
                    keymap={keymap}
                    onCommand={runCommand}
                    isCommandEnabled={isCommandEnabled}
                />
                {hasActiveProject ? (
                    <ActionContextProvider id="workspace" contexts={["workspace"]}>
                        <Workspace
                            previewZoom={previewZoom}
                            previewZoomMode={previewZoomMode}
                            onPreviewZoomChange={setPreviewZoom}
                            onPreviewZoomModeChange={setPreviewZoomMode}
                            findBarOpen={isFindBarOpen}
                            onFindBarOpenChange={setFindBarOpen}
                            findBarRef={findBarRef}
                            previewRef={previewRef}
                        />
                    </ActionContextProvider>
                ) : (
                    <ActionContextProvider id="welcome" contexts={["welcome"]}>
                        <WelcomeScreen
                            keymap={keymap}
                            recentProjects={recentProjects}
                            onNewProject={() => runCommand("workspace::NewProject")}
                            onOpenProject={() => runCommand("workspace::OpenProject")}
                            onOpenRecentProject={(path) => void openProject(path)}
                            onRemoveRecentProject={forgetProject}
                            onCommandPalette={() => runCommand("view::OpenCommandPalette")}
                        />
                    </ActionContextProvider>
                )}
                {projectLoading && (
                    <div className={styles.loadingOverlay}>
                        <LoadingIndicator
                            label={
                                projectLoading === "create"
                                    ? m.project_creating()
                                    : m.project_opening()
                            }
                        />
                    </div>
                )}
                {isCommandPaletteOpen && (
                    <ActionContextProvider
                        id="command-palette"
                        contexts={["dialog", "commandPalette"]}
                    >
                        <CommandPalette
                            query={commandQuery}
                            onQueryChange={setCommandQuery}
                            commands={filteredCommands}
                            commandContext={commandContext}
                            onRunCommand={runCommand}
                            onClose={() => runCommand("settings::Close")}
                        />
                    </ActionContextProvider>
                )}
                {settingsPanel && (
                    <ActionContextProvider
                        id="settings-dialog"
                        contexts={["dialog", "settings"]}
                    >
                        <SettingsDialog
                            panel={settingsPanel}
                            hasActiveProject={hasActiveProject}
                            templateDefaultOverrides={templateDefaultOverrides}
                            templateOptions={templateSpec?.editor.options ?? []}
                            templateVariants={templateVariants}
                            templateVariantId={templateVariantId}
                            onTemplateVariantChange={(variantId) =>
                                dispatch({
                                    type: "UPDATE_TEMPLATE_VARIANT",
                                    payload: { variantId },
                                })
                            }
                            systemFonts={systemFonts}
                            t={t}
                            onClose={() => runCommand("settings::Close")}
                        />
                    </ActionContextProvider>
                )}
                {newProjectInitialName && newProjectInitialLocation !== null && (
                    <NewProjectDialog
                        initialProjectName={newProjectInitialName}
                        initialProjectLocation={newProjectInitialLocation}
                        onCancel={cancelNewProjectDialog}
                        onChooseLocation={chooseNewProjectLocation}
                        onCreate={createNewProject}
                    />
                )}
                {isAboutOpen && (
                    <ActionContextProvider id="about-dialog" contexts={["dialog"]}>
                        <AboutDialog onClose={() => setAboutOpen(false)} />
                    </ActionContextProvider>
                )}
                {isOpenRecentDialogOpen && (
                    <ActionContextProvider
                        id="open-recent-dialog"
                        contexts={["dialog"]}
                    >
                        <OpenRecentProjectsDialog
                            recentProjects={recentProjects}
                            onClose={() => setOpenRecentDialogOpen(false)}
                            onOpenProject={(path) => void openProject(path)}
                        />
                    </ActionContextProvider>
                )}
            </div>
            </ContextMenuProvider>
        </ActionContextProvider>
    );
};

const AppShell = () => {
    // Render the shell only once settings are known, so the welcome screen and
    // theme never appear half-configured and then jump.
    const ready = useSettingsReady();
    if (!ready) {
        return (
            <div className={styles.app}>
                <div className={styles.bootScreen}>
                    <LoadingIndicator label={m.app_loading()} />
                </div>
            </div>
        );
    }
    return (
        <ActionRuntimeProvider>
            <ErrorBoundary>
                <AppShellContent />
            </ErrorBoundary>
        </ActionRuntimeProvider>
    );
};

/** Document state sits under settings so the undo depth follows `history_limit`. */
const ConfiguredDocumentProvider = ({ children }: { children: ReactNode }) => {
    const historyLimit = useGlobalSettings().history_limit ?? undefined;
    return <DocumentProvider historyLimit={historyLimit}>{children}</DocumentProvider>;
};

function App() {
    useScrollRegionReveal();

    useEffect(() => {
        warmupCompiler();
    }, []);

    return (
        <SettingsProvider>
            <ConfiguredDocumentProvider>
                <AppShell />
            </ConfiguredDocumentProvider>
        </SettingsProvider>
    );
}

export default App;
