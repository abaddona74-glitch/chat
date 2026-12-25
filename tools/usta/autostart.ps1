# Opens the usta together with Windows and starts it now. With -Off it is no longer opened.
param([switch]$Off)
$startup = [Environment]::GetFolderPath('Startup')
$starter = Join-Path $startup 'Chat usta.vbs'
# Earlier it was a shortcut straight to usta.vbs, which failed while the drive was locked.
$old = Join-Path $startup 'Chat usta.lnk'
if (Test-Path $old) { Remove-Item $old }
if ($Off) {
  if (Test-Path $starter) { Remove-Item $starter }
  Write-Host 'Usta endi Windows bilan ochilmaydi.'
  return
}
# The project may be on a drive BitLocker keeps locked until someone opens it, so what waits for it lives in Startup itself.
@"
' Waits until the drive of the project is unlocked, then starts the usta. Made by tools/usta/autostart.ps1
script = "$PSScriptRoot\usta.vbs"
Set files = CreateObject("Scripting.FileSystemObject")
Do Until files.FileExists(script)
  WScript.Sleep 5000
Loop
CreateObject("WScript.Shell").Run "wscript.exe """ & script & """", 0, False
"@ | Set-Content -LiteralPath $starter -Encoding Unicode
Start-Process "$env:SystemRoot\System32\wscript.exe" "`"$starter`""
Write-Host "Usta yoqildi va Windows bilan birga ochiladi: $starter"
