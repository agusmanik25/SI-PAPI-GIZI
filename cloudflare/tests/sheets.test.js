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
const state={p:readRows([HDR_PASIEN,row(example),row(f2)],HDR_PASIEN),m:readRows([HDR_UKUR,measurement,['TEST-002','Bayi fiktif','2026-12-02',2000,40,30,'A']],HDR_UKUR),pId:1,mId:2};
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
 assert.equal(q.requests[1].appendCells.sheetId,2);
});
test('uncertain write retains lock; no patient data leaked',async()=>{
 let deleted=false, created=false;
 const lock={acquire:async()=>{created=true;return{id:'test'}},release:async()=>{deleted=true}};
 const transport=async(s)=>{if(s.startsWith('?'))return{properties:{title:'Test'},sheets:[{properties:{title:'Pasien',sheetId:1}},{properties:{title:'Pengukuran',sheetId:2}}]};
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
 for(const req of q.requests){const vals=rawCells(req.appendCells.rows[0]);assert.deepEqual(audit(vals),[actor.username,actor.uid,actor.username,actor.uid]);}
});
test('legacy creator unknown remains blank and modified measurement records last actor',()=>{
 const r=serialize(findRecord(state.p,state.m,example.rm,'A'));
 const p=planWrite(state,example,[{...log[0],w:2050}],r.version,'stamp',other);
 for(const req of p.requests)assert.deepEqual(audit(rawCells(req.updateCells.rows[0])),['','',other.username,other.uid]);
});
test('existing input identity preserved, unchanged measurement untouched on subsequent save',()=>{
 const initial=planWrite(state,{...example,rm:'NEW-001'},log,'','first',actor);
 const pat=rawCells(initial.requests[0].appendCells.rows[0]),measure=rawCells(initial.requests[1].appendCells.rows[0]);
 const snapshot={p:readRows([HDR_PASIEN,pat],HDR_PASIEN),m:readRows([HDR_UKUR,measure],HDR_UKUR),pId:1,mId:2};
 const f={...example,rm:'NEW-001'},version=serialize(findRecord(snapshot.p,snapshot.m,f.rm,'A')).version;
 const unchanged=planWrite(snapshot,f,log,version,'second',other);
 assert.equal(unchanged.requests.length,1);
 assert.deepEqual(audit(rawCells(unchanged.requests[0].updateCells.rows[0])),[actor.username,actor.uid,other.username,other.uid]);
 const changed=planWrite(snapshot,f,[{...log[0],w:2200}],version,'third',other);
 assert.deepEqual(audit(rawCells(changed.requests[1].updateCells.rows[0])),[actor.username,actor.uid,other.username,other.uid]);
});
test('measurement date changes/ordering do not wrongly transfer original creator',()=>{
 const initial=planWrite(state,{...example,rm:'NEW-002'},log,'','first',actor);
 const pat=rawCells(initial.requests[0].appendCells.rows[0]),measure=rawCells(initial.requests[1].appendCells.rows[0]);
 const snapshot={p:readRows([HDR_PASIEN,pat],HDR_PASIEN),m:readRows([HDR_UKUR,measure],HDR_UKUR),pId:1,mId:2};
 const f={...example,rm:'NEW-002'},version=serialize(findRecord(snapshot.p,snapshot.m,f.rm,'A')).version;
 const added=planWrite(snapshot,f,[{...log[0],d:'2026-12-01'},log[0]],version,'second',other);
 assert.equal(added.requests.length,2);assert.deepEqual(audit(rawCells(added.requests[1].appendCells.rows[0])),[other.username,other.uid,other.username,other.uid]);
 const removed=planWrite(snapshot,f,[{...log[0],d:'2026-12-03'}],version,'third',other);
 assert.equal(removed.requests.length,3);
 assert.equal(rawCells(removed.requests[1].updateCells.rows[0]).every(v=>v===''),true);
 assert.deepEqual(audit(rawCells(removed.requests[2].appendCells.rows[0])),[other.username,other.uid,other.username,other.uid]);
});
test('save rejects missing actor and old or partial audit headers',()=>{
 assert.throws(()=>planWrite(state,{...example,rm:'NEW'},log,'','stamp'),{status:409});
 assert.throws(()=>planWrite(state,{...example,rm:'NEW'},log,'','stamp',{username:'forged\n',uid:'x'}),{status:409});
 assert.throws(()=>readRows([HDR_PASIEN.slice(0,19)],HDR_PASIEN),{status:503});
 assert.throws(()=>readRows([HDR_UKUR.slice(0,17)],HDR_UKUR),{status:503});
});
