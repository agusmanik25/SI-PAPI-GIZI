import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {rankIntervention} from '../src/instalasi/intervention-suggestions.js';
import {renderPage} from '../src/instalasi/ui.js';
const source=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');

test('intervention references are ranked once per assessment and use only allowlisted fixed topics',()=>{
 const goal='Tujuan dan target intervensi: ';
 const a=goal+'asupan makanan asupan makanan 875 kkal: IDENTITAS_FIKTIF';
 const b=goal+'pemenuhan kebutuhan energi 1500';
 const r=rankIntervention([a,b,b,a,b]);
 assert.deepEqual(r.pagtGoals,['Pemenuhan kebutuhan energi dan zat gizi','Pemantauan asupan makanan']);
 assert.equal(r.pagtRoute.length,0);
 assert.doesNotMatch(JSON.stringify(r),/875|1500|IDENTITAS_FIKTIF/);
 assert.ok(Object.values(rankIntervention(['Catatan lama: pasien atas nama ANTROPOMETRI'])).every(x=>x.length===0));
});
test('intervention selection is explicit, editable, bounded and blocked for readonly/busy accounts',()=>{
 const start=source.indexOf('  function appendInterventionText(');
 const end=source.indexOf("  document.querySelectorAll('[data-pagt-suggestions]').forEach(el=>el.addEventListener",start);
 const fields={pagtGoals:{value:'Catatan saya',maxLength:350},pagtActionStatus:{textContent:''}};
 const context=vm.createContext({document:{getElementById:id=>fields[id]},readOnlyAdult:false,savingDewasa:false,draftBusy:false,invalidateAdultResult(){}});
 vm.runInContext(source.slice(start,end),context);
 assert.equal(context.appendInterventionText('pagtGoals','Pemantauan asupan makanan'),true);
 assert.equal(fields.pagtGoals.value,'Catatan saya; Pemantauan asupan makanan');
 assert.equal(context.appendInterventionText('pagtGoals','Pemantauan asupan makanan'),true);
 assert.equal(fields.pagtGoals.value,'Catatan saya; Pemantauan asupan makanan');
 assert.equal(context.appendInterventionText('pagtGoals','x'.repeat(350)),false);
 assert.equal(fields.pagtGoals.value,'Catatan saya; Pemantauan asupan makanan');
 for(const flag of ['readOnlyAdult','savingDewasa','draftBusy']){
   context[flag]=true;assert.equal(context.appendInterventionText('pagtGoals','Pemantauan berat badan'),false);context[flag]=false;
 }
});
test('adult monitoring has four responsive category rows and uses existing five draft fields and summary',()=>{
 const html=renderPage('asuhan',{asuhan:true,uid:'u',name:'Demo'},'nonce-test');
 for(const id of ['pagtGoals','pagtRoute','pagtEducation','pagtMonitoring','pagtFollow']){
   assert.match(html,new RegExp('id="'+id+'" data-pagt-draft'));
   assert.match(html,new RegExp('data-pagt-suggestions="'+id+'"'));
   assert.match(html,new RegExp('data-pagt-use="'+id+'"'));
 }
 for(const label of ['Antropometri','Biokimia','Fisik / Klinis','Asupan Gizi'])assert.ok(html.includes('data-pagt-category="'+label+'"'));
 assert.match(html,/Intervensi Gizi \(I\)/);assert.match(html,/Monitoring &amp; Evaluasi \(M-E\)/);
 assert.match(html,/\.pagt-grid\{display:grid/);
 assert.match(html,/dietSummary=clinicalDietSummary\(carePlan\)/);
 assert.match(html,/data-pagt-builder[^\n]*some\(el=>el.value.trim\(\)\)/);
 assert.doesNotMatch(html.match(/const draftFields=\[[^\n]+/)[0],/data-pagt-builder/);
});
