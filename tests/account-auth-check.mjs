import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { calculateAge } from "../src/js/features/profile/birthday.js";
import {
  createLegalConsentMetadata,
  hasCurrentLegalConsent,
  hasCompleteProfile,
  hasSocialIdentity,
  getOAuthRedirectUrl,
  TERMS_DOCUMENT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "../src/js/services/account-consent.js";
import {
  createCycleDataConsentMetadata,
  createCycleDataConsentRevocationMetadata,
  hasCurrentCycleDataConsent,
  CYCLE_DATA_CONSENT_VERSION,
} from "../src/js/services/cycle-consent.js";
import {
  authCallbackErrorMessage,
  isAccountDeletionConfirmed,
  isExistingAccountSignup,
  isPasswordRecoveryCallback,
  isPendingEmailConfirmationSignup,
  loginCodeRequestErrorMessage,
  loginCodeVerifyErrorMessage,
  passwordRecoveryErrorMessage,
  signupErrorMessage,
} from "../src/js/services/account-errors.js";
import { getEmailDomainSuggestions } from "../src/js/services/account-form-fields.js";
import { requestAccountDeletion } from "../src/js/services/account-client.js";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  LEGACY_PASSWORD_MIN_LENGTH,
  PASSWORD_REJECTED_MESSAGE,
  PASSWORD_REQUIREMENTS,
  PASSWORD_REQUIREMENTS_MESSAGE,
  validatePassword,
} from "../src/js/services/password-policy.js";
import {
  NATIVE_AUTH_REDIRECT_URL,
  parseNativeAuthCallback,
} from "../src/js/utils/native-auth-callback.js";
import {
  accountHashForMode,
  accountModeFromHash,
  accountModeFromLocation,
  accountPathForMode,
  isPublicLandingHash,
} from "../src/js/core/router.js";
import { timeBasedGreeting } from "../src/js/features/profile/model.js";
import {
  createAuthSessionStorage,
  hasStoredAuthSession,
  isSecretSupabaseKey,
  resolveSupabaseConfig,
  setRememberSession,
} from "../src/js/data/supabase-client.js";

