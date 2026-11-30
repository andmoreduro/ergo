use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use ts_rs::TS;

use crate::ast::{ActionId, KeyModifier, KeyStroke};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ActionInvocation {
    pub id: ActionId,
    #[serde(default)]
    #[ts(type = "unknown | null")]
    pub payload: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ActionDescriptor {
    pub id: ActionId,
    pub label_key: String,
    pub description_key: String,
    pub category: String,
    pub default_context: String,
    pub allows_keybinding: bool,
    pub requires_project: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ContextDescriptor {
    pub name: String,
    pub description_key: String,
    #[serde(default)]
    pub attribute_keys: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ActionContextNode {
    pub id: String,
    #[serde(default)]
    pub parent_id: Option<String>,
    #[serde(default)]
    pub contexts: Vec<String>,
    #[serde(default)]
    pub attributes: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ActionContextSnapshot {
    pub window_id: String,
    #[serde(default)]
    pub focused_context_id: Option<String>,
    #[serde(default)]
    pub nodes: Vec<ActionContextNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct LogicalKeyEvent {
    pub window_id: String,
    pub key: String,
    #[serde(default)]
    pub modifiers: Vec<KeyModifier>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum ActionResolution {
    NoMatch,
    PendingSequence {
        sequence: Vec<KeyStroke>,
        fallback: Option<ActionInvocation>,
        timeout_ms: u32,
    },
    Matched {
        invocation: ActionInvocation,
    },
    Cancelled,
    /// The bundled keymap binds this key here, and the active profile took the
    /// binding away: the key does nothing.
    Unbound,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct KeymapConflict {
    pub action_id: ActionId,
    pub conflicting_action_id: ActionId,
    pub context: String,
    /// Context of the conflicting binding (needed to unbind it precisely).
    pub conflicting_context: String,
    pub sequence: Vec<KeyStroke>,
    #[serde(default)]
    #[ts(type = "unknown | null")]
    pub payload: Option<Value>,
    #[serde(default)]
    #[ts(type = "unknown | null")]
    pub conflicting_payload: Option<Value>,
}

/// Whether an action applies to a given context snapshot, and the shortcut that
/// would trigger it there (the most specific effective binding whose context
/// matches). Drives the command palette and shortcut labels.
#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct ActionAvailability {
    pub id: ActionId,
    pub available: bool,
    pub shortcut: Option<Vec<KeyStroke>>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct KeymapValidationResult {
    pub conflicts: Vec<KeymapConflict>,
    pub errors: Vec<String>,
}
