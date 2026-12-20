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
  // v1.4.2: \overline{{{x}}} or \overline{x} over one symbol is the same accent as \bar{x}
  function overlineToBar(s) {
    let out = "", i = 0;
    while (true) {
      const k = s.indexOf("\\overline", i);
      if (k < 0) { out += s.slice(i); break; }
      let j = k + 9;
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] !== "{") { out += s.slice(i, k + 9); i = k + 9; continue; }
      let depth = 0, e = j;
      for (; e < s.length; e++) {
        if (s[e] === "\\") { e++; continue; }
        if (s[e] === "{") depth++;
        else if (s[e] === "}") { depth--; if (depth === 0) break; }
      }
      if (e >= s.length) { out += s.slice(i); break; }
      let inner = s.slice(j + 1, e).trim();
      while (inner.startsWith("{") && inner.endsWith("}")) {
        let d = 0, whole = true;
        for (let q = 0; q < inner.length; q++) {
          if (inner[q] === "\\") { q++; continue; }
          if (inner[q] === "{") d++;
          else if (inner[q] === "}") { d--; if (d === 0 && q !== inner.length - 1) { whole = false; break; } }
        }
        if (!whole) break;
        inner = inner.slice(1, -1).trim();
      }
      out += s.slice(i, k);
      out += /^(\\[A-Za-z]+|[A-Za-z]|[0-9])$/.test(inner) ? "\\bar{" + inner + "}" : s.slice(k, e + 1);
      i = e + 1;
    }
    return out;
  }

  // v1.4.3: the reader sometimes emits one extra "}". Drop closing braces that match nothing.
  function dropUnmatchedCloses(s) {
    let out = "", depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "\\") { out += ch; if (i + 1 < s.length) { out += s[i + 1]; i++; } continue; }
      if (ch === "{") depth++;
      else if (ch === "}") { if (depth === 0) continue; depth--; }
      out += ch;
    }
    return out;
  }

  function tidy(raw, opts) {
    let s = String(raw || "").trim();
    s = s.replace(/(?<!\\)\\ /g, "\u0001");             // protect "\ " (explicit space), including "\ \ "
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
    s = dropUnmatchedCloses(s);
    s = overlineToBar(s);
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
      if (prev && b[0] - prev[1] <= 2) prev[1] = b[1]; else merged.push(b.slice());
    }
    // v1.4.4: a detached limit above or below a tall operator (\bigcup, \sum, \int ...) is its own thin,
    // narrow ink band. Attach it to the neighbouring formula line instead of treating it as a separate line.
    const xSpan = (b0, b1) => {
      let xa = cw, xb = -1;
      for (let y = b0; y < b1; y++) for (let x = 0; x < cw; x++) if (L[(y0 + y) * W + (x0 + x)] < 170) { if (x < xa) xa = x; if (x > xb) xb = x; }
      return [xa, xb + 1];
    };
    let changed = true;
    while (changed && merged.length > 1) {
      changed = false;
      for (let i = 0; i < merged.length && !changed; i++) {
        const b = merged[i], h = b[1] - b[0], [xa, xb] = xSpan(b[0], b[1]), w = xb - xa;
        for (const j of [i - 1, i + 1]) {
          if (j < 0 || j >= merged.length) continue;
          const n = merged[j], nh = n[1] - n[0], [nxa, nxb] = xSpan(n[0], n[1]), nw = nxb - nxa;
          const gap = j < i ? b[0] - n[1] : n[0] - b[1];
          if (h <= 0.45 * nh && w <= 0.4 * nw && gap <= 0.5 * nh && xa >= nxa - 2 && xb <= nxb + 2) {
            n[0] = Math.min(n[0], b[0]); n[1] = Math.max(n[1], b[1]);
            merged.splice(i, 1); changed = true; break;
          }
        }
      }
    }
    const hs = merged.map(b => b[1] - b[0]).sort((a, b) => a - b);
    const medH = hs.length ? hs[hs.length >> 1] : 0;
    let maxGap = 0;
    for (let i = 1; i < merged.length; i++) maxGap = Math.max(maxGap, merged[i][0] - merged[i - 1][1]);
    const wideGap = merged.length >= 2 && medH > 0 && maxGap >= 0.75 * medH;
    return { arr, inverted: invert, width: W, height: H, wideGap, maxGap, medH, bands: merged.length,
      L, W, x0, y0, cw, ch, bandList: merged };
  }

  // run the encoder + KV-cache decoder on one 384x384 input
  async function decodeArr(m, arr, onStatus) {
    const pixel = new m.ort.Tensor("float32", arr, [1, 3, SIZE, SIZE]);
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
    return m.decode(ids);
  }

  // v1.4.2: grayscale crop (processed) -> 384x384 stretched input, same steps as preprocess
  function arrFromGray(G, gw, gh) {
    const t = document.createElement("canvas"); t.width = gw; t.height = gh;
    const tg = t.getContext("2d"); const td = tg.createImageData(gw, gh); td.data.fill(255);
    for (let i = 0; i < gw * gh; i++) { const o = i * 4; td.data[o] = td.data[o+1] = td.data[o+2] = G[i]; }
    tg.putImageData(td, 0, 0);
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
    for (let i = 0; i < N; i++) { const v = fp[i * 4] / 127.5 - 1; arr[i] = v; arr[N+i] = v; arr[2*N+i] = v; }
    return arr;
  }


  // v1.4.3: a horizontal rule is a thin band whose ink runs across almost the whole width
  function isRuleBand(pre, b0, b1) {
    const { L, W, x0, y0, cw, ch } = pre;
    const h = b1 - b0;
    if (h > 8) return false;
    let cols = 0;
    for (let x = 0; x < cw; x++) {
      for (let y = b0; y < b1; y++) if (L[(y0 + y) * W + (x0 + x)] < 170) { cols++; break; }
    }
    return cols >= 0.85 * cw;
  }

  // v1.4.3: split a band into side-by-side columns at wide vertical whitespace gaps
  function bandColumns(pre, b0, b1) {
    const { L, W, x0, y0, cw } = pre;
    const ink = [];
    for (let x = 0; x < cw; x++) {
      let v = false;
      for (let y = b0; y < b1; y++) if (L[(y0 + y) * W + (x0 + x)] < 170) { v = true; break; }
      ink.push(v);
    }
    const cols = [];
    let start = -1, gap = 0, gapStart = -1;
    for (let x = 0; x <= cw; x++) {
      const on = x < cw && ink[x];
      if (on) {
        if (start < 0) start = x;
        else if (gap >= 24) { cols.push([start, gapStart]); start = x; }
        gap = 0;
      } else if (start >= 0) { if (gap === 0) gapStart = x; gap++; }
    }
    if (start >= 0) cols.push([start, cw]);
    return cols;
  }

  // v1.4.2: crop one text line (band) out of the processed image, trimmed and padded like the whole image
  function lineArr(pre, b0, b1, xa0, xb0) {
    const { L, W, x0, y0, cw, ch } = pre;
    // No vertical margin: a 4 px margin made the browser read line 2's bars as arrows.
    const ya = Math.max(0, b0), yb = Math.min(ch, b1);
    let xa = cw, xb = -1;
    const xL = xa0 == null ? 0 : xa0, xR = xb0 == null ? cw : xb0;
    for (let y = ya; y < yb; y++) for (let x = xL; x < xR; x++) if (L[(y0 + y) * W + (x0 + x)] < 170) { if (x < xa) xa = x; if (x > xb) xb = x; }
    if (xb < 0) { xa = 0; xb = cw - 1; }
    xa = Math.max(0, xa - 4); xb = Math.min(cw - 1, xb + 4);
    const lw = xb - xa + 1, lh = yb - ya;
    const pad = Math.max(16, Math.round(0.05 * Math.min(lw, lh)));
    const gw = lw + 2 * pad, gh = lh + 2 * pad;
    const G = new Uint8ClampedArray(gw * gh); G.fill(255);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) G[(y + pad) * gw + (x + pad)] = L[(y0 + ya + y) * W + (x0 + xa + x)];
    return arrFromGray(G, gw, gh);
  }

  // v1.4.4: put & at the start of each top-level row (not inside nested environments or braces), unless it has one
  function leftAlignRow(row) {
    const segs = []; let cur = "", depth = 0, env = 0;
    for (let i = 0; i < row.length; i++) {
      const c = row[i];
      if (row.startsWith("\\begin{", i)) env++; else if (row.startsWith("\\end{", i)) env = Math.max(0, env - 1);
      if (c === "\\") {
        const nx = row[i + 1];
        if (nx === "\\" && depth === 0 && env === 0) { segs.push(cur); cur = ""; i++; continue; }
        cur += c + (nx || ""); i++; continue;
      }
      if (c === "{") depth++; else if (c === "}") depth = Math.max(0, depth - 1);
      cur += c;
    }
    segs.push(cur);
    return segs.map(seg => {
      const t = seg.trim();
      if (!t) return seg;
      let d = 0, e = 0, hasAmp = false;
      for (let k = 0; k < t.length; k++) {
        const c = t[k];
        if (t.startsWith("\\begin{", k)) e++; else if (t.startsWith("\\end{", k)) e = Math.max(0, e - 1);
        if (c === "\\") { k++; continue; }
        if (c === "{") d++; else if (c === "}") d = Math.max(0, d - 1);
        if (c === "&" && d === 0 && e === 0) { hasAmp = true; break; }
      }
      return hasAmp ? seg : "&" + t;
    }).join("\\\\");
  }

  // v1.4.2: join per-line results into one aligned block; big gaps between lines become blank spacer rows
  function joinLines(parts, bands) {
    const clean = parts.map(p => p.trim().replace(/^(?:\\\\\s*)+/, "").replace(/(?:\s*\\\\)+$/, "").trim());
    const hs = bands.map(b => b[1] - b[0]).sort((a, b) => a - b);
    const medH = hs[hs.length >> 1] || 1;
    const rows = [];
    clean.forEach((c, i) => {
      if (i > 0) {
        const gap = bands[i][0] - bands[i-1][1];
        if (gap >= 0.75 * medH) { rows.push(""); if (gap >= 1.0 * medH) rows.push(""); }
      }
      rows.push(c);
    });
    // v1.4.4: in aligned, a row with no & sits in the first column, which is right-aligned, so lines were pushed
    // to the right. A leading & moves each row into the left-aligned second column.
    const left = rows.map(rw => leftAlignRow(rw));
    return "\\begin{aligned}" + left.join("\\\\") + "\\end{aligned}";
  }

  async function recognize(blob, onStatus) {
    const cfg = readEngineSettings();
    if (cfg.engine === "mixed") return recognizeMixed(blob, onStatus);
    if (cfg.engine === "local") return recognizeLocal(blob, onStatus, cfg);
    const r = await recognizeBuiltin(blob, onStatus);
    r.engine = "builtin";
    return r;
  }

  async function recognizeBuiltin(blob, onStatus) {
    const m = await loadModel(onStatus);
    onStatus("Reading formula\u2026");
    const pre = await preprocess(blob);
    const t0 = performance.now();
    const bands = pre.bandList || [];
    let raw, latex, lineMode = false;
    if (bands.length >= 3) {
      // Tall multi-line pictures get squashed into the model's 384x384 input, and small details
      // (bars over letters, small indices) get lost. Reading each line on its own keeps them.
      lineMode = true;
      const raws = [], parts = [], kept = [];
      // v1.4.3: skip horizontal rules, and a title/logo header sitting above a rule near the top
      let use = bands.map(b => b.slice());
      const rules = use.filter(b => isRuleBand(pre, b[0], b[1]));
      if (rules.length) {
        const topRule = rules[0];
        const above = use.filter(b => b[1] <= topRule[0]);
        const below = use.filter(b => b[0] >= topRule[1]);
        if (above.length && below.length >= 2 && topRule[0] < 0.35 * pre.ch) use = below;
        use = use.filter(b => !isRuleBand(pre, b[0], b[1]));
      }
           for (let i = 0; i < use.length; i++) {
        onStatus("Reading formula\u2026 line " + (i + 1) + " of " + use.length);
        const r = await decodeArr(m, lineArr(pre, use[i][0], use[i][1]), () => {});
        const tildes = (r.match(/~/g) || []).length;
        if (tildes >= 40) {
          // Wide columns of plain text make the model emit long runs of tildes; read each column instead.
          const cols = bandColumns(pre, use[i][0], use[i][1]);
          if (cols.length >= 2) {
            const colTex = [];
            for (const c of cols) {
              const cr = await decodeArr(m, lineArr(pre, use[i][0], use[i][1], c[0], c[1]), () => {});
              raws.push(cr);
              colTex.push(tidy(cr, { doubleGap: false }));
            }
            parts.push(colTex.join(" \\\\ "));
            kept.push(use[i]);
            continue;
          }
          raws.push(r);
          parts.push(tidy(r, { doubleGap: false }));
          kept.push(use[i]);
          continue;
        }
        raws.push(r);
        parts.push(tidy(r, { doubleGap: false }));
        kept.push(use[i]);
      }
      raw = raws.join("\n");
      latex = parts.length ? joinLines(parts, kept) : "";
    } else {
      raw = await decodeArr(m, pre.arr, onStatus);
      latex = tidy(raw, { doubleGap: pre.wideGap });
    }
    return { raw, latex, lineMode, seconds: (performance.now() - t0) / 1000, inverted: pre.inverted, wideGap: pre.wideGap, maxGap: pre.maxGap, medH: pre.medH };
  }



  // ---------- v1.4.4: optional local vision model (Ollama / LM Studio, OpenAI-compatible) ----------
  const ENGINE_KEY = "lm.imageEngine.v144";
  const VLM_DEFAULTS = { engine: "builtin", url: "http://localhost:11434/v1", model: "" };
  function readEngineSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(ENGINE_KEY) || "{}") || {}; } catch (e) { s = {}; }
    return { engine: s.engine === "local" ? "local" : s.engine === "mixed" ? "mixed" : "builtin",
      url: typeof s.url === "string" && s.url.trim() ? s.url.trim() : VLM_DEFAULTS.url,
      model: typeof s.model === "string" ? s.model.trim() : "" };
  }
  function writeEngineSettings(s) { try { localStorage.setItem(ENGINE_KEY, JSON.stringify(s)); } catch (e) {} }
  function vlmBase(url) {
    let u = String(url || "").trim().replace(/\/+$/, "");
    u = u.replace(/\/(chat\/completions|models)$/, "");
    if (/^https?:\/\/[^\/]+$/i.test(u)) u += "/v1";
    return u;
  }
  function vlmError(code, msg) { const e = new Error(msg); e.code = code; return e; }
  async function vlmFetch(url, opts, timeoutMs) {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctl && timeoutMs ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    try { return await fetch(url, Object.assign({}, opts, ctl ? { signal: ctl.signal } : {})); }
    catch (e) {
      if (e && e.name === "AbortError") throw vlmError("VLM_TIMEOUT", "The local vision model took too long to answer.");
      throw vlmError("VLM_UNREACHABLE", "Can't reach the local model server at " + url + ". Is Ollama or LM Studio running? If it is, it may be refusing requests from this app: in Ollama set OLLAMA_ORIGINS=* (then restart Ollama); in LM Studio turn on CORS in the server settings.");
    } finally { if (timer) clearTimeout(timer); }
  }
  async function vlmListModels(url) {
    const base = vlmBase(url);
    const res = await vlmFetch(base + "/models", { method: "GET" }, 15000);
    if (!res.ok) throw vlmError("VLM_HTTP", "The local server answered " + res.status + " " + res.statusText + " for " + base + "/models.");
    let j; try { j = await res.json(); } catch (e) { throw vlmError("VLM_HTTP", "The local server's model list wasn't JSON."); }
    const list = Array.isArray(j && j.data) ? j.data : Array.isArray(j && j.models) ? j.models : [];
    return list.map(m => typeof m === "string" ? m : (m.id || m.name || m.model)).filter(Boolean);
  }
  // Remove markdown fences, $$...$$, \[...\], $...$ and a leading "LaTeX:" label if the model adds them
  function stripVlmWrappers(text) {
    let s = String(text || "").trim();
    s = s.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    const fence = /^```[A-Za-z]*\s*\n?([\s\S]*?)\n?\s*```$/.exec(s);
    if (fence) s = fence[1].trim();
    s = s.replace(/^(?:here(?:'s| is)[^:\n]*:|latex(?: code)?\s*:|output\s*:)\s*/i, "").trim();
    const fence2 = /^```[A-Za-z]*\s*\n?([\s\S]*?)\n?\s*```$/.exec(s);
    if (fence2) s = fence2[1].trim();
    for (let k = 0; k < 3; k++) {
      let m;
      if ((m = /^\$\$([\s\S]*)\$\$$/.exec(s)) || (m = /^\\\[([\s\S]*)\\\]$/.exec(s)) || (m = /^\\\(([\s\S]*)\\\)$/.exec(s))) s = m[1].trim();
      else if ((m = /^\$([^$]*)\$$/.exec(s))) s = m[1].trim();
      else break;
    }
    return s;
  }
  const VLM_PROMPT = "You are a math OCR engine. Transcribe the mathematics in this image into LaTeX.\n" +
    "Rules:\n" +
    "- Return ONLY the LaTeX code, with no explanation, no commentary and no markdown code fences.\n" +
    "- Do not wrap it in $...$, $$...$$ or \\[...\\].\n" +
    "- Copy every symbol exactly: accents (bars, hats, tildes, arrows), primes, subscripts, superscripts and Greek letters.\n" +
    "- If the image has several lines, keep each line, separated by \\\\ inside \\begin{aligned} ... \\end{aligned}, and put & before each = or alignment point when the lines are aligned.\n" +
    "- Keep equation numbers or labels as \\tag{...} at the end of their line.\n" +
    "- Keep blank gaps between groups of equations as empty rows (\\\\ \\\\).\n" +
    "- Keep surrounding words as \\text{...}.";
  async function blobToDataURL(blob) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    const type = /^image\//.test(blob.type || "") ? blob.type : "image/png";
    return "data:" + type + ";base64," + btoa(bin);
  }
  async function recognizeLocal(blob, onStatus, cfg) {
    const base = vlmBase(cfg.url);
    if (!cfg.model) throw vlmError("VLM_NO_MODEL", "No local model is chosen. Open the Local vision model settings, click Fetch models and pick one.");
    onStatus("Preparing the picture for " + cfg.model + "\u2026");
    let inverted = false;
    try { inverted = !!(await preprocess(blob)).inverted; } catch (e) { if (e && (e.code === "NO_INK" || e.message === "NO_INK")) throw e; }
    let sendBlob = blob;
    if (inverted) {
      // dark background: send the inverted (dark-on-light) version, which vision models read better
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
      const g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
      const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
      g.putImageData(im, 0, 0);
      sendBlob = await new Promise(r => c.toBlob(r, "image/png"));
    }
    const dataUrl = await blobToDataURL(sendBlob);
    const t0 = performance.now();
    onStatus("Asking the local vision model (" + cfg.model + ")\u2026");
    const body = { model: cfg.model, temperature: 0, stream: false, messages: [
      { role: "user", content: [ { type: "text", text: VLM_PROMPT }, { type: "image_url", image_url: { url: dataUrl } } ] } ] };
    const res = await vlmFetch(base + "/chat/completions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 600000);
    if (!res.ok) {
      let detail = ""; try { const t = await res.text(); detail = t.slice(0, 200); } catch (e) {}
      if (res.status === 404) throw vlmError("VLM_HTTP", "The local server answered 404. Check the Base URL (" + base + ") and that the model \"" + cfg.model + "\" is installed. " + detail);
      throw vlmError("VLM_HTTP", "The local server answered " + res.status + " " + res.statusText + ". " + detail);
    }
    let j; try { j = await res.json(); } catch (e) { throw vlmError("VLM_HTTP", "The local server's answer wasn't JSON."); }
    let content = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "";
    if (Array.isArray(content)) content = content.map(p => (p && p.text) || "").join("");
    const raw = String(content || "");
    const cleaned = stripVlmWrappers(raw);
    if (!cleaned) throw vlmError("VLM_EMPTY", "The local model returned no LaTeX.");
    return { raw, latex: cleaned, lineMode: false, engine: "local:" + cfg.model, seconds: (performance.now() - t0) / 1000, inverted };
  }

  // ---------- v1.5.1: mixed prose + math via the local helper, which asks Ollama (glm-ocr) ----------
  const MIXED_STATUS = "Mixed prose + math: reads English text and math offline with Ollama (glm-ocr). The text goes into the input box, and the output shows Unicode.";
  function mixedError(code, msg) { const e = new Error(msg); e.code = code; return e; }
  async function recognizeMixed(blob, onStatus) {
    const t0 = performance.now();
    if (!window.LMHelper) throw mixedError("MIXED_HELPER", "The Lingua Mathematica helper isn't available. Start Lingua Mathematica with its shortcut.");
    const base = await window.LMHelper.find();
    if (!base) throw mixedError("MIXED_HELPER", "The Lingua Mathematica helper isn't running. Close this window and start Lingua Mathematica again with its shortcut.");
    onStatus("Checking the local Ollama model…");
    let st = null;
    try { const sr = await window.LMHelper.fetch(base + "/api/ocr-mixed/status", {}, 10000); st = await sr.json(); }
    catch (e) { st = null; }
    if (!st) throw mixedError("MIXED_HELPER", "Couldn't ask the Lingua Mathematica helper about Ollama.");
    if (!st.ok) throw mixedError("MIXED_OLLAMA", st.message || "Ollama isn't ready.");
    onStatus("Reading prose and math with Ollama (" + (st.model || "glm-ocr") + ")… the first read can take a minute while the model loads.");
    let res;
    try {
      res = await window.LMHelper.fetch(base + "/api/ocr-mixed", { method: "POST", headers: { "Content-Type": blob.type || "image/png" }, body: blob }, 600000);
    } catch (e) { throw mixedError("MIXED_OLLAMA", "The mixed reader didn't answer: " + (e && e.message ? e.message : e)); }
    let j = {}; try { j = await res.json(); } catch (e) { j = {}; }
    if (!res.ok || !j.ok) throw mixedError("MIXED_OLLAMA", j.message || ("The mixed reader answered " + res.status + "."));
    return { raw: j.raw || j.text, latex: j.text, lineMode: false, engine: "mixed", model: j.model, seconds: (performance.now() - t0) / 1000, inverted: false };
  }

  // ---------- the Image -> LaTeX panel ----------
  function wire() {
    const $ = id => document.getElementById(id);
    const drop = $("imgDrop"); if (!drop) return;
    const fileIn = $("imgFile"), status = $("imgStatus"), thumb = $("imgThumb"), hint = $("imgHint");
    let busy = false;
    const setStatus = (msg, kind) => { status.textContent = msg; status.className = "img-status" + (kind ? " " + kind : ""); };
    let thumbUrl = null, job = 0;

    // v1.4.4: engine selector and local vision model settings
    const engSel = $("imgEngine"), vlmBox = $("imgVlm"), vlmUrl = $("imgVlmUrl"), vlmModel = $("imgVlmModel");
    const vlmModels = $("imgVlmModels");
    if (engSel) {
      const cfg = readEngineSettings();
      engSel.value = cfg.engine; vlmUrl.value = cfg.url; vlmModel.value = cfg.model;
      const showBox = () => { vlmBox.hidden = engSel.value !== "local"; };
      const save = () => writeEngineSettings({ engine: engSel.value === "local" ? "local" : engSel.value === "mixed" ? "mixed" : "builtin", url: vlmUrl.value.trim() || VLM_DEFAULTS.url, model: vlmModel.value.trim() });
      showBox();
      engSel.addEventListener("change", () => { showBox(); save(); setStatus(engSel.value === "mixed" ? MIXED_STATUS : engSel.value === "local" ? "Local vision model selected. Drop or paste a picture to read it with " + (vlmModel.value.trim() || "the model you choose below") + "." : DEFAULT_STATUS, ""); });
      [vlmUrl, vlmModel].forEach(el => el.addEventListener("change", save));
      $("imgVlmOllama").addEventListener("click", () => { vlmUrl.value = "http://localhost:11434/v1"; save(); });
      $("imgVlmLmstudio").addEventListener("click", () => { vlmUrl.value = "http://localhost:1234/v1"; save(); });
      vlmModels.addEventListener("change", () => { if (vlmModels.value) { vlmModel.value = vlmModels.value; save(); } });
      $("imgVlmFetch").addEventListener("click", async () => {
        save();
        setStatus("Contacting " + vlmBase(vlmUrl.value) + "\u2026", "work");
        try {
          const list = await vlmListModels(vlmUrl.value);
          vlmModels.innerHTML = "";
          if (!list.length) { vlmModels.hidden = true; setStatus("Connected to " + vlmBase(vlmUrl.value) + ", but it reports no models. Load or download a vision model first.", "bad"); return; }
          const first = document.createElement("option"); first.value = ""; first.textContent = "Pick a model (" + list.length + ")"; vlmModels.appendChild(first);
          for (const id of list) { const o = document.createElement("option"); o.value = id; o.textContent = id; vlmModels.appendChild(o); }
          vlmModels.hidden = false;
          if (vlmModel.value && list.includes(vlmModel.value)) vlmModels.value = vlmModel.value;
          setStatus("Connected to " + vlmBase(vlmUrl.value) + ". " + list.length + " model" + (list.length === 1 ? "" : "s") + " available; pick one from the list.", "ok");
        } catch (e) { setStatus(e && e.message ? e.message : String(e), "bad"); }
      });
    }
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
        if (r.engine === "mixed") { const tf = $("tgtFmt"); if (tf) tf.value = "unicode"; }
        if (window.__mcRun) window.__mcRun(); else input.dispatchEvent(new Event("input"));
        setStatus("Done in " + r.seconds.toFixed(1) + " s" + (r.engine && r.engine.indexOf("local:") === 0 ? " with " + r.engine.slice(6) : r.engine === "mixed" ? " with Ollama " + (r.model || "glm-ocr") : "") + (r.inverted ? " (dark background inverted)" : "") + (r.engine === "mixed" ? ". The prose and LaTeX are in the input box, and the Unicode is in the output box." : ". The LaTeX is in the input box."), "ok");
        window.__lmLastOCR = r;
      } catch (e) {
        if (myJob !== job) return;
        const code = e && (e.code || e.message);
        if (code === "NOT_INSTALLED") setStatus("The image add-on isn't installed, or the app wasn't opened with the Lingua Mathematica shortcut. The add-on is the models folder next to index.html. Everything else works without it.", "bad");
        else if (/^VLM_/.test(String(code))) setStatus(e.message, "bad");
        else if (/^MIXED_/.test(String(code))) setStatus(e.message, "bad");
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
    // v1.5.0: Paste image. Chrome refuses navigator.clipboard.read() in this app window
    // ("Read permission denied", or it waits on a permission prompt), while Ctrl+V works because it
    // uses the paste event. So ask the local helper (started by the Lingua Mathematica shortcut) for
    // the Windows clipboard picture first, then try the browser, and feed whatever we get into the
    // same reader that Ctrl+V uses.
    const NO_IMAGE = "There's no picture on the clipboard. Take a screenshot with Win+Shift+S first, then click Paste image.";
    async function helperClipboardImage() {
      if (!window.LMHelper) return { state: "unavailable" };
      const base = await window.LMHelper.find();
      if (!base) return { state: "unavailable" };
      try {
        const res = await window.LMHelper.fetch(base + "/api/clipboard-image", {}, 15000);
        if (res.status === 204 || res.status === 404) return { state: "empty" };
        if (res.status === 200) {
          const blob = await res.blob();
          if (blob && blob.size > 0) return { state: "image", blob: blob.type ? blob : new Blob([blob], { type: "image/png" }) };
          return { state: "empty" };
        }
        return { state: "error" };
      } catch (e) { return { state: "error" }; }
    }
    async function browserClipboardImage() {
      if (!navigator.clipboard || !navigator.clipboard.read) return { state: "unavailable" };
      let timer;
      try {
        // don't hang forever if Chrome decides to show a permission prompt
        const items = await Promise.race([
          navigator.clipboard.read(),
          new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("timeout")), 2500); })
        ]);
        for (const it of items) {
          const t = it.types.find(x => /^image\//.test(x));
          if (t) return { state: "image", blob: await it.getType(t) };
        }
        return { state: "empty" };
      } catch (e) { return { state: "blocked" }; }
      finally { clearTimeout(timer); }
    }
    $("imgPasteBtn").addEventListener("click", async () => {
      const btn = $("imgPasteBtn");
      if (btn.disabled) return;
      btn.disabled = true;
      setStatus("Reading the clipboard\u2026", "work");
      try {
        let r = await helperClipboardImage();
        if (r.state !== "image" && r.state !== "empty") {
          const b = await browserClipboardImage();
          if (b.state === "image" || b.state === "empty") r = b;
          else if (r.state === "unavailable" && b.state === "unavailable") r = { state: "blocked" };
        }
        if (r.state === "image") { setStatus("Picture pasted from the clipboard. Reading it\u2026", "work"); handle(r.blob); return; }
        if (r.state === "empty") { setStatus(NO_IMAGE, "bad"); return; }
        setStatus("Couldn't read the clipboard from this window. Click here and press Ctrl+V to paste the picture.", "bad");
        drop.focus();
      } catch (e) {
        setStatus("Couldn't paste the picture: " + (e && e.message ? e.message : e) + ". Try Ctrl+V instead.", "bad");
      } finally { btn.disabled = false; }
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
