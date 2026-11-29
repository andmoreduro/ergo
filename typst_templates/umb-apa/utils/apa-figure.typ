#import "languages.typ": *
#import "to-string.typ": *

#let apa-figure-numbering(n) = context {
  let header-counter = counter(heading).get().first()
  let last-heading = query(selector(heading).before(here())).last()
  let queried-heading = last-heading.numbering
  let appendix-label = get-terms(text.lang, text.script).Appendix
  let in-appendix = last-heading.supplement == appendix-label
  if header-counter == 0 {
    numbering("1", n)
  } else if in-appendix and type(queried-heading) == str {
    let pattern = if queried-heading == none { "A" } else { queried-heading }
    numbering(pattern + "1", header-counter, n)
  } else {
    numbering("1.1", header-counter, n)
  }
}

#let apa-figure(
  body,
  placement: none,
  ..args,
  source: none,
  note: none,
  specific-note: none,
  probability-note: none,
) = {
  // Plantilla institucional UMB: "Fuente: …" and "Nota: …" below the figure,
  // plain labels, 10 pt, aligned with the left margin.
  let below(label, content) = block(width: 100%, above: 0.8em, below: 0em)[
    #set align(left)
    #set text(size: 10pt)
    #set par(first-line-indent: 0em, leading: 0.65em)
    #if label != none [#label: ]#content
  ]
  figure(
    [
      #set par(first-line-indent: 0em, justify: false)
      #body
      #if source != none {
        below(context if text.lang == "es" { [Fuente] } else { [Source] }, source)
      }
      #if note != none {
        below(context get-terms(text.lang, text.script).Note, note)
      }
      #if specific-note != none { below(none, specific-note) }
      #if probability-note != none { below(none, probability-note) }
    ],
    placement: placement,
    ..args,
  )
}
