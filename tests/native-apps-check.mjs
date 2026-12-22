import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isAllowedOrigin } from '../supabase/functions/delete-account/allowed-origins.js';
import { AGENDA_RETURN_URL, NATIVE_AUTH_REDIRECT_URL, parseAgendaCallback } from '../src/js/utils/native-auth-callback.js';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const { appId } = JSON.parse(await read('capacitor.config.json'));
const callback = new URL(NATIVE_AUTH_REDIRECT_URL);
const manifest = await read('android/app/src/main/AndroidManifest.xml');
const plist = await read('ios/App/App/Info.plist');
const xcode = await read('ios/App/App.xcodeproj/project.pbxproj');

// O mesmo identificador nos dois apps e na nuvem.
assert.match(await read('android/app/build.gradle'), new RegExp(`applicationId "${appId}"`));
assert.equal(xcode.split(`PRODUCT_BUNDLE_IDENTIFIER = ${appId};`).length - 1, 2);
assert.ok((await read('codemagic.yaml')).includes(`bundle_identifier: ${appId}`));

// Sem isto o login abre no navegador e não volta para o app.
assert.equal(callback.protocol, `${appId}:`);
assert.ok((await read('android/app/src/main/res/values/strings.xml')).includes(`name="custom_url_scheme">${appId}<`));
assert.ok(manifest.includes(`android:host="${callback.host}" android:path="${callback.pathname}"`));
assert.match(plist, new RegExp(`<key>CFBundleURLSchemes</key>\\s*<array>\\s*<string>${appId}</string>`));

// A foto do perfil oferece a câmera: sem o texto, o iPhone fecha o app.
assert.match(plist, /<key>NSCameraUsageDescription<\/key>\s*<string>[^<]{20,}<\/string>/);
// Os dados da conta não vão para a cópia de segurança do aparelho.
assert.match(manifest, /android:allowBackup="false"/);

// A App Store recusa ícone com transparência (tipo de cor 2 = sem canal alfa).
const icon = await readFile(
  new URL('../ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', import.meta.url),
);
assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20), icon[25]], [1024, 1024, 2]);

// As funções do servidor aceitam os dois apps, e nada além deles.
const siteOrigins = 'https://aurora.example';
for (const origin of ['https://localhost', 'capacitor://localhost', 'https://aurora.example']) {
  assert.equal(isAllowedOrigin(origin, siteOrigins), true, origin);
}
for (const origin of ['http://localhost', 'https://localhost:5173', 'capacitor://outro', 'https://outro.example', '']) {
  assert.equal(isAllowedOrigin(origin, siteOrigins), false, origin);
}

// Agenda Google: a volta é lida só no endereço certo, e o pedido leva o resumo do verificador, nunca ele mesmo.
assert.deepEqual(parseAgendaCallback(`${appId}://agenda/callback?code=c1&state=s1`), { code: 'c1', state: 's1' });
assert.equal(parseAgendaCallback(`${appId}://auth/callback?code=c1&state=s1`), null);
assert.equal(parseAgendaCallback('https://agenda/callback?code=c1'), null);
assert.ok(manifest.includes('android:host="agenda" android:path="/callback"'));
assert.ok((await read('public/agenda-retorno.js')).includes(`'${appId}://agenda/callback?'`));
assert.ok((await read('supabase/functions/google-calendar/logic.js')).includes(`'${AGENDA_RETURN_URL}'`));
const { agendaAuthorizeUrl } = await import('../src/js/services/google-calendar-native.js');
const request = new URL(
  await agendaAuthorizeUrl({ clientId: 'id', scope: 'openid', state: 's1', verifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk' }),
);
// Par de exemplo da RFC 7636.
assert.equal(request.searchParams.get('code_challenge'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
assert.equal(request.searchParams.get('redirect_uri'), AGENDA_RETURN_URL);
assert.equal(request.searchParams.get('access_type'), 'offline');
assert.equal(request.href.includes('dBjftJeZ4CVP'), false);

// Entrar com Apple: o plugin tem o mesmo nome dos dois lados e a permissão está no projeto.
const swift = await read('ios/App/App/AppleSignInPlugin.swift');
const appleJs = await read('src/js/services/apple-sign-in.js');
assert.equal(swift.match(/jsName = "(\w+)"/)[1], appleJs.match(/registerPlugin\('(\w+)'\)/)[1]);
assert.equal(xcode.split('CODE_SIGN_ENTITLEMENTS = App/App.entitlements;').length - 1, 2);
assert.ok((await read('ios/App/App/App.entitlements')).includes('com.apple.developer.applesignin'));
assert.ok((await read('ios/App/App/SceneDelegate.swift')).includes('AuroraViewController()'));

console.log('native-apps: ok');

// Entrar e criar conta têm o mesmo visual no app e no site; sem isto os campos perdem o espaçamento.
assert.match(await read('src/js/services/auth-page.js'), /includePublicHeader: publicAuthMode && \(.*isNativeApp\(\)\)/);
