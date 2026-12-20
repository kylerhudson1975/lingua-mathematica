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

VERSION = "1.5.1"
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
        if u.path == "/api/ocr-mixed/status":
            if not origin_ok(self.headers.get("Origin")):
                return self.reply(403, {"ok": False, "reason": "forbidden"})
            return self.reply(200, mixed_status())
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
        if u.path == "/api/ocr-mixed":
            try:
                n = int(self.headers.get("Content-Length") or 0)
                if n <= 0 or n > MAX_BODY:
                    return self.reply(400, {"ok": False, "message": "The picture is empty or too large."})
                raw = self.rfile.read(n)
                ctype = (self.headers.get("Content-Type") or "").lower()
                if "application/json" in ctype:
                    import base64
                    durl = json.loads(raw.decode("utf-8")).get("image", "")
                    raw = base64.b64decode(durl.split(",", 1)[-1])
                res = ocr_mixed(raw)
                res["ok"] = True
                return self.reply(200, res)
            except LookupError as e:
                return self.reply(503, {"ok": False, "message": str(e)})
            except ValueError as e:
                return self.reply(422, {"ok": False, "message": str(e)})
            except Exception as e:
                return self.reply(500, {"ok": False, "message": "Mixed OCR failed: " + str(e)[:300]})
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

# ---------------------------------------------------------------- v1.5.1: mixed prose + math OCR through a local Ollama model
OLLAMA = "http://127.0.0.1:11434"
MIXED_MODEL = "glm-ocr"
MIXED_PROMPT = (
    "Transcribe this image exactly.\n"
    "Rules:\n"
    "- Copy the English prose verbatim, with its punctuation and paragraph breaks.\n"
    "- Wrap every inline math expression in single dollar signs: $...$\n"
    "- Put every display (standalone) equation on its own lines, wrapped in double dollar signs: $$...$$\n"
    "- Write all mathematics as LaTeX. Keep accents, subscripts, superscripts, Greek letters and bold symbols exactly as printed.\n"
    "- Do not add explanations, labels, headings or markdown code fences. Output only the transcription."
)

def ollama_json(path, payload=None, timeout=10):
    import urllib.request
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(OLLAMA + path, data=data, headers={"Content-Type": "application/json"},
                                 method="POST" if payload is not None else "GET")
    # bypass any system proxy for localhost
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))

def mixed_status():
    try:
        tags = ollama_json("/api/tags", None, 5)
    except Exception:
        return {"ok": False, "reason": "ollama-not-running", "model": MIXED_MODEL,
                "message": "Ollama isn't running. Start Ollama, then try again."}
    names = [m.get("name", "") for m in tags.get("models", [])]
    have = any(n == MIXED_MODEL or n.split(":")[0] == MIXED_MODEL for n in names)
    if not have:
        return {"ok": False, "reason": "model-missing", "model": MIXED_MODEL,
                "message": "The Ollama model " + MIXED_MODEL + " isn't installed. Run: ollama pull " + MIXED_MODEL}
    return {"ok": True, "model": MIXED_MODEL}