import { readAppSource } from "./app-source.mjs";
assert.deepEqual(
  resolveSupabaseConfig({
    isDevelopment: true,
    localUrl: "https://cltymialatksylhzsitz.supabase.co",
    localAnonKey: "test-public-key",
    previewUrl: "https://cltymialatksylhzsitz.supabase.co",
    previewAnonKey: "preview-public-key",
    productionUrl: "https://xeneztudcqdumfhwotry.supabase.co",
    productionAnonKey: "production-public-key",
  }),
  {
    url: "https://cltymialatksylhzsitz.supabase.co",
    anonKey: "test-public-key",
  },
);
assert.deepEqual(
  resolveSupabaseConfig({
    isDevelopment: false,
    targetEnvironment: "development",
    localUrl: "https://cltymialatksylhzsitz.supabase.co",
    localAnonKey: "test-public-key",
    previewUrl: "https://cltymialatksylhzsitz.supabase.co",
    previewAnonKey: "preview-public-key",
    productionUrl: "https://xeneztudcqdumfhwotry.supabase.co",
    productionAnonKey: "production-public-key",
  }),
  {
    url: "https://cltymialatksylhzsitz.supabase.co",
    anonKey: "preview-public-key",
  },
);
assert.deepEqual(
  resolveSupabaseConfig({
    isDevelopment: true,
    targetEnvironment: "production",
    productionUrl: "https://xeneztudcqdumfhwotry.supabase.co",
    productionAnonKey: "legacy-public-key",
  }),
  { url: "", anonKey: "" },
);
assert.deepEqual(
  resolveSupabaseConfig({
    isDevelopment: false,
    targetEnvironment: "production",
    previewUrl: "https://cltymialatksylhzsitz.supabase.co",
    previewAnonKey: "preview-public-key",
    productionUrl: "https://xeneztudcqdumfhwotry.supabase.co",
    productionAnonKey: "production-public-key",
  }),
  {
    url: "https://xeneztudcqdumfhwotry.supabase.co",
    anonKey: "production-public-key",
  },
);
assert.deepEqual(
  resolveSupabaseConfig({
    isDevelopment: false,
    targetEnvironment: "development",
    previewUrl: "https://xeneztudcqdumfhwotry.supabase.co",
    previewAnonKey: "production-key-must-not-be-accepted-for-preview",
  }),
  { url: "", anonKey: "" },
);
assert.deepEqual(
  resolveSupabaseConfig({
    isDevelopment: false,
    productionUrl: "https://xeneztudcqdumfhwotry.supabase.co",
    productionAnonKey: "production-public-key",
  }),
  { url: "", anonKey: "" },
);
const createStorage = () => {
  const entries = new Map();
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
  };
};
const localAuthStorage = createStorage();
const sessionAuthStorage = createStorage();
const authSessionStorage = createAuthSessionStorage({
  localStorage: localAuthStorage,
  sessionStorage: sessionAuthStorage,
});
const storage = {
  localStorage: localAuthStorage,
  sessionStorage: sessionAuthStorage,
};
const testUrl = "https://test.supabase.co";
assert.equal(hasStoredAuthSession(storage, testUrl), false);
assert.equal(hasStoredAuthSession(storage, ""), false);
const encodeJwtPart = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const anonJwt = `${encodeJwtPart({ alg: "HS256" })}.${encodeJwtPart({ role: "anon" })}.sig`;
const serviceJwt = `${encodeJwtPart({ alg: "HS256" })}.${encodeJwtPart({ role: "service_role" })}.sig`;
assert.equal(isSecretSupabaseKey(anonJwt), false);
assert.equal(isSecretSupabaseKey(serviceJwt), true);
assert.equal(isSecretSupabaseKey("sb_secret_example_123"), true);
assert.throws(
  () =>
    hasStoredAuthSession(
      {
        localStorage: {
          getItem() {
            throw new Error("storage unavailable");
          },
        },
        sessionStorage: sessionAuthStorage,
      },
      testUrl,
    ),
  /storage unavailable/,
);
sessionAuthStorage.setItem("sb-test-auth-token-code-verifier", "verifier");
assert.equal(hasStoredAuthSession(storage, testUrl), false);
setRememberSession(false);
await authSessionStorage.setItem("sb-test-auth-token", "session-only");
assert.equal(hasStoredAuthSession(storage, testUrl), true);
assert.equal(sessionAuthStorage.getItem("sb-test-auth-token"), "session-only");
assert.equal(localAuthStorage.getItem("sb-test-auth-token"), null);
setRememberSession(true);
await authSessionStorage.setItem("sb-test-auth-token", "remembered");
assert.equal(hasStoredAuthSession(storage, testUrl), true);
assert.equal(localAuthStorage.getItem("sb-test-auth-token"), "remembered");
assert.equal(sessionAuthStorage.getItem("sb-test-auth-token"), null);
setRememberSession(false);
assert.equal(
  await authSessionStorage.getItem("sb-test-auth-token"),
  "remembered",
);
await authSessionStorage.removeItem("sb-test-auth-token");
assert.equal(localAuthStorage.getItem("sb-test-auth-token"), null);
assert.equal(sessionAuthStorage.getItem("sb-test-auth-token"), null);
assert.equal(hasStoredAuthSession(storage, testUrl), false);
assert.equal(
  isPasswordRecoveryCallback({ search: "?type=recovery", hash: "" }),
  true,
);
assert.equal(
  isPasswordRecoveryCallback({ search: "", hash: "#type=recovery" }),
  true,
);
assert.equal(isPasswordRecoveryCallback({ search: "?code=", hash: "" }), false);
assert.equal(
  isPasswordRecoveryCallback({ search: "", hash: "#type=signup" }),
  false,
);
assert.equal(isPasswordRecoveryCallback(null), false);
assert.match(
  authCallbackErrorMessage({
    search:
      "?error=access_denied&error_code=otp_expired&error_description=private+provider+details",
  }),
  /link expirou ou já foi usado/i,
);
assert.doesNotMatch(
  authCallbackErrorMessage({
    search:
      "?error=access_denied&error_code=otp_expired&error_description=private+provider+details",
  }),
  /private provider details/i,
);
assert.equal(authCallbackErrorMessage({ search: "" }), "");
assert.deepEqual(getEmailDomainSuggestions("ana@gma"), ["ana@gmail.com"]);
assert.deepEqual(getEmailDomainSuggestions("ana@out"), [
  "ana@outlook.com",
  "ana@outlook.com.br",
]);
assert.deepEqual(getEmailDomainSuggestions("ana@GMA"), ["ana@gmail.com"]);
assert.deepEqual(getEmailDomainSuggestions("ana@empresa.example"), []);
assert.deepEqual(getEmailDomainSuggestions("ana@"), [
  "ana@gmail.com",
  "ana@outlook.com",
  "ana@hotmail.com",
  "ana@yahoo.com",
  "ana@icloud.com",
  "ana@live.com",
  "ana@proton.me",
  "ana@protonmail.com",
  "ana@outlook.com.br",
  "ana@hotmail.com.br",
  "ana@yahoo.com.br",
  "ana@uol.com.br",
  "ana@bol.com.br",
]);
assert.deepEqual(getEmailDomainSuggestions("ana"), []);
assert.equal(isExistingAccountSignup({ code: "user_already_exists" }), true);
assert.equal(
  isExistingAccountSignup({ message: "User already registered" }),
  true,
);
assert.equal(
  isExistingAccountSignup(null, {
    session: null,
    user: { identities: [] },
  }),
  true,
);
assert.equal(isExistingAccountSignup({ code: "weak_password" }), false);
assert.equal(isAccountDeletionConfirmed(null, { deleted: true }), true);
assert.equal(isAccountDeletionConfirmed(null, { deleted: false }), false);
assert.equal(
  isAccountDeletionConfirmed({ message: "failed" }, { deleted: true }),
  false,
);
let deletionFunctionName = "";
assert.equal(
  await requestAccountDeletion({
    functions: {
      invoke: async (name) => {
        deletionFunctionName = name;
        return { data: { deleted: true }, error: null };
      },
    },
  }),
  true,
);
assert.equal(deletionFunctionName, "delete-account");
const originalConsoleError = console.error;
console.error = () => {};
try {
  assert.equal(
    await requestAccountDeletion({
      functions: {
        invoke: async () => ({ data: { deleted: false }, error: null }),
      },
    }),
    false,
  );
} finally {
  console.error = originalConsoleError;
}
assert.match(
  signupErrorMessage({ code: "user_already_exists" }),
  /já está vinculado a uma conta, então não criamos outra/,
);
assert.match(
  signupErrorMessage(null, {
    session: null,
    user: { identities: [] },
  }),
  /Ajustes → Privacidade e dados → Apagar conta/,
);
assert.equal(
  signupErrorMessage({ code: "weak_password" }),
  PASSWORD_REJECTED_MESSAGE,
);
assert.match(
  signupErrorMessage({ code: "invalid_email" }),
  /e-mail foi digitado corretamente/,
);
assert.match(signupErrorMessage({ status: 429 }), /Muitas tentativas/);
assert.equal(
  signupErrorMessage({ code: "unexpected_error" }),
  "Não foi possível concluir a solicitação. Confira os dados e tente novamente.",
);

