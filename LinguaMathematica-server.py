# Lingua Mathematica local helper (v1.5.0)
# A tiny HTTP server on 127.0.0.1 only, started hidden by LinguaMathematica.vbs.
# It gives the app (which opens from file://) two things the browser can't do reliably:
#   GET  /api/ping              -> {"app": "Lingua Mathematica helper", "version": ...}
#   GET  /api/clipboard-image   -> the Windows clipboard picture as image/png, or 404 {"ok": false, "reason": "no-image"}
#   POST /api/open-in-word      -> MathML -> OMML (Office's MML2OMML.XSL) -> .docx in .\word-exports, opened in Word
#   POST /api/shutdown          -> stops the helper (used when a newer version replaces it)
# Standard library only. Windows' own PowerShell / .NET do the clipboard and XSLT work, so nothing extra is installed.
import json, os, re, sys, time, glob, struct, zlib, hashlib, zipfile, subprocess, threading, io
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

VERSION = "1.5.0"
APP_DIR = os.path.dirname(os.path.abspath(__file__))
PORTS = [17841]  # fixed, so the page never probes closed ports (which Chrome logs as errors)
EXPORT_DIR = os.path.join(APP_DIR, "word-exports")
KEEP_EXPORTS = 30
MAX_BODY = 20 * 1024 * 1024
NO_WINDOW = 0x08000000  # CREATE_NO_WINDOW
POWERSHELL = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")

# ---------------------------------------------------------------- PowerShell helpers
PS_CLIPBOARD = r'''
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$out = $env:LM_CLIP_OUT
$img = $null
for ($try = 0; $try -lt 6 -and -not $img; $try++) {
  try {
    $d = [System.Windows.Forms.Clipboard]::GetDataObject()
    if ($d) {
      # Prefer a real PNG stream (keeps transparency) when the copying program provided one.
      foreach ($name in @('PNG', 'image/png')) {
        if ($d.GetDataPresent($name, $false)) {
          $s = $d.GetData($name, $false)
          if ($s -is [System.IO.Stream]) {
            $s.Position = 0
            $fs = [System.IO.File]::Create($out); $s.CopyTo($fs); $fs.Close()
            if ((Get-Item -LiteralPath $out).Length -gt 8) { [Console]::Out.Write('png'); exit 0 }
          } elseif ($s -is [byte[]] -and $s.Length -gt 8) {
            [System.IO.File]::WriteAllBytes($out, $s); [Console]::Out.Write('png'); exit 0
          }
        }
      }
      if ([System.Windows.Forms.Clipboard]::ContainsImage()) { $img = [System.Windows.Forms.Clipboard]::GetImage() }
      if (-not $img -and [System.Windows.Forms.Clipboard]::ContainsFileDropList()) {
        foreach ($f in [System.Windows.Forms.Clipboard]::GetFileDropList()) {
          if ($f -match '\.(png|jpe?g|webp|bmp|gif|tiff?)$' -and (Test-Path -LiteralPath $f)) {
            try { $img = [System.Drawing.Image]::FromFile($f) } catch { $img = $null }
            if ($img) { break }
          }
        }
      }
    }
  } catch { Start-Sleep -Milliseconds 150 }
}
if (-not $img) { [Console]::Out.Write('none'); exit 0 }
try {
  $img.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  [Console]::Out.Write('image')
} finally { $img.Dispose() }
'''

PS_XSLT = r'''
$ErrorActionPreference = 'Stop'
$in = $env:LM_MML_IN; $out = $env:LM_OMML_OUT; $xsl = $env:LM_XSL
$t = New-Object System.Xml.Xsl.XslCompiledTransform
$t.Load($xsl)
$rs = New-Object System.Xml.XmlReaderSettings
$rs.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
$rs.XmlResolver = $null
$xr = [System.Xml.XmlReader]::Create($in, $rs)
$settings = $t.OutputSettings.Clone()
$settings.Encoding = New-Object System.Text.UTF8Encoding($false)
$settings.OmitXmlDeclaration = $true
$xw = [System.Xml.XmlWriter]::Create($out, $settings)
try { $t.Transform($xr, $null, $xw) } finally { $xw.Close(); $xr.Close() }
'''

def run_ps(script, env_extra, timeout=60):
    env = dict(os.environ)
    env.update(env_extra)
    p = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-Command", script],
                       capture_output=True, timeout=timeout, env=env, creationflags=NO_WINDOW)
    return p.returncode, p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()

