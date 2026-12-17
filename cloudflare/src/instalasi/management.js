import {AppError} from './errors.js';
export const MASTER_CONFIG='SI_PAPI_MASTER_STATUS';
export const TEMP_CONFIG='SI_PAPI_SUHU_LIMITS';
export const AUDIT_SHEET='SI_PAPI_AUDIT';
const masterHead=['Jenis','Nama','Aktif','Waktu UTC','UID','Username'];
const tempHead=['Ruangan','Minimum C','Maksimum C','Aktif','Waktu UTC','UID','Username'];
const auditHead=['Waktu UTC','UID','Username','Aksi','Status'];
const norm=v=>String(v).trim().replace(/\s+/g,' ').toLowerCase();
const own=(x,k)=>Object.hasOwn(x,k);
const fail=(msg,status=400)=>{throw new AppError(msg,status);};
export const configs={asuhan:{room:'Ruangan',staff:'Nama_Nutrisionis'},suhu:{room:'List_Ruangan',staff:'Pencatat_Suhu'}};
function confined(actor,module){
 if(!['asuhan','suhu'].includes(module)||actor?.admin!==true||actor[module]!==true)fail('Akses ditolak. Administrator harus memiliki akses modul terkait.',403);
}
function snapshotRows(book,name,header){
 const sh=book.getSheetByName(name);
 if(!sh)return [];
 if(sh.getLastRow()<1||sh.getLastColumn()<header.length||sh.getRange(1,1,1,header.length).getDisplayValues()[0].some((v,i)=>v!==header[i]))fail('Header tab konfigurasi '+name+' tidak sesuai.',503);
 return sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,header.length).getValues():[];
}
function append(book,name,header,row){
 let sh=book.getSheetByName(name);
 if(!sh){sh=book.insertSheet(name);sh.appendRow(header);}
 else snapshotRows(book,name,header); // Exact known schema; never overwrite existing cells.
 sh.appendRow(row);
}
function nameValue(x){
 if(typeof x!=='string')fail('Nama master tidak valid.');
 const v=x.trim().replace(/\s+/g,' ');
 if(!v||v.length>100||/[\x00-\x1f\x7f]/.test(v)||/^SI_PAPI_/i.test(v))fail('Nama master tidak valid atau merupakan nama yang dilindungi.');
 return v;
}
function masterSheet(book,module,type,skip){
 const key=configs[module]?.[type];if(!key)fail('Jenis master tidak valid.');
 const sh=book.getSheetByName(key);if(!sh)fail('Sheet master '+key+' belum tersedia.',503);
 if(skip&&sh.getLastRow()<1)fail('Header master '+key+' belum tersedia.',503);
 return sh;
}
function entries(book,module,type,skip){
 const sh=masterSheet(book,module,type,skip),first=skip?2:1;
 const names=sh.getLastRow()>=first?sh.getRange(first,1,sh.getLastRow()-first+1,1).getDisplayValues().map(x=>x[0].trim()).filter(Boolean):[];
 const state=new Map();
 for(const [kind,label,active] of snapshotRows(book,MASTER_CONFIG,masterHead))
  if(kind===type&&typeof label==='string'&&typeof active==='boolean')state.set(norm(label),active);
 return [...new Set(names)].map(name=>({name,active:state.get(norm(name))!==false}));
}
export function activeMaster(book,module,type,skip){return entries(book,module,type,skip).filter(x=>x.active).map(x=>x.name);}
export function masterInfo(book,actor,module,skip){
 confined(actor,module);return {success:true,module,rooms:entries(book,module,'room',skip),staff:entries(book,module,'staff',skip),limits:module==='suhu'?readLimits(book):[]};
}
export function readLimits(book){
 const limits=new Map();
 for(const [room,min,max,active] of snapshotRows(book,TEMP_CONFIG,tempHead)){
  if(typeof room!=='string'||!room.trim())continue;
  if(active===false){limits.delete(norm(room));continue;}
  if(active!==true||typeof min!=='number'||typeof max!=='number'||!Number.isFinite(min)||!Number.isFinite(max)||min>max)fail('Konfigurasi batas suhu tidak valid.',503);
  limits.set(norm(room),{room,min,max});
 }
 return [...limits.values()];
}
export function evaluateTemperature(value,room,limits){
 if(typeof value!=='number'||!Number.isFinite(value))return 'Tidak ada nilai';
 const lim=limits.find(x=>norm(x.room)===norm(room));
 if(!lim)return 'Batas belum diatur';
 return value<lim.min?'Di bawah batas':value>lim.max?'Di atas batas':'Dalam batas';
}
export function updateMaster(book,actor,arg,skip,mode){
 const {module,type,action}=arg||{};confined(actor,module);
 if(!['room','staff'].includes(type)||!['add','activate','deactivate'].includes(action))fail('Jenis atau tindakan master tidak valid.');
 const label=nameValue(arg.name), all=entries(book,module,type,skip),matches=all.filter(x=>norm(x.name)===norm(label));
 if(matches.length>1)fail('Nama master memiliki duplikat ambigu. Periksa Spreadsheet.');
 if(action==='add'){
  if(matches.length)fail('Nama master sudah tersedia. Gunakan aktifkan kembali.');
  if(module==='suhu'&&type==='room'){
   if(/[\[\]:*?\/\\]/.test(label)||['list_ruangan','pencatat_suhu','pencatatan_suhu'].includes(norm(label)))fail('Nama ruangan tidak valid untuk tab Spreadsheet.');
   if(mode==='PER_ROOM'&&book.getSheets().some(sh=>norm(sh.getName())===norm(label)))fail('Tab ruangan sudah ada. Hubungi pengelola untuk mencocokkan riwayat, jangan menimpa.');
  }
  masterSheet(book,module,type,skip).appendRow([label]);
  if(module==='suhu'&&type==='room'&&mode==='PER_ROOM'){
   book.insertSheet(label).appendRow(['NO','Tanggal','Jam','Suhu','Petugas','Keterangan']);
  }
 }else{
  if(matches.length!==1||matches[0].name!==label)fail('Nama master tidak ditemukan.');
  if(matches[0].active===(action==='activate'))fail('Status master tidak berubah.');
 }
 append(book,MASTER_CONFIG,masterHead,[type,label,action!=='deactivate',new Date().toISOString(),actor.uid,actor.username]);
 return {success:true,message:'Master berhasil diperbarui. Riwayat lama tidak dihapus.'};
}
// Preserve history under the old name: the new name is used for future records.
export function previewRename(book,actor,arg,skip,mode){
 const {module,type}=arg||{};confined(actor,module);
 if(!['room','staff'].includes(type))fail('Jenis master tidak valid.');
 const old=nameValue(arg.name),next=nameValue(arg.newName),all=entries(book,module,type,skip);
 if(!all.some(e=>e.name===old&&e.active))fail('Nama master aktif tidak ditemukan.');
 if(all.some(e=>norm(e.name)===norm(next)))fail('Nama baru sudah digunakan. Pilih nama berbeda.');
 if(module==='suhu'&&type==='room'){
  if(/[\[\]:*?\/\\]/.test(next)||['list_ruangan','pencatat_suhu','pencatatan_suhu'].includes(norm(next)))fail('Nama ruangan baru tidak valid.');
  if(mode==='PER_ROOM'&&book.getSheets().some(sh=>norm(sh.getName())===norm(next)))fail('Tab ruangan dengan nama baru sudah ada.');
 }
 return {old,next};
}
export function renameMaster(book,actor,arg,skip,mode){
 const {old,next}=previewRename(book,actor,arg,skip,mode);
 const prior=arg.module==='suhu'&&arg.type==='room'?readLimits(book).find(x=>x.room===old):null;
 updateMaster(book,actor,{module:arg.module,type:arg.type,name:next,action:'add'},skip,mode);
 updateMaster(book,actor,{module:arg.module,type:arg.type,name:old,action:'deactivate'},skip,mode);
 if(prior)updateLimit(book,actor,{room:next,min:prior.min,max:prior.max,active:true},skip);
 return {success:true,message:'Nama baru aktif untuk pencatatan berikutnya. Nama lama dan riwayat tetap dipertahankan.'};
}
export function updateLimit(book,actor,arg,skip){
 confined(actor,'suhu');const room=nameValue(arg?.room);
 if(!entries(book,'suhu','room',skip).some(x=>x.name===room))fail('Ruangan tidak tersedia pada daftar master.');
 if(typeof arg.active!=='boolean')fail('Status batas tidak valid.');
 const min=arg.active?arg.min:'',max=arg.active?arg.max:'';
 if(arg.active&&(typeof min!=='number'||typeof max!=='number'||!Number.isFinite(min)||!Number.isFinite(max)||min>max||Math.abs(min)>1000000||Math.abs(max)>1000000))fail('Suhu minimum dan maksimum harus berupa angka dengan minimum tidak melebihi maksimum.');
 append(book,TEMP_CONFIG,tempHead,[room,min,max,arg.active,new Date().toISOString(),actor.uid,actor.username]);
 return {success:true,message:'Batas suhu berhasil disimpan.'};
}
export function appendAudit(book,actor,action){
 if(typeof actor.uid!=='string'||typeof actor.username!=='string'||!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(actor.username))fail('Username belum diatur.',409);
 append(book,AUDIT_SHEET,auditHead,[new Date().toISOString(),actor.uid,actor.username,action,'BERHASIL']);
}
export function readAudit(book,actor,module){
 confined(actor,module);
 const rows=snapshotRows(book,AUDIT_SHEET,auditHead),recent=rows.slice(-300).reverse();
 return {success:true,total:rows.length,rows:recent.map(([time,uid,username,action,status])=>({time:String(time),uid:String(uid),username:String(username),action:String(action),status:String(status)}))};
}
export function summarizeTemperature(rows,period,limits){
 const grouped=new Map();
 for(const row of rows){
  const date=period==='month'?row.tanggal.slice(0,7):row.tanggal;
  const key=JSON.stringify([date,row.ruangan]);
  let item=grouped.get(key);
  if(!item){item={periode:date,ruangan:row.ruangan,jumlah:0,valid:0,min:null,max:null,mean:null,sum:0,luarBatas:0,tanpaBatas:0};grouped.set(key,item);}
  item.jumlah++;
  const value=row.suhu;if(typeof value!=='number'||!Number.isFinite(value))continue;
  item.valid++;item.sum+=value;item.min=item.min===null?value:Math.min(item.min,value);item.max=item.max===null?value:Math.max(item.max,value);
  const status=evaluateTemperature(value,row.ruangan,limits);
  if(status==='Di bawah batas'||status==='Di atas batas')item.luarBatas++;
  if(status==='Batas belum diatur')item.tanpaBatas++;
 }
 const all=[...grouped.values()].sort((a,b)=>b.periode.localeCompare(a.periode)||a.ruangan.localeCompare(b.ruangan));
 return {total:all.length,truncated:all.length>3000,rows:all.slice(0,3000).map(({sum,...r})=>({...r,mean:r.valid?Number((sum/r.valid).toFixed(3)):null}))};
}
