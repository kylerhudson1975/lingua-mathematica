# Makes Chrome restore the Lingua Mathematica window's last position, size and
# maximized state.
# Chrome saves an --app window's placement under the app name, which for this
# app ends in "index.html". Because that name contains a dot, Chrome stores it
# as nested objects (.../index -> html -> bounds), but when it reopens the
# window it looks for one literal key named ".../index.html" and finds nothing,
# so it falls back to a default window on the primary monitor.
# This copies the nested saved placement to the literal key Chrome reads.
# It edits only that one spot in Preferences, as text, so nothing else changes.
# Runs from LinguaMathematica.vbs right before Chrome starts. Never blocks launch.
$ErrorActionPreference = 'Stop'
try {
  $d = Split-Path -Parent $MyInvocation.MyCommand.Path
  $prefsPath = Join-Path $d 'chrome-profile\Default\Preferences'
  if (-not (Test-Path -LiteralPath $prefsPath)) { exit 0 }

  # If the app is already running, the click just focuses its window; leave its Preferences alone.
  $running = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('Lingua Mathematica\chrome-profile') -and $_.CommandLine -notmatch '--type=' })
  if ($running.Count -gt 0) { exit 0 }

  $bytes = $null
  for ($i = 0; $i -lt 10 -and -not $bytes; $i++) {
    try { $bytes = [IO.File]::ReadAllBytes($prefsPath) } catch { Start-Sleep -Milliseconds 200 }
  }
  if (-not $bytes) { exit 0 }
  $utf8 = New-Object Text.UTF8Encoding $false
  $text = $utf8.GetString($bytes)

  $outer = [regex]::Escape('"app_window_placement":{"_/C:/Users/kyler/AppData/Local/Lingua%20Mathematica/index":{"html":')
  $m = [regex]::Match($text, $outer + '(\{[^{}]*\})')
  if (-not $m.Success) { exit 0 }
  $saved = $m.Groups[1].Value
  if ($saved -notmatch '"left":' -or $saved -notmatch '"top":' -or $saved -notmatch '"right":' -or $saved -notmatch '"bottom":') { exit 0 }

  $litKey = '"_/C:/Users/kyler/AppData/Local/Lingua%20Mathematica/index.html":'
  $tailStart = $m.Index + $m.Length
  # The nested entry ends with the closing brace of ".../index":{...}.
  if ($tailStart -ge $text.Length -or $text[$tailStart] -ne '}') { exit 0 }
  $after = $tailStart + 1
  $lit = [regex]::Match($text.Substring($after), '^,\s*' + [regex]::Escape($litKey) + '(\{[^{}]*\})')
  if ($lit.Success) {
    $objStart = $after + $lit.Length - $lit.Groups[1].Length
    $new = $text.Substring(0, $objStart) + $saved + $text.Substring($objStart + $lit.Groups[1].Length)
  } else {
    $new = $text.Substring(0, $after) + ',' + $litKey + $saved + $text.Substring($after)
  }
  if ($new -eq $text) { exit 0 }

  # Validate before replacing the real file.
  Add-Type -AssemblyName System.Web.Extensions
  $ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
  $ser.MaxJsonLength = 67108864
  $ser.RecursionLimit = 1000
  $null = $ser.DeserializeObject($new)

  $tmp = $prefsPath + '.lm-placement-tmp'
  [IO.File]::WriteAllText($tmp, $new, $utf8)
  Move-Item -LiteralPath $tmp -Destination $prefsPath -Force
} catch {
  exit 0
}
exit 0
