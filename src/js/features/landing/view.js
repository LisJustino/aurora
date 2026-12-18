import { brandArcSvg } from '../../utils/brand-mark.js';
import { initializeFaqDisclosure, renderLegalDialog } from '../footer/view.js';
import { iconSvg } from '../../utils/icons.js';
import { landing, login, privacy, signup, terms } from './links.js';

// Landing do protótipo aprovada: herói com prévia do app, pilares das áreas,
// faixa de ritmo Dia/Noite e FAQ. O cabeçalho (com tema e acessibilidade),
// o rodapé com instalação e o diálogo legal são os da produção.
const landingControllers = new WeakMap();

const PILLARS = [
  {
    icon: 'sun',
    bg: '#c9735d',
    title: 'Planejar',
    text: 'Hoje, semana e plano anual no seu ritmo: listas com as suas categorias — ou sem nenhuma — itens com quantidade e peso, e metas mensais, semestrais ou anuais como você escolher.',
  },
  {
    icon: 'sparkles',
    bg: '#b9832a',
    title: 'Dinheiro',
    text: 'Extrato do mês com os gastos nas suas categorias, quanto ainda está livre, metas de economia, parcelas e contas — em frases claras.',
  },
  {
    icon: 'fillLeaf',
    bg: '#627d4a',
    title: 'Hábitos',
    text: 'Check-in rápido com um toque, sequência gentil com folga, hidratação com meta calculada para você — e um catálogo para experimentar ou criar do seu jeito.',
  },
  {
    icon: 'flower',
    bg: '#d87b89',
    title: 'Ciclo',
    text: 'Fases do mês desenhadas no horizonte e registro completo do dia — fluxo, corrimento, sintomas detalhados, humor, sono e exercício — como estimativa para conhecer seu ritmo, nunca como exame.',
  },
];

const FAQ = [
  [
    'Meus dados ficam onde?',
    'Na sua conta, em servidor protegido, sincronizados entre celular e computador. Sem anúncios e sem venda de dados. Ciclo e Diário são áreas privadas: só você acessa.',
  ],
  [
    'Posso baixar ou apagar meus dados?',
    'Sim, a qualquer momento em Ajustes › Dados: você baixa uma cópia completa ou apaga a conta e todos os dados, sem precisar pedir para ninguém.',
  ],
  [
    'O Aurora é de graça?',
    'Sim. Não há plano pago nem mensalidade. Existe apenas o Apoiar o Aurora, uma contribuição voluntária e opcional.',
  ],
  [
    'Funciona sem internet?',
    'Sim. Você pode anotar tarefas, hábitos e gastos offline; quando a conexão voltar, tudo sincroniza.',
  ],
  [
    'O Ciclo pode ser usado para evitar gravidez?',
    'Não. As previsões são estimativas para você acompanhar seu corpo — nunca método contraceptivo. Esse aviso fica sempre junto das previsões.',
  ],
  [
    'Quem decide as categorias e a organização?',
    'Você. As listas podem ficar sem categoria ou em categorias que você cria; cada meta tem o ritmo que você escolhe — um mês, um semestre ou o ano inteiro; e a ordem dos menus também se ajusta em Ajustes. Nada vem imposto.',
  ],
  [
    'O Ciclo é preciso?',
    'Ele ajuda a ter noção do seu ritmo, mas não é preciso como um exame ou como os aplicativos dedicados: são estimativas para perceber padrões. Por isso o registro do dia é completo — fluxo, corrimento, sintomas detalhados, humor, sono e exercício.',
  ],
];

const previewSun = () => `<div class="sun-wrap lp-prev-sun-wrap">
  <svg class="sun-svg" viewBox="0 0 300 158" aria-hidden="true">
    <line x1="12" y1="142" x2="288" y2="142" stroke="var(--line)" stroke-width="1.5"/>
    <path d="M 24 142 A 126 126 0 0 1 276 142" fill="none" stroke="var(--line)" stroke-width="14" stroke-linecap="round"/>
    <path d="M 24 142 A 126 126 0 0 1 215 34" fill="none" stroke="var(--lp-rosa)" stroke-width="14" stroke-linecap="round"/>
    <circle cx="215" cy="34" r="9" fill="var(--surface)" stroke="var(--lp-rosa)" stroke-width="4"/>
  </svg>
  <div class="sun-center">
    <strong class="num" style="font:700 34px/1 var(--font-sans);display:block">5 de 8</strong>
    <span style="font-size:12px;color:var(--muted)">feitos hoje</span>
  </div>
</div>`;

