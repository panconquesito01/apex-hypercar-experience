<#
.SYNOPSIS  Inicia APEX en el navegador con la tarjeta gráfica dedicada.
.EXAMPLE   .\Iniciar-APEX.ps1            Juega la versión compilada (la compila si hace falta).
.EXAMPLE   .\Iniciar-APEX.ps1 -Desarrollo Servidor de desarrollo con recarga.
.EXAMPLE   .\Iniciar-APEX.ps1 -Detener    Detiene el servidor que inició este script.
.EXAMPLE   .\Iniciar-APEX.ps1 -SinNavegador
Si Windows bloquea scripts, ejecútalo solo para esta vez, sin tocar la política global:
  powershell -ExecutionPolicy Bypass -File .\Iniciar-APEX.ps1
#>
param([switch]$Desarrollo, [switch]$Detener, [switch]$SinNavegador)
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$estado = Join-Path $raiz '.apex\server.json'
function Write-Fallo([string]$m) { Write-Host "APEX: $m" -ForegroundColor Red; exit 1 }
function Get-ServidorPropio {
  if (-not (Test-Path -LiteralPath $estado)) { return $null }
  try { $s = Get-Content -LiteralPath $estado -Raw | ConvertFrom-Json } catch { return $null }
  $p = Get-Process -Id $s.pid -ErrorAction SilentlyContinue
  if ($p -and $p.ProcessName -eq 'node' -and [math]::Abs(($p.StartTime.ToUniversalTime() - ([datetime]$s.inicio).ToUniversalTime()).TotalSeconds) -lt 5) { return $s }
  return $null
}
function Test-Apex([int]$puerto) {
  try { $r = Invoke-WebRequest -Uri "http://127.0.0.1:$puerto/" -UseBasicParsing -TimeoutSec 2; return $r.Content -match 'APEX' } catch { return $false }
}
if ($Detener) {
  $s = Get-ServidorPropio
  if ($s) { Stop-Process -Id $s.pid -Confirm:$false; Remove-Item -LiteralPath $estado; Write-Host 'APEX: servidor detenido.' } else { Write-Host 'APEX: no hay un servidor iniciado por este script.' }
  exit 0
}
if (-not (Test-Path -LiteralPath (Join-Path $raiz 'package.json'))) { Write-Fallo 'este script debe estar en la carpeta del proyecto.' }
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Write-Fallo 'no se encontró Node.js. Instala la versión LTS desde https://nodejs.org y vuelve a intentarlo.' }
$version = [int]((& $node.Source --version) -replace '^v(\d+).*', '$1')
if ($version -lt 20) { Write-Fallo "se necesita Node.js 20 o superior; tienes la versión $version." }
$vite = Join-Path $raiz 'node_modules\vite\bin\vite.js'
if (-not (Test-Path -LiteralPath $vite)) {
  Write-Host 'APEX: instalando dependencias (solo la primera vez)...'
  Push-Location -LiteralPath $raiz; try { & npm.cmd ci; if ($LASTEXITCODE) { Write-Fallo 'falló la instalación de dependencias. Revisa la conexión y el mensaje anterior.' } } finally { Pop-Location }
}
if (-not (Test-Path -LiteralPath (Join-Path $raiz 'public\assets\vehicles\ccx\lod0.glb'))) { Write-Fallo 'faltan los vehículos optimizados. Ejecuta: npm run assets:optimize' }
$puerto = if ($Desarrollo) { 5273 } else { 5274 }
if (-not $Desarrollo) {
  $indice = Join-Path $raiz 'dist\index.html'
  $fuentes = Get-ChildItem -LiteralPath (Join-Path $raiz 'src'), (Join-Path $raiz 'public') -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not (Test-Path -LiteralPath $indice) -or (Get-Item -LiteralPath $indice).LastWriteTime -lt $fuentes.LastWriteTime) {
    Write-Host 'APEX: compilando el juego...'
    Push-Location -LiteralPath $raiz; try { & npm.cmd run build; if ($LASTEXITCODE) { Write-Fallo 'la compilación falló. El detalle está arriba.' } } finally { Pop-Location }
  }
}
if (Test-Apex $puerto) { Write-Host "APEX: ya había un servidor en el puerto $puerto; se reutiliza." }
else {
  if (Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue) { Write-Fallo "el puerto $puerto lo ocupa otro programa. Ciérralo e inténtalo de nuevo." }
  $registro = Join-Path $raiz '.cache'; New-Item -ItemType Directory -Force -Path $registro | Out-Null
  $orden = @("`"$vite`""); if (-not $Desarrollo) { $orden += 'preview' }
  $p = Start-Process -FilePath $node.Source -ArgumentList $orden -WorkingDirectory $raiz -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $registro 'servidor.log') -RedirectStandardError (Join-Path $registro 'servidor-errores.log')
  New-Item -ItemType Directory -Force -Path (Split-Path $estado) | Out-Null
  @{ pid = $p.Id; puerto = $puerto; inicio = $p.StartTime.ToUniversalTime().ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath $estado -Encoding UTF8
  $limite = (Get-Date).AddSeconds(30)
  while (-not (Test-Apex $puerto)) {
    if ($p.HasExited) { Write-Fallo ("el servidor se cerró al iniciar:`n" + (Get-Content -LiteralPath (Join-Path $registro 'servidor-errores.log') -Raw)) }
    if ((Get-Date) -gt $limite) { Write-Fallo 'el servidor no respondió en 30 segundos. Revisa .cache\servidor-errores.log' }
    Start-Sleep -Milliseconds 250
  }
}
$url = "http://127.0.0.1:$puerto/"
Write-Host "APEX: listo en $url" -ForegroundColor Green
if ($SinNavegador) { exit 0 }
$navegador = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if ($navegador) {
  # Perfil propio: el indicador de GPU solo se respeta en un proceso nuevo y así no toca tu navegador habitual.
  $perfil = Join-Path $raiz '.cache\navegador'
  Start-Process -FilePath $navegador -ArgumentList '--force_high_performance_gpu', '--no-first-run', '--no-default-browser-check', "--user-data-dir=`"$perfil`"", '--start-maximized', "--app=$url"
} else { Start-Process $url; Write-Host 'APEX: no se encontró Chrome ni Edge; se abrió el navegador predeterminado (puede usar la gráfica integrada).' -ForegroundColor Yellow }
Write-Host 'Para detener el servidor: .\Iniciar-APEX.ps1 -Detener'
