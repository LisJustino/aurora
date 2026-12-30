# Notas de trabalho do aurora

Leia este arquivo e o `PENDENCIAS.md` no começo de cada sessão e atualize no fim.

O app está sendo refeito a partir do protótipo aprovado em 22/12/2026, uma parte por vez. Cada tela pronta entra no site no lugar da antiga. O site sai da `main`; antes, tudo passa pelo endereço de teste da `develop`. Trabalhe só na `main` e na `develop`.

## Regras fixas

- Commits no nome da Elisa (LisJustino, lisjustino@gmail.com). Mensagem no padrão `tipo(área): descrição em minúsculas`.
- Um commit por entrega, no máximo 1 por dia, juntando tudo no do dia. O mesmo commit vai para a `develop` e depois para a `main`, que ficam iguais. Commit e push só quando ela pedir.
- As checagens do GitHub Actions não rodam (cobrança da conta). Rode localmente antes de cada push.
- O aurora é gratuito e fica no nome dela como pessoa física (Elisa Justino, São Paulo - SP), sem CNPJ.
- Nada de Pomodoro. Notificação só os Lembretes, opcionais e desligados por padrão.
- A cada entrega que chega a quem usa, entra uma novidade no fim de `src/js/data/release-history.json`.

## Ideia

**O seu dia resolvido.** Abrir, ver o que precisa de você hoje, resolver ali e fechar. Tudo na tela serve a essa frase.

## O que fica e o que é refeito

- Fica: o banco e as contas de login, as regras com teste (`src/js/features`), os endereços das páginas e os textos legais.
- É refeito: telas, estilo e menu.
- O código antigo não fica copiado aqui: ele está no commit `0f7acfa`. Uma regra antiga só volta quando uma tela nova precisar dela, e volta com o teste (`git show 0f7acfa:caminho`).
- O app antigo saiu do ar em 23/12/2026. Enquanto der para voltar a ele pelo "Rollback", o banco só ganha coisa nova: nada é renomeado nem apagado. A limpeza diária só tira linhas que os dois já davam como apagadas.
- Teste sempre no banco de desenvolvimento. O de produção só recebe o que já foi testado lá.

## Site e app

- `index.html` é a página inicial. `app.html` é o app, e `_redirects` manda para ele cada endereço de `OWN_PATHS` (`app/navigation.js`). `npm test` falha se os dois discordarem.
- A página inicial, o rodapé, a logo dos documentos e a página que não existe são escritos em `site/view.js`. O build troca cada `<!--site:nome-->` por eles (`scripts/site-pages.mjs`): a página já chega pronta, sem esperar JavaScript.
- A página inicial cabe na primeira tela do notebook até o botão de criar conta, e as seções vêm uma embaixo da outra, sem texto de um lado e lista do outro (29/12/2026). O sol do fim é pequeno.
- O celular da página inicial usa as peças de Hoje (`dayHead`, `nowCard` e `dayList`, em `app/path.js`) com um dia de exemplo (`site/demo.js`).
- `site/guard.js` vai dentro da página inicial e leva para o app quem já entrou ou volta do Google.
- Termos, privacidade, guias e exclusão de conta são HTML escrito à mão, com `css/document.scss`. Mudar o texto dos dois primeiros pede versão nova e novo aceite (`services/account-consent.js`). A tela do aceite conta o que mudou (`LEGAL_CHANGE`). Correção que não muda direito nem dever, como o crédito das letras, troca só a data. O texto da licença delas é `public/fonts/OFL.txt`: letra nova entra lá e nos Termos.
- Normas seguidas: LGPD e regras da ANPD na Privacidade; LBI, ABNT NBR 17225 e WCAG 2.2 AA na acessibilidade. O banco de produção fica nos Estados Unidos (us-east-1), e a Privacidade diz isso. Se o fornecedor ou a região mudar, a seção 6 muda junto.
- `offline.html` não depende de nenhum outro arquivo. Sem internet, um endereço do app abre `app.html` guardado; o resto cai nela.
- Mudou um script que vai dentro da página (`guard.js`, `reopen.js`, `loading-appearance.js`): atualizar o hash em `_headers`. `npm test` acusa se faltar.
- **Para voltar atrás:** no Cloudflare Pages, abrir o deploy de antes da última entrega e usar "Rollback". O de `0f7acfa` volta o app anterior inteiro. Os dados servem para os dois, nada precisa ser desfeito no banco.

## Troca de versão

- Por cerca de um minuto depois de um envio, cada pedido pode cair na versão nova ou na que estava no ar. A página vinha de uma e os arquivos, de outra: abria em branco ou sem estilo. Não é cache: o Cloudflare não guarda a página nem o que não achou.
- `src/js/reopen.js` vai dentro de toda página que usa `/assets`. Se falta um script ou um estilo, ela avisa, confere de tempos em tempos e abre de novo quando a versão chega inteira. Depois de um minuto e meio, para e deixa um botão.
- Cada envio leva junto os arquivos que a versão no ar usa (`scripts/live-files.mjs`), só os da última. Se algum não vier, o envio segue e o registro do build diz qual. Só roda no Cloudflare.

## Visual

