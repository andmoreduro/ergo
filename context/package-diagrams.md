# Package Diagrams

Source-module ownership and allowed dependency direction.

```mermaid
flowchart TB
    subgraph Frontend ["Frontend (src/)"]
        AppRoot[App + layout]
        SettingsFe[settings/]
        Hooks[hooks/]
        Workers[workers/]
        ActionsFe[actions/]
        TauriApi[api/tauri]
        Bindings[bindings generated]
    end
    subgraph WasmCrate ["ergo-engine-wasm"]
        WasmBindgen[wasm_bindgen API]
        WasmEngine[engine]
    end
    subgraph KeymapWasm ["ergo-keymap-wasm"]
        KeymapBindgen[wasm_bindgen API]
    end
    subgraph CoreCrate ["ergo-core"]
        ActionsCore[actions + keymap + contexts]
        Session[document_session]
        TypstSource[typst_source]
        PreviewPipe[preview pipeline]
        Vfs[vfs + world]
        Ast[ast + template_spec]
        CoreSettings[settings]
    end
    subgraph TauriShell ["Tauri shell (src-tauri/src)"]
        Lib[lib + commands]
        ArchivePkg[archive]
        SettingsPkg[settings]
        ActionsPkg[actions_commands]
    end
    AppRoot --> Hooks
    AppRoot --> ActionsFe
    ActionsFe == in-page calls ==> KeymapBindgen
    KeymapBindgen --> ActionsCore
    ActionsPkg --> ActionsCore
    ActionsCore --> CoreSettings
    AppRoot --> SettingsFe
    SettingsFe --> TauriApi
    Hooks --> Workers
    Hooks --> TauriApi
    Workers --> Bindings
    TauriApi --> Bindings
    WasmBindgen --> WasmEngine
    WasmEngine --> Session
    WasmEngine --> PreviewPipe
    Session --> Ast
    Session --> TypstSource
    PreviewPipe --> Vfs
    Lib --> Session
    Lib --> ArchivePkg
    Lib --> SettingsPkg
    Lib --> ActionsPkg
    SettingsPkg --> CoreSettings
    Ast --> CoreSettings
    ArchivePkg --> Vfs
    Workers == worker messages ==> WasmBindgen
    TauriApi == invoke ==> Lib
    Bindings -. ts-rs from .-> Ast
```

## Package Notes

- `editor/prosemirror/` owns the content-body ProseMirror schema, AST bridge, section diff → `DocumentEvent` translation, plugins, and React NodeViews for block objects. It depends on `state/` and `bindings/` but not on layout components except through NodeView adapters.
- `api/tauri` is the only frontend module that calls Tauri `invoke`.
- `settings/` is the frontend configuration layer. `SettingsProvider` is the only place components read global or keymap settings from (`useGlobalSettings`, `useKeymap`, `useSettingsActions`, `usePreviewSettings`, `useDefaultEquationSyntax`); `settingsStore` loads and persists through `api/tauri`; `global/`, `keymap/` and `project/` hold defaults, merge/normalization and template-derived project defaults. `commands/` owns the command registry and types only.
- `ergo-core::settings` defines `GlobalSettings` (defaults embedded from `defaults/default_settings.json`), `KeymapSettings` and `ProjectSettings`; `ast` re-exports them for the document model. The app-shell `settings` package persists them and exposes the IPC commands.
- `workers/compiler.worker` loads `ergo-engine-wasm`; preview compiles never go through Tauri IPC.
- `document_session_commands` mirrors AST to the backend session; architecture tests forbid `compile_document` on that path.
- `ergo-core` also owns `preview_sync*`, `compile_artifacts`, `resource_watch`, `package_resolver`, and IPC DTO crates (`*_types`, `document_outline`, `document_resources`).
- `typst_source/` owns canonical Typst materialization: `lib.typ`, project page/text settings, per-element fragments, references, source-map field formatting, fragment hashing inputs, and low-level Typst literal formatting.
- `document_session*` owns AST snapshot/event orchestration, incremental fragment cache checks, project source layout assembly, and VFS writes.
- `archive` packs the backend VFS and asks `ergo-core` for template and document dependency package files; `compiler` commands handle font loading, source writes, and `write_bytes_to_path`.
- `ergo-core` owns the action system that is not UI: `action_catalog` (catalog, palette exclusions), `action_context` (context expressions, specificity and nearness to the focus), `action_keymap` (binding identity, effective bindings, validation), `actions` (the resolver and per-window sequence state) and `action_types` (IPC DTOs). The Tauri shell's `actions_commands` exposes the catalog, validation and palette availability over IPC; it does not resolve keys.
- `ergo-keymap-wasm` is the resolver of `ergo-core` behind a `wasm_bindgen` API (JSON in, JSON out), built by `wasm-pack` into the generated `src/wasm-keymap/`. Nothing else depends on it.
- `src/actions/` is the frontend action runtime: `runtime` (the one key listener, the context tree, dispatch), `keyResolver` (the resolver as the runtime sees it) and `wasmKeyResolver` (its loader, imported only by the entry point), `actionSurfaces` (surfaces and overlays: handlers and context names anchored to elements), `keyActions` (the `core` key actions: their bundled keys, their delivery as key events, their explicit implementation). Components declare what they do with an action through `actionSurfaces` or a context provider; they never listen to keys.
- `editing_commands` is the only module that asks the webview to run an editing command of its own (cut, copy, paste); it holds the per-platform call and the `run_editing_command` IPC command. On the frontend, `editor/nativeChordGuards` names the chords whose webview default the action runtime suppresses before resolution.
- IPC DTO crates export via `ts-rs` into `src/bindings/`; frontend must not hand-maintain binding mirrors or consume generated files from crate-local paths.
