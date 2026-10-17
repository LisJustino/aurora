# Instalação e uso offline

O manifest e os ícones tornam o Aurora instalável em navegadores compatíveis. O service worker usa cache de rede em primeiro lugar para recursos locais da mesma origem e recorre à cópia armazenada apenas quando a rede falha. Requisições com query string e qualquer caminho `/api/` ficam fora do cache; dados e respostas autenticadas não são armazenados pelo worker.

Os caminhos do manifest e do worker são relativos à raiz publicada, inclusive quando o site está em um subdiretório. O registro funciona em HTTPS e em `localhost`; navegadores sem service worker continuam usando o app normalmente enquanto online. Depois de abrir a aplicação uma vez online, recarregue-a para que o worker assuma o controle e armazene a casca e os recursos acessados. O uso offline não sincroniza nem envia dados.

Para validar, sirva a raiz por HTTP local, abra `http://localhost:8765/`, confirme no painel Application que o manifest e o worker carregaram, visite as telas desejadas enquanto online e depois teste uma recarga offline. Verifique também que uma URL `/api/` nunca aparece no cache.
