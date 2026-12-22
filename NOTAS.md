# Notas de trabalho do aurora

Leia este arquivo e o `PENDENCIAS.md` no começo de cada sessão e atualize no fim.

## Regras fixas

- Commits no nome da Elisa (LisJustino, lisjustino@gmail.com).
- No máximo 1 commit por dia: junte tudo do dia num commit só.
- Mensagens no padrão `tipo(área): descrição em minúsculas`.
- Push só quando ela pedir. Branches: `main` e `develop`.
- As checagens do GitHub Actions não rodam (problema de assinatura). Rode `npm test` e `npm run lint` localmente antes de cada push.
- O aurora é gratuito e fica no nome dela como pessoa física (Elisa Justino, São Paulo - SP), sem CNPJ.
- Nada de Pomodoro. Notificações só os Lembretes opcionais, desligados por padrão (decisão de 21/12/2026); nada de sino nem ponto vermelho.

## Visual

- Ideia do app: facilitar a rotina, com tudo num lugar só e sem precisar entrar em várias telas.
- Logo: "sol em leque" (meio sol com raios em gota sobre o horizonte, ao lado de "aurora"), com sol caramelo.
- Tema marrom com sol caramelo. A cor do ícone já pode ser escolhida em Ajustes → Personalização → Ícone do app.
- Um fundo só: fundo e cards com a mesma cor (`--bg`), creme no claro e marrom no escuro. Dentro de `.app .main`, `--surface` vale `--bg`. Nada de fundo colorido nem de blocos com outra cor de fundo.
- Meio sol: todo progresso usa o mesmo arco (`dayArc`, em utils/day-arc.js) dentro de um card `.sun-meter` (design-system/sun-system.css). Início, Hábitos e Dinheiro já usam. As barras das categorias de Dinheiro continuam barras, porque comparam valores e não mostram progresso.
- Cor com significado: verde (`--state-done`) = feito; vermelho = atraso ou acima do limite, só no texto. A cor de cada hábito fica no ícone dele; o círculo de marcar é igual em todo o app.
- Botão principal: terracota (`--btn-brand`), com texto branco no claro e escuro no tema escuro. O "+" (FAB) é marrom (`--btn`). Ver "Sistema de cores" no fim.
- Único movimento de destaque: quando o último item do dia é marcado com o Início aberto, o sol fecha o arco e abre os raios (some com "menos movimento").
- Movimentos de uso (20/12/2026), todos com no máximo 400 ms e desligados com "menos movimento": check do hábito se desenha e pulsa; valores grandes de Dinheiro contam até o número novo (`animateCounters`, em utils/motion.js; o `money()` de shell.js grava `data-cents`); abas deslizam o conteúdo para o lado escolhido (`slideTabContent`); linha ou cartão tocado abre o modal a partir de si no celular (`expandDialogFromSource`; origens em `EXPAND_SOURCES`, dialogs.js).
- Títulos só em sans. Evitar o visual genérico: sem degradês, sem cartão dentro de cartão, sem ícones em círculo pastel.
- Referências de qualidade: iFood, Serasa, Minhas Finanças, Nubank e YouTube.
- Teste no iPhone 14, em produção.

## Onde mexer

- App logado: `src/js/app/` (módulos por área: finance-view-*, forms-*, dialogs-*, settings-*).
- Estilos: `src/css/`. Testes: `tests/` (`npm test`; testes de tela essenciais com `npm run test:tela`, cerca de 1 min, sozinho e antes de subir mudança de tela; a coleção antiga, `npm run test:e2e`, tem vários testes com seletores velhos).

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

- 19/12/2026 (sem commit ainda): auditoria do Design System de cores concluída em 5 etapas, todas aprovadas por ela. (1) fundo creme `#fbf8f6`, borda de cartão mais visível, contador de Planejar com contraste. (2) aliases `--terracota`, `--fin`, `--agua`, `--hab` apontando para `--area-*`, sem mudança visual. (3) menu de baixo por área (sol, terracota, dourado, rosa), água `#3f7595`, barras de Dinheiro em `--cat-1..5` com `--bad` vindo do JS. (4) erros todos em `--bad`, letra do avatar legível nas 11 paletas, botão principal com hover e desativado, `--on-fill`, correções de contraste no Ciclo. (5) `--shadow-ink`, bloco de reserva do escuro espelhado e protegido por teste, `--sun-ui`, documentação em "Sistema de cores". Validação final: 85 testes passam, lint, format e build ok; varredura de texto sem falhas em 5 telas, claro e escuro, 390 e 1366 px; Ciclo com 32 telas sem falhas. Continuam abertas (em PENDENCIAS.md): conferir no iPhone, `#a3434e` literal em areas.css, `--on-btn` do alto contraste escuro, `--rosa` × `--area-cycle`, `.unsynced-dot`, banner rosa e cores próprias de landing/conta/carregamento.

