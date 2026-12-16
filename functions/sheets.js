'use strict';
const { createHash } = require('node:crypto');
const { Problem } = require('./gateway');
const { KEYS,HDR_PASIEN,HDR_UKUR } = require('./schema');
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
  if(!f || typeof f!=='object' || Array.isArray(f) || !Array.isArray(log) || log.length>500 || typeof version!=='string' || (version!==''&&!/^[a-f0-9]{64}$/.test(version))) invalid();
  for(const k of [...KEYS,'bk']) if(typeof f[k]!=='string'||f[k].length>(k==='nm'?200:120)) invalid();
  const rm=key(f.rm), bk=key(f.bk);
  if(!rm||!f.nm.trim()||!['M','F'].includes(f.sex)||!goodDate(f.dob)||!goodDate(f.dt)) invalid();
  const seen=new Set();
  for(const e of log) {
    if(!e || !goodDate(e.d) || seen.has(e.d)) invalid();
    seen.add(e.d);
    for(const k of ['w','l','h','pma','xc','zw','zl','zh','zwl']) safeNum(e[k]);
    if((e.w||0)<0||(e.l||0)<0||(e.h||0)<0) invalid();
    if(e.zs!==undefined && e.zs!=='' && !['WHO','Fenton'].includes(e.zs)) invalid();
  }
  return {rm,bk};
}
function readRows(values,header) {
  if (!values || header.some((h,i)=>txt(values[0]?.[i]).trim()!==h)) throw new Problem(503,'Struktur kolom spreadsheet tidak sesuai. Hubungi administrator.');
  if(values.length>20001) throw new Problem(503,'Jumlah baris melebihi batas uji. Hubungi administrator.');
  return values.slice(1).map((cells,i)=>({row:i+1,cells})).filter(x=>txt(x.cells[0]).trim());
}
function findRecord(p,m,rm,bk) {
  const rows=p.filter(x=>match(x.cells,rm,bk,18));
  if(rows.length>1) throw new Problem(409,'Terdapat kunci pasien ganda. Hubungi administrator.');
  const measurements=m.filter(x=>match(x.cells,rm,bk,6));
  return {patient:rows[0],measurements,version:rows.length?signature(rows[0].cells,measurements.map(x=>x.cells)):''};
}
function serialize(record) {
  if(!record.patient) return null;
  const r=record.patient.cells;
  const f=Object.fromEntries(KEYS.map((k,i)=>[k,k==='dob'||k==='dt'?date(r[i]):txt(r[i])]));
  f.rm=key(r[0]); f.bk=key(r[18]);
  const log=record.measurements.map(x=>{const a=x.cells;return {d:date(a[2]),w:Number(a[3])||0,l:Number(a[4])||0,h:Number(a[5])||0};}).sort((a,b)=>a.d.localeCompare(b.d));
  if(!goodDate(f.dob)||!goodDate(f.dt)||log.some(e=>!goodDate(e.d)||[e.w,e.l,e.h].some(v=>!Number.isFinite(v)||v<0))) throw new Problem(409,'Format tanggal atau pengukuran lama perlu diperiksa administrator.');
  return {f,log,version:record.version};
}
function planWrite({p,m,pId,mId},f,log,version,stamp) {
  const {rm,bk}=checkInput(f,log,version);
  const record=findRecord(p,m,rm,bk);
  if(record.version!==version || (!record.patient && record.measurements.length)) throw new Problem(409,'Data sudah ada atau berubah. Muat ulang pasien sebelum menyimpan; tidak ada data yang ditimpa.');
  const pValues=KEYS.map(k=>k==='rm'?rm:f[k]).concat([stamp,bk]);
  const mValues=log.map(e=>[rm,f.nm,e.d,safeNum(e.w),safeNum(e.l),safeNum(e.h),bk,safeNum(e.pma),safeNum(e.xc),safeNum(e.zw),safeNum(e.zl),safeNum(e.zh),safeNum(e.zwl),e.zs||'']);
  const update=(id,row,values)=>({updateCells:{range:{sheetId:id,startRowIndex:row,endRowIndex:row+1,startColumnIndex:0,endColumnIndex:values.length},rows:[cells(values)],fields:'userEnteredValue'}});
  const append=(id,values)=>({appendCells:{sheetId:id,rows:values.map(cells),fields:'userEnteredValue'}});
  const requests=[record.patient?update(pId,record.patient.row,pValues):append(pId,[pValues])];
  for(let i=0;i<record.measurements.length;i++) requests.push(update(mId,record.measurements[i].row,mValues[i] || Array(14).fill('')));
  if(mValues.length>record.measurements.length) requests.push(append(mId,mValues.slice(record.measurements.length)));
  return {requests,rm,bk,stamp};
}
let cachedTokenClient, cachedTarget;
async function scopedToken(targetPrincipal) {
  if(!cachedTokenClient || cachedTarget!==targetPrincipal) {
    const { GoogleAuth, Impersonated }=require('google-auth-library');
    const sourceClient=await new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']}).getClient();
    cachedTokenClient=new Impersonated({sourceClient,targetPrincipal,targetScopes:['https://www.googleapis.com/auth/spreadsheets'],lifetime:900});
    cachedTarget=targetPrincipal;
  }
  const {token}=await cachedTokenClient.getAccessToken();
  if(!token) throw new Error('No scoped access token');
  return token;
}
function makeSheets({spreadsheetId,targetPrincipal,db,transport}) {
  if(!/^[\w-]{20,200}$/.test(spreadsheetId)||spreadsheetId.startsWith('GANTI_')) throw new Problem(503,'Database uji belum dikonfigurasi.');
  const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(spreadsheetId);
  async function request(suffix,body) {
    if(transport) return transport(suffix,body);
    const token=await scopedToken(targetPrincipal);
    const r=await fetch(base+suffix,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
    if(!r.ok) throw new Error('Sheets API failed'); // Never return/log provider response containing data.
    return r.json();
  }
  async function snapshot() {
    const meta=await request('?fields=properties(title),sheets(properties(sheetId,title))');
    const tabs=meta.sheets||[];
    const pId=tabs.find(s=>s.properties.title==='Pasien')?.properties.sheetId;
    const mId=tabs.find(s=>s.properties.title==='Pengukuran')?.properties.sheetId;
    if(!Number.isInteger(pId)||!Number.isInteger(mId)) throw new Problem(503,'Sheet Pasien dan Pengukuran harus tersedia.');
    const data=await request('/values:batchGet?ranges=Pasien!A1:S&ranges=Pengukuran!A1:N&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER');
    return {p:readRows(data.valueRanges?.[0]?.values,HDR_PASIEN),m:readRows(data.valueRanges?.[1]?.values,HDR_UKUR),pId,mId,title:meta.properties?.title||'Database'};
  }
  return {async dispatch(action,args) {
    if(action==='savePatient') {
      if(args.length!==3) invalid();
      checkInput(...args);
      // Atomic create: all deployed revisions contend for one lock document.
      // No automatic expiry: uncertain writes stop further writes until reviewed.
      const lock=db.collection('_sipapi_internal').doc('sheetsWriteLock');
      let wr;
      try { wr=await lock.create({startedAt:new Date(),operation:'write'}); }
      catch(e) { if(e.code===6 || e.code==='already-exists') throw new Problem(409,'Database sedang dikunci untuk penyimpanan. Coba kembali atau hubungi administrator.'); throw e; }
      let safeToRelease=true;
      try {
        const data=await snapshot();
        const stamp=new Date().toISOString();
        const plan=planWrite(data,...args,stamp);
        safeToRelease=false;
        await request(':batchUpdate',{requests:plan.requests});
        safeToRelease=true;
        const fresh=await snapshot();
        const record=findRecord(fresh.p,fresh.m,plan.rm,plan.bk);
        return {status:'ok',rm:plan.rm,bk:plan.bk,stamp:plan.stamp,version:record.version};
      } finally {
        if(safeToRelease) await lock.delete({lastUpdateTime:wr.writeTime});
      }
    }
    if(['ping','listPatients'].includes(action)&&args.length!==0) invalid();
    if(action==='searchPatients'&&(args.length!==1||typeof args[0]!=='string'||args[0].length>120)) invalid();
    if(action==='getPatient'&&(args.length!==2||args.some(x=>typeof x!=='string'||x.length>120)||!key(args[0]))) invalid();
    const data=await snapshot();
    if(action==='ping') return {name:data.title,ver:'sipapi-1'};
    if(action==='getPatient') return serialize(findRecord(data.p,data.m,key(args[0]),key(args[1])));
    const list=data.p.map(x=>x.cells).sort((a,b)=>txt(b[17]).localeCompare(txt(a[17])));
    if(action==='listPatients') return list.slice(0,1000).map(r=>({rm:key(r[0]),nm:txt(r[1]),bk:key(r[18])}));
    if(action==='searchPatients') {
      const q=args[0].trim().toLowerCase(),qn=key(q).toLowerCase();
      if(q.length<2||!qn)return [];
      return list.filter(r=>key(r[0]).toLowerCase().includes(qn)||txt(r[1]).toLowerCase().includes(q)).slice(0,20).map(r=>({rm:key(r[0]),nm:txt(r[1]),bk:key(r[18]),dob:date(r[3])}));
    }
    invalid();
  }};
}
module.exports={makeSheets,checkInput,planWrite,findRecord,serialize,readRows};
