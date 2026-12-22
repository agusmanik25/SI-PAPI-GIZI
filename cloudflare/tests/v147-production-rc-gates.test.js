import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorker,InstalasiWriteLock} from '../src/worker.js';
import {pediatricAdimeEnabled,PEDIATRIC_RPC} from '../src/pediatric-adime.js';
import {cmsEnabled} from '../src/cms-foundation.js';
import {databaseInspectionEnabled,inspectDatabase} from '../src/database-inspection.js';
import {offlineEnabled} from '../src/uat-offline.js';
import {settingsEnabled} from '../src/uat-settings.js';
import {instalasiEnv,canViewInstalasi} from '../src/instalasi/routes.js';
import {renderPage} from '../src/instalasi/ui.js';

// Test from actual production-shaped configuration; no cloud or patient data.
const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
// This test uses only environment identity and feature flags, not credentials or live resources.
const env={APP_ORIGIN:config.vars.APP_ORIGIN,FIREBASE_PROJECT_ID:config.vars.FIREBASE_PROJECT_ID};
const forced={...env,PEDIATRIC_ADIME_ENABLED:'true',CMS_FOUNDATION_ENABLED:'true',UAT_OFFLINE_ENABLED:'true',UAT_UI_SETTINGS:'true'};
const who={uid:'rc-fictitious',p:{active:true,role:'admin',name:'RC synthetic',accessAsuhan:true,accessSuhu:true,accessApp2:true,accessNcp:true},claims:{auth_time:1}};
const actor={uid:'rc-fictitious',name:'RC synthetic',username:'rc.synthetic',admin:true,asuhan:true,suhu:true,app2:true};

test('exact production candidate enables three features; offline and UAT settings remain denied',()=>{
 assert.equal(config.name,'si-papi-gizi');
 assert.equal(env.APP_ORIGIN,'https://si-papigizi.web.id');
 assert.equal(env.FIREBASE_PROJECT_ID,'si-papigizi');
 for(const gate of [pediatricAdimeEnabled,cmsEnabled,databaseInspectionEnabled]){
  assert.equal(gate(env),true);
  assert.equal(gate({...env,APP_ORIGIN:'https://unknown.invalid'}),false);
  assert.equal(gate({...env,FIREBASE_PROJECT_ID:'si-papi-gizi-staging'}),false);
 }
 for(const gate of [offlineEnabled,settingsEnabled])assert.equal(gate(forced),false);
 assert.equal(instalasiEnv(env).PEDIATRIC_ADIME_MODE,'clinical');
 assert.equal(pediatricAdimeEnabled({...env,PEDIATRIC_ADIME_ENABLED:'false'}),false);
 assert.equal(cmsEnabled({...env,CMS_FOUNDATION_ENABLED:'false'}),false);
 assert.equal(databaseInspectionEnabled({...env,DATABASE_INSPECTION_ENABLED:'false'}),false);
});
test('production Worker enables authorized pediatric reads and CMS; no access to others or rekap write',async()=>{
 let executed=0,locked=0;
 let active=who;
 const worker=makeWorker({read:async()=> 'fictitious',verify:async()=>active,sessionControl:async()=>({}),
  resolveActor:async()=>({uid:who.uid,username:actor.username}),
  executeInstalasi:async()=>{executed++;return {success:true};}});
 const testEnv={...forced,INSTALASI_WRITE_LOCK:{idFromName:x=>x,get:()=>{locked++;return {fetch:async()=>Response.json({})}}}};
 const call=(method,args=[])=>worker(new Request(env.APP_ORIGIN+'/api/instalasi/rpc/'+method,{method:'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',Cookie:'x=1'},body:JSON.stringify({args})}),testEnv);
 const cms=()=>worker(new Request(env.APP_ORIGIN+'/cms',{headers:{Cookie:'x=1'}}),testEnv);
 assert.equal((await call('getRiwayatTerpadu')).status,200);
 assert.equal((await cms()).status,200);
 assert.equal((await call('syncRekapADIME',[true])).status,404);
 active={...who,p:{...who.p,role:'user',accessAsuhan:false}};
 assert.equal((await cms()).status,403);
 assert.equal((await call('getRiwayatTerpadu')).status,403);
 assert.equal(executed,1);assert.equal(locked,0);
});
test('production private write lock accepts clinical path, denies rekap and read-only',async()=>{
 let writes=0;
 const lock=new InstalasiWriteLock({storage:{}},forced,{execute:async()=>{writes++;return {success:true};}});
 const send=(method,args,a=actor)=>lock.fetch(new Request('https://internal.invalid/instalasi-write',{method:'POST',body:JSON.stringify({method,args,actor:a})}));
 assert.equal((await send('syncRekapADIME',[true])).status,404);
 assert.equal((await send('saveAsuhanPediatrik',[{}],{...actor,readOnlyAsuhan:true})).status,403);
 assert.equal((await send('saveAsuhanPediatrik',[{}])).status,200);
 assert.equal(writes,1);
});
test('production metadata only, configured database only, permission checked and activation denied',async()=>{
 let calls=0;
 const id='A'.repeat(40),project=env.FIREBASE_PROJECT_ID;
 const e={...env,SIPAPI_SHEET_ID:id,GOOGLE_SHEETS_CREDENTIALS_V2:JSON.stringify({type:'service_account',project_id:project,client_email:'synthetic@'+project+'.iam.gserviceaccount.com',private_key:'DO NOT RETURN'})};
 const read=async(_,m,i)=>{calls++;assert.equal(m,'app2');assert.equal(i,id);return {sheets:[{properties:{title:'PRIVATE'}}]};};
 const req=(body,w=who)=>inspectDatabase(e,w,{module:'app2',...body},{read});
 assert.equal((await req({action:'status'})).configured,true);
 await assert.rejects(req({action:'check',link:'https://docs.google.com/spreadsheets/d/'+'B'.repeat(40)+'/edit'}),{status:403});
 await assert.rejects(req({action:'activate'}),{status:400});
 await assert.rejects(req({action:'check'},{...who,p:{...who.p,role:'user'}}),{status:403});
 await assert.rejects(req({action:'check'},{...who,p:{...who.p,readOnlyApp2:true}}),{status:403});
 assert.equal(calls,0);
 const r=await req({action:'check'});assert.equal(r.environment,'production');assert.equal(r.sameAsActive,true);assert.equal(r.activationAvailable,false);assert.equal(calls,1);assert.doesNotMatch(JSON.stringify(r),/PRIVATE|DO NOT RETURN|AAAAAAAAAA/);
 assert.equal(canViewInstalasi('database_admin',{...actor,databaseInspection:true}),true);
});
test('clinical page has clinical mode and the explicit confirmation; disabled mode restores adult form',()=>{
 const h=renderPage('asuhan',{...actor,pediatricAdime:true,pediatricMode:'clinical'},'rc-nonce');
 assert.match(h,/name="sipapi-pediatric-adime" content="true"/);
 assert.match(h,/name="sipapi-pediatric-mode" content="clinical"/);
 assert.match(h,/Saya mengonfirmasi cakupan klinis/);
 assert.match(renderPage('asuhan',actor,'rc-nonce'),/Asuhan Gizi Dewasa<\/h1>/);
});
