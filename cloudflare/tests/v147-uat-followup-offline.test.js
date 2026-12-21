import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import {onceOffline, requestOperation} from '../src/uat-offline.js';

const src=fs.readFileSync(new URL('../web/instalasi/OfflineQueue.html',import.meta.url),'utf8').replace(/^<script>\s*|\s*<\/script>\s*$/g,'');
const origin='https://si-papi-gizi-staging.agusmanik25.workers.dev';
const env={UAT_OFFLINE_ENABLED:'true',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',APP_ORIGIN:origin};
const cases=[['asuhan','hitungGiziDewasa'],['suhu_form','saveTemperatureRecord'],['status-gizi','savePatient']];
const tick=()=>new Promise(r=>setTimeout(r,5));
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await tick();}throw Error('UI fixture timed out');}
function disk(){
 const rows=new Map();
 let opened=false;
 const database={close(){},createObjectStore(){},transaction(){
   const tx={objectStore(){return {
     getAll(){return operation(()=>[...rows.values()].map(x=>structuredClone(x)))},
     add(r){return operation(()=>{if(rows.has(r.id))throw Error('duplicate key');rows.set(r.id,structuredClone(r));return r.id;})},
     put(r){return operation(()=>{rows.set(r.id,structuredClone(r));return r.id;})},
     delete(id){return operation(()=>rows.delete(id))}
   }}};
   function operation(fn){const req={};setImmediate(()=>{try{req.result=fn();tx.oncomplete?.();}catch(e){tx.error=e;tx.onerror?.();}});return req;}
   return tx;
 }};
 return {rows,indexedDB:{open(){const req={result:database};setImmediate(()=>{if(!opened){opened=true;req.onupgradeneeded?.();}req.onsuccess?.();});return req;}}};
}
function backend(){
 const receipts=new Map();const writes=[];const ids=[];
 const state={lost:false,uncertain:false,denied:false,activeUid:null};
 const storage={get:async k=>receipts.get(k),put:async(k,v)=>receipts.set(k,v),transaction:async f=>f(storage)};
 return {receipts,writes,ids,state,async fetch(url,opt,uid,view,method){
   const id=state.activeUid??uid;
   if(url==='/api/uat-offline')return Response.json({enabled:!state.denied,uid:id});
   if(url.startsWith('/api/session?'))return Response.json({uid:id,access:'allowed'});
   if(state.denied)return Response.json({}, {status:403});
   const operation=requestOperation(new Request(origin+url,opt),env,true);
   ids.push(operation);const body=JSON.parse(opt.body);
   try{
     const result=await onceOffline(storage,operation,uid,method,body.args,async()=>{
       writes.push(body.args);
       if(state.uncertain){state.uncertain=false;throw Error('connection lost during write');}
       return view==='status-gizi'?{status:'ok'}:{success:true};
     },r=>view==='status-gizi'?r.status==='ok':r.success===true);
     if(state.lost){state.lost=false;throw Error('response lost after confirmation');}
     return Response.json({result});
   }catch(e){if(e.status===409)return Response.json({}, {status:409});throw e;}
 }};
}
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';this.value='';this.attrs={};}
 append(...nodes){this.children.push(...nodes);}
 prepend(...nodes){this.children.unshift(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
}
async function page(view,method,{uid='qa-fake-a',shared=disk(),server=backend(),readOnly=false}={}){
 const main=new Element('main'),events={},docEvents={};const nav={onLine:true};
 const readonly={asuhan:'asuhan',suhu_form:'suhu','status-gizi':'app2'}[view];
 const metas={'sipapi-user':uid,'sipapi-view':view,'sipapi-access':'allowed',['sipapi-readonly-'+readonly]:String(readOnly)};
 const doc={body:new Element('body'),hidden:false,readyState:'complete',createElement:t=>new Element(t),querySelector(s){if(s==='main')return main;const key=s.match(/meta\[name="([^"]+)"\]/)?.[1];return key in metas?{content:metas[key]}:null;},addEventListener(k,f){docEvents[k]=f;}};
 const window={indexedDB:shared.indexedDB,addEventListener(k,f){events[k]=f;}};
 const intervals=[];
 vm.runInNewContext(src,{window,document:doc,location:{origin},crypto:webcrypto,indexedDB:shared.indexedDB,TextEncoder,TextDecoder,navigator:nav,fetch:(url,opt)=>{if(!nav.onLine)throw Error('network offline');return server.fetch(url,opt,uid,view,method);},confirm:()=>true,setInterval:f=>intervals.push(f)});
 if(readOnly){assert.equal(window.sipapiQueueOffline,undefined);return {main,window};}
 await until(()=>main.children[0]?.children[6]?.textContent.includes('operasi pada perangkat'));
 const [, , field,unlock,send,clear,status]=main.children[0].children;
 async function open(secret='QA-only-phrase-2026'){field.value=secret;await unlock.onclick();}
 return {open,nav,events,doc,docEvents,queue:(args)=>window.sipapiQueueOffline(method,args),sync:()=>send.onclick(),shared,server,status,clear,intervals};
}
for(const [view,method] of cases)test('UAT simulated offline-online '+view+' encrypts local outbox and syncs once',async()=>{
 const p=await page(view,method);await p.open();p.nav.onLine=false;
 const payload={test:'FIKTIF-ONLY-'+view};
 assert.equal(await p.queue(payload),true);
 assert.equal(p.server.writes.length,0);
 const r=[...p.shared.rows.values()][0];
 assert.ok(r.cipher instanceof ArrayBuffer);assert.ok(r.cipher.byteLength>16);
 assert.equal(JSON.stringify(r).includes(payload.test),false);
 await assert.rejects(p.queue(payload),/sama sudah/);
 p.nav.onLine=true;await p.events.online();
 assert.deepEqual(p.server.writes,[payload]);assert.equal(p.shared.rows.size,0);
 await p.sync();assert.equal(p.server.writes.length,1);
 assert.match(p.status.textContent,/Tidak ada operasi/);
});
test('UAT lost response retries same UUID without duplicate write',async()=>{
 const p=await page(...cases[0]);await p.open();p.nav.onLine=false;await p.queue({test:'LOST'});
 p.server.state.lost=true;p.nav.onLine=true;await p.events.online();
 assert.equal(p.shared.rows.size,1);assert.equal(p.server.writes.length,1);
 await p.sync();assert.equal(p.shared.rows.size,0);assert.equal(p.server.writes.length,1);
 assert.equal(p.server.ids[0],p.server.ids[1]);
});
test('UAT uncertain write becomes review, never auto-rewrites',async()=>{
 const p=await page(...cases[1]);await p.open();p.nav.onLine=false;await p.queue({test:'UNCERTAIN'});
 p.server.state.uncertain=true;p.nav.onLine=true;await p.events.online();
 assert.equal(p.shared.rows.size,1);await p.sync();
 assert.equal([...p.shared.rows.values()][0].review,true);
 await p.sync();assert.equal(p.server.writes.length,1);assert.match(p.status.textContent,/perlu pemeriksaan/);
});
test('UAT account change locks queue, other user cannot send it',async()=>{
 const a=await page(...cases[2]);await a.open();a.nav.onLine=false;await a.queue({test:'ACCOUNT-A'});
 a.server.state.activeUid='qa-fake-b';a.nav.onLine=true;await a.events.online();
 assert.equal(a.shared.rows.size,1);assert.match(a.status.textContent,/terkunci/);
 const b=await page(...cases[2],{uid:'qa-fake-b',shared:a.shared,server:a.server});await b.open();
 assert.equal(a.server.writes.length,0);assert.equal(a.shared.rows.size,1);
});
test('UAT read-only does not expose queue; background locks it',async()=>{
 const blocked=await page(...cases[0],{readOnly:true});assert.equal(blocked.main.children.length,0);
 const p=await page(...cases[0]);await p.open();p.doc.hidden=true;p.docEvents.visibilitychange();p.doc.hidden=false;p.nav.onLine=false;
 await assert.rejects(p.queue({test:'BLOCKED'}),/belum siap/);
 assert.equal(p.shared.rows.size,0);
});