def clipboard_png():
    """Returns PNG bytes, or None if the clipboard holds no picture."""
    tmp = os.path.join(APP_DIR, "word-exports", ".clipboard-%d.png" % threading.get_ident())
    os.makedirs(EXPORT_DIR, exist_ok=True)
    try:
        if os.path.exists(tmp): os.remove(tmp)
        code, out, err = run_ps(PS_CLIPBOARD, {"LM_CLIP_OUT": tmp}, timeout=30)
        if code != 0:
            raise RuntimeError(err or ("PowerShell exited with " + str(code)))
        if out.endswith("none") or not os.path.exists(tmp):
            return None
        with open(tmp, "rb") as f:
            data = f.read()
        if data[:8] == b"\x89PNG\r\n\x1a\n":
            return data
        return None
    finally:
        try:
            if os.path.exists(tmp): os.remove(tmp)
        except OSError:
            pass

# ---------------------------------------------------------------- MathML -> OMML -> docx
def find_xsl():
    roots = []
    for v in ("ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"):
        p = os.environ.get(v)
        if p and p not in roots: roots.append(p)
    cands = []
    for r in roots:
        for pat in (r"Microsoft Office\root\Office*\MML2OMML.XSL", r"Microsoft Office\Office*\MML2OMML.XSL",
                    r"Microsoft Office*\root\Office*\MML2OMML.XSL"):
            cands += glob.glob(os.path.join(r, pat))
    cands = [c for c in cands if os.path.isfile(c)]
    cands.sort(key=lambda c: os.path.getmtime(c), reverse=True)
    return cands[0] if cands else None

