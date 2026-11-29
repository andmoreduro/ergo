#import "languages.typ": get-terms

/// When true, the first body chapter is the unnumbered "Introducción" of the
/// plantilla institucional, and chapter numbering starts at the next one.
#let unnumbered-introduction = state("umb-unnumbered-introduction", false)

/// Level 1: "Capítulo I:" / "Chapter I:"; level 2: "1.1"; level 3: "1.1.1"; deeper levels: none.
/// With `unnumbered-introduction`, the first chapter and its subsections carry no number.
#let chapter-numbering(..nums) = context {
  let nums = nums.pos()
  let depth = nums.len()
  let chapter = nums.first() - if unnumbered-introduction.get() { 1 } else { 0 }
  if chapter < 1 {
    []
  } else if depth == 1 {
    let chapter-label = get-terms(text.lang, text.script).at("Chapter")
    [#chapter-label #numbering("I", chapter):]
  } else if depth == 2 {
    numbering("1.1", chapter, ..nums.slice(1))
  } else if depth == 3 {
    numbering("1.1.1", chapter, ..nums.slice(1))
  }
}
