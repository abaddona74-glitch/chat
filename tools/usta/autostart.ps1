# Opens the usta together with Windows and starts it now. With -Off it is no longer opened.
param([switch]$Off)
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Chat usta.lnk'
if ($Off) {
  if (Test-Path $link) { Remove-Item $link }
  Write-Host 'Usta endi Windows bilan ochilmaydi.'
  return
}
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath = "$env:SystemRoot\System32\wscript.exe"
$shortcut.Arguments = "`"$PSScriptRoot\usta.vbs`""
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.Save()
Start-Process $shortcut.TargetPath $shortcut.Arguments
Write-Host "Usta yoqildi va Windows bilan birga ochiladi: $link"
