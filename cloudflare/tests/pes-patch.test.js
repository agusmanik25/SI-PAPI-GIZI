import test from 'node:test';
import assert from 'node:assert/strict';
import {rankPES} from '../src/instalasi/pes-suggestions.js';
import {PES_CATALOG} from '../src/instalasi/pes-catalog.js';
import {normalizeDraft} from '../src/instalasi/extended.js';
import {pesPreferences} from '../src/instalasi/pes-preferences.js';
const terms=PES_CATALOG.filter(x=>['NI-1.1','NI-1.2','NI-1.3'].includes(x.kode));
const pes=t=>`[${t.kode}] ${t.nama} berkaitan dengan mual ditandai dengan asupan 13%`;
test('frequency descending; equal frequency newest append first; counts never returned',()=>{
 const r=rankPES(terms,[pes(terms[0]),pes(terms[1]),pes(terms[0]),pes(terms[2])]);
 assert.deepEqual(r.problems.map(x=>x.kode),['NI-1.1','NI-1.3','NI-1.2']);
 for(const p of r.problems)assert.deepEqual(Object.keys(p),['kode','nama']);
 assert.doesNotMatch(JSON.stringify(r),/13%|recency|"count"/);
});
test('manual unknown and conflicting legacy code ignored; historical mixed text not returned',()=>{
 const r=rankPES(terms,['[NI-1.1] Wrong title berkaitan dengan NAME ditandai dengan 1000', 'Private diagnosis berkaitan dengan NAME',pes(terms[1])]);
 assert.deepEqual(r.problems.map(x=>x.kode),['NI-1.2']);assert.doesNotMatch(JSON.stringify(r),/NAME|1000|Wrong title/);
});
test('old five-field draft accepts over 20/30 diagnoses without changing order',()=>{
 const diagnoses=Array.from({length:120},(_,i)=>['P'+i,'berkaitan dengan','E','ditandai dengan','S']);
 assert.deepEqual(normalizeDraft({fields:{},diagnoses}).diagnoses,diagnoses);
 assert.throws(()=>normalizeDraft({fields:{},diagnoses:Array(20).fill(Array(5).fill('界'.repeat(2000)))}),/Draf terlalu besar/);
});
function fake(){const m=new Map(),s={get:async k=>m.get(k),put:async(k,v)=>m.set(k,v),transaction:async f=>f(s)};return s;}
test('favorites and shared templates accept canonical references, reject personal data and unauthorized writes',async()=>{
 const s=fake(),actor={uid:'test',kind:'shared',action:'add',code:'NI-1.2',etiology:'Penurunan nafsu makan',indicator:'Perubahan berat badan'};
 await assert.rejects(pesPreferences(s,actor),{status:403});
 const result=await pesPreferences(s,{...actor,admin:true});assert.equal(result.items.length,1);
 assert.equal((await pesPreferences(s,{...actor,admin:true})).items.length,1);
 await assert.rejects(pesPreferences(s,{...actor,admin:true,etiology:'Nama pasien 123'}),{status:400});
 await assert.rejects(pesPreferences(s,{...actor,admin:true,readOnly:true}),{status:403});
 assert.equal((await pesPreferences(s,{...actor,action:'list'})).items.length,1);
 assert.equal((await pesPreferences(s,{...actor,action:'remove',admin:true})).items.length,0);
 const personal={uid:'test',kind:'personal',action:'add',code:'NI-1.2'};
 assert.equal((await pesPreferences(s,personal)).items.length,1);
 await assert.rejects(pesPreferences(s,{...personal,code:'RM123'}),{status:400});
});
test('optional evaluation is saved in new draft row without requiring changes to older drafts',()=>{
 const old=['P','berkaitan dengan','E','ditandai dengan','S'],next=[...old,'Membaik'];
 assert.deepEqual(normalizeDraft({fields:{},diagnoses:[old,next]}).diagnoses,[old,next]);
 assert.throws(()=>normalizeDraft({fields:{},diagnoses:[[...old,'invalid']]}),/Status evaluasi/);
 const r=rankPES(terms,[pes(terms[1])+' [Evaluasi: Membaik]']);
 assert.equal(r.problems[0].kode,'NI-1.2');
});
import {makeWorker} from '../src/worker.js';
test('preferences route isolates users and overrides spoofed roles, denies unauthorized and readonly writes',async()=>{
 const origin='https://example.test',calls=[];
 let identity={uid:'real-A',p:{active:true,role:'user',accessAsuhan:true}};
 const handler=makeWorker({read:async()=> 'token',verify:async()=>identity,sessionControl:async()=>({remember:true,deadline:Math.floor(Date.now()/1000)+3600})});
 const env={APP_ORIGIN:origin,INSTALASI_WRITE_LOCK:{idFromName:n=>n,get:id=>({fetch:async(url,options)=>{calls.push({id,body:JSON.parse(options.body)});return new Response(JSON.stringify({success:true,items:[]}),{headers:{'Content-Type':'application/json'}});}})}};
 const req=b=>handler(new Request(origin+'/api/instalasi/pes-preferences',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(b)}),env);
 assert.equal((await req({kind:'personal',action:'add',code:'NI-1.2',uid:'other',admin:true})).status,200);
 assert.equal(calls[0].id,'adult-pes-favorites:real-A');assert.equal(calls[0].body.uid,'real-A');assert.equal(calls[0].body.admin,false);
 assert.equal((await req({kind:'shared',action:'add',admin:true})).status,403);
 identity={uid:'real-A',p:{active:true,role:'admin',accessAsuhan:true,readOnlyAsuhan:true}};
 assert.equal((await req({kind:'shared',action:'remove',readOnly:false})).status,403);
 assert.equal((await req({kind:'shared',action:'list'})).status,200);
 identity={uid:'real-B',p:{active:true,role:'admin',accessAsuhan:false}};
 assert.equal((await req({kind:'shared',action:'list'})).status,403);
 assert.equal(calls.length,2);
});
import {readFileSync} from 'node:fs';
test('adult UI provides independent priority, evaluation, manual input and separate reference panels',()=>{
 const html=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
 assert.match(html,/data-ui-click="add-adult"/);
 assert.match(html,/movePES\(btn,up\)/);
 assert.match(html,/diagnosis-evaluation/);
 assert.match(html,/pesRefSearch/);
 assert.match(html,/pesTemplateAdd/);
 assert.match(html,/loadRiwayatDewasa\(\);loadReferensiPES\(snapshot\.child\?'anak':'dewasa'\)/);
 assert.doesNotMatch(html,/commonEtiologyList|commonSignList/);
});
