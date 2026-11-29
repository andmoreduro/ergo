#import "languages.typ": *

/// Annexes after the references (plantilla institucional UMB).
/// One annex: "Anexo: Título"; several: "Anexo A: Título", "Anexo B: Título".
/// Level 2–3 headings inside annexes keep the body styles without chapter numbers
/// unless `numbering-for-all` is set, and stay out of the table of contents.
/// Figures and tables are numbered per annex ("Figura A1"), as APA 7 does for appendices.
#let appendix(
  heading-numbering: "A",
  supplement: "Appendix",
  // Applies numbering also for headings of level 2 and 3
  numbering-for-all: false,
  body,
) = context {
  let supplement-term = get-terms(text.lang, text.script).at(supplement)
  set heading(supplement: supplement-term)
  let multiple-level-1 = (
    query(heading.where(level: 1, supplement: [#supplement-term])).len() > 1
  )

  show heading.where(level: 1): set heading(numbering: if multiple-level-1 { heading-numbering } else { none })
  // The table of contents lists only the annex titles (plantilla institucional).
  show heading.where(level: 2).or(heading.where(level: 3)): set heading(
    numbering: if numbering-for-all { heading-numbering + ".1" } else { none },
    outlined: false,
  )

  let annex-index() = calc.max(counter(heading).get().first(), 1)
  set figure(
    placement: none,
    numbering: n => context numbering("A1", annex-index(), n),
  )

  counter(heading).update(0)
  show heading.where(level: 1): it => {
    pagebreak(weak: true)
    counter(figure.where(kind: image)).update(0)
    counter(figure.where(kind: table)).update(0)
    counter(figure.where(kind: math.equation)).update(0)
    counter(figure.where(kind: raw)).update(0)
    block(width: 100%)[
      #set align(center)
      #it.supplement#if it.numbering != none [ #numbering(it.numbering, ..counter(heading).at(it.location()))]: #it.body
    ]
  }

  body
}

#let appendix-outline(
  ..args,
) = context {
  let appendices = query(heading.where(level: 1))
  let appendix-supplement = appendices.last().supplement
  outline(
    ..args,
    target: heading.where(
      supplement: appendix-supplement,
    ),
  )
}