const BRAND_ARC_SVG = brandArcSvg();

export function landingHeader({ withNav = true } = {}) {
  return `<header class="lp-head">
      <a class="lp-brand" href="${landing}" data-public-action="landing" aria-label="aurora, página inicial">
        ${BRAND_ARC_SVG}
        <span>aurora</span>
      </a>
      ${
        withNav
          ? `<nav class="lp-nav" aria-label="Navegação principal">
        <button type="button" data-scroll-to="lp-pilares">O que cabe aqui</button>
        <button type="button" data-scroll-to="lp-faq">FAQ</button>
      </nav>`
          : ''
      }
      <div class="lp-actions public-header-actions">
        <button type="button" class="lp-icon-btn theme-trigger" id="lp-theme-toggle" data-public-control="theme-cycle"
          aria-label="Tema: automático. Alternar para tema claro" title="Tema atual: automático. Alternar para tema claro">${iconSvg('monitor', 20)}</button>
        <span class="lp-a11y-wrap">
          <button type="button" class="lp-icon-btn" id="public-accessibility-trigger" data-public-control="accessibility-toggle"
            aria-haspopup="true" aria-expanded="false" aria-controls="public-accessibility-panel" aria-label="Acessibilidade" title="Acessibilidade">${iconSvg('accessibility', 20)}</button>
          <div class="lp-a11y-panel" id="public-accessibility-panel" role="group" aria-label="Opções de acessibilidade" hidden>
            <strong>Acessibilidade</strong>
            <div class="lp-a11y-row"><span>Tema</span><span class="lp-a11y-seg" role="group" aria-label="Tema da página">
              <button type="button" data-public-control="mode" data-value="auto">Auto</button><button type="button" data-public-control="mode" data-value="light">Claro</button><button type="button" data-public-control="mode" data-value="dark">Escuro</button>
            </span></div>
            <div class="lp-a11y-row"><span>Letras maiores</span><span class="lp-a11y-seg">
              <button type="button" data-public-control="font" data-step="-1" aria-label="Letras menores">A−</button><button type="button" data-public-control="font-reset">Normal</button><button type="button" data-public-control="font" data-step="1" aria-label="Letras maiores">A+</button>
            </span></div>
            <div class="lp-a11y-row"><span>Contraste maior</span><button type="button" data-public-control="contrast" aria-pressed="false"><span class="accessibility-state">Desativado</span></button></div>
            <div class="lp-a11y-row"><span>Texto mais legível</span><button type="button" data-public-control="readable" aria-pressed="false"><span class="accessibility-state">Desativado</span></button></div>
            <div class="lp-a11y-row"><span>Sublinhar links</span><button type="button" data-public-control="links" aria-pressed="false"><span class="accessibility-state">Desativado</span></button></div>
            <div class="lp-a11y-row"><span>Espaçamento maior</span><button type="button" data-public-control="spacing" aria-pressed="false"><span class="accessibility-state">Desativado</span></button></div>
            <div class="lp-a11y-row"><span>Reduzir movimento</span><button type="button" data-public-control="motion" aria-pressed="false"><span class="accessibility-state">Desativado</span></button></div>
          </div>
        </span>
        <a class="lp-btn lp-ghost" href="${login}" data-public-action="login">Entrar</a>
        <a class="lp-btn lp-primary" href="${signup}" data-public-action="signup" aria-label="Criar conta grátis">Criar conta</a>
      </div>
    </header>`;
}

function landingFooter() {
  return `<footer class="lp-foot">
    <a class="lp-brand" href="${landing}" data-public-action="landing" aria-label="aurora, página inicial">
      ${BRAND_ARC_SVG}
      <span style="font-size:18px">aurora</span>
    </a>
    <span class="lp-foot-links">
      <button type="button" data-scroll-to="lp-faq">FAQ</button>
      <a href="${privacy}" data-legal-document="privacy">Privacidade</a>
      <a href="${terms}" data-legal-document="terms">Termos</a>
    </span>
  </footer>`;
}