- 21/12/2026: o "+" lê a frase com um leitor só (`readCapture`, em app/capture-read.js), usado na prévia e no salvamento. Entende duas coisas na mesma frase, parcelas, valor por extenso, vários dias da semana e sintomas do Ciclo (só com o Ciclo ligado e autorizado). Na dúvida, não separa. O lint barra nomes soltos do navegador, como `focus`. Falta ela conferir no iPhone.

- 21/12/2026: a moldura do app (menu lateral, topo, barra de baixo e "+") mora só em `components/shell.css`; as regras antigas saíram de screens, glass, base-neutral e navigation-responsive. No celular o topo mostra o sol e "aurora"; ao rolar, o nome da tela entra no lugar. Falta ela conferir no iPhone, claro e escuro, e a barra com o teclado aberto.

- 21/12/2026 (sem commit ainda): Finanças com uma fileira só de quatro abas: Resumo, Extrato, Orçamento e Contas (`utils/area-tabs.js`, `components/area-tabs.css`). O que é detalhe (relatórios, gastos, cartões, limites, fixos, objetivos) abre em página própria com o voltar no alto e endereço (`/financas?tela=limites`; nomes em `features/finance/pages.js`). Regra: nunca uma segunda fileira de abas nem seletor ao lado do título. A lista no formato de Ajustes foi testada e ela não gostou. Planejar (Semana, Mês, Ano, Listas) e Cuidados (Hábitos, Diário, Ciclo) seguem o mesmo formato, com as páginas em `features/area-pages.js` e os links de detalhe num cartão no fim da aba; o endereço acompanha o estado (`syncAreaPageAddress` em app/render.js). O seletor ao lado do título (`view-picker`) deixou de existir. Sobraram estilos das abas antigas de Finanças para limpar.

## Como conferir visual sem login

`npx vite` e abrir `/?preview#inicio` (dados de exemplo).

- 17/12/2026 (sem commit ainda): preparo para as lojas — `capacitor.config.json` criado (appId `br.com.aurora.rotinas`), manifesto com categorias e orientação, Privacidade sem as menções a lembretes e Pomodoro que não existem mais (sem mudar a versão do texto). Ficha das lojas em `docs/lojas.md`. Testes: 81 passam.

- 2026-12-17: ajustes visuais (Contas/Metas, Cuidados, Ajustes, Ajuda, lixeira), pular hábito em outro dia, estado "Dia concluído". 

- 18/12/2026: regra nova — a cada commit que for subir, entra uma entrada nova no FIM de `src/js/data/release-history.json` (texto para quem usa o app, sem jargão) e o teste `release-notes-check.mjs` acompanha a data. Quem abre o app vê as novidades desde a última visita, da mais nova para a mais antiga, no máximo 10 itens (`MAX_PENDING_ITEMS`). Também: dá para mudar o total de parcelas de uma compra já criada (`resizeInstallments`, com teste), Agenda Google com botões e agendas em colunas iguais, e a lixeira/Ajuda/Ajustes sem repetição.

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

- 18/12/2026: tirei sinais de visual genérico: ícone de brilho trocado por lâmpada (dica/descoberta), info (status da conta) e bandeira (hábitos mais constantes); listas do Ciclo ganharam borda inteira suave no lugar da borda lateral de 3px.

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
- Fundo e cards da mesma cor (creme no claro, marrom no escuro). Botão principal terracota e "+" marrom (ver "Sistema de cores"); o sol e o progresso têm cor própria.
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

## Sistema de cores

Arquivos: `src/css/design-system/tokens.css` (tokens e temas), `color.css` (cor por área, menu, barras), `sun-system.css` (estados e botão principal), `base-neutral.css` (`--btn-brand`). Regra de ouro: cor só por variável; nada de hex solto em componente.

### Temas

