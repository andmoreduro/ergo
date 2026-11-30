//! The keymap resolver, running inside the page.
//!
//! A key press has to be resolved before the event that carries it ends: only
//! then can the page let the key's own default run when the action declines it,
//! or stop it when the action takes it. An IPC round trip answers too late, so
//! the resolver of `ergo-core` is compiled to WebAssembly and called from the
//! action runtime synchronously. It is the same code the backend uses to
//! validate keymaps and list shortcuts; there is no second resolver.

use ergo_core::action_types::{ActionContextSnapshot, LogicalKeyEvent};
use ergo_core::actions::{resolve_key_event_with_settings, ActionResolverState};
use ergo_core::settings::{bundled_keymap_settings, normalize_keymap_settings, KeymapSettings};
use wasm_bindgen::prelude::*;

/// Resolver state for one page: the keymap in effect and the multi-stroke
/// sequence in progress. JSON in, JSON out, in the shapes of `src/bindings/`.
pub struct Resolver {
    state: ActionResolverState,
    settings: KeymapSettings,
}

impl Default for Resolver {
    fn default() -> Self {
        Self {
            state: ActionResolverState::default(),
            settings: bundled_keymap_settings(),
        }
    }
}

impl Resolver {
    /// Replaces the keymap (a `KeymapSettings`). A sequence in progress under
    /// the previous keymap is dropped.
    pub fn set_keymap(&mut self, settings_json: &str) -> Result<(), String> {
        let settings: KeymapSettings =
            serde_json::from_str(settings_json).map_err(|error| error.to_string())?;
        self.settings = normalize_keymap_settings(settings);
        self.state = ActionResolverState::default();
        Ok(())
    }

    /// Resolves a `LogicalKeyEvent` in an `ActionContextSnapshot` into an
    /// `ActionResolution`. `now_ms` is the page's monotonic clock.
    pub fn resolve(
        &self,
        event_json: &str,
        snapshot_json: &str,
        now_ms: f64,
    ) -> Result<String, String> {
        let event: LogicalKeyEvent =
            serde_json::from_str(event_json).map_err(|error| error.to_string())?;
        let snapshot: ActionContextSnapshot =
            serde_json::from_str(snapshot_json).map_err(|error| error.to_string())?;
        let resolution = resolve_key_event_with_settings(
            &self.state,
            &self.settings,
            event,
            snapshot,
            now_ms.max(0.0) as u64,
        );
        serde_json::to_string(&resolution).map_err(|error| error.to_string())
    }

    pub fn reset_sequence(&self, window_id: &str) {
        self.state.clear_pending_sequence(window_id);
    }
}

#[wasm_bindgen]
#[derive(Default)]
pub struct KeyResolver {
    inner: Resolver,
}

#[wasm_bindgen]
impl KeyResolver {
    /// A resolver holding the bundled keymap.
    #[wasm_bindgen(constructor)]
    pub fn new() -> KeyResolver {
        KeyResolver::default()
    }

    #[wasm_bindgen(js_name = setKeymap)]
    pub fn set_keymap(&mut self, settings_json: &str) -> Result<(), JsError> {
        self.inner
            .set_keymap(settings_json)
            .map_err(|error| JsError::new(&error))
    }

    pub fn resolve(
        &self,
        event_json: &str,
        snapshot_json: &str,
        now_ms: f64,
    ) -> Result<String, JsError> {
        self.inner
            .resolve(event_json, snapshot_json, now_ms)
            .map_err(|error| JsError::new(&error))
    }

    #[wasm_bindgen(js_name = resetSequence)]
    pub fn reset_sequence(&self, window_id: &str) {
        self.inner.reset_sequence(window_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const APP: &str = r#"{"window_id":"main","focused_context_id":"app","nodes":[{"id":"app","contexts":["app"]}]}"#;

    fn press(resolver: &Resolver, key: &str, now_ms: f64) -> serde_json::Value {
        let event = format!(r#"{{"window_id":"main","key":"{key}","modifiers":["Control"]}}"#);
        serde_json::from_str(&resolver.resolve(&event, APP, now_ms).unwrap()).unwrap()
    }

    fn keymap(overrides: &str) -> String {
        format!(
            r#"{{"keymap_bindings":[
                {{"action_id":"workspace::NewProject","context":"app","sequence":[{{"key":"n","modifiers":["Control"]}}]}},
                {{"action_id":"workspace::OpenProject","context":"app","sequence":[{{"key":"o","modifiers":["Control"]}},{{"key":"o","modifiers":["Control"]}}]}}
            ],"keymap_overrides":{overrides}}}"#
        )
    }

    #[test]
    fn resolves_json_events_against_the_keymap_it_was_given() {
        let mut resolver = Resolver::default();
        resolver.set_keymap(&keymap("[]")).unwrap();

        let matched = press(&resolver, "n", 0.0);
        assert_eq!(matched["status"], "matched");
        assert_eq!(matched["invocation"]["id"], "workspace::NewProject");
        assert_eq!(press(&resolver, "q", 0.0)["status"], "noMatch");
    }

    #[test]
    fn a_sequence_in_progress_expires_on_the_callers_clock() {
        let mut resolver = Resolver::default();
        resolver.set_keymap(&keymap("[]")).unwrap();

        assert_eq!(press(&resolver, "o", 0.0)["status"], "pendingSequence");
        assert_eq!(press(&resolver, "o", 100.0)["status"], "matched");

        assert_eq!(press(&resolver, "o", 1000.0)["status"], "pendingSequence");
        // The second stroke arrives after the sequence timed out: it starts a
        // new sequence instead of completing the old one.
        assert_eq!(press(&resolver, "o", 5000.0)["status"], "pendingSequence");
    }

    #[test]
    fn a_bundled_key_the_profile_unbound_resolves_to_unbound() {
        let mut resolver = Resolver::default();
        resolver
            .set_keymap(&keymap(
                r#"[{"action_id":"workspace::NewProject","context":"app","sequence":[]}]"#,
            ))
            .unwrap();

        assert_eq!(press(&resolver, "n", 0.0)["status"], "unbound");
    }
}
