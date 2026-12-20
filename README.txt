Lingua Mathematica v1.5.1
=======================

Four-way converter between LaTeX, KaTeX, Unicode (plain-text math) and MathML.
Everything is converted to LaTeX first (the "hub"), then from LaTeX to the chosen output.

Start it with the "Lingua Mathematica" shortcut on the Desktop, or double-click LinguaMathematica.vbs
in this folder. It opens in its own Google Chrome app window. No internet.
The launcher also starts a small local helper (hidden, on this computer only) that Paste image
and Open in Word use.

Folder: C:\Users\kyler\AppData\Local\Lingua Mathematica
  index.html          the app
  ui.js               buttons, copy/paste, preview
  converter.js        the conversion engine
  LinguaMathematica.vbs   launcher (Chrome app mode)
  LinguaMathematica-server.py   local helper for Paste image and Open in Word (v1.5.0)
  LinguaMathematica-helper.ps1  starts the helper hidden when the app starts (v1.5.0)
  word-exports\       Word documents made by Open in Word (the newest 30 are kept)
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

New in v1.5.1
  Mixed prose + LaTeX -> Unicode: text that mixes English prose with delimited math ($...$, $$...$$,
  \(...\), \[...\] and equation environments) keeps the prose as written, including spacing,
  line breaks, punctuation and currency amounts such as $50; only the math is turned into Unicode.
  Formulas with no prose are converted exactly as before.
  Mixed prose + math (Ollama glm-ocr): a new choice in the Engine menu under the Image -> LaTeX panel.
  The picture goes to the local helper (/api/ocr-mixed), which asks a local Ollama model, glm-ocr,
  to transcribe the English text and the math together. The transcription (prose with $...$ math)
  goes into the input box, and Convert to is set to Unicode. Needs Ollama running on this computer
  with the model installed (ollama pull glm-ocr). Nothing is uploaded.
  Dark-mode screenshots: before the mixed reader sees a picture, the helper checks the brightness of
  its border. A dark-background screenshot is inverted to dark text on white and enlarged 2x
  (Windows System.Drawing, or a pure-Python fallback); light screenshots are passed through unchanged.
  An equation number such as (1.3) that the reader puts on its own line under a one-line display
  equation is moved back onto the end of that equation.
  Fixes: the previews, the MathML panel and Open in Word handle mixed prose + math, and the column
  specification of \begin{array}{cc} (or tabular) is no longer read as content.

New in v1.5.0
  Paste image: clicking Paste image did nothing useful in the app window, because Chrome refuses
  to let the page read pictures from the clipboard there (Ctrl+V worked because it uses a different
  path). Paste image now asks the local helper for the Windows clipboard picture and reads it with
  the same Image -> LaTeX reader as Ctrl+V. If the clipboard has no picture, the panel says so.
  Open in Word: a new button next to Copy MathML in the MathML panel. It turns the current MathML
  into a Word equation with Microsoft Office's own MathML converter (MML2OMML.XSL), saves it as
  word-exports\equation-YYYYMMDD-HHMMSS.docx in this folder, and opens it in Microsoft Word.
  The equation is left-aligned and uses Cambria Math. The button is greyed out when there is no
  MathML. The file location is shown under the MathML code.
  The local helper listens only on 127.0.0.1 (ports 17841-17850) and only answers this app.
  It needs Python (pythonw.exe), which is already on this computer. Start the app with the
  Lingua Mathematica shortcut so the helper is running.

Fixes (v1.4.8)
  MathML pasted into Word: lines of multi-line equations sat almost on top of each other. Word
  ignores rowspacing, mpadded and mspace for this when MathML is pasted, but an empty row between
  two lines gives a clear gap. An empty spacer row is now written between neighbouring lines of
  left-aligned blocks (such as the Navier-Stokes equations) and of blocks aligned at = (such as the
  aligned example). Lines that already have an empty row between them (such as the geodesics) keep
  their spacing, and matrices, cases and gathered blocks are unchanged.

