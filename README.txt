Lingua Mathematica v1.4.1
=======================

Four-way converter between LaTeX, KaTeX, Unicode (plain-text math) and MathML.
Everything is converted to LaTeX first (the "hub"), then from LaTeX to the chosen output.

Start it with the "Lingua Mathematica" shortcut on the Desktop, or double-click LinguaMathematica.vbs
in this folder. It opens in its own Google Chrome app window. No server, no internet.

Folder: C:\Users\kyler\AppData\Local\Lingua Mathematica
  index.html          the app
  ui.js               buttons, copy/paste, preview
  converter.js        the conversion engine
  LinguaMathematica.vbs   launcher (Chrome app mode)
  lingua-mathematica.ico   icon (also lingua-mathematica.svg and lingua-mathematica-logo.png)
  vendor\             KaTeX 0.19.1 (rendering), Temml 0.14.1 (LaTeX -> MathML),
                      mathml-to-latex 1.8.0 (MathML -> LaTeX), all MIT licensed (vendor\licenses)
  chrome-profile\     created by Chrome the first time the app opens

Buttons
  Load example   loads the coherence Lagrangian, LaTeX -> Unicode
  Swap           swaps the two formats and moves the output into the input
  Use as input   moves the output into the input and makes its format the source
  Copy output    copies the output to the clipboard

Shortcuts: Ctrl+Shift+S = Swap, Ctrl+Shift+C = Copy output

Built-in test (LaTeX -> Unicode)
  Input:
  {\mathcal{L}}_{\mathrm{coh}}=\frac{1}{2}{\rho }_{C}(\sigma ,\Omega ){\left({\partial }_{t}C\right)}^{2}-\left[\frac{\kappa (\sigma )}{2}|\mathrm{\nabla }C|^{2}-\frac{\alpha (\sigma ,\Omega )}{2}C^{2}+\frac{\beta }{4}C^{4}+\mu (\sigma )C-\lambda (\sigma ,\Omega ){\rho }_{F}C+\mathcal{I}\left[C,{\rho }_{F}\right]\right]
  Output:
  ℒ_coh = ½ ρ_C(σ, Ω) (∂_t C)² − [ κ(σ)/2 |∇C|² − α(σ, Ω)/2 C² + β/4 C⁴ + μ(σ)C − λ(σ, Ω) ρ_F C + ℐ[C, ρ_F] ]

Stress tests (added in the stress-test update)
  The "Stress tests" dropdown loads 44 hard formulas as LaTeX -> Unicode. The first, with a star,
  is the Scale-Dependent Geometry geodesics.
  stress-examples.js  the formulas in that dropdown

MathML panel (v1.2)
  Below the KaTeX preview there is a MathML section, always built from the current input.
  Left: the formula rendered by Chrome's own MathML engine.
  Right: the MathML code, with a "Copy MathML" button.
  "include LaTeX annotation" (on by default) adds the original LaTeX inside the MathML,
  which Word and other programs use. Click the MathML heading to collapse the section.

Vertical spacing (v1.2.1)
  Blank spacer rows between equations (for example the two empty rows in the geodesics matrix)
  are kept as vertical space instead of being dropped.
  LaTeX -> KaTeX: each run of N blank rows becomes \[1.5*N em] on the line break (2 rows -> \[3em], max 6em).
  Explicit \[..] spacing is kept as written.
  LaTeX -> Unicode: one blank line per spacer row (one blank line for explicit spacing).
  Unicode -> LaTeX: blank lines between equation lines become 1.5em of space each.
  LaTeX -> MathML: empty spacer rows are written into the table, which Word and Chrome both show as a gap.
  MathML -> LaTeX: empty table rows become 1.5em of space each.

Name and look (v1.3)
  Renamed from "Math Converter" to Lingua Mathematica. New logo: a blue speech bubble with a capital Sigma
  and a purple speech bubble with a lowercase sigma, in the colours of the SRT Translator artwork.
  The window uses the same dark blue and purple palette.
  Folder: C:\Users\kyler\AppData\Local\Lingua Mathematica
  The previous Math Converter files, including its backups, are kept in backup-math-converter-v1.2.1\.

Image -> LaTeX (v1.4)
  The "Image -> LaTeX" panel near the top reads a picture of a printed formula and puts the LaTeX
  into the input box (Convert from switches to LaTeX; your Convert to choice stays the same).
  Ways to give it a picture:
    - take a screenshot with Win+Shift+S, then press Ctrl+V anywhere in the app (or click Paste image)
    - drag a PNG, JPG, WebP or BMP file onto the panel
    - Choose file... to open one
  Dark backgrounds are inverted automatically and borders are trimmed. The time taken is shown.
  It runs completely offline on your own computer: the Pix2Text MFR-1.5 model in ONNX Runtime Web.
  The first picture takes a few extra seconds while the model loads; after that it stays in memory.
  The two-line geodesics take about 8 seconds on the CPU.
  The model output is tidied (spacing, empty {} groups, \phantom, \Bigl( \Bigr) -> \left( \right)).
  Always check the result in the preview: like every OCR it can misread unusual symbols.

  Files: imageocr.js (the reader) and the models\ folder (about 135 MB: the model and ONNX Runtime).
  Without the models folder the rest of the app works exactly as before.
  The launcher starts Chrome with --allow-file-access-from-files (in the app's own profile only)
  so the page can load the model from the models folder.
  Licences: Pix2Text MFR-1.5 (MIT, Breezedeus), KV-cache decoder export (MIT, strangelab),
  ONNX Runtime Web (MIT, Microsoft), recognition loop adapted from pix2text-mfr-web (MIT, Mapaor).
  See models\NOTICE.txt.

Fixes (v1.4.1)
  Clear also clears the Image -> LaTeX panel: the thumbnail, the status and timing text, and the chosen file.
  Blank spacer rows from the image reader (rows like "\\ &\\ \\") are kept as vertical space, and when the picture
  shows a wide gap between equations a second blank row is added (the geodesics get their two blank rows back).
  The launcher fallback line had a missing quote in v1.4 and is fixed.