export function landingMarkup() {
  return `
    <div class="public-site landing-marketing">
      <a class="skip" href="#landing-main" data-public-action="skip">Pular para o conteúdo principal</a>
      ${landingHeader()}
      <main class="public-main" id="landing-main" tabindex="-1">
        <section class="lp-hero" aria-labelledby="landing-title">
          <div>
            <h1 id="landing-title">Organize sua vida num app só.</h1>
            <p class="lp-lead">Tarefas, dinheiro, hábitos, água e ciclo num app só, do seu jeito.</p>
            <div class="lp-ctas">
              <a class="lp-btn lp-primary" href="${signup}" data-public-action="signup">Criar conta</a>
              <a class="lp-btn lp-soft" href="${login}" data-public-action="login">Entrar</a>
            </div>
            <p class="lp-note">Funciona no celular e no computador. Seus dados são só seus.</p>
          </div>
          <div class="lp-preview-wrap">
            <div class="lp-glow" aria-hidden="true"></div>
            <div class="lp-preview">
              <div class="lp-prev-head">
                <div>
                  <span>Hoje</span>
                  <strong>Bom dia, Lis</strong>
                </div>
                <div class="lp-prev-avatar" aria-hidden="true">L</div>
              </div>
              <div class="lp-prev-card">
                ${previewSun()}
                <div class="lp-prev-next">
                  <div style="flex:1">
                    <div style="font-weight:600">Revisar orçamento</div>
                    <div style="font-size:12px;color:var(--muted)">Prioridade alta</div>
                  </div>
                  <span class="lp-prev-done">Feito</span>
                </div>
              </div>
              <span class="lp-prev-group">Para hoje</span>
              <ul class="lp-prev-card lp-prev-rows">
                <li><span>Beber água<small>1,3 de 2 L</small></span><span class="lp-prev-chip">+250 ml</span></li>
                <li><span>Ler 10 minutos<small>Hábito</small></span><span class="lp-prev-check"></span></li>
              </ul>
            </div>
          </div>
        </section>

        <section class="lp-sec" id="lp-pilares" aria-labelledby="landing-pilares-title">
          <h2 id="landing-pilares-title">Tudo o que importa no dia, sem cinco apps diferentes.</h2>
          <p>Cada área tem seu espaço limpo, mas todas falam a mesma língua visual do meio-sol.</p>
          <div class="lp-pillars">
            ${PILLARS.map(
              (pillar) => `<article class="lp-pillar">
                <div class="lp-p-icon" style="color:${pillar.bg}">${iconSvg(pillar.icon, 20)}</div>
                <h3>${pillar.title}</h3>
                <p>${pillar.text}</p>
              </article>`,
            ).join('')}
          </div>
        </section>

        <section class="lp-sec lp-faq public-faq landing-faq" id="lp-faq" aria-labelledby="landing-faq-title">
          <h2 id="landing-faq-title">Perguntas frequentes</h2>
          <p>O essencial sobre dados, preço e uso — sem juridiquês.</p>
          <div class="lp-faq-list public-faq-list">
            ${FAQ.map(
              ([question, answer]) => `<details class="public-faq-item" name="landing-faq">
              <summary>${question}</summary><p>${answer}</p></details>`,
            ).join('')}
          </div>
        </section>

        <section class="lp-sec lp-final" aria-labelledby="landing-final-title">
          <h2 id="landing-final-title">Comece pelo dia de hoje.</h2>
          <p>Grátis, sem cartão e sem anúncios. Você cria a conta em um minuto.</p>
          <a class="lp-btn lp-primary" href="${signup}" data-public-action="signup">Criar conta</a>
        </section>

        <div class="landing-final lp-sentinel" aria-hidden="true"></div>
      </main>
      ${landingFooter()}
      <a class="public-mobile-cta btn primary" href="${signup}" data-public-action="signup" aria-hidden="true" hidden>Criar conta</a>
      ${renderLegalDialog()}
    </div>`;
}

export function renderLanding(root) {
  landingControllers.get(root)?.();
  document.title = 'Aurora — tarefas, hábitos, finanças e ciclo num app só';
  if (!root.querySelector?.('.public-site[data-prerendered]')) {
    root.innerHTML = landingMarkup();
  }
  initializeFaqDisclosure(root);
  const cleanups = [];
  root.querySelectorAll?.('[data-scroll-to]').forEach((btn) => {
    const onClick = () => {
      const target = root.querySelector(`#${btn.dataset.scrollTo}`);
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    };
    btn.addEventListener('click', onClick);
    cleanups.push(() => btn.removeEventListener('click', onClick));
  });
  landingControllers.set(root, () => cleanups.forEach((fn) => fn()));
}
