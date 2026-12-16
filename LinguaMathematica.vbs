' Lingua Mathematica launcher: opens the offline app in a Chrome app window (no tabs / address bar).
' Falls back to the default browser only if Google Chrome is not installed.
Option Explicit
Dim sh, fso, d, url, chrome, c
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
d = fso.GetParentFolderName(WScript.ScriptFullName)

If Not fso.FileExists(d & "\index.html") Then
  MsgBox "Lingua Mathematica could not find index.html in:" & vbCrLf & d, 16, "Lingua Mathematica"
  WScript.Quit 1
End If

url = "file:///" & Replace(Replace(d, "\", "/"), " ", "%20") & "/index.html"

chrome = ""
For Each c In Array(sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Google\Chrome\Application\chrome.exe", sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Google\Chrome\Application\chrome.exe", sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Google\Chrome\Application\chrome.exe")
  If chrome = "" And fso.FileExists(c) Then chrome = c
Next

If chrome <> "" Then
  ' Dedicated profile folder keeps the app window separate from normal Chrome windows.
  ' --allow-file-access-from-files lets the offline image reader load its model from the models folder.
  sh.Run """" & chrome & """ --app=""" & url & """ --user-data-dir=""" & d & "\chrome-profile"" --window-size=1500,1000 --allow-file-access-from-files", 1, False
Else
  sh.Run """" & d & "\index.html""", 1, False
End If