Fixes (v1.4.7)
  MathML pasted into Word was still centred on every line after v1.4.6. The v1.4.6 alignment mark
  (<malignmark/>) only works when Word reads MathML from a file; when MathML is pasted into Word,
  Word ignores it and centres each line. The mark is now <maligngroup/> at the start of each line,
  which Word honours on paste, so the lines start at the same left position. Blocks aligned at =
  and matrices are unchanged. The program scripts now load with a version tag (?v=1.4.8) so a
  normal refresh picks up updated files.

Fixes (v1.4.6)
  MathML pasted into Word: multi-line results from Image -> LaTeX whose lines are lined up on the
  left (lines starting with &) came out in Word with every line centred separately. Word turns a
  MathML table with two cells in a row into a matrix with centred columns. Such a block is now
  written as a one-cell-per-line MathML table with an alignment mark at the start of each line,
  which Word turns into an equation array with all lines starting at the same left position.
  Blocks aligned at = (for example the geodesics and the aligned example) and matrices are unchanged.

Fixes (v1.4.5)
  MathML panel: formulas with sized brackets such as \Biggl[ ... \Biggr] or \bigl( ... \bigr)
  (for example the Navier-Stokes equations) showed "MathML could not be parsed" and an empty
  MathML code box. Those brackets were rewritten as \middle[ / \middle], which is not valid
  there. They are now written back as the original bracket commands.
  Alignment of the round-trip preview: when a multi-line block has a line without =, < or >
  (a title or header line), the rebuilt lines are now all lined up on the left, so the equations
  no longer start to the right of the title. Blocks where every line has = stay aligned at =.

Changes (v1.4.4)
  Image -> LaTeX line splitter: limits printed above or below a big operator (for example the
  infinity and k=0 around a union sign) stay attached to their formula line instead of becoming
  separate lines. Real blank gaps between separate equations are still kept.
  Formula alignment: formulas in the preview are shown left-aligned instead of centred, and the
  lines of a multi-line result are left-aligned with each other instead of pushed to the right.
  Optional local vision model: the Engine menu under the Image -> LaTeX panel can switch from the
  built-in Pix2Text MFR-1.5 (the default) to a local vision model served by Ollama or LM Studio.
  Preset buttons fill in Ollama (http://localhost:11434/v1) or LM Studio (http://localhost:1234/v1);
  the Base URL and Model name can be edited, and Fetch models lists the models on the server.
  The choice is remembered. The picture is sent only to that local address. The server must allow
  requests from the app: in Ollama set OLLAMA_ORIGINS=* and restart it; in LM Studio turn on CORS.
  Nothing extra is installed.

Fixes (v1.4.3)
  Image -> LaTeX: pages that mix a title, horizontal rules, columns of plain text and equations
  (for example the NASA Navier-Stokes sheet) no longer come back as rows of tildes.
  Thin full-width rules are skipped, and a title/logo block above a rule near the top is skipped.
  A text block the reader fills with tildes is read again one column at a time.
  Lines separated by a 3-pixel gap are no longer glued into one band.
  An extra closing brace from the reader is dropped so the result can render.
  Explicit spaces (\ \) are no longer turned into row breaks.

Fixes (v1.4.2)
  Image -> LaTeX: pictures with three or more lines of formulas are now read one line at a time, then joined.
  Squeezing a tall picture into the model's 384x384 input lost small details, such as bars over letters and
  small indices (bars were read as vector arrows, and r or s as other letters). Pictures with one or two lines
  are read as before. A bar the reader writes as \overline over a single symbol is shown as \bar.
  Wide blank gaps between lines are still kept as blank spacer rows.

Fixes (v1.4.1)
  Clear also clears the Image -> LaTeX panel: the thumbnail, the status and timing text, and the chosen file.
  Blank spacer rows from the image reader (rows like "\\ &\\ \\") are kept as vertical space, and when the picture
  shows a wide gap between equations a second blank row is added (the geodesics get their two blank rows back).
  The launcher fallback line had a missing quote in v1.4 and is fixed.
