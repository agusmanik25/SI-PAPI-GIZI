import test from 'node:test';
import assert from 'node:assert/strict';
import {createContext,runInContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {adultNutrition} from '../src/instalasi/nutrition.js';
import {calculateMacro,createEstimate,defaultMacro,readEstimate,normalizeMacro} from '../src/instalasi/macronutrients.js';
import {normalizeDraft} from '../src/instalasi/extended.js';
import pages from '../src/instalasi/generated/pages.js';
const macro=(energy=2000)=>({energyMode:'manual',energy,balance:'carb',protein:{mode:'gram',value:50},fat:{mode:'persen',value:25}});
const context={usia:35,metodeBMR:'mifflin',aktivitas:1.375,faktorStres:1.1};
const nutrition=adultNutrition({...context,bb:60,tb:165,jk:'Perempuan'});
test('macro: old distribution retained exactly to display precision and default remains estimate',()=>{
 const m=calculateMacro(nutrition.tdee);assert.equal(m.config.energyMode,'estimate');assert.equal(m.target,nutrition.tdee);
 assert.equal(m.protein.gram.toFixed(1),nutrition.protein.toFixed(1));assert.equal(m.fat.gram.toFixed(1),nutrition.lemak.toFixed(1));assert.equal(m.carb.gram.toFixed(1),nutrition.karbo.toFixed(1));assert.equal(m.balanced,true);
});
test('macro: anchor 50g = 200 kkal = 10% at 2000; changing total preserves explicit gram and percent',()=>{
 const m=calculateMacro(1800,macro());assert.deepEqual(m.protein,{gram:50,kcal:200,percent:10});
 const next=calculateMacro(1800,macro(2500));assert.deepEqual(next.protein,{gram:50,kcal:200,percent:8});assert.equal(next.fat.kcal,625);assert.equal(next.carb.kcal,1675);assert.equal(next.total.percent,100);
 assert.ok(Math.abs(next.fat.gram-625/9)<1e-12);
});
test('macro: all three bases, estimate vs manual, zero and numerical balance',()=>{
 const m=calculateMacro(2000,{energyMode:'estimate',balance:'manual',protein:{mode:'kkal',value:200},fat:{mode:'gram',value:50},carb:{mode:'persen',value:67.5}});
 assert.equal(m.total.kcal,2000);assert.equal(m.fat.kcal,450);assert.equal(m.balanced,true);
 const zero=calculateMacro(2000,{...defaultMacro(),protein:{mode:'gram',value:0},fat:{mode:'gram',value:0}});
 assert.equal(zero.protein.gram,0);assert.equal(zero.carb.gram,500);assert.equal(zero.balanced,true);
 const excessive=calculateMacro(1500,{...defaultMacro(),protein:{mode:'kkal',value:2000}});
 assert.equal(excessive.carb.gram,0);assert.equal(excessive.balanced,false);assert.ok(excessive.delta<0);
 assert.throws(()=>createEstimate(nutrition,context,{...macro(),balance:'manual',carb:{mode:'kkal',value:1}}),/belum seimbang/);
});
test('macro: strict numbers, units, unknown fields, no client-derived outputs',()=>{
 for(const bad of [undefined,null,[],{...macro(),protein:{mode:'mass',value:1}},{...macro(),energy:''},{...macro(),energy:NaN},{...macro(),energy:Infinity},{...macro(),fat:{mode:'persen',value:101}},{...macro(),protein:{mode:'gram',value:-1}},{...macro(),protein:{mode:'gram',value:false}},{...macro(),protein:{mode:'gram',value:50,kcal:200}},{...macro(),result:123}]){
  if(bad===undefined){assert.deepEqual(normalizeMacro(bad),defaultMacro());continue;}
  assert.throws(()=>normalizeMacro(bad));
 }
});
test('macro: snapshot exact roundtrip; corrupt, incomplete and unknown versions return null',()=>{
 const x=createEstimate(nutrition,context,macro());assert.deepEqual(readEstimate(JSON.stringify(x)),x);
 for(const bad of ['',null,'not json',JSON.stringify({...x,version:9}),JSON.stringify({...x,macro:{...x.macro,target:123}}),JSON.stringify({...x,bmr:1}),JSON.stringify({...x,macro:{...x.macro,protein:{gram:1,kcal:200,percent:10}}})])assert.equal(readEstimate(bad),null);
});
test('macro draft: explicit values retained, original drafts unchanged, unknown fields rejected',()=>{
 const old={fields:{bbDewasa:'60'},diagnoses:[]};
 assert.ok(!Object.hasOwn(normalizeDraft(old).fields,'macroEnergyMode'));
 const fields={macroEnergyMode:'manual',macroEnergy:'2000',macroBalance:'carb',macroProteinMode:'gram',macroProteinValue:'50',macroFatMode:'persen',macroFatValue:'25',macroCarbMode:'persen',macroCarbValue:'60'};
 const x=normalizeDraft({...old,fields:{...old.fields,...fields}});
 for(const [k,v] of Object.entries(fields))assert.equal(x.fields[k],v);
 for(const invalid of [{macroProteinMode:'forged'},{macroEnergy:'NaN'},{macroTarget:'1000'},{macroProteinValue:'-1'}])assert.throws(()=>normalizeDraft({...old,fields:{...fields,...invalid}}));
});
test('macro actual browser engine and event handlers: conversions, changing energy, automatic carb, manual warning, reset',()=>{
 const html=pages.asuhan,script=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const engine=script.find(s=>s.includes('window.SIPAPI_MACRO=Object.freeze')),client=script.find(s=>s.includes('function macroSettings()'));
 assert.ok(engine&&client);
 const values={tglLahirDewasa:'1990-01-01',tglAssesment:'2026-12-17',bbDewasa:'60',tbDewasa:'165',jkDewasa:'Perempuan',metodeBMR:'mifflin',aktivitasDewasa:'1.375',faktorStres:'1.1',macroEnergyMode:'manual',macroEnergy:'2000',macroBalance:'carb',macroProteinMode:'gram',macroProteinValue:'50',macroFatMode:'persen',macroFatValue:'25',macroCarbMode:'persen',macroCarbValue:'60'};
 const els=new Map();
 function el(id){if(!els.has(id))els.set(id,{value:values[id]??'',textContent:'',style:{},checked:false,listeners:{},classList:{add(){}},addEventListener(n,fn){const prior=this.listeners[n];this.listeners[n]=()=>{prior?.();fn();};},dispatchEvent(e){this.listeners[e.type]?.();}});return els.get(id);}
 const vm=createContext({window:{},document:{getElementById:el},Event:class{constructor(type){this.type=type;}}});
 runInContext(engine,vm);runInContext(client,vm);runInContext('renderMacroPreview()',vm);
 assert.equal(el('macro-protein-percent').textContent,'10.0');assert.equal(el('macro-carb-gram').textContent,'325.0');
 el('macroEnergy').value='2500';el('macroEnergy').listeners.input();assert.equal(el('macro-protein-percent').textContent,'8.0');
 el('macroProteinMode').value='kkal';el('macroProteinMode').listeners.change();assert.equal(el('macroProteinValue').value,'200');
 el('macroBalance').value='manual';el('macroBalance').listeners.change();assert.equal(el('macroCarbArea').hidden,false);assert.equal(el('macroCarbValue').value,'67');
 el('macroCarbValue').value='10';el('macroCarbValue').listeners.input();assert.match(el('macroStatus').textContent,/belum terbagi/);
 const x=runInContext('estimateValues(null)',vm);assert.ok(x.every(v=>v===null));
 el('macroReset').listeners.click();assert.equal(el('macroProteinMode').value,'persen');assert.equal(el('macroProteinValue').value,'15');assert.equal(el('macroCarbArea').hidden,true);
 el('bbDewasa').value='';el('bbDewasa').listeners.input();assert.equal(el('macro-protein-gram').textContent,'—');
});
test('macro: UI submits settings only; stored details are text, print and export use saved snapshot',()=>{
 const h=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
 assert.match(h,/const formData = \{\s*macro,/);assert.match(h,/new Map\(estimateFields\(r\.estimasi\)\)/);assert.match(h,/\.\.\.estimateValues\(i\.estimasi\)/);assert.match(h,/n\.textContent=v==null\|\|v===''[?]'—':String\(v\)/);
 assert.match(h,/if\(!preview\.balanced\)throw Error/);
});

test('protein weight: BB and BBI are distinct arithmetic bases, raw precision and energy changes preserve the entered factor',()=>{
 const c={...macro(),protein:{mode:'gkg_bb',value:1.25}};
 const a=calculateMacro(1800,c,{bb:60,bbi:58.5});
 assert.deepEqual(a.protein,{gram:75,kcal:300,percent:15});
 assert.equal(a.proteinBasis.weight,60);assert.equal(a.carb.kcal,1200);
 const b=calculateMacro(1800,{...c,protein:{mode:'gkg_bbi',value:1.25}},{bb:60,bbi:58.5});
 assert.equal(b.protein.gram,73.125);assert.equal(b.proteinBasis.source,'BBI estimasi Broca (asesmen)');
 assert.equal(calculateMacro(1800,{...c,energy:2500},{bb:64}).protein.gram,80);
 for(const [mode,weights] of [['gkg_bb',{}],['gkg_bb',{bb:0}],['gkg_bb',{bb:'60'}],['gkg_bb',{bb:Infinity}],['gkg_bbi',{bb:60,bbi:null}],['gkg_bbi',{bbi:-1}]])assert.throws(()=>calculateMacro(1800,{...c,protein:{mode,value:1.25}},weights),/BB/);
 for(const key of ['fat','carb'])assert.throws(()=>normalizeMacro({...c,balance:'manual',carb:{mode:'gram',value:50},[key]:{mode:'gkg_bb',value:1}}));
 assert.throws(()=>normalizeMacro({...c,protein:{mode:'gkg_bb',value:1,weight:99}}));
});
test('protein weight: snapshot v3 preserves verified raw basis, rejects tampered results/source and still reads v1',()=>{
 const c={...macro(),protein:{mode:'gkg_bbi',value:1.25}},x=createEstimate(nutrition,{...context,bb:60},c);
 assert.equal(x.version,3);assert.equal(x.macro.proteinBasis.weight,58.5);
 assert.deepEqual(readEstimate(JSON.stringify(x)),x);
 for(const change of [{version:1},{macro:{...x.macro,proteinBasis:{...x.macro.proteinBasis,weight:60}}},{macro:{...x.macro,proteinBasis:{...x.macro.proteinBasis,source:'forged'}}},{macro:{...x.macro,proteinBasis:{...x.macro.proteinBasis,mode:'gkg_bb'}}}])assert.equal(readEstimate(JSON.stringify({...x,...change})),null);
 const old=createEstimate(nutrition,context,macro());assert.equal(old.version,1);assert.deepEqual(readEstimate(JSON.stringify(old)),old);
 const draft=normalizeDraft({fields:{macroProteinMode:'gkg_bbi',macroProteinValue:'1.25'},diagnoses:[]});
 assert.equal(draft.fields.macroProteinMode,'gkg_bbi');
 assert.throws(()=>normalizeDraft({fields:{macroFatMode:'gkg_bb'},diagnoses:[]}));
 assert.throws(()=>normalizeDraft({fields:{macroProteinBasis:'60'},diagnoses:[]}));
});
test('protein weight: adult generated controls switch units, auto carb, BB and BBI update; missing basis clears outputs',()=>{
 const html=pages.asuhan,script=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const engine=script.find(s=>s.includes('window.SIPAPI_MACRO=Object.freeze')),client=script.find(s=>s.includes('function macroSettings()'));
 const values={tglLahirDewasa:'1990-01-01',tglAssesment:'2026-12-17',bbDewasa:'60',tbDewasa:'165',jkDewasa:'Perempuan',metodeBMR:'mifflin',aktivitasDewasa:'1.375',faktorStres:'1.1',macroEnergyMode:'manual',macroEnergy:'2000',macroBalance:'carb',macroProteinMode:'gram',macroProteinValue:'75',macroFatMode:'persen',macroFatValue:'25',macroCarbMode:'persen',macroCarbValue:'60'};
 const els=new Map();function el(id){if(!els.has(id))els.set(id,{value:values[id]??'',textContent:'',style:{},checked:false,listeners:{},classList:{add(){}},addEventListener(n,fn){const prior=this.listeners[n];this.listeners[n]=()=>{prior?.();fn();};},dispatchEvent(e){this.listeners[e.type]?.();}});return els.get(id);}
 const vm=createContext({window:{},document:{getElementById:el},Event:class{constructor(type){this.type=type;}}});
 runInContext(engine,vm);runInContext(client,vm);runInContext('renderMacroPreview()',vm);
 el('macroProteinMode').value='gkg_bb';el('macroProteinMode').listeners.change();
 assert.equal(el('macroProteinValue').value,'1.25');assert.match(el('macroProteinBasis').textContent,/BB aktual/);
 el('bbDewasa').value='64';el('bbDewasa').listeners.input();assert.equal(el('macro-protein-gram').textContent,'80.0');
 el('macroProteinMode').value='gkg_bbi';el('macroProteinMode').listeners.change();assert.equal(el('macro-protein-gram').textContent,'80.0');assert.match(el('macroProteinBasis').textContent,/58.50 kg/);
 el('macroAutoCarb').checked=false;el('macroAutoCarb').listeners.change();assert.equal(el('macroCarbArea').hidden,false);
 el('macroFatValue').value='30';el('macroFatValue').listeners.input();assert.match(el('macroStatus').textContent,/melebihi/);
 el('tbDewasa').value='99';el('tbDewasa').listeners.input();assert.equal(el('macro-protein-gram').textContent,'—');assert.match(el('macroStatus').textContent,/BBI/);
 const select=html.match(/<select id="macroProteinMode"[^>]*>([\s\S]*?)<\/select>/)[1];
 assert.deepEqual([...select.matchAll(/value="([^"]+)"/g)].map(m=>m[1]),['persen','gram','kkal','gkg_bb','gkg_bbi']);
});
