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
