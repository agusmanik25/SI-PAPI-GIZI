import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {WHO} from '../src/monitoring-who.js';
import {growthWeightLengthLms,growthLms,growthZ,growthEvaluate,growthColumns,growthClass,WHO_MAX_DAY} from '../src/monitoring-growth.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const source=JSON.parse(read('../tools/who-qa/sources.json'));
const report=JSON.parse(read('../tools/who-qa/result.json'));
const day=n=>new Date(Date.UTC(2020,0,1)+n*864e5).toISOString().slice(0,10);
const near=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<e,a+' != '+b);
test('WHO full audit pins all 12 official table contents by digest; new WFH has 0.1 cm and 17,260 total LMS triplets',()=>{
 assert.equal(Object.keys(WHO).length,12);
 assert.equal(report.rows,17260);
 assert.equal(report.lmsParameters,51780);
 assert.equal(report.publishedSdChecks,155340);
 assert.equal(Object.values(WHO).reduce((n,a)=>n+a.length,0),report.rows);
 for(const d of report.datasets){
  assert.equal(WHO[d.key].length,source.tables[d.key].rows);
  assert.equal(createHash('sha256').update(JSON.stringify(WHO[d.key])).digest('hex'),d.sha256,d.key);
 }
 assert.equal(source.tables.BBTBM.rows,551);assert.equal(source.tables.BBTBF.rows,551);
 assert.equal(source.tables.BBTBM.added_rows+source.tables.BBTBF.added_rows,880);
 for(const k of ['BBPBM','BBPBF','BBTBM','BBTBF'])assert.equal(source.tables[k].step,.1);
});
test('WHO direct WFH rows at 65.1 and 119.9 cm, no shifted length fallback, true adjacent interpolation',()=>{
 // Independently recorded WHO WFH expanded table rows.
 assert.deepEqual(growthWeightLengthLms('M',65.1,true),{L:-.3521,M:7.4563,S:.08216});
 assert.deepEqual(growthWeightLengthLms('F',119.9,true),{L:-.3833,M:22.7741,S:.09824});
 assert.deepEqual(growthWeightLengthLms('F',120,true),{L:-.3833,M:22.8173,S:.09828});
 for(const sex of ['M','F']){
  for(const x of [65.1,109.4,110.1,119.95]){
   const got=growthWeightLengthLms(sex,x,true),ref=growthLms('BBTB'+sex,Math.round((x-65)*1e9)/1e8);
   assert.deepEqual(got,ref);
  }
  const a=growthWeightLengthLms(sex,110.2,true),b=growthWeightLengthLms(sex,110.3,true);
  const actual=growthWeightLengthLms(sex,110.25,true);
  for(const k of ['L','M','S'])near(actual[k],(a[k]+b[k])/2);
  assert.equal(growthWeightLengthLms(sex,64.99,true),null);
  assert.equal(growthWeightLengthLms(sex,120.01,true),null);
 }
});
test('WHO official published R-package test expectations: WAZ and HAZ examples, using standardised measurements',()=>{
 // Source: WHO anthro at the pinned commit, tests/testthat/test-zscores.R
 // and test-zscore-weight-for-age.R, test-zscore-length-for-age.R.
 const g=(sex,d,l,w)=>growthEvaluate({sex,dob:day(0),gw:'40',gd:'0'},{d:day(d),l,w,h:''});
 const rounded=z=>Number(z.toFixed(2));
 assert.equal(rounded(g('F',1522,'',17000).w.z),.24);
 const male=g('M',44,50,'');assert.equal(rounded(male.l.z),Number(((50/56.4833-1)/.03492).toFixed(2)));
 assert.equal(rounded(g('F',731,77.5,8800).l.z),-2.55);
 // The source test has 72.86 cm recumbent at day 987; here pass standardised 72.16 cm.
 const extreme=g('M',987,72.16,'').l;
 assert.equal(rounded(extreme.z),-6.09);assert.equal(extreme.flag,true);
 assert.equal(rounded(g('M',244,60,'').l.z),-4.81);
 assert.equal(rounded(g('M',274,60.7,'').l.z),-5.02);
});
test('WHO reference domain retains completed month 60, age 731 selects height, persistence never relabels height or BMI as legacy length',()=>{
 const f={sex:'F',dob:day(0),gw:'40',gd:'0'},e={w:12000,l:87.25,h:48};
 for(const n of [1826,1827,1856])assert.equal(growthEvaluate(f,{...e,d:day(n)}).source,'WHO');
 assert.equal(WHO_MAX_DAY,1856);
 assert.equal(growthEvaluate(f,{...e,d:day(1857)}).source,'');
 const a=growthEvaluate(f,{...e,d:day(730)}),b=growthEvaluate(f,{...e,d:day(731)});
 assert.equal(a.height,false);assert.equal(b.height,true);
 near(a.wl.z,growthZ(growthWeightLengthLms('F',87.25,false),12,'wl').z);
 near(b.wl.z,growthZ(growthWeightLengthLms('F',87.25,true),12,'wl').z);
 const c=growthColumns(f,{...e,d:day(731)});
 assert.equal(c.zl,'');assert.equal(c.zwl,'');assert.equal(c.zw,Number(b.w.z.toFixed(2)));
 assert.equal(growthClass('wl',{z:3.0001,flag:false}),'Obesitas');
 assert.equal(growthClass('wl',{z:3,flag:false}),'Gizi lebih');
});
test('WHO production module explicitly warns on oedema, unknown position and historic schema; no false claim of full clinical validation',()=>{
 const html=read('../assets/private/status-gizi.html');
 assert.match(html,/BB\/TB: tabel LMS WHO 65–120 cm per 0,1 cm/);
 assert.match(html,/Posisi ukur dan edema bilateral belum memiliki kolom tersendiri/);
 assert.match(html,/Bila edema bilateral ada, jangan gunakan interpretasi WHO BB\/U/);
 assert.doesNotMatch(html,/pergeseran 0,7 cm dan tabel WHO 2–5 tahun/);
});
