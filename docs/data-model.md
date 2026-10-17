# Modelo de dados e compatibilidade

## Persistência

O estado é mantido em `localStorage`, uma chave por fatia:

```text
aurora.app.tasks
aurora.app.subjects
aurora.app.sessions
aurora.app.timer
aurora.app.settings
aurora.app.water
aurora.app.gym
aurora.app.finance
aurora.app.cycle
aurora.app.cycleLog
aurora.app.weight
```

Cada valor armazenado tem o envelope `{ "v": <estado>, "t": <timestamp> }`. A inicialização em `main.js` aplica `normalizeSlice`; configurações usam `normalizeSettings`. O módulo de baixo nível em `src/js/services/storage.js` apenas serializa JSON. Há ainda resumos locais com prefixo `aurora.brief.*`.

## Forma dos dados do domínio

- Tarefas: `id`, título, concluído, lista, data, prioridade e campos opcionais (repetição, etiquetas, notas, subtarefas).
- Estudos: matérias, sessões concluídas e cronômetro ativo; vínculos de matéria usam IDs e nomes persistidos.
- Perfil/configuração: áreas habilitadas, aparência, categorias, listas, preferências e indicador local `onboardingComplete`.
- Áreas de tarefas começam com `Pessoal`; `Estudos` é uma área opcional de Foco, não uma lista de tarefas. Ao carregar configurações antigas, a opção de tarefa chamada `Estudos` sai da configuração, mas os registros já marcados com esse nome continuam intactos e filtráveis em Planejar como itens antigos.
- Finanças: `accounts`, `tx`, `budgets`, `goals` e `recurring`. Valores financeiros são inteiros em centavos (`initialCents`, `cents`, `limitCents`, `targetCents`, `savedCents`). Lançamentos relacionam contas por IDs e podem usar `groupId`/`recId`; transferências usam `toAccountId`.
- Academia, Água e Ciclo: registros locais por dia; o ciclo tem registros estruturados e notas por data.

O objeto de cada feature e os campos opcionais são definidos pelos produtores em `main.js` e pelas normalizações atuais; não há migração geral de esquema. Entradas ausentes recebem defaults. Ao carregar, coleções e campos usados pela interface passam por validação estrutural; registros incompatíveis são omitidos apenas da cópia em memória, a fatia original permanece no `localStorage` e fica bloqueada para gravação. Ajustes permite baixar o conteúdo bruto bloqueado como cópia de recuperação e importar um backup compatível para substituição explícita.

## Backup

O backup JSON usa `app: "aurora"` e versões aceitas 1 e 2. `parseBackup` valida o envelope e os registros antes da confirmação de restauração; se detectar registros malformados, rejeita o arquivo inteiro, sem importar parcialmente. IDs existentes são preservados quando válidos/únicos; IDs duplicados ou inválidos são regenerados pela lógica de importação. Restaurar substitui explicitamente as fatias; não é sincronização ou merge automático.

Se houver dados locais bloqueados, o backup normal fica desativado para evitar produzir um arquivo que aparente conter todos os dados enquanto omite registros inválidos. A cópia de recuperação em Ajustes contém os valores brutos das chaves bloqueadas e não é um backup diretamente importável; mantenha-a junto de um backup Aurora válido antes de recuperar ou substituir dados.

## Regras de preservação

- Não renomeie ou remova chaves, IDs, `accountId`, `toAccountId`, `groupId`, `recId` ou vínculos de estudos sem plano de compatibilidade.
- Não converta valores financeiros persistidos: os lançamentos existentes já usam centavos inteiros.
- Não limpe o armazenamento para testes. Use um perfil de navegador isolado e identificado.
- Se o JSON de uma fatia principal não puder ser lido, não sobrescreva essa chave automaticamente; faça backup/recuperação explícita.
- Não use `localStorage.clear()` em validação nem misture dados de produção com dados de teste.
