# Aurora

App web para organizar a rotina num lugar só: tarefas, hábitos, finanças e ciclo menstrual. Funciona no celular como PWA, em português, e o site público fica em [aurora-rotinas.com.br](https://aurora-rotinas.com.br).

## A ideia

O seu dia resolvido: abrir, ver o que precisa de você hoje, resolver ali e fechar.

**Hoje** junta tarefas, compromissos, contas, entradas e hábitos num caminho só, na ordem do relógio. Um sol em faixas mostra quanto do dia já foi.

## Como é feito

- JavaScript puro com módulos ES, sem framework. O HTML das telas é montado por funções.
- [Vite](https://vite.dev) para desenvolvimento e build.
- [Bootstrap 5](https://getbootstrap.com) pelo Sass, só com as partes usadas.
- [Supabase](https://supabase.com) para login, banco Postgres com acesso por conta (RLS) e funções de borda.
- Hospedagem estática no Cloudflare Pages. Cabeçalhos e CSP em `_headers`; `_redirects` diz quais endereços abrem o app.

## Estrutura

```
src/js/
  main.js         ponto de entrada
  site/           página inicial e o que os documentos têm em comum
  app/            telas, menu, ações e a conta aberta
  ui/             peças da tela: sol, ícones, listas, campos, gráficos
  design-system/  página com um exemplo de cada peça
  features/       regras de cada área, sem tela
  data/           cliente do Supabase, gravação da conta e junção de dois aparelhos
  services/       login, Agenda Google, lembretes
  utils/          datas, dinheiro, HTML seguro
src/css/          estilos em Sass; cores, letras e peças em design-system/
supabase/         esquema do banco, funções de borda e testes de acesso
scripts/          ícones, páginas do site, service worker e arquivos da versão no ar
tests/            testes em Node e, em tests/e2e, no navegador; tests/support faz o papel do Supabase
```

## Rodando

Precisa de Node 24.

```
npm install
npm run hooks:install
npm run dev
```

Abra `/inicio?preview` para ver o app com dados de exemplo, sem login, e `/design-system.html` para ver todas as peças. Para entrar com uma conta, copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_LOCAL_URL` e `VITE_SUPABASE_LOCAL_ANON_KEY` com o projeto Supabase de desenvolvimento.

O `hooks:install` ativa o hook de `pre-push`, que roda `npm run build` antes de cada push.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | monta o site em `dist/` |
| `npm run preview` | serve o `dist/` |
| `npm run lint` | ESLint em `src/js` |
| `npm run types` | confere os tipos escritos em JSDoc |
| `npm run format` | formata o código com o Prettier |
| `npm run format:check` | confere a formatação |
| `npm test` | testes em Node (lógica, textos, service worker, Supabase) |
| `npm run test:seo` | confere metadados e arquivos públicos no `dist/` |
| `npm run test:tela` | as telas e as peças do design system no navegador, com Playwright |
| `npm run test:site` | monta o site e passa de um app para o outro no navegador |
| `npm run brand:generate` | refaz a logo, os ícones, a imagem de compartilhar e as fotos do app instalado |
| `npm run test:supabase:concurrency` | escritas simultâneas no banco local |

Os testes `test:seo` e `test:supabase:concurrency` precisam, respectivamente, do build feito e de um Postgres local na porta 54322. O fluxo completo está em `.github/workflows/tests.yml`.

O `npm test` usa o `node --test` e roda em paralelo o `tests/run.js` e todo arquivo `tests/*-check.mjs`. Para criar um teste novo, basta criar um arquivo com esse final; ele falha se o script lançar um erro ou terminar com código diferente de zero.

## Variáveis de ambiente

Usadas no build de produção e de pré-visualização:

- `VITE_SUPABASE_TARGET`: `development` ou `production`. Fora da `main`, o Cloudflare usa sempre `development`.
- `VITE_SUPABASE_PREVIEW_URL` e `VITE_SUPABASE_PREVIEW_ANON_KEY`
- `VITE_SUPABASE_PRODUCTION_URL` e `VITE_SUPABASE_PRODUCTION_ANON_KEY`
- `VITE_GOOGLE_CALENDAR_CLIENT_ID`: client ID do Google para a integração com a Agenda.
- `VITE_PWA_ENABLED`: liga ou desliga o service worker.

O cliente só aceita URLs `https` do projeto Supabase esperado para cada ambiente.

## Banco de dados

As migrations em `supabase/migrations` são aplicadas em ordem de data. Para testar localmente:

```
supabase start
supabase db reset --local
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" --file=supabase/tests/rls_isolation.sql
```

Os dados relacionais ficam protegidos por RLS, de modo que cada conta só enxerga os próprios registros. Não há criptografia de ponta a ponta, e a política de privacidade do app (`privacy.html`) diz isso.

### Cópia diária

Todo dia, às 2h17 de Brasília, `.github/workflows/backup.yml` copia o banco de produção, cifra a cópia e a guarda num espaço privado do Cloudflare R2 por 30 dias. A cópia só abre com a chave privada, que não fica no GitHub nem no Cloudflare. Se falhar, o GitHub avisa por e-mail. O teste `tests/database-backup-check.sh` faz o caminho inteiro com dados inventados.

Ficam de fora: arquivos do Storage, funções de borda, tarefas agendadas, segredos do Vault e ajustes do painel.

Para ligar, uma vez só:

1. **Chave.** No Git Bash, numa pasta fora do repositório, rode o comando abaixo e escolha uma senha. Guarde `chave-privada.pem` e a senha em dois lugares seguros: sem elas, nenhuma cópia abre.

   ```
   env -u OPENSSL_CONF MSYS2_ARG_CONV_EXCL=/CN openssl req -x509 -newkey rsa:4096 -days 36500 -subj "/CN=aurora-backup" -keyout chave-privada.pem -out certificado.pem
   ```

2. **Usuário do banco, só de leitura.** No SQL Editor de produção, com uma senha longa criada por você:

   ```sql
   create role aurora_backup login bypassrls connection limit 3 password 'TROQUE-AQUI';
   grant pg_read_all_data to aurora_backup;
   alter role aurora_backup set default_transaction_read_only = on;
   ```

3. **Espaço no Cloudflare R2.** Crie um bucket privado, com uma regra que apague os arquivos depois de 30 dias e uma trava (bucket lock) de 14 dias. Crie um token com leitura e escrita de objetos só nesse bucket.
4. **GitHub.** Em Settings › Environments, crie `backup-prod`, aceite só a branch `main` e preencha:

   | Tipo | Nome | Valor |
   | --- | --- | --- |
   | Variable | `BACKUP_DB_HOST` | endereço do Session pooler (Supabase › Connect) |
   | Variable | `BACKUP_DB_USER` | `aurora_backup.` seguido do código do projeto |
   | Variable | `BACKUP_CERTIFICATE` | conteúdo de `certificado.pem` |
   | Variable | `BACKUP_R2_BUCKET` | nome do bucket |
   | Secret | `BACKUP_DB_PASSWORD` | senha do passo 2 |
   | Secret | `BACKUP_R2_ENDPOINT` | endereço S3 da conta no R2 |
   | Secret | `BACKUP_R2_ACCESS_KEY_ID` | do token do passo 3 |
   | Secret | `BACKUP_R2_SECRET_ACCESS_KEY` | do token do passo 3 |

5. **Primeira cópia.** Em Actions › Cópia diária do banco, use "Run workflow".

Para restaurar, crie um projeto Supabase novo e vazio, ligue as extensões `pg_cron` e `pg_net`, baixe a cópia do R2 e, com os programas do Postgres 17 instalados e as variáveis `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` e `PGDATABASE` do projeto novo, rode:

```
scripts/restore-database.sh copia.dump.cms chave-privada.pem
```

O script recusa um banco que já tenha tabelas. Depois, recrie as tarefas agendadas e os segredos, publique as funções de borda e **apague de novo as contas excluídas depois da data da cópia**. Repita a restauração num projeto de teste a cada três meses.

## Estilo do código

O Prettier formata o JavaScript com aspas simples, linhas de até 120 colunas e vírgula final (veja `.prettierrc.json`). Rode `npm run format` antes de commitar. O ESLint cuida de variáveis não declaradas e não usadas.

O HTML das telas fica dentro de template literals, que o Prettier não reformata. Ao quebrar uma linha longa, quebre só entre atributos de uma tag, para não criar espaço novo no layout.

## Commits

As mensagens seguem `tipo(área): verbo no infinitivo`, em minúsculas e em português, por exemplo `fix(finanças): corrigir o fluxo de lançamentos em lote`. Os tipos usados são `feat`, `fix`, `refactor` e `docs`. O arquivo `.gitmessage` traz o modelo; para usá-lo, rode `git config commit.template .gitmessage`.