- Claro é o `:root`. Escuro é `:root[data-theme="dark"]`. O app sempre grava `data-theme` (render.js e public-controls.js), mesmo no modo "sistema".
- `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }` é a reserva para antes do JS (primeira pintura) e para falha do JS. Ela é espelho exato do bloco escuro, mais `--canvas-initial`. O teste `tests/theme-fallback-check.mjs` falha se os dois divergirem: ao mudar um token escuro, copie o mesmo valor para o bloco da media query.
- Alto contraste (`data-contrast="high"`): Planejar, Hábitos, Dinheiro e Ciclo usam `--accent` direto; a Água usa 55% de `--accent` com `--ink` (`color-mix`). Por isso o menu de baixo fica quase numa cor só.
- Fundo `--bg` #fbf8f6 (claro) e #1a110e (escuro); cartões `--surface` #fff e #1a110e. Texto `--ink` #2b1a13 / #f7ece8; apoio `--muted` #7a5c53 / #b99f96.
- Diferenças claro × escuro são de propósito: escuro usa tons mais claros das áreas, sombra preta e botão pêssego (`--btn` = `--accent`).

### Paletas personalizáveis

- 11 paletas em `src/js/features/appearance/palettes.js` definem `--p` e `--pd`. Delas saem `--accent`, `--cacau` (`--pd` no claro, `--accent` no escuro), `--btn` e a barra "cacau" das categorias. Nada mais muda com a paleta: áreas, estados e botão principal são fixos.
- A cor do avatar vem da paleta (`--profile-avatar-color`); a letra usa `--profile-avatar-ink` (55% da cor + `--ink`) e passa de 4,8:1 nas 11 paletas, claro e escuro.

### Áreas (identidade)

| Área | Token | Claro | Escuro | Texto sobre o preenchimento |
| --- | --- | --- | --- | --- |
| Planejar (terracota) | `--area-plan` | #c9735d | #e08c78 | `--on-area-plan` |
| Hábitos (verde) | `--area-habits` | #627d4a | #87aa6a | `--on-area-habits` |
| Água (azul) | `--area-water` | #3f7595 | #66a9ca | `--on-area-water` |
| Dinheiro (dourado) | `--area-finances` | #b9832a | #dfa646 | `--on-area-finances` |
| Cuidados/Ciclo (rosa) | `--area-cycle` | #d0687a | #d96b81 | `--on-area-cycle` |
| Sol (Início) | `--brand-sun` / `--sun-ui` | #f26a3d / ~#ea673b | #ff8a55 | — |

- Menu de baixo: Hoje = sol (`--sun-ui`), Planejar = terracota, Dinheiro = dourado, Cuidados = rosa. Verde é só de concluído/sucesso; azul é só de água.
- Aliases antigos (`--terracota`, `--fin`, `--agua`, `--hab`) apontam para `--area-*`. `--rosa` NÃO é alias: no escuro difere de `--area-cycle`.
- `--sun-ui` é o sol de ícones e barras (95% `--brand-sun` + tinta no claro, 3,1:1 sobre o fundo; igual ao `--brand-sun` no escuro). `--brand-sun` puro fica para logo e arco.
- Texto de cor de área sobre tinta da própria área não passa: use `--ciclo-ink`, `--water-ink` (e `--fin-ink`, `--hab-ink`) em texto; o `--area-*` puro é para preenchimento, ícone e traço.
- Categorias (barras de Dinheiro): `--cat-1..5` = sol, terracota, dourado, rosa, cacau, repetindo a cada 5. Passou do limite = `--bad`, vindo do estilo inline do JS (sem `!important`).

### Semânticas

