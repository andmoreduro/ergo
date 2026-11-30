use serde::{Deserialize, Serialize};
use std::{fmt, str::FromStr};
use ts_rs::TS;

// Configuration types live in `crate::settings`; they stay reachable from here
// because the document model (`ProjectMetadata`) and the keymap primitives
// below reference them.
pub use crate::settings::{
    normalize_keymap_settings, GlobalSettings, KeyBindingPreference, KeymapProfileRecord,
    KeymapSettings, ProjectSettings, TemplateOverride, CUSTOM_KEYMAP_PROFILE_ID,
    DEFAULT_KEYMAP_PROFILE_ID,
};

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct DocumentAST {
    pub version: String,
    pub metadata: ProjectMetadata,
    pub dependencies: DependencyManifest,
    #[serde(default)]
    pub references: Vec<ReferenceEntry>,
    #[serde(default)]
    pub assets: Vec<AssetEntry>,
    pub sections: Vec<DocumentSection>,
    #[serde(default)]
    #[ts(type = "Record<string, any>")]
    pub inputs: std::collections::HashMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ProjectMetadata {
    pub template_id: String,
    #[serde(default)]
    pub template_variant_id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub project_settings: ProjectSettings,
    #[serde(default)]
    pub running_head: Option<String>,
    #[serde(default)]
    pub keywords: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum ActionId {
    #[serde(rename = "workspace::NewProject")]
    WorkspaceNewProject,
    #[serde(rename = "workspace::OpenProject")]
    WorkspaceOpenProject,
    #[serde(rename = "workspace::OpenRecentProject")]
    WorkspaceOpenRecentProject,
    #[serde(rename = "workspace::SaveProject")]
    WorkspaceSaveProject,
    #[serde(rename = "workspace::CloseProject")]
    WorkspaceCloseProject,
    #[serde(rename = "workspace::ExportSvg")]
    WorkspaceExportSvg,
    #[serde(rename = "workspace::ExportPdf")]
    WorkspaceExportPdf,
    #[serde(rename = "workspace::ExportPng")]
    WorkspaceExportPng,
    #[serde(rename = "edit::Undo")]
    EditUndo,
    #[serde(rename = "edit::Redo")]
    EditRedo,
    #[serde(rename = "edit::Cut")]
    EditCut,
    #[serde(rename = "edit::Copy")]
    EditCopy,
    #[serde(rename = "edit::Paste")]
    EditPaste,
    #[serde(rename = "editor::DeleteElement")]
    EditorDeleteElement,
    #[serde(rename = "editor::InsertParagraph")]
    EditorInsertParagraph,
    #[serde(rename = "editor::InsertHeading")]
    EditorInsertHeading,
    #[serde(rename = "editor::InsertTable")]
    EditorInsertTable,
    #[serde(rename = "editor::InsertFigure")]
    EditorInsertFigure,
    #[serde(rename = "editor::InsertEquation")]
    EditorInsertEquation,
    #[serde(rename = "editor::InsertBlockEquation")]
    EditorInsertBlockEquation,
    #[serde(rename = "editor::InsertInlineEquation")]
    EditorInsertInlineEquation,
    #[serde(rename = "editor::InsertQuote")]
    EditorInsertQuote,
    #[serde(rename = "editor::InsertDiagram")]
    EditorInsertDiagram,
    #[serde(rename = "editor::InsertList")]
    EditorInsertList,
    #[serde(rename = "editor::InsertEnumeration")]
    EditorInsertEnumeration,
    #[serde(rename = "editor::InsertAppendixBreak")]
    EditorInsertAppendixBreak,
    #[serde(rename = "editor::InsertReference")]
    EditorInsertReference,
    #[serde(rename = "editor::Bold")]
    EditorBold,
    #[serde(rename = "editor::Italic")]
    EditorItalic,
    #[serde(rename = "editor::Underline")]
    EditorUnderline,
    #[serde(rename = "editor::SelectCurrentElement")]
    EditorSelectCurrentElement,
    #[serde(rename = "editor::AddAuthor")]
    EditorAddAuthor,
    #[serde(rename = "editor::RemoveAuthor")]
    EditorRemoveAuthor,
    #[serde(rename = "editor::AddTableRow")]
    EditorAddTableRow,
    #[serde(rename = "editor::AddTableColumn")]
    EditorAddTableColumn,
    #[serde(rename = "editor::RemoveTableRow")]
    EditorRemoveTableRow,
    #[serde(rename = "editor::RemoveTableColumn")]
    EditorRemoveTableColumn,
    #[serde(rename = "editor::MergeTableCells")]
    EditorMergeTableCells,
    #[serde(rename = "editor::SplitTableCell")]
    EditorSplitTableCell,
    #[serde(rename = "editor::ConvertToParagraph")]
    EditorConvertToParagraph,
    #[serde(rename = "editor::ConvertToHeading")]
    EditorConvertToHeading,
    #[serde(rename = "editor::ConvertToEquation")]
    EditorConvertToEquation,
    #[serde(rename = "editor::FocusField")]
    EditorFocusField,
    #[serde(rename = "editor::OpenElementSettings")]
    EditorOpenElementSettings,
    #[serde(rename = "editor::MoveTableCellLeft")]
    EditorMoveTableCellLeft,
    #[serde(rename = "editor::MoveTableCellRight")]
    EditorMoveTableCellRight,
    #[serde(rename = "editor::MoveTableCellUp")]
    EditorMoveTableCellUp,
    #[serde(rename = "editor::MoveTableCellDown")]
    EditorMoveTableCellDown,
    #[serde(rename = "editor::EnterTable")]
    EditorEnterTable,
    #[serde(rename = "editor::Tab")]
    EditorTab,
    #[serde(rename = "editor::BodyNavigateLeft")]
    EditorBodyNavigateLeft,
    #[serde(rename = "editor::BodyNavigateRight")]
    EditorBodyNavigateRight,
    #[serde(rename = "editor::BodyNavigateUp")]
    EditorBodyNavigateUp,
    #[serde(rename = "editor::BodyNavigateDown")]
    EditorBodyNavigateDown,
    #[serde(rename = "editor::Find")]
    EditorFind,
    #[serde(rename = "editor::FindNext")]
    EditorFindNext,
    #[serde(rename = "editor::FindPrevious")]
    EditorFindPrevious,
    #[serde(rename = "bibliography::ExportBib")]
    BibliographyExportBib,
    #[serde(rename = "view::OpenCommandPalette")]
    ViewOpenCommandPalette,
    #[serde(rename = "view::ZoomIn")]
    ViewZoomIn,
    #[serde(rename = "view::ZoomOut")]
    ViewZoomOut,
    #[serde(rename = "view::FitWidth")]
    ViewFitWidth,
    #[serde(rename = "view::FitHeight")]
    ViewFitHeight,
    #[serde(rename = "view::SetZoomPercent")]
    ViewSetZoomPercent,
    #[serde(rename = "theme::UseSystem")]
    ThemeUseSystem,
    #[serde(rename = "theme::UseLight")]
    ThemeUseLight,
    #[serde(rename = "theme::UseDark")]
    ThemeUseDark,
    #[serde(rename = "settings::OpenGlobal")]
    SettingsOpenGlobal,
    #[serde(rename = "settings::OpenProject")]
    SettingsOpenProject,
    #[serde(rename = "settings::OpenKeymap")]
    SettingsOpenKeymap,
    #[serde(rename = "settings::Close")]
    SettingsClose,
    #[serde(rename = "help::OpenDocumentation")]
    HelpOpenDocumentation,
    #[serde(rename = "help::OpenAbout")]
    HelpOpenAbout,
}

impl ActionId {
    pub fn as_str(self) -> &'static str {
        match self {
            ActionId::WorkspaceNewProject => "workspace::NewProject",
            ActionId::WorkspaceOpenProject => "workspace::OpenProject",
            ActionId::WorkspaceOpenRecentProject => "workspace::OpenRecentProject",
            ActionId::WorkspaceSaveProject => "workspace::SaveProject",
            ActionId::WorkspaceCloseProject => "workspace::CloseProject",
            ActionId::WorkspaceExportSvg => "workspace::ExportSvg",
            ActionId::WorkspaceExportPdf => "workspace::ExportPdf",
            ActionId::WorkspaceExportPng => "workspace::ExportPng",
            ActionId::EditUndo => "edit::Undo",
            ActionId::EditRedo => "edit::Redo",
            ActionId::EditCut => "edit::Cut",
            ActionId::EditCopy => "edit::Copy",
            ActionId::EditPaste => "edit::Paste",
            ActionId::EditorDeleteElement => "editor::DeleteElement",
            ActionId::EditorInsertParagraph => "editor::InsertParagraph",
            ActionId::EditorInsertHeading => "editor::InsertHeading",
            ActionId::EditorInsertTable => "editor::InsertTable",
            ActionId::EditorInsertFigure => "editor::InsertFigure",
            ActionId::EditorInsertEquation => "editor::InsertEquation",
            ActionId::EditorInsertBlockEquation => "editor::InsertBlockEquation",
            ActionId::EditorInsertInlineEquation => "editor::InsertInlineEquation",
            ActionId::EditorInsertQuote => "editor::InsertQuote",
            ActionId::EditorInsertDiagram => "editor::InsertDiagram",
            ActionId::EditorInsertList => "editor::InsertList",
            ActionId::EditorInsertEnumeration => "editor::InsertEnumeration",
            ActionId::EditorInsertAppendixBreak => "editor::InsertAppendixBreak",
            ActionId::EditorInsertReference => "editor::InsertReference",
            ActionId::EditorBold => "editor::Bold",
            ActionId::EditorItalic => "editor::Italic",
            ActionId::EditorUnderline => "editor::Underline",
            ActionId::EditorSelectCurrentElement => "editor::SelectCurrentElement",
            ActionId::EditorAddAuthor => "editor::AddAuthor",
            ActionId::EditorRemoveAuthor => "editor::RemoveAuthor",
            ActionId::EditorAddTableRow => "editor::AddTableRow",
            ActionId::EditorAddTableColumn => "editor::AddTableColumn",
            ActionId::EditorRemoveTableRow => "editor::RemoveTableRow",
            ActionId::EditorRemoveTableColumn => "editor::RemoveTableColumn",
            ActionId::EditorMergeTableCells => "editor::MergeTableCells",
            ActionId::EditorSplitTableCell => "editor::SplitTableCell",
            ActionId::EditorConvertToParagraph => "editor::ConvertToParagraph",
            ActionId::EditorConvertToHeading => "editor::ConvertToHeading",
            ActionId::EditorConvertToEquation => "editor::ConvertToEquation",
            ActionId::EditorFocusField => "editor::FocusField",
            ActionId::EditorOpenElementSettings => "editor::OpenElementSettings",
            ActionId::EditorMoveTableCellLeft => "editor::MoveTableCellLeft",
            ActionId::EditorMoveTableCellRight => "editor::MoveTableCellRight",
            ActionId::EditorMoveTableCellUp => "editor::MoveTableCellUp",
            ActionId::EditorMoveTableCellDown => "editor::MoveTableCellDown",
            ActionId::EditorEnterTable => "editor::EnterTable",
            ActionId::EditorTab => "editor::Tab",
            ActionId::EditorBodyNavigateLeft => "editor::BodyNavigateLeft",
            ActionId::EditorBodyNavigateRight => "editor::BodyNavigateRight",
            ActionId::EditorBodyNavigateUp => "editor::BodyNavigateUp",
            ActionId::EditorBodyNavigateDown => "editor::BodyNavigateDown",
            ActionId::EditorFind => "editor::Find",
            ActionId::EditorFindNext => "editor::FindNext",
            ActionId::EditorFindPrevious => "editor::FindPrevious",
            ActionId::BibliographyExportBib => "bibliography::ExportBib",
            ActionId::ViewOpenCommandPalette => "view::OpenCommandPalette",
            ActionId::ViewZoomIn => "view::ZoomIn",
            ActionId::ViewZoomOut => "view::ZoomOut",
            ActionId::ViewFitWidth => "view::FitWidth",
            ActionId::ViewFitHeight => "view::FitHeight",
            ActionId::ViewSetZoomPercent => "view::SetZoomPercent",
            ActionId::ThemeUseSystem => "theme::UseSystem",
            ActionId::ThemeUseLight => "theme::UseLight",
            ActionId::ThemeUseDark => "theme::UseDark",
            ActionId::SettingsOpenGlobal => "settings::OpenGlobal",
            ActionId::SettingsOpenProject => "settings::OpenProject",
            ActionId::SettingsOpenKeymap => "settings::OpenKeymap",
            ActionId::SettingsClose => "settings::Close",
            ActionId::HelpOpenDocumentation => "help::OpenDocumentation",
            ActionId::HelpOpenAbout => "help::OpenAbout",
        }
    }
}

impl fmt::Display for ActionId {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_str())
    }
}

