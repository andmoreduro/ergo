# UMB APA 7 (Typst)

Typst template for **trabajos de grado** at Universidad Manuela Beltrán, aligned with the UMB Biblioteca *Guía resumida APA 7ª edición* (`docs/guia-resumida-apa-septima-edicion-2024.pdf` in the Érgo repo). Where the two differ, the *Plantilla institucional para la presentación de trabajos de grado* takes precedence (heading numbering and levels, captions, front-matter order, annexes).

## Compliance highlights

| Guía topic | Implementation |
|------------|----------------|
| US Letter, 1 in margins, page numbers top right (incl. cover) | `lib.typ` page setup |
| No running head for UMB grad works (§3.2) | `apa-style` omits running-head support |
| Serif 12 pt body (§1.3) | Default `font_size` 12 pt, Libertinus Serif |
| Double spacing (§1.4) | `double-spacing` on paragraphs and headings |
| Left-aligned text, no full justification (§2.1) | `justify: false` on `par` |
| 0.5 in first-line indent; abstract without indent (§2.2) | Body + front-matter abstracts |
| UMB chapter/section numbering (plantilla institucional de trabajos de grado) | Level 1: `Capítulo`/`Chapter` + Roman; 2–3: `1.1` / `1.1.1`; levels 4+ unnumbered run-in |
| Heading levels (plantilla institucional) | Level 1 centered bold; level 2 flush left bold; level 3 bold upright, indented 0.5 in; level 5 bold italic |
| Unnumbered “Introducción” before Capítulo I (plantilla institucional) | `unnumbered-introduction` (template option, on by default): the first level-1 body heading has no number and chapter numbering starts after it, so the references become the last chapter |
| Portada + contra portada (UMB) | `cover-page.typ` via `front-matter.typ` orchestrator; the contra portada prints the degree to obtain (`degree`) in italics |
| Resumen / Abstract + keywords | `abstract-block.typ` (bilingual front matter) |
| Figure and table captions (plantilla institucional) | One line above the figure, 10 pt, label not bold, title in italics: “Figura 1 *Título*”; “Fuente:” and “Nota:” below in plain 10 pt (`apa-figure`) |
| Annexes after the references (plantilla institucional) | `appendix`: “Anexo: Título” (several: “Anexo A: Título”), each on a new page; only annex titles enter the table of contents; figures and tables numbered A1, A2… |
| Block quote layout (§11.5.3) | APA indent on `#quote(block: true)`; block vs inline from Érgo `quote_policy` |
| References section label centered bold (§13) | `#bibliography(..., title: …)` (Typst bibliography title) |

Front-matter order: **portada → contra portada → autoridades → dedicatoria → agradecimientos → resumen/abstract → índices → cuerpo → referencias → anexos**.

Bundled Érgo projects default to the table of contents plus the lists of tables and figures; lists of equations and listings are off.

## Usage

```typst
#import "/umb-apa/lib.typ": front-matter, apa-style

#show: apa-style.with(font-size: 12pt)

#front-matter(
  title: [Título],
  authors: (...),
  // ...
)

= Cuerpo
```

See `template/main.typ` for a full sample.

## Package metadata

`typst.toml` retains versatile-apa versioning for packaging; runtime entry point is `lib.typ` exporting `apa-style`.