- Branco e tons de marrom, claro e escuro. O botão principal, o “+”, o de enviar e a bolinha de novidade são amarelos (`--accent`, `#FFC233`), sempre com texto marrom; o amarelo nunca vai em letra nem contorno. Com mais contraste, seguem `--brand`. Aprovado em 29/12/2026. Recusado: uma cor para cada área no menu e no título. A escolha da cor do app saiu em 29/12/2026: é café e amarelo para todo mundo. `look.color`, de quem já tinha escolhido, continua guardado e não é lido. Cor com função: cada hábito, assunto do ciclo, meta do ano e categoria tem a sua (`--c-*`).
- Fundo único na página, sem contorno em volta de bloco e sem cartão dentro de cartão. As exceções, aprovadas em 29/12/2026, são do computador: a lateral num tom claro, o cartão da próxima coisa em Hoje, o quadradinho colorido de cada coisa (`.item-mark`, `hueOf`) e os dias do Calendário.
- Bootstrap 5.3 pelo Sass, só as partes usadas (`src/css/app.scss`). As cores de botão dele não são geradas, e só existe a medida `lg`: botão de outra cor entra em `_buttons.scss`, com a cor de desligado junto. Fontes Funnel Display (títulos) e Funnel Sans (texto).
- O sol em faixas é a marca e o progresso: uma faixa por coisa do dia, acesa do miolo para fora. A logo é o sol de três faixas com “aurora” em Funnel Display. Página solta, sem fonte, usa `public/icons/logo.svg`.
- A logo e o favicon têm o miolo amarelo (`--logo-0/1/2`: amarelo, café, areia; no escuro, amarelo, caramelo, castanho). Aprovado em 29/12/2026. O ícone do app continua marrom, sem amarelo. Recusados nele: miolo amarelo, faixa de fora amarela, fundo amarelo, fundo branco e três arcos com amarelo. O sol dos desenhos (Hoje, telas vazias, comemorações) é amarelo no meio e café na borda (`--glow-0` a `--glow-5`), com raios, lua e janela acesa em amarelo: pedido da Lis em 29/12/2026. O sol pequeno que marca um dia feito (`markSun`) segue café, para se ler no branco. Com mais contraste, tudo volta ao café. `npm run brand:generate` refaz ainda os ícones e a abertura dos apps em `android` e `ios`.
- O menu são as áreas, com ícones de linha fina (Lucide, `ui/line-icons.js`). No computador (992 px ou mais), uma lateral como a do Notion: marca e “+” no alto, Buscar, as áreas e, embaixo, Novidades e a conta. Só a área aberta mostra as páginas dela (`tab-pages`), com o traço amarelo na que está à vista. Aprovado em 29/12/2026, no lugar da cápsula no meio do topo, que parecia celular esticado. Recusado: lateral com todas as páginas sempre à vista e fundo branco, que ficou feia. No celular, uma barra que flutua embaixo, com o “+” amarelo separado, à direita, e as páginas da área em abas no alto. Recusados: nomes soltos em linha, barra de lado a lado no celular, ícones preenchidos, o “+” como lista, em arco ou com texto livre, e mudar o menu da foto. O “+” pergunta o que adicionar e mostra só o formulário daquilo (`sheets/add.js`). Aprovado em 28/12/2026.
- Computador: uma coluna só, de 45rem, no meio do que sobra ao lado do menu (`--side`, `--column`, em `_tokens.scss`). O mês, as listas abertas e a tabela de lançamentos usam a largura toda, com 1200 px ou mais (`app/wide.js` tem as duas medidas). Com mouse, a letra é 6% menor. O título é o nome da página; no Calendário é o mês, e em Mês, o quanto sobra. Aprovado em 29/12/2026. Recusados no mesmo dia, para todas as telas: duas colunas, blocos com contorno, coluna de 628 px com o menu no alto e faixa de resumo em cima da lista.
- Molde das áreas (`answer-columns`): primeiro a resposta da tela, depois a lista do que fazer ou ver. Uma pergunta por página. Finanças é Mês (quanto sobra, com a barra dividida nas cores das categorias; falta resolver e últimos lançamentos, com ícone também no celular), Gastos (quanto sai no total, cada categoria com ícone, barra e porcentagem, e últimos meses), Contas (total, contas e, embaixo, os cartões baixos, com o nome e o mês da fatura no título) e Planos (objetivos com ícone, barra e quanto falta; o que sai e o que entra todo mês, cada um com o total; o ícone do objetivo de dinheiro sai do nome, em `goalIcon`, e escolher outro pede coluna nova no banco); Mês e Gastos ficam no mesmo mês (`screens/month.js`). “Falta resolver” junta pagar e receber. Em Planejar: Ano (os meses e o mês escolhido, as metas do ano todo). No Mês do computador, a barra se divide nas categorias e o claro é o que sobra. Cada cartão em Contas tem o seletor de mês embaixo, e a Fatura abre no mês escolhido (`?mes=`). Aprovado em 29/12/2026. Recusados: tudo em Mês com um resumo ao lado, e faixa de quatro números com três colunas.
- O caminho: quando, ponto, o quê. Vale para o dia, a transferência e as novidades. A primeira coisa que falta fica aberta, com os botões à vista.
- Novidades é o confete (`party-popper`). Recusados: megafone, que parecia espelhado, e sino, que parece notificação.
- Logos dos bancos (`ui/bank-logo.js`, `src/images/banks`): só ao lado do nome da conta ou do cartão, para dizer de qual banco é. Nunca na página de entrada nem em divulgação. As marcas são dos bancos, e o arquivo sai se um deles pedir. Vieram do pacote `react-bancos` 0.11.0 (o do PicPay, de `logos-bancos-br` 0.8.7), com o fundo chapado. Banco novo precisa do logo na pasta e da cor em `BANKS`; `tests/colors-check.mjs` confere.
- Ícones de linha fina do Lucide em todo o app, sem emoji; de fora, só as marcas do Google e da Apple e os desenhos do sol, da lua e das telas vazias, que são nossos (`ui/icons.js`; os nomes continuam os do Bootstrap Icons, que estão guardados nas contas); só apagar e atenção em vermelho. Nas Novidades, cada item mostra o do campo `icon` do histórico.
- Vermelho só para atraso, limite estourado, saldo negativo e apagar, sempre com texto junto. O que sai vai na cor do texto, com o sinal de menos; o que entra fica verde.
- Novidades é um caminho com uma data por dia, a mais nova com o sol e um "Experimentar" (`to` no item, `headline` na entrega). Aprovado em 27/12/2026. Recusados: data repetida, novidade única em destaque e antes e depois.
- Fases da lua no Calendário (`features/planning/moon.js`, `preferences.moonPhases`), desligadas por padrão: lua em dois tons no canto do dia e faixa com data e nome embaixo do mês, como se vê do Brasil. Aprovado em 28/12/2026.
- "Aparência" no menu da foto abre Acessibilidade.
- Aprovado em 28/12/2026, depois de desenhos com duas ou três opções cada:
  - Hábitos: um cartão por hábito, na cor dele, com o botão de hoje e os últimos sete dias. Recusadas as outras opções do desenho.
  - Ciclo: o arco continua, período em vermelho e janela fértil em verde; os assuntos de hoje ficam com as opções à mostra, cada um com cor e ícone.
  - Ano: primeiro “O ano todo”, com barra de quanto já foi e o desenho da meta, sugerido pelo nome (`planning/goal-icons.js`) ou escolhido ao escrever e na folha da meta (`icon` na meta; sem escolha, nada fica guardado). Embaixo, “Mês a mês”: os doze meses sem caixa, com o sol e um ponto por coisa marcada; tocar no mês mostra o que há nele.
  - Conta: cartão com saldo, o que entrou e saiu no mês e quatro ações; os lançamentos com o ícone da categoria.
  - Diário: hoje em cima (os cinco sóis e o botão de escrever), depois os últimos 7 dias e o dia tocado. O mês abre em "Ver o mês". O campo de hoje só abre quando se pede. Sem a lista solta de páginas.
  - O campo Aviso em Nova tarefa e Novo compromisso.
