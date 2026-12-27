# Faz a cópia do dia no computador. Quem chama é o Agendador de Tarefas, criado por configurar.ps1.
param([int]$Tentativas = 3, [int]$EsperaSegundos = 300, [switch]$SemAviso)
$base = $PSScriptRoot
$copias = Join-Path $base 'copias'
$registro = Join-Path $base 'registro.txt'
$ErrorActionPreference = 'Stop'

function Write-Registro([string]$texto) {
  $linha = '{0:yyyy-MM-dd HH:mm} {1}' -f (Get-Date), $texto
  Add-Content -LiteralPath $registro -Value $linha -Encoding utf8
  Write-Output $linha
}

function Copy-Banco {
  $config = Get-Content -LiteralPath (Join-Path $base 'conexao.json') -Raw -Encoding utf8 | ConvertFrom-Json
  $cifrada = (Get-Content -LiteralPath (Join-Path $base 'senha.txt') -Raw).Trim() | ConvertTo-SecureString
  $env:PGHOST = $config.host
  $env:PGPORT = $config.port
  $env:PGUSER = $config.user
  $env:PGSSLMODE = $config.sslmode
  $env:PGDATABASE = 'postgres'
  $env:PGCONNECT_TIMEOUT = '30'
  $env:PGPASSWORD = (New-Object Management.Automation.PSCredential 'x', $cifrada).GetNetworkCredential().Password
  $env:PATH = (Join-Path $base 'pgsql\bin') + ';' + $env:PATH
  # Sobra de uma instalação antiga do PostgreSQL pode apontar para um arquivo que não existe mais.
  Remove-Item Env:OPENSSL_CONF -ErrorAction SilentlyContinue

  # A cópia aberta passa por esta pasta e é apagada no fim. Se o computador desligou no meio, sai agora.
  $temporaria = Join-Path $base 'temporaria'
  if (Test-Path -LiteralPath $temporaria) { Remove-Item -LiteralPath $temporaria -Recurse -Force }
  New-Item -ItemType Directory -Path $temporaria | Out-Null
  try {
    $env:BACKUP_TMPDIR = $temporaria.Replace('\', '/')
    $parcial = Join-Path $temporaria 'copia.cms'
    $argumentos = @('backup-database.sh', 'certificado.pem') | ForEach-Object { (Join-Path $base $_).Replace('\', '/') }
    # O PowerShell trata qualquer aviso de um programa como erro; quem decide aqui é o código de saída.
    $ErrorActionPreference = 'Continue'
    $saida = & $config.bash $argumentos[0] $argumentos[1] $parcial.Replace('\', '/') 2>&1 | ForEach-Object { "$_" }
    $codigo = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($codigo -ne 0) { throw ($saida -join ' ') }
    $nome = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd'T'HHmm'Z'") + '.dump.cms'
    Move-Item -LiteralPath $parcial -Destination (Join-Path $copias $nome) -Force
    return $nome
  } finally {
    $env:PGPASSWORD = $null
    Remove-Item -LiteralPath $temporaria -Recurse -Force -ErrorAction SilentlyContinue
  }
}

for ($tentativa = 1; $tentativa -le $Tentativas; $tentativa++) {
  try {
    $nome = Copy-Banco
    Write-Registro "Guardada: $nome"
    # Só apaga as antigas depois de ter uma nova.
    Get-ChildItem -LiteralPath $copias -Filter '*.dump.cms' |
      Where-Object { $_.Name -match '^\d{4}-\d\d-\d\dT\d{4}Z\.dump\.cms$' -and $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
      ForEach-Object { Remove-Item -LiteralPath $_.FullName; Write-Registro "Apagada, mais de 30 dias: $($_.Name)" }
    exit 0
  } catch {
    Write-Registro "FALHOU ($tentativa de $Tentativas): $($_.Exception.Message)"
    if ($tentativa -lt $Tentativas) { Start-Sleep -Seconds $EsperaSegundos }
  }
}

if (-not $SemAviso) {
  $texto = "A cópia do banco do Aurora falhou hoje. O motivo está em:`n$registro"
  (New-Object -ComObject WScript.Shell).Popup($texto, 0, 'Cópia do Aurora', 48) | Out-Null
}
exit 1
