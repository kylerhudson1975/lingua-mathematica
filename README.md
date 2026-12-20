<p align="center"><img src="docs/logo.png" alt="Lingua Mathematica logo" width="160"></p>

# Lingua Mathematica

**Offline four-way math converter: LaTeX ⇄ KaTeX ⇄ Unicode ⇄ MathML**

Version 1.5.1 · by Kyle R. Hudson

![Lingua Mathematica v1.4.3 after reading the Scale-Dependent Geometry geodesics from a screenshot with Image → LaTeX, converted to Unicode, with the KaTeX preview](docs/screenshot.png)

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
- **Open in Word (v1.5.0, Windows).** An **Open in Word** button next to **Copy MathML** turns the current MathML into a Word document with Microsoft Office's own MathML converter and opens it in Microsoft Word. Documents are saved in `word-exports/` inside the app folder.
- **Word paste.** With *include LaTeX annotation* on (the default), the MathML carries the original LaTeX, which Word and other programs use. Copy the MathML and paste it into Word to get an editable equation.
- **Vertical spacing kept.** Blank spacer rows between equations are preserved as vertical space instead of being dropped.
- **Stress tests.** A dropdown of 44 hard formulas, from Maxwell's equations to Kyle's Scale-Dependent Geometry geodesics, loads them as LaTeX → Unicode.
- **Helpful tools.** Load example, Swap, Use as input, Paste, Copy and Clear buttons, plus keyboard shortcuts (Ctrl+Shift+S = Swap, Ctrl+Shift+C = Copy output).

## Image → LaTeX (new in v1.4)

The **Image → LaTeX** panel near the top reads a picture of a printed formula and writes the LaTeX into the input box, with *Convert from* set to LaTeX, so the converter and previews run on it straight away. Your *Convert to* choice stays as it is.

Ways to give it a picture:

- **Screenshot:** press **Win+Shift+S**, select the formula, then press **Ctrl+V** anywhere in the app, or click **Paste image**. Since v1.5.0, **Paste image** reads the Windows clipboard through the local helper, because Chrome blocks the page from reading clipboard pictures in the app window.
- **Drag and drop** a PNG, JPG, JPEG, WebP or BMP file onto the panel.
- **Choose file…** to open a picture from disk.

- **Fully offline.** The formula is read on your own computer by the Pix2Text MFR-1.5 model, running in the browser through ONNX Runtime Web. Nothing is uploaded.
- **Speed.** About 8 seconds for a two-line formula such as the Scale-Dependent Geometry geodesics, and about 1–3 seconds for a single line, on a normal CPU. The first picture takes a few extra seconds while the model loads.
- **Dark backgrounds** are inverted automatically, and borders are trimmed.
- **Tidied output.** The model's spacing is cleaned up, and blank spacer rows between equations are kept as vertical space.
- **Clear** also clears the image panel.
- Like every OCR it can misread unusual symbols, so check the result in the preview.

The image reader needs the `models/` folder (about 135 MB) next to `index.html`. It is included in the full release zip. The smaller *lite* zip leaves it out; everything else works without it, and the panel then says the image add-on isn't installed.

**On Windows, start the app with `LinguaMathematica.vbs`** (or a shortcut to it). The launcher lets the page load the model from the `models/` folder; if you open `index.html` directly, the browser may block that.

## Mixed prose + math (new in v1.5.1)

- **Mixed prose + LaTeX → Unicode.** Text that mixes English prose with delimited math (`$…$`, `$$…$$`, `\(…\)`, `\[…\]` and `equation` environments) is converted with the prose kept as written: spacing, line breaks, punctuation and currency amounts such as `$50` stay as they are, and only the math is turned into Unicode. Formulas with no prose are converted exactly as before.
- **Mixed prose + math (Ollama `glm-ocr`).** The **Engine** menu under the Image → LaTeX panel has a new **Mixed prose + math (Ollama glm-ocr, offline)** choice. It sends the picture to the local helper (`/api/ocr-mixed`), which asks a local Ollama model, `glm-ocr`, to transcribe the English text and the math together. The transcription (prose with `$…$` math) goes into the input box, and *Convert to* is set to Unicode. It needs Ollama running on the same computer with the model installed (`ollama pull glm-ocr`); nothing is uploaded.
- **Dark-mode screenshots.** Before the mixed reader sees a picture, the helper checks the brightness of its border. A dark-background screenshot is inverted to dark text on white and enlarged 2× (with Windows `System.Drawing`, or a pure-Python fallback); light screenshots are passed through unchanged. An equation number such as `(1.3)` that the reader puts on its own line under a one-line display equation is moved back onto the end of that equation.
- **Fixes.** The previews, the MathML panel and **Open in Word** handle mixed prose + math, and the column specification of `\begin{array}{cc}` (or `tabular`) is no longer read as content.

## How to run

Download the zip from the [latest release](https://github.com/kylerhudson1975/lingua-mathematica/releases) (or clone this repo) and unzip it anywhere.

- **Any system:** open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari). Image → LaTeX works best through the Windows launcher (see above).
- **Windows:** double-click `LinguaMathematica.vbs`. If Google Chrome is installed it opens the app in its own Chrome app window (no tabs or address bar) with a separate `chrome-profile` folder next to the app; otherwise it opens in your default browser. You can make a shortcut to the `.vbs` on your Desktop.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The app |
| `ui.js` | Buttons, copy/paste, preview |
| `converter.js` | The conversion engine |
| `stress-examples.js` | The formulas in the Stress tests dropdown |
| `imageocr.js` | Image → LaTeX reader (v1.4) |
| `models/` | Image → LaTeX model and ONNX Runtime Web (full release zip only) |
| `LinguaMathematica.vbs` | Windows launcher (Chrome app mode); uses its own folder, so it works from anywhere |
| `LinguaMathematica-server.py`, `LinguaMathematica-helper.ps1` | Local helper (v1.5.0) for **Paste image**, **Open in Word** and, since v1.5.1, the mixed prose + math reader; started hidden by the launcher; listens on 127.0.0.1 only |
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
| [Pix2Text MFR-1.5](https://huggingface.co/breezedeus/pix2text-mfr-1.5) | 1.5 | Image → LaTeX model (© BreezeDeus), in `models/` | MIT |
| [pix2text-mfr-1.5-onnx-cache](https://huggingface.co/strangelab/pix2text-mfr-1.5-onnx-cache) | – | The same model's decoder exported with a key/value cache, for speed (© strangelab) | MIT |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | 1.31.1 | Runs the model in the browser (© Microsoft) | MIT |
| [pix2text-mfr-web](https://github.com/Mapaor/pix2text-mfr-web) | 0.1.3 | Recognition loop adapted in `imageocr.js` (© Mapaor) | MIT |

The bundled KaTeX fonts are part of KaTeX and covered by its license. The image add-on's notices are in [`vendor/licenses/image-addon-NOTICE.txt`](vendor/licenses/image-addon-NOTICE.txt), and in `models/NOTICE.txt` in the full zip.