- No celular a caixa de escrever não fica por cima da tela: um botão no fim dela abre o campo (`capture-open`). No computador ela continua. Aprovado em 28/12/2026, junto com: o sol de cada mês dentro da grade do Ano (sem o bloco “Como foi o ano”), o Diário mais baixo, e o sol ao lado do título em Hábitos no computador.
- Movimento curto, desligado com "menos movimento".
- Em Hoje, o sol fica numa paisagem que muda com a hora (`ui/sky.js`): manhã, tarde, fim do dia e noite. As faixas continuam contando o dia. Aprovado em 27/12/2026. A página inicial do site fica com o sol sozinho. Desde 29/12/2026, a paisagem e a frase só aparecem com o dia livre ou resolvido; com coisa por fazer, o celular fica só com o sol, e o computador, com a paisagem sem a frase.
- A comemoração é curta: um brilho em volta do sol a cada coisa resolvida e os raios abertos no dia resolvido.
- Fora de Hoje, o sol abre os raios (`openSun`, em `ui/sky.js`) no que é raro: objetivo completo e meta do ano cumprida, numa folha (`sheets/milestone.js`), e todos os hábitos do dia, na própria tela. Sem medalha, coleção nem pontos. Aprovado em 27/12/2026.
- A frase de Hoje e a do dia resolvido saem de `features/day/mood-of-day.js`. Ela não cobra e nunca diz que pode esperar o que vence hoje.
- Diário, Listas e Hábitos vazios têm desenho (`ui/drawings.js`), com o mesmo traço da paisagem. As outras telas vazias ficam com o ícone.
- Recusado: laranja, rosa, creme de fundo, tela só em preto e branco, contornos em tudo, a cor escolhida tingindo abas, linhas e bordas.

## Design system

Tudo o que o protótipo tem de cor, letra, medida e componente está em código. As seções da página inicial entram na parte 7.

