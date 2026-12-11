import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { qrSvg } from '../utils/qr.js';
import { pixKey, pixPayload } from '../constants/support.js';

// Ajustes > Apoiar o Aurora. Só aparece quando há uma chave Pix configurada.
// Mostra a chave e um QR code Pix sem valor fixo, gerados aqui no aparelho.
// O pagamento acontece no app do banco de quem doa; o Aurora não recebe dados do pagamento.
export function supportSettings() {
  const key = pixKey();
  const payload = pixPayload();
  if (!key || !payload) return '';
  return h`<section class="card settings-section-card support-card" aria-labelledby="support-title">
    <span class="support-mark" aria-hidden="true">${icon('sun', 22)}</span>
    <h2 id="support-title">Apoiar o Aurora</h2>
    <p>O Aurora é gratuito e sem anúncios. Se ele te ajuda e você quiser, pode apoiar com o valor que fizer sentido para você.</p>
    <p class="small muted">É opcional e não muda nada no app: tudo continua liberado para todo mundo.</p>
    <div class="support-pix">
      <figure class="support-pix-qr">
        ${raw(qrSvg(payload, { label: 'QR code Pix para apoiar o Aurora, sem valor fixo' }))}
        <figcaption class="small muted">Leia no app do banco e escolha o valor.</figcaption>
      </figure>
      <div class="support-pix-key">
        <span class="small muted" id="support-pix-label">Chave Pix aleatória</span>
        <code aria-labelledby="support-pix-label">${key}</code>
        <button type="button" class="btn primary" data-action="support-copy-pix">${icon('copy', 16)}Copiar chave Pix</button>
      </div>
    </div>
    <p class="small muted">O Pix é feito no app do seu banco, fora do Aurora. O Aurora não recebe nem guarda dados do pagamento.</p>
  </section>`;
}
