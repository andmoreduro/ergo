import type { ActionContextSnapshot } from "../bindings/ActionContextSnapshot";
import type { ActionResolution } from "../bindings/ActionResolution";
import type { KeymapSettings } from "../bindings/KeymapSettings";
import type { LogicalKeyEvent } from "../bindings/LogicalKeyEvent";

/**
 * The keymap resolver as the action runtime sees it. A key press is resolved
 * inside the event that carries it: only then can the runtime stop the key
 * when an action takes it and let the key's own default run when none does.
 *
 * The one implementation is the Rust resolver compiled to WebAssembly
 * (`wasmKeyResolver.ts`); the runtime never resolves keys by itself.
 */
export interface KeyResolver {
    resolve: (
        event: LogicalKeyEvent,
        snapshot: ActionContextSnapshot,
        nowMs: number,
    ) => ActionResolution;
    /** Drops a multi-stroke sequence in progress. */
    resetSequence: (windowId: string) => void;
    /** Replaces the keymap in effect (bundled bindings plus profiles). */
    setKeymap: (settings: KeymapSettings) => void;
}

let installed: KeyResolver | null = null;

export const installKeyResolver = (resolver: KeyResolver | null): void => {
    installed = resolver;
};

export const getKeyResolver = (): KeyResolver | null => installed;

/** The exports of the WebAssembly resolver: JSON in, JSON out. */
export interface JsonKeyResolver {
    resolve: (eventJson: string, snapshotJson: string, nowMs: number) => string;
    resetSequence: (windowId: string) => void;
    setKeymap: (settingsJson: string) => void;
}

export const keyResolverFromJson = (resolver: JsonKeyResolver): KeyResolver => ({
    resolve: (event, snapshot, nowMs) =>
        JSON.parse(
            resolver.resolve(JSON.stringify(event), JSON.stringify(snapshot), nowMs),
        ) as ActionResolution,
    resetSequence: (windowId) => resolver.resetSequence(windowId),
    setKeymap: (settings) => resolver.setKeymap(JSON.stringify(settings)),
});