assert.deepEqual(
  createLegalConsentMetadata(new Date("2026-10-29T12:00:00.000Z")),
  {
    terms_accepted_at: "2026-10-29T12:00:00.000Z",
    terms_version: TERMS_DOCUMENT_VERSION,
    privacy_policy_version: PRIVACY_POLICY_VERSION,
  },
);
assert.equal(TERMS_DOCUMENT_VERSION, "2.1");
assert.equal(PRIVACY_POLICY_VERSION, "2.8");
assert.equal(CYCLE_DATA_CONSENT_VERSION, "2.2");
assert.deepEqual(
  createCycleDataConsentMetadata(new Date("2026-11-08T12:00:00.000Z")),
  {
    cycle_data_consent_at: "2026-11-08T12:00:00.000Z",
    cycle_data_consent_version: CYCLE_DATA_CONSENT_VERSION,
    cycle_data_consent_revoked_at: null,
  },
);
assert.deepEqual(
  createCycleDataConsentRevocationMetadata(
    new Date("2026-11-08T13:00:00.000Z"),
  ),
  {
    cycle_data_consent_revoked_at: "2026-11-08T13:00:00.000Z",
  },
);
assert.throws(
  () => createCycleDataConsentMetadata("2026-11-08T12:00:00.000Z"),
  TypeError,
);
assert.throws(
  () => createCycleDataConsentRevocationMetadata(new Date("invalid")),
  TypeError,
);
const termsDocument = readFileSync(
  new URL("../terms.html", import.meta.url),
  "utf8",
);
const privacyDocument = readFileSync(
  new URL("../privacy.html", import.meta.url),
  "utf8",
);
const servicesDir = new URL("../src/js/services/", import.meta.url);
const accountAuthSource = readdirSync(servicesDir)
  .filter((file) => /^(account|auth)-.*\.js$/.test(file))
  .sort()
  .map((file) => readFileSync(new URL(file, servicesDir), "utf8"))
  .join("\n");
