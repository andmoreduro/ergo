import type { ActionInvocation } from "../bindings/ActionInvocation";

/** What set an action off, when a key press did. */
export interface ActionTrigger {
    /** The key press that resolved to the action. */
    event: KeyboardEvent;
}

/**
 * What a handler did with an action:
 * - `true` or nothing: it took it. A key that triggered it stops there.
 * - `false`: it declines, and the next surface or context up the chain is asked.
 * - `"native"`: the key that triggered the action already does this by itself
 *   in the webview (moving the caret, deleting a character, pasting), so the
 *   key is left alone to do it. Only meaningful with a key trigger.
 */
export type ActionHandlerResult = boolean | void | "native";

export type ActionHandler = (
    invocation: ActionInvocation,
    trigger?: ActionTrigger,
) => ActionHandlerResult | Promise<boolean | void>;
