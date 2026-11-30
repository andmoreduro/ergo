//! The webview's own editing commands, run on behalf of an action.
//!
//! Cut, copy and paste are catalog actions (`edit::Cut`, `edit::Copy`,
//! `edit::Paste`, `edit::PasteAsPlainText`). The key the bundled keymap gives
//! each is the webview's own key for the command, and runs it by itself. From a
//! menu entry, or from a key the user moved the action to, the handler asks the
//! webview here to run the same command on whatever holds the selection. Either
//! way the webview fires the `cut` / `copy` / `paste` events the editors listen
//! to and reads or writes the system clipboard itself, so the page is never
//! given access to the clipboard.

use ergo_core::core_errors::ErgoError;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum EditingCommand {
    Cut,
    Copy,
    Paste,
    PasteAsPlainText,
}

impl EditingCommand {
    /// The name WebKit and Blink both give the command.
    #[cfg_attr(not(any(target_os = "linux", windows)), allow(dead_code))]
    fn name(self) -> &'static str {
        match self {
            EditingCommand::Cut => "Cut",
            EditingCommand::Copy => "Copy",
            EditingCommand::Paste => "Paste",
            EditingCommand::PasteAsPlainText => "PasteAndMatchStyle",
        }
    }
}

#[cfg(target_os = "linux")]
fn run_in_webview(webview: tauri::webview::PlatformWebview, command: EditingCommand) {
    use webkit2gtk::WebViewExt;

    webview.inner().execute_editing_command(command.name());
}

/// WebView2 has no call of its own for an editing command. The DevTools protocol
/// delivers one with a key event: this one names no key, so the page sees a
/// `keydown` that matches no shortcut and lets its default, the command, run.
#[cfg(windows)]
fn run_in_webview(webview: tauri::webview::PlatformWebview, command: EditingCommand) {
    use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
    use windows_core::HSTRING;

    let parameters = format!(
        r#"{{"type":"rawKeyDown","commands":["{}"]}}"#,
        command.name()
    );
    let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_, _| Ok(())));
    let _ = unsafe {
        webview.controller().CoreWebView2().and_then(|core| {
            core.CallDevToolsProtocolMethod(
                &HSTRING::from("Input.dispatchKeyEvent"),
                &HSTRING::from(parameters),
                &handler,
            )
        })
    };
}

#[cfg(not(any(target_os = "linux", windows)))]
fn run_in_webview(_webview: tauri::webview::PlatformWebview, _command: EditingCommand) {}

/// Runs `command` on the selection of the focused field of the window's page.
#[tauri::command]
pub fn run_editing_command(
    window: tauri::WebviewWindow,
    command: EditingCommand,
) -> Result<(), ErgoError> {
    window
        .with_webview(move |webview| run_in_webview(webview, command))
        .map_err(|error| ErgoError::Operation {
            message: error.to_string(),
        })
}