def clean_mixed(text):
    s = str(text or "")
    s = re.sub(r"<think>[\s\S]*?</think>", "", s).strip()
    m = re.match(r"^```[A-Za-z]*\s*\n?([\s\S]*?)\n?\s*```$", s)
    if m:
        s = m.group(1).strip()
    s = s.replace("\r\n", "\n")
    # display math written as \[ ... \] or \( ... \) -> $$ / $
    s = re.sub(r"\\\[([\s\S]*?)\\\]", lambda m: "$$" + m.group(1).strip() + "$$", s)
    s = re.sub(r"\\\(([\s\S]*?)\\\)", lambda m: "$" + m.group(1).strip() + "$", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()

# ---- v1.5.1 dark-mode preprocessing for mixed OCR (standard library only) ----
import struct, zlib

def _png_decode(data):
    """Decode a non-interlaced 8/16-bit PNG to (w, h, rows of RGB bytes). Returns None if unsupported."""
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos = 8
    w = h = depth = ctype = interlace = None
    idat = []
    plte = b""
    trns = b""
    while pos + 8 <= len(data):
        ln, typ = struct.unpack(">I4s", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + ln]
        pos += 12 + ln
        if typ == b"IHDR":
            w, h, depth, ctype, comp, filt, interlace = struct.unpack(">IIBBBBB", chunk)
        elif typ == b"PLTE":
            plte = chunk
        elif typ == b"tRNS":
            trns = chunk
        elif typ == b"IDAT":
            idat.append(chunk)
        elif typ == b"IEND":
            break
    if w is None or interlace != 0 or depth not in (1, 2, 4, 8, 16):
        return None
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(ctype)
    if channels is None:
        return None
    if ctype == 3 and depth == 16:
        return None
    raw = zlib.decompress(b"".join(idat))
    bpp = max(1, (channels * depth) // 8)
    stride = (w * channels * depth + 7) // 8
    rows = []
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ft = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 255
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif ft == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa = abs(b - c); pb = abs(a - c); pc = abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        elif ft != 0:
            return None
        prev = line
        rows.append(line)
    out = []
    maxv = (1 << depth) - 1
    for line in rows:
        rgb = bytearray(w * 3)
        if depth < 8:
            vals = []
            per = 8 // depth
            mask = maxv
            for byte in line:
                for k in range(per):
                    vals.append((byte >> (8 - depth * (k + 1))) & mask)
            vals = vals[:w * channels]
        elif depth == 16:
            vals = list(line[0::2])
            maxv8 = 255
        else:
            vals = list(line)
        for x in range(w):
            o = x * channels
            if ctype == 3:
                idx = vals[o]
                r, g, b = plte[idx * 3:idx * 3 + 3] if (idx + 1) * 3 <= len(plte) else (0, 0, 0)
                a = trns[idx] if idx < len(trns) else 255
            elif ctype in (0, 4):
                v = vals[o]
                if depth < 8:
                    v = v * 255 // maxv
                r = g = b = v
                if ctype == 4:
                    a = vals[o + 1]
                    if depth < 8:
                        a = a * 255 // maxv
                else:
                    a = 255
                    if trns and len(trns) >= 2:
                        key = struct.unpack(">H", trns[:2])[0]
                        if depth == 16:
                            key >>= 8
                        elif depth < 8:
                            key = key * 255 // maxv
                        if v == key:
                            a = 0
            else:
                r, g, b = vals[o], vals[o + 1], vals[o + 2]
                if depth == 16:
                    pass
                a = vals[o + 3] if ctype == 6 else 255
                if ctype == 2 and len(trns) >= 6:
                    kr, kg, kb = struct.unpack(">HHH", trns[:6])
                    if depth == 16:
                        kr, kg, kb = kr >> 8, kg >> 8, kb >> 8
                    if (r, g, b) == (kr, kg, kb):
                        a = 0
            if a != 255:  # composite onto white
                r = (r * a + 255 * (255 - a)) // 255
                g = (g * a + 255 * (255 - a)) // 255
                b = (b * a + 255 * (255 - a)) // 255
            rgb[x * 3] = r; rgb[x * 3 + 1] = g; rgb[x * 3 + 2] = b
        out.append(rgb)
    return w, h, out

def _png_encode_rgb(w, h, rows):
    raw = bytearray()
    for r in rows:
        raw.append(0)
        raw += r
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b""))

def _lanczos_weights(n_in, n_out, a=3):
    import math
    scale = n_in / n_out
    fscale = max(1.0, scale)
    support = a * fscale
    table = []
    for o in range(n_out):
        center = (o + 0.5) * scale
        lo = max(0, int(math.floor(center - support + 0.5)))
        hi = min(n_in, int(math.floor(center + support + 0.5)))
        ws = []
        for i in range(lo, hi):
            x = (i + 0.5 - center) / fscale
            if x == 0:
                wv = 1.0
            elif -a < x < a:
                px = math.pi * x
                wv = a * math.sin(px) * math.sin(px / a) / (px * px)
            else:
                wv = 0.0
            ws.append(wv)
        s = sum(ws) or 1.0
        table.append((lo, [v / s for v in ws]))
    return table

