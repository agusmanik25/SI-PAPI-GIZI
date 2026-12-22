import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {normalizeLabDefinition,labCatalog,normalizeLabDraft} from '../src/instalasi/lab-catalog.js';
import {normalizeDraft} from '../src/instalasi/extended.js';
import {selectWeightBasis} from '../src/instalasi/weight-basis.js';
import {normalizeGroup,handleMealplan} from '../src/mealplan/api.js';
import {makeWorker} from '../src/worker.js';
import {renderPage} from '../src/instalasi/ui.js';
import {canViewInstalasi} from '../src/instalasi/routes.js';
import {DatabaseSync} from 'node:sqlite';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const def={name:'Pemeriksaan sintetis',unit:'unit',min:'1',max:'2',source:'Rujukan uji internal'};
const actor={uid:'u',asuhan:true,admin:false};
function storage(){let m=new Map();const s={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),transaction:async f=>f(s)};return s;}
test('additional laboratory definitions: exact source required, no results or patient fields, numeric bounds and no overwriting',async()=>{
 for(const v of [{...def,result:'1'},{...def,min:'3'},{...def,source:''},{...def,min:'NaN'},{...def,unit:''}])assert.throws(()=>normalizeLabDefinition(v),{status:400});
 const s=storage(),call=b=>labCatalog(s,{actor,kind:'personal',...b});
 const a=await call({action:'add',expected:'',definition:def,favorite:true});assert.equal(a.items[0].favorite,true);
 await assert.rejects(call({action:'add',expected:'',definition:{...def,name:'Other'}}),{status:409});
 await assert.rejects(call({action:'add',expected:a.revision,definition:{...def,name:'  PEMERIKSAAN SINTETIS '}}),{status:409});
 const a2=await call({action:'list'});assert.deepEqual(a,a2);
 const removed=await call({action:'remove',id:a.items[0].id,expected:a.revision});assert.equal(removed.items.length,0);
});
test('lab master shared writes and Excel imports are role gated, versioned and all-or-none',async()=>{
 const s=storage(),request={kind:'shared',action:'import',expected:'',definitions:[def],confirm:'SETUJUI DEFINISI'};
 await assert.rejects(labCatalog(s,{...request,actor}),{status:403});
 await assert.rejects(labCatalog(s,{...request,actor:{...actor,admin:true,readOnly:true}}),{status:403});
 await assert.rejects(labCatalog(s,{...request,actor:{...actor,admin:true},definitions:[def,def]}),{status:409});
 assert.equal((await labCatalog(s,{kind:'shared',action:'list',actor})).items.length,0);
 const r=await labCatalog(s,{...request,actor:{...actor,admin:true}});assert.equal(r.items.length,1);
 assert.equal((await labCatalog(storage(),{kind:'personal',action:'list',actor:{...actor,uid:'v'}})).items.length,0);
});
test('lab Worker route uses UID-specific object and server-derived role, denies scope and read-only, no NCP access granted',async()=>{
 const origin='https://example.invalid';let who={uid:'u',p:{active:true,role:'user',accessAsuhan:true}},object,forward;
 const w=makeWorker({read:async()=> 'test',verify:async()=>who,sessionControl:async()=>({})});
 const env={APP_ORIGIN:origin,INSTALASI_WRITE_LOCK:{idFromName:id=>(object=id),get:()=>({fetch:async(_url,o)=>{forward=JSON.parse(o.body);return Response.json({ok:true})}})}};
 const req=b=>w(new Request(origin+'/api/instalasi/lab-catalog',{method:'POST',headers:{origin,'Content-Type':'application/json',Cookie:'x=1'},body:JSON.stringify(b)}),env);
 assert.equal((await req({kind:'personal',action:'list',actor:{uid:'other',admin:true}})).status,200);assert.equal(object,'adult-lab-catalog:u');assert.equal(forward.actor.uid,'u');assert.equal(forward.actor.admin,false);
 who={...who,uid:'v'};await req({kind:'personal',action:'list'});assert.equal(object,'adult-lab-catalog:v');
 assert.equal((await req({kind:'shared',action:'add'})).status,403);who.p.readOnlyAsuhan=true;assert.equal((await req({kind:'personal',action:'add'})).status,403);
 who.p.accessAsuhan=false;who.p.accessNcp=true;assert.equal((await req({kind:'shared',action:'list'})).status,403);
});
test('per-assessment custom laboratory results belong only to personal draft, bounded, old drafts still valid',()=>{
 const rows=[{definition:def,value:'0',confirmed:true}];const s=JSON.stringify(rows);assert.deepEqual(JSON.parse(normalizeLabDraft(s)),rows);
 assert.deepEqual(JSON.parse(normalizeDraft({fields:{customLabDraft:s},diagnoses:[]}).fields.customLabDraft),rows);
 assert.ok(!Object.hasOwn(normalizeDraft({fields:{},diagnoses:[]}).fields,'customLabDraft'));
 assert.throws(()=>normalizeLabDraft(JSON.stringify([{...rows[0],value:'-1'}])),{status:400});
 assert.throws(()=>normalizeLabDraft(JSON.stringify(Array(21).fill(rows[0]))),{status:400});
 const html=read('web/instalasi/IndexAsuhan.html');assert.match(html,/customLabSummaries\(\)/);assert.match(html,/restoreCustomLabs\(v\).*r\.value,false/);assert.match(html,/readCustomLabs\(\)/);
});
test('AdjBW calculation requires explicit finite factor and actual input; old weight calculation remains separate',()=>{
 assert.equal(selectWeightBasis(100,60,'actual'),100);assert.equal(selectWeightBasis(100,60,'bbi'),60);assert.equal(selectWeightBasis(100,60,'adjusted',.25),70);
 for(const c of [undefined,NaN,-.1,1.01,'0.25'])assert.throws(()=>selectWeightBasis(100,60,'adjusted',c));
 assert.throws(()=>selectWeightBasis(100,null,'bbi'));assert.throws(()=>selectWeightBasis(0,60,'actual'));
 const source=read('web/instalasi/NutritionNeedsClient.html');assert.match(source,/basisConfirm/);assert.match(source,/adultAnthropometry\(i\)/);assert.match(source,/adultNutrition\(\{\.\.\.i,bb:weight/);
});
test('150 recipe ideas are not active records and standards preserve original food records',()=>{
 const h=read('assets/private/mealplan.html');const ideas=JSON.parse(h.match(/const recipeCandidates=(\[.*?\]);/s)[1]);
 assert.equal(ideas.length,150);assert.equal(ideas.filter(r=>r.origin==='Nusantara').length,110);assert.equal(new Set(ideas.map(x=>x.name)).size,150);
 assert.ok(ideas.every(x=>!Object.hasOwn(x,'yield')&&x.ingredients.length));
 const food={id:'old',code:'AP0001',grams:100,diet:'Makanan biasa'};assert.deepEqual(normalizeGroup('portionStandards',[food]),[food]);
 const recipe={id:'std',recipe:'r',grams:120,rawGrams:100,diet:'Makanan biasa',source:'SOP uji'};assert.deepEqual(normalizeGroup('portionStandards',[recipe]),[recipe]);
 assert.throws(()=>normalizeGroup('recipes',[{id:'r',name:'Uji',yield:100,portions:1.2,items:[]}]),{status:400});
});
test('recipe recall uses ACL and ingredient yield, missing nutrients remain null',async()=>{
 const sqlite=new DatabaseSync(':memory:');for(const file of ['01-schema.sql','02-seed.sql'])sqlite.exec(read('mealplan-data/'+file));
 const db={prepare(sql){let args=[];const st=sqlite.prepare(sql);const o={bind(...v){args=v;return o},async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}}};return o}};
 const env={MEALPLAN_BETA:'true',MEALPLAN_DB:db},who={uid:'u',p:{active:true,role:'user',accessAsuhan:true}};
 const r={id:'r',name:'Uji resep fiktif',yield:200,portions:2,items:[{kind:'food',code:'AP0001',grams:100}]};
 sqlite.prepare("INSERT OR REPLACE INTO mp147_state(scope,group_key,data,revision,actor,at) VALUES(?,?,?,?,?,?)").run('master','recipes',JSON.stringify([r]),'r','admin','now');
 const grant=perms=>sqlite.prepare("INSERT OR REPLACE INTO mp147_acl(uid,permissions,revision,actor,at) VALUES(?,?,?,?,?)").run('u',JSON.stringify(perms),'r','admin','now');
 grant(['module','foods']);const q={action:'recallSearch',query:'Uji resep fiktif',includeRecipes:true};assert.equal((await handleMealplan(env,who,q)).foods.length,0);
 grant(['module','foods','recipes']);const out=(await handleMealplan(env,who,q)).foods[0];assert.equal(out.values.energi_kkal,90);assert.equal(out.urt[0].grams,100);
});
test('Excel converter skips CONTOH, uses explicit DATA, maps formula versions and never activates',async()=>{
 const scripts=['ExcelRead','ExcelFormula'].map(n=>read('web/instalasi/'+n+'.html').trim().replace(/^<script>|<\/script>$/g,''));
 const ctx=vm.createContext({});
 // real data() parsing behavior, mock only XML workbook at row boundary
 vm.runInContext(scripts[0]+';globalThis.data=SIPAPI_EXCEL.data;',ctx);
 const headers=['Kode','Nilai'];const rows=[[],[],[],[],[],['','Jenis baris',...headers],['','CONTOH','A','1'],['','DATA','B','0']];
 const got=await ctx.data({rows:async()=>rows},'Uji',headers);assert.deepEqual(JSON.parse(JSON.stringify(got)),[['B','0']]);
 await assert.rejects(ctx.data({rows:async()=>[...rows,['','X','C','4']]},'Uji',headers));
 const ctx2=vm.createContext({SIPAPI_EXCEL:{workbook:async()=>({}),data:async(b,n)=>n==='Rumus Kebutuhan'?[['x','Formula fiktif','BB*2','BB aktual','kkal/hari','Uji','Uji','']]:[['x','u1','70','170','40','Laki-laki','140','Uji'],['x','u2','60','160','30','Perempuan','120','Uji']]}});
 vm.runInContext(scripts[1]+';globalThis.parse=SIPAPI_FORMULA_EXCEL.nutrition',ctx2);const result=await ctx2.parse({});
 assert.equal(result[0].formula.tests.length,2);assert.equal(result[0].formula.tests[0].jk,'Laki - Laki');assert.equal(result[0].previousId,'');
});

