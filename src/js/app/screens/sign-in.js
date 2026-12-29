import { passwordHint } from '../../features/account/access.js';
import { LEGAL_CHANGE, MINIMUM_ACCOUNT_AGE } from '../../services/account-consent.js';
import { backLink, choice, iconButton, segmented, socialButtons } from '../../ui/controls.js';
import { codeField, emailField, field, passwordField, textInput } from '../../ui/fields.js';
import { googleMark, icon } from '../../ui/icons.js';
import { logo, risingSun } from '../../ui/sun.js';
import { h } from '../../utils/dom.js';

const ERROR = 'form-error';
const described = { 'aria-describedby': ERROR };
const formError = h`<p class="field-error" id="${ERROR}" role="alert"></p>`;

const page = (content) =>
  h`<main class="split auth">${iconButton({
    title: 'Acessibilidade',
    icon: 'universal-access',
    data: { action: 'reading' },
  })}<form novalidate>${content}</form>${risingSun()}</main>`;
const submit = (text) => h`<button class="btn btn-primary btn-lg btn-block">${text}</button>`;
const linkButton = (text, action) =>
  h`<button class="link-button" type="button" data-action="${action}">${text}</button>`;
const doc = (text, href) =>
  h`<a class="link-button" href="${href}" target="_blank" rel="noopener" data-legal>${text}</a>`;

const PROVIDERS = {
  google: { name: 'Google', mark: googleMark },
  apple: { name: 'Apple', mark: icon('apple', 'is-apple') },
};

const tabs = (current) =>
  segmented('Acesso', [
    { title: 'Entrar', href: '/entrar', selected: current === 'enter' },
    { title: 'Criar conta', href: '/criar-conta', selected: current === 'sign-up' },
  ]);

/** @param {{ email: string, remember: boolean, providers: string[], testing: boolean }} state */
export const enterScreen = ({ email, remember, providers, testing }) =>
  page(h`<span class="word">${logo()}</span><h1 tabindex="-1">Entre no seu dia.</h1>${tabs('enter')}
    ${emailField('email', { value: email, ...described })}
    ${passwordField('password', { link: linkButton('Esqueci a senha', 'new-password'), ...described })}
    ${choice({ type: 'checkbox', name: 'remember', value: '1', title: 'Manter conectado neste dispositivo', checked: remember, slim: true })}
    ${formError}${submit('Entrar')}
    <button class="btn btn-light btn-lg btn-block" type="button" data-action="enter-with-code">${icon('envelope')}Entrar com código</button>
    <div class="divider">ou continue com</div>
    ${socialButtons(providers.map((name) => ({ ...PROVIDERS[name], data: { action: 'provider', provider: name } })))}
    ${testing && h`<p class="form-text">Endereço de teste. A conta do app de hoje não entra aqui.</p>`}`);

/** E-mail comprido quebra depois da arroba. */
const breakable = (email) => email.split('@').map((part, index) => h`${index > 0 && h`@<wbr>`}${part}`);

/** @param {{ email: string, changesPassword: boolean, isNew: boolean }} state `email` vazio quando a página foi recarregada */
export const codeScreen = ({ email, changesPassword, isNew }) =>
  page(h`${backLink({ title: 'Voltar', href: isNew ? '/criar-conta' : '/entrar' })}<h1 tabindex="-1">Olhe o seu e-mail.</h1>
    ${
      email
        ? h`<p class="lead">Mandamos um código de 6 números para <b>${breakable(email)}</b>.</p>`
        : h`<p class="lead">O código tem 6 números e vale por uma hora.</p>${emailField('email', described)}`
    }
    ${codeField('code', described)}${formError}${submit(changesPassword || isNew ? 'Continuar' : 'Entrar')}
    <div class="actions"><button class="btn btn-link" type="button" data-action="resend">Mandar de novo</button>
      ${!changesPassword && !isNew && h`<a class="btn btn-link" href="/entrar" data-link>Usar a senha</a>`}</div>`);

/** O e-mail vai escondido para o gerenciador de senhas trocar a senha da conta certa. */
export const newPasswordScreen = ({ email }) =>
  page(h`<h1 tabindex="-1">Crie uma senha nova.</h1>
    <input type="email" name="email" value="${email}" autocomplete="username" hidden>
    ${passwordField('password', {
      label: 'Senha nova',
      autocomplete: 'new-password',
      'aria-describedby': `password-hint ${ERROR}`,
      after: h`<p class="form-text" id="password-hint" aria-live="polite">${passwordHint('')}</p>`,
    })}
    ${formError}${submit('Salvar e entrar')}`);

const termsChoice = () =>
  choice({
    type: 'checkbox',
    name: 'terms',
    value: '1',
    title: h`Li e aceito os ${doc('Termos de Uso', '/terms')} e a ${doc('Política de Privacidade', '/privacy')}`,
    slim: true,
  });
const ageChoice = () =>
  choice({ type: 'checkbox', name: 'age', value: '1', title: `Tenho ${MINIMUM_ACCOUNT_AGE} anos ou mais`, slim: true });

/** @param {{ email: string, providers: string[], testing: boolean }} state */
export const signUpScreen = ({ email, providers, testing }) =>
  page(h`<span class="word">${logo()}</span><h1 tabindex="-1">Comece por hoje.</h1>${tabs('sign-up')}
    ${emailField('email', { value: email, ...described })}
    ${passwordField('password', {
      autocomplete: 'new-password',
      'aria-describedby': `password-hint ${ERROR}`,
      after: h`<p class="form-text" id="password-hint" aria-live="polite">${passwordHint('')}</p>`,
    })}
    ${ageChoice()}${termsChoice()}${formError}${submit('Criar conta')}
    <div class="divider">ou continue com</div>
    ${socialButtons(providers.map((name) => ({ ...PROVIDERS[name], data: { action: 'provider', provider: name } })))}
    ${testing && h`<p class="form-text">Endereço de teste. A conta criada aqui não existe no app de hoje.</p>`}`);

/** @param {{ isUpdate: boolean, needsProfile: boolean, name: string }} pending o que falta aceitar ou contar */
export const consentScreen = ({ isUpdate, needsProfile, name }) =>
  page(h`<span class="word">${logo()}</span><h1 tabindex="-1">${isUpdate ? 'A Privacidade mudou.' : 'Falta pouco.'}</h1>
    <p class="lead">${isUpdate ? `${LEGAL_CHANGE} Leia e aceite para continuar.` : 'Confira estes dados para abrir a sua conta.'}</p>
    ${
      needsProfile &&
      h`${field('name', 'Nome ou apelido', textInput('name', { name: 'name', value: name, maxlength: 50, autocomplete: 'given-name', ...described }))}
      ${ageChoice()}`
    }
    ${termsChoice()}
    ${formError}${submit('Continuar')}
    <div class="actions"><button class="btn btn-link" type="button" data-action="leave">Sair da conta</button>
      <a class="btn btn-link" href="/excluir-conta">Apagar a conta</a></div>`);
