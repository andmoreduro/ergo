import type { Command } from "./types";
import { m } from "../paraglide/messages.js";

export interface HelpCommandDeps {
    openDocumentation: () => void;
    openAbout: () => void;
}

export const helpCommands = (deps: HelpCommandDeps): Command[] => [
    {
        id: "help::OpenDocumentation",
        label: m.menubar_documentation(),
        scope: "global",
        run: deps.openDocumentation,
    },
    {
        id: "help::OpenAbout",
        label: m.menubar_about(),
        scope: "global",
        run: deps.openAbout,
    },
];
