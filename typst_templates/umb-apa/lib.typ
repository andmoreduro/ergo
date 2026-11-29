#import "utils/languages.typ": get-terms, language-terms
#import "utils/abbreviations-page.typ": abbreviations-page
#import "utils/appendix.typ": appendix, appendix-outline
#import "utils/apa-figure.typ": apa-figure
#import "utils/front-matter.typ": front-matter
#import "utils/symbols-page.typ": symbols-page
#import "utils/umb-outlines.typ": umb-outlines
#import "utils/constants.typ": double-spacing, first-indent-length
#import "utils/headings.typ": chapter-numbering, unnumbered-introduction as unnumbered-introduction-state


/// UMB graduate-work APA 7 (guía resumida Biblioteca UMB).
#let apa-style(
  font-size: 12pt,
  custom-terms: (:),
  unnumbered-introduction: false,
  body,
) = {
  context language-terms.update(custom-terms)
  unnumbered-introduction-state.update(unnumbered-introduction)

  set text(
    size: font-size,
  )

  show std.title: it => {
    set text(size: font-size, weight: "bold")
    set block(spacing: double-spacing)
    set align(center)
    context {
      set text(font: text.font)
      it
    }
  }

  set page(
    paper: "us-letter",
    numbering: "1",
    number-align: top + right,
    margin: 1in,
  )

  // Show-set rules are at least, easier to override compared to show-function
  // https://github.com/typst/typst/discussions/2883
  show link: set text(fill: blue)
  show link: underline // considering one would want to disable underline, current workaround is set its stroke to 0pt

  show heading: set text(size: font-size)
  show heading: set block(spacing: double-spacing)
  set heading(numbering: none)

  // Body chapters only (`outlined: true`): level 1 "Capítulo I:", 2 → 1.1, 3 → 1.1.1.
  // Front matter, `#outline` titles, and `numbering: none` headings stay unnumbered.
  show heading.where(level: 1, outlined: true): set heading(numbering: chapter-numbering)
  show heading.where(level: 2, outlined: true): set heading(numbering: chapter-numbering)
  show heading.where(level: 3, outlined: true): set heading(numbering: chapter-numbering)

  show heading.where(level: 1): set align(center)
  // Plantilla institucional UMB: level 3 is bold upright, indented like a paragraph's first line.
  show heading.where(level: 3): it => block(sticky: true, inset: (left: first-indent-length), it)
  show heading.where(level: 5).or(heading.where(level: 6)): set text(
    style: "italic",
  )
  show heading.where(level: 4).or(heading.where(level: 5)).or(heading.where(level: 6)): it => [
    #it.body.
  ]

  set par(
    leading: double-spacing,
    spacing: double-spacing,
    justify: false,
    first-line-indent: (
      amount: first-indent-length,
      all: true,
    ),
  )

  show table.cell: set par(leading: 1em)

  show figure.where(kind: image): set block(breakable: true, sticky: true)
  show figure.where(kind: table): set block(breakable: true, sticky: false)

  set figure(
    gap: double-spacing,
    placement: auto,
  )

  // Plantilla institucional UMB: "Tabla 1 *Título*" on one line above the
  // figure, label not bold, 10 pt, left aligned.
  set figure.caption(separator: [ ], position: top)
  show figure.caption: set text(size: 10pt)
  show figure.caption: set align(left)
  show figure.caption: set par(first-line-indent: 0em)
  show figure.caption: it => {
    [#it.supplement #context it.counter.display(it.numbering)]
    it.separator
    emph(it.body)
  }

  set table(stroke: (x, y) => if y == 0 {
    (
      top: (thickness: 1pt, dash: "solid"),
      bottom: (thickness: 0.5pt, dash: "solid"),
    )
  })

  set list(
    marker: ([•], [◦]),
    indent: 0.5in - 1.75em,
    body-indent: 1.3em,
  )

  set enum(
    indent: 0.5in - 1.5em,
    body-indent: 0.75em,
  )

  set raw(
    tab-size: 4,
    block: true,
  )

  show raw.where(block: true): block.with(
    fill: luma(250),
    stroke: (left: 3pt + rgb("#6272a4")),
    inset: (x: 10pt, y: 8pt),
    width: auto,
    breakable: true,
    outset: (y: 7pt),
    radius: (left: 0pt, right: 6pt),
  )

  show raw: set text(
    size: 10pt,
  )

  show raw.where(block: true): set par(leading: 1em)
  show figure.where(kind: raw): set block(breakable: true, sticky: false, width: 100%)

  set math.equation(numbering: "(1)")

  // Block vs inline comes from generated `#quote(block: …)` (template `quote_policy`); style block quotes only.
  show quote.where(block: true): set block(spacing: double-spacing)
  show quote.where(block: true): it => block(inset: (left: 0.5in))[
    #set par(first-line-indent: 0.5in)
    #it.body
    #if type(it.attribution) == label {
      cite(it.attribution)
    } else if type(it.attribution) == str or type(it.attribution) == content {
      it.attribution
    }
  ]

  show outline.entry: it => context {
    let el = it.element
    if el.func() == heading and el.level == 1 {
      let annex-term = get-terms(text.lang, text.script).Appendix
      if el.supplement == [#annex-term] {
        // "Anexo: Título" / "Anexo A: Título", like the annex heading itself.
        let label = if el.numbering == none [#el.supplement:] else [#el.supplement #it.prefix():]
        return it.indented(none, [#label #it.inner()])
      }
      if (
        el.numbering != none
          and counter(heading).at(el.location()).first() == 1
          and unnumbered-introduction-state.at(el.location())
      ) {
        // Unnumbered introduction: no empty prefix gap before the title.
        return it.indented(none, it.inner())
      }
    }
    it
  }

  set outline(depth: 3, indent: 2em)

  set bibliography(style: "assets/styles/apa.csl")
  show bibliography: set par(
    first-line-indent: 0in,
    hanging-indent: 0.5in,
  )

  show bibliography: bib-it => {
    show block: block-it => context {
      // if it body is auto or styled()
      if block-it.body == auto or block-it.body.func() == text(fill: red)[].func() {
        block-it
        // if its body isn't sequence(), for example: pdf-marker-tag
      } else if block-it.body.func() != [].func() {
        par(block-it.body)
      } else {
        par(block-it.body)
      }
    }

    bib-it
  }

  show ref: it => {
    let el = it.element
    if el != none and el.func() == heading and el.numbering == none {
      link(it.target, el.body)
    } else {
      it
    }
  }

  body
}

#let versatile-apa = apa-style
