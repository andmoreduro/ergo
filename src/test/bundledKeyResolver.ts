import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    initSync,
    KeyResolver as WasmKeyResolver,
} from "../wasm-keymap/ergo_keymap_wasm.js";
import {
    installKeyResolver,
    keyResolverFromJson,
    type KeyResolver,
} from "../actions/keyResolver";

let initialized = false;

/**
 * Installs the real keymap resolver (the Rust one, as WebAssembly) holding the
 * bundled keymap, so a test presses keys against the keymap the app ships.
 * Needs the wasm-pack output (`pnpm build:wasm:dev`), like the app itself.
 */
export const installBundledKeyResolver = (): KeyResolver => {
    if (!initialized) {
        initSync({
            module: readFileSync(
                resolve(__dirname, "../wasm-keymap/ergo_keymap_wasm_bg.wasm"),
            ),
        });
        initialized = true;
    }
    const resolver = keyResolverFromJson(new WasmKeyResolver());
    installKeyResolver(resolver);
    return resolver;
};
