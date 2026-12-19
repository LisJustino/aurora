# Notas de trabalho do aurora

Leia este arquivo e o `PENDENCIAS.md` no começo de cada sessão e atualize no fim.

## Regras fixas

- Commits no nome da Elisa (LisJustino, lisjustino@gmail.com), sem co-autoria nem links de sessão.
- No máximo 1 commit por dia: junte tudo do dia num commit só.
- Mensagens no padrão `tipo(área): descrição em minúsculas`.
- Push só quando ela pedir. Branches: `main` e `develop`.
- As checagens do GitHub Actions não rodam (problema de assinatura). Rode `npm test` e `npm run lint` localmente antes de cada push.
- O aurora é gratuito e fica no nome dela como pessoa física (Elisa Justino, São Paulo - SP), sem CNPJ.
- Nada de Pomodoro nem de notificações.

## Visual

- Ideia do app: facilitar a rotina, com tudo num lugar só e sem precisar entrar em várias telas.
- Logo: "sol em leque" (meio sol com raios em gota sobre o horizonte, ao lado de "aurora"), com sol caramelo.
- Tema marrom com sol caramelo. A cor do ícone já pode ser escolhida em Ajustes → Personalização → Ícone do app.
- Um fundo só: no claro, fundo e cards brancos; no escuro, marrom. Nada de fundo colorido nem de blocos com outra cor de fundo.
- Meio sol: todo progresso usa o mesmo arco (`dayArc`, em utils/day-arc.js) dentro de um card `.sun-meter` (design-system/sun-system.css). Início, Hábitos e Dinheiro já usam. As barras das categorias de Dinheiro continuam barras, porque comparam valores e não mostram progresso.
- Cor com significado: verde (`--state-done`) = feito; vermelho = atraso ou acima do limite, só no texto. A cor de cada hábito fica no ícone dele; o círculo de marcar é igual em todo o app.
- Botão principal: um só, marrom-escuro (pêssego no escuro). O caramelo é do sol e do progresso, porque com texto branco não tem contraste.
- Único movimento de destaque: quando o último item do dia é marcado com o Início aberto, o sol fecha o arco e abre os raios (some com "menos movimento").
- Títulos só em sans. Evitar a cara de "feito por IA": sem degradês, sem cartão dentro de cartão, sem ícones em círculo pastel.
- Referências de qualidade: iFood, Serasa, Minhas Finanças, Nubank e YouTube.
- Teste no iPhone 14, em produção.

## Onde mexer

- App logado: `src/js/app/` (módulos por área: finance-view-*, forms-*, dialogs-*, settings-*).
- Estilos: `src/css/`. Testes: `tests/` (`npm test`; testes de tela com `npm run test:e2e`, só quando a mudança for visual).

## Estado atual

- 17/12/2026: commit do dia "feat(app): repaginar o aurora com a direção \"Linha do dia\"".
- 17/12/2026 (segunda rodada, enviada para main e develop no mesmo commit do dia): acabamento contra as regras de visual. Saiu o "Lembrete de vencimento" de Dinheiro (prometia aviso às 9h que não existe); Ajustes virou uma lista só, sem bolinha atrás dos ícones; topo, "⋯" de Hábitos e "Capturar" sem círculo nem sombra; dia escolhido da semana com contorno em vez de bloco pêssego; no computador, menu lateral logo abaixo do botão e conteúdo alinhado ao título; copos rápidos da Água numa linha própria e sem fundo verde.
- 17/12/2026 (terceira rodada, enviada para main e develop no mesmo commit do dia): abas principais sublinhadas, sem a faixa cinza, e abas de segundo nível só em texto; categorias de Dinheiro na paleta marrom (cores antigas salvas são trocadas pelo tom equivalente em `upgradeCategoryColor`, em core.js); `--surface-soft` do claro sem tom rosado; olho de esconder valores sem círculo.
- 17/12/2026 (quarta rodada, no mesmo commit do dia): botão "Voltar ao mês atual" abaixo do seletor de mês de Dinheiro, só quando o mês escolhido não é o atual.
- 17/12/2026 (quinta rodada, no mesmo commit do dia): círculo de marcar visível em Planejar; títulos em até duas linhas e "Prioridade alta" por escrito; em Hoje o próximo passo vem antes do aviso, que ficou sem botão escuro; arco da semana só em dia com tarefa; hoje pendente nos hábitos com contorno neutro; círculo da água sem encostar na borda.
- Ela viu "Não foi possível carregar o Aurora" no iPhone logo depois do push de 17/12. O build e o app abrem normalmente aqui, então a causa provável é a página da versão anterior pedindo arquivos apagados pela atualização. Agora o app recarrega sozinho uma vez, com o cache limpo, quando isso acontece, e "Tentar novamente" também limpa o cache (public-entry.js). Ela confirmou que voltou a abrir depois do push.

