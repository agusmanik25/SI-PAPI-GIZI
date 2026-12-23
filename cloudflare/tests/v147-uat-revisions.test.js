import test from 'node:test';
import assert from 'node:assert/strict';
import {onceOffline,offlineEnabled,requestOperation} from '../src/uat-offline.js';
import {settingsInternal,settingsEnabled,MENU_KEYS} from '../src/uat-settings.js';
import {canViewInstalasi} from '../src/instalasi/routes.js';
import {renderNavigation} from '../src/navigation.js';
import {renderPage} from '../src/instalasi/ui.js';
const env={UAT_OFFLINE_ENABLED:'true',UAT_UI_SETTINGS:'true',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev'};
function memory(){const m=new Map();let tail=Promise.resolve();const s={m,get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{m.set(k,structuredClone(v));},transaction:fn=>{const p=tail.then(()=>fn(s));tail=p.catch(()=>{});return p;}};return s;}
test('UAT feature toggles strictly fenced to verified staging project/origin',()=>{
 assert.equal(offlineEnabled(env),true);assert.equal(settingsEnabled(env),true);
 for(const e of [{...env,APP_ORIGIN:'https://si-papigizi.web.id'},{...env,FIREBASE_PROJECT_ID:'si-papigizi'},{...env,UAT_OFFLINE_ENABLED:'false',UAT_UI_SETTINGS:'false'}]){assert.equal(offlineEnabled(e),false);assert.equal(settingsEnabled(e),false);}
 const req=new Request(env.APP_ORIGIN,{headers:{'X-SIPAPI-Operation':crypto.randomUUID()}});
 assert.throws(()=>requestOperation(req,env,false),/tidak diizinkan/);
 assert.throws(()=>requestOperation(req,{},true),/tidak diizinkan/);
 assert.equal(requestOperation(req,env,true),req.headers.get('X-SIPAPI-Operation'));
});
test('one offline receipt prevents repeated writes; different user or payload rejected',async()=>{
 const storage=memory(),id=crypto.randomUUID();let writes=0;const w=async()=>{writes++;return {success:true};};
 const args=[{rm:'SYNTHETIC-PATIENT'}],ok=r=>r.success===true;
 assert.equal((await onceOffline(storage,id,'user1','adult',args,w,ok)).success,true);
 assert.equal((await onceOffline(storage,id,'user1','adult',args,w,ok)).alreadySynced,true);
 await assert.rejects(()=>onceOffline(storage,id,'user2','adult',args,w,ok),/tidak cocok/);
 await assert.rejects(()=>onceOffline(storage,id,'user1','adult',[{}],w,ok),/tidak cocok/);
 assert.equal(writes,1);assert.doesNotMatch(JSON.stringify([...storage.m]),/SYNTHETIC-PATIENT/);
});
test('uncertain or conflicting write is never automatically repeated',async()=>{
 const s=memory(),id=crypto.randomUUID();let n=0;
 await assert.rejects(()=>onceOffline(s,id,'u','temp',[],async()=>{n++;throw Error('uncertain');},()=>true),/uncertain/);
 await assert.rejects(()=>onceOffline(s,id,'u','temp',[],async()=>{n++;},()=>true),/Periksa riwayat/);assert.equal(n,1);
 const other=crypto.randomUUID();const r=await onceOffline(s,other,'u','temp',[],async()=>({repeatRequired:true}),r=>r.success===true);assert.equal(r.repeatRequired,true);
 await assert.rejects(()=>onceOffline(s,other,'u','temp',[],async()=>{n++;},()=>true),/Periksa riwayat/);assert.equal(n,1);
});
test('global menus are presentation preferences, optimistic revision and admin-only updates; catalog cannot grant underlying modules',async()=>{
 const s=memory();const admin={uid:'admin1',admin:true},user={uid:'user1',admin:false};
 const call=(actor,action,data={})=>settingsInternal(s,new Request('https://internal.invalid/ui-settings',{method:'POST',body:JSON.stringify({actor,action,...data})}));
 const initial=await (await call(user,'read')).json();assert.equal(initial.catalog,true);
 const menus=Object.fromEntries(MENU_KEYS.map(k=>[k,k!=='asuhan']));
 const denied=await call(user,'save',{menus,revision:0});
 assert.equal(denied.status,403);
 assert.equal((await denied.json()).error,'Hanya administrator.');
 assert.equal(s.m.size,0);
 const deniedRead=await call(user,'admin-read');
 assert.equal(deniedRead.status,403);
 assert.equal((await deniedRead.json()).error,'Hanya administrator.');
 const deniedCatalog=await call(user,'catalog',{target:user.uid,allowed:false,revision:0});
 assert.equal(deniedCatalog.status,403);
 assert.equal((await deniedCatalog.json()).error,'Hanya administrator.');
 assert.equal(s.m.size,0);
 const next=await (await call(admin,'save',{menus,revision:0})).json();assert.equal(next.menus.asuhan,false);assert.equal(next.revision,1);
 const snapshot=structuredClone([...s.m]);
 const conflict=await call(admin,'save',{menus,revision:0});
 assert.equal(conflict.status,409);
 assert.equal((await conflict.json()).error,'Pengaturan berubah. Muat ulang.');
 assert.deepEqual([...s.m],snapshot);
 const invalid=await call(admin,'save',{menus:{},revision:1});
 assert.equal(invalid.status,400);
 assert.equal((await invalid.json()).error,'Pilihan menu tidak valid.');
 assert.deepEqual([...s.m],snapshot);
 await call(admin,'catalog',{target:user.uid,allowed:false,revision:1});const actor={asuhan:true,catalog:(await (await call(user,'read')).json()).catalog,menus};
 assert.equal(canViewInstalasi('katalog',actor),false);assert.equal(canViewInstalasi('rumus',actor),false);
 assert.equal(canViewInstalasi('asuhan',actor),true);assert.equal(canViewInstalasi('suhu_form',actor),false);
 assert.doesNotMatch(renderNavigation(actor,'home'),/href="\/apps\/instalasi\?page=asuhan"|Katalog &amp;/);
 assert.match(renderNavigation({...actor,admin:true},'home'),/Manajemen Pengguna/);
});
test('five panels, clear preview/confirmation and no offline guard change in unrelated modules',()=>{
 const p=renderPage('asuhan',{asuhan:true,uid:'user1',name:'U'},'nonce');
 assert.equal((p.match(/<section[^>]*data-adult-panel="[0-4]"/g)||[]).length,5);
 assert.equal((p.match(/data-adult-tab="[0-4]"/g)||[]).length,5);
 assert.doesNotMatch(p,/Jenis indikator S:/);assert.match(p,/PRATINJAU — belum disimpan/);
 assert.match(p,/sipapi-uat-encrypted-outbox/);assert.match(p,/PBKDF2/);
 assert.doesNotMatch(renderPage('antropometri',{asuhan:true,uid:'user1',name:'U'},'nonce'),/sipapi-uat-encrypted-outbox/);
});
