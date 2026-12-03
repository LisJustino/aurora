import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { renderFaqList, renderSuggestionForm } from '../features/footer/view.js';
import { CONTACT_EMAIL } from '../features/footer/suggestions.js';
import {
  normalizeProfileAppearance,
  PROFILE_APPEARANCE_DEFAULT,
  PROFILE_AVATAR_COLORS,
  PROFILE_AVATARS,
  PROFILE_GREETING_STYLES,
} from '../features/profile/model.js';
import { openProfileAvatarData, openProfileAvatarFile } from '../features/profile/avatar-image.js';
import { PALETTES } from '../features/appearance/palettes.js';
import { plural, SEX } from './core.js';
import { Persist } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { profileAvatarMarkup, profileGreeting } from './shell.js';
import { accountSession, S, sameJsonValue, scheduleProfileAutosave, settingsView, ui } from './state.js';

// Ajustes: perfil, conta e foto
export function firstName(value) {
  const normalized = String(value || '').trim();
  if (!normalized) return '';
  return normalized.split(/\s+/)[0];
}
export function profileDraftFromSettings(settings) {
  const baseName = String(settings.profile.name || '');
  const preferred =
    settings.profile.preferredName && settings.profile.preferredName.trim()
      ? settings.profile.preferredName
      : firstName(baseName);
  return {
    name: baseName,
    preferredName: preferred,
    sex: settings.profile.sex || '',
    age: settings.profile.age == null ? '' : String(settings.profile.age),
    appearance: normalizeProfileAppearance(settings.prefs.profileAppearance),
  };
}
export function profileSettings(s) {
  s = settingsView();
  const p = ui.profileDraft || profileDraftFromSettings(s);
  const appearance = normalizeProfileAppearance(p.appearance);
  const defaultProfileAppearance = sameJsonValue(appearance, PROFILE_APPEARANCE_DEFAULT);
  const profileControlsDisabled = ui.profileSaving || ui.profileImageBusy;
  return h`<div class="profile-settings-container">
    <form id="profile-settings-form" class="card profile-settings" aria-labelledby="settings-profile-title"
      data-form="settings-profile" novalidate>
    <div class="profile-settings-heading"><h2
      id="settings-profile-title">Meu perfil</h2><p>É assim que o Aurora se apresenta para você. Suas alterações são salvas automaticamente.</p></div>
    <div class="profile-greeting-preview" aria-live="polite">
      <div class="profile-greeting-main">${profileAvatarMarkup(appearance)}<span
        class="profile-greeting-copy"><span>Prévia na tela Início</span><b><span
        id="profile-preview-greeting">${profileGreeting(appearance.greeting)}</span>, <span id="profile-preview-name"
        class="proper-name">${p.preferredName.trim() || p.name.trim() || 'Seu nome'}</span>.</b></span></div>
      <div class="profile-avatar-upload-block">
        <div class="profile-avatar-upload-actions">
          <button type="button" class="btn sm"
            data-action="profile-avatar-choose" ${profileControlsDisabled ? raw('disabled') : ''}>${ui.profileImageBusy ? 'Preparando foto…' : appearance.avatarImage ? 'Trocar foto' : 'Escolher foto'}</button>
          ${
            appearance.avatarImage
              ? h`<button type="button" class="btn sm"
            data-action="profile-avatar-adjust" ${profileControlsDisabled ? raw('disabled') : ''}>Ajustar</button><button
            type="button" class="btn sm ghost"
            data-action="profile-avatar-remove" ${profileControlsDisabled ? raw('disabled') : ''}>Remover</button>`
              : ''
          }
          <input id="profile-avatar-file" type="file" accept="image/jpeg,image/png,image/webp"
            data-profile-avatar-file hidden>
        </div>
        <p class="profile-avatar-upload-help">JPG, PNG ou WebP até 8 MB.</p>
        ${
          ui.profileImageBusy
            ? h`<p class="profile-avatar-upload-status" role="status"
          aria-live="polite">Preparando foto…</p>`
            : ''
        }
      </div>
    </div>
    <section class="profile-settings-group" aria-labelledby="profile-name-title">
      <div><h3 id="profile-name-title">Informações pessoais</h3></div>
      <div class="form profile-settings-fields">
        <label class="f" for="pname">Nome<input type="text" id="pname" data-profile-field="name" value="${p.name}"
          maxlength="50" autocomplete="name" required></label>
        <label class="f" for="ppreferred">Nome na saudação<input type="text" id="ppreferred"
          data-profile-field="preferredName" value="${p.preferredName}" maxlength="50" autocomplete="nickname"
          aria-describedby="profile-preferred-help" placeholder="${firstName(p.name) || 'Elisa'}"><span
          class="profile-field-help" id="profile-preferred-help">Como o Aurora chama você na tela Início.</span></label>
        <label class="f profile-field-full" for="psex">Identidade de gênero · obrigatória<select id="psex"
          data-profile-field="sex" aria-describedby="profile-sex-help" required><option
          value="">Selecione uma opção</option>${Object.entries(SEX).map(
            ([key, label]) => h`<option
          value="${key}" ${p.sex === key ? raw('selected') : ''}>${label}</option>`,
          )}</select><span
          class="profile-field-help"
          id="profile-sex-help">Usado apenas para liberar a área Ciclo.</span></label>
      </div>
    </section>
    <section class="profile-settings-group" aria-labelledby="profile-appearance-title">
      <div class="profile-appearance-heading"><div><h3
        id="profile-appearance-title">${appearance.avatarImage ? 'Saudação e símbolo' : 'Símbolo, cor e saudação'}</h3><p>${
          appearance.avatarImage
            ? 'Escolha como o Aurora cumprimenta você. O símbolo e a cor só aparecem se você remover a foto.'
            : 'Personalize o ícone do seu perfil e como o Aurora cumprimenta você.'
        }</p></div><button
        type="button" class="btn sm"
        data-action="profile-appearance-reset" ${defaultProfileAppearance ? raw('hidden') : ''} ${profileControlsDisabled ? raw('disabled') : ''}>Restaurar padrão</button></div>
      <div class="profile-appearance-controls">
        ${
          appearance.avatarImage
            ? h`<div class="profile-appearance-option"><span class="appearance-settings-label">Saudação</span><div
          class="seg" role="group" aria-label="Estilo da saudação">${PROFILE_GREETING_STYLES.map(
            ([id, label]) => h`<button type="button"
          data-action="profile-appearance" data-k="greeting" data-v="${id}"
          aria-pressed="${String(appearance.greeting === id)}" ${profileControlsDisabled ? raw('disabled') : ''}>${
            id === 'dynamic' ? 'Por horário' : label
          }</button>`,
          )}</div></div>
        <details class="profile-symbol-disclosure">
          <summary>Símbolo e cor alternativos (caso remova a foto) ${icon('chevDown', 16)}</summary>
          <div class="profile-symbol-disclosure-body">
            <div class="profile-appearance-option"><span class="appearance-settings-label">Símbolo</span><div
              class="profile-avatar-options" role="group"
              aria-label="Símbolo do perfil">${PROFILE_AVATARS.map(
                ([id, label]) => h`<button type="button"
              class="profile-avatar-option" data-action="profile-appearance" data-k="avatar" data-v="${id}"
              aria-label="${label}" title="${label}"
              aria-pressed="${String(appearance.avatar === id)}">${icon(id, 20)}</button>`,
              )}</div></div>
            <div class="profile-appearance-option"><span class="appearance-settings-label">Cor</span><div
              class="profile-avatar-colors" role="group"
              aria-label="Cor do símbolo">${PROFILE_AVATAR_COLORS.map(
                ([id, label]) => h`<button type="button"
              class="profile-avatar-color" data-action="profile-appearance" data-k="avatarColor" data-v="${id}"
              aria-label="${label}" title="${label}" aria-pressed="${String(appearance.avatarColor === id)}"><span
              style="--profile-avatar-color:${PALETTES[id][1]}"
              aria-hidden="true">${appearance.avatarColor === id ? icon('check', 13) : ''}</span></button>`,
              )}</div></div>
          </div>
        </details>`
            : h`<div class="profile-appearance-option"><span class="appearance-settings-label">Símbolo</span><div
          class="profile-avatar-options" role="group"
          aria-label="Símbolo do perfil">${PROFILE_AVATARS.map(
            ([id, label]) => h`<button type="button"
          class="profile-avatar-option" data-action="profile-appearance" data-k="avatar" data-v="${id}"
          aria-label="${label}" title="${label}"
          aria-pressed="${String(appearance.avatar === id)}">${icon(id, 20)}</button>`,
          )}</div></div>
        <div class="profile-appearance-option"><span class="appearance-settings-label">Cor</span><div
          class="profile-avatar-colors" role="group"
          aria-label="Cor do símbolo">${PROFILE_AVATAR_COLORS.map(
            ([id, label]) => h`<button type="button"
          class="profile-avatar-color" data-action="profile-appearance" data-k="avatarColor" data-v="${id}"
          aria-label="${label}" title="${label}" aria-pressed="${String(appearance.avatarColor === id)}"><span
          style="--profile-avatar-color:${PALETTES[id][1]}"
          aria-hidden="true">${appearance.avatarColor === id ? icon('check', 13) : ''}</span></button>`,
          )}</div></div>
        <div class="profile-appearance-option"><span class="appearance-settings-label">Saudação</span><div
          class="seg" role="group" aria-label="Estilo da saudação">${PROFILE_GREETING_STYLES.map(
            ([id, label]) => h`<button type="button"
          data-action="profile-appearance" data-k="greeting" data-v="${id}"
          aria-pressed="${String(appearance.greeting === id)}" ${profileControlsDisabled ? raw('disabled') : ''}>${
            id === 'dynamic' ? 'Por horário' : label
          }</button>`,
          )}</div></div>`
        }
      </div>
    </section>
  </form>
  </div>`;
}
export function accountSettings(s) {
  const email = accountSession?.user?.email || '';
  const activeAreas = Object.values(s.areas || {}).filter(Boolean).length;
  const offlinePending = Persist.offlineQueuedCount || (Persist.pendingSnapshot ? 1 : 0);
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const syncTone = ui.preview ? 'neutral' : offlinePending > 0 ? 'warn' : 'ok';
  const syncLabel = ui.preview
    ? 'Modo demonstração'
    : offlinePending > 0
      ? isOffline
        ? 'Alterações aguardando conexão'
        : 'Sincronizando alterações…'
      : 'Tudo sincronizado';
  return h`<div class="settings-account-list">
    <section class="card settings-section-card account-session-card" aria-labelledby="account-session-title">
      <div class="settings-section-heading"><div><h2
        id="account-session-title">Conta e ajuda</h2><p
        class="account-session-email">${
          email
            ? h`Conectada como <b>${email}</b>`
            : 'Você está navegando no modo demonstração. Suas alterações ficam apenas nesta sessão.'
        }</p></div></div>
      <div class="account-status-row">
        <span class="account-status-pill is-${syncTone}">${icon(syncTone === 'ok' ? 'check' : syncTone === 'warn' ? 'cloud' : 'sparkles', 14)}<span>${syncLabel}</span></span>
        <span class="account-status-pill is-neutral">${icon('grid', 14)}<span>${activeAreas} ${plural(activeAreas, 'área opcional ativa', 'áreas opcionais ativas')}</span></span>
        ${
          !ui.preview && Persist.pendingSnapshot && !isOffline
            ? h`<button type="button" class="btn sm" data-action="persist-retry">${icon('refresh', 14)}Sincronizar agora</button>`
            : ''
        }
      </div>
    </section>
    ${
      !ui.preview
        ? h`<section class="card settings-section-card account-feedback-card" aria-labelledby="account-feedback-title">
      <div class="settings-section-heading"><h2
        id="account-feedback-title">Ajude a melhorar o Aurora</h2><p>Conte uma ideia, melhoria ou algo que não funcionou como esperado.</p></div>
      ${raw(renderSuggestionForm())}
    </section>`
        : ''
    }
    <section class="card settings-section-card account-resources-card" aria-labelledby="account-resources-title">
      <div class="settings-section-heading"><div><h2
        id="account-resources-title">Ajuda e documentos</h2><p>Novidades, Termos de Uso, Política de Privacidade e contato com o Aurora.</p></div></div>
      <div class="row account-resource-actions"><button type="button" class="btn sm"
        data-action="release-notes-open">${icon('sparkles', 15)}Novidades</button><button type="button" class="btn sm"
        data-legal-document="terms">Termos de Uso</button><button type="button" class="btn sm"
        data-legal-document="privacy">Política de Privacidade</button><a class="btn sm"
        href="mailto:${CONTACT_EMAIL}">Falar com o Aurora</a></div>
      <details class="footer-faq account-faq" id="d-account-faq">
        <summary>Perguntas frequentes <span aria-hidden="true">${icon('chevDown', 16)}</span></summary>
        ${raw(renderFaqList({ includeSuggestion: ui.preview }))}
      </details>
    </section>
    <section class="card settings-section-card account-delete-card danger-zone" aria-labelledby="account-delete-title">
      <div class="settings-section-heading account-delete-heading"><div><h2
        id="account-delete-title">Excluir conta</h2><p>A exclusão apaga a conta e todos os dados e não pode ser desfeita.</p></div><button
        type="button" class="btn danger" data-action="account-delete-open">Excluir conta</button></div>
    </section>
  </div>`;
}
export function profileDraftHasChanges(draft, profile, savedAppearance = PROFILE_APPEARANCE_DEFAULT) {
  return (
    draft.name !== (profile.name || '') ||
    draft.preferredName !== (profile.preferredName || profile.name || '') ||
    draft.sex !== (profile.sex || '') ||
    draft.age !== (profile.age == null ? '' : String(profile.age)) ||
    !sameJsonValue(normalizeProfileAppearance(draft.appearance), normalizeProfileAppearance(savedAppearance))
  );
}

