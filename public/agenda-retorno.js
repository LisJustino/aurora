// Volta da autorização da Agenda Google para o app de Android e iPhone. O código só serve junto com o
// verificador guardado no app que pediu, e sai do endereço assim que é lido.
(function () {
  var received = new URLSearchParams(window.location.search);
  var state = received.get('state');
  var sent = new URLSearchParams();
  ['code', 'state', 'error'].forEach(function (name) {
    if (received.get(name)) sent.set(name, received.get(name));
  });
  window.history.replaceState(null, '', window.location.pathname);
  if (!state) {
    document.getElementById('message').textContent = 'Esta página só funciona ao conectar a Agenda Google pelo app.';
    document.getElementById('open').textContent = 'Ir para o Aurora';
    return;
  }
  var address = 'br.com.aurora.rotinas://agenda/callback?' + sent.toString();
  document.getElementById('open').href = address;
  window.location.replace(address);
})();
