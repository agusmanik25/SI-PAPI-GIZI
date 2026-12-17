'use strict';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {KEYS,HDR_PASIEN,HDR_UKUR} from '../src/schema.js';
import {planWrite,readRows,findRecord,serialize,makeSheets} from '../src/sheets.js';
const actor={username:'tester.a',uid:'test-uid-a'};
const other={username:'tester.b',uid:'test-uid-b'};
const example={...Object.fromEntries(KEYS.map(k=>[k,''])),rm:'TEST-001',nm:'Bayi Fiktif',bk:'A',sex:'M',dob:'2026-12-01',dt:'2026-12-02'};
const f2={...example,rm:'TEST-002'};
const log=[{d:'2026-12-02',w:2000,l:40,h:30}];
const row=(f)=>KEYS.map(k=>f[k]).concat(['2026-12-02T00:00:00.000Z',f.bk]);
const measurement=[example.rm,example.nm,'2026-12-02',2000,40,30,'A'];
const state={p:readRows([HDR_PASIEN,row(example),row(f2)],HDR_PASIEN),m:readRows([HDR_UKUR,measurement,['TEST-002','Bayi fiktif','2026-12-02',2000,40,30,'A']],HDR_UKUR),pId:1,mId:2,mNextRow:3,mGridRows:100};
test('schema mismatch throws without modifying',()=>assert.throws(()=>readRows([['wrong']],HDR_PASIEN),{status:503}));
test('new record conflict blocks overwrite',()=>assert.throws(()=>planWrite(state,example,log,'','test',actor),{status:409}));
test('loaded version permits atomic changes to matching rows only',()=>{
 const r=serialize(findRecord(state.p,state.m,example.rm,'A'));
 assert.equal(r.log.length,1);
 const p=planWrite(state,{...example,nm:'=1+1'},[{...log[0],w:2100}],r.version,'test',actor);
 assert.equal(p.requests.length,2);
 assert.equal(p.requests[0].updateCells.range.startRowIndex,1);
 assert.equal(p.requests[0].updateCells.rows[0].values[1].userEnteredValue.stringValue,'=1+1');
 assert.equal(p.requests[1].updateCells.range.startRowIndex,1);
 assert.throws(()=>planWrite(state,example,log,'a'.repeat(64),'test',actor),{status:409});
});
test('missing or invalid input rejected',()=>assert.throws(()=>planWrite(state,{...example,dob:'2026-02-31'},log,'','test',actor),{status:400}));
test('append and clear only matching records',()=>{
 const r=serialize(findRecord(state.p,state.m,example.rm,'A'));
 const p=planWrite(state,example,[],r.version,'test',actor);
 assert.equal(p.requests[1].updateCells.rows[0].values.length,18);
 assert.deepEqual(p.requests[1].updateCells.rows[0].values[0],{});
 const q=planWrite(state,{...example,rm:'TEST-003'},log,'','test',actor);
 assert.equal(q.requests[0].appendCells.sheetId,1);
 assert.equal(q.requests[1].updateCells.range.sheetId,2);
});
test('uncertain write retains lock; no patient data leaked',async()=>{
 let deleted=false, created=false;
 const lock={acquire:async()=>{created=true;return{id:'test'}},release:async()=>{deleted=true}};
 const transport=async(s)=>{if(s.startsWith('?'))return{properties:{title:'Test'},sheets:[{properties:{title:'Pasien',sheetId:1}},{properties:{title:'Pengukuran',sheetId:2,gridProperties:{rowCount:100,columnCount:18}}}]};
 if(s.startsWith('/values'))return{valueRanges:[{values:[HDR_PASIEN]},{values:[HDR_UKUR]}]};throw Error('network');};
 const api=makeSheets({lock,transport});
 await assert.rejects(api.dispatch('savePatient',[example,log,''],actor));
 assert.equal(created,true);assert.equal(deleted,false);
});
const rawCells=row=>row.values.map(v=>v.userEnteredValue?.stringValue??v.userEnteredValue?.numberValue??'');
const audit=values=>values.slice(-4);
test('new rows receive server actor in both sheets',()=>{
 const f={...example,rm:'NEW-001',username:'forged',uid:'forged'};
 const q=planWrite(state,f,log,'','stamp',actor);
 for(const req of q.requests){const vals=rawCells((req.appendCells||req.updateCells).rows[0]);assert.deepEqual(audit(vals),[actor.username,actor.uid,actor.username,actor.uid]);}
});
test('legacy creator unknown remains blank and modified measurement records last actor',()=>{
 const r=serialize(findRecord(state.p,state.m,example.rm,'A'));
 const p=planWrite(state,example,[{...log[0],w:2050}],r.version,'stamp',other);
 for(const req of p.requests)assert.deepEqual(audit(rawCells(req.updateCells.rows[0])),['','',other.username,other.uid]);
});
test('existing input identity preserved, unchanged measurement untouched on subsequent save',()=>{
 const initial=planWrite(state,{...example,rm:'NEW-001'},log,'','first',actor);
 const pat=rawCells(initial.requests[0].appendCells.rows[0]),measure=rawCells(initial.requests[1].updateCells.rows[0]);
 const snapshot={p:readRows([HDR_PASIEN,pat],HDR_PASIEN),m:readRows([HDR_UKUR,measure],HDR_UKUR),pId:1,mId:2,mNextRow:2,mGridRows:100};
 const f={...example,rm:'NEW-001'},version=serialize(findRecord(snapshot.p,snapshot.m,f.rm,'A')).version;
 const unchanged=planWrite(snapshot,f,log,version,'second',other);
 assert.equal(unchanged.requests.length,1);
 assert.deepEqual(audit(rawCells(unchanged.requests[0].updateCells.rows[0])),[actor.username,actor.uid,other.username,other.uid]);
 const changed=planWrite(snapshot,f,[{...log[0],w:2200}],version,'third',other);
 assert.deepEqual(audit(rawCells(changed.requests[1].updateCells.rows[0])),[actor.username,actor.uid,other.username,other.uid]);
});
test('measurement date changes/ordering do not wrongly transfer original creator',()=>{
 const initial=planWrite(state,{...example,rm:'NEW-002'},log,'','first',actor);
 const pat=rawCells(initial.requests[0].appendCells.rows[0]),measure=rawCells(initial.requests[1].updateCells.rows[0]);
 const snapshot={p:readRows([HDR_PASIEN,pat],HDR_PASIEN),m:readRows([HDR_UKUR,measure],HDR_UKUR),pId:1,mId:2,mNextRow:2,mGridRows:100};
 const f={...example,rm:'NEW-002'},version=serialize(findRecord(snapshot.p,snapshot.m,f.rm,'A')).version;
 const added=planWrite(snapshot,f,[{...log[0],d:'2026-12-01'},log[0]],version,'second',other);
 assert.equal(added.requests.length,2);assert.deepEqual(audit(rawCells(added.requests[1].updateCells.rows[0])),[other.username,other.uid,other.username,other.uid]);
 const removed=planWrite(snapshot,f,[{...log[0],d:'2026-12-03'}],version,'third',other);
 assert.equal(removed.requests.length,3);
 assert.equal(rawCells(removed.requests[1].updateCells.rows[0]).every(v=>v===''),true);
 assert.deepEqual(audit(rawCells(removed.requests[2].updateCells.rows[0])),[other.username,other.uid,other.username,other.uid]);
});
test('save rejects missing actor and old or partial audit headers',()=>{
 assert.throws(()=>planWrite(state,{...example,rm:'NEW'},log,'','stamp'),{status:409});
 assert.throws(()=>planWrite(state,{...example,rm:'NEW'},log,'','stamp',{username:'forged\n',uid:'x'}),{status:409});
 assert.throws(()=>readRows([HDR_PASIEN.slice(0,19)],HDR_PASIEN),{status:503});
 assert.throws(()=>readRows([HDR_UKUR.slice(0,17)],HDR_UKUR),{status:503});
});

