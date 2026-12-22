import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {WHO} from '../src/monitoring-who.js';
import {WHO_MAX_DAY,growthContext,growthDays,growthToday,growthLms,growthCentile,growthZ,growthClass,growthWeightLengthLms,growthMeasures,growthEvaluate,growthColumns,FENTON_VISUAL,growthFentonPlot,growthFentonSegmentClear} from '../src/monitoring-growth.js';
import {KEYS,HDR_PASIEN,HDR_UKUR} from '../src/schema.js';
import {planWrite,findRecord,readRows} from '../src/sheets.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const html=read('../assets/private/status-gizi.html');
const near=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const date=(n)=>new Date(Date.UTC(2020,0,1)+n*864e5).toISOString().slice(0,10);
const term={sex:'M',dob:date(0),gw:'40',gd:'0'},pre={...term,gw:'30',gd:'3'};
test('Audit 4: WITA dates, leap dates, exact gestation days and preterm/term boundaries',()=>{
 assert.equal(growthToday(new Date('2026-12-17T16:00:00Z')),'2026-12-18');
 assert.equal(growthDays('2024-02-28','2024-03-01'),2);
 assert.ok(Number.isNaN(growthDays('2024-02-30','2024-03-01')));
 const c=growthContext(pre,date(0));assert.equal(c.ga,213);assert.equal(c.corr,-67);assert.equal(c.source,'Fenton');
 assert.equal(growthContext(pre,date(66)).source,'Fenton');
 assert.equal(growthContext(pre,date(67)).xc,0);assert.equal(growthContext(pre,date(67)).source,'WHO');
 assert.equal(growthContext({...term,gw:'36',gd:'6'},date(1)).pre,true);
 assert.equal(growthContext({...term,gw:'37'},date(1)).pre,false);
 for(const x of [{gw:'21'},{gw:'30.5'},{gd:'7'},{gd:'-1'},{sex:''},{dob:'2020-02-31'}])assert.equal(growthContext({...term,...x},date(100)),null);
 assert.equal(growthContext(term,'2019-12-31'),null);
});
test('Audit 4: explicit provisional 24/36-month age correction windows, inclusive WHO last row',()=>{
 const mild={...term,gw:'34'},off=42;
 assert.equal(growthContext(mild,date(off+730)).xc,730);
 assert.equal(growthContext(mild,date(off+731)).xc,off+731);
 assert.equal(growthContext(pre,date(67+1095)).xc,1095);
 assert.equal(growthContext(pre,date(67+1096)).corrected,false);
 assert.equal(growthContext(term,date(WHO_MAX_DAY)).source,'WHO');
 assert.equal(growthContext(term,date(WHO_MAX_DAY+1)).source,'');
 assert.ok(growthLms('BBUM',1856));assert.equal(growthLms('BBUM',1856.01),null);
});
test('Audit 4: all 17,260 LMS rows finite, positive M/S, expected table domains and published birth/7-day samples',()=>{
 assert.equal(Object.values(WHO).reduce((n,t)=>n+t.length,0),17260);
 for(const [k,a] of Object.entries(WHO)){
  assert.equal(a.length,k.startsWith('BBPB')?651:k.startsWith('BBTB')?551:1857,k);
  for(const r of a)assert.ok(r.length===3&&r.every(Number.isFinite)&&r[1]>0&&r[2]>0,k);
 }
 assert.deepEqual(WHO.BBUM[0],[.3487,3.3464,.14602]);
 assert.deepEqual(WHO.BBUF[0],[.3809,3.2322,.14171]);
 assert.deepEqual(WHO.BBUM[7],[.2776,3.4879,.14483]);
 assert.deepEqual(WHO.TBUM[0],[1,49.8842,.03795]);
 assert.deepEqual(WHO.TBUM[7],[1,51.1152,.03723]);
 assert.deepEqual(WHO.LKUM[0],[1,34.4618,.03686]);
 assert.deepEqual(WHO.IMTUM[0],[-.3053,13.4069,.0956]);
});
test('Audit 4: 262 WHO WFL and 222 WHO WFH half-cm anchors match independent published tables, both sexes',()=>{
 for(const [file,height] of [['WHO-WFL-0_5cm-anchors.json',false],['WHO-WFH-0_5cm-anchors.json',true]]){
  const fixture=JSON.parse(read('./fixtures/'+file));
  for(const [sx,rows] of Object.entries(fixture)){
   assert.equal(rows.length,height?111:131);
   for(const [x,L,M,S] of rows)assert.deepEqual(growthWeightLengthLms(sx,x,height),{L,M,S},sx+' '+x);
  }
 }
 assert.equal(growthWeightLengthLms('M',44.9,false),null);
 assert.equal(growthWeightLengthLms('F',110.1,false),null);
 assert.equal(growthWeightLengthLms('M',64.9,true),null);
 assert.equal(growthWeightLengthLms('F',120.1,true),null);
 const a=growthWeightLengthLms('F',110.2,true),b=growthWeightLengthLms('F',110.3,true);
 near(growthWeightLengthLms('F',110.25,true).M,(a.M+b.M)/2);
});
test('Audit 4: median, LMS L=0, exact +/- SD, restricted tails and extreme flag versus percentile',()=>{
 const r=growthLms('BBUM',0);
 near(growthZ(r,r.M,'w').z,0);near(growthZ(r,r.M,'w').p,50,1e-5);
 for(let z=-3;z<=3;z++)assert.equal(growthZ(r,growthCentile(r,z),'w').z,z);
 const upper=growthCentile(r,3),lower=growthCentile(r,-3);
 near(growthZ(r,upper+2*(upper-growthCentile(r,2)),'w').z,5);
 near(growthZ(r,lower-2*(growthCentile(r,-2)-lower),'w').z,-5);
 assert.equal(growthZ(r,upper+3*(upper-growthCentile(r,2)),'w').flag,true);
 assert.equal(growthZ(r,upper+(upper-growthCentile(r,2)),'w').p,null);
 near(growthZ({L:0,M:10,S:.1},10*Math.exp(.2),'l').z,2);
 assert.equal(growthZ({L:1,M:0,S:1},1,'w'),null);
 assert.equal(growthZ(r,0,'w'),null);
});
test('Audit 4: Permenkes 2/2020 exact thresholds distinguish WAZ, HAZ, WFL/BMI and do not classify LK',()=>{
 const cat=(k,z,flag=false)=>growthClass(k,{z,flag});
 assert.equal(cat('w',-3.0001),'BB sangat kurang');assert.equal(cat('w',-3),'BB kurang');
 assert.equal(cat('w',-2),'BB normal');assert.equal(cat('w',1),'BB normal');assert.equal(cat('w',1.0001),'Risiko BB lebih');
 assert.equal(cat('l',-3),'Pendek');assert.equal(cat('l',-2),'Normal');assert.equal(cat('l',3),'Normal');assert.equal(cat('l',3.001),'Tinggi');
 for(const k of ['wl','bm']){
  assert.equal(cat(k,-3),'Gizi kurang');assert.equal(cat(k,-3.001),'Gizi buruk');assert.equal(cat(k,-2),'Gizi baik');
  assert.equal(cat(k,1),'Gizi baik');assert.equal(cat(k,1.001),'Berisiko gizi lebih');assert.equal(cat(k,2),'Berisiko gizi lebih');
  assert.equal(cat(k,2.001),'Gizi lebih');assert.equal(cat(k,3),'Gizi lebih');assert.equal(cat(k,3.001),'Obesitas');
 }
 assert.equal(cat('h',0),'');assert.equal(cat('w',6,true),'');
});
test('Audit 4: missing current weight does not inherit birth weight; missing and zero do not score; Fenton cannot invent LMS',()=>{
 const e={d:date(1),w:'',l:50,h:34};
 const c=growthEvaluate(term,e);assert.equal(c.w,null);assert.equal(c.wl,null);assert.equal(c.bm,null);assert.ok(c.l);
 assert.deepEqual(growthMeasures({w:0,l:'',h:undefined}),{w:null,l:null,h:null});
 for(const w of [-1,NaN,Infinity,'1x','0x10',100001])assert.equal(growthMeasures({w}),null);
 const p=growthEvaluate(pre,{d:date(40),w:2000,l:40,h:30});
 assert.equal(p.source,'Fenton');assert.ok(['w','l','h','wl','bm'].every(k=>p[k]===null));
 assert.equal(growthColumns(pre,{d:date(40),w:2000,l:40,h:30}).zs,'');
});
test('Audit 4: recumbent versus standing uses correct WHO index, older scores not written to legacy PB columns',()=>{
 const e={w:12000,l:87,h:48};
 const a=growthEvaluate(term,{...e,d:date(730)}),b=growthEvaluate(term,{...e,d:date(731)});
 assert.equal(a.height,false);assert.equal(b.height,true);assert.notEqual(a.l.z,b.l.z);assert.notEqual(a.wl.z,b.wl.z);
 const c=growthColumns(term,{...e,d:date(731)});assert.equal(c.zl,'');assert.equal(c.zwl,'');assert.equal(c.zs,'WHO');
 assert.equal(growthEvaluate(term,{d:date(1000),w:22000,l:120,h:50}).wl.flag,false);
});
const actor={username:'audit.test',uid:'synthetic-user'},form={...Object.fromEntries(KEYS.map(k=>[k,''])),...term,rm:'DUMMY',bk:'A',nm:'Bayi fiktif',dt:date(100),bw0:'3346',bw1:'5000'};
const state={p:[],m:[],pId:1,mId:2,mNextRow:1,mGridRows:100};
const vals=r=>r.values.map(x=>x.userEnteredValue?.numberValue??x.userEnteredValue?.stringValue??'');
test('Audit 4: server derives saved scores, ignores forged results, date and unit validation rejects impossible writes',()=>{
 const e={d:date(100),w:5000,l:58,h:38,pma:999,xc:99,zw:99,zh:99,zs:'Fenton'};
 const plan=planWrite(state,form,[e],'','synthetic',actor);
 const m=vals(plan.requests[1].updateCells.rows[0]),z=growthColumns(form,e);
 assert.deepEqual(m.slice(7,14),[z.pma,z.xc,z.zw,z.zl,z.zh,z.zwl,z.zs]);
 for(const f of [{...form,gw:'-1'},{...form,gd:'9'},{...form,dt:'2019-12-31'},{...form,bw1:'-1'},{...form,dt:'9999-12-31'}])
  assert.throws(()=>planWrite(state,f,[e],'','synthetic',actor),{status:400});
 for(const invalid of [{...e,d:'2019-12-31'},{...e,d:'9999-12-31'},{...e,w:-1},{...e,w:0,l:0,h:0}])
  assert.throws(()=>planWrite(state,form,[invalid],'','synthetic',actor),{status:400});
});
test('Audit 4: unchanged historic rows preserve old scores, zero/blank storage and creator; actual updates recalculate',()=>{
 const e={d:date(100),w:5000,l:0,h:38};
 const p=planWrite(state,form,[e],'','synthetic',actor),patient=vals(p.requests[0].appendCells.rows[0]),old=vals(p.requests[1].updateCells.rows[0]);
 old[4]='';old[9]=-2.99;old[13]='Fenton';
 const st={...state,p:readRows([HDR_PASIEN,patient],HDR_PASIEN),m:readRows([HDR_UKUR,old],HDR_UKUR),mNextRow:2};
 const v=findRecord(st.p,st.m,'DUMMY','A').version;
 assert.equal(planWrite(st,form,[e],v,'next',actor).requests.length,1);
 const changed=planWrite(st,form,[{...e,w:5100}],v,'next',actor);
 assert.equal(vals(changed.requests[1].updateCells.rows[0])[13],'WHO');
});
function browserHarness(values={}){
 const nodes={},get=id=>nodes[id]??(nodes[id]={value:'',textContent:'',innerHTML:'',dataset:{},style:{}});
 const canvasCalls=[],can=new Proxy({}, {get:(o,k)=>o[k]??((...args)=>canvasCalls.push([k,...args])),set:(o,k,v)=>(o[k]=v,true)});
 for(const id of ['cv','c2','cw'])get(id).getContext=()=>can;
 for(const id of ['whoImage_short','whoImage_long']){const n=get(id);n.getAttribute=k=>n[k];n.removeAttribute=k=>delete n[k];}
 for(const [k,v] of Object.entries(values))get(k).value=String(v);
 // Simulate the image load for the WHO canvas (source bytes are checked by the visual tests).
 const images=[];
 class MockImage{
  constructor(){this.complete=false;images.push(this);}
  set src(value){this._src=value;const data=value.startsWith('/api/growth-chart/')?readFileSync(new URL('../assets/private/growth-charts/'+value.split('/').pop(),import.meta.url)):Buffer.from(value.split(',')[1],'base64');let i=2;
   if(data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))){this.naturalWidth=data.readUInt32BE(16);this.naturalHeight=data.readUInt32BE(20);i=data.length;}
   while(i<data.length){if(data[i]!==255)break;const type=data[i+1],len=data.readUInt16BE(i+2);
    if([0xc0,0xc1,0xc2].includes(type)){this.naturalHeight=data.readUInt16BE(i+5);this.naturalWidth=data.readUInt16BE(i+7);break;}i+=2+len;}
   if(!this.delay){this.complete=true;this.onload?.();}
  }
  get src(){return this._src;}
 }
 const ctx=vm.createContext({$:get,nodes,log:[],plot:()=>{},console,Intl,Date,Math,Number,Image:MockImage});
 const engine=html.split('// BEGIN GENERATED GROWTH ENGINE\n')[1].split('// END GENERATED GROWTH ENGINE')[0];
 const body=html.slice(html.indexOf('const wd=n=>'),html.indexOf('const IMG={M:new Image()'));
 const graph=html.slice(html.indexOf('function growthPoints()'),html.lastIndexOf("for(const id of ['sex'"));
 vm.runInContext(engine+'\n'+html.split('\n').find(line=>line.startsWith('const esc='))+'\n'+body+'\n'+html.split('\n').find(line=>line.startsWith('const IMGM='))+'\nconst fentonSources={M:IMGM,F:IMGF};\n'+graph,ctx);
 ctx.plot=()=>{};return {ctx,get,canvasCalls,images,MockImage};
}
test('Audit 4: all inline scripts compile, browser growth engine matches Worker and shows no neonatal dosing or invented SGA',()=>{
 for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))new vm.Script(m[1]);
 const {ctx,get}=browserHarness({...term,dt:date(100),bw0:3346,bw1:'',l1:58,h1:38});
 const c=vm.runInContext('growthEvaluate(currentGrowthForm(),growthPoint())',ctx);
 assert.equal(c.w,null);assert.equal(c.wl,null);
 ctx.calc();assert.match(get('out').innerHTML,/Belum tersedia — memerlukan acuan BB\/GA/);
 assert.match(get('out').innerHTML,/Tidak ditampilkan sebagai rekomendasi otomatis/);
 assert.doesNotMatch(get('out').innerHTML,/UAC \(posisi tinggi\)|Skrining ROP diindikasikan|GIR setara/);
 const value=vm.runInContext('growthZ(growthLms("BBUM",0),3.5,"w").z',ctx);
 assert.equal(value,growthZ(growthLms('BBUM',0),3.5,'w').z);
});
test('Audit 4: actual graph uses same score, sorted birth/current/log, duplicate dates and out-of-range filtered',()=>{
 const h=browserHarness({...term,dt:date(100),bw0:3350,l0:50,h0:34,bw1:7000,l1:60,h1:40,w2:'WFA',wk:'WFA'});
 h.ctx.log=[{d:date(120),w:6000,l:60,h:40},{d:date(100),w:5000,l:58,h:38},{d:date(20),w:3800,l:52,h:35},{d:date(1857),w:15000,l:90,h:48}];
 const pts=h.ctx.growthPoints();
 assert.deepEqual(Array.from(pts,p=>p.d),[date(0),date(20),date(100),date(120),date(1857)]);
 assert.equal(pts[2].m.w,5000);
 const plotted=h.ctx.graphPoints(h.ctx.graphSpec('WFA',true),pts);
 assert.equal(plotted.points.length,4);assert.equal(plotted.excluded,1);
 assert.equal(plotted.points[2].o.z,growthEvaluate(term,{d:date(100),w:5000,l:58,h:38}).w.z);
 h.ctx.plotWho2();assert.match(h.get('i2').textContent,/4 titik digambar/);
 assert.ok(h.canvasCalls.some(c=>c[0]==='arc'));assert.ok(h.canvasCalls.some(c=>c[0]==='drawImage'));assert.equal(h.canvasCalls.filter(c=>c[0]==='moveTo').length,3);
});