impl FromStr for ActionId {
    type Err = String;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        match value {
            "workspace::NewProject" => Ok(ActionId::WorkspaceNewProject),
            "workspace::OpenProject" => Ok(ActionId::WorkspaceOpenProject),
            "workspace::OpenRecentProject" => Ok(ActionId::WorkspaceOpenRecentProject),
            "workspace::SaveProject" => Ok(ActionId::WorkspaceSaveProject),
            "workspace::CloseProject" => Ok(ActionId::WorkspaceCloseProject),
            "workspace::ExportSvg" => Ok(ActionId::WorkspaceExportSvg),
            "workspace::ExportPdf" => Ok(ActionId::WorkspaceExportPdf),
            "workspace::ExportPng" => Ok(ActionId::WorkspaceExportPng),
            "edit::Undo" => Ok(ActionId::EditUndo),
            "edit::Redo" => Ok(ActionId::EditRedo),
            "edit::Cut" => Ok(ActionId::EditCut),
            "edit::Copy" => Ok(ActionId::EditCopy),
            "edit::Paste" => Ok(ActionId::EditPaste),
            "editor::DeleteElement" => Ok(ActionId::EditorDeleteElement),
            "editor::InsertParagraph" => Ok(ActionId::EditorInsertParagraph),
            "editor::InsertHeading" => Ok(ActionId::EditorInsertHeading),
            "editor::InsertTable" => Ok(ActionId::EditorInsertTable),
            "editor::InsertFigure" => Ok(ActionId::EditorInsertFigure),
            "editor::InsertEquation" => Ok(ActionId::EditorInsertEquation),
            "editor::InsertBlockEquation" => Ok(ActionId::EditorInsertBlockEquation),
            "editor::InsertInlineEquation" => Ok(ActionId::EditorInsertInlineEquation),
            "editor::InsertQuote" => Ok(ActionId::EditorInsertQuote),
            "editor::InsertDiagram" => Ok(ActionId::EditorInsertDiagram),
            "editor::InsertList" => Ok(ActionId::EditorInsertList),
            "editor::InsertEnumeration" => Ok(ActionId::EditorInsertEnumeration),
            "editor::InsertAppendixBreak" => Ok(ActionId::EditorInsertAppendixBreak),
            "editor::InsertReference" => Ok(ActionId::EditorInsertReference),
            "editor::Bold" => Ok(ActionId::EditorBold),
            "editor::Italic" => Ok(ActionId::EditorItalic),
            "editor::Underline" => Ok(ActionId::EditorUnderline),
            "editor::SelectCurrentElement" => Ok(ActionId::EditorSelectCurrentElement),
            "editor::AddAuthor" => Ok(ActionId::EditorAddAuthor),
            "editor::RemoveAuthor" => Ok(ActionId::EditorRemoveAuthor),
            "editor::AddTableRow" => Ok(ActionId::EditorAddTableRow),
            "editor::AddTableColumn" => Ok(ActionId::EditorAddTableColumn),
            "editor::RemoveTableRow" => Ok(ActionId::EditorRemoveTableRow),
            "editor::RemoveTableColumn" => Ok(ActionId::EditorRemoveTableColumn),
            "editor::MergeTableCells" => Ok(ActionId::EditorMergeTableCells),
            "editor::SplitTableCell" => Ok(ActionId::EditorSplitTableCell),
            "editor::ConvertToParagraph" => Ok(ActionId::EditorConvertToParagraph),
            "editor::ConvertToHeading" => Ok(ActionId::EditorConvertToHeading),
            "editor::ConvertToEquation" => Ok(ActionId::EditorConvertToEquation),
            "editor::FocusField" => Ok(ActionId::EditorFocusField),
            "editor::OpenElementSettings" => Ok(ActionId::EditorOpenElementSettings),
            "editor::MoveTableCellLeft" => Ok(ActionId::EditorMoveTableCellLeft),
            "editor::MoveTableCellRight" => Ok(ActionId::EditorMoveTableCellRight),
            "editor::MoveTableCellUp" => Ok(ActionId::EditorMoveTableCellUp),
            "editor::MoveTableCellDown" => Ok(ActionId::EditorMoveTableCellDown),
            "editor::EnterTable" => Ok(ActionId::EditorEnterTable),
            "editor::Tab" => Ok(ActionId::EditorTab),
            "editor::BodyNavigateLeft" => Ok(ActionId::EditorBodyNavigateLeft),
            "editor::BodyNavigateRight" => Ok(ActionId::EditorBodyNavigateRight),
            "editor::BodyNavigateUp" => Ok(ActionId::EditorBodyNavigateUp),
            "editor::BodyNavigateDown" => Ok(ActionId::EditorBodyNavigateDown),
            "editor::Find" => Ok(ActionId::EditorFind),
            "editor::FindNext" => Ok(ActionId::EditorFindNext),
            "editor::FindPrevious" => Ok(ActionId::EditorFindPrevious),
            "bibliography::ExportBib" => Ok(ActionId::BibliographyExportBib),
            "view::OpenCommandPalette" => Ok(ActionId::ViewOpenCommandPalette),
            "view::ZoomIn" => Ok(ActionId::ViewZoomIn),
            "view::ZoomOut" => Ok(ActionId::ViewZoomOut),
            "view::FitWidth" => Ok(ActionId::ViewFitWidth),
            "view::FitHeight" => Ok(ActionId::ViewFitHeight),
            "view::SetZoomPercent" => Ok(ActionId::ViewSetZoomPercent),
            "theme::UseSystem" => Ok(ActionId::ThemeUseSystem),
            "theme::UseLight" => Ok(ActionId::ThemeUseLight),
            "theme::UseDark" => Ok(ActionId::ThemeUseDark),
            "settings::OpenGlobal" => Ok(ActionId::SettingsOpenGlobal),
            "settings::OpenProject" => Ok(ActionId::SettingsOpenProject),
            "settings::OpenKeymap" => Ok(ActionId::SettingsOpenKeymap),
            "settings::Close" => Ok(ActionId::SettingsClose),
            "help::OpenDocumentation" => Ok(ActionId::HelpOpenDocumentation),
            "help::OpenAbout" => Ok(ActionId::HelpOpenAbout),
            _ => Err(format!("unknown action id: {value}")),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum KeyModifier {
    Control,
    Alt,
    Shift,
    Meta,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct KeyStroke {
    pub key: String,
    #[serde(default)]
    pub modifiers: Vec<KeyModifier>,
}

pub fn normalize_key_name(key: &str) -> String {
    let trimmed = key.trim();
    match trimmed {
        " " | "Space" | "Spacebar" => "space".to_string(),
        "Esc" | "Escape" => "escape".to_string(),
        "ArrowUp" | "Up" => "arrowup".to_string(),
        "ArrowDown" | "Down" => "arrowdown".to_string(),
        "ArrowLeft" | "Left" => "arrowleft".to_string(),
        "ArrowRight" | "Right" => "arrowright".to_string(),
        "Del" | "Delete" => "delete".to_string(),
        "Ins" | "Insert" => "insert".to_string(),
        "Return" | "Enter" => "enter".to_string(),
        "Backspace" => "backspace".to_string(),
        "Tab" => "tab".to_string(),
        value if value.chars().count() == 1 => value.to_lowercase(),
        value => value.to_ascii_lowercase(),
    }
}

pub fn parse_key_sequence(value: &str) -> Result<Vec<KeyStroke>, String> {
    let mut sequence = Vec::new();
    if value.trim().is_empty() {
        return Ok(sequence);
    }

    for chord in value.split_whitespace().filter(|item| !item.is_empty()) {
        let mut key = None;
        let mut modifiers = Vec::new();

        for part in chord
            .split('+')
            .map(str::trim)
            .filter(|item| !item.is_empty())
        {
            match part.to_ascii_lowercase().as_str() {
                "ctrl" | "control" => push_modifier(&mut modifiers, KeyModifier::Control),
                "alt" | "option" => push_modifier(&mut modifiers, KeyModifier::Alt),
                "shift" => push_modifier(&mut modifiers, KeyModifier::Shift),
                "meta" | "cmd" | "command" | "super" => {
                    push_modifier(&mut modifiers, KeyModifier::Meta)
                }
                _ => {
                    if key.is_some() {
                        return Err(format!("shortcut chord has more than one key: {chord}"));
                    }
                    key = Some(normalize_key_name(part));
                }
            }
        }

        sequence.push(KeyStroke {
            key: key.ok_or_else(|| format!("shortcut chord has no key: {chord}"))?,
            modifiers,
        });
    }

    Ok(sequence)
}

fn push_modifier(modifiers: &mut Vec<KeyModifier>, modifier: KeyModifier) {
    if !modifiers.contains(&modifier) {
        modifiers.push(modifier);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct DependencyManifest {
    pub packages: Vec<Package>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Package {
    pub name: String,
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS, PartialEq, Eq)]
#[ts(export)]
pub struct ReferenceEntry {
    pub id: String,
    pub citation_key: String,
    pub biblatex: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS, PartialEq, Eq)]
#[ts(export)]
pub struct AssetEntry {
    pub id: String,
    pub path: String,
    pub kind: String,
    pub caption: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(tag = "type")]
pub enum DocumentSection {
    Content(ContentSection),
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ContentSection {
    pub id: String,
    pub is_optional: bool,
    pub elements: Vec<DocumentElement>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(tag = "type")]
pub enum DocumentElement {
    Heading(Heading),
    Paragraph(Paragraph),
    Quote(Quote),
    List(List),
    Enumeration(Enumeration),
    Table(Table),
    Equation(Equation),
    Figure(Box<Figure>),
    Diagram(Diagram),
    Custom(CustomElement),
    AppendixBreak(AppendixBreak),
}

impl DocumentElement {
    /// The stable id of this element, regardless of variant.
    pub fn id(&self) -> &str {
        match self {
            DocumentElement::Heading(e) => &e.id,
            DocumentElement::Paragraph(e) => &e.id,
            DocumentElement::Quote(e) => &e.id,
            DocumentElement::List(e) => &e.id,
            DocumentElement::Enumeration(e) => &e.id,
            DocumentElement::Table(e) => &e.id,
            DocumentElement::Equation(e) => &e.id,
            DocumentElement::Figure(e) => &e.id,
            DocumentElement::Diagram(e) => &e.id,
            DocumentElement::Custom(e) => &e.id,
            DocumentElement::AppendixBreak(e) => &e.id,
        }
    }
}

/// Body marker that starts the annexes. Elements after the first marker are
/// placed after the template's `appendix` section show rule (after the
/// bibliography) instead of at the content slot. The marker carries no content
/// and generates no Typst source.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AppendixBreak {
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CustomElement {
    pub id: String,
    pub element_type: String,
    #[ts(type = "Record<string, any>")]
    pub fields: std::collections::HashMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Heading {
    pub id: String,
    pub level: i32,
    pub content: Vec<RichText>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Paragraph {
    pub id: String,
    pub content: Vec<RichText>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS, Default)]
#[ts(export)]
pub struct Quote {
    pub id: String,
    pub content: Vec<RichText>,
    /// Parenthetical or narrative attribution text (APA-style). Mutually exclusive
    /// with `attribution_reference_id`.
    #[serde(default)]
    pub attribution_text: Option<String>,
    /// Bibliography entry cited as the quote attribution. Mutually exclusive with
    /// `attribution_text`.
    #[serde(default)]
    pub attribution_reference_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ListItem {
    pub content: Vec<RichText>,
    #[serde(default)]
    pub children: Vec<ListItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct List {
    pub id: String,
    pub items: Vec<ListItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Enumeration {
    pub id: String,
    pub items: Vec<ListItem>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS, Default)]
#[ts(export)]
pub struct RichText {
    pub text: String,
    pub bold: Option<bool>,
    pub italic: Option<bool>,
    #[serde(default)]
    pub underline: Option<bool>,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub reference_id: Option<String>,
    #[serde(default)]
    pub equation_source: Option<String>,
    #[serde(default)]
    pub equation_syntax: EquationSyntax,
    /// Quote attribution text for inline quote spans (`kind == "quote"`).
    #[serde(default)]
    pub quote_attribution_text: Option<String>,
    /// Bibliography entry for inline quote attribution. Mutually exclusive with
    /// `quote_attribution_text`.
    #[serde(default)]
    pub quote_attribution_reference_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Table {
    pub id: String,
    pub rows: i32,
    pub cols: i32,
    pub cells: Vec<Vec<TableCell>>,
    pub column_sizes: Vec<String>,
    #[serde(default)]
    #[ts(type = "Record<string, any>")]
    pub extra_fields: std::collections::HashMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TableCell {
    pub elements: Vec<DocumentElement>,
    #[serde(default)]
    pub row_span: Option<i32>,
    #[serde(default)]
    pub col_span: Option<i32>,
}

impl TableCell {
    pub fn empty() -> Self {
        Self {
            elements: vec![DocumentElement::Paragraph(Paragraph {
                id: format!("cell-p-{}", uuid::Uuid::new_v4()),
                content: Vec::new(),
            })],
            row_span: None,
            col_span: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Equation {
    pub id: String,
    pub latex_source: String,
    pub is_block: bool,
    #[serde(default)]
    pub syntax: EquationSyntax,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Diagram {
    pub id: String,
    pub mermaid_source: String,
    #[serde(default)]
    pub asset_id: Option<String>,
    pub caption: String,
    pub placement: String,
    #[serde(default)]
    #[ts(type = "Record<string, any>")]
    pub extra_fields: std::collections::HashMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, TS, PartialEq, Eq, Hash)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub enum EquationSyntax {
    #[default]
    Typst,
    Latex,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Figure {
    pub id: String,
    #[serde(default)]
    pub asset_id: Option<String>,
    pub content: DocumentElement,
    pub caption: String,
    pub placement: String,
    #[serde(default)]
    #[ts(type = "Record<string, any>")]
    pub extra_fields: std::collections::HashMap<String, serde_json::Value>,
}
