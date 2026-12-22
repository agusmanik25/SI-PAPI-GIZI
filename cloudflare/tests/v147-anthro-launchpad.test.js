import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {renderPage} from '../src/instalasi/ui.js';
const source=readFileSync(new URL('../web/instalasi/Anthropometry.html',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function showBasic()'),source.indexOf('const comparison=[],carry'));
function harness(category='',methods=[]){
 const categories=['Perhitungan IMT','Estimasi berat badan','Estimasi tinggi badan','Penilaian status gizi','Lainnya'];
 const elements=new Map();
 class Node{
  constructor(tag='div'){this.tag=tag;this.value='';this.hidden=false;this.open=true;this.children=[];this.dataset={};this.events={};this.attrs={};}
  addEventListener(type,fn){this.events[type]=fn;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(k,v){this.attrs[k]=v;}
  focus(){this.focused=true;}
 }
 const $=id=>{if(!elements.has(id))elements.set(id,new Node());return elements.get(id);};
 $('categoryFilter').value=category;$('categoryFilter').options=['',...categories,...methods.map(m=>m.category)].map(value=>({value}));
 let calls={draw:0,comparison:0,reset:0,form:0,clear:0};
 const context=vm.createContext({
  $,categories,methods,clinicalLoaded:true,methodKey:m=>m.id+'@'+m.version,options:(el,values)=>{el.options=['',...values].map(value=>({value}));el.value='';},drawMethod:()=>{},mode:'clinical',document:{createElement:tag=>new Node(tag)},
  categoryOrder:(a,b)=>(categories.includes(a)?categories.indexOf(a):99)-(categories.includes(b)?categories.indexOf(b):99)||a.localeCompare(b),
  drawMethods:()=>{calls.draw++;},clearComparison:()=>{calls.comparison++;},resetResult:()=>{calls.reset++;},form:{reset(){calls.form++;}},clear:()=>{calls.clear++;}
 });
 context.setMode=mode=>{context.mode=mode;calls.mode=mode;};
 vm.runInContext(code+';globalThis.launchpad={renderCalculatorCards,chooseCalculatorGroup,syncCalculatorView,openCalculator,backToCalculators,showBasic,returnToCalculatorMenu,setRegistry:rows=>{registryCards=rows;registryCount=rows.length},pending:()=>pendingSimKey};',context);
 return {$,calls,...context.launchpad,setMode:mode=>{context.mode=mode;}};
}
test('calculator launchpad groups registered methods with accessible buttons and retains search and IMT',()=>{
 const h=harness('',[{id:'bb',version:2,name:'Metode BB',group:'Dewasa',category:'Estimasi berat badan'},{id:'x',version:1,name:'<Metode uji>',group:'Dewasa',category:'<Kategori uji>'}]);
 h.renderCalculatorCards();h.syncCalculatorView();
 assert.equal(h.$('calculatorMenu').hidden,false);assert.equal(h.$('categoryControls').hidden,true);assert.equal(h.$('clinicalMode').hidden,true);
 assert.equal(h.$('calculatorFilters').hidden,true);
 assert.equal(h.$('calculatorCards').children.length,0);
 const groups=h.$('calculatorGroups').children;
 assert.deepEqual(groups.map(card=>card.dataset.kind),['imt','bb','tb','gizi','other','all']);
 assert.equal(groups[1].children[1].textContent,'Estimasi BB');
 assert.equal(groups[2].children[1].textContent,'Estimasi TB');assert.equal(groups[1].children[0].attrs['aria-hidden'],'true');
 groups.at(-1).events.click();
 assert.equal(h.$('calculatorFilters').hidden,false);
 const cards=h.$('calculatorCards').children;
 assert.deepEqual(cards.map(card=>card.dataset.kind),['imt','method','method']);
 assert.equal(cards[2].children[0].textContent,'<Metode uji>');
 for(const card of cards){assert.equal(card.tag,'button');assert.equal(card.type,'button');}
 h.$('sexFilter').value='Perempuan';h.$('ageFilter').value='30-59';h.$('method').value='old@1';
 cards[1].events.click();
 assert.equal(h.$('categoryFilter').value,'Estimasi berat badan');
 assert.equal(h.$('calculatorMenu').hidden,true);assert.equal(h.$('clinicalMode').hidden,false);assert.equal(h.$('categoryControls').hidden,false);
 assert.equal(h.$('calculatorTitle').textContent,'Estimasi berat badan');assert.equal(h.$('calculatorTitle').focused,true);
 assert.equal(h.$('sexFilter').value,'');assert.equal(h.$('ageFilter').value,'');assert.equal(h.$('method').value,'bb@2');
 assert.equal(h.calls.comparison,1);assert.equal(h.calls.reset,1);
 h.$('calculatorBack').events.click();assert.equal(h.$('calculatorMenu').hidden,false);assert.equal(h.$('clinicalMode').hidden,true);assert.equal(h.$('calculatorMenuTitle').focused,true);
 assert.equal(h.calls.comparison,2);
 h.$('methodSearchHome').value='metode bb';h.renderCalculatorCards();assert.equal(h.$('calculatorCards').children.length,1);
 h.chooseCalculatorGroup('<Kategori uji>');assert.equal(h.$('calculatorCards').children.length,1);
});
test('portal category shortcuts open their group with filters, and invalid cards do not alter state',()=>{
 const h=harness('Estimasi tinggi badan');
 h.renderCalculatorCards();h.syncCalculatorView();
 assert.equal(h.$('calculatorMenu').hidden,false);
 assert.equal(h.$('calculatorGroupTitle').textContent,'Estimasi tinggi badan');
 assert.equal(h.$('calculatorFilters').hidden,false);
 assert.equal(h.$('categoryControls').hidden,true);
 h.openCalculator('Tidak terdaftar');
 assert.equal(h.$('categoryFilter').value,'Estimasi tinggi badan');assert.equal(h.calls.draw,0);
});
test('simulation and formula catalog remain separate from clinical launchpad and cannot open clinical tiles',()=>{
 const h=harness();
 h.renderCalculatorCards();
 h.setMode('simulation');h.syncCalculatorView();
 assert.equal(h.$('calculatorMenu').hidden,true);assert.equal(h.$('clinicalMode').hidden,true);assert.equal(h.$('categoryControls').hidden,false);assert.equal(h.$('calculatorWorkbar').hidden,true);
 h.openCalculator('Estimasi berat badan');assert.equal(h.calls.draw,0);
 h.setMode('formula');h.syncCalculatorView();
 assert.equal(h.$('calculatorMenu').hidden,true);assert.equal(h.$('categoryControls').hidden,true);assert.equal(h.$('clinicalMode').hidden,true);
 h.setMode('clinical');h.syncCalculatorView();assert.equal(h.$('calculatorMenu').hidden,false);
});
test('numeric BMI remains available without registered method, clears when another method replaces it, and returns when deselected',()=>{
 const h=harness('Perhitungan IMT');
 h.showBasic();assert.equal(h.$('basicImt').hidden,false);
 h.$('method').value='imt@1';h.showBasic();assert.equal(h.$('basicImt').hidden,true);assert.equal(h.calls.form,1);
 h.$('method').value='';h.showBasic();assert.equal(h.$('basicImt').hidden,false);
 h.$('categoryFilter').value='Estimasi tinggi badan';h.showBasic();assert.equal(h.$('basicImt').hidden,true);assert.equal(h.calls.form,2);
});
test('launchpad keeps guarded controls, accessible buttons, responsive styles and optional reference/compare panels',()=>{
 const html=renderPage('antropometri',{asuhan:true,admin:false,uid:'u',name:'Demo'},'nonce-test');
 assert.match(html,/id="calculatorMenu"[^>]*hidden/);
 assert.match(html,/id="calculatorMenuTitle" tabindex="-1"/);
 assert.match(html,/id="calculatorBack" type="button"/);
 assert.match(html,/id="clinicalSources"><summary>Referensi versi ini/);
 assert.match(html,/id="comparisonDetails"><summary>Perbandingan metode klinis/);
 assert.match(html,/id="compareAdd"/);
 assert.match(html,/id="compareClear"/);
 assert.match(html,/id="printResult"/);
 assert.match(html,/id="basicImt"/);
 assert.match(html,/id="syntheticConfirmed" type="checkbox" required/);
 assert.match(html,/syncCalculatorView\(\);if\(mode==='simulation'\)loadSimulation\(\)/);
 assert.match(html,/renderCalculatorCards\(\);syncCalculatorView\(\);loadMethods\(\)/);
 assert.match(html,/\.calculator-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(html,/html\[data-sipapi-theme="dark"\] \.calculator-card\{background:#1b3339;color:#e5f1f0/);
 assert.ok(!html.includes('page=antropometri_admin'));
 const admin=renderPage('antropometri',{asuhan:true,admin:true,uid:'u'},'nonce-test');
 assert.ok(admin.includes('page=antropometri_admin'));
});

test('explicit new measurement clears old input, result and comparison without leaving the selected category',()=>{
 const h=harness('Estimasi berat badan');
 h.openCalculator('Estimasi berat badan');h.$('sexFilter').value='Perempuan';h.$('ageFilter').value='30-59';h.$('method').value='old@1';
 h.$('newMeasurement').events.click();
 assert.equal(h.$('categoryFilter').value,'Estimasi berat badan');
 assert.equal(h.$('sexFilter').value,'');assert.equal(h.$('ageFilter').value,'');assert.equal(h.$('method').value,'');
 assert.equal(h.calls.comparison,2);assert.equal(h.calls.reset,2);assert.equal(h.calls.form,2);
 assert.equal(h.$('clinicalMode').hidden,false);assert.equal(h.$('sexFilter').focused,true);
});
test('completed-years navigation includes fractional ages and correctly distinguishes partial boundaries',()=>{
 const src=source.slice(source.indexOf('const methodKey='),source.indexOf('function showBasic()'));
 const elements={categoryFilter:{value:''},sexFilter:{value:''},ageFilter:{value:'13-17'}};
 const context=vm.createContext({URLSearchParams,location:{search:'?category=tb'},$:id=>elements[id]});
 vm.runInContext(src,context);
 const make=(min,max,lo=true,hi=true)=>({category:'Estimasi tinggi badan',sexOptions:[],ageInterval:{min,max,lo,hi},ageRange:{empty:true}});
 const fractional=make(17.6,75.8),onlyFraction=make(17.6,17.8);
 assert.equal(context.categoryMatch(fractional),true);assert.equal(context.categoryMatch(onlyFraction),true);
 assert.deepEqual(Array.from(context.methodFit(fractional).reasons),['hanya sebagian rentang usia']);
 assert.equal(context.methodAgeLabel(fractional),'17.6–75.8 th');
 assert.equal(context.categoryMatch(make(18,30)),false);
 assert.equal(context.categoryMatch(make(10,13,true,false)),false);
 assert.equal(context.categoryMatch(make(10,13,true,true)),true);
 assert.deepEqual(Array.from(context.methodFit(make(13,18,true,false)).reasons),[]);
 assert.deepEqual(Array.from(context.methodFit(make(13,18,false,false)).reasons),['hanya sebagian rentang usia']);
 elements.ageFilter.value='18-29';
 assert.equal(context.categoryMatch(onlyFraction),false);
 assert.deepEqual(Array.from(context.methodFit(make(18,30,true,false)).reasons),[]);
 assert.deepEqual(Array.from(context.methodFit(make(18,29)).reasons),['hanya sebagian rentang usia']);
 elements.ageFilter.value='100+';
 assert.equal(context.categoryMatch(make(100,120)),true);
 assert.deepEqual(Array.from(context.methodFit(make(100,120)).reasons),['hanya sebagian rentang usia']);
});
test('demographic filter change drops comparison and reuse before drawing next clinical form',()=>{
 const text=source.slice(source.indexOf('function demographicFilterChanged()'),source.indexOf("for(const id of ['categoryFilter','sexFilter','ageFilter'])"));
 const calls=[];
 const ctx=vm.createContext({mode:'clinical',clearComparison:()=>calls.push('comparison'),form:{reset:()=>calls.push('reset')},clear:()=>calls.push('clear'),drawMethods:()=>calls.push('clinical'),drawSimMethods:()=>calls.push('simulation'),syncCalculatorView:()=>calls.push('view')});
 vm.runInContext(text,ctx);ctx.demographicFilterChanged();assert.deepEqual(calls,['comparison','reset','clear','clinical','view']);
 calls.length=0;ctx.mode='simulation';ctx.demographicFilterChanged();assert.deepEqual(calls,['simulation','view']);
});
test('late catalogue responses cannot replace currently active mode or reset a newer load',async()=>{
 const clinical=source.slice(source.indexOf('async function loadMethods(){'),source.indexOf("\n$('clinicalSearch').addEventListener"));
 const simulation=source.slice(source.indexOf('async function loadSimulation(){'),source.indexOf("\n$('runSim').addEventListener"));
 const elements={};const $=id=>elements[id]??=( {disabled:false} );
 const queue=[],calls=[];const ctx=vm.createContext({$,mode:'clinical',loading:false,loadToken:0,simLoadToken:0,clinicalLoaded:false,simLoaded:false,clinicalUnavailable:0,simUnavailable:0,registryCards:[],registryCount:0,registryError:'',methods:[],simMethods:[],run:()=>new Promise(resolve=>queue.push(resolve)),must:r=>r,drawMethods:()=>calls.push('clinical'),drawSimMethods:()=>calls.push('sim'),status:()=>{},refreshCategories:()=>calls.push('categories'),renderCalculatorCards:()=>{},options:()=>{}});
 vm.runInContext(clinical+'\n'+simulation,ctx);
 const old=ctx.loadMethods();
 ctx.mode='simulation';ctx.loadToken++;ctx.loading=false;
 const sim=ctx.loadSimulation();
 queue[0]({methods:[{id:'stale'}],unavailableCount:0});await old;
 assert.equal(ctx.methods.length,0);assert.equal(calls.filter(x=>x==='categories').length,0);
 queue[1]({methods:[{id:'fresh',group:'A'}],unavailableCount:2});await sim;
 assert.equal(ctx.simMethods[0].id,'fresh');assert.equal(ctx.simUnavailable,2);
 assert.equal(calls.filter(x=>x==='categories').length,1);
 const older=ctx.loadSimulation();
 ctx.mode='clinical';ctx.simLoadToken++;
 const fresh=ctx.loadMethods();
 queue[2]({methods:[{id:'obsolete'}]});await older;
 assert.equal(ctx.simMethods.length,0);
 queue[3]({methods:[{id:'new',group:'A'}],unavailableCount:1});await fresh;
 queue[4]({methods:[],methodCount:0});await Promise.resolve();assert.equal(ctx.methods[0].id,'new');assert.equal(ctx.clinicalUnavailable,1);assert.equal(ctx.loading,false);
 assert.equal(calls.filter(x=>x==='categories').length,2);
 assert.match(source,/if\(mode!=='clinical'\)\{\+\+loadToken;loading=false/);
 assert.match(source,/if\(mode!=='simulation'\)\{\+\+simLoadToken/);
});

test('registered reference method opens arithmetic form directly, invalid definition remains reference only, back resets selection',()=>{
 const h=harness();
 h.setRegistry([{id:'cerra',version:1,name:'Cerra',group:'Dewasa',category:'Estimasi berat badan',status:'simulation_only'},{id:'broken',version:3,name:'Invalid',group:'Dewasa',category:'Estimasi berat badan',status:'invalid'}]);
 h.chooseCalculatorGroup('Estimasi berat badan');
 assert.equal(h.$('calculatorCards').children.length,2);
 h.$('calculatorCards').children[0].events.click();
 assert.equal(h.calls.mode,'simulation');
 assert.equal(h.pending(),'cerra@1');
 assert.equal(h.$('categoryFilter').value,'Estimasi berat badan');
 h.returnToCalculatorMenu();assert.equal(h.calls.mode,'clinical');assert.equal(h.pending(),'');
 assert.equal(h.$('categoryFilter').value,'');
 h.$('calculatorCards').children[1].events.click();assert.equal(h.calls.mode,'formula');assert.equal(h.pending(),'');
});
test('reference calculator selects exact pending version only after lookup and requires the existing synthetic confirmation',()=>{
 const src=source.slice(source.indexOf('function drawSimMethods(){'),source.indexOf('async function loadSimulation(){'));
 const elements={};const $=id=>elements[id]??={value:''};
 const exact={id:'cerra',version:1,name:'Cerra',group:'Dewasa',category:'Estimasi berat badan',status:'simulation_only'},other={...exact,version:2};
 const calls=[];const ctx=vm.createContext({$,simMethods:[],simLoaded:false,simUnavailable:0,pendingSimKey:'cerra@1',categoryMatch:()=>true,groupMethods:(el,rows)=>{el.value='';el.options=rows.map(m=>({value:m.id+'@'+m.version}));},methodKey:m=>m.id+'@'+m.version,drawSimMethod:()=>calls.push($('simMethod').value),simLabels:{simulation_only:'Khusus simulasi'},status:(el,t)=>{el.textContent=t},methodFit:()=>({reasons:[]})});
 vm.runInContext(src,ctx);
 ctx.drawSimMethods();assert.equal(ctx.pendingSimKey,'cerra@1');assert.equal($('simMethod').value,'');
 ctx.simLoaded=true;ctx.simMethods=[exact];ctx.drawSimMethods();assert.equal($('simMethod').value,'cerra@1');assert.equal(ctx.pendingSimKey,'');assert.equal(calls.at(-1),'cerra@1');
 ctx.pendingSimKey='cerra@1';ctx.simMethods=[other];ctx.drawSimMethods();assert.equal($('simMethod').value,'');assert.match($('simCatalogStatus').textContent,/Versi terpilih tidak tersedia/);
 assert.match(source,/id="syntheticConfirmed" type="checkbox" required/);
 assert.match(source,/!\$\('syntheticConfirmed'\)\.checked\)return/);
 assert.match(source,/run\('runAnthroSimulationInput',\{methodId:m.id,version:m.version,input,syntheticConfirmed:true\}\)/);
 assert.doesNotMatch(source,/function setMode\(next\)\{if\(next==='simulation'\)return/);
});

test('sex filters use declared registry metadata, preserve unknown methods, and carry sex into the selected calculator',()=>{
 const make=(id,sexOptions,category='Estimasi berat badan')=>({id,version:1,name:id,category,group:'Dewasa',sexOptions});
 const h=harness('',[make('BB laki-laki',['Laki-laki']),make('BB perempuan',['Perempuan']),make('BB keduanya',['Laki-laki','Perempuan']),make('TB perempuan',['Perempuan'],'Estimasi tinggi badan')]);
 h.setRegistry([{...make('BB tidak dinyatakan',[]),status:'simulation_only'}]);
 const names=()=>h.$('calculatorCards').children.map(c=>c.children[0].textContent);
 h.chooseCalculatorGroup('Estimasi berat badan');
 assert.deepEqual(names(),['BB laki-laki','BB perempuan','BB keduanya','BB tidak dinyatakan']);
 assert.match(h.$('calculatorCards').children[3].children[1].textContent,/Jenis kelamin belum dinyatakan/);
 h.$('methodSexHome').value='Perempuan';h.renderCalculatorCards();
 assert.deepEqual(names(),['BB perempuan','BB keduanya']);
 h.$('calculatorCards').children[0].events.click();
 assert.equal(h.$('sexFilter').value,'Perempuan');
 assert.equal(h.$('method').value,'BB perempuan@1');
 h.backToCalculators();
 assert.deepEqual(names(),['BB perempuan','BB keduanya']);
 h.$('methodSexHome').value='Laki-laki';h.renderCalculatorCards();
 assert.deepEqual(names(),['BB laki-laki','BB keduanya']);
 h.$('methodSexHome').value='unspecified';h.renderCalculatorCards();
 assert.deepEqual(names(),['BB tidak dinyatakan']);
 h.chooseCalculatorGroup('Estimasi tinggi badan');
 assert.deepEqual(names(),['TB perempuan']);
 assert.equal(h.$('methodSexHome').value,'');
});
