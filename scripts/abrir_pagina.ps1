# Espera o ForexVybe responder (ate 2 min) e abre a pagina no navegador padrao.
foreach ($i in 1..120) {
  try { Invoke-WebRequest "http://127.0.0.1:8710/api/status" -UseBasicParsing -TimeoutSec 5 | Out-Null; Start-Process "http://127.0.0.1:8710"; break } catch { Start-Sleep 1 }
}
