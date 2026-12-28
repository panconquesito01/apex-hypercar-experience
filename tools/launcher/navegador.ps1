<#
.SYNOPSIS  Abre la ventana de APEX con la gráfica guardada en .cache\gpu.json (dedicada si no hay elección).
.PARAMETER Reabrir  Cierra antes la ventana de APEX: Chrome solo elige la GPU al arrancar.
#>
param([Parameter(Mandatory)][string]$Url, [switch]$Reabrir)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path (Split-Path $PSScriptRoot)
# Perfil propio: el indicador de GPU solo se respeta en un proceso nuevo y así no toca tu navegador habitual.
$perfil = Join-Path $raiz '.cache\navegador'
$navegador = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $navegador) { Start-Process $Url; Write-Host 'APEX: no se encontró Chrome ni Edge; se abrió el navegador predeterminado (no se puede elegir la gráfica).' -ForegroundColor Yellow; exit 0 }
function Get-ProcesoApex { Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($perfil) -and $_.CommandLine -notmatch '--type=' } }
if ($Reabrir) {
  # Cierre normal, nunca forzado, y solo del proceso que usa el perfil de APEX: así se guarda la partida.
  # Chrome puede tardar más de 10 s en salir; si la ventana nueva se abriera antes, se uniría al proceso viejo.
  $propios = @(Get-ProcesoApex | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue })
  $limite = (Get-Date).AddSeconds(30)
  while ((Get-Date) -lt $limite -and ($propios = @($propios | Where-Object { -not $_.HasExited }))) {
    foreach ($p in $propios) { $p.Refresh(); if (-not $p.HasExited -and $p.MainWindowHandle -ne 0) { [void]$p.CloseMainWindow() } }
    Start-Sleep -Milliseconds 300
  }
}
$gpu = 'dedicated'
try { $gpu = (Get-Content -LiteralPath (Join-Path $raiz '.cache\gpu.json') -Raw | ConvertFrom-Json).choice } catch { $gpu = 'dedicated' }
$indicador = if ($gpu -eq 'integrated') { '--force_low_power_gpu' } else { '--force_high_performance_gpu' }
$opciones = @($indicador, '--no-first-run', '--no-default-browser-check', "--user-data-dir=`"$perfil`"", '--start-maximized', "--app=$Url`?ventana")
if ($env:APEX_CHROME_ARGS) { $opciones += $env:APEX_CHROME_ARGS } # solo para pruebas
foreach ($intento in 1..3) {
  Start-Process -FilePath $navegador -ArgumentList $opciones
  Start-Sleep -Seconds 2
  if (Get-ProcesoApex) { break }
}
