# Validação e testes

## Ambiente atual

O projeto não usa bundler nem dependências npm. Para executar os testes automatizados, inicie um servidor HTTP na raiz do repositório:

```bat
python -m http.server 8765
```

Abra `http://localhost:8765/tests/` no navegador. O runner nativo utiliza módulos JavaScript do navegador e não exige dependências externas.

A validação automatizada cobre utilitários, integridade básica de registros, roteamento e cálculos financeiros. Ela não substitui a validação manual de interface, persistência, backups e interações.

## Verificações para alterações de interface

1. Abra `http://localhost:8765/` e confirme que a aplicação é renderizada sem erros no console.
2. Abra diretamente as entradas em `pages/` e confirme que o metadado direciona para a rota esperada.
3. Teste a navegação por hashes e os menus móvel e desktop.
4. Verifique formulários, modais, foco de teclado, largura móvel e ausência de overflow horizontal.
5. Confira no DevTools Network se há imports CSS ou JavaScript com erro.
6. Recarregue a página e confirme que os dados relevantes continuam disponíveis.

## Estudos / Foco

- Abra `pages/estudos.html` diretamente e acesse `#estudos` a partir de `index.html`; confirme que o alias continua levando a Foco dentro de Planejar.
- Confirme o estado de área desativada e ative Estudos sem apagar sessões existentes.
- Cadastre uma matéria, inicie, pause e conclua uma sessão; recarregue e confirme a persistência da matéria, da sessão e do histórico.
- Registre uma sessão manual, edite e exclua uma sessão; confirme que o histórico e a meta diária refletem as alterações.
- Verifique na rede o carregamento de `src/js/features/studies/template.html`.
- Inicie um Pomodoro com durações curtas de teste; confira o progresso circular, a mudança para pausa, a notificação com ação de pausar e o comportamento contínuo, sem pausa automática ou som.
- Abra e feche a central de notificações pelo sino em desktop e celular; confira estado vazio, contador, concluir, adiar e dispensar lembretes, além do fechamento pelo botão e pela tecla Escape.

### Registro histórico de Estudos — 2026-10-16

Uma validação anterior em servidor HTTP local e origem isolada registrou:

- Entrada direta por `pages/estudos.html` e acesso por `index.html#estudos`.
- Ativação da área, cadastro de matéria, registro manual e sessão pelo cronômetro.
- Matéria e sessões preservadas no `localStorage` após recarregar; histórico e meta renderizados corretamente.
- Correspondência dos 22 slots do template com a composição JavaScript, sem erros de página.
- `git diff --check` sem erros; foram observados avisos de conversão LF/CRLF.

Os dados usados ficaram restritos à origem isolada de teste. Esse registro é histórico e não substitui a execução dos cenários após novas alterações.

## Testes automatizados

Execute os testes em `http://localhost:8765/tests/` e confira o resumo e o resultado individual de cada caso.

### Resultado registrado — 2026-10-16

**13/13 testes aprovados.**

1. Reconhece objetos simples e rejeita formatos incompatíveis.
2. Aceita objetos sem protótipo e rejeita instâncias de classes nativas.
3. Filtra registros inválidos e informa a quantidade preservada.
4. Preserva referências válidas e conta todos os registros rejeitados.
5. Converte valores monetários brasileiros para centavos exatos.
6. Rejeita valores monetários inválidos ou fora do intervalo seguro.
7. Aceita sinais, espaços e decimais válidos em valores monetários.
8. Valida datas civis, incluindo anos bissextos.
9. Rejeita datas com formato incorreto ou dias inexistentes.
10. Mantém os aliases e limita rotas desconhecidas a Início.
11. Calcula saldos em centavos e exclui cartão do saldo líquido.
12. Ignora lançamentos pendentes no saldo das contas.
13. Resume o mês distinguindo transferências e compras no cartão.

O resultado se refere aos casos implementados no runner; não comprova a ausência de falhas em todos os módulos ou fluxos da aplicação.

## Integridade de dados e backups

**Importante:** execute os testes destrutivos somente em uma origem e perfil de navegador isolados. Não use os dados reais da aplicação.

- Abra `/tests/` por HTTP e confirme que todos os testes automatizados aparecem como aprovados.
- Em uma origem isolada, injete uma fatia com registros malformados e confirme que a aplicação inicializa, identifica a fatia afetada e preserva o valor bruto sem sobrescrevê-lo.
- Em Ajustes, baixe a cópia de recuperação e confira se contém os valores brutos bloqueados. Essa cópia não deve ser tratada como backup importável.
- Tente importar backups válidos das versões 1 e 2 e confirme a substituição explícita dos dados.
- Tente importar um backup com registros inválidos e confirme que ele é rejeitado integralmente antes da confirmação.
- Após uma restauração válida, recarregue a aplicação e confirme que a fatia voltou a ser gravável e que os dados esperados persistiram.
- Verifique o comportamento quando uma gravação no armazenamento falha durante a restauração. Confirme se a aplicação comunica a falha sem informar sucesso indevidamente.
- Teste dados ausentes, JSON inválido, formatos incompatíveis e backups acima do limite permitido.
- Não execute `tests/integrity-check.html` no perfil real: esse teste modifica chaves do `localStorage`. Use somente a origem isolada prevista para a validação.

## Verificações para Dados e Finanças

Utilize um perfil de navegador ou uma origem isolada, sem apagar o perfil existente.

- Digite `0,10`, `1.234,56` e `10.000,00`; confira os centavos e a formatação.
- Confirme que valores vazios, negativos em campos que exigem valores positivos e separadores ambíguos são tratados corretamente.
- Registre uma receita e uma despesa; compare receita, despesa, resultado e saldo com a soma manual em centavos.
- Edite e exclua um lançamento; confirme que os totais não duplicam e são recalculados.
- Teste transferências e compras no cartão separadamente; não contabilize transferências como receita ou despesa.
- Teste filtros por mês, tipo, conta, categoria e busca, inclusive na virada de mês e ano.
- Recarregue a aplicação e confirme a persistência dos lançamentos.
- Gere um backup antes de testar a restauração.
- Teste faturas válidas, pagamentos parciais e tentativas de pagamento acima do valor em aberto.
- Confira saldos com lançamentos pagos e pendentes, além de contas bancárias, dinheiro e cartão de crédito.

## Registrar resultados

Para cada rodada de validação, registre a data, o ambiente, os comandos executados, os cenários testados e seus resultados.

Diferencie explicitamente:

- **Aprovado:** cenário efetivamente executado e validado.
- **Falhou:** cenário executado com resultado diferente do esperado.
- **Não executado:** cenário ainda não validado.
- **Limitação conhecida:** comportamento ou cobertura que ainda exige implementação ou investigação.

Um servidor HTTP respondendo não comprova que JavaScript, armazenamento, acessibilidade ou interações funcionaram.

## Comandos de validação

Execute na raiz do repositório, pelo CMD integrado do VS Code:

```bat
git diff --check
node --check tests\run.js
git status --short --untracked-files=all
```

Depois, execute os testes pelo navegador em `http://localhost:8765/tests/`.

Antes de concluir uma fase, revise as alterações com `git diff`, confirme que os arquivos não relacionados ao trabalho foram preservados e registre o que ficou pendente. Não faça commit, push, merge ou exclusão de arquivos sem autorização explícita.