- 17/12/2026: o ícone padrão da tela de início do iPhone passou a ser o claro (creme). Quem nunca escolheu cor em Ajustes e tinha o cacau salvo passa para o creme; quem escolher uma cor fica marcado com `look.appIconChosen`.
- 17/12/2026 (quarta rodada, enviada para main e develop no mesmo commit do dia): parte 1 do levantamento de design — meio sol em Hábitos e Dinheiro, círculos de marcar iguais, botão principal único e o sol nascendo ao completar o dia.

- 17/12/2026 (quinta rodada, enviada para main e develop no commit do dia): parte 2 do levantamento — sem sino (o atalho "Novidades" em texto só aparece quando há novidade), "Aa" virou sol/lua/tela sem círculo, e Planejar e Cuidados têm um nível de abas só: o segundo virou o seletor ao lado do título (`viewPicker`, utils/view-picker.js; o global-events chama a mesma ação das abas antigas). Correções dos prints dela: evento da agenda com o e-mail grudado no título (a agenda principal agora aparece como "Agenda"); "Dia completo" com compromisso pendente (eventos contam no sol do Início, e a tarefa-espelho de evento marcado não aparece duas vezes); Listas sem os modelos repetidos embaixo; puxar para atualizar sem faixa e sem rosa; Novidades em lista simples e com a entrada de 17/12; ideias de Hábitos sem cartão dentro de cartão; barra de baixo que ficava no meio da tela depois do teclado (tentativa: rolagem mínima ao fechar o teclado, confirmar no iPhone).
- Ícone do iPhone: o iOS guarda o ícone ao adicionar à tela de início e não deixa trocar depois. Ao escolher a cor no iPhone aparece o passo a passo (apagar e adicionar de novo pelo Safari, logada).
- Logo antiga no login com Google: vem da tela de consentimento do Google Cloud (Google Auth Platform › Branding › logo do app), não do código. Ela precisa subir a logo nova lá (120×120).

- Agenda Google pedindo "Tentar de novo" a cada abertura: as contas estão guardadas no servidor (2 conexões, sem reconexão desde 11/12) e o servidor responde 200 na lista e nos tokens; quem falha é a primeira busca dos calendários no iPhone, logo na abertura. Agora o app tenta de novo sozinho (3 s, 10 s e 30 s, mostrando "Carregando suas agendas…") e também ao voltar para o app ou à internet; o aviso só aparece se tudo falhar. Erro nos eventos não conta mais como agenda desconectada. Confirmar com ela.

- 17/12/2026 (no commit do dia, main e develop): meio sol grande no Hoje, aviso mais baixo, "Feitas" recolhidas no fim; landing sem pílula e sem "solar" laranja, texto curto, "Criar conta" e prévia igual ao Hoje.

- 17/12/2026 (no commit do dia): Planejar com título e seletor juntos, semana sem caixa e com arco maior, lista com borda, "Feitas" recolhidas, Ano sem rosa e com abas sublinhadas, título de volta no computador.

- 17/12/2026 (no commit do dia): Hoje com próximo passo centralizado sob o arco, aviso de exemplos corrigido, títulos e divisórias alinhados, coluna de 720px no computador.
- 17/12/2026 (no commit do dia): revisão — "1.500" no lançamento rápido vale mil e quinhentos, conclusões à noite contam no dia certo, código morto removido; Pomodoro e lembretes/avisos saíram do app (dados do banco mantidos; função task-reminders e cron seguem no Supabase).

- 17/12/2026 (sem commit ainda): Ajustes › Preferências em lista, "Voltar" simples, ordem dos blocos só em "Reordenar".

- 17/12/2026 (no commit do dia, main e develop): modais sobem de verdade (antes apareciam de uma vez, porque o showModal rolava a camada; `.dlg-back` agora é `overflow: clip`); no computador, Ajustes abre em Perfil e o topo não repete o título; data de Dinheiro em minúsculas; "Dados e Lixeira" e "Ajuda e Sobre". Vários testes de tela (`tests/e2e`) já falhavam antes, com seletores antigos.

