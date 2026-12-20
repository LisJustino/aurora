# Pendências do aurora

O que falta fazer, por prioridade. Apague o item quando terminar. Regras e visual ficam no `NOTAS.md`.

Origem: revisão de 17/12/2026, com dados de exemplo, em 1366 px e 390 px.
Cada item diz o problema e, depois de **Pronto quando**, como saber que acabou.

## 2. Organização

- [ ] **Metas e filtro PF/PJ:** o filtro vale só em Resumo, Extrato e Contas. Decidir se Hoje e Metas também entram.

## 3. Espaço e consistência

- [ ] **Filtro PF/PJ:** ocupa uma faixa inteira com muito respiro. **Pronto quando** dividir a linha com o seletor de mês (computador) ou ficar rente às abas.
- [ ] **Planejar › Dia:** semana e lista soltas, muito vazio no computador.
- [ ] **Títulos de página e Ajustes:** tamanhos e larguras diferentes entre áreas.

## 5. Código visual

- [x] Conferir o contraste do círculo marcado (`.check-circle.is-done`): medido em 19/12/2026, 5,13:1 no claro e 7,39:1 no escuro (texto via `--on-fill`).
- [ ] Limpar o CSS antigo e remover os `:not(#_)` criados para vencer essas regras.

## 6. Conferir no site e no iPhone

- [ ] Alinhamento em Hoje, Planejar, Dinheiro, Cuidados e o topo fixo.
- [ ] Editar a Nubank PJ e marcar "Sou MEI"; conferir o cartão e o que foi escolhido.
- [ ] Filtro PF/PJ no Extrato com lançamentos reais.
- [ ] Transferência para a conta de investimento pelo botão Lançar.
- [ ] Plano anual começando em 2027, conquista, "Ver todos" de janeiro e Novidades.
- [ ] Consultas e pílula à vista, nomes das cores, tempo do aviso do ícone.

## 7. Fora do código

- [ ] Reescrever os testes de tela (`tests/e2e`): quase todos esperam o visual antigo.
- [ ] MEI: avaliar relatório mensal de receitas e lembrete da declaração anual.
- [ ] Supabase: ligar a proteção contra senha vazada.
- [ ] Google Cloud: trocar a logo da tela de consentimento (120×120).
- [ ] Capturas e vídeos da landing no tema escuro.
- [ ] Revisão de Privacidade e Termos por advogado.
- [ ] Apagar no GitHub as branches do Dependabot.

## 8. Lançamento nas lojas

Ficha pronta em `docs/lojas.md` (fica fora do repositório).

- [ ] Gerar `android` e `ios` (`npx cap add`), `npm run build`, `npx cap sync`. iOS precisa de Mac ou build na nuvem.
- [ ] Contas de desenvolvedor Apple e Google; teste fechado no Google Play antes de produção.
- [ ] Decidir o login para a Apple (Entrar com Apple ou equivalente, guideline 4.8).
- [ ] Capturas reais para as lojas (iPhone 6,7" e Android), com tema escuro; ícone 1024×1024; imagem de destaque 1024×500.
- [ ] Preencher Privacidade do App (Apple) e Segurança dos dados (Google) com as respostas de `docs/lojas.md`.
- [ ] Conta de teste e instruções de login para os revisores.
- [ ] Landing: usar o app real nas imagens.
- [ ] Lista de espera e primeiros 20 a 50 testadores (também cumprem o teste fechado do Google).

## Cores (etapa 5)

- [ ] Rever no iPhone: Início (sol 3,1:1), barras de Dinheiro e a letra do avatar com cada uma das 11 paletas.
- [ ] `.unsynced-dot` (#c99a3a, aviso) e o banner rosa de `.home-notice.is-banner` seguem com cor própria, fora dos tokens.
- [ ] Landing, conta e carregamento têm cores próprias (literais de sombra e de fundo); migrar para tokens só junto com a revisão da landing.
- [ ] Alto contraste junta o menu de baixo numa cor só (de propósito).
- [ ] `--rosa` e `--area-cycle` ainda são dois valores no escuro; unificar só se ela aprovar a mudança de tom.
- [ ] Quatro usos do `#a3434e` literal em `areas.css` (linhas ~575, 607, 625 e 652): passar para token (o cartão do Ciclo já fixa `--cyc-period` nessa cor em screens.css).
- [ ] `--on-btn` do alto contraste escuro vale `#2b1912` e o do escuro normal vale `#1a120f`: investigar se é intencional antes de mexer.