def _resize_lanczos(w, h, rows, nw, nh):
    # horizontal
    tw = _lanczos_weights(w, nw)
    tmp = []
    for row in rows:
        nr = bytearray(nw * 3)
        for o, (lo, ws) in enumerate(tw):
            sr = sg = sb = 0.0
            base = lo * 3
            for k, wv in enumerate(ws):
                j = base + k * 3
                sr += row[j] * wv; sg += row[j + 1] * wv; sb += row[j + 2] * wv
            nr[o * 3] = min(255, max(0, int(sr + 0.5)))
            nr[o * 3 + 1] = min(255, max(0, int(sg + 0.5)))
            nr[o * 3 + 2] = min(255, max(0, int(sb + 0.5)))
        tmp.append(nr)
    th = _lanczos_weights(h, nh)
    out = []
    for o, (lo, ws) in enumerate(th):
        nr = bytearray(nw * 3)
        acc = [0.0] * (nw * 3)
        for k, wv in enumerate(ws):
            src = tmp[lo + k]
            for j in range(nw * 3):
                acc[j] += src[j] * wv
        for j in range(nw * 3):
            nr[j] = min(255, max(0, int(acc[j] + 0.5)))
        out.append(nr)
    return out

DARK_UPSCALE_BELOW = 1400   # upscale dark captures narrower than this
DARK_UPSCALE = 2

def _dark_mode_preprocess_stdlib(img_bytes):
    """If the picture has a dark background, invert it to dark-on-white and upscale small captures 2x.
    Light pictures are returned unchanged (same bytes). Any failure returns the original bytes."""
    try:
        dec = _png_decode(img_bytes)
        if not dec:
            return img_bytes, False
        w, h, rows = dec
        border = []
        def lum(row, x):
            return (299 * row[x * 3] + 587 * row[x * 3 + 1] + 114 * row[x * 3 + 2]) // 1000
        for x in range(w):
            border.append(lum(rows[0], x)); border.append(lum(rows[h - 1], x))
        for y in range(h):
            border.append(lum(rows[y], 0)); border.append(lum(rows[y], w - 1))
        border.sort()
        if border[len(border) >> 1] >= 128:
            return img_bytes, False
        inv = [bytearray(255 - v for v in r) for r in rows]
        nw, nh = w, h
        if w < DARK_UPSCALE_BELOW:
            nw, nh = w * DARK_UPSCALE, h * DARK_UPSCALE
            inv = _resize_lanczos(w, h, inv, nw, nh)
        return _png_encode_rgb(nw, nh, inv), True
    except Exception:
        return img_bytes, False



_DARK_PS = r"""
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Drawing
  $src = [System.Drawing.Bitmap]::FromFile($env:LM_DARK_IN)
  $w = $src.Width; $h = $src.Height
  $border = New-Object System.Collections.Generic.List[int]
  for ($x = 0; $x -lt $w; $x++) {
    foreach ($y in 0, ($h - 1)) { $c = $src.GetPixel($x, $y); $border.Add([int](0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B)) }
  }
  for ($y = 0; $y -lt $h; $y++) {
    foreach ($x in 0, ($w - 1)) { $c = $src.GetPixel($x, $y); $border.Add([int](0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B)) }
  }
  $border.Sort()
  if ($border[$border.Count -shr 1] -ge 128) { $src.Dispose(); Write-Output 'light'; exit 0 }
  $scale = 1
  if ($w -lt 1400) { $scale = 2 }
  $dst = New-Object System.Drawing.Bitmap ($w * $scale), ($h * $scale)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $cm = New-Object System.Drawing.Imaging.ColorMatrix
  $cm.Matrix00 = -1; $cm.Matrix11 = -1; $cm.Matrix22 = -1; $cm.Matrix33 = 1
  $cm.Matrix40 = 1; $cm.Matrix41 = 1; $cm.Matrix42 = 1
  $ia = New-Object System.Drawing.Imaging.ImageAttributes
  $ia.SetColorMatrix($cm)
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle 0, 0, $dst.Width, $dst.Height), 0, 0, $w, $h, [System.Drawing.GraphicsUnit]::Pixel, $ia)
  $g.Dispose()
  $dst.Save($env:LM_DARK_OUT, [System.Drawing.Imaging.ImageFormat]::Png)
  $dst.Dispose(); $src.Dispose()
  Write-Output 'dark'
  exit 0
} catch {
  Write-Output ('error: ' + $_.Exception.Message)
  exit 1
}
"""

