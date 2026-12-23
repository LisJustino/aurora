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

## Estilo do código

O Prettier formata o JavaScript com aspas simples, linhas de até 120 colunas e vírgula final (veja `.prettierrc.json`). Rode `npm run format` antes de commitar. O ESLint cuida de variáveis não declaradas e não usadas.

O HTML das telas fica dentro de template literals, que o Prettier não reformata. Ao quebrar uma linha longa, quebre só entre atributos de uma tag, para não criar espaço novo no layout.

## Commits

As mensagens seguem `tipo(área): verbo no infinitivo`, em minúsculas e em português, por exemplo `fix(finanças): corrigir o fluxo de lançamentos em lote`. Os tipos usados são `feat`, `fix`, `refactor` e `docs`. O arquivo `.gitmessage` traz o modelo; para usá-lo, rode `git config commit.template .gitmessage`.
