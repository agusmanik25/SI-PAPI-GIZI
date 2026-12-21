import test from 'node:test';
import assert from 'node:assert/strict';
import {createContext,runInContext} from 'node:vm';
import {adultAnthropometry,adultNutrition} from '../src/instalasi/nutrition.js';
import pages from '../src/instalasi/generated/pages.js';

test('adult preview: uses the existing adult assessment IMT and Broca without requiring energy inputs',()=>{
 for(const jk of ['Laki - Laki','Perempuan'])for(const tb of [99,100,149,150,159,160,165,180]){
  const base={bb:60,tb,jk};
  const p=adultAnthropometry(base);
  const final=adultNutrition({...base,usia:30,metodeBMR:'mifflin',aktivitas:1.2,faktorStres:1});
  assert.equal(p.imt,final.imt);
  assert.equal(p.bbi,final.bbi);
 }
 assert.equal(adultAnthropometry({bb:60,tb:160,jk:'Perempuan'}).imt.toFixed(2),'23.44');
 assert.equal(adultAnthropometry({bb:60,tb:160,jk:'Perempuan'}).bbi,54);
 assert.equal(adultAnthropometry({bb:60,tb:155,jk:'Laki - Laki'}).bbi,55);
 assert.equal(adultAnthropometry({bb:60,tb:155,jk:'Perempuan'}).bbi,49.5);
 assert.equal(adultAnthropometry({bb:60,tb:160,jk:''}).bbi,null);
 for(const [bb,tb] of [[0,160],[-1,160],[60,0],[60,301],[1001,160],[NaN,160],[60,Infinity]])assert.deepEqual(adultAnthropometry({bb,tb,jk:'Perempuan'}),{imt:null,bbi:null});
});

test('adult live UI: updates before birth date or energy settings, clears invalid values and refreshes when draft/reset calls render',()=>{
 const h=pages.asuhan;
 assert.ok(h.indexOf('id="tbDewasa"')<h.indexOf('id="adultLiveIMT"'));
 assert.ok(h.indexOf('id="tglLahirDewasa"')<h.indexOf('id="adultLiveAge"'));
 assert.ok(h.indexOf('id="adultLiveAge"')<h.indexOf('id="jkDewasa"'));
 assert.ok(h.indexOf('id="adultLiveBBI"')<h.indexOf('id="metodeBMR"'));
 const scripts=[...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const engine=scripts.find(s=>s.includes('window.SIPAPI_MACRO=Object.freeze'));
 const client=scripts.find(s=>s.includes('function macroSettings()'));
 const values={bbDewasa:'',tbDewasa:'',jkDewasa:'',metodeBMR:'mifflin',macroEnergyMode:'estimate',macroBalance:'carb',macroProteinMode:'persen',macroFatMode:'persen',macroCarbMode:'persen'};
 const els=new Map();function el(id){if(!els.has(id))els.set(id,{value:values[id]??'',textContent:'',style:{},checked:false,listeners:{},classList:{add(){}},addEventListener(n,fn){const prior=this.listeners[n];this.listeners[n]=()=>{prior?.();fn();};}});return els.get(id);}
 const ctx=createContext({window:{},document:{getElementById:el}});
 runInContext(engine,ctx);runInContext(client,ctx);
 const render=()=>runInContext('renderMacroPreview()',ctx);
 const enter=(id,value,event='input')=>{el(id).value=value;el(id).listeners[event]();};
 render();
 assert.equal(el('adultLiveIMT').textContent,'—');
 enter('bbDewasa','60');enter('tbDewasa','160');
 assert.equal(el('adultLiveIMT').textContent,'23,44');assert.equal(el('adultLiveBBI').textContent,'—');
 assert.match(el('adultLiveBMIStatus').textContent,/Lengkapi tanggal/);
 enter('tglAssesment','2026-12-19');enter('tglLahirDewasa','1996-12-19');
 assert.equal(el('adultLiveAge').textContent,'30 tahun 0 bulan');
 enter('tglLahirDewasa','1996-06-20');assert.equal(el('adultLiveAge').textContent,'30 tahun 5 bulan');
 enter('tglAssesment','2026-06-19');assert.equal(el('adultLiveAge').textContent,'29 tahun 11 bulan');
 enter('tglAssesment','2026-12-19');enter('tglLahirDewasa','2027-01-01');assert.match(el('adultLiveAge').textContent,/Periksa tanggal/);
 enter('tglLahirDewasa','');assert.equal(el('adultLiveAge').textContent,'—');
 enter('tglLahirDewasa','1996-12-19');enter('tglAssesment','');assert.equal(el('adultLiveAge').textContent,'Isi tanggal asesmen');
 enter('tglAssesment','2026-12-19');
 assert.equal(el('adultLiveBMIStatus').textContent,'Normal');
 enter('tglLahirDewasa','2008-12-20');assert.match(el('adultLiveBMIStatus').textContent,/Di luar rentang/);assert.match(el('adultLiveAge').textContent,/17 tahun 11 bulan · di luar rentang/);
 enter('tglLahirDewasa','2008-12-19');assert.equal(el('adultLiveBMIStatus').textContent,'Normal');
 enter('tglLahirDewasa','1996-02-31');assert.match(el('adultLiveBMIStatus').textContent,/Lengkapi tanggal/);
 enter('tglLahirDewasa','1996-12-19');

 assert.match(el('adultLiveAnthroHint').textContent,/Pilih jenis kelamin/);
 enter('jkDewasa','Perempuan','change');assert.equal(el('adultLiveBBI').textContent,'54,0');
 enter('bbDewasa','64');assert.equal(el('adultLiveIMT').textContent,'25,00');assert.equal(el('adultLiveBBI').textContent,'54,0');
 assert.equal(el('adultLiveBMIStatus').textContent,'Normal');
 enter('bbDewasa','64.001');assert.equal(el('adultLiveIMT').textContent,'25,00');assert.equal(el('adultLiveBMIStatus').textContent,'Gemuk (Overweight)');
 enter('bbDewasa','40');assert.equal(el('adultLiveBMIStatus').textContent,'Sangat Kurus');
 enter('bbDewasa','45');assert.equal(el('adultLiveBMIStatus').textContent,'Kurus');
 enter('bbDewasa','80');assert.equal(el('adultLiveBMIStatus').textContent,'Obesitas');
 enter('bbDewasa','64');
 enter('tbDewasa','155');assert.equal(el('adultLiveBBI').textContent,'49,5');
 enter('jkDewasa','Laki - Laki','change');assert.equal(el('adultLiveBBI').textContent,'55,0');
 enter('tbDewasa','99');assert.equal(el('adultLiveBBI').textContent,'—');
 enter('tbDewasa','0');assert.equal(el('adultLiveIMT').textContent,'—');
 el('bbDewasa').value='60';el('tbDewasa').value='160';el('jkDewasa').value='Perempuan';render();assert.equal(el('adultLiveBBI').textContent,'54,0');
 el('bbDewasa').value='';render();assert.equal(el('adultLiveIMT').textContent,'—');assert.equal(el('adultLiveBBI').textContent,'—');assert.equal(el('adultLiveBMIStatus').textContent,'—');
});