- `src/css/design-system`: um arquivo por família. Cor, canto e sombra ficam em `_tokens.scss` e só entram por variável. Letra em `_type.scss`. Contraste, letra mais legível, mais espaço e menos movimento em `_accessibility.scss`, um atributo na raiz para cada escolha.
- `src/js/ui`: funções que montam o HTML de cada peça, para usar nas telas.
- `src/js/design-system/examples.js`: um exemplo de cada peça e quando usar. Aparece em `/design-system.html`, no `npm run dev` e no endereço de teste da branch. Não vai para o site.
- Peça nova: estilo na família certa e exemplo em `examples.js`. Os testes falham com peça sem exemplo, cor ou canto solto, contraste baixo, texto cortado ou área de toque menor que 44 px (40 px em 320 px de largura e no computador).
- Mais forte que no protótipo, por contraste: texto de exemplo dos campos, contorno dos campos e iniciais de quem divide a lista. O sol do cartão fica no canto, para não passar atrás da data.

## Entrar e salvar

- `app/session.js` leva da sessão guardada à conta aberta: confere quem é, pede o aceite dos termos, lê e abre. `app/sign-in.js` cuida das telas de entrada, e o endereço diz qual é a tela.
- Entrar, confirmar o e-mail e trocar a senha usam o mesmo código de 6 números. Não há link de recuperação.
- Termos e Privacidade abrem numa folha por cima da entrada (`app/sheets/legal.js`), que lê a própria página publicada. No computador (992 px ou mais), abrem no lado do sol (`isAside`, em `app/sheet.js`), sem cobrir o formulário: dá para ler e aceitar na mesma tela. Pedido da Lis em 30/12/2026.
- `data/cloud-account.js` grava só a diferença. Se outro aparelho gravou antes, lê de novo e junta as duas versões (`data/merge-accounts.js`): item a item, e no mesmo campo vale o daqui. Nunca pergunta qual versão manter.
- Sem internet ou com erro, a mudança espera na memória e a barra do topo avisa. Com “Manter conectado”, o que falta salvar fica no aparelho até chegar à nuvem (`data/pending-changes.js`), por até 7 dias e sem nada do Ciclo, como diz a Política de Privacidade.
- Puxar a tela do topo, no celular, salva o que falta, lê tudo de novo e abre a versão nova se houver (`app/pull-refresh.js`). Não vale com folha ou menu aberto nem nas telas inteiras.
- Antes de ler e de gravar, confere se a sessão ainda é da mesma pessoa: outra aba pode ter trocado de conta.
- Endereço de teste e `npm run dev` só conversam com o banco de desenvolvimento, mesmo com a variável errada.

## Editar e planejar

