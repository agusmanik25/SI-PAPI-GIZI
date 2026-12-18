import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {WHO} from '../../src/monitoring-who.js';
import {growthLms,growthWeightLengthLms,growthCentile,growthZ,growthEvaluate} from '../../src/monitoring-growth.js';
const d=JSON.parse(readFileSync(process.argv[2],'utf8'));
const manifests=JSON.parse(readFileSync(new URL('sources.json',import.meta.url),'utf8')).tables;
const result={datasets:[],rows:0,lmsParameters:0,publishedSdChecks:0,maximumAbsoluteZError:0,maximumAbsoluteUnitError:0,syntheticObservations:0,syntheticIndicatorChecks:0,syntheticNumericChecks:0,maximumSyntheticZError:0};
assert.equal(Object.keys(d.tables).length,12);
for(const [key,rows] of Object.entries(d.tables)){
 const prefix=key.slice(0,-1),sex=key.at(-1),kind={BBU:'w',TBU:'l',LKU:'h',IMTU:'bm',BBPB:'wl',BBTB:'wl'}[prefix];
 assert.ok(kind);assert.equal(rows.length,manifests[key].rows);assert.equal(WHO[key].length,rows.length);
 const wt=['w','wl','bm'].includes(kind);
 let maxZ=0,maxUnit=0;
 for(const [x,L,M,S,...sd] of rows){
  const r=kind==='wl'?growthWeightLengthLms(sex,x,prefix==='BBTB'):growthLms(key,x);
  assert.deepEqual(r,{L,M,S},key+' '+x);
  assert.equal(sd.length,9);
  for(let i=0;i<sd.length;i++){
   const z=i-4;
   const value=wt&&z===4?2*growthCentile(r,3)-growthCentile(r,2):wt&&z===-4?2*growthCentile(r,-3)-growthCentile(r,-2):growthCentile(r,z);
   const observed=growthZ(r,sd[i],kind);
   assert.ok(observed&&!observed.flag,key+' '+x+' '+z);
   const dz=Math.abs(observed.z-z),du=Math.abs(value-sd[i]);
   // WHO expanded columns round measurement values to 0.001; score tolerance 0.005 SD.
   assert.ok(dz<.005,key+' '+x+' '+z+' z='+dz);
   assert.ok(du<=.0005001,key+' '+x+' '+z+' units='+du);
   maxZ=Math.max(maxZ,dz);maxUnit=Math.max(maxUnit,du);
   result.publishedSdChecks++;
  }
  result.rows++;result.lmsParameters+=3;
 }
 result.datasets.push({key,rows:rows.length,sha256: createHash('sha256').update(JSON.stringify(WHO[key])).digest('hex'),maximumAbsoluteZError:maxZ,maximumAbsoluteUnitError:maxUnit});
 result.maximumAbsoluteZError=Math.max(result.maximumAbsoluteZError,maxZ);
 result.maximumAbsoluteUnitError=Math.max(result.maximumAbsoluteUnitError,maxUnit);
}
for(const {f,e,expected,age} of d.cases){
 const actual=growthEvaluate(f,e);
 assert.equal(actual.xc,age);
 for(const [k,v] of Object.entries(expected)){
  result.syntheticIndicatorChecks++;
  if(v===null){assert.equal(actual[k],null);continue;}
  const dz=Math.abs(actual[k].z-v.z);
  assert.ok(dz<1e-9,f.sex+' '+age+' '+k+' '+dz);
  assert.equal(actual[k].flag,v.flag);
  result.syntheticNumericChecks++;result.maximumSyntheticZError=Math.max(result.maximumSyntheticZError,dz);
 }
 result.syntheticObservations++;
}
console.log(JSON.stringify(result,null,2));
