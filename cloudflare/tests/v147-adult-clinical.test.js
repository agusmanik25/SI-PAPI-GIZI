import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {normalizeDraft,draftRequest} from '../src/instalasi/extended.js';
import {renderPage} from '../src/instalasi/ui.js';
const source=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
const script=source.slice(source.indexOf('  // Structured clinical entry'),source.indexOf("  document.querySelectorAll('[data-lab-label] input').forEach"));
function harness({labs=[],symptoms=[],vitals=[],bioNote='',physicalNote=''}={}){
 const rows=labs.map(([label,unit,value,min,max])=>{
  const inputs={value:{value},min:{value:min},max:{value:max}},output={dataset:{},textContent:''};
  return {dataset:{labLabel:label,labUnit:unit},querySelector:s=>s==='output'?output:inputs[s.slice(10,-1)],output};
 });
 const fields={biokimiaDewasa:{value:bioNote},fisikKlinisDewasa:{value:physicalNote},
  symMual:{type:'checkbox',checked:false,value:'on'},labHbValue:{type:'number',value:''}};
 const document={querySelectorAll:s=>s==='[data-lab-label]'?rows:s==='[data-symptom]'?symptoms:s==='[data-vital]'?vitals:[],getElementById:id=>fields[id]};
 const c=vm.createContext({document,refreshLabCompletion:()=>{}});
 vm.runInContext(script+';globalThis.api={compareLab,clinicalSummaries,refreshLabStatuses,draftFieldValue,restoreDraftField,clinicalDietSummary};',c);
 return {...c.api,rows,fields};
}
const plain=o=>JSON.parse(JSON.stringify(o));
test('adult clinical comparison uses only the entered reference; zero, empty, inclusive and one-sided bounds are distinct',()=>{
 const {compareLab:c}=harness();
 const cases=[
  [['','',''],'empty','Belum diisi'],
  [['0','',''],'missing','Rujukan belum diisi'],
  [['0','0','1'],'within','Dalam rentang rujukan'],
  [['2.0','2','3'],'within','Dalam rentang rujukan'],
  [['3','2','3.00'],'within','Dalam rentang rujukan'],
  [['1.99','2','3'],'outside','Rendah (di bawah rujukan)'],
  [['3.01','2','3'],'outside','Tinggi (di atas rujukan)'],
  [['2','','3'],'within','Sesuai batas rujukan yang diisi'],
  [['2','3',''],'outside','Rendah (di bawah rujukan)'],
  [['2','','1'],'outside','Tinggi (di atas rujukan)'],
  [['0.100000000000000001','0.1','0.1'],'outside','Tinggi (di atas rujukan)'],
  [['1','2','1'],'invalid','Min. melebihi maks. rujukan'],
  [['','0','1'],'invalid','Hasil belum diisi'],
  [['-1','',''],'invalid','Angka tidak valid'],
  [['1e999','',''],'invalid','Angka tidak valid'],
  [['NaN','',''],'invalid','Angka tidak valid']
 ];
 for(const [input,state,label] of cases)assert.deepEqual(plain(c(...input)),{state,label},input.join('/'));
});
test('adult clinical summaries preserve measured units, reference, status, selected symptoms, vitals and free-text notes',()=>{
 const h=harness({labs:[['Uji A','g/dL','2','2','3'],['Uji B','mg/dL','0','',''],['Uji C','mg/dL','','','']],
  symptoms:[{checked:true,dataset:{symptom:'Mual'}},{checked:false,dataset:{symptom:'Diare'}}],
  vitals:[{value:'120/80',type:'text',dataset:{vital:'Tekanan darah',unit:'mmHg'}},{value:'0',type:'number',dataset:{vital:'Nadi',unit:'x/menit'}},{value:'',type:'number',dataset:{vital:'Respirasi',unit:'x/menit'}}],
  bioNote:'Catatan uji',physicalNote:'Catatan fisik uji'});
 h.refreshLabStatuses();assert.equal(h.rows[0].output.dataset.state,'within');assert.equal(h.rows[1].output.dataset.state,'missing');
 const result=plain(h.clinicalSummaries());
 assert.equal(result.biokimia,'Uji A: 2 g/dL (rujukan 2–3; Dalam rentang rujukan) | Uji B: 0 mg/dL (rujukan belum diisi; Rujukan belum diisi) | Catatan: Catatan uji');
 assert.equal(result.fisikKlinis,'Gejala tercatat: Mual | Tekanan darah: 120/80 mmHg | Nadi: 0 x/menit | Catatan: Catatan fisik uji');
 assert.deepEqual(plain(harness().clinicalSummaries()),{biokimia:'',fisikKlinis:''});
 assert.deepEqual(plain(harness({bioNote:'catatan lama',physicalNote:'klinis lama'}).clinicalSummaries()),{biokimia:'catatan lama',fisikKlinis:'klinis lama'});
 assert.throws(()=>harness({labs:[['Uji','g/dL','2','5','1']]}).clinicalSummaries(),/Min. melebihi maks/);
 assert.throws(()=>harness({labs:[['Uji','g/dL','','1','2']]}).clinicalSummaries(),/Hasil belum diisi/);
 assert.throws(()=>harness({labs:[['Uji','g/dL','1','','']],bioNote:'x'.repeat(2000)}).clinicalSummaries(),/2.000 karakter/);
});
test('adult clinical draft uses exact values and checkbox state, whitelist, old notes and 24-hour draft compatibility',async()=>{
 const h=harness();
 h.restoreDraftField('symMual','1');assert.equal(h.draftFieldValue('symMual'),'1');
 h.restoreDraftField('symMual',undefined);assert.equal(h.draftFieldValue('symMual'),'');
 h.restoreDraftField('labHbValue','0.50');assert.equal(h.draftFieldValue('labHbValue'),'0.50');
 const ids=[...source.matchAll(/id="([^"]+)" data-clinical-draft/g)].map(m=>m[1]);
 assert.equal(ids.length,31);assert.equal(new Set(ids).size,31);
 const values=Object.fromEntries(ids.map(k=>[k,k==='labRefRevision'?'builtin':k.startsWith('sym')?'1':k==='vitalTekanan'?'120/80':'0.5']));
 const draft={fields:{...values,biokimiaDewasa:'Catatan lama',fisikKlinisDewasa:'Fisik lama'},diagnoses:[]};
 const result=normalizeDraft(draft);
 for(const id of ids)assert.equal(result.fields[id],values[id],id);
 assert.equal(normalizeDraft({fields:{biokimiaDewasa:'lama'},diagnoses:[]}).fields.biokimiaDewasa,'lama');
 assert.throws(()=>normalizeDraft({fields:{symMual:'yes'},diagnoses:[]}),{status:400});
 assert.throws(()=>normalizeDraft({fields:{labHbValue:'-1'},diagnoses:[]}),{status:400});
 assert.throws(()=>normalizeDraft({fields:{labHbValue:'1e-999'},diagnoses:[]}),{status:400});
 assert.throws(()=>normalizeDraft({fields:{vitalTekanan:'x'.repeat(41)},diagnoses:[]}),{status:400});
 assert.throws(()=>normalizeDraft({fields:{labUnknownValue:'1'},diagnoses:[]}),{status:400});
 const store=new Map();let alarm;const storage={get:async k=>store.get(k),put:async(k,v)=>store.set(k,v),setAlarm:async v=>alarm=v};
 const now=1000000000000;
 const saved=await draftRequest(storage,{uid:'u1',action:'save',draft,expectedVersion:''},now);
 assert.equal(alarm,now+86400000);
 const got=await draftRequest(storage,{uid:'u1',action:'get'},now);
 assert.equal(got.version,saved.version);assert.equal(got.draft.fields.labHbValue,'0.5');assert.equal(got.draft.fields.symMual,'1');
 await assert.rejects(draftRequest(storage,{uid:'u2',action:'get'},now),{status:403});
});
test('adult clinical UI exposes six optional results, eight symptoms and four vitals; connects save, restore, history and print without new API',()=>{
 const html=renderPage('asuhan',{asuhan:true,uid:'u',name:'Demo'},'nonce-test');
 assert.equal((html.match(/data-lab-label="/g)||[]).length,6);
 assert.equal((html.match(/data-symptom="/g)||[]).length,8);
 assert.equal((html.match(/data-vital="/g)||[]).length,4);
 for(const m of html.matchAll(/<input [^>]*data-clinical-draft[^>]*>/g))assert.doesNotMatch(m[0],/\brequired\b|\svalue="/);
 assert.match(html,/\.adult-symptom-option\{background:#29474b;border-color:#58747b;color:#e5f1f0\}/);
 assert.match(html,/clinical=clinicalSummaries\(\)/);
 assert.match(html,/\.\.\.clinical,/);
 assert.match(html,/\.reset\(\);document\.getElementById\('nutrisionisDewasa'\)\.value=recorderName;refreshLabStatuses\(\)/);
 assert.match(html,/restoreDraftField\(id,existing\.draft\.fields\[id\]\);\}refreshLabStatuses\(\);showExtraLabs\(\);renderMacroPreview\(\)/);
 assert.match(html,/i\.biokimia\?\?'',i\.fisikKlinis\?\?''/);
 assert.match(html,/'Biokimia',r\.biokimia/);
 assert.match(html,/downloadXlsx\('SI-PAPI-Riwayat-ADIME',\[\[\.\.\.historyHeaders,\.\.\.estimateHeaders\],\.\.\.filteredAdult\.map\(i=>\[\.\.\.historyRow\(i\),\.\.\.estimateValues\(i\.estimasi\)\]\)\],\{filePeriod\}/);
});

test('adult form shows verified recorder as readonly, never submits or restores it from draft, and keeps it after reset',()=>{
 const html=renderPage('asuhan',{asuhan:true,uid:'u',name:'Demo'},'nonce-test');
 assert.match(html,/<input [^>]*id="nutrisionisDewasa" type="text" readonly/);
 assert.doesNotMatch(html,/<select [^>]*id="nutrisionisDewasa"/);
 assert.match(html,/recorderName=typeof res\.pencatat==='string'/);
 assert.match(html,/recorder\.value=recorderName;recorder\.defaultValue=recorderName/);
 const fields=html.match(/const draftFields=\[([^\n]*)\]/)[1];
 assert.doesNotMatch(fields,/nutrisionisDewasa/);
 assert.doesNotMatch(html,/nutrisionis:\s*document\.getElementById\('nutrisionisDewasa'\)/);
 assert.match(html,/\.reset\(\);document\.getElementById\('nutrisionisDewasa'\)\.value=recorderName/);
});

test('PAGT supplementary assessment is optional, preserves old notes and uses existing bounded summaries',()=>{
 const h=harness({physicalNote:'catatan lama'});h.fields.pagtScreening={value:'UJI skrining'};h.fields.pagtFollow={value:'UJI tindak lanjut'};h.fields.dietDewasa={value:'catatan diet lama'};
 for(const id of ['pagtGoals','pagtRoute','pagtEducation','pagtMonitoring'])h.fields[id]={value:''};
 assert.match(h.clinicalSummaries().fisikKlinis,/catatan lama.*UJI skrining/);
 assert.equal(h.clinicalDietSummary(),'catatan diet lama | Evaluasi asuhan sebelumnya / tindak lanjut: UJI tindak lanjut');
 assert.equal(normalizeDraft({fields:{pagtFollow:'UJI tindak lanjut'},diagnoses:[]}).fields.pagtFollow,'UJI tindak lanjut');
 assert.throws(()=>normalizeDraft({fields:{pagtFollow:'x'.repeat(351)},diagnoses:[]}),{status:400});
 h.fields.dietDewasa.value='x'.repeat(2000);assert.throws(()=>h.clinicalDietSummary(),/2.000 karakter/);
});