- Cada tela é um objeto do registro `SCREENS` (`app/app.js`): o que desenha, os toques por `data-action` e o que a barra de baixo guarda. O tipo `Screen` diz o que cabe nele. Tela inteira, sem menu, é `isWhole`.
- Nas folhas, cada coisa tem a cor que já tem na tela: as opções do “+”, a categoria ao lado da lista de escolher (`categoryMark`), as colunas da categoria e as quatro semanas do hábito.
- Folha é `openSheet` (`app/sheet.js`). O que muda nela já vale e fechar não pergunta nada. Enquanto ela fecha, os toques não valem: o segundo toque em Salvar gravava em dobro. O que uma coisa do dia deixa mudar fica em `sheets/task-editor.js` e `sheets/money-editor.js`.
- Redesenhar troca só o que mudou (`utils/patch.js`), para o foco e o que está sendo escrito não se perderem.
- Sem coluna no banco, em `preferences`: `taskPlan` (momento e aviso de cada tarefa), `weekPlan` e `closedYears` (o que já foi fechado), `noticeOffered` (a pergunta sobre avisos aparece uma vez só).
- No mês, o fundo do dia escurece com o que foi resolvido, e o que vem ganha um ponto se há algo marcado. O sol embaixo de cada número foi recusado: poluía.
- Na barra de Hoje, número solto só é dinheiro quando a frase começa por um pagamento, uma entrada ou um lugar conhecido, ou traz “em 3x” (`readBareMoney`, em `day/write.js`). Até 23, só mercado, comida e transporte: o resto pode ser a hora. Na dúvida, fica tarefa.
- “Dia 10” é a próxima vez que o dia 10 existe. Dinheiro com “todo dia 10” vira conta fixa, e compra em parcelas vai para o último cartão usado.
- Cada lista tem endereço próprio (`&lista=`). A barra de baixo só escreve item, e a lista nova é criada na folha. Usar a mesma barra para os dois confundia.
- Listas: todas abertas em quadros (`.list-board`), uma embaixo da outra no celular (aprovado em 30/12/2026, depois de ver a prévia) e, com 1200 px ou mais, em três colunas, cada uma na coluna mais curta. Marca, escreve e cola vários itens no próprio quadro; o que falta vem primeiro, e acima de nove itens aparecem oito com “Ver mais” (no celular, acima de seis aparecem cinco). O nome abre a lista sozinha, no meio da tela, com ordem, dividir e editar, como no celular. Um id que não existe não vira outra, para ninguém escrever na lista errada. A medida está em `app/wide.js`. Aprovado em 29/12/2026. Recusados: a lista aberta ao lado das outras, em duas colunas; uma por vez na largura toda; folha à direita.
- Fora de hoje, o Calendário mostra "Hoje" antes das setas (`back`, em `periodNav`). Finanças usa a mesma peça para voltar ao mês.
- Com 1200 px ou mais, o mês ocupa a tela, cada dia num quadradinho mais escuro quanto mais foi resolvido, e tocar num dia abre as coisas dele numa folha (`sheets/day.js`). Ele mostra o nome de até três coisas em cada dia, sem hábitos, e a tarefa pode ser arrastada para outro dia (`app/drag-to-day.js`), do mês ou de “Sem data”, embaixo dele. Só vale com o mouse: no toque e no teclado, o dia muda na folha. Não se arrasta conta, tarefa feita nem a próxima vez de uma que repete (`canMoveFrom`), e nada vai para um dia que passou. O leitor de tela não lê os nomes no mês: o botão do dia diz quantas coisas há.
- Os feriados nacionais são calculados em `planning/holidays.js`, sem Agenda Google nem outro serviço. Carnaval e Corpus Christi aparecem como ponto facultativo (`optionalDayOn`). Hoje também diz o nome. Fechar a semana não põe nada em feriado nacional; em ponto facultativo, sim.
- Hoje é uma coluna só, no meio da tela: quanto falta, a primeira coisa aberta (`nowCard`), o resto do dia em lista (`dayList`), Amanhã e o humor. Recusados em 29/12/2026: três colunas, a linha com os círculos, duas colunas ("informações jogadas") e a barra de escrever na tela. No celular, a hora vem embaixo do nome; no computador, na ponta da linha, com o desenho da coisa antes do nome.
- No computador só há um lugar para adicionar: o "+" da lateral. A folha dele traz o campo de escrever da tela (`capture.lend`, em `app/capture.js`) e, em Finanças, o dinheiro primeiro. Só a lista aberta tem o campo na página (`captureSlot`). Recusado em 29/12/2026: "+" no topo e caixa de texto em cada tela; a barra Gastei, Recebi, Transferi saiu junto.
- O computador da Lis é um notebook com 1366 × 600 px livres no Chrome do Windows, com barra de rolagem de 15 px. Toda tela é vista nesse tamanho, com a barra à mostra (`ignoreDefaultArgs: ['--hide-scrollbars']`). O mês inteiro do Calendário e a folha do "+" cabem nele sem rolar.
- Em Hoje, até as 17h a pergunta é "Como está o seu dia?"; depois, "Como foi o seu dia?".
- Em Hoje, humor, diário e sintomas seguem o que está ligado em Ajustes.
- Compromisso que já acabou conta como resolvido e não tem botão (`ended`). A tela confere a cada cinco minutos.
- Com três atrasadas ou mais, uma linha passa todas para amanhã (`lateToPostpone`). Com menos, cada uma já tem o seu botão.
- Etiqueta é a mesma com maiúscula ou minúscula, e serve para buscar: não há filtro nem cor. Duração só aparece no dia quando a tarefa tem hora, como o fim dela.
- A repetição montada que dá no mesmo que uma comum é gravada como a comum (`setRepeatRule`).
- A quantidade do item de lista fica no nome, “Ovos x12”: assim quem recebeu a lista por convite também vê, e o banco não muda.
- Adiar uma tarefa que se repete muda só aquela vez: a repetição fica presa ao dia de sempre (`holdRepeat`, em `planning/recurrence.js`).
- O ícone da lista é opcional, escolhido ao criar ou no lápis, e fica em `preferences.listIcons`. Sem ícone vale o sol do quanto já foi. Quem foi convidado não vê o ícone.
- Item de lista sua: o círculo marca, o nome abre (nome, dia, ícone e apagar) e a alça muda a ordem. O ícone do item fica em `preferences.itemIcons`. O dia não leva o item para Hoje nem para o Calendário.
- Cor de categoria, em `preferences.categoryColors`, e cor de banco, em `features/finance/banks.js`, são as cores fora do marrom, junto com feriado e erro. Sem escolha, a categoria pega a da paleta e a conta, o banco escrito no nome.
- Escolha de um entre vários em formulário é lista suspensa (`selectRow`, com `data-pick`). Abas e filtros continuam abas.
- A ordem do menu e das abas é da pessoa (`preferences.menuOrder`), mudada em O que aparece.
- Cada área tem um botão (?) à direita do título com a frase dela e tudo o que dá para fazer (`app/area-help.js`). A frase solta na tela foi tirada: só empurrava o conteúdo.
- As páginas de Planejar, Finanças e Cuidados ficam num menu pequeno no alto (`pageTitles`, `screens/area-title.js`): texto de 17 px, a aberta escura com traço amarelo. No celular, o período vai embaixo e a ajuda, à direita. Recusados: em letra grande como título (29/12/2026, "tão grandes"), menu do lado com todas as páginas, e uma tela que abre as outras por cartões.
- No computador, a barra de baixo tem uma faixa só dela: o conteúdo acaba antes e não passa por trás. No celular ele some aos poucos.
- Atalho de teclado aparece na tela com `<kbd>`, só onde há teclado. Buscar abre com `/` ou Ctrl+K.
- No mês que não acabou, Finanças diz "Sai" e "Entra", porque os totais contam o que ainda vai acontecer.
- No Calendário, o dia de hoje vem em lista simples: o passo em destaque é só da tela Hoje.
- No lançamento, conta, parcelas, categoria e dia são botões à vista, sem lista suspensa; o dia usa o calendário do app.
- Categoria e subcategoria novas têm folha própria (`sheets/category-new.js`). Subcategoria é guardada como "Mãe > Filha".
- Cartão abre na fatura que vence primeiro (`dueMonth`, em `features/finance/card.js`). Função nova entra lá.
- Ano: linha de janeiro a dezembro (`ui/year-path.js`), cada mês com uma cor da paleta. As ideias ficam atrás de "Ver ideias", numa folha por assunto, como em Hábitos. Mês que já passou só aparece com meta. Recusados: ideia solta em cada mês, grade de 12 meses e ano separado por área.
- Fechar o ano começa como história, uma coisa por vez (`screens/year-story.js`), e depois vêm as perguntas. Capítulo sem dado não aparece: hábito só com sete dias seguidos ou mais. A imagem (`app/year-image.js`) é desenhada no aparelho e não leva dinheiro nem nome de tarefa, hábito ou coisa do Ciclo.
- Meta ligada a um hábito ou objetivo anda sozinha e perde o botão de somar. Desligar volta ao número que está no nome (`linkGoal`).
- O Ano é separado por mês (`month` na meta, sem mês no fim). "em julho" no texto já põe em julho, e a folha muda o mês.
- O item guarda o nome da lista, e o app anterior também acha a lista por ele. Mudar o nome troca os itens junto e mantém o id, que é o que os convidados têm.
- Listas de outras pessoas nunca entram na conta: cada mudança vai direto para o banco (`app/list-sharing.js`). O convite é guardado antes de a pessoa entrar e perguntado depois (`app/invite.js`).

