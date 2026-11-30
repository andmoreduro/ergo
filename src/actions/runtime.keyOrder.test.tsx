import { beforeAll, describe, expect, it } from "vitest";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { BodyRuntimeHarness } from "../test/ActionRuntimeHarness";
import { installBundledKeyResolver } from "../test/bundledKeyResolver";
import { bodyPlugins } from "../editor/prosemirror/plugins";
import { isBlockEditing } from "../editor/prosemirror/blockEditMode";
import { createDiagram } from "../state/ast/defaults";
import { bodySchema } from "../editor/prosemirror/schema";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
    setActiveBodyView,
    clearActiveBodyView,
} from "../editor/prosemirror/activeView";
import { runBodyTab } from "../editor/prosemirror/bodyTabCommand";
import { stubBlockNodeViews } from "../editor/prosemirror/testing/stubBlockNodeViews";

describe("action runtime key order", () => {
    beforeAll(() => {
        installBundledKeyResolver();
    });

    // Ctrl+Enter is `editor::EnterTable`: the action enters the block, takes
    // the key, and ProseMirror never sees it (it used to act on it as well).
    it("enters a whole-selected block once, through the action, on Ctrl+Enter", async () => {
        const diagram = createDiagram("diag1");
        const block = bodySchema.nodes.diagram.create({
            elementId: diagram.id,
            element: diagram,
        });
        const doc = bodySchema.nodes.doc.create(null, [block]);

        let state = EditorState.create({
            doc,
            plugins: bodyPlugins(),
            selection: NodeSelection.create(doc, 0),
        });

        const mount = document.createElement("div");
        document.body.appendChild(mount);
        let seenByProseMirror = 0;
        const view = new EditorView(mount, {
            state,
            nodeViews: stubBlockNodeViews(),
            handleKeyDown: () => {
                seenByProseMirror += 1;
                return false;
            },
            dispatchTransaction(tr) {
                state = state.apply(tr);
                view.updateState(state);
            },
        });
        setActiveBodyView(view);

        const host = document.createElement("div");
        document.body.appendChild(host);
        const root = createRoot(host);
        await act(async () => {
            root.render(createElement(BodyRuntimeHarness));
        });

        view.focus();
        const event = new KeyboardEvent("keydown", {
            key: "Enter",
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        });
        view.dom.dispatchEvent(event);

        expect(isBlockEditing(view.state, "diag1")).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(seenByProseMirror).toBe(0);

        await act(async () => {
            root.unmount();
        });
        view.destroy();
        clearActiveBodyView(view);
        mount.remove();
        host.remove();
    });

    it("runs body Tab in capture before preventDefault traps the key for WebView", async () => {
        const diagram = createDiagram("diag1");
        const block = bodySchema.nodes.diagram.create({
            elementId: diagram.id,
            element: diagram,
        });
        const doc = bodySchema.nodes.doc.create(null, [block]);

        let state = EditorState.create({
            doc,
            plugins: bodyPlugins(),
            selection: NodeSelection.create(doc, 0),
        });

        const mount = document.createElement("div");
        document.body.appendChild(mount);
        const view = new EditorView(mount, {
            state,
            nodeViews: stubBlockNodeViews(),
            dispatchTransaction(tr) {
                state = state.apply(tr);
                view.updateState(state);
            },
        });
        setActiveBodyView(view);
        view.focus();

        const handled = runBodyTab(view, { shiftKey: false });
        expect(handled).toBe(true);
        expect(isBlockEditing(view.state, "diag1")).toBe(true);

        view.destroy();
        clearActiveBodyView(view);
        mount.remove();
    });
});
