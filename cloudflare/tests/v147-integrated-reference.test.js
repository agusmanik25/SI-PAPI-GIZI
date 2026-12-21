import test from 'node:test';
import assert from 'node:assert/strict';
import {privateClinicalReferences,normalizeClinicalReferences} from '../src/instalasi/clinical-references.js';
import {makeWorker} from '../src/worker.js';
const actor={uid:'admin-uji',asuhan:true,ncp:true,admin:true};
const store=()=>{const map=new Map(),s={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k)};s.transaction=async fn=>fn(s);return {s,map};};
async function call(s,b,a=actor){const r=await privateClinicalReferences(s,new Request('https://internal.invalid/clinical-references',{method:'POST',body:JSON.stringify({...b,actor:a})}));return {status:r.status,data:await r.json()};}
test('clinical reference defaults leave clinical limits unset; ordinary readers cannot manage; no writes',async()=>{
 const {s,map}=store(),normal={uid:'u',ncp:true,asuhan:false,admin:false};
 const r=await call(s,{action:'read'},normal);assert.equal(r.status,200);assert.ok(Object.values(r.data.labs).every(l=>l.min===''&&l.max===''));assert.equal(map.size,0);
 assert.equal((await call(s,{action:'manage'},normal)).status,403);
 assert.equal((await call(s,{action:'read'},{uid:'u',admin:true})).status,403);
 assert.equal((await call(s,{action:'manage'},{...actor,readOnly:true})).status,403);
});
test('clinical reference draft review publish uses revision, validates duplicates and limits, preserves historical version',async()=>{
 const {s,map}=store(),base=(await call(s,{action:'read'})).data;
 const data={labs:base.labs,terms:[{code:'NI-1.2',name:'Uji sintetis',active:true,source:'Sumber uji',etiologies:['Uji']}]};
 const inverted=structuredClone(data);Object.assign(inverted.labs.Hb,{min:'10',max:'2',source:'Uji'});assert.throws(()=>normalizeClinicalReferences(inverted));
 assert.throws(()=>normalizeClinicalReferences({...data,terms:[data.terms[0],data.terms[0]]}));
 const draft=await call(s,{action:'saveDraft',expected:'',expectedActive:'',data});assert.equal(draft.status,200);
 assert.equal((await call(s,{action:'read'})).data.terms.length,0);
 assert.equal((await call(s,{action:'publish',expected:'stale',expectedActive:'',confirm:'SETUJUI REFERENSI',review:'Uji'})).status,409);
 assert.equal((await call(s,{action:'publish',expected:draft.data.draft.revision,expectedActive:'',confirm:'SETUJUI REFERENSI',review:''})).status,400);
 const published=await call(s,{action:'publish',expected:draft.data.draft.revision,expectedActive:'',confirm:'SETUJUI REFERENSI',review:'Uji sintetis, bukan SOP'});assert.equal(published.status,200);
 const r=await call(s,{action:'read'});assert.equal(r.data.terms[0].name,'Uji sintetis');assert.equal(r.data.uid,undefined);
 assert.deepEqual(map.get('clinical:version:'+r.data.revision),published.data.active);
});
test('clinical reference Worker route derives actor from active session, rejects forgery and missing scope',async()=>{
 let who={uid:'u',p:{role:'user',active:true,accessNcp:true}},forwarded;
 const origin='https://example.invalid',env={APP_ORIGIN:origin,INSTALASI_WRITE_LOCK:{idFromName:x=>x,get:()=>({fetch:async(_url,o)=>{forwarded=JSON.parse(o.body);return Response.json({ok:true});}})}};
 const worker=makeWorker({read:async()=> 'test',verify:async()=>who,sessionControl:async()=>({})});
 const req=b=>worker(new Request(origin+'/api/clinical-references',{method:'POST',headers:{origin,'Content-Type':'application/json',Cookie:'x=1'},body:JSON.stringify(b)}),env);
 assert.equal((await req({action:'read',actor:{uid:'forged',admin:true}})).status,200);assert.equal(forwarded.actor.uid,'u');assert.equal(forwarded.actor.admin,false);
 assert.equal((await req({action:'manage'})).status,403);
 who={uid:'u',p:{role:'admin',active:true,accessSuhu:true}};assert.equal((await req({action:'read'})).status,403);
});