test('explicit measurement range writes A:R, extends grid if needed and avoids occupied rows without RM',()=>{
 const s={...state,mNextRow:5,mGridRows:5};
 const q=planWrite(s,{...example,rm:'TEST-GRID'},log,'','stamp',actor);
 assert.deepEqual(q.requests[1],{appendDimension:{sheetId:2,dimension:'ROWS',length:1}});
 assert.deepEqual(q.requests[2].updateCells.range,{sheetId:2,startRowIndex:5,endRowIndex:6,startColumnIndex:0,endColumnIndex:18});
 assert.deepEqual(audit(rawCells(q.requests[2].updateCells.rows[0])),[actor.username,actor.uid,actor.username,actor.uid]);
});
function mockSheet({dropAudit=false,dropRow=false}={}){
 const tabs={1:[HDR_PASIEN.slice()],2:[HDR_UKUR.slice()]};
 let locked=false,requests=[];
 const lock={acquire:async()=>{assert.equal(locked,false);locked=true;return{id:'lk'};},release:async()=>{locked=false;}};
 async function transport(path,body){
  if(path.startsWith('?'))return{properties:{title:'Mock'},sheets:[{properties:{title:'Pasien',sheetId:1,gridProperties:{rowCount:100,columnCount:23}}},{properties:{title:'Pengukuran',sheetId:2,gridProperties:{rowCount:100,columnCount:18}}}]};
  if(path.startsWith('/values'))return{valueRanges:[{values:structuredClone(tabs[1])},{values:structuredClone(tabs[2])}]};
  assert.equal(path,':batchUpdate');requests=body.requests;
  for(const req of body.requests){
   if(req.appendCells){const {sheetId,rows}=req.appendCells;for(const row of rows)tabs[sheetId].push(rawCells(row));}
   else if(req.updateCells){const {range:r,rows}=req.updateCells;
    for(let i=0;i<rows.length;i++){
     if(dropRow&&r.sheetId===2)continue;
     const value=rawCells(rows[i]);tabs[r.sheetId][r.startRowIndex+i]=dropAudit&&r.sheetId===2?value.slice(0,14):value;
    }
   }
  }
  return {};
 }
 return{lock,transport,tabs,locked:()=>locked,requests:()=>requests};
}
test('save readback verifies exact attribution in both sheets and reports count',async()=>{
 const h=mockSheet();const api=makeSheets(h);
 const result=await api.dispatch('savePatient',[example,log,''],actor);
 assert.equal(result.measurementCount,1);assert.equal(result.measurementsChanged,1);
 assert.deepEqual(h.tabs[2][1].slice(14),[actor.username,actor.uid,actor.username,actor.uid]);
 assert.equal(h.locked(),false);
 const next=await api.dispatch('savePatient',[example,log,result.version],other);
 assert.equal(next.measurementsChanged,0);assert.equal(h.tabs[2][1][14],actor.username);
});
test('readback refuses success when measurement metadata is missing or row absent; retains lock',async()=>{
 for(const options of [{dropAudit:true},{dropRow:true}]){
  const h=mockSheet(options);
  await assert.rejects(makeSheets(h).dispatch('savePatient',[example,log,''],actor),{status:503,message:/identitas pencatat belum terverifikasi/});
  assert.equal(h.locked(),true);
 }
});
test('frontend and backend protocol versions agree',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../assets/private/status-gizi.html',import.meta.url),'utf8');
 const h=mockSheet();const {ver}=await makeSheets(h).dispatch('ping',[]);
 assert.ok(html.includes("const APP_VER='"+ver+"';"));
});
test('v145 monitoring dashboard only returns aggregate counts and trends',async()=>{
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 // existing header order from schema: No.RM, twins index and measurement date
 const p=Array(HDR_PASIEN.length).fill(''),m=Array(HDR_UKUR.length).fill('');
 p[0]='RM-SECRET';p[1]='NAMA-SECRET';p[18]='1';m[0]=p[0];m[1]=p[1];m[2]=today;m[6]='1';
 const transport=async path=>path.startsWith('?')?{properties:{title:'Test'},sheets:[{properties:{title:'Pasien',sheetId:1}},{properties:{title:'Pengukuran',sheetId:2,gridProperties:{rowCount:100}}}]}:{valueRanges:[{values:[HDR_PASIEN,p]},{values:[HDR_UKUR,m]}]};
 const r=await makeSheets({transport,lock:{acquire:()=>{throw Error('must not write');}}}).dispatch('summaryMonitoring',[{period:'month'}]);
 assert.equal(r.patients,1);assert.equal(r.patientsInPeriod,1);assert.equal(r.measurements,1);assert.equal(r.series[0].count,1);assert.ok(!JSON.stringify(r).includes('SECRET'));
});

test('v146 legacy measurements retain numeric values and the blank/zero convention; corrupt values fail closed',()=>{
 const read=(w,l,h)=>serialize(findRecord(state.p,readRows([HDR_UKUR,[example.rm,example.nm,'2026-12-02',w,l,h,'A']],HDR_UKUR),example.rm,'A'));
 assert.deepEqual(read('2000.5',0,'').log,[{d:'2026-12-02',w:2000.5,l:0,h:0}]);
 for(const bad of ['#VALUE!','garbage','0x20',true,-2,Infinity,NaN,1e10])for(const i of [0,1,2]){
  const values=[2000,40,30];values[i]=bad;
  assert.throws(()=>read(...values),{status:409});
 }
});
