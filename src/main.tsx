import "./perf/appStartTimestamp";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import "./styles/global.css";
import App from "./App";
import { TauriApi } from "./api/tauri";
import { installKeyResolver } from "./actions/keyResolver";
import { loadWasmKeyResolver } from "./actions/wasmKeyResolver";

const LOG_LEVELS: ("error" | "warn" | "info" | "log")[] = [
    "error",
    "warn",
    "info",
    "log",
];

function interceptConsole() {
    for (const level of LOG_LEVELS) {
        const original = console[level];
        console[level] = (...args: unknown[]) => {
            original.apply(console, args);
            try {
                const message = args
                    .map((arg) =>
                        typeof arg === "string" ? arg : JSON.stringify(arg),
                    )
                    .join(" ");
                void TauriApi.logToFile(level, message, "console");
            } catch {
                // Ignore logging failures to avoid recursion.
            }
        };
    }
}

interceptConsole();

// Keys resolve inside the page, so the resolver is in place before the first
// key can be pressed. Without it the app still opens; it has no shortcuts.
void loadWasmKeyResolver()
    .then(installKeyResolver)
    .catch((error: unknown) => {
        console.error("Failed to load the keymap resolver:", error);
    })
    .finally(() => {
        ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
            <StrictMode>
                <App />
            </StrictMode>,
        );
    });
