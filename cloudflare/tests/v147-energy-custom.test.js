import test from 'node:test';
import assert from 'node:assert/strict';
import {createContext,runInContext} from 'node:vm';
import {calculateEnergySource,normalizeEnergySource,readStoredEnergySource,describeEnergySource} from '../src/instalasi/energy-custom.js';
import {adultEnergyNutrition,adultNutrition} from '../src/instalasi/nutrition.js';
import {createEstimate,readEstimate} from '../src/instalasi/macronutrients.js';
import {normalizeDraft} from '../src/instalasi/extended.js';
import pages from '../src/instalasi/generated/pages.js';
const manual={mode:'manual',basis:'Synthetic test',note:'',confirmed:true,value:'2000.25'};
const custom={mode:'custom',basis:'Synthetic test',note:'',confirmed:true,expression:'(A+B)*C',parameters:{A:10,B:20,C:30}};
const measure={bb:60,tb:165,usia:35,jk:'Laki - Laki',aktivitas:1.375,faktorStres:1.1};
test('energy: restricted calculator respects precedence, decimal literals, parentheses and named variables',()=>{
 const c=calculateEnergySource(custom,'custom');assert.equal(c.total,900);assert.deepEqual(c.inputs,{A:10,B:20,C:30});
 const x=calculateEnergySource({...custom,expression:'BB + tb / 2 + USIA + BBI + -(-.5)'},'custom',{BB:60,TB:160,USIA:35,BBI:54});
 assert.equal(x.total,229.5);assert.deepEqual(x.inputs,{BB:60,TB:160,USIA:35,BBI:54});
 assert.equal(calculateEnergySource(manual,'manual').total,2000.25);
 assert.deepEqual(normalizeEnergySource({...custom,parameters:{A:'10',B:'20',C:'30'}},'custom').parameters,custom.parameters);
});
test('energy: rejects injection, implicit multiplication, invalid values, excessive arithmetic and spoofed context',()=>{
 for(const expression of ['alert(1)','window.location','Math.max(1,2)','BB.constructor','1;2','1=2','2**3','2^3','1e3','2(BB)','A/0','A-A','-5','A+','A+B)','A//B','<img>','__proto__','constructor','('.repeat(17)+'1'+')'.repeat(17),Array(51).fill('1').join('+'),'999999*999999*999999','1/0.000000001']){
  assert.throws(()=>calculateEnergySource({...custom,expression},'custom',{BB:60,TB:160}),/Data perhitungan energi/,expression);
 }
 for(const patch of [{parameters:{BB:70}},{parameters:{A:'=1+1'}},{parameters:{A:false}},{parameters:{A:-1}},{confirmed:false},{basis:' '},{basis:'x'.repeat(201)},{note:'x'.repeat(501)},{extra:'result'}]){
  assert.throws(()=>calculateEnergySource({...custom,...patch},'custom'),/Data perhitungan energi/);
 }
 for(const value of [null,0,-1,Infinity,NaN,'','1e3','5,2',true])assert.throws(()=>calculateEnergySource({...manual,value},'manual'));
 assert.throws(()=>calculateEnergySource({...custom,expression:'BBI * A'},'custom',{BBI:null}),/BBI/);
});
test('energy: built-in formula unmodified; manual and custom not multiplied and no BMR/factors invented',()=>{
 for(const metodeBMR of ['mifflin','harris']){const input={...measure,metodeBMR};assert.deepEqual(adultEnergyNutrition(input,undefined,calculateEnergySource),adultNutrition(input));}
 const input={...measure,metodeBMR:'manual',aktivitas:null,faktorStres:null},r=adultEnergyNutrition(input,manual,calculateEnergySource);
 assert.equal(r.bmr,null);assert.equal(r.tdee,2000.25);
 const out=createEstimate(r,input);assert.equal(out.version,2);assert.equal(out.macro.target,2000.25);assert.equal(out.bmr,null);assert.equal(out.aktivitas,null);
 assert.deepEqual(readEstimate(JSON.stringify(out)),out);
 const stored=readStoredEnergySource(out.source,'manual');assert.deepEqual(stored,out.source);
 assert.equal(readStoredEnergySource({...out.source,total:123},'manual'),null);
 for(const patch of [{version:1},{bmr:500},{faktorStres:1.1},{source:{...out.source,total:3000}},{macro:{...out.macro,estimate:500}},{metodeBMR:'harris'}])assert.equal(readEstimate(JSON.stringify({...out,...patch})),null);
 for(const change of [{usia:17},{usia:131},{bb:0},{tb:301},{jk:'bad'}])assert.throws(()=>adultEnergyNutrition({...input,...change},manual,calculateEnergySource));
 assert.match(describeEnergySource(out.source),/bukan metode tervalidasi otomatis/);
 assert.match(describeEnergySource(out.source,false),/pratinjau/);
});
test('energy: historical custom snapshots verify stored inputs and provenance, not new patient values',()=>{
 const input={...measure,metodeBMR:'custom',aktivitas:null,faktorStres:null};
 const r=adultEnergyNutrition(input,{...custom,expression:'BB * A',parameters:{A:25}},calculateEnergySource),x=createEstimate(r,input);
 assert.equal(x.macro.target,1500);assert.deepEqual(x.source.inputs,{BB:60,A:25});
 assert.deepEqual(readEstimate(JSON.stringify(x)),x);
 assert.equal(readEstimate(JSON.stringify({...x,source:{...x.source,inputs:{BB:61,A:25}}})),null);
 assert.equal(readEstimate(JSON.stringify({...x,source:{...x.source,config:{...x.source.config,confirmed:false}}})),null);
});
test('energy: drafts store allowed fields only, never store confirmation; v1 drafts still usable',()=>{
 const old={fields:{bbDewasa:'60'},diagnoses:[]};
 assert.ok(!Object.hasOwn(normalizeDraft(old).fields,'energyBasis'));
 const fields={energyBasis:'Protokol uji',energyExpression:'A+B',energyParamA:'3.25',energyParamB:'5',energyParamC:'',energyNote:'Catatan'};
 const x=normalizeDraft({...old,fields:{...old.fields,...fields}});
 for(const [k,v] of Object.entries(fields))assert.equal(x.fields[k],v);
 for(const bad of [{energyConfirmed:'1'},{energyParamA:'NaN'},{energyBasis:'x'.repeat(201)},{energyResult:'2000'}])assert.throws(()=>normalizeDraft({...old,fields:{...fields,...bad}}));
});
test('energy: actual adult generated browser scripts show correct previews, factor applicability, and reset review on edits',()=>{
 const scripts=[...pages.asuhan.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const engine=scripts.find(s=>s.includes('window.SIPAPI_MACRO=Object.freeze')),client=scripts.find(s=>s.includes('function adultEnergySettings('));
 const values={tglLahirDewasa:'1990-01-01',tglAssesment:'2026-12-17',bbDewasa:'60',tbDewasa:'165',jkDewasa:'Perempuan',metodeBMR:'custom',aktivitasDewasa:'',faktorStres:'',energyBasis:'Synthetic',energyExpression:'BB*A',energyParamA:'30',macroEnergyMode:'estimate',macroBalance:'carb',macroProteinMode:'gram',macroProteinValue:'50',macroFatMode:'persen',macroFatValue:'25',macroCarbMode:'persen',macroCarbValue:'60'};
 const els=new Map();function el(id){if(!els.has(id))els.set(id,{value:values[id]??'',textContent:'',style:{},checked:false,listeners:{},classList:{add(){}},addEventListener(n,fn){const prior=this.listeners[n];this.listeners[n]=()=>{prior?.();fn();};}});return els.get(id);}
 const ctx=createContext({window:{},document:{getElementById:el}});
 runInContext(engine,ctx);runInContext(client,ctx);runInContext('renderMacroPreview()',ctx);
 assert.equal(el('macroEstimate').textContent,'1800.0');assert.equal(el('macroTarget').textContent,'1800.0');assert.equal(el('aktivitasDewasa').disabled,true);
 assert.equal(runInContext('adultEnergySettings().confirmed',ctx),false);
 el('energyConfirmed').checked=true;el('energyConfirmed').listeners.change();assert.equal(runInContext('adultEnergySettings().confirmed',ctx),true);
 el('energyParamA').value='35';el('energyParamA').listeners.input();assert.equal(el('energyConfirmed').checked,false);assert.equal(el('macroTarget').textContent,'2100.0');
 el('energyExpression').value='A/0';el('energyExpression').listeners.input();assert.equal(el('macroTarget').textContent,'—');
 el('metodeBMR').value='manual';el('energyManualValue').value='2000.25';el('metodeBMR').listeners.change();assert.equal(el('energyFormulaArea').hidden,true);assert.equal(el('macroTarget').textContent,'2000.3');
 el('metodeBMR').value='mifflin';el('metodeBMR').listeners.change();assert.equal(el('aktivitasDewasa').disabled,false);assert.equal(el('customEnergyPanel').hidden,true);
});
