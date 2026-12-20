# Starts the Lingua Mathematica local helper (LinguaMathematica-server.py) if it isn't running.
# The helper listens on 127.0.0.1 only (ports 17841-17850) and serves Paste image and Open in Word.
# Runs hidden from LinguaMathematica.vbs right before Chrome starts. Never blocks or stops the launch.
$ErrorActionPreference = 'SilentlyContinue'
try {
  $d = Split-Path -Parent $MyInvocation.MyCommand.Path
  $server = Join-Path $d 'LinguaMathematica-server.py'
  if (-not (Test-Path -LiteralPath $server)) { exit 0 }
  $want = '1.5.0'
  $ports = @(17841)

  function Get-Helper($port) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri ("http://127.0.0.1:{0}/api/ping" -f $port)
      $j = $r.Content | ConvertFrom-Json
      if ($j.app -eq 'Lingua Mathematica helper') { return $j }
    } catch { }
    return $null
  }

  foreach ($p in $ports) {
    $h = Get-Helper $p
    if ($h) {
      if ($h.version -eq $want) { exit 0 }   # already running, right version
      # an older helper is running: stop it so the new one can start
      try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Method Post -Uri ("http://127.0.0.1:{0}/api/shutdown" -f $p) | Out-Null } catch { }
      Start-Sleep -Milliseconds 600
    }
  }

  # Find pythonw.exe: PATH, the usual install folders, then Film Tagger's bundled Python.
  $pyw = $null
  foreach ($c in @(Get-Command pythonw.exe -ErrorAction SilentlyContinue)) { if (-not $pyw -and $c.Source -notmatch 'WindowsApps') { $pyw = $c.Source } }
  if (-not $pyw) {
    $roots = @((Join-Path $env:LOCALAPPDATA 'Programs\Python'), $env:ProgramFiles, ${env:ProgramFiles(x86)})
    foreach ($r in $roots) {
      if ($r -and (Test-Path -LiteralPath $r)) {
        $hit = Get-ChildItem -LiteralPath $r -Directory -Filter 'Python3*' -ErrorAction SilentlyContinue | Sort-Object Name -Descending |
          ForEach-Object { Join-Path $_.FullName 'pythonw.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        if ($hit) { $pyw = $hit; break }
      }
    }
  }
  if (-not $pyw) {
    $ft = Join-Path $env:LOCALAPPDATA 'Film Tagger\python\pythonw.exe'
    if (Test-Path -LiteralPath $ft) { $pyw = $ft }
  }
  if (-not $pyw) { exit 0 }

  Start-Process -FilePath $pyw -ArgumentList ('"' + $server + '"') -WorkingDirectory $d -WindowStyle Hidden
} catch { }
exit 0
