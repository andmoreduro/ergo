import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ActionId } from "../bindings/ActionId";
import type { ActionResolution } from "../bindings/ActionResolution";
import { useActionOverlay, useActionSurface } from "./actionSurfaces";
import { FocusableActionContext } from "./contexts/FocusableActionContext";
import { bundledKeyEvent } from "./keyActions";
import { installKeyResolver } from "./keyResolver";
import {
    ActionContextProvider,
    ActionRuntimeProvider,
    type ActionHandlerMap,
} from "./runtime";

// The runtime's contract with a resolver and with handlers, whatever the keymap
// says: every key here resolves to what the test decides.
const resolveTo = (resolution: ActionResolution) => {
    const resolve = vi.fn(() => resolution);
    installKeyResolver({ resolve, resetSequence: vi.fn(), setKeymap: vi.fn() });
    return resolve;
};

const matched = (id: ActionId): ActionResolution => ({
    status: "matched",
    invocation: { id, payload: null },
});

const CONTEXTS = ["app"];
const ACTION: ActionId = "core::Confirm";

let root: Root | null = null;
let host: HTMLElement | null = null;

const mount = async (tree: ReactNode) => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
        root!.render(<ActionRuntimeProvider>{tree}</ActionRuntimeProvider>);
    });
};

/** Presses Enter on `target`; `reached` tells whether the key got to it. */
const pressEnter = (target: Element) => {
    const event = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
    });
    let reached = false;
    const listener = () => {
        reached = true;
    };
    target.addEventListener("keydown", listener);
    target.dispatchEvent(event);
    target.removeEventListener("keydown", listener);
    return { prevented: event.defaultPrevented, reached };
};

const Tree = ({
    parent,
    child,
    children,
}: {
    parent: ActionHandlerMap;
    child: ActionHandlerMap;
    children?: ReactNode;
}) => (
    <ActionContextProvider id="parent" contexts={CONTEXTS} handlers={parent}>
        <FocusableActionContext id="child" contexts={CONTEXTS} handlers={child}>
            {children ?? <button id="target" type="button" />}
        </FocusableActionContext>
    </ActionContextProvider>
);

const target = () => document.getElementById("target")!;

describe("action runtime key dispatch", () => {
    afterEach(async () => {
        await act(async () => {
            root?.unmount();
        });
        host?.remove();
        installKeyResolver(null);
    });

    it("takes the key when a handler takes the action", async () => {
        resolveTo(matched(ACTION));
        const parent = vi.fn(() => true);
        await mount(<Tree parent={{ [ACTION]: parent }} child={{ [ACTION]: () => true }} />);

        expect(pressEnter(target())).toEqual({ prevented: true, reached: false });
        expect(parent).not.toHaveBeenCalled();
    });

    it("asks the next context up when a handler declines, and leaves an unhandled key alone", async () => {
        resolveTo(matched(ACTION));
        const parent = vi.fn(() => false);
        await mount(<Tree parent={{ [ACTION]: parent }} child={{ [ACTION]: () => false }} />);

        expect(pressEnter(target())).toEqual({ prevented: false, reached: true });
        expect(parent).toHaveBeenCalledTimes(1);
    });

    // The key's own default in the webview is the action: nobody above is
    // asked, and the key goes on untouched.
    it("leaves the key to the webview on a native result, without asking further up", async () => {
        resolveTo(matched(ACTION));
        const parent = vi.fn(() => true);
        await mount(<Tree parent={{ [ACTION]: parent }} child={{ [ACTION]: () => "native" }} />);

        expect(pressEnter(target())).toEqual({ prevented: false, reached: true });
        expect(parent).not.toHaveBeenCalled();
    });

    it("swallows a key the keymap unbound", async () => {
        resolveTo({ status: "unbound" });
        await mount(<Tree parent={{}} child={{}} />);

        expect(pressEnter(target())).toEqual({ prevented: true, reached: false });
    });

    it("does not resolve text typed into a field", async () => {
        const resolve = resolveTo(matched(ACTION));
        await mount(
            <Tree parent={{}} child={{}}>
                <input id="target" />
            </Tree>,
        );

        const event = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
        target().dispatchEvent(event);

        expect(resolve).not.toHaveBeenCalled();
        expect(event.defaultPrevented).toBe(false);
    });

    it("does not resolve again a key an action delivered to a key-driven surface", async () => {
        const resolve = resolveTo(matched(ACTION));
        await mount(<Tree parent={{}} child={{}} />);

        target().dispatchEvent(bundledKeyEvent(ACTION)!);

        expect(resolve).not.toHaveBeenCalled();
    });

    it("asks an open overlay first, then the surfaces around the focus, then the contexts", async () => {
        resolveTo(matched(ACTION));
        const order: string[] = [];
        const decline = (name: string) => () => {
            order.push(name);
            return false;
        };
        const Surfaces = () => {
            useActionOverlay(true, { [ACTION]: decline("overlay") });
            const outer = useActionSurface({ [ACTION]: decline("outer surface") });
            const inner = useActionSurface({ [ACTION]: decline("inner surface") });
            return (
                <div {...outer}>
                    <button id="target" type="button" {...inner} />
                </div>
            );
        };
        await mount(
            <Tree parent={{ [ACTION]: decline("parent") }} child={{ [ACTION]: decline("child") }}>
                <Surfaces />
            </Tree>,
        );

        pressEnter(target());

        expect(order).toEqual([
            "overlay",
            "inner surface",
            "outer surface",
            "child",
            "parent",
        ]);
    });
});
