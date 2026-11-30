# Sequence Diagrams

Chronological flows. See `README.md` for which file owns each topic.

## 1. Real-Time Editing And Preview

```mermaid
sequenceDiagram
    actor User
    participant UI as React UI
    participant State as Document State
    participant Worker as WASM Worker
    participant Preview as Preview Pages
    User->>UI: Edit
    UI->>State: AST change + DocumentEvent(s)
    State-->>UI: Immediate UI update
    State->>Worker: sync_events
    Worker->>Worker: Regenerate Typst + compile_preview
    Worker-->>State: CompilationResult
    Preview->>Worker: render_region (visible x/y region)
    Worker-->>Preview: ImageBitmap (transferred)
    Preview-->>User: drawImage onto page canvas
```

- Heavy Tauri commands (archive open/save, package and font loading, snapshot mirroring, byte writes) run off the main thread, so the window keeps painting and taking input while they work; the UI shows a loading veil while a project opens or is created, and a "preparing preview" indicator in the preview pane until the session's first page paints. Byte payloads cross IPC as raw bodies (single files or file bundles), never as JSON arrays.
- Bootstrap (open/new project): `CompilerClient.bootstrap` clears the WASM VFS and `DocumentSession`, resets compiled preview state, resets WASM fonts, awaits lazy load of non-bundled project font families (all faces per family), then compiles once. `sync_document_snapshot` on the backend completes before the document sync barrier drains. The UI clears preview pages on `sessionId` change and ignores compile results from a prior session. Edits compile without reloading fonts.
- Queued document events are acknowledged after WASM sync and compile succeed; events already folded into a bootstrap snapshot are acknowledged with the bootstrap and never replayed. The Tauri backend VFS is mirrored on bootstrap (`sync_document_snapshot`) and again before save via the document sync barrier, not on every keystroke. The barrier mirrors whenever the committed AST object differs from the one last mirrored (independent of worker success) and resolves with the mirrored AST; save marks exactly that AST as saved, so edits committed during an in-flight archive write keep the document dirty.
- The WASM preview session materializes only the files Typst compiles (`main.typ`, `lib.typ`, per-element `elements/*.typ`, `references.bib`). The `.ergproj/*.json` sidecars are written only by the backend session, which owns archive I/O. Both source maps are worker-internal (they serve backward and forward preview sync inside the worker); the main thread consumes only `source_revision` and `dirty_resource_ids` from a sync.
- `sync_document_events` applies the full event batch with one `apply_events` call (one source regeneration), matching the WASM worker.
- Main preview and resource previews compile in WASM via `preview_pipeline`.
- Resource preview VFS uses the same `lib.typ` and document-level `#show: apply` as the main document. Each resource in `resources.typ` is wrapped in an explicit `#page(…)[…]` whose `ResourcePreviewPageSize` policy sets axis sizing while keeping pages white with no headers, footers, or numbering. Every resource preview matches project `paper_size` horizontally and hugs content vertically.
- Compiled outline comes from `document.introspector` on the paged document using the same heading filter as the PDF bookmark panel (`bookmarked: true`, or `bookmarked: auto` with `outlined: true`). The sidebar lists every compiled entry; editor headings match by text (including empty → `Untitled heading`), and other entries scroll the preview to that page.
- Incremental `compile_preview` returns page metadata only. Visible main preview pages rasterize only their on-screen rectangular region (page rect intersected with the pane on both axes) via `render_region`, which the worker returns as a transferable `ImageBitmap` drawn onto a region-sized canvas. By default nothing off-screen is rasterized; an advanced overscan setting widens the region. Off-screen pages reserve their box (`content-visibility`) and hold no backing store.
- Main preview pages rasterize only viewport pages whose content changed; unchanged visible pages keep their drawn region. Zoom rescales the existing bitmap immediately (CSS); a reveal (zoom-out/scroll uncovering new area) re-rasterizes after a configurable reveal debounce (`GlobalSettings.preview_reveal_debounce_ms`, default zero), while a covered density change sharpens after a configurable gesture debounce (`GlobalSettings.preview_rasterization_debounce_ms`). While content changes, an optional draft factor rasterizes at reduced density and promotes to full density after an idle window.
- Resource thumbnails rasterize the full (small) page at the displayed width via `render_resource_region` into an `ImageBitmap`, gated on sidebar visibility; the canvas fills the sidebar width (height follows the page aspect) and re-rasterizes after the same debounce when the sidebar is resized.
- Failed compiles report localized toast notifications and keep the last successful preview-visible pages, outline, resources, preview sync maps, and preview revision. Outline and resource catalog state updates only when their content changes (structural comparison), so body typing does not re-render the sidebar.
- Preview does not shift layout with compile-status chrome while typing.
- **Undo/redo:** apply the stored `inverseEvents` / `forwardEvents` locally and queue them for WASM `sync_events`; the resulting AST is mirrored to the backend by the sync barrier before the next save. Destructive inverses carry restore payloads (`RestoreElement`, `RestoreTableRow`, `RestoreTableColumn`). Detaching a figure/diagram asset is an explicit `clear_asset` flag on `UpdateFigure` / `UpdateDiagram` (a null `asset_id` means unchanged), and `SetTemplateVariant` carries a nullable id, so undo can restore "no asset" and "no variant".
- **Body virtualization:** top-level text blocks of the body use `content-visibility: auto` (setting `editor_virtualize_offscreen_blocks`), so off-screen blocks skip layout and paint while the DOM and ProseMirror model stay complete; the block(s) holding the selection are always laid out (`activeBlockPlugin` decoration) so caret placement, find and scroll-into-view measure real geometry. Node-view blocks (tables, figures, equations, diagrams) are not virtualized.
- **Body transactions:** the ProseMirror body editor translates each transaction into `DocumentEvent`s by diffing only the window of top-level blocks whose node identity changed between the before/after documents (ProseMirror keeps untouched nodes' identity). Same-count windows diff index-aligned; count-changing windows (Enter split, Backspace merge, multi-block paste) diff by element id with absolute indices and are replay-verified, falling back to a full id-matched section diff. Only when the editor and AST block counts disagree is the whole section re-derived.
- Backend mirror (async): `State->>API: sync_document_events` then `API->>Session: apply_events`. See `collaboration-diagrams.md`.

### Body clipboard paste

```mermaid
sequenceDiagram
    actor User
    participant PM as Body Editor
    participant API as Tauri API
    participant State as Document State
    User->>PM: Paste image
    PM->>API: import_resource_bytes
    API-->>PM: AssetEntry
    PM->>State: ADD_FIGURE + UPDATE_FIGURE
```

- Handlers live under `src/editor/clipboard/`; each handler exposes `canHandle` and `handle` so future formats register without changing the ProseMirror plugin.
- Image paste follows `TemplateSpec.typst.resources.pasted_image.behavior` (`figure` inserts a figure with `asset_id` set).
- Asset paths use the same `assets/{name}` collision rules as `import_resource_file`.
- Paste is handled in the body editor only; nested table-cell editors keep native text paste until a dedicated handler exists.
- The `paste` event is the same whether it comes from the shortcut or from the context menu: both are `edit::Paste`, which is the webview's own paste (§6).

## 2. Archive Save And Autosave

New project:

```mermaid
sequenceDiagram
    actor User
    participant UI as React UI
    participant API as Tauri API
    User->>UI: New Project
    UI->>API: sync_document_snapshot
    UI->>API: save_project
    API-->>UI: Active project path
```

Pack archive (manual save and all autosave paths):

```mermaid
sequenceDiagram
    participant Autosave as Autosave
    participant API as Tauri API
    Autosave->>API: save_project
    API-->>Autosave: Archive written
```

**Autosave triggers** (global `settings.json`): periodic interval, window blur, project close, app close. Each trigger uses the pack sequence when the project is dirty. Canonical archive paths are in `distribution-diagram.md`. Save waits for worker sync and backend mirror drain before packing.

## 3. Archive Open

```mermaid
sequenceDiagram
    participant UI as React UI
    participant API as Tauri API
    participant Worker as WASM Worker
    UI->>API: open_project
    API-->>UI: DocumentAST
    UI->>API: read_worker_bootstrap_files
    API-->>UI: file bundle (raw bytes)
    UI->>Worker: bootstrap
    UI->>API: sync_document_snapshot
```

## 4. Insert Reference

```mermaid
sequenceDiagram
    actor User
    participant Dialog as Reference Dialog
    participant State as Document State
    participant Worker as WASM Worker
    User->>Dialog: Pick entry
    Dialog->>State: Insert citation
    State->>Worker: sync_events + compile
```

- Inline atoms (citation, inline equation, inline quote) are inserted by replacing a text selection, so their target is the table cell being edited or, otherwise, the body, and only while that editor's selection is a text caret. The cell stays the target while the reference dialog holds DOM focus.
- Without such a caret the insert does nothing and the reference dialog does not open: a template form field has focus (the body keeps its own caret meanwhile), or the body selection is a whole block (a selected figure or table, or one whose caption or source field is being edited). The toolbar buttons, the Insert menu entry and the command palette entries for these inserts are enabled only while the insert has a target; the palette, which takes DOM focus while it is open, keeps the answer from the place it was opened from.

## 5. Export

```mermaid
sequenceDiagram
    participant UI as Preview Toolbar
    participant Worker as WASM Worker
    participant API as Tauri API
    UI->>Worker: export_*
    Worker-->>UI: bytes or SVG
    UI->>API: write_bytes_to_path
```

PNG and SVG target the current preview page index.

Bibliography export is backend-canonical: the UI sends reference entries to the Tauri API (`generate_references_bib`, backed by ergo-core's `generate_references_bib`), which applies the same entry normalization as the compiled in-VFS `references.bib`, then writes the file via `write_bytes_to_path`.

## 6. Keymap Resolution

```mermaid
sequenceDiagram
    actor User
    participant Runtime as Action Runtime
    participant Resolver as Keymap Resolver (WASM, in page)
    participant Chain as Overlays, surfaces, context nodes
    participant Webview
    User->>Runtime: KeyboardEvent (capture)
    alt text typed into a field
        Runtime-->>Webview: left alone (text entry)
    else any other key
        Runtime->>Resolver: resolve(logical key, context snapshot, clock)
        Resolver-->>Runtime: ActionResolution
        alt matched
            Runtime->>Chain: ActionInvocation + the key that triggered it
            alt a handler takes the action
                Runtime-->>Webview: key stopped
            else a handler answers "native", or none takes it
                Runtime-->>Webview: key left alone
            end
        else unbound, or a stroke of a sequence
            Runtime-->>Webview: key stopped
        else no match
            Runtime-->>Webview: key left alone
        end
    end
```

- The action runtime is the only listener of key presses; no component, hook or plugin listens to `keydown`. Resolution and dispatch happen inside the key's own event, so the runtime knows, before the event ends, whether to stop the key or to let the webview act on it. The shortcut recorder of the keymap panel is the one target the runtime skips (`data-ergo-key-capture`): it captures the key being bound.
- Mouse commands (buttons, menus, the palette) use `dispatchAction` with the same action IDs and the same handler chain.
- The context snapshot is the chain of registered context nodes down to the focused one, then the context names of the action surfaces around the key's target (a list of choices is `menu`, a row of tabs `tabs`, the find query `findBar`), then what the editing state adds (`tableCell`, `inlineElement`, `element`, `input`). Between two bindings of one key that are equally specific, the one whose context holds nearer the focus wins.
- The handler chain is, in order: the open overlays (the context menu, which never takes the focus), the action surfaces around the target from the innermost out, and the context nodes from the focused one to the root. A handler takes the action, declines it (the next one is asked) or answers `native`: the key that triggered the action already does it in the webview, and is left alone.
- Key actions (`core::*`: move and extend the selection, delete, confirm, line break, cancel, next and previous field, select all, activate) are bound in `app` to the keys that do them in any text field, list or button. Where no surface takes one, the root leaves its bundled key to the webview and carries the action out itself on any other trigger (a key the user moved it to, a menu). Surfaces give them their meaning by context: a list entry adds an item on confirm, a dialog closes on cancel, the editor column walks its fields on next and previous field, a list of choices binds the arrows to `menu::SelectNext` / `menu::SelectPrevious`.
- The ProseMirror editors (the body and the table cell being edited) are driven by key presses, their own plugins and the table plugin included. An editor takes a key action as the key the bundled keymap gives it: pressed on that key, the key arrives by itself; from any other trigger the key is delivered to the editor as an event, and where the editor leaves it to the webview (moving the caret inside a line, deleting a character) the action is carried out on the selection. A key that has an action of its own never reaches ProseMirror: Tab (`core::FocusNext`, list indentation, block fields), Ctrl+Enter (`editor::EnterTable`), Ctrl+A (`core::SelectAll`).
- A key with no binding is left to the webview, except for what the app never wants from it there (its find bar, its page zoom, its own bold and undo inside the body, a browser shortcut while no field has the focus). A key the bundled keymap binds and the active profile unbound does nothing.
- Keymap persistence: bundled defaults compiled into the backend and the resolver; user profiles and overrides in `%APPDATA%/Ergo/keymap.json` (or XDG equivalent). The settings provider hands the loaded keymap, and every edit of it, to the resolver. Document undo/redo uses AST history (`edit::Undo`, `edit::Redo`), not ProseMirror history.
- Cut, copy and paste (`edit::Cut`, `edit::Copy`, `edit::Paste`, `edit::PasteAsPlainText`) are the webview's own commands. Their bundled keys run them in the webview by themselves; from a context-menu entry or a key the user moved them to, the handler calls `run_editing_command`, which asks the webview for the same command on the selection of the focused field (WebKitGTK through `execute_editing_command`, WebView2 through a DevTools-protocol key event that names no key and carries the command). Either way the webview reads and writes the system clipboard itself and fires the `cut` / `copy` / `paste` DOM events the editors handle, so the page holds no clipboard permission.

Effective bindings are the bundled keymap merged with the active profile's overrides by binding identity (action + context + payload): alternatives sharing an identity all stay live, an override replaces the whole identity, an empty override unbinds it. The command palette asks `list_action_availability` with the context snapshot captured when it opened, lists only actions whose default context holds there (with the shortcut effective in that context), and dispatches with that context as the handler-walk start. Actions that only make sense as the key they are bound to (cell navigation, Tab, the body arrow keys), that need a value the palette cannot supply, that act on the selection of the focused field, which the palette takes the focus from (cut, copy, paste), or that repeat another entry are never listed. The key actions, the list actions and the dialog confirmation are never listed either: they are the keys of the surface under the focus. The keymap panel records in place (`data-ergo-key-capture` makes the runtime ignore the keys), validates the candidate keymap and refuses conflicting shortcuts.

### Block edit mode and focus

```mermaid
sequenceDiagram
    actor User
    participant Runtime as Action Runtime
    participant PM as Body editor (ProseMirror)
    participant Block as Block node view (React fields)
    User->>Runtime: Tab on a locked block
    Runtime->>PM: runBodyTab → enterAtomBlock
    PM->>PM: setBlockEditing(id, true)
    PM->>Block: focus primary field
    Note over PM,Block: entry fails (mode reverted) if no field took focus
    User->>Block: Tab / Shift+Tab
    Block->>Block: wrapper field cycle
    User->>PM: focus leaves the block (Escape, click, preview, navigation)
    PM->>PM: blockFocusInvariantPlugin: focusin outside → setBlockEditing(id, false)
    Note over PM: block is a locked whole again; selection unchanged
```

Fine-grained ("editing") mode for a block element is defined by focus: it holds only while DOM focus is inside the block's own fields (or, for tables, on the editor root that hosts the cells). Every consumer — outline decorations, extras panel, selection clamp, action contexts — derives from the mode; nothing else keeps a separate "focused block" state. Programmatic focus on a block's field (`setDocumentFocus` with that field id) opens the block in edit mode without focusing the root, and the field's registry binding takes focus.

## 7. Preview And Editor Sync

Backward (preview click → editor):

```mermaid
sequenceDiagram
    actor User
    participant Preview as Preview Pages
    participant Worker as WASM Worker
    participant Runtime as Action Runtime
    User->>Preview: Click page
    Preview->>Worker: jump_from_click
    Worker-->>Preview: PreviewFocusTarget
    Preview->>Runtime: editor::FocusField
```

Forward (compile → preview scroll):

```mermaid
sequenceDiagram
    participant Worker as WASM Worker
    participant Preview as Preview Pages
    Worker->>Preview: changed page fingerprints
    Preview->>Preview: scroll to nearest changed page
```

- Requests use the **displayed** preview revision, not the newest in-flight compile.
- Backward sync prefers `FieldSourceMapEntry`, then element `SourceMapEntry`.
- Forward sync scrolls the preview to the changed page nearest the current viewport anchor after a compile. Manual preview scrolling suppresses auto-scroll until the next compile revision.
- `editor::FocusField` is a stable action shared by preview clicks and sidebar navigation.

## 8. Bibliography Metadata Lookup

```mermaid
sequenceDiagram
    actor User
    participant Settings as Settings Dialog
    participant API as Tauri API
    participant Zotero as Zotero desktop app (local API)
    participant Sidebar as Bibliography Sidebar
    User->>Settings: turn on the Zotero search
    Settings->>API: save_global_settings
    Settings->>API: get_zotero_status (polled while the option is on)
    API->>Zotero: GET items/top?limit=1
    API-->>Settings: ZoteroStatus
    User->>Sidebar: title, author, year or DOI
    Sidebar->>API: lookup_bibliography_metadata
    API->>Zotero: GET items/top?q=…&qmode=…
    alt one item
        API->>Zotero: GET items?itemKey=…&format=biblatex
        API-->>Sidebar: Found(biblatex)
        Sidebar->>Sidebar: parse, unescape, fill or merge form
    else several items
        API-->>Sidebar: Ambiguous(candidates)
        User->>Sidebar: pick candidate
        Sidebar->>API: select_bibliography_lookup_candidate(key)
        API->>Zotero: GET items?itemKey=…&format=biblatex
        API-->>Sidebar: Found(biblatex)
    else disabled, Zotero closed, access off, not found, failed
        API-->>Sidebar: outcome kind
        Sidebar->>User: specific message
    end
```

- The lookup searches the library of the Zotero application running on the same computer, through its local API at `127.0.0.1:23119`. Érgo only reads: nothing is added to the library, and an identifier or a page that is not in it is added in Zotero first.
- Zotero answers only while it is open, and with `403` until its option to communicate with other applications is on; a refused connection, a `403` and any other status map to `not_running`, `access_disabled` and `unsupported` in `ZoteroStatus`, and to the matching lookup outcomes.
- The search runs on titles, creators and years first and on every field (where a DOI is) when that finds nothing. Notes, attachments and annotations are left out. One match is exported as BibLaTeX at once; several come back as candidates labelled with creators, year and title.
- Lookup, candidate selection and status run on the async runtime's blocking pool so HTTP never blocks the main thread.
- In the sidebar, a new entry starts with the search step and replaces the empty draft; the same lookup row inside the manual form (create or edit) merges the result over the draft — the lookup's entry type, authors, and provided fields win, other fields and the reference id are kept. LaTeX escapes are decoded and Zotero's `file` field dropped only on this lookup path.
