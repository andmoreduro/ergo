import init, {
    KeyResolver as WasmKeyResolver,
} from "../wasm-keymap/ergo_keymap_wasm.js";
import wasmUrl from "../wasm-keymap/ergo_keymap_wasm_bg.wasm?url";
import { keyResolverFromJson, type KeyResolver } from "./keyResolver";

/**
 * Loads the Rust keymap resolver into the page. It starts with the bundled
 * keymap, so keys resolve before the saved keymap arrives from the backend.
 */
export const loadWasmKeyResolver = async (): Promise<KeyResolver> => {
    await init({ module_or_path: wasmUrl });
    return keyResolverFromJson(new WasmKeyResolver());
};
