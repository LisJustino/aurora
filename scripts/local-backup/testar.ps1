# Testa a cópia mais nova: abre com a chave e restaura num banco temporário, neste computador. Não toca no banco de verdade.
param([string]$Chave = '')
$ErrorActionPreference = 'Stop'
$base = $PSScriptRoot
$registro = Join-Path $base 'registro.txt'
$temporaria = Join-Path $base 'teste-temporario'

$copia = Get-ChildItem -LiteralPath (Join-Path $base 'copias') -Filter '*.dump.cms' | Sort-Object Name | Select-Object -Last 1
if (-not $copia) { throw 'Não há nenhuma cópia na pasta copias.' }
Write-Host "Cópia mais nova: $($copia.Name)" -ForegroundColor Cyan
if (((Get-Date) - $copia.LastWriteTime).TotalDays -gt 2) {
  Write-Host 'Atenção: ela tem mais de dois dias. Veja o motivo em registro.txt.' -ForegroundColor Yellow
}

if (-not $Chave) { $Chave = Join-Path $base 'chave-privada.pem' }
if (-not (Test-Path -LiteralPath $Chave)) { $Chave = (Read-Host 'Arraste o arquivo chave-privada.pem para cá e aperte Enter').Trim().Trim('"') }
if (-not (Test-Path -LiteralPath $Chave)) { throw 'Não achei esse arquivo de chave.' }
$Chave = (Resolve-Path -LiteralPath $Chave).ProviderPath

$config = Get-Content -LiteralPath (Join-Path $base 'conexao.json') -Raw -Encoding utf8 | ConvertFrom-Json
$env:PATH = (Join-Path (Join-Path $base 'pgsql') 'bin') + [IO.Path]::PathSeparator + $env:PATH
Remove-Item Env:OPENSSL_CONF -ErrorAction SilentlyContinue

# Sobra de um teste interrompido tem dados abertos: sai agora.
if (Test-Path -LiteralPath $temporaria) { Remove-Item -LiteralPath $temporaria -Recurse -Force }
New-Item -ItemType Directory -Path $temporaria | Out-Null
$codigo = 1
try {
  $caminhos = @((Join-Path $base 'testar-copia.sh'), $copia.FullName, $Chave, $temporaria) | ForEach-Object { $_.Replace('\', '/') }
  # O PowerShell trata qualquer aviso de um programa como erro; quem decide aqui é o código de saída.
  $ErrorActionPreference = 'Continue'
  & $config.bash $caminhos[0] $caminhos[1] $caminhos[2] $caminhos[3]
  $codigo = $LASTEXITCODE
} finally {
  Remove-Item -LiteralPath $temporaria -Recurse -Force -ErrorAction SilentlyContinue
}
if (Test-Path -LiteralPath $temporaria) { Write-Host "Apague esta pasta à mão, ela tem dados abertos: $temporaria" -ForegroundColor Red }
$resultado = if ($codigo -eq 0) { 'Teste de restauração: tudo certo com' } else { 'Teste de restauração FALHOU com' }
Add-Content -LiteralPath $registro -Value ('{0:yyyy-MM-dd HH:mm} {1} {2}' -f (Get-Date), $resultado, $copia.Name) -Encoding utf8
if ($codigo -ne 0) { Write-Host 'O teste falhou. O motivo está logo acima.' -ForegroundColor Red }
exit $codigo
