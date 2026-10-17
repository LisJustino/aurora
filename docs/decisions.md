# Decisões técnicas

## D-001 — Manter SPA e compartilhar a casca

As rotas existentes são telas dentro de um shell compartilhado; recriar navegação, estado e modais em vários documentos criaria duplicação. `pages/*.html` são entradas de rota leves que configuram a primeira tela via `meta[name="aurora-route"]`; a aplicação continua com navegação por hash.

## D-002 — Foco é visualização de Planejar

Foco e o cronômetro são uma ferramenta, não uma nova seção de planejamento. O alias legado `#estudos` e a entrada `pages/estudos.html` preservam acessibilidade sem migrar dados.

## D-003 — CSS particionado na ordem anterior

Os estilos foram separados por grupos contíguos e responsabilidade. `src/css/main.css` importa a ordem anterior dos blocos, pois a cascata existente tem overrides posteriores. Uma reorganização semântica mais agressiva deve ser medida e testada separadamente.

## D-004 — Extração gradual de JavaScript

Datas, moeda, DOM seguro, IDs, roteamento, acesso ao perfil e cálculos financeiros têm módulos próprios. `main.js` ainda é o ponto de composição e concentra templates/eventos; a extração completa será feita feature por feature para preservar a ordem de inicialização e o acesso ao estado.

## D-005 — Persistência local compatível

Preservam-se os nomes de chaves `aurora.app.*`, o envelope `{v,t}` e as versões de backup 1 e 2. Não há backend, autenticação de conta, sincronização ou conexão bancária.
