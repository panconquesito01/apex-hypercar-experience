<#
.SYNOPSIS  Inicia APEX en el navegador con la gráfica elegida en Configuración (la dedicada, si hay).
.EXAMPLE   .\Iniciar-APEX.ps1            Juega la versión compilada (la compila si hace falta).
.EXAMPLE   .\Iniciar-APEX.ps1 -Multijugador Además deja entrar a otros equipos de tu red local a tus salas.
.EXAMPLE   .\Iniciar-APEX.ps1 -Desarrollo Servidor de desarrollo con recarga.
.EXAMPLE   .\Iniciar-APEX.ps1 -Detener    Detiene el servidor que inició este script.
.EXAMPLE   .\Iniciar-APEX.ps1 -SinNavegador
Si Windows bloquea scripts, ejecútalo solo para esta vez, sin tocar la política global:
  powershell -ExecutionPolicy Bypass -File .\Iniciar-APEX.ps1
#>
param([switch]$Desarrollo, [switch]$Multijugador, [switch]$Detener, [switch]$SinNavegador)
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
if ($Desarrollo -and $Multijugador) { Write-Fallo '-Multijugador usa la versión compilada; no se combina con -Desarrollo.' }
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
if ($Multijugador -and (Test-Apex $puerto)) {
  $s = Get-ServidorPropio
  if (-not $s) { Write-Fallo "ya hay un servidor de APEX en el puerto $puerto que no inició este script. Ciérralo y vuelve a intentarlo." }
  if (-not $s.red) { Write-Host 'APEX: reiniciando el servidor para abrirlo a la red local...'; Stop-Process -Id $s.pid -Confirm:$false; Wait-Process -Id $s.pid -Timeout 10 -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $estado }
}
if (Test-Apex $puerto) { Write-Host "APEX: ya había un servidor en el puerto $puerto; se reutiliza." }
else {
  if (Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue) { Write-Fallo "el puerto $puerto lo ocupa otro programa. Ciérralo e inténtalo de nuevo." }
  $registro = Join-Path $raiz '.cache'; New-Item -ItemType Directory -Force -Path $registro | Out-Null
  $orden = @("`"$vite`""); if (-not $Desarrollo) { $orden += 'preview' }
  $env:APEX_LAN = if ($Multijugador) { '1' } else { '' }
  $p = Start-Process -FilePath $node.Source -ArgumentList $orden -WorkingDirectory $raiz -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $registro 'servidor.log') -RedirectStandardError (Join-Path $registro 'servidor-errores.log')
  New-Item -ItemType Directory -Force -Path (Split-Path $estado) | Out-Null
  @{ pid = $p.Id; puerto = $puerto; inicio = $p.StartTime.ToUniversalTime().ToString('o'); red = [bool]$Multijugador } | ConvertTo-Json | Set-Content -LiteralPath $estado -Encoding UTF8
  $limite = (Get-Date).AddSeconds(30)
  while (-not (Test-Apex $puerto)) {
    if ($p.HasExited) { Write-Fallo ("el servidor se cerró al iniciar:`n" + (Get-Content -LiteralPath (Join-Path $registro 'servidor-errores.log') -Raw)) }
    if ((Get-Date) -gt $limite) { Write-Fallo 'el servidor no respondió en 30 segundos. Revisa .cache\servidor-errores.log' }
    Start-Sleep -Milliseconds 250
  }
}
$url = "http://127.0.0.1:$puerto/"
Write-Host "APEX: listo en $url" -ForegroundColor Green
if ($Multijugador) {
  $ips = @(Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address } | Where-Object { $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)' } | ForEach-Object { $_.IPAddress })
  if ($ips) { Write-Host 'Los demás equipos de tu red pueden entrar en:'; $ips | ForEach-Object { Write-Host "  http://${_}:$puerto/" -ForegroundColor Cyan } } else { Write-Host 'APEX: este equipo no está conectado a una red local.' -ForegroundColor Yellow }
  Write-Host 'Si Windows pregunta por el acceso de Node.js, permite solo redes privadas. Sin ese permiso, los demás no podrán entrar.'
}
if ($SinNavegador) { exit 0 }
& (Join-Path $raiz 'tools\launcher\navegador.ps1') -Url $url
Write-Host 'Para detener el servidor: .\Iniciar-APEX.ps1 -Detener'