## Finanças

- Mês, Gastos, Contas e Planos são as abas. MEI vira aba para quem ligou "Sou MEI" na conta; para os outros, a entrada é a linha “Sou MEI” em Contas. As telas de dentro (Fatura, Lançamentos, Trazer extrato) mantêm a área acesa no menu (`parent`). Lançamentos, Fatura e Trazer extrato abrem de dentro delas. Os endereços do app anterior continuam valendo (`RENAMED`, em `app/navigation.js`).
- `dock` na tela diz que ela é de dinheiro: o "+" abre com o dinheiro primeiro, já na conta da tela. O que abre dela e das listas passa por `app.money` (`app/money.js`).
- Com 1200 px ou mais (`app/wide.js`), Lançamentos é uma tabela, e a categoria muda na própria linha, numa lista suspensa, só daquele lançamento. O nome abre a folha. Mês e Fatura continuam em lista.
- Lançamentos vem um mês de cada vez, com busca. Os totais do mês são os da aba Mês e somem quando há busca, categoria ou conta.
- No Gastei, as parcelas ficam atrás de "Parcelar", e conta guardada não aparece em "Pagou com".
- Sem nenhuma conta, o Mês pede a primeira conta antes de qualquer lançamento.
- Filtro Tudo, Pessoal e Empresa: só para quem tem conta da empresa. O que passa da empresa para a pessoa conta como entrada em Pessoal e saída em Empresa (`scopedFinance`).
- Mudar a conta fixa refaz só os meses que ainda não chegaram.
- “Importante” em conta fica em `preferences.financeExtras`, sem coluna. Na conta fixa vale para os próximos meses, e nas parcelas escritas com “!”, para todas.
- Regras de categoria salvas continuam valendo, sem tela. Depois delas vale a última categoria usada para o mesmo nome.
- DAS marcado à mão fica em `preferences.meiDas`.
- Saíram da tela, sem apagar nada: relatórios, orçamento total do mês, etiquetas, calendário de lançamentos, subcategoria ao lançar, "alguém vai te devolver", reserva de emergência e assinaturas.

## Cuidados

