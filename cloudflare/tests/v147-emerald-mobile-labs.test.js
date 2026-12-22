import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {renderPage,routes} from '../src/instalasi/ui.js';
import {normalizeLabDefinition,normalizeLabDraft,labCatalog} from '../src/instalasi/lab-catalog.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const form=read('web/instalasi/IndexAsuhan.html');
const part=(s,start,end)=>{const a=s.indexOf(start),b=s.indexOf(end,a);assert.ok(a>=0&&b>a);return s.slice(a,b);};
const defCode=part(form,'  function manualLabDefinition(d){','  function resetManualLab()');
const c=vm.createContext({defFields:['name','unit','min','max','source']});
vm.runInContext(defCode,c);
const plain=x=>JSON.parse(JSON.stringify(x));
test('manual definition client follows unchanged backend validation for decimal, absent ranges, limits and source',()=>{
 const cases=[
  {name:' Uji fiktif ',unit:'u',min:'0',max:'2.50',source:'Referensi uji'},
  {name:'Uji fiktif',unit:'u',min:'',max:'',source:''},
  {name:'Uji fiktif',unit:'u',min:'.5',max:'',source:'Referensi uji'},
  {name:'Uji fiktif',unit:'u',min:'',max:'0',source:'Referensi uji'}];
 for(const d of cases)assert.deepEqual(plain(c.manualLabDefinition(d)),normalizeLabDefinition(d));
 for(const d of [{...cases[0],source:''},{...cases[0],min:'3'},{...cases[0],max:'1e10'},{...cases[0],min:'-1'},{...cases[0],name:''},{...cases[0],unit:'x'.repeat(31)}]){
  assert.throws(()=>c.manualLabDefinition(d));assert.throws(()=>normalizeLabDefinition(d),{status:400});
 }
});
test('manual confirmation, optional master save, result and duplicate guard stay separate; draft retains old shape and reconfirms',()=>{
 const d={name:'Uji fiktif',unit:'u',min:'0',max:'1',source:'Sumber uji'};
 const old=[{definition:d,value:'0',confirmed:true}];
 assert.deepEqual(JSON.parse(normalizeLabDraft(JSON.stringify(old))),old);
 assert.match(form,/customLabApi\('personal',\{action:'add',expected:customLabCatalogs\.personal\.revision,definition\}\)/);
 assert.doesNotMatch(form,/customLabApi\('shared',\{action:'add'/);
 assert.match(form,/if\(clBlocked\(\)\|\|customLabMasterBusy\)return/);
 assert.match(form,/manualLabPersonal'\)\.checked&&customLabLoaded/);
 assert.match(form,/readCustomLabs\(\).*Tambahkan pemeriksaan manual ke asesmen/);
 assert.match(form,/restoreCustomLabs\(v\).*r\.value,false,true/);
 assert.match(form,/!restoring&&\[\.\.\.host\.children\]\.some/);
 assert.match(form,/host\.children\.length>=20/);
 assert.match(form,/check\.checked\?d\.min:''/);
 assert.match(form,/Hasil tetap di formulir\. Definisi pribadi belum tersimpan/);
 assert.doesNotMatch(form,/localStorage[^\n]*manualLab|sessionStorage[^\n]*manualLab/);
});
test('personal master rejects injected results and read-only writes; preserves existing records after conflicts',async()=>{
 const data=new Map(),storage={get:async k=>data.get(k),transaction:async f=>f({get:async k=>data.get(k),put:async(k,v)=>data.set(k,v)})};
 const actor={asuhan:true,uid:'fictional-qa',admin:false,readOnly:false};
 const definition={name:'Uji fiktif',unit:'u',min:'',max:'',source:''};
 const result=await labCatalog(storage,{actor,kind:'personal',action:'add',expected:'',definition});
 assert.equal(result.items.length,1);
 assert.ok(!('value' in result.items[0]));
 await assert.rejects(labCatalog(storage,{actor,kind:'personal',action:'add',expected:result.revision,definition:{...definition,value:'23'}}),{status:400});
 await assert.rejects(labCatalog(storage,{actor:{...actor,readOnly:true},kind:'personal',action:'add',expected:result.revision,definition}),{status:403});
 await assert.rejects(labCatalog(storage,{actor,kind:'shared',action:'add',expected:'',definition}),{status:403});
 assert.deepEqual((await labCatalog(storage,{actor,kind:'personal',action:'list'})).items,result.items);
});
test('strict preservation of NCP, original ADIME antropometry markup and original shared appearance/style',()=>{
 assert.equal(sha(read('assets/private/ncp.html')),'09054b3d195e97604f57776e9a7bec8dc223fc136fde133d442d8104d8d92af1');
 const appearance=read('web/instalasi/Appearance.html');assert.match(appearance,/b\.textContent=dark\?'☀':'☾'/);assert.equal(sha(appearance.replace("b.textContent=dark?'☀':'☾';b.title=dark?'Mode terang':'Mode gelap';b.setAttribute('aria-label',b.title);","b.textContent=dark?'Mode terang':'Mode gelap';")),'97bc35989047ab9aa3ca29b151dc22fa96d085f05db8226ce7e7d5e59556a207');
 assert.equal(sha(read('web/instalasi/AsuhanStyle.html')),'87595cf99ab9fd2fd9f4ca5d10dd912f8d26450da85380d6e2287750bf57a8c0');
 const block=part(form,'                <div class="row g-2 mb-3">\n                  <div class="col-6"><label class="form-label fw-semibold">BB (Kg)','                <hr class="my-3">');
 assert.equal(sha(block),'f91ef0201db4206438003d9853de364ad8b24754cc800aa74845336482d60923');
 const theme=read('web/instalasi/EmeraldStyle.html');
 assert.match(theme,/html:root:not\(:has\(#formDewasa\)\):not\(:has\(body\.report-preview\)\) body/);
 assert.doesNotMatch(theme.replace(/\/\*[\s\S]*?\*\//g,''),/#bbDewasa|#tbDewasa|\.adult-anthro-preview|#adultLiveIMT|#adultLiveBBI/);
 assert.doesNotMatch(read('assets/private/ncp.html'),/sipapi-emerald-mobile|sipapi-emerald-input/);
 const input=read('web/instalasi/EmeraldInput.html');assert.match(input,/el\.id==='bbDewasa'\|\|el\.id==='tbDewasa'/);
});
test('Emerald is screen-only, theme markers appear once on allowed pages, native validation and negative numeric keyboard preserved',()=>{
 const actor={asuhan:true,suhu:true,app2:true,admin:true,mealplan:true,uid:'fixture',name:'Uji'};
 for(const route of Object.keys(routes)){
  const page=renderPage(route,actor,'test');
  assert.equal((page.match(/<style id="sipapi-emerald-mobile">/g)||[]).length,1,route);
  assert.equal((page.match(/<script nonce="test" id="sipapi-emerald-input">/g)||[]).length,1,route);
 }
 for(const path of ['assets/index.html','assets/private/status-gizi.html','assets/private/mealplan.html','assets/private/mealplan-access.html','assets/private/clinical-references.html']){
  const page=read(path);assert.equal((page.match(/<style id="sipapi-emerald-mobile">/g)||[]).length,1,path);
 }
 const css=read('web/instalasi/EmeraldStyle.html');for(const hex of ['#006B47','#F2F7F4','#142520','#20342C','#9ACDB0'])assert.ok(css.includes(hex));
 assert.match(css,/@media screen\{/);assert.match(css,/min-height:44px/);assert.match(css,/overflow-x:auto/);
 const input=read('web/instalasi/EmeraldInput.html');assert.match(input,/el\.hasAttribute\('inputmode'\)/);assert.match(input,/el\.min!==''&&Number\(el\.min\)>=0/);assert.doesNotMatch(input,/\.(?:min|max|step|value|type)\s*=(?!=)/);
});
test('AdjBW keeps calculation implementation identical and example is just a placeholder',()=>{
 const html=read('web/instalasi/NutritionNeeds.html');
 const element=html.match(/<input id="adjustmentFactor"[^>]+>/)[0];
 assert.match(element,/placeholder="Contoh: 0\.25"/);assert.match(element,/min="0" max="1" step="any"/);assert.doesNotMatch(element,/\svalue=/);
 assert.match(html,/0\.25, 0\.33, atau 0\.50/);assert.match(html,/Tidak ada faktor bawaan/);
 assert.equal(sha(read('web/instalasi/NutritionNeedsClient.html')),'64f4ad044c6a399c64a75f4705b3bc56bb567b27cac6496a0ae2e2c3c33c9cab');
 assert.equal(sha(read('src/instalasi/weight-basis.js')),'97d391e4ab073a8fc798237a6caa1da61cf2c9be186cb3bc7551ffd81211e4c6');
 assert.equal(sha(read('src/instalasi/nutrition.js')),'58167ded0a8d76f81735fc80c7c17915a87e15ca9d076a8076f3d86fd9dba1d0');
});
test('chart zoom is visual-only and all WHO/Fenton canvases retain original sizes and growth engines',()=>{
 const html=read('assets/private/status-gizi.html');
 assert.equal((html.match(/data-chart-zoom aria-pressed="false"/g)||[]).length,3);
 assert.match(html,/<canvas id="cv" width="1224" height="1584"/);
 for(const id of ['c2','cw'])assert.match(html,new RegExp('<canvas id="'+id+'" width="1754" height="1241"'));
 assert.equal(sha(read('src/monitoring-growth.js')),'887764593965c5885f6017c552f1020165a1d8b91395a5beb8964b89636f6d40');
 assert.equal(sha(read('src/monitoring-who.js')),'e94f2b092340938fac2bf1239d124a7d0ed0adc65cc5263f2a2b6c398dc52aa6');
});
test('new presentation scripts parse successfully without runtime compilation or external code',()=>{
 for(const f of ['web/instalasi/EmeraldInput.html','web/instalasi/IndexAsuhan.html','web/instalasi/Anthropometry.html','assets/private/status-gizi.html']){
  for(const [,attrs,js] of read(f).matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi))if(!/type=["']module|src=/.test(attrs))assert.doesNotThrow(()=>new vm.Script(js,{filename:f}));
 }
});

test('manual add handler sends only normalized definition, leaves patient result local even if personal catalog update fails',async()=>{
 const handler=part(form,"  cl('manualLabAdd').addEventListener('click',async()=>{",'  // Structured clinical entry');
 const values={manualLabName:{value:'Uji fiktif'},manualLabUnit:{value:'u'},manualLabMin:{value:'0'},manualLabMax:{value:'2'},manualLabSource:{value:'Sumber uji'},manualLabValue:{value:'1.25',validity:{badInput:false}},manualLabConfirm:{checked:true},manualLabPersonal:{checked:true},manualLabAdd:{addEventListener:(_ev,fn)=>{callback=fn;}}};
 let callback,closed=0,blocked=false,fail=false;
 const saved=[],added=[],status=[];
 const ctx=vm.createContext({cl:id=>values[id],clBlocked:()=>blocked,customLabMasterBusy:false,customLabLoaded:true,customLabCatalogs:{personal:{revision:'test-rev',items:[]}},manualLabDefinition:c.manualLabDefinition,customLabKey:(n,u)=>n+' '+u,document:{querySelectorAll:()=>[]},addCustomLab:(d,v,confirm)=>{added.push([plain(d),v,confirm]);return true},closeLabPicker:()=>{closed++},clStatus:s=>status.push(s),refreshCustomLabButtons:()=>{},customLabApi:async(kind,payload)=>{saved.push([kind,plain(payload)]);if(fail)throw Error('Koneksi uji');return {revision:'next',items:[]};}});
 vm.runInContext(handler,ctx);
 await callback();
 assert.equal(closed,1);assert.deepEqual(added[0],[{name:'Uji fiktif',unit:'u',min:'0',max:'2',source:'Sumber uji'},'1.25',true]);
 assert.deepEqual(saved[0],['personal',{action:'add',expected:'test-rev',definition:{name:'Uji fiktif',unit:'u',min:'0',max:'2',source:'Sumber uji'}}]);
 blocked=true;await callback();assert.equal(added.length,1);assert.equal(saved.length,1);
 blocked=false;fail=true;await callback();assert.equal(added.length,2);assert.ok(status.some(s=>s.startsWith('Hasil tetap di formulir. Definisi pribadi belum tersimpan')));
});
