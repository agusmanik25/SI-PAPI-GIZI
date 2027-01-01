// Prepared for F1-R.5; requires generated page build and verified isolated runner.
// All identity, ACL and session values in this file are synthetic. No cloud I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {cmsEnabled,cmsLinks} from '../src/cms-foundation.js';
import {cmsV150Enabled,cmsV150Groups} from '../src/cms-v150.js';
import {makeWorker} from '../src/worker.js';
import {Problem} from '../src/errors.js';
import {renderPage,routes} from '../src/instalasi/ui.js';
import pages from '../src/instalasi/generated/pages.js';

const staging={APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',CMS_FOUNDATION_ENABLED:'true'};
const production={APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi'};
const enable={...staging,CMS_V150_ENABLED:'true'};
const actor={uid:'cms-synthetic',name:'Synthetic administrator',admin:true,cmsFoundation:true};
const destinations=html=>[...html.matchAll(/<li><a href="([^"]+)">[^<]*<span aria-hidden="true">›<\/span><\/a><\/li>/g)].map(m=>m[1]);
const authorized=who=>({uid:'cms-synthetic',p:who,claims:{auth_time:1}});
const admin={active:true,role:'admin',name:'Synthetic administrator'};
const normalizeNonce=(html,csp)=>{
 const nonce=csp.match(/script-src 'nonce-([^']+)'/)?.[1];
 assert.ok(nonce,'CSP nonce required');
 return html.replaceAll(nonce,'<nonce>');
};

function fixture(t){
 let profile=admin,sessionError=null,identityError=null,acl=[],aclError=false;
 const calls={sessions:0,acl:0,unexpected:0};
 const forbidden=()=>{calls.unexpected++;throw Error('Unexpected service call in synthetic CMS fixture');};
 t.mock.method(globalThis,'fetch',forbidden);
 const worker=makeWorker({
  read:async()=>{if(identityError)throw identityError;return 'synthetic-cookie';},
  verify:async()=>authorized(profile),
  sessionControl:async(_env,who,action)=>{
   calls.sessions++;assert.equal(who.uid,'cms-synthetic');assert.equal(action,'check');
   if(sessionError)throw sessionError;return {};
  },
  issue:forbidden,login:forbidden,manage:forbidden,resolveActor:forbidden,executeInstalasi:forbidden
 });
 const db={
  prepare(query){
   if(query!=='SELECT permissions FROM mp147_acl WHERE uid=?')return forbidden();
   calls.acl++;
   return {bind(uid){assert.equal(uid,'cms-synthetic');return {
    first:async()=>{if(aclError)throw Error('Synthetic unavailable ACL');return {permissions:JSON.stringify(acl)};},
    all:forbidden,run:forbidden
   };}};
  },
  batch:forbidden,exec:forbidden
 };
 const blocked={get:forbidden,idFromName:forbidden,fetch:forbidden,prepare:forbidden};
 const call=(path,env=enable,{method='GET',headers={},origin=env.APP_ORIGIN}={})=>worker(new Request(origin+path,{method,headers}),{
  SHEETS_DB:blocked,INSTALASI_WRITE_LOCK:blocked,DIAGNOSIS_DB:blocked,ASSETS:blocked,...env
 });
 return {calls,db,call,setProfile:p=>profile=p,setSessionError:e=>sessionError=e,setIdentityError:e=>identityError=e,
  setAcl:a=>acl=a,setAclError:e=>aclError=e};
}

test('CMS v1.5 gate is independent, exact staging and explicit string true only',()=>{
 assert.equal(cmsV150Enabled(enable),true);
 for(const value of [undefined,null,false,true,'false','TRUE','1',' true','true ',1,'']){
  assert.equal(cmsV150Enabled({...enable,CMS_V150_ENABLED:value}),false);
 }
 for(const value of [undefined,false,'false','TRUE',true]){
  assert.equal(cmsV150Enabled({...enable,CMS_FOUNDATION_ENABLED:value}),false);
 }
 assert.equal(cmsV150Enabled(undefined),false);
 assert.equal(cmsV150Enabled({...enable,FIREBASE_PROJECT_ID:production.FIREBASE_PROJECT_ID}),false);
 assert.equal(cmsV150Enabled({...enable,APP_ORIGIN:production.APP_ORIGIN}),false);
 assert.equal(cmsV150Enabled({...enable,APP_ORIGIN:staging.APP_ORIGIN+'/'}),false);
 assert.equal(cmsV150Enabled({...production,CMS_V150_ENABLED:'true'}),false);
 assert.equal(cmsEnabled(production),true);
 assert.equal(cmsEnabled({...production,CMS_FOUNDATION_ENABLED:'false'}),false);
});

test('grouped presentations have exactly the existing authorized destinations and labels',()=>{
 const matches=['admin','cmsFoundation','asuhan','suhu','app2','readOnlyApp2','readOnlyAsuhan','readOnlySuhu','databaseInspection','mealplanAdmin','mealplan'];
 for(let mask=0;mask<2**matches.length;mask++){
  const candidate=Object.fromEntries(matches.map((key,index)=>[key,Boolean(mask&(1<<index))]));
  const expected=cmsLinks(candidate).sort((a,b)=>a[1].localeCompare(b[1]));
  const groups=cmsV150Groups(candidate);
  const obtained=groups.flatMap(g=>g.links).sort((a,b)=>a[1].localeCompare(b[1]));
  assert.deepEqual(obtained,expected);
  assert.equal(new Set(groups.map(g=>g.id)).size,groups.length);
  assert.ok(groups.every(g=>g.links.length>0));
 }
});

test('generated variant is private logical view cms; rendering escapes and retains legacy',()=>{
 assert.ok(Object.hasOwn(pages,'cmsV150'),'Run authorized build:instalasi before this test');
 assert.equal(Object.hasOwn(routes,'cmsV150'),false);
 assert.equal(Object.hasOwn(routes,'cmsv150'),false);
 const legacy=renderPage('cms',actor,'synthetic-nonce');
 assert.equal(renderPage('cms',actor,'synthetic-nonce',false),legacy);
 assert.doesNotMatch(legacy,/id="cms-dashboard"/);
 const html=renderPage('cms',{...actor,name:'<script>synthetic</script>'},'synthetic-nonce',true);
 assert.match(html,/id="cms-dashboard"/);
 assert.match(html,/name="sipapi-view" content="cms"/);
 assert.match(html,/&lt;script&gt;synthetic&lt;\/script&gt;/);
 assert.doesNotMatch(html,/<!--CMS_V150_|<script>synthetic<\/script>/);
 assert.deepEqual(destinations(html),['/#manajemen-pengguna']);
 assert.doesNotMatch(renderPage('cmsV150',actor,'synthetic-nonce'),/id="cms-dashboard"/);
 for(const match of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){
  assert.match(match[1],/nonce="synthetic-nonce"/);
  new Script(match[2]); // compile only, do not execute browser JS
 }
});

test('Worker selects shell only after staging gate and existing active-admin session; HEAD/no-store/CSP',async t=>{
 const f=fixture(t);
 const r=await f.call('/cms');
 assert.equal(r.status,200);
 assert.match(r.headers.get('Content-Security-Policy'),/script-src 'nonce-/);
 assert.match(r.headers.get('Cache-Control'),/private, no-store/);
 assert.equal(r.headers.get('X-Frame-Options'),'DENY');
 assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
 const html=await r.text();
 assert.match(html,/id="cms-dashboard"/);
 assert.match(html,/name="sipapi-view" content="cms"/);
 assert.deepEqual(destinations(html),['/#manajemen-pengguna']);
 const head=await f.call('/cms',enable,{method:'HEAD'});
 assert.equal(head.status,200);assert.equal(await head.text(),'');
 assert.match(head.headers.get('Cache-Control'),/no-store/);
 assert.equal((await f.call('/api/session?view=cms')).status,200);
 assert.equal((await f.call('/api/session?view=cmsV150')).status,403);
 assert.equal((await f.call('/cms',enable,{origin:'https://wrong.invalid'})).status,403);
 assert.equal((await f.call('/cms',enable,{headers:{'X-SIPAPI-User':'different-synthetic'}})).status,401);
 assert.equal((await f.call('/cms',enable,{method:'POST'})).status,404);
 for(const path of ['/CmsV150.html','/private/CmsV150.html','/web/instalasi/CmsV150.html']){
  assert.equal((await f.call(path)).status,404);
 }
 f.setProfile({...admin,accessAsuhan:true});
 assert.equal((await f.call('/apps/instalasi?page=cmsV150')).status,404);
 f.setProfile({...admin,role:'user'});
 assert.equal((await f.call('/cms')).status,403);
 assert.equal((await f.call('/api/session?view=cms')).status,403);
 f.setProfile({...admin,active:false});
 assert.equal((await f.call('/cms')).status,403);
 f.setProfile(admin);
 f.setIdentityError(new Problem(401,'Synthetic missing session'));
 assert.equal((await f.call('/cms')).status,401);
 f.setIdentityError(null);
 f.setSessionError(new Problem(401,'Synthetic expired or revoked session'));
 assert.equal((await f.call('/cms')).status,401);
 assert.equal(f.calls.unexpected,0);assert.equal(f.calls.acl,0);
});

test('legacy Foundation remains the same after flag off or invalid and in production',async t=>{
 const f=fixture(t);
 const reference=await f.call('/cms',staging);
 assert.equal(reference.status,200);
 const baseline=normalizeNonce(await reference.text(),reference.headers.get('Content-Security-Policy'));
 assert.doesNotMatch(baseline,/id="cms-dashboard"/);
 const variant=await f.call('/cms',enable);
 assert.equal(variant.status,200);assert.match(await variant.text(),/id="cms-dashboard"/);
 for(const value of [undefined,'false','TRUE',true,'']){
  const r=await f.call('/cms',{...staging,CMS_V150_ENABLED:value});
  assert.equal(r.status,200);
  assert.equal(normalizeNonce(await r.text(),r.headers.get('Content-Security-Policy')),baseline);
 }
 for(const env of [production,{...production,CMS_V150_ENABLED:'true'}]){
  const r=await f.call('/cms',env);assert.equal(r.status,200);
  assert.equal(normalizeNonce(await r.text(),r.headers.get('Content-Security-Policy')),baseline);
 }
 assert.equal((await f.call('/cms',{...enable,CMS_FOUNDATION_ENABLED:'false'})).status,404);
 assert.equal((await f.call('/cms',{...enable,FIREBASE_PROJECT_ID:production.FIREBASE_PROJECT_ID})).status,404);
 assert.equal((await f.call('/cms',{...production,CMS_FOUNDATION_ENABLED:'false',CMS_V150_ENABLED:'true'})).status,404);
 assert.equal(f.calls.unexpected,0);
});

test('shell performs only existing ACL read when enabled; no implicit Meal Plan or clinical rights',async t=>{
 const f=fixture(t),env={...enable,MEALPLAN_BETA:'true',MEALPLAN_DB:f.db};
 let r=await f.call('/cms',env);assert.equal(r.status,200);
 let links=destinations(await r.text());
 assert.deepEqual(links,['/#manajemen-pengguna','/apps/mealplan-access']);
 assert.equal(f.calls.acl,1);
 assert.equal((await f.call('/apps/mealplan',env)).status,303);
 f.setAcl(['module']);
 r=await f.call('/cms',env);assert.equal(r.status,200);
 links=destinations(await r.text());
 assert.ok(links.includes('/apps/mealplan'));
 f.setAclError(true);
 r=await f.call('/cms',env);assert.equal(r.status,200);
 assert.ok(!destinations(await r.text()).includes('/apps/mealplan'));
 f.setProfile({...admin,accessAsuhan:true,readOnlyAsuhan:true});
 r=await f.call('/cms',enable);assert.equal(r.status,200);
 links=destinations(await r.text());
 assert.ok(links.includes('/apps/instalasi?page=antropometri_admin'));
 assert.ok(links.includes('/apps/instalasi?page=lab_admin'));
 assert.ok(!links.includes('/apps/instalasi?page=kebutuhan_admin'));
 assert.ok(!links.includes('/apps/clinical-references'));
 assert.ok(!links.includes('/apps/instalasi?page=database_admin'));
 f.setProfile({...admin,accessAsuhan:true,readOnlyAsuhan:false});
 r=await f.call('/cms',enable);assert.equal(r.status,200);
 links=destinations(await r.text());
 assert.ok(links.includes('/apps/instalasi?page=kebutuhan_admin'));
 assert.ok(links.includes('/apps/clinical-references'));
 assert.ok(links.includes('/apps/instalasi?page=database_admin'));
 assert.equal(f.calls.unexpected,0);
});