test('Fenton 2025: both lossless chart assets match official downloaded PDF render hashes, no old mixed edition',()=>{
 for(const [sex,hash] of [['M','b98da16e557e2181316c72178f3a7b2b15de2a7f41ccd17fd246fac74becdced'],['F','25f451304d8149037ac76b72ae1619f5d23541f103c6e527f7b714f27e5eb1f1']]){
  const a=html.match(new RegExp('IMG'+sex+'="/api/growth-chart/([^"]+)"'));
  assert.ok(a);
  const bytes=readFileSync(new URL('../assets/private/growth-charts/'+a[1],import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
 }
 assert.match(html,/Grafik Fenton 2025 · pertumbuhan bayi prematur/);
 assert.doesNotMatch(html,/laki-laki Fenton 2013|edisi berbeda/);
 assert.match(html,/width="1224" height="1584"/);
});
test('Fenton 2025: exact daily PMA, gram-to-kg conversion and grid anchors agree for both sexes',()=>{
 const g=FENTON_VISUAL;
 for(const sex of ['M','F']){
  const row=(pma,m)=>({pre:true,sex,pma,m});
  let p=growthFentonPlot(row(280,{w:4500}),'w');
  near(p.x,162.5+(1092-162.5)*18/28);near(p.y,1419.5-(1419.5-447)*4.5/6.5);
  p=growthFentonPlot(row(350,{w:6500}),'w');near(p.x,g.x50);near(p.y,g.kg65);
  p=growthFentonPlot(row(350,{l:60}),'l');near(p.y,g.cm60);
  p=growthFentonPlot(row(280,{h:15}),'h');near(p.y,g.cm15);
  const early=growthFentonPlot(row(158,{w:500}),'w');
  const next=growthFentonPlot(row(159,{w:500}),'w');
  near(next.x-early.x,(g.x50-g.x22)/196);
  assert.ok('x' in growthFentonPlot(row(165,{l:30}),'l'));
 }
});
test('Fenton 2025: exact visual limits, no extrapolation, no term infants, missing or impossible metrics',()=>{
 const r=(pma,k,v,extra={})=>growthFentonPlot({pre:true,sex:'F',pma,m:{[k]:v},...extra},k);
 assert.match(r(157,'w',500).reason,/PMA/);assert.match(r(164,'l',30).reason,/PMA/);
 assert.match(r(351,'h',38).reason,/PMA/);assert.match(r(280,'w',7000).reason,/sumbu/);
 assert.match(r(280,'l',61).reason,/sumbu/);assert.match(r(280,'h',12).reason,/sumbu/);
 assert.match(r(280,'w',null).reason,/Belum/);
 assert.match(r(280,'w',3000,{pre:false}).reason,/Bukan/);
 assert.match(r(280,'w',3000,{sex:''}).reason,/Bukan/);
 assert.match(r(280,'w',3000,{pma:280.5}).reason,/Bukan/);
});
test('Fenton 2025: points and lines cannot cover chart source and official attribution',()=>{
 const p=growthFentonPlot({sex:'M',pre:true,pma:315,m:{w:700}},'w');
 assert.match(p.reason,/keterangan sumber/);
 assert.equal(growthFentonSegmentClear({x:700,y:1300},{x:900,y:1200}),false);
 assert.equal(growthFentonSegmentClear({x:700,y:900},{x:1000,y:800}),true);
 assert.equal(growthFentonSegmentClear({x:800,y:1300},{x:900,y:1300}),false);
});
test('Fenton 2025: graphical history visible through 50+0, chronological, excluded values explained; WHO policy preserved',()=>{
 const h=browserHarness({...pre,dt:date(67),bw0:1400,l0:40,h0:28,bw1:2900,l1:48,h1:34,w2:'WFA',wk:'WFA'});
 const male={name:'male',complete:true,naturalWidth:1224},female={name:'female',complete:true,naturalWidth:1224};
 h.ctx.IMG={M:male,F:female};
 h.ctx.log=[{d:date(137),w:7000,l:55,h:38},{d:date(60),w:2100,l:44,h:32},{d:date(138),w:5300,l:56,h:39}];
 h.ctx.renderFenton();
 assert.match(h.get('fentonPlotInfo').textContent,/Laki-laki · Fenton 2025 · BB 3, PB 4, LK 4 titik digambar. 4 ukuran tidak tergambar/);
 assert.match(h.get('fentonPlotRows').innerHTML,/50\+0/);assert.match(h.get('fentonPlotRows').innerHTML,/50\+1/);assert.match(h.get('fentonPlotRows').innerHTML,/Ukuran di luar sumbu gambar/);
 assert.match(h.get('fentonPlotRows').innerHTML,/PMA di luar cakupan kurva/);
 assert.equal(h.canvasCalls.filter(x=>x[0]==='arc').length,11);
 assert.ok(h.canvasCalls.some(x=>x[0]==='drawImage'&&x[1]===male));
 assert.equal(growthEvaluate(pre,{d:date(67),w:2900}).source,'WHO');
 assert.equal(growthColumns(pre,{d:date(66),w:2900}).zs,'');
 h.get('sex').value='F';h.ctx.renderFenton();assert.ok(h.canvasCalls.some(x=>x[0]==='drawImage'&&x[1]===female));
 h.get('gw').value='40';h.ctx.renderFenton();assert.match(h.get('fentonPlotInfo').textContent,/bayi cukup bulan/);
 h.get('sex').value='';h.ctx.renderFenton();assert.match(h.get('fentonPlotInfo').textContent,/Pilih jenis kelamin/);
});
test('Fenton 2025: a late image load cannot replace more recent selected sex or render state',()=>{
 const h=browserHarness({...pre,dt:date(14),bw0:1400,l0:40,h0:28,bw1:1600,l1:41,h1:29});
 const male={name:'male',complete:false,naturalWidth:0},female={name:'female',complete:true,naturalWidth:1224};
 h.ctx.IMG={M:male,F:female};h.ctx.renderFenton();
 assert.equal(typeof male.onload,'function');
 h.get('sex').value='F';h.ctx.renderFenton();
 male.naturalWidth=1224;male.onload();
 assert.equal(h.canvasCalls.filter(x=>x[0]==='drawImage'&&x[1]===male).length,0);
 assert.equal(h.canvasCalls.filter(x=>x[0]==='drawImage'&&x[1]===female).length,1);
});

test('Fenton graph filter displays the selected metric without changing measurements or WHO scores',()=>{
 const h=browserHarness({...pre,dt:date(14),bw0:1400,l0:40,h0:28,bw1:1600,l1:41,h1:29});
 h.ctx.IMG={M:{complete:true,naturalWidth:1224},F:{complete:true,naturalWidth:1224}};
 h.get('fentonMetric').value='w';h.ctx.renderFenton();
 assert.match(h.get('fentonPlotInfo').textContent,/BB 2 titik digambar/);
 assert.doesNotMatch(h.get('fentonPlotInfo').textContent,/PB|LK/);
 assert.equal(h.canvasCalls.filter(x=>x[0]==='arc').length,2);
 assert.match(h.get('fentonPlotRows').innerHTML,/Disembunyikan oleh filter/);
 h.get('fentonMetric').value='all';h.ctx.renderFenton();
 assert.match(h.get('fentonPlotInfo').textContent,/BB 2, PB 2, LK 2/);
 assert.equal(h.canvasCalls.filter(x=>x[0]==='arc').length,8);
 assert.equal(growthColumns(pre,{d:date(14),w:1600}).zs,'');
});

test('WHO overlay: 18 calibrated source images preserve the original charts, and WFL/WFH use distinct references',()=>{
 const h=browserHarness(),fixtures=JSON.parse(read('./fixtures/WHO-visual-anchors.json'));
 const data=vm.runInContext('WHO_ORIGINAL',h.ctx),g=vm.runInContext('WHO_VISUAL',h.ctx);
 assert.equal(Object.keys(fixtures).length,18);
 assert.equal(Object.keys(g).length,18);
 for(const [key,ref] of Object.entries(fixtures)){
  const [group,name]=key.split('-'),bytes=readFileSync(new URL('../assets/private/growth-charts/'+data[group][name].split('/').at(-1),import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),ref.sha256,key);
  assert.deepEqual(Array.from(g[key].size),ref.size);
 }
 for(const sx of ['M','F']){
  assert.equal(h.ctx.whoChartKey('WFL',true,sx),'WC6-WFL'+sx);
  assert.equal(h.ctx.whoChartKey('WFL',false,sx),'WC6-WFL'+sx);
  assert.equal(h.ctx.whoChartKey('WFH',false,sx),'WCH-WFH'+sx);
  assert.equal(h.ctx.whoChartKey('WFH',true,sx),null);
 }
 assert.doesNotMatch(html,/id="whoMode_(short|long)"/);
 assert.equal(h.ctx.whoChartKey('WFA',true,''),null);
});

test('WHO overlay: 1014 pixel samples across ±2 and median curves align with previously verified LMS values',()=>{
 const h=browserHarness(),fixtures=JSON.parse(read('./fixtures/WHO-visual-anchors.json'));
 const visual=vm.runInContext('WHO_VISUAL',h.ctx);
 let n=0;
 for(const [key,ref] of Object.entries(fixtures)){
  const [,name]=key.split('-'),sx=name.at(-1),t=name.slice(0,-1),g=visual[key];
  for(const [x,z,px,py] of ref.samples){
   const lms=['WFL','WFH'].includes(t)?growthWeightLengthLms(sx,x,t==='WFH'):growthLms(({WFA:'BBU',LFA:'TBU',HC:'LKU',BMI:'IMTU'})[t]+sx,x);
   const xy=h.ctx.whoVisualPoint(g,{x,y:growthCentile(lms,z)});
   assert.ok(xy,key);near(xy.x,px,0.55);near(xy.y,py,3.1);n++;
  }
 }
 assert.equal(n,1014);
});

test('WHO overlay: every supported selection renders the original image and respects visual limits without clamping',()=>{
 const h=browserHarness({...term,dt:date(100),bw0:3350,l0:50,h0:34,bw1:6000,l1:60,h1:40,w2:'WFA',wk:'WFA'});
 for(const sx of ['M','F'])for(const [short,types] of [[true,['WFA','LFA','HC','WFL']],[false,['WFA','LFA','HC','BMI','WFL','WFH']]]){
  h.get('sex').value=sx;
  const control=short?'w2':'wk',cid=short?'c2':'cw',info=short?'i2':'i5';
  for(const t of types){
   h.get(control).value=t;const start=h.canvasCalls.length;
   h.ctx[short?'plotWho2':'plotWho']();
   assert.equal(h.get(cid).dataset.whoReady,'1',sx+' '+t);
   assert.match(h.get(info).textContent,/Bagan WHO asli/);
   const calls=h.canvasCalls.slice(start);
   assert.equal(calls.filter(c=>c[0]==='drawImage').length,1);
   assert.ok(calls.some(c=>c[0]==='clip'));
   const g=vm.runInContext('WHO_VISUAL',h.ctx)[h.ctx.whoChartKey(t,short,sx)];
   const x0=g.x[0][0],x1=g.x.at(-1)[0],y0=g.y[0][0],y1=g.y.at(-1)[0];
   for(const [x,y] of [[x0-0.001,y0],[x0,y0-0.001],[x1+0.001,y1],[x1,y1+0.001],[NaN,y0]])assert.equal(h.ctx.whoVisualPoint(g,{x,y}),null);
   const a=h.ctx.whoVisualPoint(g,{x:x0,y:y0});near(a.x,g.x[0][1]);near(a.y,g.y[0][1]);
   const b=h.ctx.whoVisualPoint(g,{x:x1,y:y1});near(b.x,g.x.at(-1)[1]);near(b.y,g.y.at(-1)[1]);
  }
 }
});

test('WHO overlay: no extrapolation after nominal age 60 months; valid numeric score remains unchanged',()=>{
 const h=browserHarness({...term,dt:date(WHO_MAX_DAY),bw0:3300,l0:50,h0:34,bw1:18000,l1:110,h1:48,wk:'WFA'});
 const p=growthEvaluate(term,{d:date(WHO_MAX_DAY),w:18000,l:110,h:48});assert.ok(p.w&&!p.w.flag);
 h.ctx.plotWho([{...p,d:date(WHO_MAX_DAY)}]);
 assert.match(h.get('i5').textContent,/1 pengukuran valid berada di luar skala gambar/);
 assert.equal(h.canvasCalls.filter(c=>c[0]==='arc').length,0);
 assert.ok(growthColumns(term,{d:date(WHO_MAX_DAY),w:18000}).zw!=='');
});

test('WHO overlay: asynchronous stale images cannot replace current chart; print waits for pending draw',()=>{
 const h=browserHarness({...term,dt:date(100),bw0:3350,bw1:6000,w2:'WFA',wk:'WFA'});
 h.MockImage.prototype.delay=true;
 h.ctx.plotWho2();const old=h.images.at(-1),oldLoad=old.onload;
 assert.equal(h.get('c2').dataset.whoReady,'0');
 h.get('sex').value='F';h.get('w2').value='HC';h.ctx.plotWho2();const current=h.images.at(-1);
 const count=()=>h.canvasCalls.filter(c=>c[0]==='drawImage').length;
 const n=count();old.complete=true;oldLoad();assert.equal(count(),n);
 current.complete=true;current.onload();assert.equal(count(),n+1);
 assert.equal(h.get('c2').dataset.whoReady,'1');assert.match(h.get('i2').textContent,/Perempuan/);
 oldLoad();assert.equal(count(),n+1);
 h.get('w2').value='WFA';h.ctx.plotWho2();const bad=h.images.at(-1);bad.naturalWidth=0;bad.complete=true;bad.onload();
 assert.equal(h.get('c2').dataset.whoReady,'error');assert.match(h.get('i2').textContent,/gagal dimuat/);
 assert.match(html,/calc\(\);if\(\['c2','cw'\].some\(id=>\$\(id\).dataset.whoReady==='0'\)\)/);
});
