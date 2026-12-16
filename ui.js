(function () {
  "use strict";
  const libs = { katex: window.katex, temml: window.temml, MathMLToLaTeX: window.MathMLToLaTeX };
  const $ = id => document.getElementById(id);
  const NAMES = { latex: "LaTeX", katex: "KaTeX", unicode: "Unicode", mathml: "MathML" };
  const EXAMPLE = String.raw`{\mathcal{L}}_{\mathrm{coh}}=\frac{1}{2}{\rho }_{C}(\sigma ,\Omega ){\left({\partial }_{t}C\right)}^{2}-\left[\frac{\kappa (\sigma )}{2}|\mathrm{\nabla }C|^{2}-\frac{\alpha (\sigma ,\Omega )}{2}C^{2}+\frac{\beta }{4}C^{4}+\mu (\sigma )C-\lambda (\sigma ,\Omega ){\rho }_{F}C+\mathcal{I}\left[C,{\rho }_{F}\right]\right]`;
  const LS = "mathConverter.v1.";

  const input = $("input"), output = $("output"), srcFmt = $("srcFmt"), tgtFmt = $("tgtFmt");

  try {
    if (localStorage.getItem(LS + "src")) srcFmt.value = localStorage.getItem(LS + "src");
    if (localStorage.getItem(LS + "tgt")) tgtFmt.value = localStorage.getItem(LS + "tgt");
    if (localStorage.getItem(LS + "in") !== null) input.value = localStorage.getItem(LS + "in");
    if (localStorage.getItem(LS + "pretty") === "0") $("prettyChk").checked = false;
    if (localStorage.getItem(LS + "annot") === "0") $("mmlAnnotChk").checked = false;
    if (localStorage.getItem(LS + "mmlOpen") === "0") $("mathmlPanel").open = false;
  } catch (e) { /* storage may be unavailable */ }

  function save() {
    try {
      localStorage.setItem(LS + "src", srcFmt.value);
      localStorage.setItem(LS + "tgt", tgtFmt.value);
      localStorage.setItem(LS + "in", input.value);
      localStorage.setItem(LS + "pretty", $("prettyChk").checked ? "1" : "0");
      localStorage.setItem(LS + "annot", $("mmlAnnotChk").checked ? "1" : "0");
      localStorage.setItem(LS + "mmlOpen", $("mathmlPanel").open ? "1" : "0");
    } catch (e) { /* ignore */ }
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function renderInto(el, tex) {
    if (!tex || !tex.trim()) { el.textContent = ""; return null; }
    try {
      libs.katex.render(tex, el, { throwOnError: true, displayMode: true, output: "html" });
      return null;
    } catch (e) {
      el.innerHTML = "";
      const s = document.createElement("span");
      s.style.color = "#FF9CC2"; s.style.fontSize = "20px";
      s.textContent = "Can't render: " + e.message;
      el.appendChild(s);
      return e.message;
    }
  }

  function run() {
    const src = srcFmt.value, tgt = tgtFmt.value;
    $("srcName").textContent = "(" + NAMES[src] + ")";
    $("tgtName").textContent = "(" + NAMES[tgt] + ")";
    $("prettyOpt").style.visibility = tgt === "mathml" ? "visible" : "hidden";
    let r;
    try {
      r = MathConverter.convert(input.value, src, tgt, libs, { pretty: $("prettyChk").checked });
    } catch (e) {
      r = { output: "", latex: "", warnings: [], error: e.message, previewLatex: "" };
    }
    output.value = r.output || "";

    const perr = renderInto($("preview"), r.previewLatex);

    if (r.output && r.output.trim()) {
      if (tgt === "unicode" || tgt === "mathml") {
        try {
          const back = MathConverter.convert(r.output, tgt, "latex", libs);
          renderInto($("previewOut"), back.latex);
        } catch (e) { renderInto($("previewOut"), ""); }
      } else {
        renderInto($("previewOut"), r.output);
      }
    } else $("previewOut").textContent = "";

    const errs = [];
    if (r.error) errs.push("Conversion error: " + r.error);
    if (perr && input.value.trim()) errs.push("The input doesn't render in KaTeX: " + perr);
    $("errBox").classList.toggle("hidden", errs.length === 0);
    $("errBox").innerHTML = errs.length ? "<strong>Problem</strong><ul>" + errs.map(e => "<li>" + escapeHtml(e) + "</li>").join("") + "</ul>" : "";

    const warns = (r.warnings || []).slice();
    $("warnBox").classList.toggle("hidden", warns.length === 0);
    $("warnBox").innerHTML = warns.length ? "<strong>Notes</strong><ul>" + warns.map(w => "<li>" + escapeHtml(w) + "</li>").join("") + "</ul>" : "";

    updateMathML();

    $("inFoot").textContent = input.value ? input.value.length + " characters" : "";
    $("outFoot").textContent = output.value ? output.value.length + " characters" : "";
    save();
  }


  // MathML panel: always built from the current input, whatever the formats are.
  function updateMathML() {
    const box = $("mmlRender"), code = $("mmlCode");
    if (!input.value.trim()) { box.textContent = ""; code.value = ""; return; }
    let m;
    try { m = MathConverter.mathmlForPreview(input.value, srcFmt.value, libs, $("mmlAnnotChk").checked); }
    catch (e) { box.textContent = "Can't build MathML: " + e.message; code.value = ""; return; }
    code.value = m.text || "";
    box.innerHTML = "";
    try {
      const doc = new DOMParser().parseFromString(m.text, "application/xml");
      if (doc.querySelector("parsererror")) throw new Error("MathML could not be parsed");
      const math = doc.documentElement;
      math.setAttribute("display", "block");
      box.appendChild(document.importNode(math, true));
    } catch (e) {
      const sp = document.createElement("span");
      sp.style.color = "#FF9CC2"; sp.style.fontSize = "20px";
      sp.textContent = "Can't render MathML: " + e.message;
      box.appendChild(sp);
    }
  }
  $("mmlAnnotChk").addEventListener("change", run);
  $("mathmlPanel").addEventListener("toggle", save);
  $("copyMmlBtn").addEventListener("click", async () => {
    const text = $("mmlCode").value;
    if (!text) { toast("Nothing to copy"); return; }
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = fallbackCopy(text); }
    const b = $("copyMmlBtn");
    b.textContent = ok ? "Copied!" : "Copy failed";
    b.classList.toggle("done", ok);
    clearTimeout(b.h); b.h = setTimeout(() => { b.textContent = "Copy MathML"; b.classList.remove("done"); }, 1600);
    if (!ok) toast("Copy failed: select the MathML and press Ctrl+C");
  });

  let timer = null;
  function soon() { clearTimeout(timer); timer = setTimeout(run, 120); }

  input.addEventListener("input", soon);
  srcFmt.addEventListener("change", run);
  tgtFmt.addEventListener("change", run);
  $("prettyChk").addEventListener("change", run);

  $("swapBtn").addEventListener("click", () => {
    const s = srcFmt.value;
    srcFmt.value = tgtFmt.value;
    tgtFmt.value = s;
    if (output.value) input.value = output.value;
    run();
    input.focus();
  });
  $("useOutBtn").addEventListener("click", () => {
    if (!output.value) return;
    input.value = output.value;
    srcFmt.value = tgtFmt.value;
    run();
  });
  $("exampleBtn").addEventListener("click", () => {
    srcFmt.value = "latex"; tgtFmt.value = "unicode";
    input.value = EXAMPLE;
    run();
  });
  (function () {
    const sel = $("stressSel");
    const list = window.STRESS_EXAMPLES || [];
    list.forEach((ex, k) => { const o = document.createElement("option"); o.value = String(k); o.textContent = ex.name; sel.appendChild(o); });
    sel.addEventListener("change", () => {
      if (sel.value === "") return;
      srcFmt.value = "latex"; tgtFmt.value = "unicode";
      input.value = list[Number(sel.value)].tex;
      run();
    });
  })();
  $("clearBtn").addEventListener("click", () => { input.value = ""; if (window.LMImageClear) window.LMImageClear(); run(); input.focus(); });

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 1600);
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  async function copyText(text, label) {
    if (!text) { toast("Nothing to copy"); return; }
    try { await navigator.clipboard.writeText(text); toast(label + " copied"); return; } catch (e) { /* fallback */ }
    toast(fallbackCopy(text) ? label + " copied" : "Copy failed: select the text and press Ctrl+C");
  }
  $("copyOutBtn").addEventListener("click", () => copyText(output.value, "Output"));
  $("copyInBtn").addEventListener("click", () => copyText(input.value, "Input"));
  $("pasteBtn").addEventListener("click", async () => {
    try { const t = await navigator.clipboard.readText(); if (t) { input.value = t; run(); } }
    catch (e) { toast("Press Ctrl+V in the input box to paste"); input.focus(); }
  });

  document.addEventListener("keydown", e => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); $("swapBtn").click(); }
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c") { e.preventDefault(); copyText(output.value, "Output"); }
  });

  window.__mcRun = run;
  window.__mcExample = EXAMPLE;
  run();
})();