const mainSource = readAppSource();
const landingSource = readFileSync(
  new URL("../src/js/features/landing/view.js", import.meta.url),
  "utf8",
);
const signupAgeMigration = readFileSync(
  new URL(
    "../supabase/migrations/20261103000000_signup_minimum_age.sql",
    import.meta.url,
  ),
  "utf8",
);
const ageAttestationMigration = readFileSync(
  new URL(
    "../supabase/migrations/20261116010000_signup_age_attestation.sql",
    import.meta.url,
  ),
  "utf8",
);
assert.match(
  termsDocument,
  /<meta name="aurora-legal-version" content="2\.1">/,
);
assert.match(
  privacyDocument,
  /<meta name="aurora-legal-version" content="2\.8">/,
);
const analyticsSection = privacyDocument.match(
  /<section id="privacy-analytics">([\s\S]*?)<\/section>/,
)?.[1];
assert.ok(
  analyticsSection,
  "A política deve explicar a medição de acessos da Cloudflare.",
);
assert.match(analyticsSection, /Cloudflare Web Analytics/);
assert.match(analyticsSection, /acessos agregados/);
assert.match(analyticsSection, /sem identificar as pessoas/);
assert.match(analyticsSection, /melhorias/);
assert.match(analyticsSection, /cookies de publicidade/);
assert.match(
  analyticsSection,
  /href="https:\/\/developers\.cloudflare\.com\/web-analytics\/"/,
);
assert.match(
  analyticsSection,
  /href="https:\/\/www\.cloudflare\.com\/privacypolicy\/"/,
);
assert.match(
  privacyDocument,
  /Versão 2\.8 · última atualização: 11 de dezembro de 2026/,
);
assert.match(
  privacyDocument,
  /Versão 2\.8 · em vigor desde 11 de dezembro de 2026/,
);
assert.match(privacyDocument, /Listas compartilhadas \(opcional\)/);
assert.match(privacyDocument, /A exceção é uma lista que você compartilhar/);
assert.match(privacyDocument, /O e-mail de ninguém é mostrado/);
assert.match(
  privacyDocument,
  /Motivo ao apagar a conta \(opcional\)\.<\/strong> .*Guardamos só o motivo e o dia, sem ligação com você/,
);
assert.match(
  privacyDocument,
  /Motivo ao apagar a conta\.<\/strong> Até 365 dias/,
);
assert.doesNotMatch(privacyDocument, /EXCLUIR/);
assert.match(privacyDocument, /enviados pelo Resend/);
assert.match(privacyDocument, /o Resend, que recebe seu e-mail e o código/);
assert.match(
  privacyDocument,
  /você confirma o e-mail com um código de 6 dígitos/,
);
assert.doesNotMatch(privacyDocument, /não precisa ser confirmado para entrar/);
assert.match(
  privacyDocument,
  /Baixar meus dados\.<\/strong> .*o Aurora não guarda nem envia essas cópias/,
);
assert.match(
  privacyDocument,
  /Apoiar o Aurora só mostra uma chave Pix e um QR code, gerados no próprio aparelho/,
);
assert.match(
  privacyDocument,
  /O Pix é feito no app do seu banco, fora do Aurora/,
);
assert.match(
  privacyDocument,
  /Convite de lista compartilhada\.<\/strong> .*só o código desse convite.*Nenhum dado pessoal vai junto/,
);
assert.match(privacyDocument, /Foto de perfil opcional/);
assert.match(privacyDocument, /comprimida para até 240 KB/);
assert.match(privacyDocument, /não é criptografada de ponta a ponta/);
assert.match(
  privacyDocument,
  /métodos contraceptivos, resultados de testes de gravidez ou ovulação, peso, uso de medicação, anotações e o objetivo escolhido/,
);
assert.match(
  privacyDocument,
  /a data prevista do parto e as consultas da gravidez, os horários das ondas de calor/,
);
assert.match(
  privacyDocument,
  /o objetivo escolhido e o que foi anotado nele também são apagados/,
);
assert.match(mainSource, /Usar dados no Ciclo/);
assert.match(mainSource, /Permito que o Aurora use esses dados no Ciclo/);
assert.match(termsDocument, /última atualização: 11 de dezembro de 2026/);
assert.match(termsDocument, /pelo menos 16 anos/i);
assert.match(privacyDocument, /pelo menos 16 anos/i);
assert.match(signupAgeMigration, /metadata_age::integer < 16/);
assert.match(signupAgeMigration, /message = 'signup_minimum_age'/);
assert.match(signupAgeMigration, /make_date\(2000, birth_month, birth_day\)/);
assert.match(ageAttestationMigration, /age_confirmed/);
assert.match(
  termsDocument,
  /o Aurora não solicita nem armazena sua data de nascimento/i,
);
assert.match(
  privacyDocument,
  /o Aurora não solicita nem armazena sua data de nascimento/i,
);
assert.doesNotMatch(accountAuthSource, /confirmEmail/);
assert.doesNotMatch(accountAuthSource, /birthDate/);
assert.doesNotMatch(termsDocument, /confirme o endereço de e-mail/);
assert.match(accountAuthSource, /enviar um código para confirmar este e-mail/i);
assert.doesNotMatch(
  accountAuthSource,
  /não precisa confirmar o e-mail para entrar/i,
);
assert.match(accountAuthSource, /erro pode impedir a recuperação da senha/i);
assert.doesNotMatch(landingSource, /endereço.*recuperação da senha/i);
assert.doesNotMatch(
  landingSource,
  /acesso é liberado sem confirmação de e-mail/i,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "2.1",
      privacy_policy_version: "2.8",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  true,
);
// Quem aceitou a 2.7 precisa aceitar a 2.8 de novo.
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "2.1",
      privacy_policy_version: "2.7",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "2.1",
      privacy_policy_version: "2.2",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "1.9",
      privacy_policy_version: "1.9",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "1.9",
      privacy_policy_version: "2.0",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "1.6",
      privacy_policy_version: "1.6",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "1.4",
      privacy_policy_version: "1.4",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(
  hasCurrentLegalConsent({
    user_metadata: {
      terms_version: "1.1",
      privacy_policy_version: "1.3",
      terms_accepted_at: "2026-10-29T12:00:00.000Z",
    },
  }),
  false,
);
assert.equal(hasCurrentLegalConsent({ user_metadata: null }), false);
assert.equal(
  hasCurrentCycleDataConsent({
    user_metadata: {
      cycle_data_consent_at: "2026-11-08T12:00:00.000Z",
      cycle_data_consent_version: "2.2",
      cycle_data_consent_revoked_at: null,
    },
  }),
  true,
);
// O Ciclo ganhou o objetivo: quem aceitou a 2.1 aceita de novo.
assert.equal(
  hasCurrentCycleDataConsent({
    user_metadata: {
      cycle_data_consent_at: "2026-11-08T12:00:00.000Z",
      cycle_data_consent_version: "2.1",
      cycle_data_consent_revoked_at: null,
    },
  }),
  false,
);
assert.equal(
  hasCurrentCycleDataConsent({
    user_metadata: {
      cycle_data_consent_at: "2026-11-08T12:00:00.000Z",
      cycle_data_consent_version: "1.9",
      cycle_data_consent_revoked_at: null,
    },
  }),
  false,
);
assert.equal(
  hasCurrentCycleDataConsent({
    user_metadata: {
      cycle_data_consent_at: "2026-11-08T12:00:00.000Z",
      cycle_data_consent_version: "1.8",
      cycle_data_consent_revoked_at: null,
    },
  }),
  false,
);
assert.equal(
  hasCurrentCycleDataConsent({
    user_metadata: {
      cycle_data_consent_at: "2026-11-08T12:00:00.000Z",
      cycle_data_consent_version: "2.0",
      cycle_data_consent_revoked_at: "2026-11-08T13:00:00.000Z",
    },
  }),
  false,
);
assert.equal(hasCurrentCycleDataConsent({ user_metadata: null }), false);
assert.throws(() => createLegalConsentMetadata(new Date("invalid")), TypeError);
assert.equal(
  getOAuthRedirectUrl("https://aurora.example/pages/financas.html"),
  "https://aurora.example/",
);
assert.equal(
  getOAuthRedirectUrl("http://127.0.0.1:5173/"),
  "http://127.0.0.1:5173/",
);
assert.equal(NATIVE_AUTH_REDIRECT_URL, "br.com.aurora.rotinas://auth/callback");
assert.deepEqual(
  parseNativeAuthCallback("br.com.aurora.rotinas://auth/callback?code=abc"),
  {
    code: "abc",
    error: "",
    recovery: false,
  },
);
assert.deepEqual(
  parseNativeAuthCallback(
    "br.com.aurora.rotinas://auth/callback?code=abc&type=recovery",
  ),
  {
    code: "abc",
    error: "",
    recovery: true,
  },
);
assert.deepEqual(
  parseNativeAuthCallback(
    "br.com.aurora.rotinas://auth/callback?error=access_denied",
  ),
  {
    code: "",
    error: "access_denied",
    recovery: false,
  },
);
assert.equal(
  parseNativeAuthCallback(
    "https://aurora-rotinas.com.br/auth/callback?code=abc",
  ),
  null,
);
assert.equal(
  parseNativeAuthCallback("br.com.aurora.rotinas://other/callback?code=abc"),
  null,
);
assert.equal(
  parseNativeAuthCallback(
    `br.com.aurora.rotinas://auth/callback?code=${"x".repeat(3000)}`,
  ).code,
  "",
);
assert.equal(
  hasCompleteProfile({
    user_metadata: {
      name: "Ana",
      preferred_name: "Ana",
      age_confirmed: true,
    },
  }),
  true,
);
assert.equal(
  hasCompleteProfile({
    user_metadata: {
      name: "Ana",
      preferred_name: "Ana",
      age: 17,
      birthday_month: 10,
      birthday_day: 30,
      birthday_reference_date: "2020-10-30",
    },
  }),
  true,
);
assert.equal(
  hasCompleteProfile({
    user_metadata: {
      name: "Ana",
      preferred_name: "Ana",
      age: 0,
      birthday_month: 10,
      birthday_day: 30,
      birthday_reference_date: "2020-10-29",
    },
  }),
  true,
);
assert.equal(hasSocialIdentity({ app_metadata: { provider: "google" } }), true);
assert.equal(hasSocialIdentity({ identities: [{ provider: "apple" }] }), false);
assert.equal(hasSocialIdentity({ app_metadata: { provider: "email" } }), false);