def find_word():
    roots = []
    for v in ("ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"):
        p = os.environ.get(v)
        if p and p not in roots: roots.append(p)
    for r in roots:
        for pat in (r"Microsoft Office\root\Office*\WINWORD.EXE", r"Microsoft Office\Office*\WINWORD.EXE"):
            if glob.glob(os.path.join(r, pat)): return True
    try:
        import winreg
        for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
            try:
                k = winreg.OpenKey(hive, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Winword.exe")
                path = winreg.QueryValue(k, None)
                if path and os.path.isfile(path.strip('"')): return True
            except OSError:
                pass
    except ImportError:
        pass
    return False

M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

def mathml_to_omml(mathml):
    xsl = find_xsl()
    if not xsl:
        raise LookupError("Microsoft Office's MathML converter (MML2OMML.XSL) wasn't found. Open in Word needs Microsoft Word installed.")
    os.makedirs(EXPORT_DIR, exist_ok=True)
    tag = "%d-%d" % (os.getpid(), threading.get_ident())
    src = os.path.join(EXPORT_DIR, ".mml-%s.xml" % tag)
    dst = os.path.join(EXPORT_DIR, ".omml-%s.xml" % tag)
    try:
        with open(src, "w", encoding="utf-8") as f:
            f.write(mathml)
        code, out, err = run_ps(PS_XSLT, {"LM_MML_IN": src, "LM_OMML_OUT": dst, "LM_XSL": xsl}, timeout=60)
        if code != 0 or not os.path.exists(dst):
            msg = err.splitlines()[0] if err else "the conversion failed"
            m = re.search(r"(The '.*?' .*|.*element.*|.*character.*)", err)
            raise ValueError("Word's MathML converter couldn't read this MathML. " + (m.group(1) if m else msg)[:300])
        with open(dst, "r", encoding="utf-8-sig") as f:
            return f.read()
    finally:
        for p in (src, dst):
            try:
                if os.path.exists(p): os.remove(p)
            except OSError:
                pass

def wrap_omml(omml):
    omml = re.sub(r"^\s*<\?xml[^>]*\?>", "", omml).strip()
    # make sure the m namespace is declared on the root we embed
    if "<m:oMathPara" in omml[:200]:
        root_is_para = True
    else:
        root_is_para = False
    if 'xmlns:m=' not in omml[:400]:
        omml = re.sub(r"^<(m:oMath(?:Para)?)", r'<\1 xmlns:m="%s"' % M_NS, omml, count=1)
    if root_is_para:
        # add left justification to the existing paragraph
        if "<m:oMathParaPr" not in omml:
            omml = re.sub(r"(<m:oMathPara(?:\s[^>]*)?>)", r'\1<m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>', omml, count=1)
        return omml
    if not omml.startswith("<m:oMath"):
        raise ValueError("The conversion produced no equation.")
    return '<m:oMathPara xmlns:m="%s"><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>' % M_NS + omml + "</m:oMathPara>"

AMP_RUN = '<m:r><m:t>&amp;</m:t></m:r>'

def _direct_children(s, start, end):
    """Top-level child elements of the element whose content is s[start:end]. Returns (name, a, b) spans."""
    out = []
    i = start
    tag = re.compile(r"<(/?)([A-Za-z0-9:]+)([^>]*?)(/?)>")
    while True:
        m = tag.search(s, i, end)
        if not m: break
        if m.group(1):
            break
        name = m.group(2)
        if m.group(4):  # self-closing
            out.append((name, m.start(), m.end()))
            i = m.end(); continue
        depth = 1
        j = m.end()
        while depth:
            n = tag.search(s, j, end)
            if not n: return out
            if n.group(1): depth -= 1
            elif not n.group(4): depth += 1
            j = n.end()
        out.append((name, m.start(), j))
        i = j
    return out

def left_align_stacks(omml):
    """v1.5.0: rows of a left-aligned stack start with <maligngroup/>. Office's MML2OMML.XSL treats the
    first alignment point of an equation-array row as implied and writes nothing for it, and Word then
    centres each line of the array. Put alignment marks (&) back at the start of every row of every
    equation array (nested ones too), which makes Word start all those lines at the same left position."""
    spans = []
    def visit(start, end):
        for name, a, b in _direct_children(omml, start, end):
            if name == "m:eqArr":
                open_end = omml.index(">", a) + 1
                kids = _direct_children(omml, open_end, b)
                k = 0
                while k < len(kids) and kids[k][0] == "m:eqArrPr":
                    k += 1
                # Word pairs alignment marks across rows; an odd count switches sides. Use two.
                marks = AMP_RUN
                for kn, ka, kb in kids[k:]:
                    if kn != "m:e": continue
                    inner_a = omml.index(">", ka) + 1
                    if omml[ka:inner_a].endswith("/>"):
                        continue  # empty spacer row: keep it empty
                    if re.match(r"\s*<m:r>\s*<m:t[^>]*>&amp;", omml[inner_a:kb]):
                        continue
                    spans.append((inner_a, marks))
            visit(a + 1, b)
    visit(0, len(omml))
    for pos, marks in sorted(spans, reverse=True):
        omml = omml[:pos] + marks + omml[pos:]
    return omml

def xml_escape(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

def build_docx(path, omml_para, title):
    ct = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="xml" ContentType="application/xml"/>'
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
          '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
          '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
          '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
          '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
          '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
            '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
            '</Relationships>')
    drels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
             '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
             '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
             '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
             '</Relationships>')
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<w:styles xmlns:w="%s"><w:docDefaults><w:rPrDefault><w:rPr>'
              '<w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:eastAsia="Cambria Math" w:cs="Cambria Math"/>'
              '<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault>'
              '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
              '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
              '</w:styles>') % W_NS
    settings = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:settings xmlns:w="%s" xmlns:m="%s"><m:mathPr><m:mathFont m:val="Cambria Math"/>'
                '<m:brkBin m:val="before"/><m:brkBinSub m:val="--"/><m:smallFrac m:val="0"/><m:dispDef/>'
                '<m:lMargin m:val="0"/><m:rMargin m:val="0"/><m:defJc m:val="centerGroup"/><m:wrapIndent m:val="1440"/>'
                '<m:intLim m:val="subSup"/><m:naryLim m:val="undOvr"/></m:mathPr>'
                '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>'
                '</w:settings>') % (W_NS, M_NS)
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    core = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
            'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>%s</dc:title>'
            '<dc:creator>Lingua Mathematica</dc:creator><cp:lastModifiedBy>Lingua Mathematica</cp:lastModifiedBy>'
            '<dcterms:created xsi:type="dcterms:W3CDTF">%s</dcterms:created>'
            '<dcterms:modified xsi:type="dcterms:W3CDTF">%s</dcterms:modified></cp:coreProperties>') % (xml_escape(title), now, now)
    app = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
           '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
           '<Application>Lingua Mathematica %s</Application></Properties>') % VERSION
    doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
           '<w:document xmlns:w="%s" xmlns:m="%s"><w:body><w:p><w:pPr><w:jc w:val="left"/></w:pPr>%s</w:p>'
           '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>'
           '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>'
           '</w:sectPr></w:body></w:document>') % (W_NS, M_NS, omml_para)
    tmp = path + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in (("[Content_Types].xml", ct), ("_rels/.rels", rels), ("word/document.xml", doc),
                           ("word/_rels/document.xml.rels", drels), ("word/styles.xml", styles),
                           ("word/settings.xml", settings), ("docProps/core.xml", core), ("docProps/app.xml", app)):
            z.writestr(name, data.encode("utf-8"))
    os.replace(tmp, path)

def tidy_exports():
    try:
        files = sorted(glob.glob(os.path.join(EXPORT_DIR, "equation-*.docx")), key=os.path.getmtime, reverse=True)
        for old in files[KEEP_EXPORTS:]:
            try: os.remove(old)
            except OSError: pass  # open in Word right now; try again next time
        for junk in glob.glob(os.path.join(EXPORT_DIR, ".*.xml")) + glob.glob(os.path.join(EXPORT_DIR, ".clipboard-*.png")):
            try:
                if time.time() - os.path.getmtime(junk) > 3600: os.remove(junk)
            except OSError: pass
    except OSError:
        pass