export async function applyProfileAvatarFile(file) {
  await adjustAndApplyProfileAvatar(() => openProfileAvatarFile(file), 'Ajustar foto');
}

export async function adjustCurrentProfileAvatar() {
  const draft = ui.profileDraft || profileDraftFromSettings(S.settings);
  const current = draft.appearance?.avatarImage;
  if (!current) return;
  await adjustAndApplyProfileAvatar(() => openProfileAvatarData(current), 'Ajustar enquadramento');
}

async function adjustAndApplyProfileAvatar(openBitmap, title) {
  const routeAtStart = ui.route;
  if (routeAtStart !== 'config' || ui.profileSaving || ui.profileImageBusy) return;
  ui.profileImageBusy = true;
  render();
  let success = false;
  let errorMessage = '';
  let bitmap = null;
  try {
    bitmap = await openBitmap();
    const { adjustProfileAvatar } = await import('../features/profile/avatar-cropper.js');
    const avatarImage = await adjustProfileAvatar(bitmap, { title });
    if (!avatarImage || ui.route !== 'config') return;
    const draft = ui.profileDraft || profileDraftFromSettings(S.settings);
    draft.appearance = normalizeProfileAppearance({ ...draft.appearance, avatarImage });
    ui.profileDraft = profileDraftHasChanges(draft, S.settings.profile, S.settings.prefs.profileAppearance)
      ? draft
      : null;
    success = true;
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : 'Não foi possível preparar a foto.';
  } finally {
    bitmap?.close();
    ui.profileImageBusy = false;
    render();
    if (ui.profileDraft) scheduleProfileAutosave();
  }
  if (routeAtStart === ui.route && success) {
    toast('Foto pronta. Ela será salva automaticamente.', 'success');
  } else if (routeAtStart === ui.route && errorMessage) toast(errorMessage, 'error');
}
