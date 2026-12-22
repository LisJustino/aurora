import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseAllowedOrigins } from '../supabase/functions/delete-account/allowed-origins.js';
import { NATIVE_AUTH_REDIRECT_URL } from '../src/js/utils/native-auth-callback.js';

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
assert.deepEqual(
  parseAllowedOrigins('https://localhost, capacitor://localhost, capacitor://outro, http://localhost'),
  ['https://localhost', 'capacitor://localhost'],
);

console.log('native-apps: ok');