- Hábitos, Diário e Ciclo são as abas. `/ciclo` é o Ciclo, e o Diário fica em `/ciclo?tela=diario`.
- No computador, Cuidados segue o molde das áreas. Hábitos: o sol do dia, e ao lado cada hábito numa linha, com o nome, os sete dias e o botão de hoje. Diário: a mesma ordem do celular. Ciclo: o arco e, embaixo dele, consulta e histórico; ao lado, “Como você está hoje?” com tudo à mostra. O que fica embaixo da resposta e, no celular, vem depois da lista usa `has-rest`.
- Tocar num dia que passou marca ou desmarca (`features/habits/days.js`). No hábito de evitar, o dia já vale e o toque anota a recaída.
- Hábito com número: em Hábitos, o sol de hoje abre a escolha do total (`sheets/habit-amount.js`), porque somar de um em um pedia toques demais. Água é em ml, como já era guardada: a folha soma medidas prontas, aceita o total escrito e completa a meta. Em Hoje, o botão soma um, ou 250 ml.
- Os avisos de cada hábito saem na hora deles, até seis, e ficam em `reminders`, gravados em `preferences.habitExtras`. O que a pessoa pediu na tarefa ou no hábito não conta no limite de três avisos por dia.
- Desafio é só a contagem de dias, sem medalha nem ponto.
- O texto do Diário é guardado quando a pessoa para de escrever, sai do campo ou sai do app. O campo é visível e há "Salvar no diário", porque sem eles parecia que não dava para escrever.
- Depois de salvar, a página de hoje aparece pronta para ler (`journalPage`, em `ui/mood.js`), com "Continuar escrevendo". Com o campo ainda aberto, parecia que não tinha salvado. Quem volta ao Diário no mesmo dia também a vê assim.
- O Diário mostra a semana ou o mês pelo humor. Abrir uma página de fora da semana mostra o mês dela. Tocar num dia que passou abre a página ou começa uma.
- A lembrança do Diário é a página do mesmo dia, há um ano ou há um mês, só com humor normal, bom ou ótimo. As escondidas ficam em `preferences.hiddenMemories`.
- O Ciclo só é lido do banco com a autorização (`services/cycle-consent.js`). Dar ou retirar abre a conta de novo. Em Hoje, no Calendário e no “+”, nada dele entra sem `app.hasCycle`.
- Previsões, avisos e padrões são os de `features/cycle/calculations.js` e `ahead.js`, iguais aos do app anterior. Com um período só, a próxima data é estimada com 28 dias, a tela diz isso, e a janela fértil não aparece.
- Cada sintoma, humor, energia, sono e fluxo tem o seu desenho, na cor do assunto (`features/cycle/option-icons.js`). Todos são do Lucide, menos útero, seios, coluna e as gotas do fluxo, feitos no mesmo traço em `ui/icons.js` (`OURS`). Pedido em 29/12/2026.
- Os ciclos que passaram, as previsões e o que se repete ficam em `/ciclo?tela=historico` (`screens/cycle-history.js`): na tela do Ciclo, empurravam o registro do dia. As cores são as do Ciclo: período em vermelho e cada sintoma na cor do assunto (`topicColor`, em `app/cycle-log.js`).
- Objetivo, cartela, consultas, perguntas e ondas de calor ficam em `preferences.cycleGoal`.
- Saíram da tela, sem apagar nada: conquistas, foto como prova, meta de vezes por semana, hábito depois de outro, escolher ícone e cor, criar vários de uma vez, calendário do Ciclo e quantidade de orgasmos.

## Ajustes e primeiro acesso

- O bloqueio do app (`app/lock.js`, `services/device-lock.js`) é só deste aparelho: pede a chave do aparelho ao abrir e depois de um minuto fora. É trava de tela, não criptografia. Não aparece nos apps das lojas.
- Ajustes é uma coluna só no computador, como no celular. Recusado em 29/12/2026: três colunas.
- Ajustes é uma lista curta: a foto e seis assuntos (Aparência, Áreas e menu, Categorias, Avisos e agenda, Dados e segurança, Ajuda), sem texto embaixo; o que está valendo fica à direita. Decidido em 30/12/2026. Recusado: blocos com títulos e um ícone de cada cor.
- Nos Ajustes o ícone é de uma cor só. Só tem cor (`hue`) o que já tem cor nas telas, como Hábitos e Ciclo. Preferências e Agenda Google não são mais telas; os endereços antigos abrem a que ficou com o assunto (`JOINED`, em `app/navigation.js`).
- Ao restaurar, “Juntar” ou “Trocar” fica no alto da folha: é a escolha que pode tirar coisas da conta. Folha que só conta algo termina em “Entendi” (`understood`, em `sheets/form.js`).
- Ajustes abre pela foto, não pelo menu das áreas. Cada linha é uma tela própria. O endereço de cada uma está em `app/navigation.js`; os do app anterior que não têm tela caem em Ajustes.
- Leitura e atenção são uma lista só (`features/account/look.js`). O que é aparência vai em `settings.look`; `slowNotices`, `oneAtATime` e `vibrationEnabled` vão em `preferences`. Na tela de entrada a escolha fica no aparelho (`app/device-look.js`) e passa para a conta nova.
- Ligar o Ciclo à mão grava `areas.cycleChosen`, que vale mais que o gênero do perfil. O Diário aparece até alguém desligar.
- Conta nova passa por `comeco`, três passos, até `onboardingComplete`: nome, o que aparece e a primeira tarefa. Quem entrou com Google já disse o nome no aceite e começa no segundo. Gênero e peso só no Perfil; o Ciclo começa desligado e se liga no segundo passo. Idade não é pedida, só a confirmação dos 16 anos.
- Hoje vazio, para quem nunca escreveu uma tarefa, mostra "Por onde começar" (`features/day/first-moves.js`). Cada coisa sai da lista quando é feita.
- Dinheiro escrito em Hoje, no Calendário ou no começo sem nenhuma conta abre a folha de criar a conta e guarda os dois juntos (`addWithAccount`). Antes virava tarefa e o valor sumia. O saldo digitado é o de agora, já sem o gasto.
- As novidades de antes de a conta existir contam como vistas.
- O que a pessoa faz com a conta passa por `app.service` (`services/account.js`). Na conta de exemplo, `app/sample-service.js` responde.
- O backup tem o mesmo formato do app anterior (`features/backup/backup-file.js`). Cada registro é conferido antes de entrar (`records.js`), e a lixeira não vai no arquivo.
- A lixeira vencida sai em `catchUp`, quando a conta abre. O que saiu de vez deixa o banco na madrugada seguinte ao dia de folga (`purge_deleted_records`). Tabela nova com `deleted_at` entra na lista da limpeza.
- O banco guarda uma linha por registro, então cada um fica num lugar só: na conta ou em um item da lixeira (`features/trash/settle-trash.js`, ao ler e ao gravar). Sem isso, o que o backup traz de volta some ao recarregar.
- O lançamento não vale sem a conta dele, nem o item sem a lista. Restaurado, ele traz a conta ou a lista que também saiu; a conta volta com tudo que saiu com ela (`features/trash/restore.js`). A transferência entre duas contas apagadas espera pela segunda, e o saldo da primeira não muda. A conta que algo ainda usa volta ao abrir e ao juntar dois aparelhos.
- Outro aparelho pode mexer no que já saiu do banco. A gravação dele é recusada, a conta é lida de novo e as duas se juntam: a lista, a tarefa, o hábito ou a conta em uso volta (`data/merge-accounts.js`, `features/finance/settle-finance.js`). Por isso `20261227223000_purge_deleted_records.sql` só entra no banco depois de esta versão estar no ar. `tests/cloud-devices-check.mjs` sorteia dois aparelhos com a limpeza no meio.
- O resumo da manhã (`summary`, em `reminders/plan.js`) só leva quantidades e vem desligado. Precisa de `20261226150000_reminder_summary.sql` no banco antes de ir ao ar: sem ela, a agenda de quem ligar não é gravada. Já está nos dois bancos.
- Saíram da tela, sem apagar nada: cor de destaque, cor do ícone, símbolo e cor do perfil, modos e blocos da tela inicial, ordem do menu, tom das mensagens, "Confirmar antes de apagar", "Revisão semanal", semana no sábado, altura, "Como funciona" e perguntas comuns.