def _dark_mode_preprocess_gdi(img_bytes):
    """Windows System.Drawing version: same invert + 2x, about 0.4 s instead of several seconds. None if unavailable."""
    import tempfile
    if os.name != "nt" or not os.path.exists(POWERSHELL):
        return None
    tmp = tempfile.mkdtemp(prefix="lm-dark-")
    try:
        src = os.path.join(tmp, "in.img")
        dst = os.path.join(tmp, "out.png")
        with open(src, "wb") as f:
            f.write(img_bytes)
        env = dict(os.environ, LM_DARK_IN=src, LM_DARK_OUT=dst)
        p = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", _DARK_PS],
                           capture_output=True, timeout=30, env=env, creationflags=NO_WINDOW)
        verdict = (p.stdout or b"").decode("utf-8", "replace").strip().splitlines()
        verdict = verdict[-1].strip() if verdict else ""
        if p.returncode != 0:
            return None
        if verdict == "light":
            return img_bytes, False
        if verdict == "dark" and os.path.exists(dst):
            with open(dst, "rb") as f:
                return f.read(), True
        return None
    except Exception:
        return None
    finally:
        try:
            for n in os.listdir(tmp):
                os.remove(os.path.join(tmp, n))
            os.rmdir(tmp)
        except Exception:
            pass

def dark_mode_preprocess(img_bytes):
    """Dark-background captures are inverted to dark-on-white and, if narrower than 1400 px, enlarged 2x
    before glm-ocr sees them, so dim footer glyphs and tiny periods survive. Light captures are passed
    through byte-for-byte. Any failure falls back to the original picture."""
    try:
        r = _dark_mode_preprocess_gdi(img_bytes)
        if r is not None:
            return r
        return _dark_mode_preprocess_stdlib(img_bytes)
    except Exception:
        return img_bytes, False


_EQNUM = re.compile(r"^(?:\$)?\(\s*\d+(?:\.\d+)*[a-z]?\s*\)(?:\$)?$")

def join_equation_numbers(text):
    """A display equation's number printed at the right margin sometimes comes back on its own line
    under the equation. Put such a lone "(1.3)" back on the end of the equation line above it."""
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if _EQNUM.match(line.strip()):
            j = len(out) - 1
            while j >= 0 and not out[j].strip():
                j -= 1
            if j >= 0:
                prev = out[j].rstrip()
                if prev.endswith("$$") and prev.strip() != "$$" and prev.count("$$") >= 2 and "\\tag" not in prev:
                    num = line.strip()
                    if num.startswith("$") and num.endswith("$"):
                        num = num[1:-1].strip()
                    del out[j + 1:]
                    out[j] = prev + "  " + num
                    i += 1
                    continue
        out.append(line)
        i += 1
    return "\n".join(out)

def ocr_mixed(img_bytes):
    import base64
    st = mixed_status()
    if not st["ok"]:
        raise LookupError(st["message"])
    t0 = time.time()
    send_bytes, prepped = dark_mode_preprocess(img_bytes)
    body = {"model": MIXED_MODEL, "stream": False, "keep_alive": "30m",
            "messages": [{"role": "user", "content": MIXED_PROMPT, "images": [base64.b64encode(send_bytes).decode("ascii")]}],
            "options": {"temperature": 0, "num_ctx": 8192}}
    try:
        r = ollama_json("/api/chat", body, 600)
    except Exception as e:
        raise RuntimeError("Ollama couldn't read the picture: " + str(e)[:200])
    raw = ((r.get("message") or {}).get("content")) or ""
    text = join_equation_numbers(clean_mixed(raw))
    if not text:
        raise ValueError("The model returned no text.")
    return {"text": text, "raw": raw, "model": MIXED_MODEL, "seconds": round(time.time() - t0, 2), "darkModePreprocessed": prepped}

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
