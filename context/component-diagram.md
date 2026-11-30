# Component Diagram

High-level runtime containers, responsibilities, and IPC boundaries for the React frontend, WASM compiler worker, Tauri/Rust backend, and host OS.

## Architecture Overview

Érgo is a local-first desktop application:

1. **Frontend (React / TypeScript / Vite):** UI, action context tree, the keymap resolver (the Rust resolver as WebAssembly, in the page), local `DocumentAST` with undo/redo, template metadata form fields, a ProseMirror-controlled content-body editor (one view per content section), preview page rendering, and orchestration hooks.
2. **WASM Compiler Worker:** Hot-path `DocumentSession`, VFS, main and resource preview compiles, `PreviewSyncState`, page rendering, and export rendering (`ergo-engine-wasm` + `ergo-core`).
3. **Backend (Tauri / Rust):** Action catalog, keymap validation and persistence, mirrored `DocumentSession` and VFS for archive I/O, settings persistence, and host file/dialog I/O.
4. **Host OS:** WebView, `.ergproj` archives, app config under `Ergo`, and Typst package cache.

**Editable state vs compilable source:** React updates `DocumentAST` immediately. The WASM worker owns canonical Typst materialization and all preview compiles. The backend `DocumentSession` mirrors AST snapshots and events over IPC for save/open only.

## Component Diagram

```mermaid
flowchart TB
    subgraph Frontend ["Frontend"]
        UI[UI]
        Actions[Action Runtime]
        KeyResolver[Keymap Resolver WASM]
        DocState[Document State]
        SettingsProvider[Settings Provider]
        TauriClient[Tauri Client]
    end
    subgraph WasmWorker ["WASM Compiler Worker"]
        WorkerBridge[Compiler Worker]
        PreviewEngine[Preview Engine]
    end
    subgraph Backend ["Backend"]
        Handlers[IPC Handlers]
        Session[DocumentSession mirror]
        Archive[Archive Manager]
        Settings[Settings Store]
        ActionCatalog[Action Catalog + Keymap]
    end
    subgraph Host ["Host OS"]
        WebView[WebView]
        ProjectFiles[(.ergproj)]
        AppConfig[(App config)]
        TypstCache[(Typst package cache)]
    end
    Frontend -. rendered in .-> WebView
    Actions --> KeyResolver
    SettingsProvider -- keymap --> KeyResolver
    DocState == sync + compile ==> WorkerBridge
    WorkerBridge --> PreviewEngine
    SettingsProvider --> TauriClient
    UI --> SettingsProvider
    TauriClient == IPC ==> Handlers
    Handlers --> ActionCatalog
    Handlers --> Session
    Handlers --> Archive
    Handlers --> Settings
    Archive <== read/write ==> ProjectFiles
    Settings <== read/write ==> AppConfig
    PreviewEngine -. resolve packages .-> TypstCache
```

## Component Notes

- **Frontend UI** follows atomic layers under `src/components/`: atoms (native controls), molecules (`Dialog`, `DropdownMenu`, `MenuPanel`, shared fields), organisms (feature editors and dialogs), layout (menubar and workspace regions), screens (welcome). Organisms do not import layout modules; shared types (e.g. outline targeting) live in `src/editor/` or bindings, not in layout files.
- **Preview Engine** wraps `DocumentSession`, `preview_pipeline`, dual `ErgoWorld` instances (main + resource previews with comemo), `PreviewSyncState`, and visible-region page rasterization. Region rasterization uses a vendored `ergo-typst-render` (`render_region`) that rasterizes only a rectangular slice (`x` and `y` bounds) of a page into straight-alpha RGBA, so cost scales with the on-screen area rather than the page.
- **Preview Pages** own DOM layout, viewport observation, visible-region computation (page rect intersected with the pane on both axes), canvas compositing, click coordinate conversion, and compile-driven page scroll. Each page is a `CanvasPreview` whose worker-rasterized region is uploaded as a transferable `ImageBitmap` and drawn (`drawImage`) onto a region-sized `<canvas>` positioned within the page surface; a white surface is the placeholder before paint and wherever the region does not cover. By default nothing off-screen (above/below or left/right) is rasterized; an advanced overscan setting pre-renders a margin.
- **DocumentSession (mirror)** on the backend applies the same typed events as WASM so `save_project` packs a consistent VFS. It does not compile on the IPC sync path.
- **Tauri API Client** imports IPC DTOs only from generated `src/bindings/`. Byte payloads (project files, packages, fonts, exports, imported assets) travel as raw IPC bodies decoded into typed-array views, so the UI thread never parses bytes as JSON; heavy commands execute on the backend's blocking pool, keeping the WebView responsive.
- **Action Runtime** is the only listener of key presses. It resolves each one with the **Keymap Resolver** and dispatches the resulting action, with the same action IDs commands and menus use, to the surface under the focus and up the context tree. Rust owns catalog, keymap schema, sequence resolution, and context matching.
- **Keymap Resolver** is the resolver of `ergo-core` compiled to WebAssembly and loaded into the page before the first render, so a key is resolved inside its own event: the runtime can stop the key when an action takes it and let its default run when none does. It holds the keymap in effect (bundled bindings plus the active profile) and the multi-stroke sequence in progress. The backend runs the same code to validate keymaps and to list the shortcuts of the command palette.
- **Settings Provider** is the single frontend access point for configuration: it loads global and keymap settings through the Tauri client at startup, persists every change, applies theme and locale, and exposes typed hooks (global settings merged with the shipped defaults, keymap profile with conflicts, preview tuning, identity-stable mutators). Project settings are document state and flow through Document State. Persisted UI layout (workspace column widths) is part of global settings.
- **Document State + History** (`DocumentContext`) stores local AST, queued events, undo entries `{ forwardEvents, inverseEvents }`, and focus state. `dispatch` and body `commitDocumentEvents` both commit through `COMMIT_EVENTS` and `applyDocumentEvents`; WASM compile is the hot path; the Tauri backend VFS mirror runs on bootstrap and before save, not per keystroke.
- **Archive Manager** packs the backend VFS on save; open mounts files and bootstraps from `.ergproj/document_state.json`.
- **VirtualFileSystem** retains Typst `Source` for text paths and bytes for assets; paths use `/` separators.
- Preview sync message flow: `sequence-diagrams.md` §1 and §7. Module ownership: `package-diagrams.md`.