- 17/12/2026 (no commit do dia, main e develop): Hábitos com "Ver sugestões de hábitos" abaixo da lista ("Explorar" virou "Sugestões", já abre com as ideias); fim das páginas não fica mais atrás da barra de baixo no celular.

- 17/12/2026 (no commit do dia, main e develop): visões de Hábitos numa fileira de texto à vista (saiu o menu "Hoje"); Água numa linha; filtros de Sugestões lado a lado; "Vários de uma vez" logo abaixo do saldo; categorias sem rosa e oliva.

- 17/12/2026 (no commit do dia, main e develop): no Resumo de Dinheiro, o número grande é "Disponível no saldo" (contas, sem cartões); o livre do mês fica numa linha abaixo. Falta ver no iPhone.

- 17/12/2026 (tarde, no commit do dia, main e develop): transferência no botão Lançar; computador com Hoje em duas colunas, mesma largura nas áreas e topo fixo; títulos dentro dos cartões (Dinheiro, Hábitos, Ciclo, Diário); consultas e cartela da pílula à vista; modelos aparecem em Listas vazia; plano anual abre no ano seguinte em dezembro; trimestres em 2 colunas; nomes das cores; avisos longos ficam mais tempo. Visto só com dados de exemplo; falta conferir no site e no iPhone.

- 17/12/2026 (noite, no commit do dia, main e develop): ela escolheu "mais cor". Cores vivas em `design-system/color.css` (sol coral e dourado, ícones maiores, círculo pendente na cor do item, menu por área, categorias coloridas, botão principal terracota). Painel de acessibilidade mais visível; trocar de aba não desce mais a tela; aba Ano em lista, sem segunda fileira de abas. Isso vale acima das regras antigas de "círculo igual em todo o app" e "botão marrom-escuro".

- 17/12/2026 (no commit do dia, sem push): número do meio sol acima do horizonte; Hábitos com as visões no seletor ao lado do título; grade da Semana cabendo no iPhone; Contas com um seletor só (os dois cartões de saldo); Filtrar também no computador; Ano com um botão só ("Adicionar"); landing sem "solar e calmo".

## Como conferir visual sem login

`npx vite` e abrir `/?preview#inicio` (dados de exemplo).

- 17/12/2026 (sem commit ainda): preparo para as lojas — `capacitor.config.json` criado (appId `br.com.aurora.rotinas`), manifesto com categorias e orientação, Privacidade sem as menções a lembretes e Pomodoro que não existem mais (sem mudar a versão do texto). Ficha das lojas em `docs/lojas.md`. Testes: 81 passam.

- 2026-12-17: ajustes visuais (Contas/Metas, Cuidados, Ajustes, Ajuda, lixeira), pular hábito em outro dia, estado "Dia concluído". 

- 18/12/2026: regra nova — a cada commit que for subir, entra uma entrada nova no FIM de `src/js/features/release-history.js` (texto para quem usa o app, sem jargão) e o teste `release-notes-check.mjs` acompanha a data. Quem abre o app vê as novidades desde a última visita, da mais nova para a mais antiga, no máximo 10 itens (`MAX_PENDING_ITEMS`). Também: dá para mudar o total de parcelas de uma compra já criada (`resizeInstallments`, com teste), Agenda Google com botões e agendas em colunas iguais, e a lixeira/Ajuda/Ajustes sem repetição.

## 18/12 (parte 2)

- Edição da parcela: campos "Número desta parcela" (renumera a série) e "Total de parcelas da compra"; botão "Editar compra" no resumo.
- Resumo do mês/ano em imagem (`share-card.js`, botão "Compartilhar imagem" na revisão). Nunca inclui valores em dinheiro.
- Ajuda: "Convidar alguém". Guias de SEO: `guia-mei.html` e `guia-rotina.html`.
- Textos das lojas em `docs/lojas.md` (arquivo local, fora do Git).
- 18/12/2026: editar parcela de série mostra o erro junto ao campo (nada gravado pela metade) e quantas parcelas a série tem; avisos (toast) ficam por cima dos diálogos (popover); ficha das lojas e plano de divulgação feitos em LOJAS.md (fora do Git, o .gitignore bloqueia). Não feito: backup automático (ela mandou tirar), busca e atalhos (já existem), revisão visual do escuro (precisa de navegador).
- 18/12/2026 (revisão visual): rótulos sem espaçamento entre letras (letter-spacing 0) e textos de apoio de Início e Hábitos sem pontinho no meio (vírgula). Landing já tem data sem fixar, círculo sem pastel e botão no fim. Ficam: transições de width/height nas barras de progresso (usar transform), limpar CSS antigo e `:not(#_)`, reescrever testes de tela, excluir última parcela num toque, "faltam N parcelas".

