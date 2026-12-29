# Pendências do aurora novo

Uma parte por vez, na ordem. Cada parte atravessa tudo: dado, regra, tela e teste. Quando fica pronta, entra no site no lugar da tela antiga. Risque quando terminar.

## No site desde 23/12/2026: Entrar, Hoje, Planejar e Buscar

- [ ] Um molde só para as áreas: a Lis achou as telas bagunçadas em 29/12/2026 (cada uma de um jeito, coisa demais junta, coisas no lugar errado, buracos). Finanças está pronta e aprovada, os menus internos viraram o título em todas as áreas, e Planejar está pronto, com as listas todas abertas no computador. Cuidados está no molde e Hoje foi alinhada em três colunas; falta a Lis olhar Hoje.
- [x] Contar os registros do banco de produção antes e depois, só leitura. Igual nas duas vezes.
- [x] Levar para a `main` e conferir o site no ar, sem entrar em nenhuma conta.
- [ ] Testar no iPhone: entrar com senha, receber o código por e-mail, voltar do Google, resolver algo em Hoje, ir para Finanças e voltar. Apagar os dados só com conta de teste: não dá para recuperar.
- [x] Troca de versão: se falta um arquivo logo depois de um envio, a página avisa e abre sozinha, e cada envio leva junto os arquivos da versão no ar.
- [x] No próximo envio, abrir o site no primeiro minuto e ver no registro do build quantos arquivos vieram junto.
- [ ] Testar no iPhone: guardar a imagem do ano pela janela de compartilhar, a folha de objetivo completo e o mês do Diário.

Saíram de propósito, porque o Hoje novo não tem blocos: modo da tela inicial, mensagem pessoal e escolher quais blocos aparecem. O que cada pessoa escolheu continua na conta.

## Partes

- [x] **1. Base e Hoje**
  - Entrega: abrir o dia, marcar, adiar, desfazer e escrever o que falta, com dados de exemplo no formato do banco.
- [x] **2. Entrar e salvar**
  - Entrega: entrar com e-mail e senha, código ou Google, trocar a senha, manter conectado e usar Hoje com os dados da conta. Sem internet ou com erro ao salvar, avisa e tenta de novo. Dois aparelhos se juntam sozinhos.
  - Veio junto, para Hoje servir sozinho: compromissos da Agenda Google, contas fixas do mês que chegou, lembretes e ponto de novidade no menu.
- [x] **3. Editar e planejar**
  - Entrega: tocar num item e mudar nome, dia, hora, repetição, passos, prioridade e aviso; Calendário, Listas e Ano; Buscar.
  - Veio junto: fechar a semana e fechar o ano, que estão no protótipo e não estavam em nenhuma parte. Ficam no lugar de preparar a semana e da retrospectiva.
  - Os feriados nacionais aparecem no Calendário sem conectar nada, e "Hoje" volta de qualquer dia ou mês.
  - Falta testar no iPhone: teclado aberto na folha, arrastar item da lista, convite por mensagem e aviso numa tarefa.
- [x] **4. Finanças**
  - Entrega: Mês, Contas, Fatura, Planos, lançar gasto, entrada e transferência, extrato do banco e simulações.
  - Fora do mês de agora, um botão antes das setas volta para ele, como no app anterior e no Calendário.
  - A folha de uma conta ou entrada já muda nome, dia e valor só daquela vez. Mudar a conta fixa inteira entra aqui.
  - Pronto quando: saldos e faturas batem com o app anterior na mesma conta; conta fixa editada vale para os meses seguintes.
  - Veio junto o MEI, que estava na parte 6: ele divide o endereço de Finanças. Voltaram o filtro de pessoal e empresa, o saldo previsto e o código Pix.
  - As contas de saldo e de fatura são as mesmas funções do app anterior, sem mudança. Falta olhar numa conta de verdade e testar no iPhone.
- [x] **5. Cuidados**
  - Entrega: Hábitos, Diário e Ciclo completos, com a pílula e a consulta em Hoje.
  - `20261223170000_diary_and_cycle_columns.sql` já está nos dois bancos. Sem ela, o Diário, as três opções de intimidade, a cor do sangramento e os coágulos não são gravados.
  - Falta testar no iPhone: escrever no Diário com o teclado aberto, os seletores de data do Ciclo e baixar o resumo em PDF.
