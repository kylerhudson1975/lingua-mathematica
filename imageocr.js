/* Lingua Mathematica v1.4 - Image -> LaTeX (offline)
 * Reads a picture of a formula with the Pix2Text MFR-1.5 model (MIT, breezedeus) running locally
 * in ONNX Runtime Web (MIT, Microsoft), using the KV-cache decoder export by strangelab (MIT). Recognition loop adapted from pix2text-mfr-web (MIT, Mapaor).
 * Everything lives in the models\ folder next to index.html; without it the rest of the app works as before.
 */
(function () {
  "use strict";
  const DEFAULT_STATUS = "Reads printed formulas offline. The result goes into the input box as LaTeX.";
  const MODEL_DIR = "models/";
  const ORT_DIR = MODEL_DIR + "ort/";
  const SIZE = 384, BOS = 1, EOS = 2, MAX_TOKENS = 1024;

  // ---------- tidy-up of the model's raw LaTeX (pure function, also used by the tests) ----------
  // v1.4.1: a matrix/aligned row whose cells hold only whitespace, "\ ", "~", "\quad", "\qquad" or "{}"
  // is a blank spacer row (intentional vertical space). Write it as a truly empty row so the converter keeps it.
  function blankSpacerRows(s, doubleGap) {
    const isBlank = cell => cell.replace(/\\qquad|\\quad|\\[,;:! ]|~|\{\}|\s/g, "") === "";
    return s.replace(/\\begin\{(matrix|aligned|align\*?|gather\*?|gathered|array)\}(\{[lcr|]+\})?([\s\S]*?)\\end\{\1\}/g, (all, env, spec, body) => {
      const seps = body.match(/\\\\(?:\[[^\]]*\])?/g) || [];
      const rows = body.split(/\\\\(?:\[[^\]]*\])?/);
      const flags = rows.map(r => r.split("&").every(isBlank));
      const inner = [];
      for (let i = 1; i < rows.length - 1; i++) if (flags[i]) inner.push(i);
      const out = [];
      rows.forEach((r, i) => {
        const blankInner = inner.includes(i);
        out.push(blankInner ? "" : r);
        if (i < rows.length - 1) {
          out.push(seps[i]);
          if (blankInner && doubleGap && inner.length === 1) { out.push(""); out.push("\\\\"); }
        }
      });
      return "\\begin{" + env + "}" + (spec || "") + out.join("") + "\\end{" + env + "}";
    });
  }
  function tidy(raw, opts) {
    let s = String(raw || "").trim();
    s = s.replace(/\\ (?=\s|\}|&|$)/g, "\u0001");             // protect "\ " (explicit space)
    const parts = s.split(/\s+/).filter(Boolean);
    let out = "";
    for (const p of parts) {
      if (out && /\\[A-Za-z]+$/.test(out) && /^[A-Za-z]/.test(p)) out += " ";
      out += p;
    }
    s = out.replace(/\u0001/g, "\\ ");
    s = s.replace(/\\phantom\{-\}/g, "");
    s = s.replace(/(\\!)+/g, "");
    s = s.replace(/\\operatorname\{(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|arcsin|arccos|arctan|log|ln|lg|exp|det|dim|ker|deg|gcd|lim|liminf|limsup|max|min|sup|inf|arg|Pr|hom)\}/g, "\\$1");
    s = s.replace(/\\(sin|cos|tan|cot|sec|csc|log|ln|exp|det|lim|max|min)(?=[A-Za-z])/g, "\\$1 ");
    s = s.replace(/\\frac([0-9A-Za-z])([0-9A-Za-z])/g, "\\frac{$1}{$2}");
    // drop empty {} groups, but keep {}_ / {}^ (tensor-index spacing) and argument slots like \frac{a}{}
    let prev;
    do { prev = s; s = s.replace(/(^|[^\^_\}\\A-Za-z])\{\}(?!\s*[\^_])/g, "$1"); } while (s !== prev);
    // braces left around a single token: {x} -> x only where it is not an argument
    do { prev = s; s = s.replace(/(^|[=+\-&(,]|\\\\)\{([A-Za-z0-9=])\}(?![\^_])/g, "$1$2"); } while (s !== prev);
    // trailing row break before \end{...}
    s = s.replace(/\\\\\s*(\\end\{)/g, "$1");
    s = s.replace(/\\begin\{array\}\{[lcr]+\}([\s\S]*?)\\end\{array\}/g, "\\begin{matrix}$1\\end{matrix}");
    s = s.replace(/\{(\\[A-Za-z]+|[A-Za-z])\^\{([^{}]+)\}\}_/g, "$1^{$2}{}_");
    s = unwrapCells(s);
    s = blankSpacerRows(s, opts && opts.doubleGap);
    s = bigToLeftRight(s);
    return s.trim();
  }

  // {cell} -> cell for whole matrix/array cells
  function unwrapCells(s) {
    const pre = /(&|\\\\|\\begin\{[a-zA-Z*]+\}(?:\{[lcr|]+\})?)$/;
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== "{" || !pre.test(s.slice(Math.max(0, i - 40), i))) continue;
      let depth = 0, j = i;
      for (; j < s.length; j++) { if (s[j] === "\\") { j++; continue; } if (s[j] === "{") depth++; else if (s[j] === "}") { depth--; if (depth === 0) break; } }
      if (j >= s.length) continue;
      const rest = s.slice(j + 1);
      if (/^(&|\\\\|\\end\{)/.test(rest)) { s = s.slice(0, i) + s.slice(i + 1, j) + rest; i--; }
    }
    return s;
  }
  // \Bigl( ... \Bigr) -> \left( ... \right) when every sized delimiter pairs up cleanly
  function bigToLeftRight(s) {
    const re = /\\(?:big|Big|bigg|Bigg)([lr])\s*(\\langle|\\rangle|\\\{|\\\}|\\\||\\lbrace|\\rbrace|[()\[\]|.])/g;
    const toks = []; let m;
    while ((m = re.exec(s))) toks.push({ i: m.index, len: m[0].length, side: m[1], d: m[2] });
    if (!toks.length) return s;
    const stack = [];
    for (const t of toks) {
      if (t.side === "l") stack.push(t);
      else { if (!stack.length) return s; stack.pop(); }
    }
    if (stack.length) return s;
    let res = "", last = 0;
    for (const t of toks) { res += s.slice(last, t.i) + (t.side === "l" ? "\\left" : "\\right") + t.d; last = t.i + t.len; }
    return res + s.slice(last);
  }

  // ---------- file loading that works from file:// (needs --allow-file-access-from-files) ----------
  function xhr(url, type) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("GET", url, true);
      x.responseType = type;
      x.onload = () => (x.status === 200 || (x.status === 0 && x.response)) ? resolve(x.response) : reject(new Error("missing " + url));
      x.onerror = () => reject(new Error("missing " + url));
      x.send();
    });
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src; el.onload = resolve; el.onerror = () => reject(new Error("missing " + src));
      document.head.appendChild(el);
    });
  }

  // ---------- byte-level BPE decode (tokenizer.json) ----------
  function makeDecoder(tok) {
    const id2tok = [];
    for (const [t, id] of Object.entries(tok.model.vocab)) id2tok[id] = t;
    const special = new Set();
    for (const a of tok.added_tokens || []) { id2tok[a.id] = a.content; if (a.special) special.add(a.id); }
    const bs = [];
    for (let b = 33; b <= 126; b++) bs.push(b);
    for (let b = 161; b <= 172; b++) bs.push(b);
    for (let b = 174; b <= 255; b++) bs.push(b);
    const cs = bs.slice(); let n = 0;
    for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n); n++; }
    const byteOf = new Map(); bs.forEach((b, i) => byteOf.set(String.fromCharCode(cs[i]), b));
    const td = new TextDecoder("utf-8");
    return ids => {
      const str = ids.filter(i => !special.has(i)).map(i => id2tok[i] || "").join("");
      const bytes = [];
      for (const ch of str) { const b = byteOf.get(ch); if (b !== undefined) bytes.push(b); }
      return td.decode(new Uint8Array(bytes));
    };
  }

  let modelPromise = null;
  function loadModel(onStatus) {
    if (modelPromise) return modelPromise;
    modelPromise = (async () => {
      onStatus("Loading the image model (first time only)\u2026");
      let tokJson;
      try { tokJson = await xhr(MODEL_DIR + "tokenizer.json", "json"); }
      catch (e) { const err = new Error("NOT_INSTALLED"); err.code = "NOT_INSTALLED"; throw err; }
      await loadScript(ORT_DIR + "ort.wasm.min.js");
      const ort = window.ort;
      const [mjsText, wasmBin, encBuf, decBuf] = await Promise.all([
        xhr(ORT_DIR + "ort-wasm-simd-threaded.mjs", "text"),
        xhr(ORT_DIR + "ort-wasm-simd-threaded.wasm", "arraybuffer"),
        xhr(MODEL_DIR + "encoder_model.onnx", "arraybuffer"),
        xhr(MODEL_DIR + "decoder_model_merged.onnx", "arraybuffer"),
      ]);
      const mjsUrl = URL.createObjectURL(new Blob([mjsText], { type: "text/javascript" }));
      ort.env.wasm.wasmPaths = { mjs: mjsUrl, wasm: "ort-wasm-simd-threaded.wasm" };
      ort.env.wasm.wasmBinary = wasmBin;
      ort.env.wasm.numThreads = (self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1);
      ort.env.wasm.proxy = false;
      const opts = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
      onStatus("Starting the image model\u2026");
      const encoder = await ort.InferenceSession.create(encBuf, opts);
      const decoder = await ort.InferenceSession.create(decBuf, opts);
      return { ort, encoder, decoder, decode: makeDecoder(tokJson) };
    })();
    modelPromise.catch(() => { modelPromise = null; });
    return modelPromise;
  }

  // ---------- image preprocessing: invert dark backgrounds, trim, pad, 384x384 ----------
  async function toBitmap(blob) {
    if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) { /* fall through */ } }
    return await new Promise((resolve, reject) => {
      const img = new Image(); const u = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error("BAD_IMAGE")); };
      img.src = u;
    });
  }
  async function preprocess(blob) {
    const bmp = await toBitmap(blob);
    const W = bmp.width, H = bmp.height;
    if (!W || !H) throw new Error("BAD_IMAGE");
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, W, H), p = d.data;
    const L = new Uint8ClampedArray(W * H);
    for (let i = 0; i < W * H; i++) L[i] = 0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2];
    const border = [];
    for (let x = 0; x < W; x++) { border.push(L[x], L[(H - 1) * W + x]); }
    for (let y = 0; y < H; y++) { border.push(L[y * W], L[y * W + W - 1]); }
    border.sort((a, b) => a - b);
    let bg = border[border.length >> 1];
    const invert = bg < 128;
    if (invert) { for (let i = 0; i < L.length; i++) L[i] = 255 - L[i]; bg = 255 - bg; }
    // stretch so the background is pure white and the darkest ink is black
    let minV = 255; for (let i = 0; i < L.length; i++) if (L[i] < minV) minV = L[i];
    const span = Math.max(1, bg - minV);
    for (let i = 0; i < L.length; i++) L[i] = Math.max(0, Math.min(255, (L[i] - minV) * 255 / span));
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L[y * W + x] < 170) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) throw new Error("NO_INK");
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    const pad = Math.max(16, Math.round(0.05 * Math.min(cw, ch)));
    const t = document.createElement("canvas"); t.width = cw + 2 * pad; t.height = ch + 2 * pad;
    const tg = t.getContext("2d");
    const td = tg.createImageData(t.width, t.height);
    td.data.fill(255);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const v = L[(y0 + y) * W + (x0 + x)], o = ((y + pad) * t.width + (x + pad)) * 4;
      td.data[o] = td.data[o + 1] = td.data[o + 2] = v;
    }
    tg.putImageData(td, 0, 0);
    // resize (stretch, as the model's DeiT processor does) in halving steps for quality
    let src = t;
    while (src.width > 2 * SIZE || src.height > 2 * SIZE) {
      const h = document.createElement("canvas");
      h.width = Math.max(SIZE, Math.round(src.width / 2)); h.height = Math.max(SIZE, Math.round(src.height / 2));
      const hg = h.getContext("2d"); hg.imageSmoothingEnabled = true; hg.imageSmoothingQuality = "high";
      hg.drawImage(src, 0, 0, h.width, h.height); src = h;
    }
    const f = document.createElement("canvas"); f.width = SIZE; f.height = SIZE;
    const fg = f.getContext("2d", { willReadFrequently: true });
    fg.imageSmoothingEnabled = true; fg.imageSmoothingQuality = "high";
    fg.drawImage(src, 0, 0, SIZE, SIZE);
    const fp = fg.getImageData(0, 0, SIZE, SIZE).data;
    const arr = new Float32Array(3 * SIZE * SIZE), N = SIZE * SIZE;
    for (let i = 0; i < N; i++) {
      const v = fp[i * 4] / 127.5 - 1;
      arr[i] = v; arr[N + i] = v; arr[2 * N + i] = v;
    }
    // v1.4.1: measure the vertical gaps between text lines of the trimmed image.
    // A gap clearly larger than the line height means a wide blank space between equations.
    const bands = [];
    let bs = -1;
    for (let y = 0; y <= ch; y++) {
      let ink = false;
      if (y < ch) for (let x = 0; x < cw; x++) if (L[(y0 + y) * W + (x0 + x)] < 170) { ink = true; break; }
      if (ink && bs < 0) bs = y;
      if (!ink && bs >= 0) { bands.push([bs, y]); bs = -1; }
    }
    const merged = [];
    for (const b of bands) {
      const prev = merged[merged.length - 1];
      if (prev && b[0] - prev[1] <= 3) prev[1] = b[1]; else merged.push(b.slice());
    }
    const hs = merged.map(b => b[1] - b[0]).sort((a, b) => a - b);
    const medH = hs.length ? hs[hs.length >> 1] : 0;
    let maxGap = 0;
    for (let i = 1; i < merged.length; i++) maxGap = Math.max(maxGap, merged[i][0] - merged[i - 1][1]);
    const wideGap = merged.length >= 2 && medH > 0 && maxGap >= 0.75 * medH;
    return { arr, inverted: invert, width: W, height: H, wideGap, maxGap, medH, bands: merged.length };
  }

  async function recognize(blob, onStatus) {
    const m = await loadModel(onStatus);
    onStatus("Reading formula\u2026");
    const pre = await preprocess(blob);
    const t0 = performance.now();
    const pixel = new m.ort.Tensor("float32", pre.arr, [1, 3, SIZE, SIZE]);
    const encOut = await m.encoder.run({ [m.encoder.inputNames[0]]: pixel });
    const hidden = encOut[m.encoder.outputNames[0]];
    const ids = [BOS];
    const T = m.ort.Tensor;
    let past = {};
    for (const name of m.decoder.inputNames) if (name.startsWith("past_key_values")) past[name] = new T("float32", new Float32Array(0), [1, 8, 0, 32]);
    let first = true;
    for (let step = 0; step < MAX_TOKENS; step++) {
      const feeds = Object.assign({}, past);
      const inIds = first ? ids : ids.slice(-1);
      feeds.input_ids = new T("int64", BigInt64Array.from(inIds, BigInt), [1, inIds.length]);
      feeds.encoder_hidden_states = hidden;
      if (m.decoder.inputNames.includes("use_cache_branch")) feeds.use_cache_branch = new T("bool", [!first], [1]);
      const out = await m.decoder.run(feeds);
      const logits = out.logits || out[m.decoder.outputNames[0]];
      const V = logits.dims[2], off = (logits.dims[1] - 1) * V, vals = logits.data;
      let best = 0; for (let i = 1; i < V; i++) if (vals[off + i] > vals[off + best]) best = i;
      const next = {};
      for (const name of m.decoder.outputNames) {
        if (!name.startsWith("present")) continue;
        const pn = name.replace("present", "past_key_values");
        next[pn] = (!first && name.includes(".encoder.")) ? past[pn] : out[name];
      }
      past = next; first = false;
      if (best === EOS) break;
      ids.push(best);
      if (step % 16 === 0) { onStatus("Reading formula\u2026 " + (ids.length - 1) + " symbols"); await new Promise(r => setTimeout(r, 0)); }
    }
    const raw = m.decode(ids);
    return { raw, latex: tidy(raw, { doubleGap: pre.wideGap }), seconds: (performance.now() - t0) / 1000, inverted: pre.inverted, wideGap: pre.wideGap, maxGap: pre.maxGap, medH: pre.medH };
  }


  // ---------- the Image -> LaTeX panel ----------
  function wire() {
    const $ = id => document.getElementById(id);
    const drop = $("imgDrop"); if (!drop) return;
    const fileIn = $("imgFile"), status = $("imgStatus"), thumb = $("imgThumb"), hint = $("imgHint");
    let busy = false;
    const setStatus = (msg, kind) => { status.textContent = msg; status.className = "img-status" + (kind ? " " + kind : ""); };
    let thumbUrl = null, job = 0;
    function clearPanel() {
      job++;                       // a read still running won't write its result afterwards
      busy = false; drop.classList.remove("busy", "over");
      if (thumbUrl) { URL.revokeObjectURL(thumbUrl); thumbUrl = null; }
      thumb.removeAttribute("src"); thumb.hidden = true; hint.hidden = false;
      fileIn.value = "";
      setStatus(DEFAULT_STATUS, "");
      window.__lmLastOCR = null;
    }
    if (typeof window !== "undefined") window.LMImageClear = clearPanel;
    async function handle(blob) {
      if (!blob || busy) return;
      if (!/^image\//.test(blob.type || "image/")) { setStatus("That file isn't a picture. Use PNG, JPG, WebP or BMP.", "bad"); return; }
      busy = true; drop.classList.add("busy");
      const myJob = ++job;
      if (thumbUrl) URL.revokeObjectURL(thumbUrl);
      const url = URL.createObjectURL(blob); thumbUrl = url;
      thumb.src = url; thumb.hidden = false; hint.hidden = true;
      try {
        const r = await recognize(blob, m => { if (myJob === job) setStatus(m, "work"); });
        if (myJob !== job) return;
        const srcFmt = $("srcFmt"), input = $("input");
        srcFmt.value = "latex";
        input.value = r.latex;
        if (window.__mcRun) window.__mcRun(); else input.dispatchEvent(new Event("input"));
        setStatus("Done in " + r.seconds.toFixed(1) + " s" + (r.inverted ? " (dark background inverted)" : "") + ". The LaTeX is in the input box.", "ok");
        window.__lmLastOCR = r;
      } catch (e) {
        if (myJob !== job) return;
        const code = e && (e.code || e.message);
        if (code === "NOT_INSTALLED") setStatus("The image add-on isn't installed, or the app wasn't opened with the Lingua Mathematica shortcut. The add-on is the models folder next to index.html. Everything else works without it.", "bad");
        else if (code === "NO_INK") setStatus("I couldn't find a formula in that picture.", "bad");
        else if (code === "BAD_IMAGE") setStatus("That picture couldn't be opened. Try PNG or JPG.", "bad");
        else if (location.protocol === "file:" && /missing|Failed to fetch|import/i.test(String(e && e.message))) setStatus("The image model couldn't load from this folder. Start the app with the Lingua Mathematica shortcut (it allows local files).", "bad");
        else setStatus("Couldn't read the formula: " + (e && e.message ? e.message : e), "bad");
        window.__lmLastOCR = { error: String(e && e.message || e) };
      } finally { if (myJob === job) { busy = false; drop.classList.remove("busy"); } }
    }
    function imageFromClipboardEvent(ev) {
      const items = (ev.clipboardData && ev.clipboardData.items) || [];
      for (const it of items) if (it.kind === "file" && /^image\//.test(it.type)) return it.getAsFile();
      return null;
    }
    document.addEventListener("paste", ev => {
      const img = imageFromClipboardEvent(ev);
      if (img) { ev.preventDefault(); handle(img); }
    });
    $("imgPasteBtn").addEventListener("click", async () => {
      try {
        const items = await navigator.clipboard.read();
        for (const it of items) { const t = it.types.find(x => /^image\//.test(x)); if (t) { handle(await it.getType(t)); return; } }
        setStatus("There's no picture on the clipboard. Take one with Win+Shift+S first.", "bad");
      } catch (e) { setStatus("Press Ctrl+V to paste the picture.", ""); drop.focus(); }
    });
    $("imgFileBtn").addEventListener("click", () => fileIn.click());
    fileIn.addEventListener("change", () => { if (fileIn.files[0]) handle(fileIn.files[0]); fileIn.value = ""; });
    drop.addEventListener("click", () => drop.focus());
    drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileIn.click(); } });
    ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", e => { const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) handle(f); });
    // keep a stray dropped file from opening in the window
    window.addEventListener("dragover", e => e.preventDefault());
    window.addEventListener("drop", e => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && e.target !== drop && !drop.contains(e.target)) handle(f); });
    // test hook: index.html#ocrtest=relative/path.png
    const m = /ocrtest=([^&]+)/.exec(location.hash);
    if (m) xhr(decodeURIComponent(m[1]), "blob").then(handle, e => { setStatus("test image missing", "bad"); window.__lmLastOCR = { error: "test image missing" }; });
  }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
  }

  if (typeof window !== "undefined") window.LMImageOCR = { tidy, recognize, loadModel, xhr };
  if (typeof module !== "undefined") module.exports = { tidy };
})();