## Código

- JavaScript puro com `// @ts-check` nas regras, Vite, Supabase, Cloudflare Pages.
- `src/js/features`: regra. Recebe dados, devolve resultado, não toca na tela. `src/js/app`: telas e ações. `src/js/ui`: peças de desenho.
- A conta tem o formato que o `RelationalAccountStore` devolve. Toda mudança passa por `createAccountState` (`app/account-state.js`): vale na hora, grava em seguida e devolve o desfazer.
- HTML só pelo template `h`. `raw` nunca recebe texto digitado.
- Dinheiro em centavos inteiros. Dia sempre em `AAAA-MM-DD`, no fuso do aparelho.
- RLS em tabela nova ou alterada. Hash de CSP em `_headers` atualizado quando `public/loading-appearance.js` ou script embutido mudar.
- Sass fica na 1.x: a 2 não compila o Bootstrap 5.3. O Capacitor fica na 8: a 9 pede todos os pacotes juntos e mudança nos projetos de `android` e `ios`. O Dependabot só abre branch para correção de segurança (`.github/dependabot.yml`); o resto se atualiza à mão, com os testes de tela.
- Dados de exemplo sem nada pessoal (`app/sample-account.js`).

## Comandos

- `npm run dev` e abrir `/inicio?preview`: o app com dados de exemplo, sem login.
- `npm test`, `npm run types`, `npm run lint`, `npm run format:check`, `npm run build`.
- Endereço de teste, refeito a cada push: `develop.aurora-9ze.pages.dev`. As contas são as do banco de desenvolvimento.
- Para entrar no `npm run dev`: chaves do projeto de desenvolvimento em `.env.local` (veja `.env.example`).
- `npm run dev` e abrir `/design-system.html`: todas as peças, com claro, escuro e as escolhas de leitura.
- `npm run test:site`: monta o site e passa de um app para o outro, nos mesmos três tamanhos.
- `npm run test:tela`: Hoje, Planejar e Buscar, Finanças, Cuidados, Ajustes, entrada, primeiro acesso, a mesma conta em dois aparelhos, listas divididas entre duas contas e todas as peças do design system em 390, 320 e 1366 px. Sem o Chromium do Playwright, use `CHROME_PATH`. Nada sai da máquina: `tests/support` faz o papel do Supabase, com os mesmos códigos de erro.
- `npm run brand:generate`: refaz, a partir do sol, a logo em arquivo, os ícones, a imagem de compartilhar o link e as fotos que aparecem ao instalar.
- Teste sempre no iPhone 14 e no computador, claro e escuro.
- No Safari do iPhone (26), a página aparece atrás da barra de endereço. Ele só cobre essa parte com a cor de um elemento fixo de verdade, encostado embaixo, na largura toda, com mais de 10 px e cor lisa: é o `.tabs-floor`. Degradê, `::after` e descer além da tela não funcionam. A regra está em `LocalFrameView::fixedContainerEdges`, no WebKit.
- No iPhone, um campo fixo embaixo faz o sistema empurrar a página inteira quando o teclado abre. Por isso o campo de escrever (`app/capture.js`) sobe antes do foco, para a altura do teclado, e só depois se ajusta à medida certa (`app/keyboard.js`).
- No Safari, tocar num botão não leva o foco até ele, e soltar o toque num campo desmarca o que `select()` marcou. A folha (`app/sheet.js`) já cuida dos dois. O WebKit do Playwright no Windows trata campo de data como texto: falha de data ali não vale para o iPhone.