- [x] **6. Primeiro acesso e Ajustes**
  - Entrega: criar conta, quatro passos, perfil com foto, acessibilidade, lembretes, agenda, categorias, dados, lixeira, novidades, ajuda e apagar conta.
  - `20261223184000_new_account_profile.sql` já está nos dois bancos. Sem ela, escolher "Mulher trans", "Homem trans" ou "Travesti" impede salvar a conta.
  - Falta testar no iPhone: ligar lembretes e o resumo da manhã, trocar a foto, baixar o .zip e conectar a Agenda Google.
  - Falta conferir no iPhone as telas novas: cartão em Contas, saldo em Finanças, botão "?" e Diário.
- [x] **7. Site**
  - Entrega: página inicial, termos, privacidade, guias, página que não existe e página sem internet com o visual novo.
  - Falta testar no iPhone: abrir o site sem estar na conta e tocar no exemplo.
- [x] **8. Tirar o app anterior**
  - Entrega: o build não monta mais o app anterior. Todas as telas são deste.
  - Falta conferir no iPhone se quem tem o app instalado recebe a versão nova.

## Decidir

Existe no app anterior e não está no protótipo. Nada disso foi apagado da conta; falta dizer se volta.

- Hábitos: conquistas, foto como prova, criar um hábito de "evitar".
- Planejar: rotinas prontas, semana com a carga de cada dia, retrospectiva, vários itens de uma vez.
- Tarefa: escolher o ícone. O já escolhido continua aparecendo.
- Listas: pasta, cor, fixar, buscar dentro, 17 dos 21 modelos e convite só para ver (os já feitos continuam valendo).
- Ano: intenção, trimestre e 21 das 24 ideias de meta.
- Check-in da manhã.
- Ajustes: a cor do ícone do app. A ordem do menu já voltou.

## Fora do código

- [x] Política de Privacidade: motivo do gênero e do peso, e o que acontece com a altura já informada.
- [ ] Google Cloud: enviar a logo nova na tela de consentimento. O arquivo de 120×120 está pronto.
- [ ] Supabase: ligar a proteção contra senha vazada. Só existe no plano pago; a conta está no gratuito.
- [ ] Supabase: ver se o servidor exige maiúscula, minúscula, número e símbolo na senha. A tela nova pede só 12 caracteres e avisa quando ele recusa.
- [ ] Supabase de desenvolvimento: liberar a volta do Google para o endereço de teste e conferir se o e-mail de entrada leva o código.
- [ ] Banco: aplicar `20261227223000_purge_deleted_records.sql`, que tira o que foi apagado de vez. Só depois de esta versão estar no ar: primeiro no de desenvolvimento e, com a cópia do dia feita, no de produção. Aí contar nas Novidades.
- [ ] Revisão de Privacidade e Termos por advogado. Levar estas três dúvidas:
  - ECA Digital (Lei 15.211/2025, em vigor desde 17/03/2026): basta a pessoa marcar que tem 16 anos? O Ciclo tem registros de intimidade.
  - Dados nos Estados Unidos: os contratos do Supabase, da Cloudflare e do Resend trazem as cláusulas-padrão da ANPD (Resolução 19/2024)?
  - Marco Civil, art. 15: a guarda de acessos por 6 meses fala de empresa. Confirmar que não vale para pessoa física sem fins econômicos.
- [x] Apagar no GitHub as branches do Dependabot.
- [ ] Lojas: montar os apps com `codemagic.yaml` (os projetos estão em `android` e `ios`), contas de desenvolvedor, conta de teste para os revisores. Capa, ícone e seis telas já estão com o visual novo.
- [x] Cópia diária do banco: ligada em 27/12/2026, com a primeira cópia guardada.
- [x] Cópia diária do banco: como apagar de novo, depois de restaurar, as contas excluídas nesse meio-tempo (README, "Cópia diária").
- [ ] Cópia diária do banco: fazer a primeira restauração de teste. Precisa da chave privada, da senha dela e de um projeto vazio.
- [x] Política de Privacidade 3.2, que diz que o banco fica nos Estados Unidos, com novo aceite de todas as contas.
- [x] Política de Privacidade 3.1, com as cópias de segurança e novo aceite de todas as contas.

## Retorno da Elisa em 28/12

- [ ] Conferir no iPhone: Hábitos, Ciclo, Ano, página da conta, Diário, botão amarelo e o campo Aviso.
- [ ] Conferir no iPhone: a folha do diário só abre depois de confirmar a data.
