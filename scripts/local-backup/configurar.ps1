# Liga a cópia diária neste computador. Pode rodar de novo para trocar a senha do banco; a chave é mantida.
param([string]$Tarefa = 'Aurora - copia do banco', [string]$Horario = '13:00', [string]$SslMode = 'require')
$ErrorActionPreference = 'Stop'
$base = $PSScriptRoot
$chave = Join-Path $base 'chave-privada.pem'
$certificado = Join-Path $base 'certificado.pem'

$git = (Get-Command git.exe).Source
$bash = $null
for ($pasta = Split-Path $git; $pasta; $pasta = Split-Path $pasta) {
  $candidato = Join-Path $pasta 'bin\bash.exe'
  if ((Test-Path -LiteralPath $candidato) -and (Test-Path -LiteralPath (Join-Path $pasta 'usr\bin'))) { $bash = $candidato; break }
}
if (-not $bash) { throw 'Não achei o Git Bash. Instale o Git para Windows.' }
if (-not (Test-Path -LiteralPath (Join-Path $base 'pgsql\bin\pg_dump.exe'))) { throw 'Falta a pasta pgsql com os programas do PostgreSQL 17.' }
Remove-Item Env:OPENSSL_CONF -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path (Join-Path $base 'copias') | Out-Null

Write-Host "`n1 de 4. Chave que abre as cópias" -ForegroundColor Cyan
if (Test-Path -LiteralPath $certificado) {
  Write-Host 'Já existe uma chave; ela continua valendo.'
} else {
  Write-Host 'Crie uma senha para a chave (o que você digita não aparece). Sem a chave e a senha, nenhuma cópia abre.'
  $caminhos = @($chave, $certificado) | ForEach-Object { $_.Replace('\', '/') }
  # As barras invertidas mantêm as aspas até o bash; o PowerShell 5 as tiraria.
  & $bash -c 'MSYS2_ARG_CONV_EXCL=/CN openssl req -x509 -newkey rsa:4096 -days 36500 -subj /CN=aurora-backup -keyout \"$1\" -out \"$2\"' chave $caminhos[0] $caminhos[1]
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $certificado)) {
    Remove-Item -LiteralPath $chave, $certificado -ErrorAction SilentlyContinue
    throw 'A chave não foi criada. Rode de novo.'
  }
}

Write-Host "`n2 de 4. Endereço do banco" -ForegroundColor Cyan
Write-Host 'No Supabase, abra o aurora-prod > Connect > Session pooler e copie o endereço. Não troque [YOUR-PASSWORD].'
$endereco = Read-Host 'Cole o endereço aqui'
if ($endereco -notmatch '^\s*postgres(?:ql)?://(?<user>[^:@/]+)(?::.*)?@(?<host>[^:@/]+):(?<port>\d+)/') { throw 'Esse endereço não parece ser o do Session pooler.' }
if ($Matches.port -eq '6543') { throw 'Esse é o Transaction pooler. Copie o Session pooler, que usa a porta 5432.' }
$usuario = $Matches.user -replace '^[^.]+', 'aurora_backup'
$conexao = [ordered]@{ host = $Matches.host; port = $Matches.port; user = $usuario; sslmode = $SslMode; bash = $bash }

Write-Host "`n3 de 4. Usuário que só lê" -ForegroundColor Cyan
$bytes = New-Object byte[] 32
$sorteio = [Security.Cryptography.RandomNumberGenerator]::Create()
$sorteio.GetBytes($bytes)
$sorteio.Dispose()
$senha = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$sql = @"
do `$`$ begin
  if not exists (select 1 from pg_roles where rolname = 'aurora_backup') then create role aurora_backup; end if;
end `$`$;
alter role aurora_backup login bypassrls connection limit 3 password '$senha';
grant pg_read_all_data to aurora_backup;
alter role aurora_backup set default_transaction_read_only = on;
"@
Set-Clipboard -Value $sql
Write-Host 'Copiei um comando para você. No SQL Editor do aurora-prod, cole com Ctrl+V e clique em Run.'
Write-Host 'Ele tem a senha sorteada: depois de rodar, apague esse comando do SQL Editor.'
Read-Host 'Quando aparecer "Success", aperte Enter aqui' | Out-Null
Set-Clipboard -Value ' '

# A senha fica cifrada pelo Windows: só o seu usuário, neste computador, consegue ler.
ConvertTo-SecureString $senha -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath (Join-Path $base 'senha.txt') -Encoding ascii
$conexao | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $base 'conexao.json') -Encoding utf8

Write-Host "`n4 de 4. Primeira cópia" -ForegroundColor Cyan
$powershell = Join-Path $PSHOME 'powershell.exe'
$rotina = Join-Path $base 'copiar.ps1'
& $powershell -NoProfile -ExecutionPolicy Bypass -File $rotina -Tentativas 1 -SemAviso
if ($LASTEXITCODE -ne 0) { throw 'A primeira cópia falhou, e nada foi agendado. O motivo está logo acima.' }

if (Test-Path -LiteralPath $chave) {
  Write-Host 'Digite a senha da chave para confirmar que ela abre a cópia.'
  $copia = Get-ChildItem -LiteralPath (Join-Path $base 'copias') -Filter '*.dump.cms' | Sort-Object LastWriteTime | Select-Object -Last 1
  & $bash -c 'openssl cms -decrypt -binary -inform DER -in \"$1\" -inkey \"$2\" > /dev/null' abrir $copia.FullName.Replace('\', '/') $chave.Replace('\', '/')
  if ($LASTEXITCODE -ne 0) { throw 'A chave não abriu a cópia, e nada foi agendado. Confira a senha e rode de novo.' }
}

$acao = New-ScheduledTaskAction -Execute $powershell -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$rotina`"" -WorkingDirectory $base
$gatilho = New-ScheduledTaskTrigger -Daily -At $Horario
$opcoes = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName $Tarefa -Action $acao -Trigger $gatilho -Settings $opcoes -Force | Out-Null

Write-Host "`nPronto. A cópia roda todo dia às $Horario ou, se o computador estiver desligado, quando você ligar." -ForegroundColor Green
if (Test-Path -LiteralPath $chave) {
  Write-Host "Agora guarde $chave num pendrive ou no gerenciador de senhas, confira que está lá e apague daqui."
}
