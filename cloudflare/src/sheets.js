'use strict';
import { createHash } from 'node:crypto';
import { Problem } from './errors.js';
import { pediatricAge } from './pediatric-preview.js';
import { KEYS,HDR_PASIEN,HDR_UKUR } from './schema.js';
import { growthContext,growthNumber,growthMeasures,growthColumns,growthToday } from './monitoring-growth.js';
const key = (v) => String(v ?? '').replace(/[\s|]/g,'').toUpperCase();
const txt = v => String(v ?? '');
const signature = (p, rows) => createHash('sha256').update(JSON.stringify([p,rows])).digest('hex');
const date = v => typeof v === 'number' ? new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000).toISOString().slice(0,10) : txt(v);
const goodDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const match = (r,rm,bk,i) => key(r[0])===rm && key(r[i])===bk;
const cells = values => ({values:values.map(v=> v==='' || v===null || v===undefined ? {} : {userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}})});
const invalid = () => { throw new Problem(400,'Data masukan tidak valid. Periksa formulir.'); };
const safeNum = x => x===null || x==='' || x===undefined ? '' : typeof x==='number' && Number.isFinite(x) && Math.abs(x)<=1e9 ? x : invalid();
function checkInput(f,log,version) {
  if(!f || typeof f!=='object' || Array.isArray(f) || !Array.isArray(log) || log.length>200 || typeof version!=='string' || (version!==''&&!/^[a-f0-9]{64}$/.test(version))) invalid();
  for(const k of [...KEYS,'bk']) if(typeof f[k]!=='string'||f[k].length>(k==='nm'?200:120)) invalid();
  const rm=key(f.rm), bk=key(f.bk);
  if(!rm||!f.nm.trim()||!['M','F'].includes(f.sex)||!goodDate(f.dob)||!goodDate(f.dt)||f.dt<f.dob||f.dt>growthToday()) invalid();
  // Preserve incomplete historic forms, but do not use an absent GA or invalid values for growth scoring.
  if(f.gw!==''&&!growthContext(f,f.dt)) invalid();
  if(f.gd!==''&&(!Number.isInteger(growthNumber(f.gd))||growthNumber(f.gd)>6)) invalid();
  if(!growthMeasures({w:f.bw0,l:f.l0,h:f.h0})||!growthMeasures({w:f.bw1,l:f.l1,h:f.h1})) invalid();
  for(const k of ['gain','td'])if(f[k]!==''&&growthNumber(f[k])===null)invalid();

  const seen=new Set();
  for(const e of log) {
    if(!e || !goodDate(e.d) || e.d<f.dob || e.d>growthToday() || seen.has(e.d) || !growthMeasures(e)) invalid();
    seen.add(e.d);
    for(const k of ['w','l','h','pma','xc','zw','zl','zh','zwl']) safeNum(e[k]);
    if((e.w||0)<0||(e.l||0)<0||(e.h||0)<0) invalid();
    if(e.zs!==undefined && e.zs!=='' && !['WHO','Fenton'].includes(e.zs)) invalid();
  }
  return {rm,bk};
}
function readRows(values,header) {
  if (!values || header.some((h,i)=>txt(values[0]?.[i]).trim()!==h)) throw new Problem(503,'Struktur kolom spreadsheet tidak sesuai. Hubungi administrator.');
  if(values.length>2001) throw new Problem(503,'Jumlah baris melebihi batas uji. Hubungi administrator.');
  return values.slice(1).map((cells,i)=>({row:i+1,cells})).filter(x=>txt(x.cells[0]).trim());
}
function findRecord(p,m,rm,bk) {
  const rows=p.filter(x=>match(x.cells,rm,bk,18));
  if(rows.length>1) throw new Problem(409,'Terdapat kunci pasien ganda. Hubungi administrator.');
  const measurements=m.filter(x=>match(x.cells,rm,bk,6));
  return {patient:rows[0],measurements,version:rows.length?signature(rows[0].cells,measurements.map(x=>x.cells)):''};
}
function storedMeasurement(v) {
  // Keep the legacy blank/zero display convention, but never hide corrupt source values.
  if(v===null || v===undefined || (typeof v==='string' && !v.trim())) return 0;
  const n=typeof v==='number'||(typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()))?Number(v):NaN;
  if(!Number.isFinite(n)||n<0||n>1e9) throw new Problem(409,'Nilai pengukuran lama tidak valid. Hubungi administrator. Tidak ada data yang diubah.');
  return n;
}
function serialize(record) {
  if(!record.patient) return null;
  const r=record.patient.cells;
  const f=Object.fromEntries(KEYS.map((k,i)=>[k,k==='dob'||k==='dt'?date(r[i]):txt(r[i])]));
  f.rm=key(r[0]); f.bk=key(r[18]);
  const log=record.measurements.map(x=>{const a=x.cells;return {d:date(a[2]),w:storedMeasurement(a[3]),l:storedMeasurement(a[4]),h:storedMeasurement(a[5])};}).sort((a,b)=>a.d.localeCompare(b.d));
  if(!goodDate(f.dob)||!goodDate(f.dt)||log.some(e=>!goodDate(e.d)||[e.w,e.l,e.h].some(v=>!Number.isFinite(v)||v<0))) throw new Problem(409,'Format tanggal atau pengukuran lama perlu diperiksa administrator.');
  const recorder={patient:txt(r[19]),measurements:Object.fromEntries(record.measurements.filter(x=>txt(x.cells[14])).map(x=>[date(x.cells[2]),txt(x.cells[14])]))};
  return {f,log,version:record.version,...(recorder.patient||Object.keys(recorder.measurements).length?{recorder}:{})};
}
function validateActor(actor){
  if(!actor||typeof actor.uid!=='string'||!actor.uid||actor.uid.length>128||/[\/\u0000-\u001f]/.test(actor.uid)||
     typeof actor.username!=='string'||!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(actor.username))
    throw new Problem(409,'Identitas pencatat belum dapat diverifikasi. Hubungi administrator.');
}
const actorCells=actor=>[actor.username,actor.uid];
function provenance(existing,offset,actor){
  // Legacy rows have unknown original creator: never backfill with current user.
  return [...(existing?[txt(existing[offset]),txt(existing[offset+1])]:actorCells(actor)),...actorCells(actor)];
}
function sameMeasurement(a,b){
  for(let i=0;i<14;i++){
    if(i===2){if(date(a[i])!==date(b[i]))return false;}
    else if([3,4,5,7,8,9,10,11,12].includes(i)){
      const x=txt(a[i]),y=txt(b[i]);
      if(x===''||y===''){if(x!==y)return false;}
      else if(!Number.isFinite(Number(x))||Number(x)!==Number(y))return false;
    }else if(txt(a[i])!==txt(b[i]))return false;
  }
  return true;
}
function planWrite({p,m,pId,mId,mNextRow,mGridRows},f,log,version,stamp,actor) {
  validateActor(actor);
  const {rm,bk}=checkInput(f,log,version);
  const record=findRecord(p,m,rm,bk);
  if(record.version!==version || (!record.patient && record.measurements.length)) throw new Problem(409,'Data sudah ada atau berubah. Muat ulang pasien sebelum menyimpan; tidak ada data yang ditimpa.');
  const pValues=KEYS.map(k=>k==='rm'?rm:f[k]).concat([stamp,bk],provenance(record.patient?.cells,19,actor));
  const oldByDate=new Map(record.measurements.map(x=>[date(x.cells[2]),x.cells]));
  const oldPatient=record.patient?.cells;
  const sameGrowthBasis=oldPatient&&txt(oldPatient[2])===f.sex&&date(oldPatient[3])===f.dob&&txt(oldPatient[4])===f.gw&&txt(oldPatient[5])===f.gd;
  const mValues=log.map(e=>{
    const old=oldByDate.get(e.d);
    const sameRaw=old&&[3,4,5].every((i,j)=>storedMeasurement(old[i])===Number(e[['w','l','h'][j]]||0));
    // A routine save is not a data migration. Retain historic scores and blank cells
    // on unchanged measurements. New/edited measurements use server-derived values only.
    if(sameGrowthBasis&&sameRaw)return [rm,f.nm,e.d,...Array.from({length:3},(_,i)=>old[i+3]??''),bk,...Array.from({length:7},(_,i)=>old[i+7]??'')];
    if(![e.w,e.l,e.h].some(v=>typeof v==='number'&&v>0))invalid();
    const z=growthColumns(f,e);
    return [rm,f.nm,e.d,safeNum(e.w),safeNum(e.l),safeNum(e.h),bk,z.pma,z.xc,z.zw,z.zl,z.zh,z.zwl,z.zs];
  });
  const update=(id,row,values)=>({updateCells:{range:{sheetId:id,startRowIndex:row,endRowIndex:row+1,startColumnIndex:0,endColumnIndex:values.length},rows:[cells(values)],fields:'userEnteredValue'}});
  const append=(id,values)=>({appendCells:{sheetId:id,rows:values.map(cells),fields:'userEnteredValue'}});
  const requests=[record.patient?update(pId,record.patient.row,pValues):append(pId,[pValues])];
  // Match by measurement date, not array position: a new/removed/reordered date
  // cannot inherit another date's creator. Keep unchanged rows completely intact.
  const next=new Map(mValues.map(v=>[v[2],v])), seen=new Set(), expected=new Map();
  let measurementWrites=0;
  for(const old of record.measurements){
    const d=date(old.cells[2]);
    if(seen.has(d)||!goodDate(d))throw new Problem(409,'Tanggal pengukuran lama ganda atau tidak valid. Hubungi administrator.');
    seen.add(d);
    const v=next.get(d);next.delete(d);
    if(!v){requests.push(update(mId,old.row,Array(HDR_UKUR.length).fill('')));measurementWrites++;}
    else if(!sameMeasurement(old.cells,v)){
      const full=v.concat(provenance(old.cells,14,actor));
      requests.push(update(mId,old.row,full));expected.set(d,full.slice(14));measurementWrites++;
    }else expected.set(d,Array.from({length:4},(_,i)=>txt(old.cells[14+i])));
  }
  if(next.size){
    // Use explicit A:R row ranges instead of AppendCells for measurements.
    // mNextRow includes all occupied rows, including ones without an RM.
    if(!Number.isInteger(mNextRow)||mNextRow<1||!Number.isInteger(mGridRows)||mNextRow>mGridRows||
       m.some(x=>x.row>=mNextRow)||mNextRow+next.size>2001)
      throw new Problem(503,'Batas atau struktur baris Pengukuran tidak sesuai. Hubungi administrator.');
    const end=mNextRow+next.size;
    if(end>mGridRows)requests.push({appendDimension:{sheetId:mId,dimension:'ROWS',length:end-mGridRows}});
    const newRows=[...next.values()].map(v=>{
      const full=v.concat(provenance(null,14,actor));
      expected.set(v[2],full.slice(14));return cells(full);
    });
    requests.push({updateCells:{range:{sheetId:mId,startRowIndex:mNextRow,endRowIndex:end,startColumnIndex:0,endColumnIndex:18},
      rows:newRows,fields:'userEnteredValue'}});
    measurementWrites+=next.size;
  }
  return {requests,rm,bk,stamp,measurementWrites,expected,patientAudit:pValues.slice(19)};
}
const patientList=p=>p.map(x=>x.cells).sort((a,b)=>txt(b[17]).localeCompare(txt(a[17])));
const patientOption=r=>({rm:key(r[0]),nm:txt(r[1]),bk:key(r[18])});
function makeSheets({transport,lock,restrictUnderFive=false}) {
  const underFive=(birth,exam)=>{const a=pediatricAge(birth,exam);return !!a&&a.months<60;};
  const request=transport;
  async function snapshot() {
    const meta=await request('?fields=properties(title),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))');
    const tabs=meta.sheets||[];
    const pId=tabs.find(s=>s.properties.title==='Pasien')?.properties.sheetId;
    const mProps=tabs.find(s=>s.properties.title==='Pengukuran')?.properties;
    const mId=mProps?.sheetId;
    if(!Number.isInteger(pId)||!Number.isInteger(mId)) throw new Problem(503,'Sheet Pasien dan Pengukuran harus tersedia.');
    const data=await request('/values:batchGet?ranges=Pasien!A1:W&ranges=Pengukuran!A1:R&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER');
    const mRaw=data.valueRanges?.[1]?.values;
    return {p:readRows(data.valueRanges?.[0]?.values,HDR_PASIEN),m:readRows(mRaw,HDR_UKUR),pId,mId,
      mNextRow:mRaw.length,mGridRows:mProps?.gridProperties?.rowCount,title:meta.properties?.title||'Database'};
  }
  return {async dispatch(action,args,actor) {
    if(action==='savePatient') {
      if(args.length!==3) invalid();
      checkInput(...args);validateActor(actor);
      if(restrictUnderFive&&(!underFive(args[0].dob,args[0].dt)||args[1].some(e=>!underFive(args[0].dob,e.d))))throw new Problem(400,'Pengukuran baru usia 5 tahun ke atas menggunakan modul Anak dan Remaja. Riwayat lama tetap tersedia hanya untuk dibaca.');
      const wr=await lock.acquire();
      let safeToRelease=true;
      try {
        const data=await snapshot();
        const stamp=new Date().toISOString();
        const plan=planWrite(data,...args,stamp,actor);
        safeToRelease=false;
        await request(':batchUpdate',{requests:plan.requests});
        const fresh=await snapshot();
        const record=findRecord(fresh.p,fresh.m,plan.rm,plan.bk);
        const verifyMetadata=(r,offset,want)=>want.every((v,i)=>txt(r[offset+i])===v);
        const matches=new Set();
        const valid=record.patient&&verifyMetadata(record.patient.cells,19,plan.patientAudit)&&
          record.measurements.length===plan.expected.size&&record.measurements.every(({cells:r})=>{
            const d=date(r[2]),want=plan.expected.get(d);
            if(!want||matches.has(d)||!verifyMetadata(r,14,want))return false;
            matches.add(d);return true;
          });
        if(!valid)throw new Problem(503,'Penyimpanan mungkin sudah terjadi, tetapi identitas pencatat belum terverifikasi. Jangan simpan ulang. Hubungi administrator untuk memeriksa spreadsheet dan lock.');
        safeToRelease=true;
        return {status:'ok',rm:plan.rm,bk:plan.bk,stamp:plan.stamp,version:record.version,measurementsChanged:plan.measurementWrites,measurementCount:record.measurements.length,recorder:{patient:txt(record.patient.cells[19]),measurements:Object.fromEntries(record.measurements.filter(x=>txt(x.cells[14])).map(x=>[date(x.cells[2]),txt(x.cells[14])]))}};
      } finally {
        if(safeToRelease) await lock.release(wr);
      }
    }
    if(action==='listPatients'&&args.length!==0) invalid();
    if(action==='ping'&&(args.length>1||(args.length===1&&(!args[0]||Object.keys(args[0]).length!==1||args[0].includePatients!==true))))invalid();
    if(action==='searchPatients'&&(args.length!==1||typeof args[0]!=='string'||args[0].length>120)) invalid();
    if(action==='getPatient'&&(args.length!==2||args.some(x=>typeof x!=='string'||x.length>120)||!key(args[0]))) invalid();
    if(action==='summaryMonitoring'&&(!Array.isArray(args)||args.length!==1||!['day','month','year'].includes(args[0]?.period)))invalid();
    if(action==='searchPatients'){
      const q=args[0].trim().toLowerCase();if(q.length<2||!key(q))return [];
    }
    const patientListOnly=action==='listPatients'||action==='searchPatients';
    const data=patientListOnly?{p:readRows((await request('/values/Pasien!A1:W?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER')).values,HDR_PASIEN)}:await snapshot();
    if(action==='ping') {
      const result={name:data.title,ver:'sipapi-1.2.1'};
      if(args[0]?.includePatients===true)result.patients=patientList(data.p).slice(0,500).map(patientOption);
      return result;
    }
    if(action==='getPatient') return serialize(findRecord(data.p,data.m,key(args[0]),key(args[1])));
    if(action==='summaryMonitoring'){
      const {period}=args[0],parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value])),today=parts.year+'-'+parts.month+'-'+parts.day,prefix=today.slice(0,period==='day'?10:period==='month'?7:4);
      const patients=new Set(data.p.map(x=>JSON.stringify([key(x.cells[0]),key(x.cells[18])])));
      const dobById=new Map();
      if(restrictUnderFive)for(const {cells:r} of data.p){
        const id=JSON.stringify([key(r[0]),key(r[18])]);let dob='';
        try{dob=date(r[3]);}catch{/* exclude ambiguous or malformed historical age from staged counts */}
        dobById.set(id,dobById.has(id)?'':dob);
      }
      const seen=new Set(),series=new Map();let measurements=0,excludedByAge=0;
      for(const {cells:r} of data.m){const d=date(r[2]),id=JSON.stringify([key(r[0]),key(r[6])]);if(goodDate(d)&&d.startsWith(prefix)&&d<=today&&patients.has(id)){if(restrictUnderFive&&!underFive(dobById.get(id),d)){excludedByAge++;continue;}seen.add(id);measurements++;const k=period==='year'?d.slice(0,7):d;series.set(k,(series.get(k)||0)+1);}}
      return {success:true,patients:patients.size,patientsInPeriod:seen.size,measurements,period,prefix,...(restrictUnderFive?{excludedByAge}:{}),series:[...series].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,count])=>({date,count}))};
    }
    const list=patientList(data.p);
    if(action==='listPatients') return list.slice(0,500).map(patientOption);
    if(action==='searchPatients') {
      const q=args[0].trim().toLowerCase(),qn=key(q).toLowerCase();
      if(q.length<2||!qn)return [];
      return list.filter(r=>key(r[0]).toLowerCase().includes(qn)||txt(r[1]).toLowerCase().includes(q)).slice(0,20).map(r=>({rm:key(r[0]),nm:txt(r[1]),bk:key(r[18]),dob:date(r[3])}));
    }
    invalid();
  }};
}
export {makeSheets,checkInput,planWrite,findRecord,serialize,readRows};
