# Aurora

Aurora é uma aplicação web responsiva de organização pessoal. A interface veio do artefato preservado em [aurora-legacy.html](./aurora-legacy.html); a aplicação executável usa HTML, CSS e JavaScript em arquivos separados, sem framework ou processo de build.

## Executar

Use um servidor HTTP estático a partir da raiz do projeto. Com Python:

```powershell
python -m http.server 8765
```

Abra `http://localhost:8765/`. O projeto também pode ser servido pelo Live Server do VS Code. Não abra os módulos ES diretamente por `file://`, pois os navegadores restringem imports nesse modo.

Não há dependências npm, backend ou configuração de serviços externos necessária para a aplicação básica.

## Páginas e navegação

- `index.html` é a entrada canônica.
- `pages/` contém entradas HTML leves com metadados específicos para abrir cada rota da SPA, sem cópias da navegação ou da lógica.
- As páginas compartilham o mesmo aplicativo e o mesmo armazenamento local. A navegação interna continua usando hashes (`#planejar`, `#financas` etc.).
- Foco é uma área opcional dentro de Planejar, com cronômetro, matérias e histórico. `pages/foco.html` e `pages/estudos.html` são atalhos de entrada para essa visualização; Estudos não é uma lista de tarefas.
- O conteúdo interativo das telas ainda é renderizado por `src/js/main.js`. As entradas em `pages/` não são páginas HTML estáticas independentes; a extração dos templates de tela é uma etapa futura.

## Organização do código

- `src/css/tokens.css`, `base.css`, `layout.css` e `main.css`: tokens, regras base, estrutura e ponto de entrada dos estilos.
- `src/css/components/`: estilos reutilizáveis e ajustes responsivos. Os imports em `main.css` preservam a ordem original para evitar regressões de cascata.
- `src/css/pages/`: estilos específicos para Início, Aurora e Finanças.
- `src/js/main.js`: composição atual da aplicação, estado da interface, templates dinâmicos, eventos e inicialização.
- `src/js/core/`: resolução de rotas e regras de acesso ao perfil.
- `src/js/features/finance/calculations.js`: cálculos financeiros sem manipulação de DOM.
- `src/js/services/`: armazenamento local e busca determinística usada pela conversa.
- `src/js/utils/`: templates HTML escapados, moeda, datas e IDs.
- `docs/`: arquitetura, estrutura, modelo de dados, testes e decisões.
- As skills pessoais do Aurora para o VS Code ficam em `~/.copilot/skills/`, fora deste repositório; um workspace multi-root local permite visualizá-las junto com o projeto.
- `CLAUDE.md`: instruções gerais para agentes que trabalham neste repositório.

Consulte [docs/project-structure.md](./docs/project-structure.md) antes de adicionar uma rota ou feature, [docs/architecture.md](./docs/architecture.md) para os contratos atuais e [docs/design-system.md](./docs/design-system.md) para os tokens e regras visuais.

## Funcionalidades

Início, tarefas, Planejar/Foco, perfil e ajustes; áreas opcionais de Finanças, Água, Academia e Ciclo; assistente com busca local; backup/restauração; tema claro/escuro e layout responsivo. Consulte [docs/data-model.md](./docs/data-model.md) para os dados que de fato são persistidos.

## Dados e privacidade

O estado principal fica no `localStorage` deste navegador, sob chaves `aurora.app.*`. O backup e a restauração são manuais. A aplicação não sincroniza os dados com servidor nem conecta contas bancárias. A configuração local do perfil não é autenticação.

## Testes e limitações

Não existe pacote npm, bundler, lint configurado ou suíte automatizada no repositório. A validação disponível usa servidor estático e navegador. Consulte [docs/testing.md](./docs/testing.md) para verificações reproduzíveis e limitações conhecidas.

## Referência do produto

A experiência financeira segue princípios gerais de clareza e hierarquia. Não foi possível confirmar as telas atuais do aplicativo Minhas Finanças no ambiente utilizado; nenhuma tela ou marca foi copiada.
