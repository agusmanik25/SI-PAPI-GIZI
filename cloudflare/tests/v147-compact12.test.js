import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,runInNewContext} from 'node:vm';
import {cmsEnabled,cmsLinks} from '../src/cms-foundation.js';
import {makeWorker} from '../src/worker.js';
import {renderPage} from '../src/instalasi/ui.js';
const origin='https://si-papi-gizi-staging.agusmanik25.workers.dev';
const env={APP_ORIGIN:origin,FIREBASE_PROJECT_ID:'si-papi-gizi-staging',CMS_FOUNDATION_ENABLED:'true'};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('CMS flag fail closed: staging exact identity, explicitly enabled, no production host',()=>{
 assert.ok(cmsEnabled(env));for(const bad of [{...env,CMS_FOUNDATION_ENABLED:undefined},{...env,CMS_FOUNDATION_ENABLED:'false'},{...env,FIREBASE_PROJECT_ID:'si-papigizi'},{...env,APP_ORIGIN:'https://si-papigizi.web.id'}])assert.equal(cmsEnabled(bad),false);
});
test('CMS verifies existing active admin session and view; legacy route cannot bypass flag',async()=>{
 let p={active:true,role:'admin',name:'Synthetic'};
 const worker=makeWorker({read:async()=> 'test',verify:async()=>({uid:'synthetic',p}),sessionControl:async()=>({})});
 const call=(path,e=env)=>worker(new Request(origin+path),e);
 const r=await call('/cms');assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.match(r.headers.get('Content-Security-Policy'),/script-src 'nonce-/);
 const h=await r.text();assert.match(h,/Pengguna &amp; Hak Akses/);assert.doesNotMatch(h,/page=lab_admin|page=antropometri_admin|\/apps\/mealplan/);
 assert.match(h,/name="sipapi-view" content="cms"/);for(const m of h.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){assert.match(m[1],/nonce=/);new Script(m[2]);}
 assert.equal((await call('/api/session?view=cms')).status,200);
 assert.equal((await call('/cms',{...env,CMS_FOUNDATION_ENABLED:'false'})).status,404);
 assert.equal((await call('/apps/instalasi?page=cms')).status,303); // admin without module scope
 p={...p,accessAsuhan:true};assert.equal((await call('/apps/instalasi?page=cms')).status,404);
 p={...p,role:'user'};assert.equal((await call('/cms')).status,403);assert.equal((await call('/api/session?view=cms')).status,403);
 p={...p,role:'admin',active:false};assert.equal((await call('/cms')).status,403);
});
test('CMS shortcuts use scope, no implicit Meal Plan rights, no disabled menu controls',()=>{
 const a={admin:true,cmsFoundation:true,asuhan:true,readOnlyAsuhan:true};const urls=cmsLinks(a).map(x=>x[1]);
 assert.ok(urls.includes('/apps/instalasi?page=lab_admin'));assert.ok(!urls.includes('/apps/instalasi?page=kebutuhan_admin'));assert.ok(!urls.includes('/apps/mealplan'));
 assert.deepEqual(cmsLinks({...a,admin:false}),[]);assert.deepEqual(cmsLinks({...a,cmsFoundation:false}),[]);
 const h=renderPage('asuhan',{...a,uid:'x'},'nonce');assert.match(h,/href="\/cms"/);
});
test('Unified ADIME uses same renderer for actual staging child records',()=>{
 const s=read('web/instalasi/IndexAsuhan.html');
 assert.match(s,/renderUnifiedAdime\(document.getElementById\('adultUnifiedPreview'\),saved,null/);
 assert.match(s,/renderUnifiedAdime\(E\('adultUnifiedHistory'\),r,/);
 assert.match(s,/function adultReport\(r,plan=null,mode='stored'\)[\s\S]*?renderUnifiedAdime\(el,r,plan,mode\)/);
 assert.match(s,/font-family:Arial,Helvetica,sans-serif!important;color:#000!important;background:#fff!important/);
 assert.match(s,/<th>Tanggal<\/th><th>No\. RM<\/th><th>Pasien<\/th><th>Ruangan<\/th><th>Aksi<\/th>/);
 assert.match(s,/filteredAdult\.map\(i=>\[\.\.\.historyRow\(i\),\.\.\.estimateValues\(i\.estimasi\)\]\)/);
 assert.doesNotMatch(s,/childExampleRecord|showChildFixture/);
 assert.match(s,/DATA FIKTIF STAGING • BUKAN REKAM KLINIS/);
 assert.match(s,/\.previewAsuhanPediatrik\(formData\)/);assert.match(s,/\.saveAsuhanPediatrik\(snapshot.formData\)/);
 assert.match(s,/SIPAPI_ADIME_REKAP\.rekapSheets\(rows\)/);

});

test('Compact History filters stored child and adult rows, preserving leading zero and export set',()=>{
 const s=read('web/instalasi/IndexAsuhan.html');
 const code=s.slice(s.indexOf('  function renderRiwayatDewasaUI()'),s.indexOf("  for(const id of ['searchRM','historyGroup'"));
 function node(){return {textContent:'',dataset:{},children:[],append(...x){this.children.push(...x);},replaceChildren(){this.children=[];},addEventListener(){},insertCell(){const n=node();this.cells.push(n);return n;}};}
 const tb={rows:[],replaceChildren(){this.rows=[]},insertRow(){const n=node();n.cells=[];this.rows.push(n);return n;}};
 const nodes={tbodyRiwayatDewasa:tb,adultExcel:{},adultSummary:{},filterBulanDewasa:{value:'ALL'},searchRM:{value:''},historyGroup:{value:'all'},histRoom:{value:''},histStaff:{value:''},histFrom:{value:''},histTo:{value:''},showChildFixture:{checked:false}};
 const r={tglAssesment:'2026-12-20',noRM:'000123',nama:'ADULT',ruangan:'Uji',nutrisionis:'N',estimasi:{usia:35}};
 const child={kelompok:'anak',usiaBulan:48,tglAssesment:'2026-12-21',noRM:'UAT-ANAK-0001',nama:'ANAK FIKTIF',ruangan:'Uji',nutrisionis:'N'};
 const ctx={E:id=>nodes[id],document:{createElement:node},rawRiwayatDewasa:[r,child],historyReady:true,historyLoading:false,filteredAdult:[],readOnlyAdult:true,location:{hostname:'si-papi-gizi-staging.agusmanik25.workers.dev'},childExampleRecord:()=>child,getYearMonthKey:d=>d.slice(0,7)};
 runInNewContext(code,ctx);ctx.renderRiwayatDewasaUI();
 assert.equal(tb.rows.length,2);assert.equal(tb.rows[1].cells[1].textContent,'000123');assert.equal(tb.rows[0].cells.length,5);
 assert.equal(ctx.filteredAdult.length,2);assert.equal(tb.rows[0].cells[1].textContent,child.noRM);
 nodes.historyGroup.value='child';ctx.renderRiwayatDewasaUI();assert.equal(tb.rows.length,1);assert.equal(ctx.filteredAdult.length,1);assert.equal(nodes.adultExcel.disabled,false);
 nodes.historyGroup.value='adult';ctx.renderRiwayatDewasaUI();assert.equal(ctx.filteredAdult[0].noRM,'000123');
 nodes.historyGroup.value='all';nodes.searchRM.value='000123';ctx.renderRiwayatDewasaUI();assert.equal(ctx.filteredAdult[0].noRM,'000123');
});
