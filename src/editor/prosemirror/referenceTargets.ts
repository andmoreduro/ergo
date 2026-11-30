import { useEffect } from "react";
import type { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { DocumentAST } from "../../bindings/DocumentAST";
import { m } from "../../paraglide/messages.js";
import { useDocumentAstSelector } from "../../state/DocumentContext";

/**
 * What a citation chip can point at: bibliography entries and body elements. A
 * chip outlives its target (the figure is deleted, the entry removed) and the
 * document then prints `??` in its place; the editor marks the chip so the cause
 * is visible where it can be fixed.
 */
let targets: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

export const setReferenceTargets = (ids: ReadonlySet<string>): void => {
    targets = ids;
    for (const listener of listeners) {
        listener();
    }
};

const SEPARATOR = "\n";

/** Ids of everything a chip can point at, as one string a selector can compare. */
export const referenceTargetsSignature = (ast: DocumentAST): string => {
    const ids: string[] = ast.references.map((reference) => reference.id);
    for (const section of ast.sections) {
        if (section.type === "Content") {
            for (const element of section.elements) {
                ids.push(element.id);
            }
        }
    }
    return ids.join(SEPARATOR);
};

/** Keeps the editors' view of the valid targets in step with the document. */
export const useReferenceTargetsSync = (): void => {
    const signature = useDocumentAstSelector(referenceTargetsSignature);
    useEffect(() => {
        setReferenceTargets(new Set(signature.split(SEPARATOR)));
    }, [signature]);
};

export const MISSING_REFERENCE_CLASS = "ergo-ref-chip--missing";

const referenceTargetsKey = new PluginKey<DecorationSet>("referenceTargets");

export const missingReferenceDecorations = (doc: PMNode): DecorationSet => {
    const decorations: Decoration[] = [];
    doc.descendants((node, pos) => {
        if (
            node.type.name === "reference" &&
            !targets.has(String(node.attrs.referenceId))
        ) {
            decorations.push(
                Decoration.node(pos, pos + node.nodeSize, {
                    class: MISSING_REFERENCE_CLASS,
                    title: m.editor_reference_missing(),
                }),
            );
        }
    });
    return DecorationSet.create(doc, decorations);
};

/**
 * Marks the chips whose target is gone. The whole document is scanned only when
 * the set of targets changes; edits in between just carry the marks along.
 */
export const referenceTargetsPlugin = (): Plugin<DecorationSet> =>
    new Plugin<DecorationSet>({
        key: referenceTargetsKey,
        state: {
            init: (_config, state) => missingReferenceDecorations(state.doc),
            apply: (tr, current) => {
                if (tr.getMeta(referenceTargetsKey)) {
                    return missingReferenceDecorations(tr.doc);
                }
                return tr.docChanged ? current.map(tr.mapping, tr.doc) : current;
            },
        },
        props: {
            decorations: (state) => referenceTargetsKey.getState(state),
        },
        view: (view) => {
            const refresh = (): void => {
                if (!view.isDestroyed) {
                    view.dispatch(view.state.tr.setMeta(referenceTargetsKey, true));
                }
            };
            listeners.add(refresh);
            return {
                destroy: () => {
                    listeners.delete(refresh);
                },
            };
        },
    });
