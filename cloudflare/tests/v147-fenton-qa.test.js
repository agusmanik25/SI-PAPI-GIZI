import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FENTON_METRICS,parseFentonPublicCSV,fentonLms,fentonValue,fentonZ,fentonPercentile,fentonTestPoint,auditFenton} from '../tools/fenton-qa/fenton-lms.mjs';
import {growthEvaluate,growthColumns} from '../src/monitoring-growth.js';
const near=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
// Entirely synthetic fixture; never embed the third-party data in the repository.
function fixture(){
 const lines=['chart,age,age_units,gender,measure,measure_units,L,M,S'];
 for(const sex of ['m','f'])for(const [k,v] of Object.entries(FENTON_METRICS)){
  for(let d=v.minDay-.5;d<=350;d=d===v.minDay-.5?v.minDay:d+1){
   const M=(k==='w'?500+20*(d-v.minDay):20+.15*(d-v.minDay))*(sex==='m'?1.1:1);
   const L=k==='w'?-.3:1;
   lines.push(`"fenton_2025",${d/7},"weeks","${sex}","${v.measure}","${v.unit}",${L},${M},0.1`);
  }
 }
 return lines.join('\n')+'\n';
}
const text=fixture(),index=parseFentonPublicCSV(text);
test('Fenton QA: strict six-series daily schema, exact sex and unit matching and half-day anchors not used for lookup',()=>{
 assert.equal(auditFenton(index).rows,1150);assert.equal(auditFenton(index).checks,8826);
 assert.equal(fentonLms(index,'M','w',157.5),null);
 assert.equal(fentonLms(index,'F','w',157),null);
 assert.ok(fentonLms(index,'F','w',158));
 assert.equal(fentonLms(index,'M','l',164),null);
 assert.ok(fentonLms(index,'M','l',165));assert.ok(fentonLms(index,'M','h',350));
 assert.equal(fentonLms(index,'M','h',351),null);
 assert.equal(fentonLms(index,'m','h',350),null);
 assert.equal(fentonLms(index,'M','toString',350),null);
 assert.notEqual(fentonLms(index,'M','w',213).M,fentonLms(index,'F','w',213).M);
 assert.ok(Object.isFrozen(index.M.w[213]));
});
test('Fenton QA: rejects missing rows, duplicate days, missing cells, invalid units, off-grid age, nonfinite L, M/S <=0, wrong edition',()=>{
 const lines=text.trimEnd().split('\n');
 const first=lines[1],parts=first.split(',');
 for(const corrupt of [
  lines.slice(0,-1).join('\n'),[...lines.slice(0,-1),first].join('\n'),
  ...[[0,'"fenton_2013"'],[1,'22.6'],[2,'"days"'],[3,'"x"'],[4,'"bmi"'],[5,'"kg"'],[6,'Infinity'],[7,'0'],[8,'-0.01'],[7,''],[8,'=1']].map(([i,v])=>[lines[0],parts.map((a,j)=>i===j?v:a).join(','),...lines.slice(2)].join('\n'))
 ])assert.throws(()=>parseFentonPublicCSV(corrupt));
});
test('Fenton QA: independent textbook LMS fixtures including exact zero/near-zero L and known normal percentiles',()=>{
 const r={L:1,M:20,S:.1};near(fentonZ(r,24,'l'),2);near(fentonValue(r,-2),16);
 const q={L:0,M:100,S:.2};near(fentonZ(q,100*Math.exp(.4),'h'),2);near(fentonValue(q,-1),100*Math.exp(-.2));
 const n={L:1e-12,M:100,S:.2};near(fentonZ(n,100*Math.exp(.4),'h'),2,1e-8);
 near(fentonPercentile(0),50);near(fentonPercentile(1),84.1344746,1e-5);near(fentonPercentile(-2),2.275013,1e-5);
 assert.equal(fentonZ(r,0,'l'),null);assert.equal(fentonValue({L:1,M:0,S:1},0),null);
});
test('Fenton QA: weight restricted tails vs plain PB/LK, no extrapolation or fake classification',()=>{
 const r={L:-.3,M:1200,S:.12};
 const hi=fentonValue(r,3),lo=fentonValue(r,-3);
 near(fentonZ(r,hi+2*(hi-fentonValue(r,2)),'w'),5);
 near(fentonZ(r,lo-(fentonValue(r,-2)-lo),'w'),-4);
 assert.notEqual(fentonZ(r,hi+2*(hi-fentonValue(r,2)),'l'),5);
 const t=fentonTestPoint(index,'F','w',196,17,1400,'g');
 assert.equal(t.day,213);assert.equal(t.status,'SIMULASI_PUBLIK_BELUM_TERVERIFIKASI');
 assert.equal('category' in t,false);
 for(const args of [
 ['F','w',196,0,1400,'g'],['F','w',259,2,1400,'g'],['F','w',196,17,1.4,'kg'],
 ['F','w',196,17,0,'g'],['F','l',154,10,35,'cm'],['F','h',196,155,35,'cm'],
 ['F','w',196.1,17,1400,'g'],['F','w',196,17.5,1400,'g']
 ])assert.ok(fentonTestPoint(index,...args).reason);
});
test('Fenton QA: simulation module is offline only; production growth routing and write columns unchanged',()=>{
 const base={sex:'F',gw:30,gd:0,dob:'2020-01-01'};
 const e={d:'2020-01-08',w:1500,l:40,h:28};
 assert.equal(growthEvaluate(base,e).source,'Fenton');assert.equal(growthEvaluate(base,e).w,null);
 assert.equal(growthColumns(base,e).zs,'');assert.equal(growthColumns(base,e).zw,'');
 assert.equal(growthEvaluate(base,{...e,d:'2020-03-11'}).source,'WHO');
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
 for(const p of ['../src/worker.js','../src/monitoring-growth.js','../src/sheets.js','../assets/private/status-gizi.html','../scripts/build-instalasi.mjs']){
  assert.doesNotMatch(read(p),/fenton-lms\.mjs|FENTON_PUBLIC_SHA256|SIMULASI_PUBLIK_BELUM_TERVERIFIKASI/);
 }
 assert.match(read('../wrangler.jsonc'),/"directory": "\.\/assets"/);
});
