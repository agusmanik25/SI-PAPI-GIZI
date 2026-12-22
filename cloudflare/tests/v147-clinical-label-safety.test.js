import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {childAnthro} from '../src/pediatric-anthro.js';
import * as ped from '../src/pediatric-preview.js';
import {rekapSheets} from '../src/instalasi/adime-rekap.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const synthetic={age:{months:48,days:1461},sex:'M',kg:15,cm:100,measure:'TB',eligible:true};
const stageLabel=/^Data fiktif staging\./;
const clinicalLabel=/^Dokumentasi mode klinis\./;

test('WHO2006, WHO2007, ineligible and invalid-measure snapshots change wording only',()=>{
 for(const s of [synthetic,{...synthetic,age:{months:102,days:3111},kg:25,cm:125},{...synthetic,eligible:false},{...synthetic,measure:'PB'},{...synthetic,kg:0},{...synthetic,age:{months:216,days:6574}}]){
  const stage=childAnthro({...s,workflowMode:'uat'}),clinical=childAnthro({...s,workflowMode:'clinical'});
  assert.match(stage.note,stageLabel);
  assert.match(clinical.note,clinicalLabel);
  assert.doesNotMatch(clinical.note,/fiktif|staging/i);
  const a={...stage,note:undefined},b={...clinical,note:undefined};
  assert.deepEqual(a,b);
  assert.equal(stage.note.replace(stageLabel,''),clinical.note.replace(clinicalLabel,''));
  assert.deepEqual(childAnthro(s),stage); // legacy callers remain UAT
  assert.deepEqual(childAnthro({...s,workflowMode:'unknown'}),stage);
 }
});

test('actual browser preview uses exact host and server-rendered mode; children and no-result notices match mode',()=>{
 const code=read('web/instalasi/PediatricADIME.html').split('<script>')[1].split('</script>')[0];
 for(const [hostname,mode,label,enabled] of [
  ['si-papigizi.web.id','clinical',clinicalLabel,true],
  ['si-papi-gizi-staging.agusmanik25.workers.dev','uat',stageLabel,true],
  ['unknown.invalid','clinical',null,false],
  ['si-papigizi.web.id','uat',null,false]
 ]){
  const nodes=new Map(),classes=new Set();
  function el(id){if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:false,required:true,disabled:false,textContent:'',children:[],replaceChildren(){this.children=[];},append(...items){this.children.push(...items);},querySelectorAll:()=>[],classList:{contains:k=>classes.has(k),toggle(k,v){v?classes.add(k):classes.delete(k)}}});return nodes.get(id);}
  const window={SIPAPI_PEDIATRIC:ped,SIPAPI_CHILD_ANTHRO:{childAnthro}};
  const document={createElement:()=>({append(){},textContent:''}),getElementById:el,querySelector:q=>q.includes('sipapi-pediatric-mode')?{content:mode}:q.includes('sipapi-pediatric-adime')?{content:'true'}:el('adult-anthro-preview'),querySelectorAll:()=>[],addEventListener(){}};
  runInNewContext(code,{window,document,location:{hostname}});
  el('tglLahirDewasa').value='2022-12-17';el('tglAssesment').value='2026-12-17';
  el('jkDewasa').value='Laki - Laki';el('bbDewasa').value='15';el('tbDewasa').value='100';
  assert.equal(window.sipapiRefreshPediatricAdime(),enabled);
  if(!enabled)continue;
  assert.match(el('pediatricAnthroResult').children.at(-1).textContent,label);
  el('pediatricMeasure').value='TB';el('pediatricAnthroEligible').checked=true;
  window.sipapiRefreshPediatricAdime();
  const note=el('pediatricAnthroResult').children.at(-1).textContent;
  assert.match(note,label);
  assert.match(note,/WHO 2006/);
 }
});

test('Excel projection distinguishes clinical versus UAT and preserves legacy snapshot and note bytes',()=>{
 const base={assessmentId:'A-1',kelompok:'anak',noRM:'000042',tglAssesment:'2026-12-17',usia:4,usiaBulan:48,usiaHari:1461,bb:15,tb:100,measure:'TB'};
 const stage={...base,uat:true,pediatricEstimate:{method:'manual',anthro:childAnthro(synthetic)}};
 const clinical={...base,assessmentId:'A-2',workflowMode:'clinical',uat:false,pediatricEstimate:{method:'manual',workflowMode:'clinical',anthro:childAnthro({...synthetic,workflowMode:'clinical'})}};
 const original=JSON.stringify([stage,clinical]);
 const [head,a,b]=rekapSheets([stage,clinical])[0].rows;
 assert.equal(a[head.indexOf('Data UAT')],'Ya');
 assert.equal(b[head.indexOf('Data UAT')],'Tidak');
 assert.match(a[head.indexOf('Catatan acuan')],stageLabel);
 assert.match(b[head.indexOf('Catatan acuan')],clinicalLabel);
 assert.equal(JSON.stringify([stage,clinical]),original);
});

test('stored report and PDF rendering use snapshot wording and do not recalculate/relabel old UAT',()=>{
 const src=read('web/instalasi/IndexAsuhan.html');
 const body=src.slice(src.indexOf('  function splitStoredAdultCarePlan('),src.indexOf("  E('printAdult').addEventListener"));
 function node(){return {children:[],textContent:'',dataset:{},classList:{add(){}},replaceChildren(){this.children=[];},append(n){this.children.push(n);},insertRow(){const n=node();this.children.push(n);return n;}};}
 const ctx={document:{createElement:node},estimateFields:()=>[],showPrintPreview:()=>{}};
 runInNewContext(body,ctx);
 const flatten=n=>[n.textContent,...n.children.flatMap(flatten)].join('|');
 const row={kelompok:'anak',nama:'UJI',noRM:'000042',jk:'Laki - Laki',tglAssesment:'2026-12-17',usia:4,usiaBulan:48,usiaHari:1461,bb:15,tb:100,measure:'TB',diet:'Catatan sintetis',pediatricEstimate:{method:'manual',anthro:childAnthro({...synthetic,workflowMode:'clinical'})},workflowMode:'clinical',uat:false};
 const original=JSON.stringify(row);
 const el=node();
 ctx.renderUnifiedAdime(el,row,null,'stored');
 assert.match(flatten(el),/Dokumentasi mode klinis/);
 assert.match(flatten(el),/snapshot klinis/);
 assert.doesNotMatch(flatten(el),/fiktif staging|snapshot UAT/i);
 assert.equal(el.dataset.exportName,'SI-PAPI-ADIME-Anak');
 assert.equal(JSON.stringify(row),original);
 const legacy={...row,workflowMode:undefined,uat:true,pediatricEstimate:{method:'manual',anthro:childAnthro(synthetic)}};
 ctx.renderUnifiedAdime(el,legacy,null,'stored');
 assert.match(flatten(el),/DATA FIKTIF STAGING/);
 assert.match(flatten(el),/snapshot UAT/);
 assert.equal(el.dataset.exportName,'SI-PAPI-ADIME-Anak-UAT');
});
