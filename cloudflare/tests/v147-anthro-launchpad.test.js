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
  $,categories,methods,mode:'clinical',document:{createElement:tag=>new Node(tag)},
  categoryOrder:(a,b)=>(categories.includes(a)?categories.indexOf(a):99)-(categories.includes(b)?categories.indexOf(b):99)||a.localeCompare(b),
  drawMethods:()=>{calls.draw++;},clearComparison:()=>{calls.comparison++;},resetResult:()=>{calls.reset++;},form:{reset(){calls.form++;}},clear:()=>{calls.clear++;}
 });
 vm.runInContext(code+';globalThis.launchpad={renderCalculatorCards,syncCalculatorView,openCalculator,backToCalculators,showBasic};',context);
 return {$,calls,...context.launchpad,setMode:mode=>{context.mode=mode;}};
}
test('calculator launchpad starts with distinct SI-PAPI category cards and no forms; supports registered custom categories and all methods',()=>{
 const h=harness('',[{category:'<Metode uji>'},{category:'Estimasi berat badan'}]);
 h.renderCalculatorCards();h.syncCalculatorView();
 assert.equal(h.$('calculatorMenu').hidden,false);assert.equal(h.$('categoryControls').hidden,true);assert.equal(h.$('clinicalMode').hidden,true);assert.equal(h.$('calculatorWorkbar').hidden,true);
 const cards=h.$('calculatorCards').children;
 assert.deepEqual(cards.map(card=>card.dataset.kind),['imt','bb','tb','gizi','other','all']);
 assert.equal(cards[4].children[1].textContent,'<Metode uji>');
 assert.equal(cards[0].children[0].attrs['aria-hidden'],'true');
 for(const card of cards){assert.equal(card.tag,'button');assert.equal(card.type,'button');}
 h.$('sexFilter').value='Perempuan';h.$('ageFilter').value='30-59';h.$('method').value='old@1';
 cards[1].events.click();
 assert.equal(h.$('categoryFilter').value,'Estimasi berat badan');
 assert.equal(h.$('calculatorMenu').hidden,true);assert.equal(h.$('clinicalMode').hidden,false);assert.equal(h.$('categoryControls').hidden,false);
 assert.equal(h.$('calculatorTitle').textContent,'Estimasi berat badan');assert.equal(h.$('calculatorTitle').focused,true);
 assert.equal(h.$('sexFilter').value,'');assert.equal(h.$('ageFilter').value,'');assert.equal(h.$('method').value,'');
 assert.equal(h.calls.comparison,1);assert.equal(h.calls.reset,1);
 h.$('calculatorBack').events.click();assert.equal(h.$('calculatorMenu').hidden,false);assert.equal(h.$('clinicalMode').hidden,true);assert.equal(h.$('calculatorMenuTitle').focused,true);
 assert.equal(h.calls.comparison,2);
 h.$('calculatorCards').children.at(-1).events.click();
 assert.equal(h.$('calculatorTitle').textContent,'Semua metode');assert.equal(h.$('categoryFilter').value,'');assert.equal(h.$('clinicalMode').hidden,false);
});
test('portal category shortcuts open work view directly, and invalid cards do not alter state',()=>{
 const h=harness('Estimasi tinggi badan');
 h.syncCalculatorView();
 assert.equal(h.$('calculatorMenu').hidden,true);
 assert.equal(h.$('calculatorTitle').textContent,'Estimasi tinggi badan');
 assert.equal(h.$('categoryControls').hidden,false);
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
 h.syncCalculatorView();h.$('sexFilter').value='Perempuan';h.$('ageFilter').value='30-59';h.$('method').value='old@1';
 h.$('newMeasurement').events.click();
 assert.equal(h.$('categoryFilter').value,'Estimasi berat badan');
 assert.equal(h.$('sexFilter').value,'');assert.equal(h.$('ageFilter').value,'');assert.equal(h.$('method').value,'');
 assert.equal(h.calls.comparison,1);assert.equal(h.calls.reset,1);assert.equal(h.calls.form,1);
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
 const queue=[],calls=[];const ctx=vm.createContext({$,mode:'clinical',loading:false,loadToken:0,simLoadToken:0,clinicalLoaded:false,simLoaded:false,clinicalUnavailable:0,simUnavailable:0,methods:[],simMethods:[],run:()=>new Promise(resolve=>queue.push(resolve)),must:r=>r,drawMethods:()=>calls.push('clinical'),drawSimMethods:()=>calls.push('sim'),status:()=>{},refreshCategories:()=>calls.push('categories'),renderCalculatorCards:()=>{},options:()=>{}});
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
 assert.equal(ctx.methods[0].id,'new');assert.equal(ctx.clinicalUnavailable,1);assert.equal(ctx.loading,false);
 assert.equal(calls.filter(x=>x==='categories').length,2);
 assert.match(source,/if\(mode!=='clinical'\)\{\+\+loadToken;loading=false/);
 assert.match(source,/if\(mode!=='simulation'\)\{\+\+simLoadToken/);
});