assert.doesNotMatch(accountAuthSource, /createGenderSelect\(form/);
assert.doesNotMatch(
  accountAuthSource,
  /form\.elements\.sex\.checkValidity\(\)/,
);
assert.doesNotMatch(accountAuthSource, /sex:\s*profileDraft\.sex/);
assert.match(
  accountAuthSource,
  /auth\.resend\(\{ type: 'signup', email: address \}\)/,
);
assert.doesNotMatch(accountAuthSource, /verify-email/);
assert.doesNotMatch(accountAuthSource, /Authentication → Users/);
assert.doesNotMatch(accountAuthSource, /Confirm email/);
assert.match(accountAuthSource, /provider: result\.oauthProvider/);
assert.match(accountAuthSource, /Entrar com Google/);
assert.match(accountAuthSource, /Criar conta com Google/);
assert.match(accountAuthSource, /account-google-icon/);
assert.match(
  accountAuthSource,
  /mode === 'login' \|\| mode === 'signup-profile'/,
);
assert.doesNotMatch(accountAuthSource, /Continuar com Apple \(iCloud\)/);
assert.match(accountAuthSource, /result\.oauthProvider !== 'google'/);
assert.match(accountAuthSource, /oauth-profile/);

assert.equal(PASSWORD_MIN_LENGTH, 12);
assert.equal(LEGACY_PASSWORD_MIN_LENGTH, 6);
assert.equal(PASSWORD_MAX_LENGTH, 72);
assert.equal(PASSWORD_REQUIREMENTS.length, 5);
assert.equal(PASSWORD_REQUIREMENTS[0][1], "entre 12 e 72 caracteres");
assert.deepEqual(
  PASSWORD_REQUIREMENTS.map(([key]) => key),
  ["length", "upper", "lower", "digit", "symbol"],
);

// As regras da senha aparecem marcadas no cadastro e na redefinição de senha, com quantos caracteres faltam
assert.equal(
  (
    accountAuthSource.match(
      /bindPasswordRules\(form\.elements\.password, form\.elements\.confirmPassword\)/g,
    ) || []
  ).length,
  2,
  "cadastro e redefinição devem mostrar as regras da senha e o que já foi cumprido",
);
assert.equal(validatePassword("Abcdefg1!").valid, false);
assert.equal(validatePassword("abcdefghijkl").valid, false);
assert.equal(validatePassword("abcdefghijkl!").valid, false);
assert.equal(validatePassword("Abcdefghijk1!").valid, true);
assert.equal(validatePassword(`A${"b".repeat(69)}1!`).valid, true);
assert.equal(validatePassword(`A${"b".repeat(71)}1`).valid, false);
assert.equal(validatePassword(null).valid, false);
assert.match(
  passwordRecoveryErrorMessage({ code: "over_email_send_rate_limit" }),
  /aguarde alguns minutos/i,
);
assert.match(
  passwordRecoveryErrorMessage({ status: 429 }),
  /aguarde alguns minutos/i,
);
assert.equal(
  passwordRecoveryErrorMessage({ code: "unexpected_error" }),
  "Não foi possível concluir a solicitação. Confira os dados e tente novamente.",
);

const today = new Date(2026, 9, 29, 12);
assert.equal(calculateAge("2008-10-29", today), 18);
assert.equal(calculateAge("2008-10-30", today), 17);
assert.equal(calculateAge("2008-10-28", today), 18);
assert.equal(calculateAge("2000-02-30", today), null);
assert.equal(calculateAge("2027-01-01", today), null);
assert.equal(calculateAge("1900-01-01", today), null);
assert.equal(timeBasedGreeting(new Date(2026, 10, 3, 4, 59)), "Boa noite");
assert.equal(timeBasedGreeting(new Date(2026, 10, 3, 5, 0)), "Bom dia");
assert.equal(timeBasedGreeting(new Date(2026, 10, 3, 11, 59)), "Bom dia");
assert.equal(timeBasedGreeting(new Date(2026, 10, 3, 12, 0)), "Boa tarde");
assert.equal(timeBasedGreeting(new Date(2026, 10, 3, 17, 59)), "Boa tarde");
assert.equal(timeBasedGreeting(new Date(2026, 10, 3, 18, 0)), "Boa noite");
assert.equal(isPublicLandingHash("#demonstracao"), true);
assert.equal(accountModeFromHash("#entrar"), "login");
assert.equal(accountModeFromHash("#criar-conta"), "signup-profile");
assert.equal(accountModeFromHash("#criar-conta?etapa=acesso"), "signup-access");
assert.equal(accountModeFromHash("#esqueci-senha"), "recovery");
assert.equal(accountModeFromHash("#nova-senha"), "update-password");
assert.equal(accountHashForMode("login"), "#entrar");
assert.equal(accountHashForMode("signup-access"), "#criar-conta?etapa=acesso");
assert.equal(accountPathForMode("login"), "/entrar");
assert.equal(accountPathForMode("signup-access"), "/criar-conta?etapa=acesso");
assert.equal(
  accountModeFromLocation(new URL("https://aurora.example/entrar")),
  "login",
);
assert.equal(
  accountModeFromLocation(
    new URL("https://aurora.example/criar-conta?etapa=acesso"),
  ),
  "signup-access",
);

console.log("account-auth-check: all checks passed");

assert.equal(
  isPendingEmailConfirmationSignup(null, {
    user: { id: "u", identities: [{ provider: "email" }] },
    session: null,
  }),
  true,
);
assert.equal(
  isPendingEmailConfirmationSignup(null, {
    user: { id: "u", identities: [] },
    session: null,
  }),
  false,
);
assert.equal(
  isPendingEmailConfirmationSignup(null, {
    user: { id: "u", identities: [{}] },
    session: { access_token: "t" },
  }),
  false,
);
assert.match(
  loginCodeRequestErrorMessage({ code: "otp_disabled" }),
  /Não encontramos uma conta/,
);
assert.match(
  loginCodeRequestErrorMessage({ message: "Signups not allowed for otp" }),
  /Não encontramos uma conta/,
);
assert.match(
  loginCodeRequestErrorMessage({ status: 429 }),
  /Aguarde um minuto/,
);
assert.match(
  loginCodeVerifyErrorMessage({ code: "otp_expired" }),
  /peça um novo código/,
);
assert.match(
  accountAuthSource,
  /signInWithOtp\(\{ email: address, options: \{ shouldCreateUser: false \} \}\)/,
);
assert.match(accountAuthSource, /verifyOtp\(/);
assert.match(accountAuthSource, /Entrar com código por e-mail/);
