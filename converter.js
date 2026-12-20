/*
 * Lingua Mathematica - conversion engine (v1)
 * Hub architecture: every input format is converted to LaTeX first, then LaTeX to the target.
 * Works in the browser (window.MathConverter) and in Node (module.exports) for testing.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MathConverter = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ------------------------------------------------------------------
  // Symbol tables
  // ------------------------------------------------------------------
  const GREEK = {
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η",
    theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", varkappa: "ϰ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ",
    pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ",
    phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ",
    Phi: "Φ", Psi: "Ψ", Omega: "Ω"
  };
  const SYMBOLS = {
    partial: "∂", nabla: "∇", infty: "∞", hbar: "ℏ", ell: "ℓ", imath: "ı", jmath: "ȷ", wp: "℘",
    Re: "ℜ", Im: "ℑ", aleph: "ℵ", beth: "ℶ",
    pm: "±", mp: "∓", times: "×", div: "÷", cdot: "·", ast: "∗", star: "⋆", circ: "∘", bullet: "∙",
    oplus: "⊕", ominus: "⊖", otimes: "⊗", oslash: "⊘", odot: "⊙",
    le: "≤", leq: "≤", leqslant: "⩽", ge: "≥", geq: "≥", geqslant: "⩾", ne: "≠", neq: "≠",
    approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝", ll: "≪", gg: "≫",
    prec: "≺", succ: "≻", asymp: "≍", doteq: "≐",
    to: "→", rightarrow: "→", gets: "←", leftarrow: "←", leftrightarrow: "↔", Rightarrow: "⇒",
    Leftarrow: "⇐", Leftrightarrow: "⇔", implies: "⟹", impliedby: "⟸", iff: "⟺", mapsto: "↦",
    longrightarrow: "⟶", longleftarrow: "⟵", longleftrightarrow: "⟷", uparrow: "↑", downarrow: "↓",
    in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", subsetneq: "⊊", supset: "⊃", supseteq: "⊇",
    cup: "∪", cap: "∩", setminus: "∖", emptyset: "∅", varnothing: "∅", forall: "∀", exists: "∃",
    nexists: "∄", neg: "¬", lnot: "¬", land: "∧", wedge: "∧", lor: "∨", vee: "∨", therefore: "∴",
    because: "∵", perp: "⊥", parallel: "∥", angle: "∠", triangle: "△", square: "□", Box: "□",
    dagger: "†", ddagger: "‡", prime: "′", degree: "°",
    langle: "⟨", rangle: "⟩", lceil: "⌈", rceil: "⌉", lfloor: "⌊", rfloor: "⌋", vert: "|", Vert: "‖",
    lvert: "|", rvert: "|", "|": "‖", lVert: "‖", rVert: "‖", backslash: "∖",
    sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮", bigcup: "⋃",
    bigcap: "⋂", bigoplus: "⨁", bigotimes: "⨂", bigvee: "⋁", bigwedge: "⋀",
    ldots: "…", dots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱",
    "{": "{", "}": "}", "%": "%", "&": "&", "#": "#", _: "_", $: "$", S: "§", P: "¶",
    colon: ":", lbrace: "{", rbrace: "}",
    checkmark: "✓", surd: "√", top: "⊤", bot: "⊥", models: "⊨", vdash: "⊢", dashv: "⊣",
    hspace: "", quad: "  ", qquad: "    ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ",
    ldots_: "…"
  };
  // Operators (get spaces around them in Unicode output)
  const BIN_REL_CMDS = new Set(["pm", "mp", "times", "div", "cdot", "ast", "star", "circ", "bullet", "oplus", "ominus",
    "otimes", "oslash", "odot", "le", "leq", "leqslant", "ge", "geq", "geqslant", "ne", "neq", "approx", "equiv", "sim",
    "simeq", "cong", "propto", "ll", "gg", "prec", "succ", "asymp", "doteq", "to", "rightarrow", "gets", "leftarrow",
    "leftrightarrow", "Rightarrow", "Leftarrow", "Leftrightarrow", "implies", "impliedby", "iff", "mapsto",
    "longrightarrow", "longleftarrow", "longleftrightarrow", "in", "notin", "ni", "subset", "subseteq", "subsetneq",
    "supset", "supseteq", "cup", "cap", "setminus", "land", "wedge", "lor", "vee", "perp", "parallel"]);
  const BIGOP_CMDS = new Set(["sum", "prod", "coprod", "int", "iint", "iiint", "oint", "bigcup", "bigcap", "bigoplus",
    "bigotimes", "bigvee", "bigwedge", "lim", "limsup", "liminf", "max", "min", "sup", "inf"]);
  const NAMED_OPS = ["sin", "cos", "tan", "cot", "sec", "csc", "sinh", "cosh", "tanh", "coth", "log", "ln", "lg", "exp",
    "lim", "limsup", "liminf", "max", "min", "sup", "inf", "det", "dim", "ker", "deg", "arg", "gcd", "Pr", "hom", "mod"];
  const OPEN_DELIMS = new Set(["(", "[", "\\{", "\\langle", "\\lceil", "\\lfloor", "\\lvert", "\\lVert", "|", "\\|"]);
  const CLOSE_DELIMS = new Set([")", "]", "\\}", "\\rangle", "\\rceil", "\\rfloor", "\\rvert", "\\rVert", "|", "\\|"]);

  // Letter styles -> Unicode alphabets
  function alpha(map, upper0, lower0, digits0, exceptions) {
    const m = {};
    for (let i = 0; i < 26; i++) {
      m[String.fromCharCode(65 + i)] = String.fromCodePoint(upper0 + i);
      m[String.fromCharCode(97 + i)] = String.fromCodePoint(lower0 + i);
    }
    if (digits0) for (let i = 0; i < 10; i++) m[String(i)] = String.fromCodePoint(digits0 + i);
    Object.assign(m, exceptions || {});
    return m;
  }
  const STYLES = {
    mathcal: alpha(null, 0x1D49C, 0x1D4B6, null, { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" }),
    mathscr: alpha(null, 0x1D49C, 0x1D4B6, null, { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" }),
    mathbb: alpha(null, 0x1D538, 0x1D552, 0x1D7D8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" }),
    mathfrak: alpha(null, 0x1D504, 0x1D51E, null, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" }),
    mathbf: alpha(null, 0x1D400, 0x1D41A, 0x1D7CE),
    boldsymbol: alpha(null, 0x1D400, 0x1D41A, 0x1D7CE),
    bm: alpha(null, 0x1D400, 0x1D41A, 0x1D7CE)
  };
  const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
    "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", "n": "ⁿ", "i": "ⁱ", "T": "ᵀ", "*": "*", "′": "′", "'": "′" };
  const VULGAR = { "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾", "1/5": "⅕", "2/5": "⅖", "3/5": "⅗",
    "4/5": "⅘", "1/6": "⅙", "5/6": "⅚", "1/7": "⅐", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞", "1/9": "⅑", "1/10": "⅒" };
  const ACCENTS = { hat: "\u0302", widehat: "\u0302", tilde: "\u0303", widetilde: "\u0303", bar: "\u0304", dot: "\u0307",
    ddot: "\u0308", dddot: "\u20DB", vec: "\u20D7", check: "\u030C", breve: "\u0306", acute: "\u0301", grave: "\u0300", mathring: "\u030A" };
  const ACCENT_CMDS = Object.keys(ACCENTS).concat(["overline", "underline"]);

  // Commands KaTeX does not support (or that are document-level), with replacements where safe.
  const KATEX_REPLACE = {
    dfrac: "\\frac", tfrac: "\\frac", cfrac: "\\frac", dbinom: "\\binom", tbinom: "\\binom",
    boldsymbol: "\\boldsymbol", bm: "\\boldsymbol", over: null, textnormal: "\\text", mbox: "\\text", hbox: "\\text",
    ddot: "\\ddot", ddots: "\\ddots", leqslant: "\\leqslant", geqslant: "\\geqslant",
    substack: null, xrightarrow: "\\xrightarrow", xleftarrow: "\\xleftarrow", mathds: "\\mathbb", nicefrac: null
  };

  // ------------------------------------------------------------------
  // LaTeX tokenizer + parser
  // ------------------------------------------------------------------
  function tokenize(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === "%") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === "\\") {
        const n = src[i + 1];
        if (n === undefined) { toks.push({ t: "cmd", v: "backslash" }); i++; continue; }
        if (/[a-zA-Z]/.test(n)) {
          let j = i + 1;
          while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
          toks.push({ t: "cmd", v: src.slice(i + 1, j) });
          i = j;
        } else if (n === "\\") { toks.push({ t: "newline" }); i += 2; }
        else { toks.push({ t: "cmd", v: n }); i += 2; }
        continue;
      }
      if (c === "{") { toks.push({ t: "open" }); i++; continue; }
      if (c === "}") { toks.push({ t: "close" }); i++; continue; }
      if (c === "^" || c === "_") { toks.push({ t: c }); i++; continue; }
      if (c === "&") { toks.push({ t: "amp" }); i++; continue; }
      toks.push({ t: "char", v: c }); i++;
    }
    return toks;
  }

  const ONE_ARG = new Set(["mathcal", "mathscr", "mathbb", "mathfrak", "mathbf", "boldsymbol", "bm", "mathrm", "mathit",
    "mathsf", "mathtt", "text", "textrm", "textbf", "textit", "textsf", "texttt", "textnormal", "mbox", "operatorname",
    "hat", "widehat", "tilde", "widetilde", "bar", "overline", "underline", "vec", "dot", "ddot", "dddot", "check",
    "breve", "acute", "grave", "mathring", "overrightarrow", "overleftarrow", "phantom", "boxed", "cancel"]);
  const TWO_ARG = new Set(["frac", "dfrac", "tfrac", "cfrac", "binom", "dbinom", "overset", "underset", "stackrel"]);
  const TEXT_CMDS = new Set(["text", "textrm", "textbf", "textit", "textsf", "texttt", "textnormal", "mbox"]);
  const FONT_CMDS = new Set(["mathrm", "mathit", "mathsf", "mathtt", "mathcal", "mathscr", "mathbb", "mathfrak", "mathbf",
    "boldsymbol", "bm", "rm", "bf", "it", "cal"]);
  const DECL_FONTS = { rm: "mathrm", bf: "mathbf", it: "mathit", cal: "mathcal" };

  function Parser(toks) { this.toks = toks; this.i = 0; this.warnings = []; }
  Parser.prototype.peek = function (k) { return this.toks[this.i + (k || 0)]; };
  Parser.prototype.next = function () { return this.toks[this.i++]; };

  // Parse a list of nodes until a stop condition
  Parser.prototype.parseList = function (stopFn) {
    const nodes = [];
    while (this.i < this.toks.length) {
      const tk = this.peek();
      if (stopFn && stopFn(tk)) break;
      if (tk.t === "close") { this.next(); this.warnings.push("Ignored an unmatched '}'."); continue; }
      const atom = this.parseAtom();
      if (atom) nodes.push(atom);
    }
    return attachScripts(this, nodes);
  };

  // After building a list, scripts (^ _) are attached to the preceding atom.
  function attachScripts(p, nodes) {
    // scripts are represented as marker nodes during parseAtom; fold them here
    const out = [];
    // index of the node in `nodes` that produced each out entry
    const srcIdx = [];
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      if (n.type === "scriptmark") {
        const prevIsAdjacent = out.length && nodes[srcIdx[srcIdx.length - 1]] &&
          (srcIdx[srcIdx.length - 1] === ni - 1);
        const last = out[out.length - 1];
        if (prevIsAdjacent && last && last.type === "scripts" && !last[n.kind] && !(n.kind === "sup" && last.primes)) {
          last[n.kind] = n.arg;
          srcIdx[srcIdx.length - 1] = ni;
          continue;
        }
        let base = out.pop();
        srcIdx.pop();
        if (!base) base = { type: "empty" };
        const node = { type: "scripts", base: base, sub: null, sup: null, primes: n.primes || 0 };
        node[n.kind] = n.arg;
        out.push(node);
        srcIdx.push(ni);
      } else if (n.type === "primemark") {
        const base = out.length ? out[out.length - 1] : null;
        if (base && base.type === "scripts") { base.primes += n.count; srcIdx[srcIdx.length - 1] = ni; }
        else { if (base) { out.pop(); srcIdx.pop(); } out.push({ type: "scripts", base: base || { type: "empty" }, sub: null, sup: null, primes: n.count }); srcIdx.push(ni); }
      } else { out.push(n); srcIdx.push(ni); }
    }
    // merge consecutive script nodes on same base: a_i^2 produces two script nodes? No: second marker sees scripts node as base.
    return out;
  }

  Parser.prototype.parseGroup = function () {
    // assumes next is '{'
    this.next();
    const body = this.parseList(tk => tk.t === "close");
    if (this.peek() && this.peek().t === "close") this.next();
    else this.warnings.push("A '{' was never closed.");
    return { type: "group", body: body };
  };

  Parser.prototype.parseArg = function () {
    // TeX argument: a group, or a single token
    const tk = this.peek();
    if (!tk) return { type: "empty" };
    if (tk.t === "open") return this.parseGroup();
    if (tk.t === "^" || tk.t === "_") { this.warnings.push("Unexpected " + tk.t + "."); this.next(); return { type: "empty" }; }
    const atom = this.parseAtom(true);
    // include scripts attached directly to the argument? \frac12^2 -> (1/2)^2, so no.
    return atom || { type: "empty" };
  };

  Parser.prototype.readRawGroup = function () {
    // read raw text inside braces (for \text, environments names)
    const tk = this.peek();
    if (!tk) return "";
    if (tk.t !== "open") { this.next(); return tk.v || ""; }
    this.next();
    let depth = 1, s = "";
    while (this.i < this.toks.length) {
      const t = this.next();
      if (t.t === "open") { depth++; s += "{"; }
      else if (t.t === "close") { depth--; if (depth === 0) break; s += "}"; }
      else if (t.t === "cmd") s += "\\" + t.v + " ";
      else if (t.t === "char") s += t.v;
      else if (t.t === "^") s += "^";
      else if (t.t === "_") s += "_";
      else if (t.t === "amp") s += "&";
      else if (t.t === "newline") s += "\\\\";
    }
    return s;
  };

  Parser.prototype.readEnvName = function () {
    return this.readRawGroup().trim();
  };

  Parser.prototype.readDelim = function () {
    const tk = this.next();
    if (!tk) return ".";
    if (tk.t === "cmd") return "\\" + tk.v;
    if (tk.t === "char") return tk.v;
    if (tk.t === "open") return ".";
    return tk.v || ".";
  };

  Parser.prototype.parseAtom = function (noScripts) {
    const tk = this.next();
    if (!tk) return null;
    let node = null;
    switch (tk.t) {
      case "open": {
        this.i--;
        node = this.parseGroup();
        break;
      }
      case "char": {
        if (tk.v === "'") {
          // prime: attach to previous atom; emit marker
          let count = 1;
          while (this.peek() && this.peek().t === "char" && this.peek().v === "'") { this.next(); count++; }
          return { type: "primemark", count: count };
        }
        node = { type: "char", v: tk.v };
        break;
      }
      case "^":
      case "_": {
        const arg = this.parseArg();
        return { type: "scriptmark", kind: tk.t === "^" ? "sup" : "sub", arg: arg };
      }
      case "amp": node = { type: "char", v: "&" }; break;
      case "newline": node = { type: "newline" }; break;
      case "cmd": {
        const name = tk.v;
        if (name === "left" || name === "bigl" || name === "Bigl" || name === "biggl" || name === "Biggl" || name === "big" || name === "Big" || name === "bigg" || name === "Bigg") {
          if (name === "left") {
            const open = this.readDelim();
            const body = this.parseLeftBody();
            node = { type: "leftright", open: open, close: body.close, body: body.body, leftCmd: true };
            break;
          }
          const d = this.readDelim();
          node = { type: "delim", v: d, cmd: name };   // v1.4.5: remember \bigl, \Biggl ... so it is written back as itself
          break;
        }
        if (name === "bigr" || name === "Bigr" || name === "biggr" || name === "Biggr") {
          node = { type: "delim", v: this.readDelim(), cmd: name }; break;
        }
        if (name === "right") { node = { type: "delim", v: this.readDelim(), cmd: "right" }; break; }
        if (name === "middle") { node = { type: "delim", v: this.readDelim(), cmd: "middle" }; break; }
        if (name === "begin") {
          node = this.parseEnv(); break;
        }
        if (name === "end") { this.readEnvName(); node = { type: "empty" }; break; }
        if (name === "sqrt") {
          let index = null;
          if (this.peek() && this.peek().t === "char" && this.peek().v === "[") {
            this.next();
            index = this.parseList(t => t.t === "char" && t.v === "]");
            if (this.peek()) this.next();
          }
          node = { type: "sqrt", index: index, arg: this.parseArg() };
          break;
        }
        if (TWO_ARG.has(name)) {
          const a = this.parseArg(), b = this.parseArg();
          node = { type: "cmd2", name: name, a: a, b: b };
          break;
        }
        if (TEXT_CMDS.has(name)) {
          node = { type: "text", name: name, text: this.readTextArg() };
          break;
        }
        if (ONE_ARG.has(name)) {
          node = { type: "cmd1", name: name, arg: this.parseArg() };
          break;
        }
        if (DECL_FONTS[name]) {
          // {\rm x} style declaration: applies to rest of group; approximate by wrapping next arg
          node = { type: "decl", name: DECL_FONTS[name] };
          break;
        }
        if (name === "frac" ) { break; }
        if (["displaystyle", "textstyle", "scriptstyle", "limits", "nolimits", "nonumber", "notag", ",", ";", ":", "!", " ", "quad", "qquad", "enspace", "thinspace"].includes(name)) {
          if (["quad", "qquad", " ", ",", ";", "enspace"].includes(name)) { node = { type: "space", name: name }; break; }
          node = { type: "empty" }; break;
        }
        if (name === "overset" || name === "stackrel") break;
        node = { type: "sym", name: name };
        break;
      }
      default: node = { type: "empty" };
    }
    return node;
  };

  Parser.prototype.readTextArg = function () {
    const tk = this.peek();
    if (!tk) return "";
    if (tk.t !== "open") { this.next(); return tk.v || ""; }
    const openSp = tk.sp;
    this.next();
    let depth = 1, s = openSp ? " " : "";
    // Need original spacing for text. Tokens lost spaces, so text with spaces is reconstructed with single spaces is impossible.
    // We stored no spaces; handle by reading from source instead (see parseLatex which pre-marks). Fallback: join.
    while (this.i < this.toks.length) {
      const t = this.next();
      if (t.t === "open") { depth++; s += "{"; }
      else if (t.t === "close") { depth--; if (depth === 0) break; s += "}"; }
      else if (t.t === "cmd") s += (t.v === " " ? " " : "\\" + t.v);
      else if (t.t === "char") s += t.v;
      else if (t.t === "^") s += "^";
      else if (t.t === "_") s += "_";
      else if (t.t === "amp") s += "&";
      if (t.sp && depth > 0) s += " ";
    }
    return s;
  };

  Parser.prototype.parseLeftBody = function () {
    const body = [];
    let close = ".";
    while (this.i < this.toks.length) {
      const tk = this.peek();
      if (tk.t === "cmd" && tk.v === "right") {
        this.next();
        close = this.readDelim();
        const b = attachScripts(this, body);
        return { body: b, close: close };
      }
      if (tk.t === "close") { this.warnings.push("\\left without matching \\right."); break; }
      const atom = this.parseAtom();
      if (atom) body.push(atom);
    }
    return { body: attachScripts(this, body), close: close };
  };

  Parser.prototype.parseEnv = function () {
    const name = this.readEnvName();
    // v1.5.1: array/tabular take a column spec {cc}; it used to be read as content ("{cc}" -> "cc")
    if (/^(array|tabular\*?)$/.test(name)) {
      let k = this.i;
      while (this.toks[k] && this.toks[k].t === "open") {
        let depth = 0, j = k;
        for (; j < this.toks.length; j++) {
          if (this.toks[j].t === "open") depth++;
          else if (this.toks[j].t === "close") { depth--; if (depth === 0) break; }
        }
        if (j >= this.toks.length) break;
        const spec = this.toks.slice(k + 1, j);
        if (depth === 0 && spec.length && spec.every(t => t.t === "char" && /[lcr|:@!<>{}pbm.]/.test(t.v) || t.t === "open" || t.t === "close")) { this.i = j + 1; k = this.i; continue; }
        break;
      }
    }
    const rows = [[[]]];
    while (this.i < this.toks.length) {
      const tk = this.peek();
      if (tk.t === "cmd" && tk.v === "end") { this.next(); this.readEnvName(); break; }
      if (tk.t === "amp") { this.next(); rows[rows.length - 1].push([]); continue; }
      if (tk.t === "newline") {
        this.next();
        let gap = null;
        if (this.peek() && this.peek().t === "char" && this.peek().v === "*") this.next();
        if (this.peek() && this.peek().t === "char" && this.peek().v === "[") {
          this.next();
          let g = "";
          while (this.peek() && !(this.peek().t === "char" && this.peek().v === "]")) {
            const t = this.next();
            g += t.t === "char" ? t.v : t.t === "cmd" ? "\\" + t.v : "";
          }
          if (this.peek()) this.next();
          gap = g.trim() || null;
        }
        rows.push([[]]);
        if (gap) rows[rows.length - 1].gap = gap;
        continue;
      }
      if (tk.t === "close") { this.next(); continue; }
      const atom = this.parseAtom();
      if (atom) rows[rows.length - 1][rows[rows.length - 1].length - 1].push(atom);
    }
    for (const r of rows) for (let c = 0; c < r.length; c++) r[c] = attachScripts(this, r[c]);
    return { type: "env", name: name, rows: rows };
  };

  // Keep spaces in \text{...}: mark tokens that were followed by whitespace.
  function tokenizeKeepTextSpaces(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      const startLen = toks.length;
      if (c === "%") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (/\s/.test(c)) {
        let j = i; while (j < src.length && /\s/.test(src[j])) j++;
        if (toks.length) toks[toks.length - 1].sp = true;
        i = j; continue;
      }
      if (c === "\\") {
        const n = src[i + 1];
        if (n === undefined) { toks.push({ t: "cmd", v: "backslash" }); i++; continue; }
        if (/[a-zA-Z]/.test(n)) {
          let j = i + 1;
          while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
          toks.push({ t: "cmd", v: src.slice(i + 1, j) });
          i = j;
        } else if (n === "\\") { toks.push({ t: "newline" }); i += 2; }
        else { toks.push({ t: "cmd", v: n }); i += 2; }
        continue;
      }
      if (c === "{") { toks.push({ t: "open" }); i++; continue; }
      if (c === "}") { toks.push({ t: "close" }); i++; continue; }
      if (c === "^" || c === "_") { toks.push({ t: c }); i++; continue; }
      if (c === "&") { toks.push({ t: "amp" }); i++; continue; }
      toks.push({ t: "char", v: c }); i++;
    }
    return toks;
  }

  function stripWrappers(src) {
    let s = src.trim();
    let changed = true;
    while (changed) {
      changed = false;
      const pairs = [["$$", "$$"], ["$", "$"], ["\\[", "\\]"], ["\\(", "\\)"], ["\\begin{equation}", "\\end{equation}"],
        ["\\begin{equation*}", "\\end{equation*}"], ["\\begin{displaymath}", "\\end{displaymath}"]];
      for (const [a, b] of pairs) {
        if (s.startsWith(a) && s.endsWith(b) && s.length >= a.length + b.length) {
          const inner = s.slice(a.length, s.length - b.length);
          if (a === "$" && inner.includes("$")) continue;
          s = inner.trim(); changed = true;
        }
      }
    }
    return s;
  }

  function parseLatex(src) {
    const s = stripWrappers(String(src || ""));
    const p = new Parser(tokenizeKeepTextSpaces(s));
    const body = p.parseList(null);
    return { type: "root", body: fixDecls(body), warnings: p.warnings };
  }

  // {\rm x y} declarations: wrap following siblings in group? Simplify: convert decl to cmd1 on next node.
  function fixDecls(list) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n.type === "decl") {
        const rest = list.slice(i + 1).map(fixNode);
        return out.concat([{ type: "cmd1", name: n.name, arg: { type: "group", body: rest } }]);
      }
      out.push(fixNode(n));
    }
    return out;
  }
  function fixNode(n) {
    if (!n || typeof n !== "object") return n;
    const c = Object.assign({}, n);
    for (const k of ["body", "base"]) if (Array.isArray(c[k]) && k === "body") c[k] = fixDecls(c[k]);
    if (c.base && !Array.isArray(c.base)) c.base = fixNode(c.base);
    for (const k of ["arg", "a", "b", "sub", "sup"]) if (c[k]) c[k] = Array.isArray(c[k]) ? fixDecls(c[k]) : fixNode(c[k]);
    if (c.index) c.index = fixDecls(c.index);
    if (c.rows) c.rows = c.rows.map(r => { const t = r.map(cell => fixDecls(cell)); if (r.gap) t.gap = r.gap; return t; });
    return c;
  }

  // ------------------------------------------------------------------
  // Helpers on nodes
  // ------------------------------------------------------------------
  function bodyOf(n) {
    if (!n) return [];
    if (n.type === "group" || n.type === "root") return n.body;
    return [n];
  }
  function isSingleAtom(list) { return list.length === 1; }
  function delimChar(d) {
    if (d === ".") return "";
    if (d.startsWith("\\")) {
      const nm = d.slice(1);
      if (SYMBOLS[nm] !== undefined) return SYMBOLS[nm];
      if (nm === "{") return "{";
      if (nm === "}") return "}";
      return nm;
    }
    return d;
  }

  // ------------------------------------------------------------------
  // Tidy LaTeX (for KaTeX output)
  // ------------------------------------------------------------------
  const SYMBOL_CMDS = new Set(Object.keys(GREEK).concat(["partial", "nabla", "infty", "hbar", "ell"]));

  function tidyList(list, ctx) {
    let out = "";
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      let s = tidyNode(n);
      // spacing: separate commands from following letters: \alpha x ok; \rho_C ok
      if (out && needsSep(out, s)) out += " ";
      if (/[_^](?:\\[a-zA-Z]+|[A-Za-z0-9])$/.test(s) && /^[A-Za-z\\\\]/.test(nextStart(list[i + 1])) && !/^\\\\(?:right|left)/.test(nextStart(list[i + 1]))) s += " ";
      out += s;
    }
    return out;
  }
  function nextStart(n) { return n ? tidyNode(n) : ""; }
  function needsSep(prev, next) {
    if (!next) return false;
    const m = /\\([a-zA-Z]+)$/.exec(prev);
    if (m && /^[a-zA-Z]/.test(next)) return true;
    return false;
  }

  function tidyNode(n) {
    switch (n.type) {
      case "empty": return "";
      case "char": return n.v === "-" ? "-" : n.v;
      case "space": return "\\" + n.name + " ";
      case "newline": return "\\\\ ";
      case "sym": return "\\" + n.name + (n.name.length === 1 && /[a-zA-Z]/.test(n.name) ? " " : "");
      // v1.4.5: \bigl(, \Biggr] ... used to be written as \middle( / \middle], which Temml and KaTeX reject
      // outside \left...\right, so the MathML panel came back empty. Write the original command instead.
      case "delim": {
        const dc = n.cmd || "middle";
        return "\\" + dc + (n.v.length > 1 || dc.length > 1 ? " " : "") + n.v + (n.v.length > 1 ? " " : "");
      }
      case "text": return "\\" + n.name + "{" + n.text + "}";
      case "group": {
        const inner = tidyList(n.body);
        return "{" + inner + "}";
      }
      case "cmd1": {
        let name = n.name;
        let arg = n.arg;
        // \mathrm{\nabla } -> \nabla ; \mathrm{\Omega} stays? \Omega is a symbol too but \mathrm{\Omega} renders upright, same as \Omega. Drop for symbol commands.
        if (FONT_CMDS.has(name)) {
          const b = bodyOf(arg);
          if (b.length === 1 && b[0].type === "sym" && SYMBOL_CMDS.has(b[0].name) && name !== "mathbb" ) {
            return tidyNode(b[0]);
          }
        }
        return "\\" + name + tidyArg(arg);
      }
      case "cmd2": return "\\" + n.name + tidyArg(n.a) + tidyArg(n.b);
      case "sqrt": return "\\sqrt" + (n.index ? "[" + tidyList(n.index) + "]" : "") + tidyArg(n.arg);
      case "leftright": {
        const inner = tidyList(n.body);
        return "\\left" + delimSrc(n.open) + (n.open.length > 1 ? " " : "") + inner + "\\right" + delimSrc(n.close);
      }
      case "env": return tidyEnv(n, mathmlMode);
      case "scripts": return tidyScripts(n);
      default: return "";
    }
  }
  function delimSrc(d) { return d; }
  // ---- environment normalisation (editor-generated matrices used as aligned equations, spacer rows) ----
  function cellIsBlank(cell) {
    return cell.every(n => n.type === "space" || n.type === "empty" || n.type === "newline" ||
      (n.type === "group" && cellIsBlank(n.body)) || (n.type === "cmd1" && /^(phantom|hspace|vphantom)$/.test(n.name)));
  }
  function trimBlank(cell) {
    let c = cell.slice();
    while (c.length && (c[0].type === "space" || c[0].type === "empty")) c.shift();
    while (c.length && (c[c.length - 1].type === "space" || c[c.length - 1].type === "empty")) c.pop();
    return c;
  }
  function startsWithRelation(cell) {
    const c = trimBlank(cell);
    if (!c.length) return false;
    const n = c[0];
    if (n.type === "char" && "=<>".includes(n.v)) return true;
    if (n.type === "sym" && /^(leq|geq|le|ge|approx|equiv|sim|simeq|propto|neq|ne|cong|to|rightarrow|Rightarrow|Leftrightarrow|equiv)$/.test(n.name)) return true;
    return false;
  }
  function normalizeEnvs(list) {
    return list.map(n => {
      if (!n || typeof n !== "object") return n;
      const c = Object.assign({}, n);
      if (Array.isArray(c.body)) c.body = normalizeEnvs(c.body);
      if (c.base && !Array.isArray(c.base)) { const b = normalizeEnvs([c.base])[0]; c.base = b; }
      for (const k of ["arg", "a", "b", "sub", "sup"]) {
        if (!c[k]) continue;
        if (Array.isArray(c[k])) c[k] = normalizeEnvs(c[k]);
        else c[k] = normalizeEnvs([c[k]])[0];
      }
      if (c.index) c.index = normalizeEnvs(c.index);
      if (c.rows) {
        c.rows = c.rows.map(r => { const t = r.map(cell => normalizeEnvs(cell)); if (r.gap) t.gap = r.gap; return t; });
        if (/^(matrix|smallmatrix|array|aligned|align\*?|alignat\*?|gather\*?|split|cases|dcases)$/.test(c.name)) {
          const hadSpacers = c.rows.some(r => r.every(cellIsBlank));
          let rows = c.rows.map(r => { const t = r.map(trimBlank); t.blank = r.every(cellIsBlank); if (r.gap) t.gap = r.gap; return t; });
          while (rows.length && rows[0].blank) rows.shift();
          while (rows.length && rows[rows.length - 1].blank) rows.pop();
          const live = rows.filter(r => !r.blank);
          const equationLike = /^(aligned|align\*?|alignat\*?|gather\*?|split)$/.test(c.name) ||
            (/^(matrix|smallmatrix|array)$/.test(c.name) && live.length > 0 && live.every(r => r.length === 2) && live.some(r => startsWithRelation(r[1])));
          const keepSpacers = equationLike || /^(matrix|smallmatrix|[pbBvV]matrix|array)$/.test(c.name);
          if (keepSpacers) {
            // blank spacer rows are intentional vertical space: attach them to the previous kept row
            const kept = [];
            for (const r of rows) {
              if (r.gap) { const prev = kept[kept.length - 1]; if (prev) prev.gap = prev.gap ? (prev.gap + " + " + r.gap) : r.gap; }
              delete r.gap;
              if (r.blank) { const prev = kept[kept.length - 1]; if (prev) prev.spacers = (prev.spacers || 0) + 1; continue; }
              kept.push(r);
            }
            rows = kept;
          } else {
            rows = live;
          }
          if (/^(matrix|smallmatrix|array)$/.test(c.name) && rows.length && rows.every(r => r.length === 2) &&
              rows.some(r => startsWithRelation(r[1])) && (hadSpacers || rows.length > 1)) {
            c.name = "aligned"; c.alignedFrom = true;
          }
          for (const r of rows) delete r.blank;
          c.rows = rows;
        }
      }
      return c;
    });
  }

  function fmtEm(x) { return (Math.round(x * 100) / 100) + "em"; }
  function rowBreak(row, forMathML) {
    const n = row.spacers || 0;
    if (forMathML) {
      // Temml drops \\[..] spacing, so write empty spacer rows instead (most compatible, incl. Word)
      let k = n;
      if (row.gap && !n) k = 1;
      return " \\\\ " + (k ? Array(k).fill("&").join(" \\\\ ") + " \\\\ " : "");
    }
    if (n) {
      const extra = "\\\\[" + fmtEm(Math.min(6, 1.5 * n)) + "]";
      return row.gap ? " \\\\[" + row.gap + "] " + extra + " " : " " + extra + " ";
    }
    if (row.gap) return " \\\\[" + row.gap + "] ";
    return " \\\\ ";
  }
  let mathmlMode = false;
  function tidyEnv(n, forMathML) {
    let rows = "";
    n.rows.forEach((r, i) => {
      rows += r.map(cell => tidyList(cell)).join(" & ");
      if (i < n.rows.length - 1) rows += rowBreak(r, forMathML);
    });
    return "\\begin{" + n.name + "} " + rows + " \\end{" + n.name + "}";
  }
  // Argument: always braced in tidy output (clear and safe), but unwrap redundant nested braces.
  function tidyArg(arg) {
    let b = bodyOf(arg);
    while (b.length === 1 && b[0].type === "group") b = b[0].body;
    return "{" + tidyList(b) + "}";
  }

  function tidyScripts(n) {
    let base = n.base;
    let baseStr;
    let leftRight = false;
    if (base.type === "group") {
      let b = base.body;
      // unwrap nested groups
      while (b.length === 1 && b[0].type === "group" && !hasScriptsAfter()) b = b[0].body;
      if (b.length === 1 && !(b[0].type === "scripts")) {
        baseStr = tidyNode(b[0]);
        leftRight = b[0].type === "leftright";
      } else if (isLeftRightSeq(b)) {
        baseStr = tidyList(b);
      } else {
        baseStr = "{" + tidyList(b) + "}";
      }
    } else if (base.type === "scripts") {
      baseStr = tidyNode(base);
    } else {
      baseStr = tidyNode(base);
    }
    let s = baseStr;
    const sub = n.sub, sup = n.sup;
    let supOut = "";
    if (sup || n.primes) {
      let supStr = sup ? tidyScriptInner(sup) : "";
      if (n.primes) supStr = "\\prime ".repeat(n.primes).trim() + (supStr ? " " + supStr : "");
      supOut = "^" + (needsScriptBraces(sup, n.primes) || /^\\[dt]?frac/.test(supStr) || /^\\binom/.test(supStr) ? "{" + supStr + "}" : supStr);
    }
    if (sub && supOut) { const numericSup = /^\^[{]?[0-9]/.test(supOut) || n.primes; const big = /^\\(int|iint|iiint|oint|sum|prod|bigcup|bigcap|coprod|lim)/.test(baseStr); if (numericSup || big) s += "_" + tidyScript(sub) + supOut; else s += supOut + (tidyScript(sub).replace(/[{}\\s]/g, "").length < 2 ? "_" : "{}_") + tidyScript(sub); }
    else {
      if (sub) s += "_" + tidyScript(sub);
      s += supOut;
    }
    return s;
  }
  function hasScriptsAfter() { return false; }
  function isLeftRightSeq(b) {
    return b.length > 0 && b[0].type === "leftright" && b.length === 1;
  }
  function tidyScriptInner(arg) {
    let b = bodyOf(arg);
    while (b.length === 1 && b[0].type === "group") b = b[0].body;
    return tidyList(b);
  }
  function needsScriptBraces(arg, primes) {
    if (!arg) return primes > 1;
    let b = bodyOf(arg);
    while (b.length === 1 && b[0].type === "group") b = b[0].body;
    if (primes) return true;
    if (b.length === 1 && b[0].type === "scripts") return true;
    return b.length !== 1;
  }
  function tidyScript(arg) {
    const inner = tidyScriptInner(arg);
    return needsScriptBraces(arg, 0) ? "{" + inner + "}" : inner;
  }

  // Post-process: unwrap groups that are not needed.
  function unwrapGroups(list, isScriptBaseContext) {
    // handled in tidyScripts for script bases; for plain groups: {x} -> x if single atom and not preceded/followed by scripts? A plain group not used as a script base can be unwrapped safely.
  }

  function tidyTop(list) {
    // unwrap plain groups at list level (not script bases; script bases are inside scripts nodes)
    const out = [];
    for (const n of list) {
      if (n.type === "group") {
        const inner = tidyTop(n.body);
        out.push.apply(out, inner);
      } else out.push(tidyNodeDeep(n));
    }
    return out;
  }
  function tidyNodeDeep(n) {
    const c = Object.assign({}, n);
    if (c.body && c.type === "leftright") c.body = tidyTop(c.body);
    if (c.body && c.type === "group") c.body = tidyTop(c.body);
    for (const k of ["arg", "a", "b", "sub", "sup"]) if (c[k]) {
      if (Array.isArray(c[k])) c[k] = tidyTop(c[k]);
      else if (c[k].type === "group") c[k] = { type: "group", body: tidyTop(c[k].body) };
      else c[k] = tidyNodeDeep(c[k]);
    }
    if (c.base && !Array.isArray(c.base)) {
      if (c.base.type === "group") c.base = { type: "group", body: tidyTop(c.base.body) };
      else c.base = tidyNodeDeep(c.base);
    }
    if (c.index) c.index = tidyTop(c.index);
    if (c.rows) { const nr = c.rows.map(r => { const t = r.map(cell => tidyTop(cell)); if (r.spacers) t.spacers = r.spacers; if (r.gap) t.gap = r.gap; return t; }); if (c.rows.spacers) nr.spacers = c.rows.spacers; c.rows = nr; }
    return c;
  }

  function tidyLatex(ast) {
    let s = tidyList(tidyTop(normalizeEnvs(ast.body)));
    s = s.replace(/\s+/g, " ").trim();
    // normalize spaces around commas: (\sigma ,\Omega ) -> keep as is? Editors put spaces; commas spacing is irrelevant. Tidy lightly.
    s = s.replace(/ ,/g, ",");
    s = s.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\[\s+/g, "[").replace(/\s+\]/g, "]");
    s = s.replace(/\\left([(\[]) /g, "\\left$1").replace(/ \\right([)\]])/g, "\\right$1");
    return s;
  }

  // ------------------------------------------------------------------
  // LaTeX -> Unicode
  // ------------------------------------------------------------------
  function U(warnings) { this.w = warnings; this.subTrueUsed = false; }
  function warn(ctx, msg) { if (!ctx.w.includes(msg)) ctx.w.push(msg); }

  // Classify a rendered piece for spacing decisions
  // returns {s, kind, hasSub, simple}
  function uList(list, ctx, opt) {
    opt = opt || {};
    const pieces = [];
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      const p = uNode(n, ctx, list, i);
      if (p) pieces.push(p);
    }
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].kind === "notslash") {
        let j = i + 1;
        while (j < pieces.length && (pieces[j].kind === "space" || pieces[j].s === "")) j++;
        if (j < pieces.length) { pieces[j] = Object.assign({}, pieces[j], { s: "\u0338" + pieces[j].s }); }
        pieces.splice(i, 1); i--;
      }
    }

    assignBars(pieces); markUnary(pieces);
    parenJuxtaposedFractions(pieces);

    return joinPieces(pieces, opt);
  }

  function joinPieces(pieces, opt) {
    let s = "";
    let prev = null;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (!p.s && p.kind !== "space") continue;
      if (p.kind === "space") { if (s && !s.endsWith(" ")) s += " "; prev = p; continue; }
      if (prev && s && !s.endsWith(" ") && !s.endsWith("\n")) {
        let sep = spacing(prev, p, pieces[i + 1]);
        if (!sep && (prev.trail || p.lead)) sep = " ";
        s += sep;
      }
      s += p.s;
      prev = p;
    }
    return { s: s, pieces: pieces };
  }

  function spacing(a, b, next) {
    if (a.kind === "space" || b.kind === "space") return "";
    if (b.kind === "op" && b.minus && ["open", "punct"].includes(a.kind)) return "";
    if (a.kind === "op" && a.minus && a.unary) return "";
    if (a.kind === "op" || b.kind === "op") return " ";
    if (a.kind === "punct") return b.kind === "close" ? "" : " ";
    if (a.kind === "open") return b.noPadAfterOpen ? "" : (a.pad ? " " : "");
    if (b.kind === "close") return b.pad ? " " : "";
    if (a.kind === "close" || a.kind === "open-close") {
      if (["open", "open-close"].includes(b.kind) && a.delim !== "|" && a.endDelim !== "|" && b.delim !== "|" && b.startDelim !== "|") return " ";
      if (a.kind === "open-close" && ["letter", "styled"].includes(b.kind)) return " ";
    }
    if (a.kind === "close") {
      if (b.kind === "open") return a.delim === "|" || b.delim === "|" ? "" : " ";
      if (b.hasSub && ["letter", "styled"].includes(b.kind)) return " ";
      return "";
    }
    if ((a.kind === "number" || a.kind === "frac") && b.kind === "open" && b.delim === "|") return " ";
    if (b.kind === "open") {
      if (a.kind === "func" || a.kind === "bigop") return "";
      if (a.kind === "letter" || a.kind === "styled") return "";
      if (a.kind === "number") return " ";
      return "";
    }
    if (a.kind === "bigop") return " ";
    if (a.hasSub && (b.kind === "letter" || b.kind === "styled" || b.kind === "number" || b.kind === "func")) return " ";
    if ((a.kind === "number" || a.kind === "frac") && (["letter", "styled", "open-close"].includes(b.kind) || b.kind === "open" && b.delim === "|")) return " ";
    if ((a.kind === "letter" || a.kind === "styled") && a.hasSub && b.kind === "open-close") return " ";
    if (a.kind === "open-close" && a.hasSub && ["letter", "styled"].includes(b.kind)) return " ";
    if (a.kind === "letter" && b.kind === "number" && a.plain) return "";
    return "";
  }

  function isFracPiece(p) { return p && p.kind === "frac" && !/^\(.*\)$/.test(p.s); }
  function isFactorPiece(p) { return p && ["letter", "styled", "number", "frac", "open", "open-close", "func"].includes(p.kind); }
  function parenJuxtaposedFractions(pieces) {
    const real = pieces.map((p, k) => k).filter(k => pieces[k].kind !== "space" && pieces[k].s !== "");
    const pos = new Map(real.map((k, j) => [k, j]));
    for (const k of real) {
      const p = pieces[k];
      if (!isFracPiece(p)) continue;
      const j = pos.get(k);
      const prev = j > 0 ? pieces[real[j - 1]] : null, next = j + 1 < real.length ? pieces[real[j + 1]] : null;
      // only fractions multiplied by another fraction (dx/dλ dx/dλ) need parentheses to stay unambiguous
      const prevFrac = prev && (isFracPiece(prev) || prev.wrappedFrac);
      const nextFrac = next && isFracPiece(next);
      if ((prevFrac && isFactorPiece(prev)) || nextFrac) {
        p.s = "(" + p.s + ")"; p.wrappedFrac = true;
      }
    }
    return pieces;
  }

  function uNode(n, ctx, list, i) {
    switch (n.type) {
      case "empty": return null;
      case "space": return { s: " ", kind: "space" };
      case "newline": return { s: "; ", kind: "punct" };
      case "char": return uChar(n.v, ctx, list, i);
      case "sym": return uSym(n.name, ctx);
      case "text": return { s: n.text.trim(), kind: "text", lead: /^\s/.test(n.text), trail: /\s$/.test(n.text) };
      case "group": {
        const r = uList(n.body, ctx);
        return { s: r.s, kind: groupKind(r) };
      }
      case "cmd1": return uCmd1(n, ctx);
      case "cmd2": return uCmd2(n, ctx);
      case "sqrt": {
        const inner = uList(bodyOf(n.arg), ctx).s;
        if (n.index) {
          const idx = uList(n.index, ctx).s;
          const supIdx = toSup(idx);
          return { s: (supIdx || "^(" + idx + ")") + "√" + wrapRoot(inner), kind: "letter" };
        }
        return { s: "√" + wrapRoot(inner), kind: "letter" };
      }
      case "leftright": {
        const o = delimChar(n.open), c = delimChar(n.close);
        const inner = uList(n.body, ctx);
        const complex = inner.pieces.some(p => p.kind === "op" && /[+\-−=<>≤≥±∓]/.test(p.s)) && n.body.length > 6;
        const pad = complex;
        let s = o + (pad && o ? " " : "") + inner.s + (pad && c ? " " : "") + c;
        return { s: s, kind: o ? "open-close" : "letter", openClose: true, startDelim: o, endDelim: c };
      }
      case "scripts": return uScripts(n, ctx);
      case "env": return uEnv(n, ctx);
      default: return null;
    }
  }
  function groupKind(r) {
    if (r.pieces.length === 1) return r.pieces[0].kind;
    if (r.pieces.length && r.pieces[0].kind === "open") return "open-close";
    return "letter";
  }
  function wrapRoot(inner) {
    if (/^[^\s+\-−=]+$/.test(inner) && inner.length <= 2) return inner;
    return "(" + inner + ")";
  }

  function uChar(v, ctx, list, i) {
    if (/[a-zA-Z]/.test(v)) return { s: v, kind: "letter", plain: true };
    if (/[0-9.]/.test(v)) {
      // merge digits handled by grouping consecutive digits in piece level? We'll merge here by lookahead not possible; handle in caller.
      return { s: v, kind: "number" };
    }
    if ("=<>".includes(v)) return { s: v, kind: "op" };
    if (v === "-") return { s: "−", kind: "op", minus: true };
    if (v === "+") return { s: "+", kind: "op" };
    if (v === ",") return { s: ",", kind: "punct" };
    if (v === ";") return { s: ";", kind: "punct" };
    if ("([".includes(v)) return { s: v, kind: "open", delim: v };
    if (")]".includes(v)) return { s: v, kind: "close", delim: v };
    if (v === "|") return { s: "|", kind: "bar", delim: "|" };
    if (v === "/") return { s: "/", kind: "slash" };
    if (v === "!") return { s: "!", kind: "close" };
    if (v === ":") return { s: ":", kind: "punct" };
    if (v === "*") return { s: "∗", kind: "op" };
    if (v === "&") return { s: "", kind: "align" };
    if (v === "'") return { s: "′", kind: "close" };
    return { s: v, kind: "letter" };
  }

  function uSym(name, ctx) {
    if (GREEK[name]) return { s: GREEK[name], kind: "letter" };
    if (NAMED_OPS.includes(name)) return { s: name, kind: "func", trail: true };
    if (BIGOP_CMDS.has(name) && SYMBOLS[name]) return { s: SYMBOLS[name], kind: "bigop" };
    if (SYMBOLS[name] !== undefined) {
      const s = SYMBOLS[name];
      if (BIN_REL_CMDS.has(name)) return { s: s, kind: "op" };
      if (["langle", "lceil", "lfloor", "lbrace", "{"].includes(name)) return { s: s, kind: "open", delim: s };
      if (["rangle", "rceil", "rfloor", "rbrace", "}"].includes(name)) return { s: s, kind: "close", delim: s };
      if (["ldots", "dots", "cdots"].includes(name)) return { s: s, kind: "letter" };
      return { s: s, kind: "letter" };
    }
    if (name === "setminus") return { s: "∖", kind: "op" };
    if (name === "not") return { s: "", kind: "notslash" };
    warn(ctx, "Unknown command \\" + name + " was kept as \\" + name + ".");
    return { s: "\\" + name, kind: "letter" };
  }

  function styleText(style, list, ctx) {
    const map = STYLES[style];
    let s = "";
    for (const n of list) {
      if (n.type === "char" && map && map[n.v]) s += map[n.v];
      else if (n.type === "group") s += styleText(style, n.body, ctx);
      else s += uNode(n, ctx) ? uNode(n, ctx).s : "";
    }
    return s;
  }

  function uCmd1(n, ctx) {
    const body = bodyOf(n.arg);
    if (STYLES[n.name]) return { s: styleText(n.name, body, ctx), kind: "styled" };
    if (["mathrm", "mathit", "mathsf", "mathtt", "rm", "operatorname"].includes(n.name)) {
      const r = uList(body, ctx);
      const txt = r.s;
      if (n.name === "operatorname") return { s: txt, kind: "func" };
      if (body.length > 1 || (body.length === 1 && body[0].type === "char" && /[a-zA-Z]/.test(body[0].v))) {
        const allLetters = body.every(b => b.type === "char" && /[a-zA-Z]/.test(b.v));
        return { s: txt, kind: allLetters && body.length > 1 ? "styled" : (r.pieces.length === 1 ? r.pieces[0].kind : "letter") };
      }
      return { s: txt, kind: r.pieces.length === 1 ? r.pieces[0].kind : "letter" };
    }
    if (ACCENTS[n.name]) {
      const r = uList(body, ctx).s;
      if (r.length === 1 || [...r].length <= 2) return { s: r + ACCENTS[n.name], kind: "letter" };
      return { s: r + ACCENTS[n.name], kind: "letter" };
    }
    if (n.name === "overline") return { s: uList(body, ctx).s.split("").join("\u0305"), kind: "letter" };
    if (n.name === "underline") return { s: uList(body, ctx).s.split("").join("\u0332"), kind: "letter" };
    if (n.name === "boxed") return { s: "[" + uList(body, ctx).s + "]", kind: "letter" };
    if (n.name === "phantom") return { s: "", kind: "letter" };
    const r = uList(body, ctx);
    return { s: r.s, kind: "letter" };
  }

  function isSimpleFracPart(list) {
    // simple: no fractions, envs, sums, big operators inside; and short
    for (const n of list) {
      if (n.type === "cmd2" && /frac/.test(n.name)) return false;
      if (n.type === "env") return false;
      if (n.type === "scripts" && n.base.type === "sym" && BIGOP_CMDS.has(n.base.name)) return false;
    }
    return true;
  }

  function fracPartNeedsParens(list, ctx, rendered) {
    const r = uList(list, ctx);
    if (r.pieces.some(p => p.kind === "op" || p.kind === "slash")) return true;
    return false;
  }

  function uCmd2(n, ctx) {
    const a = bodyOf(n.a), b = bodyOf(n.b);
    if (/frac/.test(n.name)) {
      const A = uList(a, ctx).s, B = uList(b, ctx).s;
      if (/^\d$/.test(A) && /^\d+$/.test(B) && VULGAR[A + "/" + B]) return { s: VULGAR[A + "/" + B], kind: "number", vulgar: true };
      if (!isSimpleFracPart(a) || !isSimpleFracPart(b)) warn(ctx, "A fraction with stacked or complex parts was written inline with '/'.");
      const pa = fracPartNeedsParens(a, ctx) || /\//.test(A);
      const pb = fracPartNeedsParens(b, ctx) || /\//.test(B);
      return { s: (pa ? "(" + A + ")" : A) + "/" + (pb ? "(" + B + ")" : B), kind: "frac" };
    }
    if (/binom/.test(n.name)) {
      return { s: "C(" + uList(a, ctx).s + ", " + uList(b, ctx).s + ")", kind: "letter" };
    }
    if (n.name === "overset" || n.name === "stackrel") return { s: uList(b, ctx).s, kind: "letter" };
    if (n.name === "underset") return { s: uList(b, ctx).s, kind: "letter" };
    return { s: uList(a, ctx).s + uList(b, ctx).s, kind: "letter" };
  }

  function toSup(s) {
    let out = "";
    for (const ch of s) {
      if (SUP[ch] === undefined) return null;
      out += SUP[ch];
    }
    return out;
  }

  function uScripts(n, ctx) {
    const basePieces = [];
    let baseNode = n.base;
    let baseList = baseNode.type === "group" ? baseNode.body : [baseNode];
    if (baseNode.type === "empty") baseList = [];
    const baseR = uList(baseList, ctx);
    let base = baseR.s;
    const baseKind = baseR.pieces.length ? (baseR.pieces.length === 1 ? baseR.pieces[0].kind : (baseR.pieces[0].kind === "open" ? "open-close" : "letter")) : "letter";
    const isBig = baseR.pieces.length === 1 && (baseR.pieces[0].kind === "bigop" || baseR.pieces[0].kind === "func" && ["lim", "max", "min", "sup", "inf"].includes(base));
    let s = base;
    let hasSub = false;
    const supFirst = n.sub && (n.sup || n.primes);
    let subStr = "";
    if (n.sub) {
      const sub = uList(bodyOf(n.sub), ctx).s;
      subStr = "_" + subToken(sub.replace(/\s*([=+\-−,])\s*/g, "$1"));
      if (!supFirst) s += subStr;
      hasSub = true;
      if (isBig && /[=+\-−,]/.test(sub) ) warn(ctx, "Limits under/over a big operator were written inline with '_' and '^'.");
      else if (isBig) warn(ctx, "Limits under/over a big operator were written inline with '_' and '^'.");
    }
    let supStr = "";
    if (n.primes) supStr += "′".repeat(n.primes);
    if (n.sup) {
      const sup = uList(bodyOf(n.sup), ctx).s;
      const uni = toSup(sup.replace(/\s+/g, ""));
      if (uni !== null) supStr += uni;
      else supStr += null;
      if (uni === null) {
        s += supStr.replace(/′+$/, m => m) && n.primes ? "" : "";
        const body = (n.primes ? "′".repeat(n.primes) : "") + sup;
        s += "^" + (/^[^\s+\-−=\/({\[\])]+$/.test(sup) && !n.primes ? sup : "(" + body.replace(/\s*([=+\-−,])\s*/g, "$1") + ")");
        if (n.primes) { /* primes included */ }
        if (supFirst) s += subStr;
        const r2 = { s: s, kind: baseKind, hasSub: hasSub };
        if (baseKind === "open-close" && baseR.pieces.length) { r2.startDelim = baseR.pieces[0].startDelim || baseR.pieces[0].delim; r2.endDelim = baseR.pieces[baseR.pieces.length - 1].endDelim || baseR.pieces[baseR.pieces.length - 1].delim; }
        return r2;
      }
    }
    if (supStr) s += supStr;
    if (supFirst) s += subStr;
    if (base === "|" || base === "‖") {
      return { s: s, kind: "bar", delim: "|", hasSub: hasSub };
    }
    const res = { s: s, kind: baseKind, hasSub: hasSub };
    if (baseKind === "open-close" && baseR.pieces.length) { res.startDelim = baseR.pieces[0].startDelim || baseR.pieces[0].delim; res.endDelim = baseR.pieces[baseR.pieces.length - 1].endDelim || baseR.pieces[baseR.pieces.length - 1].delim; }
    if (baseR.pieces.length === 1 && baseR.pieces[0].kind === "number") res.kind = "number";
    return res;
  }
  function subToken(sub) {
    if (/^[\p{L}\p{N}]+$/u.test(sub)) return sub;
    return "(" + sub + ")";
  }

  function uEnv(n, ctx) {
    const rows = n.rows.filter(r => !r.every(cellIsBlank));
    const txt = rows.map(r => r.map(cell => uList(cell, ctx).s.trim()).filter(x => x !== "").join(", ")).join("; ");
    if (/matrix|array/.test(n.name)) {
      warn(ctx, "A matrix/array was flattened to rows separated by ';' and columns by ','.");
      const wrap = { pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], matrix: ["(", ")"], smallmatrix: ["(", ")"], array: ["[", "]"] };
      const w = wrap[n.name] || ["[", "]"];
      return { s: w[0] + txt + w[1], kind: "open-close" };
    }
    if (/cases/.test(n.name)) {
      warn(ctx, "A cases block was flattened to one line.");
      return { s: "{ " + txt, kind: "letter" };
    }
    if (/align|gather|equation|split|multline/.test(n.name)) {
      if (rows.length > 1) warn(ctx, "Multiple equation lines were written on separate lines.");
      const lines = rows.map(r => r.map(cell => uList(cell, ctx).s.trim()).filter(x => x !== "").join(" "));
      // keep vertical gaps: one blank line per spacer row, or one blank line for explicit \\[..] spacing
      let out = "";
      rows.forEach((r, i) => {
        out += lines[i];
        if (i < rows.length - 1) {
          const blanks = r.spacers || (r.gap ? 1 : 0);
          out += "\n" + "\n".repeat(blanks);
        }
      });
      return { s: out, kind: "letter", multiline: true };
    }
    if (/cases/.test(n.name)) { /* unreachable */ }
    return { s: txt, kind: "letter" };
  }

  // Merge consecutive digit pieces into numbers
  function mergeDigits(list) {
    const out = [];
    for (const n of list) {
      const last = out[out.length - 1];
      if (n.type === "char" && /[0-9.]/.test(n.v) && last && last.type === "number") { last.v += n.v; continue; }
      if (n.type === "char" && /[0-9.]/.test(n.v)) { out.push({ type: "number", v: n.v }); continue; }
      const c = Object.assign({}, n);
      for (const k of ["body"]) if (Array.isArray(c[k])) c[k] = mergeDigits(c[k]);
      for (const k of ["arg", "a", "b", "sub", "sup"]) if (c[k]) c[k] = Array.isArray(c[k]) ? mergeDigits(c[k]) : (c[k].type === "group" ? { type: "group", body: mergeDigits(c[k].body) } : c[k]);
      if (c.base && !Array.isArray(c.base)) c.base = c.base.type === "group" ? { type: "group", body: mergeDigits(c.base.body) } : c.base;
      if (c.index) c.index = mergeDigits(c.index);
      if (c.rows) c.rows = c.rows.map(r => { const t = r.map(cell => mergeDigits(cell)); if (r.spacers) t.spacers = r.spacers; if (r.gap) t.gap = r.gap; return t; });
      out.push(c);
    }
    return out;
  }
  // numbers in scripts: uNode needs to handle type number
  const origUNode = uNode;
  uNode = function (n, ctx, list, i) {
    if (n.type === "number") return { s: n.v, kind: "number" };
    if (n.type === "delim") { const d = delimChar(n.v); return { s: " " + d + " ", kind: "letter" }; }
    return origUNode(n, ctx, list, i);
  };

  // Absolute-value bars: pair '|' chars
  function classifyBars(list) {
    // Determine for each bar piece whether open or close by counting at this level
    return list;
  }

  function latexToUnicode(latex) {
    const ast = parseLatex(latex);
    const warnings = ast.warnings.slice();
    const ctx = { w: warnings };
    const body = mergeDigits(tidyTop(normalizeEnvs(ast.body)));
    const pieces = [];
    for (let i = 0; i < body.length; i++) {
      const p = uNode(body[i], ctx, body, i);
      if (p) pieces.push(p);
    }
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].kind === "notslash") {
        let j = i + 1;
        while (j < pieces.length && (pieces[j].kind === "space" || pieces[j].s === "")) j++;
        if (j < pieces.length) { pieces[j] = Object.assign({}, pieces[j], { s: "\u0338" + pieces[j].s }); }
        pieces.splice(i, 1); i--;
      }
    }
    assignBars(pieces);
    markUnary(pieces);
    parenJuxtaposedFractions(pieces);
    let s = joinPieces(pieces, {}).s;
    s = s.replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").trim();
    // tidy spaces just inside parentheses: "( x )" -> "(x)" except padded brackets
    s = s.replace(/\( /g, "(").replace(/ \)/g, ")");
    return { text: s, warnings: warnings };
  }

  // Bars: alternate open/close at piece level for '|' pieces
  function markUnary(pieces) {
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (p.kind === "op" && p.minus) {
        const prev = pieces[i - 1];
        p.unary = !prev || ["op", "open", "punct"].includes(prev.kind);
      }
    }
  }
  function assignBars(pieces) {
    let open = true;
    for (const p of pieces) {
      if (p.kind === "bar") { p.kind = open ? "open" : "close"; p.delim = "|"; open = !open; }
    }
  }

  // ------------------------------------------------------------------
  // Unicode -> LaTeX (heuristic)
  // ------------------------------------------------------------------
  const REV = {};
  for (const [k, v] of Object.entries(GREEK)) if (!REV[v]) REV[v] = "\\" + k;
  for (const [k, v] of Object.entries(SYMBOLS)) if (v && !REV[v] && k.length > 1) REV[v] = "\\" + k;
  REV["ϕ"] = "\\phi"; REV["φ"] = "\\varphi"; REV["ϵ"] = "\\epsilon"; REV["ε"] = "\\varepsilon";
  for (const [style, map] of Object.entries(STYLES)) {
    if (style === "mathscr" || style === "bm" || style === "boldsymbol") continue;
    for (const [k, v] of Object.entries(map)) if (!/[0-9]/.test(k) && !REV[v]) REV[v] = "\\" + style + "{" + k + "}";
  }
  const REV_SUP = {}; for (const [k, v] of Object.entries(SUP)) if (!REV_SUP[v]) REV_SUP[v] = k;
  const REV_VULGAR = {}; for (const [k, v] of Object.entries(VULGAR)) REV_VULGAR[v] = k;
  const SUB_UNI = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "₊": "+", "₋": "-", "ₐ": "a", "ₑ": "e", "ₕ": "h", "ᵢ": "i", "ⱼ": "j", "ₖ": "k", "ₗ": "l", "ₘ": "m", "ₙ": "n", "ₒ": "o", "ₚ": "p", "ᵣ": "r", "ₛ": "s", "ₜ": "t", "ᵤ": "u", "ᵥ": "v", "ₓ": "x" };

  function splitTop(str, sep) {
    const parts = []; let depth = 0, cur = "";
    for (const ch of str) {
      if ("([{".includes(ch)) depth++;
      if (")]}".includes(ch)) depth--;
      if (ch === sep && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
    }
    parts.push(cur);
    return parts;
  }
  function splitTopSemi(str) {
    const parts = []; let depth = 0, cur = "";
    for (let k = 0; k < str.length; k++) {
      const ch = str[k];
      if ("([{".includes(ch)) depth++;
      if (")]}".includes(ch)) depth--;
      if (ch === ";" && depth === 0) { parts.push(cur); cur = ""; }
      else if (ch === "\\" && str[k + 1] === "\\" && depth === 0) { parts.push(cur); cur = ""; k++; }
      else cur += ch;
    }
    parts.push(cur);
    return parts;
  }
  function matrixFromText(inner, env) {
    if (!inner.includes(";")) return null;
    const rows = splitTopSemi(inner).map(r => splitTop(r, ",").map(c => c.trim()));
    if (rows.length < 2 || !rows.some(r => r.length > 1)) return null;
    if (rows.some(r => r.some(c => c === ""))) return null;
    return "\\begin{" + env + "} " + rows.map(r => r.map(c => unicodeToLatex(c).text).join(" & ")).join(" \\\\ ") + " \\end{" + env + "}";
  }
  function preMatrix(s) {
    // flattened matrices: (a, b; c, d)  [a, b; c, d]  |a, b; c, d|   and cases: { x, ...; -x, ...
    let out = "", i = 0;
    const chars = [...s];
    while (i < chars.length) {
      const c = chars[i];
      if (c === "(" || c === "[" || c === "|") {
        // find matching close at same depth
        let depth = 0, j = i;
        for (; j < chars.length; j++) {
          if ("([|".includes(chars[j])) { if (chars[j] === "|" && depth > 0 && false) {} }
          if (chars[j] === "(" || chars[j] === "[") depth++;
          else if (chars[j] === ")" || chars[j] === "]") depth--;
          else if (chars[j] === "|") { depth += (depth === 0 ? 1 : -1); }
          if (depth === 0 && j > i) break;
        }
        if (j < chars.length && depth === 0) {
          const close = chars[j];
          const okPair = (c === "(" && close === ")") || (c === "[" && close === "]") || (c === "|" && close === "|");
          const inner = chars.slice(i + 1, j).join("");
          if (okPair && inner.includes(";")) {
            const env = c === "(" ? "pmatrix" : c === "[" ? "bmatrix" : "vmatrix";
            const m = matrixFromText(preMatrix(inner), env);
            if (m) { out += m; i = j + 1; continue; }
          }
        }
      }
      out += c; i++;
    }
    return out;
  }

  function mergeSlashes(units) {
    const merged = [];
    const isOp = t => /^[=+\-\u2212<>,;]$/.test(t.trim());
    for (let k = 0; k < units.length; k++) {
      const u = units[k];
      if (u !== "/") { merged.push(u); continue; }
      let p = merged.length - 1;
      while (p >= 0 && merged[p].trim() === "") p--;
      let q = k + 1;
      while (q < units.length && units[q].trim() === "") q++;
      if (p < 0 || q >= units.length) { merged.push(u); continue; }
      let start = p;
      const isFactor = t => {
        const x = t.trim();
        if (!x || isOp(x) || x === " " ) return false;
        if (/^[=+\-\u2212<>±∓,;:]$/.test(x)) return false;
        if (/^[)\]}|⟩]/.test(x) && !/^[(\[|]/.test(x)) return false;
        if (/^[(\[{⟨]/.test(x)) return false;
        if (/^(→|\\to|\\cdot|\\times|\\approx|\\leq?|\\geq?|\\propto|\\equiv|\\sim|≺|≻|\\prec|\\succ|\\Rightarrow|\\Leftrightarrow|\\Rightarrow)$/.test(x)) return false;
        if (/^[∫∮∬∑∏]/.test(x) || /^\\(int|oint|sum|prod|lim|max|min|sup|inf)/.test(x)) return false;
        return true;
      };
      const isClosedGroup = t => /^[(\[|⟨]/.test(t.trim()) && /[)\]|⟩]$/.test(t.trim());
      const prevU = merged[p].trim();
      {
        // extend left over juxtaposed factors, across spaces only if no operator intervenes
        let r = p;
        let seenSpace = false;
        while (r - 1 >= 0) {
          let t = r - 1;
          let hadSpace = false;
          while (t >= 0 && merged[t].trim() === "") { t--; hadSpace = true; }
          if (t < 0) break;
          const cand = merged[t];
          if (/^[(\[{⟨]/.test(cand.trim()) ) break;
          if (!isFactor(cand) && !isClosedGroup(cand)) break;
          r = t;
          seenSpace = seenSpace || hadSpace;
        }
        start = r;
        // a numerator that is just an opening? ignore
      }
      let num = joinUnits(merged.slice(start, p + 1)).trim();
      let end = q;
      while (units[end + 1] !== undefined && /^\(/.test(units[end + 1].trim())) end++;
      {
        const denFirst = units[q].trim();
        // denominator: derivative variable (∂t, dx, δC) or a number followed by a juxtaposed letter (2m, 2a)
        const deriv = /^(\\partial|d|\\delta)([\^_]\{?[0-9]+\}?)?$/.test(denFirst);
        let nx = end + 1, hadSpace = false;
        while (units[nx] !== undefined && units[nx].trim() === "") { nx++; hadSpace = true; }
        if (nx < units.length) {
          const nxt = units[nx].trim();
          if (deriv && /^[\\\p{L}]/u.test(nxt) && !/^(∂|∇)/.test(nxt) && !/^\\(partial|nabla|int)/.test(nxt)) {
            end = nx;
            while (units[end + 1] !== undefined && /^\(/.test(units[end + 1].trim())) end++;
          } else if (/^[0-9.]+$/.test(denFirst) && /^[\\\p{L}]/u.test(nxt) && !/[\^_]/.test(nxt) && !/^\\(sin|cos|tan|log|ln|exp|lim|det|max|min)\b/.test(nxt)) {
            end = nx;
          }
        }
      }
      let den = joinUnits(units.slice(q, end + 1)).trim();
      if (/^(\\partial|d|\\delta)/.test(den) && !/^(\\partial|d\b|d[\^0-9]|\\delta)/.test(num)) {
        const re = /\\partial|\\delta|(?<![A-Za-z\\])d(?![A-Za-z])/g;
        let mm, last = -1;
        while ((mm = re.exec(num))) { const pre = num.slice(0, mm.index); if ((pre.split("{").length - pre.split("}").length) === 0) last = mm.index; }
        if (last > 0) {
          const before = num.slice(0, last);
          num = num.slice(last);
          merged.splice(start, merged.length - start, before, "\\frac{" + stripOuterParens(num) + "}{" + stripOuterParens(den) + "}");
          k = end;
          continue;
        }
      }
      if (!num || !den || isOp(merged[p]) || isOp(units[q]) || /^[=+\-<>,;]/.test(num)) { merged.push(u); continue; }
      merged.splice(start, merged.length - start, "\\frac{" + stripOuterParens(num) + "}{" + stripOuterParens(den) + "}");
      k = end;
    }
    return merged;
  }
  function joinUnits(merged) {
    let res = "";
    for (const m of merged) {
      if (m.trim() === "") { if (res && !res.endsWith(" ")) res += " "; continue; }
      if (res && !res.endsWith(" ") && !/^\s*[,)\]}]/.test(m) && /\\[a-zA-Z]+$/.test(res)) res += " ";
      res += m;
    }
    return res;
  }

  const COMBINING = { "\u0302": "\\hat", "\u0303": "\\tilde", "\u0304": "\\bar", "\u0305": "\\overline", "\u0307": "\\dot",
    "\u0308": "\\ddot", "\u20D7": "\\vec", "\u030C": "\\check", "\u0306": "\\breve", "\u0301": "\\acute", "\u0300": "\\grave", "\u0332": "\\underline" };

  function unicodeToLatex(input) {
    const warnings = [];
    let s = String(input || "").normalize("NFC").trim();
    s = stripWrappers(s);
    if (/\n/.test(s)) {
      const rawLines = s.split(/\n/).map(x => x.trim());
      while (rawLines.length && rawLines[0] === "") rawLines.shift();
      while (rawLines.length && rawLines[rawLines.length - 1] === "") rawLines.pop();
      const lines = rawLines.filter(Boolean);
      const blanksBefore = [];
      { let b = 0; for (const l of rawLines) { if (l === "") b++; else { blanksBefore.push(b); b = 0; } } }
      if (lines.length > 1) {
        const parts = lines.map(l => unicodeToLatex(l).text);
        const putAmp = t => {
          let depth = 0;
          for (let k = 0; k < t.length; k++) {
            const ch = t[k];
            if (ch === "\\") { k++; continue; }
            if ("{[(".includes(ch)) depth++;
            else if ("}])".includes(ch)) depth--;
            else if (depth === 0 && "=<>".includes(ch)) return t.slice(0, k) + "&" + t.slice(k);
            else if (depth === 0 && /^\\(leq?|geq?|approx|equiv|sim|propto|neq)(?![a-zA-Z])/.test(t.slice(k))) return t.slice(0, k) + "&" + t.slice(k);
          }
          return t;
        };
        // v1.4.5: in aligned, a row without & goes in the right-aligned first column. If some rows have no
        // relation sign (a title line, a header), those rows and the equations then start at different places.
        // In that case line every row up on the left instead: drop the alignment & and start each row with &.
        const marked = parts.map(putAmp);
        const topAmp = t => { let d = 0; for (let k = 0; k < t.length; k++) { const ch = t[k]; if (ch === String.fromCharCode(92)) { k++; continue; } if ("{[(".includes(ch)) d++; else if ("}])".includes(ch)) d--; else if (ch === "&" && d === 0) return true; } return false; };
        const mixed = marked.some(t => !topAmp(t));
        const dropTopAmp = t => { let d = 0; for (let k = 0; k < t.length; k++) { const ch = t[k]; if (ch === String.fromCharCode(92)) { k++; continue; } if ("{[(".includes(ch)) d++; else if ("}])".includes(ch)) d--; else if (ch === "&" && d === 0) return t.slice(0, k) + t.slice(k + 1); } return t; };
        const finalParts = mixed ? marked.map(t => "&" + dropTopAmp(t).trim()) : marked;
        const body = finalParts.map((p, i) => p + (i < parts.length - 1 ? " " + ((blanksBefore[i + 1] || 0) > 0 ? "\\\\[" + fmtEm(1.5 * blanksBefore[i + 1]) + "]" : "\\\\") : "")).join(" ");
        const tex = "\\begin{aligned} " + body + " \\end{aligned}";
        return { text: tex, warnings: ["Several lines of Unicode were rebuilt as aligned equations."] };
      }
    }
    s = preMatrix(s);
    // cases: "{ x, if ...; -x, if ..."
    const ci = s.search(/\{\s*[^{};]*;/);
    if (ci >= 0 && !s.includes("\\begin")) {
      const inner = s.slice(ci).replace(/^\{\s*/, "").replace(/\s*\}$/, "");
      const rows = splitTopSemi(inner).map(r => splitTop(r, ",").map(c => c.trim()));
      if (rows.length > 1 && rows.every(r => r.length >= 1 && r.every(c => c))) {
        s = s.slice(0, ci) + "\\begin{cases} " + rows.map(r => r.map(c => unicodeToLatex(c).text).join(" & ")).join(" \\\\ ") + " \\end{cases}";
      }
    }
    const chars = [...s];
    let i = 0;
    const out = [];
    // We'll produce a token stream of LaTeX atoms with structure.
    function peek(k) { return chars[i + (k || 0)]; }
    function parseSeq(stopChars) {
      const units = [];
      while (i < chars.length) {
        const c = chars[i];
        if (stopChars && stopChars.includes(c)) break;
        const before = i;
        const u = parseUnit();
        if (i === before) i++;
        units.push(u);
      }
      return joinUnits(mergeSlashes(units));
    }
    function readCombining() {
      let acc = "";
      while (i < chars.length && COMBINING[chars[i]]) acc += chars[i++];
      return acc;
    }
    function symbolToTex(ch) {
      if (ch === "−") return "-";
      if (REV[ch]) return REV[ch] + " ";
      if (REV_VULGAR[ch]) { const [a, b] = REV_VULGAR[ch].split("/"); return "\\frac{" + a + "}{" + b + "}"; }
      return ch;
    }
    function parseAtomCore() {
      const c = chars[i];
      if (c === undefined) return "";
      if (/\s/.test(c)) { i++; return " "; }
      if (REV_VULGAR[c]) { i++; const [a, b] = REV_VULGAR[c].split("/"); return "\\frac{" + a + "}{" + b + "}"; }
      if (c === "\u0338") {
        i++;
        const a = parseAtomWithScripts();
        return "\\not{" + a.trim() + "}";
      }
      if (c === "√") {
        i++;
        if (peek() === "(") { i++; const inner = parseSeq([")"]); if (peek() === ")") i++; return "\\sqrt{" + inner.trim() + "}"; }
        const a = parseAtomWithScripts(); return "\\sqrt{" + a.trim() + "}";
      }
      if (c === "C" && peek(1) === "(" && !(i > 0 && /[A-Za-z]/.test(chars[i - 1]))) {
        const save = i;
        i += 2;
        const inner = parseSeq([")"]);
        if (peek() === ")") {
          i++;
          const parts = splitTop(inner, ",");
          if (parts.length === 2 && parts.every(x => x.trim())) return "\\binom{" + parts[0].trim() + "}{" + parts[1].trim() + "}";
        }
        i = save;
      }
      if ("([{".includes(c)) {
        const close = { "(": ")", "[": "]", "{": "}" }[c];
        i++;
        const inner = parseSeq([close]);
        if (peek() === close) i++;
        const o = c === "{" ? "\\{" : c, cl = close === "}" ? "\\}" : close;
        return o + inner.trim() + cl;
      }
      if (c === "|") {
        i++;
        // find matching bar
        const save = i;
        let inner = parseSeq(["|"]);
        if (peek() === "|") { i++; return "|" + inner.trim() + "|"; }
        i = save;
        return "|";
      }
      if (c === "−" || c === "-") { i++; return "-"; }
      if ("=<>+".includes(c)) { i++; return c; }
      if (c === "/") { i++; return "/"; }
      if (c === ",") { i++; return ","; }
      if (c === "\\" && chars.slice(i, i + 6).join("") === "\\begin") {
        const rest = chars.slice(i).join("");
        const m = /^\\begin\{([a-zA-Z*]+)\}[\s\S]*?\\end\{\1\}/.exec(rest);
        if (m) { i += [...m[0]].length; return m[0]; }
      }
      if (c === "\\") { // literal backslash command? treat as latex already
        let j = i + 1, name = "";
        while (j < chars.length && /[a-zA-Z]/.test(chars[j])) { name += chars[j]; j++; }
        i = j; return "\\" + name;
      }

      if (c === "′") { i++; let k = 1; while (peek() === "′") { i++; k++; } return "'".repeat(k); }
      if (REV[c]) { i++; return REV[c] + readCombining(); }
      if (REV_SUP[c] && !/[0-9]/.test(c)) {
        let j = i, sup = "";
        while (j < chars.length && REV_SUP[chars[j]]) sup += REV_SUP[chars[j++]];
        if (chars[j] === "√") {
          i = j + 1;
          let inner;
          if (peek() === "(") { i++; inner = parseSeq([")"]); if (peek() === ")") i++; }
          else inner = parseAtomWithScripts();
          return "\\sqrt[" + sup + "]{" + inner.trim() + "}";
        }
      }
      if (/[\p{L}]/u.test(c)) {
        i++;
        let w = c;
        if (/[A-Za-z]/.test(c)) { while (i < chars.length && /[A-Za-z]/.test(chars[i])) w += chars[i++]; }
        if (w.length > 1) w = NAMED_OPS.includes(w) ? "\\" + w + " " : (w.length >= 3 ? "\\text{" + w + "}" : w);
        return w + readCombining();
      }
      if (/[0-9.]/.test(c)) {
        let num = "";
        while (i < chars.length && /[0-9.]/.test(chars[i])) num += chars[i++];
        return num;
      }
      if (SUB_UNI[c]) {
        let sub = "";
        while (i < chars.length && SUB_UNI[chars[i]]) sub += SUB_UNI[chars[i++]];
        return "_{" + sub + "}";
      }
      if (REV_SUP[c]) {
        let sup = "";
        while (i < chars.length && REV_SUP[chars[i]]) sup += REV_SUP[chars[i++]];
        if (peek() === "√") {
          i++;
          let inner;
          if (peek() === "(") { i++; inner = parseSeq([")"]); if (peek() === ")") i++; }
          else inner = parseAtomWithScripts();
          return "\\sqrt[" + sup + "]{" + inner.trim() + "}";
        }
        return "{}^" + (sup.length === 1 ? sup : "{" + sup + "}");
      }
      i++;
      return c;
    }
    function parseAtomWithScripts() {
      let a = parseAtomCore();
      // scripts
      while (i < chars.length) {
        const c = chars[i];
        if (c === "_") {
          i++;
          if (SUB_UNI[peek()]) { let sub2 = ""; while (i < chars.length && SUB_UNI[chars[i]]) sub2 += SUB_UNI[chars[i++]]; a = a.trimEnd() + (sub2.length === 1 ? "_" + sub2 : "_{" + sub2 + "}"); continue; }
          let sub = "";
          if (peek() === "(") { i++; sub = parseSeq([")"]); if (peek() === ")") i++; sub = sub.replace(/([A-Za-z0-9]|\\[a-zA-Z]+)_([A-Za-z0-9])/g, "$1_{$2}"); }
          else {
            while (i < chars.length && /[\p{L}\p{N}_]/u.test(chars[i]) && !REV_SUP[chars[i]] && !SUB_UNI[chars[i]]) {
              const ch = chars[i];
              // a numeric subscript ends before a following letter: \varepsilon_0d/dt
              if (/^[0-9]+$/.test(sub) && /\p{L}/u.test(ch)) break;
              sub += REV[ch] ? REV[ch] : ch; i++;
              if (REV[ch]) sub += " ";
            }
          }
          sub = sub.trim();
          a = a.trimEnd() + (sub.length === 1 ? "_" + sub : "_{" + sub + "}");
          continue;
        }
        if (c === "^") {
          i++;
          let sup = "";
          if (REV_SUP[peek()]) { while (i < chars.length && REV_SUP[chars[i]]) sup += REV_SUP[chars[i++]]; sup = sup.length === 1 ? sup : "{" + sup + "}"; a = a.trimEnd() + "^" + sup; continue; }
          if (peek() === "(") {
            i++; sup = parseSeq([")"]); if (peek() === ")") i++;
            const fm = /^(.+?)\/(.+)$/.exec(sup.trim());
            if (fm && !sup.includes("\\frac")) sup = "\\frac{" + fm[1].trim() + "}{" + fm[2].trim() + "}";
            sup = sup.replace(/\\text\{([A-Za-z]+)\}/g, "$1");
          }
          else while (i < chars.length && !"_^)]{}[(|".includes(chars[i]) && !["∂", "∇", "∫", "∮", "∑", "∏", "√", "−", "×", "·"].includes(chars[i]) && !/\s/.test(chars[i]) && !REV_SUP[chars[i]] && !SUB_UNI[chars[i]] && !"=+,;/".includes(chars[i])) {
            // stop before a letter that itself carries a script: ψ^†γ⁰
            if (sup && /[\p{L}\p{N}]/u.test(chars[i]) && chars[i + 1] && (REV_SUP[chars[i + 1]] || SUB_UNI[chars[i + 1]] || chars[i + 1] === "^" || chars[i + 1] === "_")) break;
            sup += symbolToTex(chars[i]); i++;
          }
          sup = sup.trim();
          a = a.trimEnd() + (sup.length === 1 ? "^" + sup : "^{" + sup + "}");
          // nested exponent: e^x² means e^{x²}
          if (chars[i] && REV_SUP[chars[i]] && chars[i] !== "′") {
            let more = "";
            while (i < chars.length && REV_SUP[chars[i]] && chars[i] !== "′") more += REV_SUP[chars[i++]];
            a = a.replace(/\^\{?([^{}]*)\}?$/, (m, inner) => "^{" + inner + "^{" + more + "}}");
          }
          if (chars[i] === "^") {
            i++;
            let more = "";
            if (peek() === "(") { i++; more = parseSeq([")"]); if (peek() === ")") i++; }
            else while (i < chars.length && /[\p{L}\p{N}]/u.test(chars[i]) && !REV_SUP[chars[i]]) more += symbolToTex(chars[i++]);
            more = more.trim();
            a = a.replace(/\^\{?([^{}]*)\}?$/, (m, inner) => "^{" + inner + "^{" + more + "}}");
          }
          continue;
        }
        if (REV_SUP[c]) {
          let sup = "";
          while (i < chars.length && REV_SUP[chars[i]]) { const v = REV_SUP[chars[i++]]; sup += v === "′" ? "'" : v; }
          a = a.trimEnd() + (sup === "'" || sup === "''" || sup === "'''" ? sup : (sup.length === 1 ? "^" + sup : "^{" + sup + "}"));
          continue;
        }
        if (SUB_UNI[c]) {
          let sub = "";
          while (i < chars.length && SUB_UNI[chars[i]]) sub += SUB_UNI[chars[i++]];
          a = a.trimEnd() + (sub.length === 1 ? "_" + sub : "_{" + sub + "}");
          continue;
        }
        break;
      }
      return a;
    }
    function parseUnit() {
      // slash fractions: handled at seq level
      return parseAtomWithScripts();
    }
    let res = parseSeq(null);
    res = res.replace(/\s+/g, " ").replace(/ ,/g, ",").trim();
    res = res.replace(/(\\[a-zA-Z]+|[A-Za-z0-9])\s*([\u0300-\u036f\u20D0-\u20FF]+)/g, (m, base, marks) => {
      let out = base;
      for (const mk of marks) { const cmd = COMBINING[mk]; out = cmd ? cmd + "{" + out + "}" : out + mk; }
      return out;
    });
    // prose: runs of Latin words separated by spaces that contain a non-operator word -> \text{...}
    res = res.replace(/(?<![\\A-Za-z_^])([A-Za-z]+(?: [A-Za-z]+)+)(?![A-Za-z])/g, (m, run, off) => {
      const words = run.split(" ");
      const prose = words.some(w => w.length >= 2 && !NAMED_OPS.includes(w) && !["dx", "dy", "dz", "dt", "ds", "dr"].includes(w));
      if (!prose) return m;
      return "\\text{" + run + "}";
    });
    for (let k = 0; k < 4; k++) {
      res = res.replace(/\\text\{([^{}]*)\}((?: [A-Za-z]+)+)(?![A-Za-z])/g, (m, a, b) => "\\text{" + a + b + "}")
        .replace(/(?<![\\A-Za-z_^])((?:[A-Za-z]+ )+)\\text\{([^{}]*)\}/g, (m, a, b) => "\\text{" + a + b + "}")
        .replace(/\\text\{\\text\{([^{}]*)\}\}/g, "\\text{$1}");
      res = res.replace(/\\text\{([^{}]*)\} ?\\text\{([^{}]*)\}/g, (m, a, b) => "\\text{" + a.replace(/\s+$/, "") + " " + b.replace(/^\s+/, "") + "}");
    }
    // tidy via our own tidy
    try { res = polishFromPlain(res); } catch (e) { try { res = tidyLatex(parseLatex(res)); } catch (e2) { /* keep */ } }
    warnings.push("Unicode → LaTeX is best-effort: check fractions written with '/' and subscripts.");
    return { text: res, warnings: warnings };
  }
  function stripOuterParens(s) {
    if (s.startsWith("(") && s.endsWith(")")) {
      let d = 0;
      for (let k = 0; k < s.length; k++) {
        if (s[k] === "(") d++;
        else if (s[k] === ")") { d--; if (d === 0 && k < s.length - 1) return s; }
      }
      return s.slice(1, -1);
    }
    return s;
  }

  // ------------------------------------------------------------------
  // MathML
  // ------------------------------------------------------------------
  // "^{a}{}_{b}" is written for KaTeX's script placement; Temml reads the "{}" as an empty base,
  // so the subscript ends up detached. Drop that empty group for MathML only.
  function dropScriptSpacer(list) {
    return list.map(n => {
      if (!n || typeof n !== "object") return n;
      const c = Object.assign({}, n);
      if (Array.isArray(c.body)) c.body = dropScriptSpacer(c.body);
      if (c.base && !Array.isArray(c.base)) c.base = dropScriptSpacer([c.base])[0];
      for (const k of ["arg", "a", "b", "sub", "sup"]) {
        if (!c[k]) continue;
        if (Array.isArray(c[k])) c[k] = dropScriptSpacer(c[k]);
        else c[k] = dropScriptSpacer([c[k]])[0];
      }
      if (c.index) c.index = dropScriptSpacer(c.index);
      if (c.rows) c.rows = c.rows.map(r => { const t = r.map(cell => dropScriptSpacer(cell)); if (r.gap) t.gap = r.gap; return t; });
      return c;
    }).reduce((acc, c) => {
      const prev = acc[acc.length - 1];
      if (c && c.type === "scripts" && c.sub && !c.sup && !c.primes && c.base && c.base.type === "group" && c.base.body.length === 0 &&
          prev && prev.type === "scripts" && (prev.sup || prev.primes) && !prev.sub) {
        acc[acc.length - 1] = { type: "scripts", base: prev.base, sub: c.sub, sup: prev.sup, primes: prev.primes };
        return acc;
      }
      acc.push(c);
      return acc;
    }, []);
  }
  function tidyForMathML(latex) {
    const ast = parseLatex(latex);
    mathmlMode = true;
    try { return tidyLatex({ type: "root", body: dropScriptSpacer(ast.body), warnings: ast.warnings }).replace(/\{\}(?=_)/g, ""); }
    finally { mathmlMode = false; }
  }

  // v1.4.6: Word's MML2OMML.XSL turns an <mtable> with more than one cell in a row into a matrix whose
  // columns are centred, and an equation array without alignment marks centres every line separately.
  // A left-aligned stack made by Image -> LaTeX (every row starts with &, so the first cell is empty) came out
  // in Word with each line centred. Rewrite such a stack as a one-cell-per-row table with <malignmark/> at the
  // start of every row: Word then makes an equation array whose lines all start at the same left position.
  // Tables aligned at = (content in the first cell) and matrices are left alone.
  // v1.4.7: when MathML is pasted into Word as plain text, Word's paste reader ignores <malignmark/> and
  // turns the one-cell-per-row table back into a matrix with centred lines. It does honour <maligngroup/>
  // at the start of each row, which becomes an alignment point at the left edge. Use <maligngroup/>.
  function isBlankCell(mtd) {
    for (const n of Array.from(mtd.childNodes)) {
      if (n.nodeType === 3) { if (n.nodeValue.trim()) return false; }
      else if (n.nodeType === 1) {
        if (!(n.localName === "mrow" && isBlankCell(n))) return false;
      }
    }
    return true;
  }
  function wordAlignLeftStacks(mml) {
    if (!mml || mml.indexOf("<mtable") < 0 || typeof DOMParser === "undefined") return mml;
    try {
      const doc = new DOMParser().parseFromString(mml, "application/xml");
      if (doc.querySelector("parsererror")) return mml;
      const NS = "http://www.w3.org/1998/Math/MathML";
      let changed = false;
      for (const table of Array.from(doc.getElementsByTagName("mtable"))) {
        const rows = Array.from(table.children).filter(c => c.localName === "mtr");
        if (rows.length < 2 || rows.length !== table.children.length) continue;
        const cells = rows.map(r => Array.from(r.children).filter(c => c.localName === "mtd"));
        const stack = cells.every(c => c.length === 1 || (c.length === 2 && isBlankCell(c[0])));
        const lead = cells.some(c => c.length === 2 && isBlankCell(c[0]));
        if (!stack || !lead) continue;
        rows.forEach((row, i) => {
          const c = cells[i];
          let cell;
          if (c.length === 2) { row.removeChild(c[0]); cell = c[1]; }
          else cell = c[0];
          const mark = doc.createElementNS(NS, "maligngroup");
          cell.insertBefore(mark, cell.firstChild);
        });
        table.setAttribute("columnalign", "left");
        changed = true;
      }
      if (!changed) return mml;
      return new XMLSerializer().serializeToString(doc.documentElement);
    } catch (e) { return mml; }
  }

  // v1.4.8: in Word, rows of a multi-line equation sit almost on top of each other. Word ignores
  // rowspacing, mpadded and mspace for this when MathML is pasted, but an empty spacer row between
  // two lines gives a clear gap. Add one empty row between neighbouring non-empty rows of
  // left-aligned stacks (rows starting with <maligngroup/>) and of blocks aligned at = .
  // Rows that already have an empty spacer row next to them are left as they are, and matrices,
  // cases and gathered blocks are not touched.
  function rowCells(row) {
    return Array.from(row.children).filter(c => c.localName === "mtd");
  }
  function isAlignedEqTable(rows, cells) {
    if (!cells.every(c => c.length === 2)) return false;
    let rel = 0, content = 0;
    for (const c of cells) {
      if (isBlankCell(c[0]) && isBlankCell(c[1])) continue;
      content++;
      const txt = (c[1].textContent || "").replace(/\s+/g, "");
      if (/^[=<>\u2264\u2265\u2260\u2248\u2261\u2192\u21d2\u221d]/.test(txt)) rel++;
    }
    return content >= 2 && rel === content;
  }
  function addRowSpacing(mml) {
    if (!mml || mml.indexOf("<mtable") < 0 || typeof DOMParser === "undefined") return mml;
    try {
      const doc = new DOMParser().parseFromString(mml, "application/xml");
      if (doc.querySelector("parsererror")) return mml;
      const NS = "http://www.w3.org/1998/Math/MathML";
      let changed = false;
      for (const table of Array.from(doc.getElementsByTagName("mtable"))) {
        const kids = Array.from(table.children);
        const rows = kids.filter(c => c.localName === "mtr");
        if (rows.length < 2 || rows.length !== kids.length) continue;
        const cells = rows.map(rowCells);
        const blank = cells.map(c => c.length > 0 && c.every(isBlankCell));
        const leftStack = cells.every((c, i) => blank[i] ? c.length === 1 : (c.length === 1 && c[0].firstElementChild && c[0].firstElementChild.localName === "maligngroup"));
        const aligned = !leftStack && isAlignedEqTable(rows, cells);
        if (!leftStack && !aligned) continue;
        const width = Math.max.apply(null, cells.map(c => c.length));
        for (let i = rows.length - 1; i > 0; i--) {
          if (blank[i] || blank[i - 1]) continue;
          const spacer = doc.createElementNS(NS, "mtr");
          for (let k = 0; k < width; k++) spacer.appendChild(doc.createElementNS(NS, "mtd"));
          table.insertBefore(spacer, rows[i]);
          changed = true;
        }
      }
      if (!changed) return mml;
      return new XMLSerializer().serializeToString(doc.documentElement);
    } catch (e) { return mml; }
  }

  function latexToMathML(latex, libs, opts) {
    opts = opts || {};
    const warnings = [];
    const tidy = tidyForMathML(latex);
    let mml;
    try {
      mml = libs.temml.renderToString(tidy, { xml: true, throwOnError: true });
    } catch (e) {
      warnings.push("Temml could not parse this: " + e.message + ". Used KaTeX instead.");
      const html = libs.katex.renderToString(tidy, { output: "mathml", throwOnError: false });
      const m = /<math[\s\S]*<\/math>/.exec(html);
      mml = m ? m[0] : "";
    }
    mml = cleanMathML(mml);
    mml = wordAlignLeftStacks(mml);
    mml = addRowSpacing(mml);
    if (opts.annotate && mml) {
      const inner = mml.replace(/^<math[^>]*>/, "").replace(/<\/math>\s*$/, "").trim();
      const tex = String(latex).trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      mml = '<math xmlns="http://www.w3.org/1998/Math/MathML">\n<semantics>\n' + inner + '\n<annotation encoding="application/x-tex">' + tex + '</annotation>\n</semantics>\n</math>';
    }
    return { text: mml, warnings: warnings };
  }
  // MathML for the preview panel, built from whatever the input is (through the LaTeX hub).
  function mathmlForPreview(input, source, libs, annotate) {
    if (source === "latex" || source === "katex") {
      const mx = analyzeMixed(String(input || ""));
      if (mx.mixed) {
        const r = mixedMathML(mx.segs, libs, { annotate: annotate });
        return { text: prettyMathML(r.text), warnings: r.warnings, latex: mixedPreviewLatex(mx.segs) };
      }
    }
    const hub = toHub(input, source, libs);
    const r = latexToMathML(hub.latex, libs, { annotate: annotate });
    return { text: prettyMathML(r.text), warnings: hub.warnings.concat(r.warnings), latex: hub.latex };
  }
  function cleanMathML(mml) {
    return mml
      .replace(/\s(?:class|style)="[^"]*"/g, "")
      .replace(/<mpadded lspace="0">([\s\S]*?)<\/mpadded>/g, "$1")
      .replace(/<mspace\s*><\/mspace>|<mspace\s*\/>/g, "")
      .replace(/<annotation[\s\S]*?<\/annotation>/g, "")
      .replace(/<\/?semantics>/g, "")
      .replace(/\s(?:stretchy|fence|form|movablelimits|separator|accent|lspace)="[^"]*"/g, "")
      .replace(/<(\w+)><\/\1>/g, "")
      .trim();
  }
  function prettyMathML(mml) {
    // simple indenter
    const tokens = mml.replace(/>\s*</g, ">\n<").split("\n");
    let depth = 0; const lines = [];
    for (const t of tokens) {
      const closing = /^<\//.test(t);
      const selfClosing = /\/>$/.test(t);
      const opens = /^<[^\/!?]/.test(t) && !selfClosing && !/<\/[^>]+>$/.test(t);
      if (closing) depth = Math.max(0, depth - 1);
      lines.push("  ".repeat(depth) + t);
      if (opens) depth++;
    }
    return lines.join("\n");
  }

  function mathmlToLatex(mml, libs) {
    const warnings = [];
    let s = String(mml || "").trim();
    // If the MathML carries the original LaTeX in an annotation, use it.
    const ann = /<annotation[^>]*encoding\s*=\s*["']application\/x-tex["'][^>]*>([\s\S]*?)<\/annotation>/i.exec(s);
    let tex;
    if (ann) {
      tex = decodeEntities(ann[1]);
    } else {
      if (!/<math[\s>]/i.test(s)) s = '<math xmlns="http://www.w3.org/1998/Math/MathML">' + s + "</math>";
      tex = libs.MathMLToLaTeX.MathMLToLaTeX.convert(prepareMathML(s));
    }
    // clean ups of converter quirks
    tex = tex.replace(/\\overset\{\\rightarrow\}/g, "\\vec")
      .replace(/\\overset\{\\overline\}\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, "\\overline{$1}")
      .replace(/\\overset\{\\hat\}/g, "\\hat")
      .replace(/\\left\(\\right\./g, "(").replace(/\\left\.\\right\)/g, ")")
      .replace(/\\mid/g, "|")
      .replace(/\\textrm\{ \}/g, " ");
    // unicode letters left by converter (e.g. fraktur)
    tex = [...tex].map(ch => (REV[ch] && ch.charCodeAt(0) > 127 && !/[α-ωΑ-Ω]/.test(ch)) ? REV[ch] + " " : ch).join("");
    try {
      if (!ann) { tex = tex.replace(/(^|[^\\A-Za-z])(sinh|cosh|tanh|coth|sin|cos|tan|cot|sec|csc|log|ln|lg|exp|limsup|liminf|lim|max|min|sup|inf|det|dim|ker|deg|arg|gcd|Pr|hom)(?![A-Za-z])/g, (m, pre, op, off) => /(?:\\mathrm|\\text|\\textrm|\\mathit){$/.test(tex.slice(Math.max(0, off + pre.length - 8), off + pre.length)) ? m : pre + '\\' + op + ' '); const ast = parseLatex(tex); tex = tidyLatex({ type: "root", body: mapTree(ast.body, l => textLabelsToMathrm(restoreOperators(l), false)) }); }
      else tex = tidyLatex(parseLatex(tex));
    } catch (e) { warnings.push("Could not tidy the result: " + e.message); }
    return { text: tex, warnings: warnings };
  }
  function decodeEntities(s) {
    return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  }

  // ------------------------------------------------------------------
  // KaTeX checks
  // ------------------------------------------------------------------
  function checkKatex(tex, libs) {
    const warnings = [], unsupported = [];
    const cmds = new Set();
    const re = /\\([a-zA-Z]+)/g; let m;
    while ((m = re.exec(tex))) cmds.add(m[1]);
    let fixed = tex;
    for (const c of cmds) {
      if (KATEX_REPLACE[c] !== undefined && KATEX_REPLACE[c] !== null && KATEX_REPLACE[c] !== "\\" + c) {
        fixed = fixed.replace(new RegExp("\\\\" + c + "(?![a-zA-Z])", "g"), KATEX_REPLACE[c]);
        warnings.push("Replaced \\" + c + " with " + KATEX_REPLACE[c] + " for KaTeX.");
      }
    }
    let error = null;
    try { libs.katex.renderToString(fixed, { throwOnError: true, displayMode: true }); }
    catch (e) { error = e.message; }
    return { text: fixed, warnings: warnings, error: error };
  }


  // ------------------------------------------------------------------
  // Post-processing of LaTeX produced from Unicode or MathML
  // ------------------------------------------------------------------
  function mapTree(list, fn) {
    const mapped = list.map(n => mapNode(n, fn));
    return fn(mapped);
  }
  function mapNode(n, fn) {
    if (!n || typeof n !== "object") return n;
    const c = Object.assign({}, n);
    if (Array.isArray(c.body)) c.body = mapTree(c.body, fn);
    if (c.base && !Array.isArray(c.base)) c.base = mapNode(c.base, fn);
    for (const k of ["arg", "a", "b", "sub", "sup"]) {
      if (!c[k]) continue;
      if (Array.isArray(c[k])) c[k] = mapTree(c[k], fn);
      else c[k] = mapNode(c[k], fn);
    }
    if (c.index) c.index = mapTree(c.index, fn);
    if (c.rows) c.rows = c.rows.map(r => r.map(cell => mapTree(cell, fn)));
    return c;
  }
  function scriptLetterCount(list) {
    let letters = 0;
    for (const n of list) {
      if (n.type === "group") { const k = scriptLetterCount(n.body); if (k < 0) return -1; letters += k; continue; }
      if (n.type === "char" && /[A-Za-z]/.test(n.v)) { letters++; continue; }
      if (n.type === "char" && /[0-9]/.test(n.v)) continue;
      if (n.type === "number" && /^[0-9]+$/.test(n.v)) continue;
      return -1;
    }
    return letters;
  }
  function uprightLabelScripts(list) {
    return list.map(n => {
      if (n.type !== "scripts") return n;
      const c = Object.assign({}, n);
      for (const k of ["sub", "sup"]) {
        if (!c[k]) continue;
        const body = bodyOf(c[k]);
        if (scriptLetterCount(body) >= 3) c[k] = { type: "cmd1", name: "mathrm", arg: { type: "group", body: body } };
      }
      return c;
    });
  }
  function isTallNode(n) {
    if (!n) return false;
    if (n.type === "cmd2" && /frac|binom/.test(n.name)) return true;
    if (n.type === "env" && /matrix|array|cases/.test(n.name)) return true;
    if (n.type === "scripts" && n.base && isTallNode(n.base)) return true;
    if (n.type === "group" || n.type === "leftright") return (n.body || []).some(isTallNode);
    for (const k of ["arg", "a", "b"]) if (n[k] && !Array.isArray(n[k]) && isTallNode(n[k])) return true;
    return false;
  }
  function tallInside(list) {
    return list.some(n => {
      if (isTallNode(n)) return true;
      if (n.type === "leftright" || n.type === "group") return tallInside(n.body || []);
      if (n.type === "scripts") return isTallNode(n.base) || (n.base && n.base.type === "leftright" && tallInside(n.base.body));
      return false;
    });
  }
  function delimKind(n) {
    if (!n) return null;
    if (n.type === "char") {
      if (n.v === "(" || n.v === "[") return { side: "open", d: n.v };
      if (n.v === ")" || n.v === "]") return { side: "close", d: n.v };
      if (n.v === "|") return { side: "bar", d: "|" };
    }
    if (n.type === "sym") {
      if (["lbrace", "{"].includes(n.name)) return { side: "open", d: "\\{" };
      if (["rbrace", "}"].includes(n.name)) return { side: "close", d: "\\}" };
      if (n.name === "langle") return { side: "open", d: "\\langle" };
      if (n.name === "rangle") return { side: "close", d: "\\rangle" };
    }
    return null;
  }
  const PAIRS = { ")": "(", "]": "[", "\\}": "\\{", "\\rangle": "\\langle" };
  function sizeDelimiters(list) {
    const out = [];
    let i = 0;
    while (i < list.length) {
      const n = list[i];
      const dk = delimKind(n);
      if (dk && dk.side === "open") {
        const closeIdx = findClose(list, i, dk.d);
        if (closeIdx > 0) {
          const inner = sizeDelimiters(list.slice(i + 1, closeIdx));
          const closeD = delimKind(list[closeIdx]).d;
          if (tallInside(inner)) out.push({ type: "leftright", open: dk.d, close: closeD, body: inner, leftCmd: true });
          else { out.push(n); out.push.apply(out, inner); out.push(list[closeIdx]); }
          i = closeIdx + 1;
          continue;
        }
      }
      if (dk && dk.side === "bar") {
        const closeIdx = findBar(list, i);
        if (closeIdx > 0) {
          const inner = sizeDelimiters(list.slice(i + 1, closeIdx));
          if (tallInside(inner)) out.push({ type: "leftright", open: "|", close: "|", body: inner, leftCmd: true });
          else { out.push(n); out.push.apply(out, inner); out.push(list[closeIdx]); }
          i = closeIdx + 1;
          continue;
        }
      }
      out.push(n);
      i++;
    }
    return out;
  }
  function findClose(list, start, openD) {
    let depth = 0;
    for (let j = start + 1; j < list.length; j++) {
      const dk = delimKind(list[j]);
      if (!dk) continue;
      if (dk.side === "open" && dk.d === openD) depth++;
      else if (dk.side === "close" && PAIRS[dk.d] === openD) { if (depth === 0) return j; depth--; }
    }
    return -1;
  }
  function findBar(list, start) {
    for (let j = start + 1; j < list.length; j++) {
      const dk = delimKind(list[j]);
      if (dk && dk.side === "bar") return j;
    }
    return -1;
  }
  function polishFromPlain(tex) {
    const ast = parseLatex(tex);
    let body = mapTree(ast.body, uprightLabelScripts);
    body = mapTree(body, sizeDelimiters);
    return tidyLatex({ type: "root", body: body });
  }
  function restoreOperators(list) {
    // bare letter runs spelling a known operator (sin, cos, lim...) -> the operator command
    const out = [];
    let i = 0;
    while (i < list.length) {
      const n = list[i];
      if (n.type === "char" && /[a-z]/.test(n.v) && !(i > 0 && list[i - 1].type === "char" && /[A-Za-z]/.test(list[i - 1].v)) && !(i > 0 && list[i - 1].type === "sym")) {
        let j = i, word = "";
        while (j < list.length && list[j].type === "char" && /[a-z]/.test(list[j].v)) { word += list[j].v; j++; }
        const next = list[j];
        const nextIsLetter = next && ((next.type === "char" && /[A-Za-z]/.test(next.v)));
        if (NAMED_OPS.includes(word)) { out.push({ type: "sym", name: word }); i = j; continue; }
      }
      out.push(n);
      i++;
    }
    return out;
  }

  function prepareMathML(mml) {
    let s = String(mml);
    s = s.replace(/(?:<mi\s+mathvariant="normal"\s*>\s*[A-Za-z]\s*<\/mi>\s*(?:<mspace\s*(?:\/>|>\s*<\/mspace>)\s*)?)+/g, run => {
      const letters = [...run.matchAll(/<mi\s+mathvariant="normal"\s*>\s*([A-Za-z])\s*<\/mi>/g)].map(m => m[1]).join("");
      return letters.length >= 2 ? "<mtext>" + letters + "</mtext>" : run;
    });
    s = s.replace(/<mi(\s[^>]*)?>\s*([A-Za-z]{2,})\s*<\/mi>/g, (m, attrs, word, off, str) => {
      if (/mathvariant="(italic|bold-italic)"/.test(attrs || "")) return m;
      const rest = str.slice(off + m.length);
      if (/\u2061/.test(rest.slice(0, 80)) && /^(\s*<\/mrow>)?\s*<mo/.test(rest)) return "<mi>" + word + "</mi>";
      return "<mtext>" + word + "</mtext>";
    });
    return s;
  }
  function textLabelsToMathrm(list, inScript) {
    return list.map(n => {
      if (inScript && n.type === "text" && /^[A-Za-z]{2,}$/.test(n.text.trim())) return { type: "cmd1", name: "mathrm", arg: { type: "group", body: [...n.text.trim()].map(ch => ({ type: "char", v: ch })) } };
      if (n.type === "scripts") {
        const c = Object.assign({}, n);
        for (const k of ["sub", "sup"]) if (c[k]) c[k] = Array.isArray(c[k]) ? textLabelsToMathrm(c[k], true) : (c[k].type === "group" ? { type: "group", body: textLabelsToMathrm(c[k].body, true) } : c[k]);
        return c;
      }
      return n;
    });
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------
  function toHub(input, source, libs) {
    const warnings = [];
    let latex = "";
    if (source === "latex" || source === "katex") latex = stripWrappers(String(input || ""));
    else if (source === "mathml") { const r = mathmlToLatex(input, libs); latex = r.text; warnings.push.apply(warnings, r.warnings); }
    else if (source === "unicode") { const r = unicodeToLatex(input); latex = r.text; warnings.push.apply(warnings, r.warnings); }
    return { latex: latex, warnings: warnings };
  }

  // ------------------------------------------------------------------
  // v1.5.1: mixed English prose + delimited LaTeX -> Unicode.
  // Prose outside $...$, $$...$$, \(...\), \[...\] and equation environments is kept verbatim;
  // only the math spans go through latexToUnicode(). Pure formulas take exactly the old path.
  // ------------------------------------------------------------------
  var MX_BS = String.fromCharCode(92);

  function mxEscaped(s, i) {            // is s[i] preceded by an odd number of backslashes?
    let n = 0;
    for (let j = i - 1; j >= 0 && s[j] === MX_BS; j--) n++;
    return n % 2 === 1;
  }
  function mxFindDollarClose(s, from) {
    for (let j = from; j < s.length; j++) {
      if (s[j] === "\n" && s[j + 1] === "\n") return -1;   // inline math does not cross a blank line
      if (s[j] === "$" && !mxEscaped(s, j)) {
        if (s[j + 1] === "$") { j++; continue; }          // $$ is not an inline closer
        return j;
      }
    }
    return -1;
  }
  function mxFindClose(s, from, close) {
    for (let j = from; j < s.length; j++) {
      if (s.startsWith(close, j) && !mxEscaped(s, j)) return j;
    }
    return -1;
  }
  function mxLooksLikeProse(inner) {
    // "$5 and $10": a $ followed by a digit, whose span up to the next $ holds a plain word
    return !inner.includes(MX_BS) && !/[\^_=+{}\/]/.test(inner) && /(^|\s)[A-Za-z]{2,}(?=\s|$)/.test(inner);
  }

  function splitMixed(src) {
    const s = String(src || "");
    const segs = [];
    let prose = "";
    const flush = () => { if (prose) { segs.push({ type: "prose", text: prose }); prose = ""; } };
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === MX_BS) {
        const two = s.substr(i, 2);
        if (two === MX_BS + "(" || two === MX_BS + "[") {
          const close = two === MX_BS + "(" ? MX_BS + ")" : MX_BS + "]";
          const j = mxFindClose(s, i + 2, close);
          if (j >= 0) {
            flush();
            segs.push({ type: "math", text: s.slice(i + 2, j), display: two === MX_BS + "[", open: two, close: close });
            i = j + 2; continue;
          }
        } else if (s.startsWith(MX_BS + "begin{", i)) {
          const m = /^\\begin\{(equation\*?|displaymath)\}/.exec(s.slice(i));
          if (m) {
            const close = MX_BS + "end{" + m[1] + "}";
            const j = mxFindClose(s, i + m[0].length, close);
            if (j >= 0) {
              flush();
              segs.push({ type: "math", text: s.slice(i + m[0].length, j), display: true, open: m[0], close: close });
              i = j + close.length; continue;
            }
          }
        }
        // escaped character (including \$) or ordinary command: keep both characters together
        prose += s.substr(i, 2); i += 2; continue;
      }
      if (c === "$") {
        if (s[i + 1] === "$") {
          const j = mxFindClose(s, i + 2, "$$");
          if (j >= 0) {
            flush();
            segs.push({ type: "math", text: s.slice(i + 2, j), display: true, open: "$$", close: "$$" });
            i = j + 2; continue;
          }
          prose += "$$"; i += 2; continue;
        }
        const j = mxFindDollarClose(s, i + 1);
        if (j > i + 1) {
          const inner = s.slice(i + 1, j);
          const currency = /[0-9]/.test(s[i + 1] || "") && (/[0-9]/.test(s[j + 1] || "") || mxLooksLikeProse(inner));
          if (!currency && inner.trim()) {
            flush();
            segs.push({ type: "math", text: inner, display: false, open: "$", close: "$" });
            i = j + 1; continue;
          }
        }
        prose += "$"; i++; continue;     // unclosed $ (currency such as $50) or currency pair
      }
      prose += c; i++;
    }
    flush();
    return segs;
  }

  function proseToText(p) {
    let t = p.replace(/\r\n?/g, "\n");
    t = t.replace(/\\([$%&#_{}])/g, "$1");
    t = t.replace(/\\ /g, " ").replace(/~/g, " ");
    t = t.replace(/\\textbackslash\{\}/g, MX_BS).replace(/\\textbackslash(?![A-Za-z])/g, MX_BS);
    t = t.replace(/---/g, "\u2014").replace(/--/g, "\u2013");
    t = t.replace(/``/g, "\u201C").replace(/''/g, "\u201D");
    return t;
  }

  // Mixed only when math delimiters enclose math AND there is real prose outside them.
  function analyzeMixed(src) {
    const segs = splitMixed(src);
    const maths = segs.filter(g => g.type === "math");
    if (!maths.length) return { mixed: false, segs: segs };
    const outside = segs.filter(g => g.type === "prose").map(g => g.text).join("");
    if (!outside.trim()) return { mixed: false, segs: segs };
    return { mixed: true, segs: segs };
  }

  function mixedToUnicode(segs) {
    const warnings = [];
    const out = [];
    for (let k = 0; k < segs.length; k++) {
      const g = segs[k];
      if (g.type === "prose") { out.push({ type: "prose", text: proseToText(g.text) }); continue; }
      const r = latexToUnicode(g.text);
      for (const w of r.warnings) if (!warnings.includes(w)) warnings.push(w);
      out.push({ type: "math", text: r.text, display: g.display });
    }
    let s = "";
    for (let k = 0; k < out.length; k++) {
      const g = out[k];
      if (g.type === "math" && g.display) {
        s = s.replace(/[ \t]+$/, "");
        if (s && !s.endsWith("\n")) s += "\n";
        s += g.text;
        const nx = out[k + 1];
        if (nx && !(nx.type === "prose" && /^\s*\n/.test(nx.text))) s += "\n";
        continue;
      }
      let t = g.text;
      if (g.type === "prose" && k > 0 && out[k - 1].type === "math" && out[k - 1].display) t = t.replace(/^[ \t]+/, "").replace(/^(?:\$[0-9][0-9.,]*[ \t]+)+/, "");
      s += t;
    }
    s = s.replace(/[ \t]+\n/g, "\n").replace(/^\n+/, "").replace(/\s+$/, "");
    return { text: s, warnings: warnings };
  }

  // LaTeX that renders mixed content: prose as \text{}, math as-is
  function mixedPreviewLatex(segs) {
    const parts = [];
    segs.forEach(g => {
      if (g.type === "math") {
        const t = g.text.trim();
        parts.push(g.display ? "\\displaystyle " + t : t);
      } else {
        let p = proseToText(g.text);
        if (!p) return;
        const paras = p.split(/\n[ \t]*\n+/);
        paras.forEach((para, pi) => {
          if (pi > 0) parts.push("\\\\[0.6em]");
          const lines = para.split("\n");
          lines.forEach((ln, li) => {
            if (li > 0) parts.push("\\\\");
            const lead = /^\s/.test(ln) ? "\\ " : "", trail = /\s$/.test(ln) && ln.trim() ? "\\ " : "";
            const body = ln.trim();
            if (body) parts.push(lead + "\\text{" + body.replace(/([\\{}#$%&_^])/g, (m) => m === MX_BS ? MX_BS + "textbackslash{}" : MX_BS + m) + "}" + trail);
          });
        });
      }
    });
    return "\\begin{gathered}" + parts.join(" ") + "\\end{gathered}";
  }

  // v1.5.1: MathML for mixed prose + math: one <math> holding prose as <mtext> and each math span converted
  function mixedMathML(segs, libs, opts) {
    const warnings = [];
    const rows = [];
    let row = [];
    const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const endRow = () => { rows.push(row); row = []; };
    segs.forEach(g => {
      if (g.type === "math") {
        try {
          const m = latexToMathML(g.text.trim(), libs, opts || {});
          (m.warnings || []).forEach(w => { if (!warnings.includes(w)) warnings.push(w); });
          let inner = m.text.replace(/^\s*<math[^>]*>/, "").replace(/<\/math>\s*$/, "");
          if (opts && opts.annotate === false) inner = inner.replace(/<annotation[\s\S]*?<\/annotation>/g, "").replace(/<semantics>\s*(<mrow>)?/, "$1").replace(/(<\/mrow>)?\s*<\/semantics>/, "$1");
          if (g.display) {
            if (row.length) endRow();
            rows.push(['<mstyle displaystyle="true">' + inner + "</mstyle>"]);
          } else row.push(inner);
        } catch (e) { row.push("<mtext>" + esc(g.text) + "</mtext>"); }
        return;
      }
      const lines = proseToText(g.text).replace(/\r\n?/g, "\n").split("\n");
      lines.forEach((ln, i) => {
        if (i > 0) endRow();
        if (ln.trim()) row.push('<mtext xml:space="preserve">' + esc(ln).replace(/^ +| +$/g, m => "\u00A0".repeat(m.length)) + "</mtext>");
      });
    });
    if (row.length) endRow();
    const body = rows.map(r => "<mtr><mtd>" + (r.length ? r.join("") : "<mspace/>") + "</mtd></mtr>").join("");
    return { text: '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mtable columnalign="left">' + body + "</mtable></math>", warnings: warnings };
  }

  function convert(input, source, target, libs, opts) {
    opts = opts || {};
    const hub = toHub(input, source, libs);
    const warnings = hub.warnings.slice();
    let output = "", error = null;
    const latex = hub.latex;
    if (!String(input || "").trim()) return { output: "", latex: "", warnings: [], error: null, previewLatex: "" };
    try {
      if (target === "katex" || (target === "latex" && source !== "latex")) {
        const k = checkKatex(tidyLatex(parseLatex(latex)), libs);
        output = k.text; warnings.push.apply(warnings, k.warnings);
        if (k.error) warnings.push("KaTeX cannot render this: " + k.error);
      } else if (target === "latex") {
        output = tidyLatex(parseLatex(latex));
        const k = checkKatex(output, libs);
        if (k.error) warnings.push("KaTeX cannot render this: " + k.error);
      } else if (target === "unicode") {
        const r = latexToUnicode(latex);
        output = r.text; warnings.push.apply(warnings, r.warnings);
      } else if (target === "mathml") {
        const r = latexToMathML(latex, libs, { annotate: !!opts.annotate });
        output = opts.pretty === false ? r.text : prettyMathML(r.text);
        warnings.push.apply(warnings, r.warnings);
      }
    } catch (e) { error = e.message; }
    let previewLatex = latex;
    let mixed = false;
    if (source === "latex" || source === "katex") {
      const mx = analyzeMixed(String(input || ""));
      if (mx.mixed) {
        mixed = true;
        if (target === "unicode" && !error) {
          const r = mixedToUnicode(mx.segs);
          output = r.text;
          for (const w of r.warnings) if (!warnings.includes(w)) warnings.push(w);
        }
        previewLatex = mixedPreviewLatex(mx.segs);
      } else if (!mx.segs.some(g => g.type === "math") && (String(input || "").includes("\\$") || /\$[0-9]/.test(String(input || ""))) && /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(String(input || ""))) {
        mixed = true;
        if (target === "unicode" && !error) output = proseToText(String(input || "")).replace(/\r\n?/g, "\n").trim();
        previewLatex = mixedPreviewLatex(mx.segs);
      }
    }
    let previewError = null;
    try { libs.katex.renderToString(previewLatex, { throwOnError: true }); }
    catch (e) { previewError = e.message; }
    return { output: output, latex: latex, warnings: warnings, error: error, previewLatex: previewLatex, previewError: previewError, mixed: mixed };
  }

  return {
    convert: convert,
    parseLatex: parseLatex,
    tidyLatex: function (s) { return tidyLatex(parseLatex(s)); },
    latexToUnicode: latexToUnicode,
    unicodeToLatex: unicodeToLatex,
    latexToMathML: latexToMathML,
    mathmlToLatex: mathmlToLatex,
    prettyMathML: prettyMathML,
    mathmlForPreview: mathmlForPreview,
    splitMixed: splitMixed,
    analyzeMixed: analyzeMixed
  };
});