- `--ok` (#276b4d / #8bd0a6), `--warn` (#855000 / #f0bf76), `--bad` (#a62836 / #f2959e), cada um com `-soft`. Erro é sempre `--bad`: `--danger` nunca existiu e foi removido dos usos; `--screen-bad` é alias de `--bad`.
- Estados de conclusão: `--state-done` (verde) e `--state-late` (alias de `--bad`).
- Estado semântico nunca usa cor de identidade de área.

### Texto sobre preenchimento

- `--on-solid` (#fff) e `--on-solid-dark` (#1a120f) são os extremos. `--on-fill` troca sozinho: branco no claro, escuro no escuro. Use `--on-fill` em preenchimento de cor variável (bolinhas, círculos de marcar, hábitos com `--hc`), `--on-area-*` em preenchimento de área.
- Não crie mais trio "regra clara + regra escura + regra da media query" para trocar texto; use o token.
- Botão principal: `--btn-brand` #b9481f com texto branco (5,2:1) no claro; #e08a4e com texto `--bg` (7,0:1) no escuro. Hover escurece 10%, ativo 14%, desativado mantém a cor e usa `--disabled-opacity` (0,55). O "+" usa `--btn` (marrom). Botões do hero (`.home-hero-btn`) herdam o principal.

### Sombras

- `--shadow-ink`: `43 26 19` no claro, `0 0 0` no escuro. Sombra nova: `rgb(var(--shadow-ink) / N%)`. Escalas prontas: `--elev-1` (cartões, botões), `--elev-2` (menus, modais), `--glass-shadow` (barra de vidro). Na landing e na conta ficam as cores próprias, porque têm tema à parte.

### Exceções conhecidas

- Landing, conta e carregamento têm cores próprias (`--lp-*`, `--day-*`, `--loading-*`).
- Ciclo: o cartão do Ciclo fixa `--cyc-period` em #a3434e nos dois temas (texto branco). Fora dele valem #b4475d (claro) e #d4697e (escuro).
- Água em uso de leitura usa `--water-ink`; o preenchimento usa `--area-water`.

### Acessibilidade

- Meta: texto 4,5:1, texto grande 3:1, ícones e gráficos que carregam informação 3:1 (WCAG 1.4.11). Ícones com texto ao lado e barras com o valor escrito não dependem só da cor, mas foram levados a 3:1 mesmo assim (Início 3,1; barras 3,1 a 4,9 sobre o fundo claro).
- Desativado não tem requisito de contraste; ainda assim mantém a cor do botão.
- Conferir com `/?preview#<rota>` (e `/ciclo?preview`), claro e escuro, 390 e 1366 px. Ao forçar `data-theme` por script, o rodapé aparece claro: é artefato; use o botão de tema do app.
- Pendências conhecidas: ver `PENDENCIAS.md`.

- 20/12/2026 (no commit do dia): animações de uso (ver Visual). Falta ela conferir no iPhone: cartão que expande, contagem do saldo e deslizar das abas.

- 20/12/2026 (limpeza de código, no commit do dia): arrastar para reordenar em `app/drag-sort.js`; envio de sugestão em `handleSuggestionSubmit`; pular dia em `toggleSkippedDay`; objetivo do Ciclo em `app/cycle-goal.js`; histórico de novidades em `src/js/data/release-history.json`; `account-auth.css` virou um índice que importa `pages/account-auth/*.css` na mesma ordem; tokens novos `--r-18/20/22` e `--z-float`, `--z-content-head`, `--z-topbar`. CSS conferido no Chrome (landing, termos, privacidade e telas do app) sem diferença de estilo.

- 21/12/2026 (sem commit ainda): Contas e Cartões enxutos (fatura, uma linha de limite, melhor dia e conta preferencial recolhidos), abas de Metas sem rolagem lateral, Pagar fatura com "Fatura toda" ou "Outro valor". Falta: faturas futuras aparecendo sozinhas nos meses seguintes (hoje só a fatura do ciclo aparece).

- 21/12/2026 (sem commit ainda): Resumo de Finanças mostra o mês no vermelho. Sem limites por categoria, quando o previsto de saída passa do que entra, a linha do mês vira "Faltam para fechar o mês: R$ X" em vermelho (antes ficava travada em R$ 0,00). Falta ela conferir no iPhone.
- 21/12/2026 (no commit do dia): Resumo do mês atual ganhou o bloco "Entradas no mês" ao lado do previsto. Falta ela conferir no iPhone.
- 21/12/2026 (no commit do dia): painel "Vários de uma vez" do Resumo ganhou espaço acima e entre título, campo e botão. Falta ela conferir no iPhone.
- 21/12/2026 (no commit do dia): barra de baixo do celular com vidro mais firme (86%/88%) e degradê na cor do fundo atrás dela, para a lista não aparecer por baixo. Falta ela conferir no iPhone, claro e escuro.
- 21/12/2026 (no commit do dia): botões Personalizar e Completar dos Primeiros passos agora abrem Ajustes (antes só re-renderizavam o Início). Falta ela conferir no iPhone, junto com Beber água.
- 21/12/2026 (no commit do dia): hábito novo ganhou o campo "Começa em (opcional)" em Mais opções. Antes da data o hábito não aparece nem conta falta; vazio começa hoje. Também dá para mudar a data de um hábito que ainda não começou. Usa o `createdAt` (que já filtrava o início), sem campo novo no modelo. Não consegui ver no navegador (sem bundler aqui): falta ela conferir no iPhone.
- 21/12/2026 (no commit do dia): campo Hora de Consultas (Cuidados) passava do cartão no iPhone. Data e hora sem o desenho do sistema em `fields.css`. Conferir no iPhone, junto com a "Data do lançamento".
- 21/12/2026 (no commit do dia, sem push): Listas no celular. O campo de quantidade herdava o estilo global de input (caixa grande vazia, cobria o nome); agora é discreto e some quando vazio e o item não está em edição. Nome da lista em linha própria até 480 px e texto do campo de adicionar mais curto. Visto só no Chrome emulando iPhone 14; falta ela conferir.

- 21/12/2026 (sem commit ainda): abaixo de 390 px o topo mostra só o sol; com a palavra "aurora" junto, o sol encolhia em 375 px. O teste de tela agora confere esse tamanho.

- 21/12/2026 (no commit do dia): Finanças continua com quatro abas (cinco apertavam no celular). Cartões é uma tela própria, aberta pelo bloco "Cartões" do Resumo ou por Contas; o MEI tem atalho nos dois lugares e não some com o filtro PF/PJ. Listas: título, copiar e opções na mesma linha, pasta e contagem embaixo. Ano: tudo na mesma margem. Preparar a semana (domingo): `features/planning/week-prep*.js` e `app/week-prep.js`; a escolha fica em `prefs.weekPlan`, sem mudança no banco. Falta ela conferir no iPhone.

- 21/12/2026 (no commit do dia): menu ☰ no celular (`app/nav-menu.js`, `components/nav-menu.css`): todas as áreas, cada uma abrindo as próprias páginas. A barra de baixo e as quatro abas continuam. "Novidades" saiu do topo do celular e foi para o menu. No computador nada muda. Falta ela conferir no iPhone.
- 21/12/2026: a barra de baixo do celular saiu (pedido dela): as áreas ficam só no menu ☰ e o "+" fica solto no canto de cada tela, com as ações daquela tela. O menu ☰ encosta na borda e no topo, com cantos retos.
- 21/12/2026: extrato do banco (`features/finance/statement-read.js`): entra pelo "+" de Finanças, por Contas e pelos Lançamentos. Pagamento de fatura vira transferência para o cartão. O limite do mês vale para a categoria exata, então a sugestão segue o jeito de cada pessoa: subcategoria só para quem já separa assim e não tem limite na principal.
- 21/12/2026: a busca saiu do topo do celular e foi para o menu ☰ (pedido dela). O "+" sai ao descer a tela e volta ao subir (`data-fab-away`, em `render.js`).
- 21/12/2026: limite de categoria principal pode somar as subcategorias (`features/finance/budget-scope.js`). A escolha é de cada limite, em `financeBudgetSettings[categoria].subs`; limite novo já vem somando, o antigo fica como estava. Cartões das telas: contorno fino, sem sombra.
- 21/12/2026: Lembretes em Ajustes > Preferências, como no desenho aprovado. O app calcula a agenda (`features/reminders/plan.js`), o banco guarda e dispara (`20261222090000_reminders.sql`) e a função `task-reminders` só envia. Aplicado e testado no aurora-dev; **o app não pode ir para a main antes de a migração e a função irem para o aurora-prod**.
- 21/12/2026: projetos `android/` e `ios/` criados e montagem na nuvem em `codemagic.yaml` (sem Mac). Dentro do app: não existe landing, a escolha de ícone some e links para outras pessoas usam `publicOrigin()`. Os dois montaram no Codemagic em 21/12 (commit 835fa9b, sem assinatura); falta testar em aparelhos. O GitHub Actions está bloqueado por cobrança da conta.
- 21/12/2026: dentro dos apps, salvar arquivo abre a janela do celular (`services/native-files.js`); lembretes são agendados no próprio aparelho, sem servidor (`services/reminder-local.js`, até 60 de cada vez); Entrar com Apple só no iPhone, com plugin próprio (`AppleSignInPlugin.swift`, porque o da comunidade não serve no Capacitor 8); a Agenda Google autoriza no navegador e volta por `/agenda-retorno`, com PKCE. `downloadFile` agora devolve false quando a pessoa desiste.
- 21/12/2026 (no commit do dia): cadastro por e-mail. O primeiro toque em "Começar no Aurora" sempre voltava com "Leia e aceite os Termos", porque a tela única (`signup-profile`) não repassava o aceite. O aviso antigo some quando a pessoa mexe no formulário e o botão diz o que falta na senha. No app, o rodapé do cadastro não mostra "Voltar à página inicial".
- 21/12/2026: no Android simulado do Codemagic funcionaram cadastro, sincronização, lançar gasto e o lembrete de teste. Ajustes: no app Android a lista de bancos só entra depois da primeira letra (abria inteira e cobria a tela), e o aviso do Google Agenda não afirma mais que há conta conectada quando o servidor não respondeu.
- 21/12/2026: as funções do servidor aceitam os dois apps por endereço fixo no código (`allowed-origins.js`), sem mexer no segredo `ALLOWED_ORIGINS`. `tests/edge-functions-check.mjs` roda as funções de verdade com Deno e banco simulados; pegou que a `delete-account` publicada em 16/12 não importa `deletion-reasons.js` e falha em toda exclusão. As três foram publicadas no aurora-dev e no aurora-prod.
- 21/12/2026: página `/agenda-retorno` no site (`public/agenda-retorno.*`). Só devolve ao app de Android e iPhone a autorização da Agenda Google; ninguém chega nela pelo site.
- 22/12/2026: Política de Privacidade 2.9 (lembretes, Entrar com Google/Apple, diário, extrato, apps) e página `/excluir-conta`, que o Google Play exige. A 2.9 pede novo aceite. Saiu junto com os lembretes do site, para pedir o aceite uma vez só. `pages/legal.css`: capa legível no modo escuro.
- 22/12/2026: Entrar e Criar conta usam o mesmo visual no site e nos apps (`includePublicHeader` em `auth-page.js`; antes o app perdia todas as regras de `.is-public-account`). Aceite dos termos numa frase só. No perfil, "Folha" (mesmo desenho da flor) virou "Café"; quem tinha Folha fica com a flor.
- 22/12/2026: no menu ☰, o nome da área abre a tela principal (Resumo, Semana, Hábitos) e a seta abre as páginas, escolha dela.
- 22/12/2026 (no commit do dia): revisão geral de interface. O cartão do Resumo mostra o valor da fatura do vencimento escrito ao lado; a janela fértil sai de `nextFertileWindow` (ciclo em andamento primeiro); as barras de "Para onde foi" usam uma escala só. Lançamento com contas e cartões em grupos, etiquetas no fim e dois botões no rodapé. Extrato em duas linhas por item. O calendário do Ciclo fica só na página dele. Botão principal terracota também nas janelas e no Ciclo. O aviso do Início mora só em `components/home-notice.css`. Saíram os `:not(#_)`. Falta ela conferir no iPhone, principalmente o aviso de backup e o Extrato.
- 22/12/2026 (no commit do dia): limpeza de código. Saíram as ações sem botão, as janelas de rotina em passos e de humor, a importação do formato antigo do navegador (já sem tela), a previsão do tempo de exemplo e as regras de CSS sem uso. Tarefa mensal nos dias 29 a 31 guarda o dia na regra (`nextRepeat`, em recurrence.js). "Criar várias" voltou para a Nova tarefa.
- 22/12/2026 (no commit do dia): em Hoje, os compromissos da agenda têm o círculo de marcar e o próximo compromisso tem "Feito". Marcar cria a tarefa-espelho de sempre, sem mudar o Google.
- 22/12/2026 (no commit do dia): menu ☰ com topo, busca e Ajustes fixos (só a lista rola), página atual com contorno, sol na área aberta e opções sem ícone. "Um dia" virou "Sem data" e "Revisão" virou "Retrospectiva" (a página também mostra mês e ano); os endereços continuam `um-dia` e `revisao`.
- 22/12/2026 (no commit do dia): Ajustes em grupos (`components/settings-menu.css`; os grupos estão em `features/settings/view.js`), perfil no alto e "Sair da conta" no fim. Lembretes e Agenda Google viraram seções; o cartão da conta foi de Dados para Perfil. Os atalhos de opções (tema, lixeira, sair) entraram na busca do app. Falta ela conferir no iPhone.
- 22/12/2026: Hoje no celular mais compacto (`components/home-today.css`, único lugar do sol e do próximo passo). O sol nasce na borda do cartão do próximo passo, o aviso perdeu o cartão e o círculo de marcar foi para a esquerda, longe do "+". Os raios abrem para fora do arco (`day-arc.js`).
- 22/12/2026: topo do celular: o traço do ☰ e a foto seguem a margem do conteúdo (20 px) e a palavra "aurora" fica no eixo dos ícones (`nav-menu.css`).
