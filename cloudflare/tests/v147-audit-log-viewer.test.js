import test from 'node:test';
import assert from 'node:assert/strict';
import {
 settingsInternal,
 fetchSettings
} from '../src/uat-settings.js';

const admin={uid:'admin-test',admin:true};
const user={uid:'user-test',admin:false};

function fixture(){
 const map=new Map([
  ['ui-settings-v147',{revision:12,menus:{},catalog:{}}]
 ]);

 for(const revision of [4,5,6,9,10,11,12]){
  map.set(`ui-settings-audit:${revision}`,{
   uid:'admin-test',
   revision,
   action:revision===4?'catalog':'save',
   at:'2026-12-22T23:00:00.000Z',
   ...(revision===4
    ?{target:'user-test',allowed:false}
    :{menus:{home:true,ncp:false}})
  });
 }

 const storage={
  get:async key=>structuredClone(map.get(key)),
  put:async()=>{throw new Error('Unexpected write');},
  delete:async()=>{throw new Error('Unexpected delete');},
  transaction:async()=>{throw new Error('Unexpected transaction');}
 };

 return {map,storage};
}

function request(actor,body={}){
 return new Request('https://internal.invalid/ui-settings',{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'audit-read',actor,...body})
 });
}

test('admin reads audit in numeric descending order without writes',async()=>{
 const {map,storage}=fixture();
 const before=structuredClone(map);
 const r=await settingsInternal(storage,request(admin));
 assert.equal(r.status,200);
 assert.equal(r.headers.get('Cache-Control'),'no-store');
 const data=await r.json();
 assert.equal(data.revision,12);
 assert.deepEqual(
  data.entries.map(x=>x.revision),
  [12,11,10,9,6,5,4]
 );
 assert.deepEqual(map,before);
});

test('ordinary user cannot read audit',async()=>{
 const {storage}=fixture();
 const r=await settingsInternal(storage,request(user));
 assert.equal(r.status,403);
});

test('missing actor cannot read audit',async()=>{
 const {storage}=fixture();
 const r=await settingsInternal(storage,request(null));
 assert.equal(r.status,403);
});

test('audit pagination does not duplicate records',async()=>{
 const {storage}=fixture();
 const a=await (
  await settingsInternal(storage,request(admin,{limit:2}))
 ).json();
 const b=await (
  await settingsInternal(storage,request(admin,{
   limit:2,before:a.nextBefore
  }))
 ).json();
 assert.deepEqual(a.entries.map(x=>x.revision),[12,11]);
 assert.deepEqual(b.entries.map(x=>x.revision),[10,9]);
});

test('audit action filter works',async()=>{
 const {storage}=fixture();
 const r=await settingsInternal(
  storage,request(admin,{filter:'catalog'})
 );
 const data=await r.json();
 assert.deepEqual(data.entries.map(x=>x.revision),[4]);
 assert.equal(data.entries[0].allowed,false);
});

test('invalid limit cursor and filter are rejected',async()=>{
 const {storage}=fixture();
 for(const body of [
  {limit:51},{limit:0},{before:-1},{filter:'invalid'}
 ]){
  const r=await settingsInternal(storage,request(admin,body));
  assert.equal(r.status,400);
 }
});

test('audit viewer is disabled in production',async()=>{
 const env={
  PRODUCTION_UI_SETTINGS:'true',
  FIREBASE_PROJECT_ID:'si-papigizi',
  APP_ORIGIN:'https://si-papigizi.web.id'
 };
 await assert.rejects(
  fetchSettings(env,{uid:'admin-test',p:{role:'admin'}},{
   action:'audit-read'
  }),
  e=>e.status===403
 );
});

test('forged administrator actor is overwritten by session',async()=>{
 const {storage}=fixture();
 const env={
  UAT_UI_SETTINGS:'true',
  FIREBASE_PROJECT_ID:'si-papi-gizi-staging',
  APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',
  INSTALASI_WRITE_LOCK:{
   idFromName:name=>name,
   get:()=>({
    fetch:(url,init)=>settingsInternal(storage,new Request(url,init))
   })
  }
 };
 const r=await fetchSettings(
  env,{uid:'user-test',p:{role:'user'}},
  {action:'audit-read',actor:admin}
 );
 assert.equal(r.status,403);
});
