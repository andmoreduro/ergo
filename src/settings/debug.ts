/**
 * Debug-only UI (e.g. context menu "Inspect") is shown when this returns true.
 *
 * - Vite dev (`pnpm tauri dev`): always enabled
 * - Release builds: set `localStorage.setItem("ergo:debug", "1")` to enable
 */
export function isDebugMenuEnabled(): boolean {
    if (import.meta.env.DEV) {
        return true;
    }

    if (typeof window === "undefined") {
        return false;
    }

    return window.localStorage.getItem("ergo:debug") === "1";
}

/**
 * Preview latency measurements: the overlay at the bottom of the preview pane,
 * the per-paint console line and the `window.__ergoPerf` sample buffer. They are
 * a diagnostic, so they stay off unless asked for, in development builds too:
 *
 * - at launch: `VITE_ERGO_PREVIEW_TELEMETRY=1 pnpm tauri dev`
 * - in a running app, any build: `localStorage.setItem("ergo:telemetry", "1")`
 *   and reload
 *
 * The perf harness has its own listener and does not depend on this.
 */
export function isPreviewTelemetryEnabled(): boolean {
    if (import.meta.env.VITE_ERGO_PREVIEW_TELEMETRY === "1") {
        return true;
    }

    if (typeof window === "undefined") {
        return false;
    }

    return window.localStorage.getItem("ergo:telemetry") === "1";
}