def safe_name(title):
    s = re.sub(r"[^A-Za-z0-9 _-]+", "", title or "").strip().replace(" ", "-")
    return s[:40]

def open_in_word(mathml, title, do_open=True):
    mathml = (mathml or "").strip()
    if not mathml or "<math" not in mathml:
        raise ValueError("There is no MathML to open in Word.")
    if not find_word():
        raise LookupError("Microsoft Word wasn't found on this computer.")
    omml = wrap_omml(mathml_to_omml(mathml))
    if "maligngroup" in mathml:
        omml = left_align_stacks(omml)
    # sanity: must be well-formed XML before it goes into the document
    import xml.dom.minidom
    xml.dom.minidom.parseString(omml.encode("utf-8"))
    os.makedirs(EXPORT_DIR, exist_ok=True)
    tidy_exports()
    stem = safe_name(title)
    base = "equation-" + time.strftime("%Y%m%d-%H%M%S") + ("-" + stem if stem else "")
    path = os.path.join(EXPORT_DIR, base + ".docx")
    n = 2
    while os.path.exists(path):
        path = os.path.join(EXPORT_DIR, "%s-%d.docx" % (base, n)); n += 1
    build_docx(path, omml, title or "Lingua Mathematica equation")
    if do_open:
        os.startfile(path)
    return path

# ---------------------------------------------------------------- HTTP
def origin_ok(origin):
    if origin is None or origin == "null" or origin == "file://" or origin.startswith("file://"):
        return True  # file:// pages send "null", "file://" (Chrome 1xx) or nothing
    return bool(re.match(r"^http://(127\.0\.0\.1|localhost)(:\d+)?$", origin))

class H(BaseHTTPRequestHandler):
    server_version = "LinguaMathematicaHelper/" + VERSION
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def cors(self):
        origin = self.headers.get("Origin")
        if origin_ok(origin):
            self.send_header("Access-Control-Allow-Origin", origin if origin else "*")
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")

    def reply(self, code, body, ctype="application/json; charset=utf-8"):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/api/ping":
            return self.reply(200, {"ok": True, "app": "Lingua Mathematica helper", "version": VERSION, "pid": os.getpid(),
                                    "word": find_word(), "xsl": bool(find_xsl())})
        if u.path == "/api/clipboard-image":
            if not origin_ok(self.headers.get("Origin")):
                return self.reply(403, {"ok": False, "reason": "forbidden"})
            try:
                png = clipboard_png()
            except Exception as e:
                return self.reply(500, {"ok": False, "reason": "error", "message": str(e)[:300]})
            if not png:
                return self.reply(204, b"", "image/png")  # no picture on the clipboard
            return self.reply(200, png, "image/png")
        return self.reply(404, {"ok": False, "reason": "not-found"})

    def do_POST(self):
        u = urlparse(self.path)
        if not origin_ok(self.headers.get("Origin")):
            return self.reply(403, {"ok": False, "reason": "forbidden"})
        if u.path == "/api/shutdown":
            self.reply(200, {"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        if u.path == "/api/open-in-word":
            try:
                n = int(self.headers.get("Content-Length") or 0)
                if n <= 0 or n > MAX_BODY:
                    return self.reply(400, {"ok": False, "message": "The MathML is empty or too large."})
                raw = self.rfile.read(n)
                ctype = (self.headers.get("Content-Type") or "").lower()
                if "application/json" in ctype:
                    data = json.loads(raw.decode("utf-8"))
                    mathml, title = data.get("mathml", ""), data.get("title", "")
                    do_open = data.get("open", True) is not False
                else:
                    mathml, title, do_open = raw.decode("utf-8"), "", True
                q = parse_qs(u.query)
                if q.get("open") == ["0"]:
                    do_open = False
                path = open_in_word(mathml, title, do_open)
                return self.reply(200, {"ok": True, "path": path, "opened": do_open})
            except LookupError as e:
                return self.reply(501, {"ok": False, "message": str(e)})
            except ValueError as e:
                return self.reply(422, {"ok": False, "message": str(e)})
            except Exception as e:
                return self.reply(500, {"ok": False, "message": "Couldn't make the Word document: " + str(e)[:300]})
        return self.reply(404, {"ok": False, "reason": "not-found"})

def main():
    for port in PORTS:
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", port), H)
        except OSError:
            continue
        srv.daemon_threads = True
        srv.serve_forever()
        return
    sys.exit(1)

if __name__ == "__main__":
    main()
