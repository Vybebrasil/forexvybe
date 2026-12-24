# Liga ou desliga o ForexVybe no inicio do Windows (um atalho na pasta Inicializar do usuario).
# Ligar:    powershell -ExecutionPolicy Bypass -File scripts\inicio_windows.ps1
# Desligar: powershell -ExecutionPolicy Bypass -File scripts\inicio_windows.ps1 -Desligar
param([switch]$Desligar)
$raiz = Split-Path $PSScriptRoot -Parent
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'ForexLin.lnk'
if ($Desligar) { if (Test-Path $lnk) { Remove-Item $lnk }; "Desligado."; return }
$a = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$a.TargetPath = Join-Path $raiz 'iniciar_forexlin.bat'
$a.WorkingDirectory = $raiz
$a.WindowStyle = 7
$a.Description = 'ForexVybe'
$a.Save()
"Ligado: $lnk -> $($a.TargetPath)"