- 18/12/2026 (sem commit ainda): movimento a partir de 19 princípios de UX — no computador o modal nasce do botão tocado (`--dlg-origin`, dialogs.js, `dialog-grow` em modals.css) e os blocos de cada tela entram em sequência de 40 ms (`route-item-in`, motion.css); ambos respeitam "menos movimento". Os 4 testes que falham já falhavam antes.

- 18/12/2026 (no commit do dia, sem push): revisão de acabamento e movimento. Hover só em aparelho com mouse (`@media (hover: hover)` em 111 regras de src/css; a que usa `:is(:hover, :active)` ficou como estava); sem borda lateral grossa em avisos do Início, check-in e barra de alterações de Ajustes (a cor agora tinge a borda toda); animação `day-pop` da landing sem quebra; entrada em sequência só nos 3 primeiros blocos. Pendente: ilustração de estado vazio e teste de 16 px da logo; raios de 24/28 px (`--r-card`, `--r-hero`) e os ~60 degradês seguem como estão, por escolha visual dela.

- 18/12/2026 (no commit do dia, sem push): primeira ilustração de estado vazio, feita à mão: `contaIllustration` em utils/illustrations.js, usada em `teachingEmptyState` (Finanças sem conta, via `illustration`); cores em `.empty-illustration` (feedback.css) seguem a paleta, claro e escuro. Teste da logo a 16 px: a silhueta funciona em uma cor e invertida; no colorido sobre fundo branco as pétalas (#F0C7A6) quase somem em 16 px.

- 18/12/2026: saiu a entrada em sequência das telas (telas comuns ficam imediatas); o modal do computador cresce de 0.98 a partir do botão tocado.

- 18/12/2026: tirei sinais de "feito por IA": ícone de brilho trocado por lâmpada (dica/descoberta), info (status da conta) e bandeira (hábitos mais constantes); listas do Ciclo ganharam borda inteira suave no lugar da borda lateral de 3px.

- 18/12/2026: favicon.svg (aba do navegador, 16 px) com pétalas mais escuras (#D98F5B) porque as claras (#F0C7A6) sumiam no fundo branco. A cor da marca `--brand-rays` e os ícones do app não mudaram.

- 18/12/2026 (sem commit): cores soltas `#fff`, `white` e `#1a120f` em `color`/`stroke` viraram `--on-solid` e novo `--on-solid-dark` (tokens.css); `#b3261e` virou `var(--bad)`. Ficam: `background: #fff` em settings/account-settings/areas, `:not(#_)`, espaços fora da escala, barras com `width` animado (largura vem inline do JS; trocar por transform pede mexer no markup e ver no navegador). Não vi no navegador.

- 18/12/2026 (sem commit, 2ª parte): `background: #fff` restantes viraram `--fixed-white` (QR, bolinha da chave, marca do calendário: brancos fixos de propósito). Saíram as transições de `width`/`height` das barras (o JS recria o HTML a cada render, então nunca animavam); sobra só a de recolher tarefa (tasks.css). Seguem: espaços fora da escala de 4 px (~500 usos), 59 `:not(#_)`, layout de Planejar › Dia, títulos de página e PF/PJ — mexem em muita regra e pedem conferir no navegador.

- 18/12/2026 (sem commit, 3ª parte): padding/margin/gap de todo o CSS encaixados na escala de 4 px com `--space-*` (1414 valores; 6→8, 10→12, 14→16, 18→20; telas ficam até ~4% mais altas, sem quebra nas capturas de 390 px e 1366 px, claro e escuro, de Hoje, Planejar, Dinheiro, Hábitos, Ciclo e Ajustes). `:not(#_)` removido de color, sun-system, areas e finance*; ficam 22 em planning.css, modals.css e preferences.css (remover em planning muda a tela; modais e preferências não estavam nas capturas). Não rodei `prettier --write` no CSS: o projeto só formata JS.

- 18/12/2026 (sem commit, 4ª parte): menus internos com borda. Novo `design-system/inner-menus.css` (importado por último): nível 1 (Resumo/Extrato/Contas/Metas, Dia/Listas/Ano, Hábitos/Diário/Ciclo, `habit-tabs`, `fin-main-seg`, `voce-seg`) numa pista com borda e opção ativa contornada na cor de destaque; nível 2 (`fin-subseg`, `plan-subseg`, `habit-subseg`, `bem-*-seg`, `annual-seg`) em pílulas com borda. Vence os sublinhados antigos de base-neutral.css e sun-system.css (que ficam sem efeito para esses menus; limpar depois). Visto em 390 px e 1366 px, claro e escuro, em Dinheiro, Planejar e Hábitos; nível 2 não conferido.

- 18/12/2026 (sem commit, 5ª parte, revisão sênior): saíram `services/account-slices.js` (vazio), a classe `AccountConflictError`, a ação `plan-capture-mic` (botão que nunca apareceu; o aviso citava "Parte 6" ao usuário) e a regra de CSS dela; 84 `export` usados só no próprio arquivo viraram locais; comentários de roadmap ("Parte N") e banners `// ---- X ----` viraram comentário simples; 949 regras de CSS (e 62 seletores) que só miravam classes sem uso em JS/HTML foram removidas, sem diferença nas 24 capturas (6 áreas × 390/1366 px × claro/escuro). Não conferido: modais, Ajustes por dentro, estados de erro. Ficam: pastas sem mudança (a estrutura atual está coerente), `@capacitor/android` e `ios` (usados ao rodar `npx cap add`), exports usados só em testes (15).

- 18/12/2026 (sem commit, 6ª parte): todos os menus (`.seg` e `.tabs` dentro de `.main`) agora são a mesma pista redonda com borda, opção ativa contornada na cor de destaque, sem cinza nem sublinhado (inner-menus.css, especificidade alta de propósito para vencer base-neutral e sun-system). Nível 1 em largura total e 44 px; os demais (Saldos/Parcelas, PF/PJ, 3/6/12 meses, subabas de Metas) na mesma pista, mais baixos. Visto em 390 px em Dinheiro (Contas, Metas), Planejar e Hábitos; Ciclo, Ajustes e computador não reconferidos depois deste ajuste.

- 18/12/2026 (sem commit, 7ª parte): apagados os estilos antigos de sublinhado em base-neutral.css (11 regras) e sun-system.css (3 regras); inner-menus.css agora usa `:root .app .main` (sem os 4 `:root`). Capturas em 3 larguras × claro/escuro de 11 telas iguais às de antes, exceto 4 px de respiro nas subabas de Metas. Sobram regras de margem/gap dos menus em finance.css, planning-my-day.css e finance-responsive.css (só layout).

## Regras do projeto

### Interface

- Tokens: `src/css/design-system/tokens.css`; cor por área: `color.css`; movimento: `motion.css`; menus internos: `inner-menus.css`. Espaços na escala de 4 px (`--space-*`), cores só por variável.
- Preview sem login: `npx vite` e `/?preview#inicio`. Capturas a 390 px e no computador, claro e escuro.
- Fundo e cards da mesma cor (branco no claro, marrom no escuro). Botão principal único, marrom-escuro (pêssego no escuro); caramelo é do sol e do progresso.
- Progresso usa o meio sol (`dayArc`). Barras só para comparar valores.
- Menus internos: todos a mesma pista redonda com borda, opção ativa contornada.
- Teste sempre no iPhone 14 (celular) e no computador.

### Código

- Stack: JavaScript puro com `// @ts-check`, Vite, CSS, Supabase, Cloudflare.
- HTML só pelo template `h`; `raw` nunca recebe texto digitado. RLS em tabela nova ou alterada. Hash de CSP em `_headers` atualizado a cada mudança de CSS ou script embutido.
- Dinheiro em centavos inteiros.
- Validação: `npm test`, `npm run lint`, `npm run format:check`, `npm run build`. O hook de push roda `tests/modules-check.mjs`, lint, `format:check` e build.
- Branches: `main` e `develop`.

### Marca e ilustração

- Logo "sol em leque" ao lado de "aurora", sol caramelo. Arquivos: `favicon.svg`, `icons/favicon-dark.svg`, `icons/`.
- Ilustrações: `src/js/utils/illustrations.js` (`contaIllustration`), cores em `.empty-illustration` (`feedback.css`), usada por `teachingEmptyState({ illustration })`.
- Favicon: pétalas em #D98F5B (as claras #F0C7A6 somem em 16 px). A cor da marca `--brand-rays` e os PNGs do app mantêm o tom claro.
