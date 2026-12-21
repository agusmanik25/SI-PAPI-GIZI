import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {offlineEnabled,requestOperation} from '../src/uat-offline.js';
import {settingsEnabled} from '../src/uat-settings.js';
import {PWA_ASSETS} from '../src/pwa/routes.js';
const file=p=>new URL('../'+p,import.meta.url);
const sha=p=>createHash('sha256').update(readFileSync(file(p))).digest('hex');
const prod={APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',PWA_ENABLED:'true',UAT_OFFLINE_ENABLED:'true',UAT_UI_SETTINGS:'true'};
test('candidate: production rejects even accidental UAT flag activation and operation headers',()=>{
 assert.equal(offlineEnabled(prod),false);assert.equal(settingsEnabled(prod),false);
 assert.throws(()=>requestOperation(new Request(prod.APP_ORIGIN,{headers:{'X-SIPAPI-Operation':crypto.randomUUID()}}),prod,true),{status:403});
 assert.equal(requestOperation(new Request(prod.APP_ORIGIN),prod,true),undefined);
});
test('candidate: no hybrid shell, capability handler or public cache allowlist entry',()=>{
 assert.equal(existsSync(file('assets/pwa/hybrid.html')),false);
 assert.equal(existsSync(file('web/hybrid/workspace.js')),false);
 assert.doesNotMatch(readFileSync(file('src/worker.js'),'utf8'),/api\/uat-offline-workspace|HYBRID_ASSET/);
 assert.doesNotMatch(readFileSync(file('assets/service-worker.js'),'utf8'),/\/pwa\/hybrid\.html/);
 assert.equal(Object.hasOwn(PWA_ASSETS,'/pwa/hybrid.html'),false);
});
test('candidate: NCP Care Pro asset remains exact production snapshot even after npm build',()=>{
 assert.equal(sha('assets/private/ncp.html'),'09054b3d195e97604f57776e9a7bec8dc223fc136fde133d442d8104d8d92af1');
});
