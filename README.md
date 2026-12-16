<p align="center"><img src="docs/logo.png" alt="Lingua Mathematica logo" width="160"></p>

# Lingua Mathematica

**Offline four-way math converter: LaTeX ⇄ KaTeX ⇄ Unicode ⇄ MathML**

Version 1.3 · by Kyle R. Hudson

![Lingua Mathematica converting the Scale-Dependent Geometry geodesics from LaTeX to Unicode, with the KaTeX preview and MathML panel](docs/screenshot.png)

## What it does

Lingua Mathematica converts mathematical notation between four formats, in any direction:

| Format | What it is |
| --- | --- |
| **LaTeX** | Standard LaTeX math source |
| **KaTeX** | KaTeX-flavoured LaTeX, rendered with the bundled KaTeX |
| **Unicode** | Plain-text math (e.g. `ℒ_coh = ½ ρ_C(σ, Ω) …`) you can paste anywhere |
| **MathML** | MathML markup, including for pasting into Microsoft Word |

- **Fully offline.** No server, no internet connection, no account. All libraries are bundled in `vendor/`.
- **LaTeX is the hub.** Every input is converted to LaTeX first, then from LaTeX to the format you choose.
- **Live preview.** The input and the output converted back are both rendered with KaTeX, so you can check the round trip at a glance.
- **MathML preview with copy.** A MathML panel shows the formula rendered by the browser's own MathML engine next to the MathML code, with a **Copy MathML** button.
- **Word paste.** With *include LaTeX annotation* on (the default), the MathML carries the original LaTeX, which Word and other programs use. Copy the MathML and paste it into Word to get an editable equation.
- **Vertical spacing kept.** Blank spacer rows between equations are preserved as vertical space instead of being dropped.
- **Stress tests.** A dropdown of 44 hard formulas, from Maxwell's equations to Kyle's Scale-Dependent Geometry geodesics, loads them as LaTeX → Unicode.
- **Helpful tools.** Load example, Swap, Use as input, Paste, Copy and Clear buttons, plus keyboard shortcuts (Ctrl+Shift+S = Swap, Ctrl+Shift+C = Copy output).

## How to run

Download the zip from the [latest release](https://github.com/kylerhudson1975/lingua-mathematica/releases) (or clone this repo) and unzip it anywhere.

- **Any system:** open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari).
- **Windows:** double-click `LinguaMathematica.vbs`. If Google Chrome is installed it opens the app in its own Chrome app window (no tabs or address bar) with a separate `chrome-profile` folder next to the app; otherwise it opens in your default browser. You can make a shortcut to the `.vbs` on your Desktop.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The app |
| `ui.js` | Buttons, copy/paste, preview |
| `converter.js` | The conversion engine |
| `stress-examples.js` | The formulas in the Stress tests dropdown |
| `LinguaMathematica.vbs` | Windows launcher (Chrome app mode); uses its own folder, so it works from anywhere |
| `lingua-mathematica.ico`, `.svg`, `-logo.png` | Icon and logo |
| `vendor/` | Bundled libraries and their licenses |
| `README.txt` | Plain-text notes, including version history |
| `docs/` | Logo and screenshot used in this README |

## License

Lingua Mathematica is released under the [MIT License](LICENSE), © 2026 Kyle R. Hudson & Grok Bot.

It bundles these open-source libraries, each under its own MIT license (kept in [`vendor/licenses/`](vendor/licenses)):

| Library | Version | Used for | License |
| --- | --- | --- | --- |
| [KaTeX](https://katex.org/) | 0.19.1 | Rendering the previews (© Khan Academy and other contributors) | [MIT](vendor/licenses/KaTeX-LICENSE.txt) |
| [Temml](https://temml.org/) | 0.14.1 | LaTeX → MathML (© Ron Kok) | [MIT](vendor/licenses/Temml-LICENSE.txt) |
| [mathml-to-latex](https://github.com/asnunes/mathml-to-latex) | 1.8.0 | MathML → LaTeX (© Alexandre Nunes) | [MIT](vendor/licenses/mathml-to-latex-LICENSE.txt) |

The bundled KaTeX fonts are part of KaTeX and covered by its license.