test('lab administration is only shown in admin Asuhan, while adult form keeps selecting existing definitions and results',()=>{
 const adult=renderPage('asuhan',{asuhan:true,uid:'u',name:'Demo'},'nonce-test');
 assert.match(adult,/<input id="customLabQuery" type="search"/);
 assert.match(adult,/id="adultAddLab"/);assert.match(adult,/id="customLabManual"/);assert.match(adult,/id="customLabRows"/);
 assert.doesNotMatch(adult,/id="customLabExport"|id="customLabImport"|id="newLabName"|Definisi pemeriksaan baru|Hapus definisi/);
 assert.match(adult,/payload=\{action:'list'\}/);assert.match(adult,/body:JSON.stringify\(\{kind,\.\.\.payload\}\)/);
 assert.match(adult,/restoreCustomLabs\(v\).*r\.value,false/);assert.match(adult,/customLabSummaries\(\)/);
 assert.equal(canViewInstalasi('admin',{asuhan:true,admin:false}),false);
 assert.equal(canViewInstalasi('lab_admin',{asuhan:true,admin:false}),false);
 assert.equal(canViewInstalasi('lab_admin',{asuhan:true,admin:true}),true);
 assert.equal(canViewInstalasi('lab_admin',{asuhan:false,suhu:true,admin:true}),false);
 assert.doesNotMatch(renderPage('admin',{asuhan:true,admin:true,uid:'u'},'nonce-test'),/id="labMasterPanel"/);
 const admin=renderPage('lab_admin',{asuhan:true,admin:true,uid:'u'},'nonce-test');
 for(const id of ['labMasterPanel','labMasterForm','labMasterImport','labMasterExport','labMasterRows'])assert.ok(admin.includes('id="'+id+'"'),id);
 assert.doesNotMatch(renderPage('admin',{suhu:true,admin:true,uid:'u'},'nonce-test'),/id="labMasterPanel"/);
 assert.match(admin,/meta\[name="sipapi-readonly-asuhan"\]/);assert.match(admin,/if\(labReadOnly\(\)\|\|labBusy\|\|!labLoaded\|\|!confirm\(message\)\)return false/);
 assert.match(admin,/expected:labLists\[kind\]\.revision/);
});
test('adult custom lab autocomplete loads active personal/shared favorites in order and filters typed names',()=>{
 const src=read('web/instalasi/IndexAsuhan.html');
 const code=src.slice(src.indexOf('  function drawCustomLabMatches(){'),src.indexOf('  function addCustomLab('));
 class Node{constructor(tag){this.tag=tag;this.children=[];this.value='';}append(...v){this.children.push(...v);}replaceChildren(...v){this.children=v;}}
 const el=new Node('div'),query={value:''},calls=[];
 const context=vm.createContext({cl:id=>id==='customLabMatches'?el:query,customLabLoaded:true,customLabCatalogs:{personal:{items:[{id:'p1',name:'Zeta',unit:'u',favorite:false},{id:'p2',name:'Alfa',unit:'u',favorite:true},{id:'p3',name:'Nonaktif',unit:'u',active:false}]},shared:{items:[{id:'s1',name:'Alpha',unit:'u'}]}},clButton:(label,fn)=>({label,fn}),document:{createElement:t=>new Node(t),querySelectorAll:()=>[]},refreshCustomLabButtons:()=>calls.push('refresh')});
 vm.runInContext(code,context);context.drawCustomLabMatches();
 assert.deepEqual(el.children.map(x=>x.label),['★ Alfa (u) · Pribadi','Zeta (u) · Pribadi','Alpha (u) · Bersama']);assert.deepEqual(calls,['refresh']);
 query.value='alpha';context.drawCustomLabMatches();assert.deepEqual(el.children.map(x=>x.label),['Alpha (u) · Bersama']);
 context.customLabLoaded=false;context.drawCustomLabMatches();assert.equal(el.children[0].tag,'p');
});
