import test from 'node:test';
import assert from 'node:assert/strict';
import {executeRpc,authorizeMethod,formatDate,API} from '../src/instalasi/data.js';
import {readCell,SnapshotBook} from '../src/instalasi/sheets.js';
const ENV={ASUHAN_SPREADSHEET_ID:'asuhan_test_001',TEMP_SPREADSHEET_ID:'temp_test_001',APP_TIMEZONE:'Asia/Makassar',TEMP_STORAGE_MODE:'PER_ROOM',TEMP_MASTER_HAS_HEADER:'false'};
const admin={uid:'admin-test',name:'Admin Demo',username:'admin.demo',admin:true,asuhan:true,suhu:true};
const temperature={uid:'suhu-test',name:'Suhu Demo',username:'suhu.demo',admin:false,asuhan:false,suhu:true};
const clinical={uid:'gizi-test',name:'Gizi Demo',username:'gizi.demo',admin:false,asuhan:true,suhu:false};
const header=n=>Array.from({length:n},(_,i)=>'col'+(i+1));
const room=['NO','Tanggal','Jam','Suhu','Petugas','Keterangan'];
const input={ruangan:'Melati',noRM:'000123',nutrisionis:'Demo Gizi',namaAnak:'Pasien Uji',namaOrtu:'Ortu Uji',alamat:'',jenisKelamin:'Laki - Laki',tglLahir:'2022-12-17',tglPengukuran:'2026-12-17',kategoriUsia:'balita',bb:15,tb:100,biokimia:'bio',fisikKlinis:'klinis',diagnosisGizi:['P berkaitan dengan E ditandai dengan S'],diet:'diet uji'};
const rec={ruangan:'Chiller 1',petugas:'Demo Petugas',tanggal:'2026-12-17',jam:'07:10',suhu:'-4.2',keterangan:'Catatan uji'};
const adult={...input,noRM:'000789',nama:'Pasien Dewasa Uji',tglLahir:'1990-01-01',tglMasukRS:'2026-12-16',tglAssesment:'2026-12-17',bb:60,tb:165,aktivitas:'1.375',faktorStres:'1.0',metodeBMR:'mifflin'};
const ref=(name,key)=>[name,[header(8),[key,1,2,3,4,5,6,7]]];
function cell(v){
 if(v&&typeof v==='object'&&v.effectiveValue)return v;
 if(v===''||v==null)return {};
 const x=typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v)};
 return {effectiveValue:x,userEnteredValue:x,formattedValue:String(v)};
}
class MockSheets{
 constructor(){
  const a=[['Input_0_s_d_60_Bln',[header(26)]],['Input_5_s_d_18_Thn',[header(20)]],['Input_Dewasa',[header(20)]],['Ruangan',[['Ruangan'],['Melati']]],['Nama_Nutrisionis',[['Nama'],['Demo Gizi']]],ref('BB_Umur','48Laki - Laki'),ref('TB_Umur','48Laki - Laki'),ref('BB_PB_24_s_d_60_Bln','100Laki - Laki'),ref('IMT_Umur_0_s_d_60_Bln','48Laki - Laki'),ref('IMT_Umur_5_s_d_18_thn','10 Tahun 0 Bulan Laki - Laki')];
  const t=[['Chiller 1',[room,[1,'2026-12-15','06:00',0,'Demo Petugas',''],[2,'2026-12-16','08:00','','Demo Petugas','']]],['Pencatatan_Suhu',[['Timestamp','Ruangan','Suhu (°C)','Petugas','Keterangan'],['2026-12-16 06:00','Chiller 1',-3,'Demo Petugas','']]],['List_Ruangan',[['Chiller 1']]],['Pencatat_Suhu',[['Demo Petugas']]],['RAHASIA_BUKAN_MASTER',[['jangan dibaca']]]];
  this.store=new Map([[ENV.ASUHAN_SPREADSHEET_ID,this.sheetMap(a)],[ENV.TEMP_SPREADSHEET_ID,this.sheetMap(t)]]);this.reads=[];this.writes=[];this.fail=false;
 }
 sheetMap(list){return new Map(list.map(([name,rows],i)=>[name,{properties:{title:name,sheetId:i+1,gridProperties:{rowCount:1000,columnCount:100}},rows:rows.map(r=>[...r])}]));}
 rows(module,name){return this.store.get(ENV[module]).get(name).rows;}
 async metadata(id){this.reads.push({id,meta:true});const store=this.store.get(id);if(!store)throw Error('not mapped');return {properties:{timeZone:'Asia/Makassar'},sheets:[...store.values()].map(s=>({properties:s.properties}))};}
 async readSheets(id,names,{headerOnly=false,headerRow=false,diagnosisOnly=false,interventionHistory=false,interventionOnly=false}={}){this.reads.push({id,names:[...names],headerOnly,headerRow,diagnosisOnly,interventionHistory,interventionOnly});return names.map(name=>{const s=this.store.get(id).get(name);return {properties:s.properties,data:[{startRow:0,startColumn:interventionOnly?18:diagnosisOnly?17:0,rowData:(headerOnly||headerRow?s.rows.slice(0,1):s.rows).map(r=>({values:(interventionOnly?r.slice(18,19):diagnosisOnly?r.slice(17,interventionHistory?19:18):r).map(cell)}))}]};});}
 async batchUpdate(id,requests){
  if(this.fail)throw Error('mock commit failure');
  this.writes.push({id,requests:structuredClone(requests)});const book=this.store.get(id);
  for(const r of requests){if(r.addSheet){const p=r.addSheet.properties;book.set(p.title,{properties:p,rows:[]});}
   if(r.appendDimension){const sh=[...book.values()].find(s=>s.properties.sheetId===r.appendDimension.sheetId);assert.equal(r.appendDimension.dimension,'COLUMNS');sh.properties.gridProperties.columnCount+=r.appendDimension.length;}
   if(r.updateCells){const {range,rows,fields}=r.updateCells;const sh=[...book.values()].find(s=>s.properties.sheetId===range.sheetId);assert.equal(fields,'userEnteredValue');for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].values.length;j++){const v=rows[i].values[j].userEnteredValue;assert.ok(!Object.hasOwn(v,'formulaValue'));sh.rows[range.startRowIndex+i][range.startColumnIndex+j]=v.stringValue??v.numberValue??v.boolValue??'';}}
   if(r.repeatCell&&r.repeatCell.cell.userEnteredFormat?.numberFormat?.type==='DATE'){
    const sh=[...book.values()].find(s=>s.properties.sheetId===r.repeatCell.range.sheetId);(sh.dateColumns||=new Set()).add(r.repeatCell.range.startColumnIndex);
   }
   if(r.appendCells){const sh=[...book.values()].find(s=>s.properties.sheetId===r.appendCells.sheetId);
    for(const row of r.appendCells.rows)sh.rows.push(row.values.map((c,j)=>{const v=c.userEnteredValue||{};assert.ok(!Object.hasOwn(v,'formulaValue'));if(sh.dateColumns?.has(j)&&typeof v.numberValue==='number')return {effectiveValue:v,userEnteredValue:v,effectiveFormat:{numberFormat:{type:'DATE'}},formattedValue:new Date(Date.UTC(1899,11,30)+v.numberValue*86400000).toISOString().slice(0,10)};return v.stringValue??v.numberValue??v.boolValue??'';}));}}
  return {};
 }
}
function setup(env=ENV){
 const client=new MockSheets(),events=[];
 const call=(name,args=[],actor=admin)=>executeRpc(name,args,actor,env,{client,write:!!API[name]?.write,logger:{info:v=>events.push(v)}});
 return {client,env,call,events};
}
test('45 public business endpoints and role gate',async()=>{
 assert.equal(Object.keys(API).length,45);
 const {call,client}=setup();
 await assert.rejects(()=>call('getRiwayatDewasa',[],temperature),/Akses ditolak/);
 await assert.rejects(()=>call('saveTemperatureRecord',[rec],clinical),/Akses ditolak/);
 await assert.rejects(()=>call('getConfigurationStatus',[],clinical),/Akses ditolak/);
 assert.equal(client.reads.length,0);
 assert.throws(()=>authorizeMethod('constructor',[],admin),/tidak ditemukan/);
 assert.throws(()=>authorizeMethod('getDaftarRuangan',[1],admin),/Parameter/);
});
test('session: WITA and NCPT, no access to spreadsheet',async()=>{
 const {client,call}=setup();
 const session=await call('getSessionInfo');assert.equal(session.timezone,'Asia/Makassar');
 assert.equal(formatDate(new Date('2026-12-16T17:10:00Z'),'Asia/Makassar','yyyy-MM-dd'),'2026-12-17');
 assert.equal(formatDate(new Date('2026-12-16T17:10:00Z'),'Asia/Makassar','HH:mm'),'01:10');
 assert.ok((await call('getDaftarNCPT')).length>100);assert.equal(client.reads.length,0);
});
test('per-room temperature, actual zero, blank, negative and filter',async()=>{
 const {client,call,events}=setup();
 const d=await call('getSuhuData',[{}],temperature);assert.equal(d.data.length,2);assert.equal(d.data[0].suhu,null);assert.equal(d.data[1].suhu,0);
 assert.equal((await call('saveTemperatureRecord',[rec],temperature)).success,true);
 const r=client.rows('TEMP_SPREADSHEET_ID','Chiller 1').at(-1);assert.equal(r[3],-4.2);assert.equal(r[0],3);assert.equal(r[4],temperature.name);
 assert.equal((await call('getSuhuData',[{from:'2026-12-17'}])).data.length,1);
 assert.equal((await call('getAppData')).dashboard['Chiller 1'].length,3);
 assert.equal(events.length,1);assert.ok(!events[0].includes(rec.keterangan));
 assert.ok(client.reads.every(x=>x.id===ENV.TEMP_SPREADSHEET_ID));assert.ok(client.reads.every(x=>!x.names?.includes('RAHASIA_BUKAN_MASTER')));
});
test('invalid temperature rejected and text is never a formula',async()=>{
 const {client,call}=setup();
 for(const x of [{ruangan:'List_Ruangan'},{tanggal:'2026-02-30'},{jam:'25:00'},{suhu:'2abc'},{suhu:''},{suhu:'=1+1'}])assert.equal((await call('saveTemperatureRecord',[{...rec,...x}])).success,false);
 assert.equal(client.writes.length,0);
 assert.equal((await call('saveTemperatureRecord',[{...rec,suhu:0,keterangan:'=1+1'}])).success,true);
 assert.deepEqual(client.writes[0].requests[0].appendCells.rows[0].values[5],{userEnteredValue:{stringValue:'=1+1'}});
});
test('central temperature storage and filtering',async()=>{
 const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:'CENTRAL'});
 assert.equal((await call('getSuhuData',[{}])).data[0].suhu,-3);
 assert.equal((await call('saveTemperatureRecord',[rec])).success,true);
 const r=client.rows('TEMP_SPREADSHEET_ID','Pencatatan_Suhu').at(-1);assert.equal(r[0],'2026-12-17 07:10');assert.equal(r[3],admin.name);
 assert.equal((await call('getSuhuData',[{ruangan:'Chiller 1',from:'2026-12-17',to:'2026-12-17'}])).data.length,1);
});
test('retired child APIs denied even for admins; no child reads or writes',async()=>{
 const {client,call}=setup();
 for(const method of ['simpanDanHitung','getRiwayatAnak','cariPasienAnakByRM','getDaftarReferensiPESAnak'])
  await assert.rejects(()=>call(method,[],admin),{status:404});
 assert.equal(client.reads.length,0);
 assert.equal(client.writes.length,0);
});
test('adult-only assessment rejects underage and invalid values',async()=>{
 const {client,call}=setup();
 for(const x of [{bb:0},{tb:0},{tglLahir:'2010-01-01'},{jenisKelamin:'x'},{tglLahir:'1990-02-31'}])
  assert.equal((await call('hitungGiziDewasa',[{...adult,...x}])).success,false);
 assert.equal(client.writes.length,0);
});
test('adult features never read or modify child sheets',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'true'});
 const untouched=structuredClone(client.rows('ASUHAN_SPREADSHEET_ID','Input_0_s_d_60_Bln'));
 assert.equal((await call('hitungGiziDewasa',[adult])).success,true);
 await call('getDaftarReferensiPESDewasa');
 await call('cariPasienDewasaByRM',['000789']);
 await call('getRiwayatDewasa');
 const dash=await call('getDashboardData');
 assert.equal(dash.totalAsuhanGizi,1);assert.equal(dash.totalDewasa,1);
 assert.ok(!Object.hasOwn(dash,'totalAnak'));
 await call('getConfigurationStatus');
 const names=client.reads.filter(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID).flatMap(x=>x.names||[]);
 assert.ok(names.every(n=>['Input_Dewasa','Ruangan','Nama_Nutrisionis','SI_PAPI_MASTER_STATUS','SI_PAPI_AUDIT'].includes(n)));
 assert.deepEqual(client.rows('ASUHAN_SPREADSHEET_ID','Input_0_s_d_60_Bln'),untouched);
});
test('adult assessment, persistence and creation in a single batch when missing tab',async()=>{
 const {client,call}=setup();
 const r=await call('hitungGiziDewasa',[adult]);assert.equal(r.success,true,r.error);assert.ok(Number.isFinite(r.data.tdee));
 assert.equal(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').at(-1).length,21);
 assert.equal((await call('cariPasienDewasaByRM',['000789'])).nama,adult.nama);
 assert.equal((await call('getRiwayatDewasa')).data[0].diet,'diet uji');
 assert.equal((await call('hitungGiziDewasa',[{...adult,metodeBMR:'unknown'}])).success,false);
 const b=setup();b.client.store.get(ENV.ASUHAN_SPREADSHEET_ID).delete('Input_Dewasa');
 assert.equal((await b.call('hitungGiziDewasa',[adult])).success,true);
 assert.equal(b.client.writes.length,1);assert.equal(b.client.writes[0].requests.length,6);
 assert.equal(b.client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').length,2);
});
test('adult clinical summaries use the existing two text columns and retain legacy history without migration',async()=>{
 const {client,call}=setup();
 const old=await call('hitungGiziDewasa',[adult]);assert.equal(old.success,true);
 const previous=structuredClone(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'));
 const bio='Uji A: 0 g/dL (rujukan 0–1; Dalam rentang rujukan)',fisik='Gejala tercatat: Mual | Nadi: 0 x/menit';
 const result=await call('hitungGiziDewasa',[{...adult,noRM:'001234',biokimia:bio,fisikKlinis:fisik}]);
 assert.equal(result.success,true,result.error);assert.equal(result.data.biokimia,bio);assert.equal(result.data.fisikKlinis,fisik);
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');assert.deepEqual(rows[0],previous[0]);assert.deepEqual(rows.slice(1,-1),previous.slice(1));
 assert.equal(rows.at(-1).length,21);assert.equal(rows.at(-1)[15],bio);assert.equal(rows.at(-1)[16],fisik);
 const history=(await call('getRiwayatDewasa')).data;
 const saved=history.find(x=>x.noRM==='001234'),legacy=history.find(x=>x.noRM===adult.noRM);
 assert.equal(saved.biokimia,bio);assert.equal(saved.fisikKlinis,fisik);assert.equal(legacy.biokimia,adult.biokimia);assert.equal(legacy.fisikKlinis,adult.fisikKlinis);
 const count=client.writes.length;assert.equal((await call('hitungGiziDewasa',[{...adult,biokimia:'x'.repeat(2001)}])).success,false);assert.equal(client.writes.length,count);
 await assert.rejects(()=>call('getRiwayatDewasa',[],temperature),/Akses ditolak/);
});
test('dashboard and module separation',async()=>{
 const {client,call}=setup();
 const r=await call('getDashboardData',[],temperature);assert.equal(r.totalDewasa,null);assert.equal(r.totalSuhu,2);
 assert.ok(client.reads.every(x=>x.id===ENV.TEMP_SPREADSHEET_ID));
 client.reads=[];const a=await call('getDashboardData',[],clinical);assert.equal(a.totalSuhu,null);assert.equal(a.totalAsuhanGizi,0);assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID));
});
test('PES suggestion opt-in and diagnostics',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'true'});
 await call('hitungGiziDewasa',[adult]);const p=await call('getDaftarReferensiPESDewasa');
 assert.ok(!p.etiologies.includes('E'));assert.deepEqual(p.problems,[]);
 const r=await call('getConfigurationStatus');assert.ok(r.checks.length===8);assert.ok(!JSON.stringify(r).includes('000789'));
});
test('error after stage never returns success or logs record event',async()=>{
 const {client,call,events}=setup();
 client.fail=true;await assert.rejects(()=>call('saveTemperatureRecord',[{...rec,tanggal:'2026-12-16'}]),/tidak dapat dikonfirmasi/);assert.equal(events.length,0);assert.equal(client.rows('TEMP_SPREADSHEET_ID','Chiller 1').length,3);
});
test('Google serial dates, midnight, leading-zero display, empty cells and formula blank',()=>{
 const n=(Date.UTC(2026,11,17)-Date.UTC(1899,11,30))/86400000;
 const formatted=(value,kind)=>readCell({effectiveValue:{numberValue:value},formattedValue:'formatted',effectiveFormat:{numberFormat:{type:kind}}});
 assert.equal(formatted(n,'DATE').v,'2026-12-17');assert.equal(formatted(n+7.5/24,'DATE_TIME').v,'2026-12-17 07:30');assert.equal(formatted(0,'TIME').v,'00:00');
 assert.deepEqual(readCell({effectiveValue:{numberValue:123},formattedValue:'000123'}),{v:123,d:'000123',present:true});
 assert.equal(readCell({}).present,false);assert.equal(readCell({userEnteredValue:{formulaValue:'=""'},effectiveValue:{stringValue:''}}).present,true);
});
test('timezone mismatch fails safely before writing',async()=>{
 const {client,call}=setup({...ENV,APP_TIMEZONE:'Asia/Jakarta'});
 await assert.rejects(()=>call('saveTemperatureRecord',[rec]),/zona waktu/);assert.equal(client.writes.length,0);
});

test('administrator diagnostics only touch explicitly authorized modules',async()=>{
 const {client,call}=setup();
 const r=await call('getConfigurationStatus',[],{...temperature,admin:true});
 assert.equal(r.success,true);
 assert.ok(r.checks.length>=3);
 assert.ok(r.checks.every(c=>!/asuhan|nutrisionis|Input_/i.test(c.label)));
 assert.ok(client.reads.every(x=>x.id===ENV.TEMP_SPREADSHEET_ID));
});

test('new admin APIs fail closed without explicit module and admin rights',async()=>{
 const {call,client}=setup();
 for(const [method,args,actor] of [['getMasterAdmin',[{module:'suhu'}],temperature],['getAuditHistory',[{module:'asuhan'}],temperature],['setMasterAdmin',[{module:'suhu',type:'room',action:'add',name:'Uji'}],{...admin,suhu:false}],['setTemperatureLimit',[{room:'Chiller 1',min:0,max:7,active:true}],{...admin,suhu:false}],['getMasterAdmin',[{module:'constructor'}],admin]])
   await assert.rejects(()=>call(method,args,actor),{status:403});
 assert.equal(client.reads.length,0);assert.equal(client.writes.length,0);
});
test('temperature limits configured, inclusive threshold, warning, zero, summaries, no limit, staff filter',async()=>{
 const {client,call}=setup();
 assert.equal((await call('getSuhuData',[{}])).data[1].statusSuhu,'Batas belum diatur');
 assert.equal((await call('setTemperatureLimit',[{room:'Chiller 1',min:-4,max:0,active:true}])).success,true);
 assert.equal((await call('getSuhuData',[{}])).data[1].statusSuhu,'Dalam batas');
 const w=await call('saveTemperatureRecord',[rec],temperature);assert.equal(w.data.statusSuhu,'Di bawah batas');
 const r=await call('getSuhuData',[{}],temperature);
 assert.equal(r.data.length,3);assert.equal((await call('getSuhuData',[{petugas:'Demo Petugas'}],temperature)).data.length,2);assert.equal((await call('getSuhuData',[{petugas:temperature.name}],temperature)).data.length,1);assert.equal(r.rekapBulanan.rows[0].jumlah,3);assert.equal(r.rekapBulanan.rows[0].valid,2);assert.equal(r.rekapBulanan.rows[0].min,-4.2);assert.equal(r.rekapBulanan.rows[0].max,0);assert.equal(r.rekapBulanan.rows[0].mean,-2.1);assert.equal(r.rekapBulanan.rows[0].luarBatas,1);
 assert.equal((await call('getSuhuData',[{petugas:'Missing'}])).data.length,0);
 const writes=client.writes.length;assert.equal((await call('setTemperatureLimit',[{room:'Chiller 1',min:10,max:0,active:true}])).success,false);assert.equal(client.writes.length,writes);
 assert.equal((await call('setTemperatureLimit',[{room:'Chiller 1',active:false}])).success,true);
 assert.equal((await call('getSuhuData',[{}])).data[0].statusSuhu,'Batas belum diatur');
});
test('master lifecycle preserves historical readings, adds room in one batch, guards reserved names and duplicates',async()=>{
 const {client,call}=setup();const change=(type,action,name)=>call('setMasterAdmin',[{module:'suhu',type,action,name}]);
 const before=structuredClone(client.rows('TEMP_SPREADSHEET_ID','Chiller 1'));
 assert.equal((await change('room','deactivate','Chiller 1')).success,true);
 assert.deepEqual((await call('getAppData')).ruangan,[]);assert.equal((await call('getSuhuData',[{ruangan:'Chiller 1'}])).data.length,2);
 assert.equal((await call('saveTemperatureRecord',[rec],temperature)).success,false);
 assert.equal((await change('room','activate','Chiller 1')).success,true);assert.deepEqual((await call('getAppData')).ruangan,['Chiller 1']);
 assert.equal((await change('room','add','SI_PAPI_AUDIT')).success,false);assert.equal((await change('room','add','chiller 1')).success,false);
 assert.equal((await change('room','add','Freezer Uji')).success,true);
 assert.deepEqual(client.rows('TEMP_SPREADSHEET_ID','Freezer Uji')[0],room);assert.equal((await call('saveTemperatureRecord',[{...rec,ruangan:'Freezer Uji'}])).success,true);
 assert.deepEqual(client.rows('TEMP_SPREADSHEET_ID','Chiller 1'),before);
 assert.equal((await change('staff','deactivate','Demo Petugas')).success,true);assert.equal((await call('saveTemperatureRecord',[rec])).success,true);
 assert.equal((await call('getSuhuData',[{petugas:'Demo Petugas'}])).data.length,2);
});
test('audit only confirmed writes, bound to actual actor, no clinical or temperature content',async()=>{
 const {client,call}=setup();
 await call('hitungGiziDewasa',[adult],clinical);await call('saveTemperatureRecord',[rec],temperature);
 const a=await call('getAuditHistory',[{module:'asuhan'}]),t=await call('getAuditHistory',[{module:'suhu'}]);
 assert.equal(a.total,1);assert.equal(t.total,1);assert.equal(a.rows[0].username,clinical.username);assert.equal(t.rows[0].username,temperature.username);
 assert.equal(a.rows[0].action,'asuhan_dewasa_simpan');assert.ok(!JSON.stringify(a).includes(adult.noRM));assert.ok(!JSON.stringify(a).includes(adult.nama));assert.ok(!JSON.stringify(t).includes(rec.keterangan));
 client.fail=true;await assert.rejects(()=>call('saveTemperatureRecord',[{...rec,tanggal:'2026-12-16'}]),/tidak dapat dikonfirmasi/);assert.equal((await call('getAuditHistory',[{module:'suhu'}])).total,1);assert.ok(client.reads.some(x=>x.headerOnly&&x.names.includes('SI_PAPI_AUDIT')));
});
test('adult master disables only new writes and old assessment remains',async()=>{
 const {call}=setup();await call('hitungGiziDewasa',[adult],clinical);
 assert.equal((await call('setMasterAdmin',[{module:'asuhan',type:'room',action:'deactivate',name:'Melati'}])).success,true);
 assert.deepEqual(await call('getDaftarRuangan',[],clinical),[]);assert.equal((await call('hitungGiziDewasa',[adult],clinical)).success,false);
 assert.equal((await call('getRiwayatDewasa',[],clinical)).data[0].noRM,adult.noRM);
});
test('rename preview counts references, requires backup and matching count, preserves history and copies current limit',async()=>{
 const {client,call}=setup();const old='Chiller 1',next='Chiller Uji Baru',arg={module:'suhu',type:'room',name:old,newName:next};
 await call('setTemperatureLimit',[{room:old,min:-4,max:0,active:true}]);
 const r=await call('previewMasterRename',[arg]);assert.equal(r.references,2);
 const before=client.writes.length;
 assert.equal((await call('renameMasterAdmin',[{...arg,expectedReferences:2}])).success,false);
 assert.equal((await call('renameMasterAdmin',[{...arg,backupConfirmed:true,expectedReferences:1}])).success,false);assert.equal(client.writes.length,before);
 assert.equal((await call('renameMasterAdmin',[{...arg,backupConfirmed:true,expectedReferences:2}])).success,true);
 assert.equal(client.writes.length,before+1);assert.equal((await call('getSuhuData',[{ruangan:old}])).total,2);
 const m=await call('getAppData');assert.deepEqual(m.ruangan,[next]);assert.ok(m.limits.some(l=>l.room===next&&l.min===-4&&l.max===0));
 assert.equal((await call('saveTemperatureRecord',[{...rec,ruangan:next}])).success,true);assert.equal((await call('getAuditHistory',[{module:'suhu'}])).rows[1].action,'master_room_rename');
});

const anthroDef=()=>({
 name:'Metode sintetis',group:'Data uji',scope:'Bukan metode klinis; pengujian perangkat lunak',notes:'',
 fields:[{id:'x',label:'Angka uji',type:'number',unit:'unit',min:0,max:100},{id:'kelompok',label:'Kelompok uji',type:'select',unit:'',options:['A','B']}],
 sources:[{id:'s1',title:'Sumber uji sintetis',author:'Tim uji',location:'Bagian uji',url:''}],
 eligibility:[{field:'x',match:'[0;50]'}],
 tables:[{id:'koef',label:'Koefisien uji',source:'s1',keys:['x','kelompok'],columns:['k'],rows:[{keys:['[0;10)','A'],values:[2]},{keys:['[10;50]','A'],values:[3]},{keys:['[0;50]','B'],values:[4]}]}],
 outputs:[{id:'hasil',label:'Hasil uji',unit:'unit',source:'s1',expression:'x*ref(koef,k)',decimals:1},{id:'lain',label:'Hasil lanjut',unit:'unit',source:'s1',expression:'sqrt(hasil^2)+1',decimals:2}],
 classifications:[{output:'hasil',label:'Kategori A',range:'[0;20)',source:'s1'},{output:'hasil',label:'Kategori B',range:'[20;200]',source:'s1'}],
 tests:[
  {name:'Uji 1',input:{x:5,kelompok:'A'},expected:{hasil:{value:10,tolerance:0,category:'Kategori A'},lain:{value:11,tolerance:0,category:''}}},
  {name:'Uji 2',input:{x:10,kelompok:'A'},expected:{hasil:{value:30,tolerance:0,category:'Kategori B'},lain:{value:31,tolerance:0,category:''}}}
 ]});
test('anthropometry new roles: no access for temperature user or ordinary clinical user on management',async()=>{
 const {call,client}=setup();
 for(const method of ['getAnthroAdmin','getAnthroVersion','simulateAnthro','saveAnthroDraft','publishAnthro','deactivateAnthro','previewAnthroImport','importAnthroDrafts']){
  const args=method==='getAnthroAdmin'?[]:[{}];
  await assert.rejects(()=>call(method,args,clinical),{status:403});
  await assert.rejects(()=>call(method,args,{...admin,asuhan:false}),{status:403});
 }
 await assert.rejects(()=>call('getAnthroCatalog',[],temperature),{status:403});
 await assert.rejects(()=>call('calculateAnthro',[{}],temperature),{status:403});assert.equal(client.reads.length,0);assert.equal(client.writes.length,0);
});
test('anthro draft lifecycle, publish verification, active version, ID scope, no patient information in audit',async()=>{
 const {call,client}=setup(),key='metode_uji',def=anthroDef(),args={methodId:key,expectedLatest:0,definition:def};
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 const draft=await call('saveAnthroDraft',[args]);assert.equal(draft.success,true,draft.error);assert.equal(draft.version,1);assert.ok(draft.tests.every(x=>x.passed));
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 const publish={methodId:key,version:1,confirmed:true,reason:'Pemeriksaan uji sintetis'};
 assert.equal((await call('publishAnthro',[{...publish,confirmed:false}])).success,false);
 assert.equal((await call('publishAnthro',[publish])).success,true);
 const cat=(await call('getAnthroCatalog',[],clinical)).methods;assert.equal(cat.length,1);assert.equal(cat[0].version,1);assert.ok(!Object.hasOwn(cat[0],'tests'));assert.ok(!Object.hasOwn(cat[0],'tables'));
 const result=await call('calculateAnthro',[{methodId:key,version:1,input:{x:10,kelompok:'A'}}],clinical);assert.equal(result.results[0].value,30);assert.equal(result.results[0].category,'Kategori B');assert.equal(result.results[1].value,31);
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:{x:51,kelompok:'A'}}],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:{x:5,kelompok:'A',nama:'RAHASIA'}}],clinical)).success,false);
 assert.equal((await call('saveAnthroDraft',[{...args,expectedLatest:0}])).success,false);
 const newer=anthroDef();newer.name='Metode sintetis revisi';newer.outputs[0].expression='x*ref(koef,k)+1';newer.tests[0].expected.hasil.value=11;newer.tests[0].expected.lain.value=12;newer.tests[1].expected.hasil.value=31;newer.tests[1].expected.lain.value=32;
 assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:newer}])).version,2);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods[0].version,1);
 assert.equal((await call('publishAnthro',[{...publish,version:2}])).success,true);
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:{x:5,kelompok:'A'}}],clinical)).success,false);
 const old=await call('getAnthroVersion',[{methodId:key,version:1}]);assert.equal(old.definition.outputs[0].expression,def.outputs[0].expression);
 assert.equal((await call('deactivateAnthro',[{methodId:key,version:2,reason:'Uji nonaktif'}])).success,true);assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 const audit=await call('getAuditHistory',[{module:'asuhan'}]);assert.equal(audit.rows.length,5);assert.ok(audit.rows.every(x=>x.action.startsWith('antropometri_')&&!JSON.stringify(x).includes('Metode sintetis')));
 assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>['SI_PAPI_ANTRO_METODE','SI_PAPI_AUDIT'].includes(n)))));
});
test('anthro simulation is read-only; formula injection, ambiguous tables, invalid input and failed simulations are rejected',async()=>{
 const {call,client}=setup(),def=anthroDef();
 const sim=await call('simulateAnthro',[{definition:def,input:{x:5,kelompok:'A'}}]);assert.equal(sim.success,true,sim.error);assert.equal(sim.results[0].value,10);assert.equal(client.reads.length,0);
 for(const expression of ['globalThis.fetch(1)','eval(1)','x.constructor','x;1','ref(koef,missing)','kelompok+1','1/0','sqrt(-1)','pow(100,99)']){
  const d=anthroDef();d.outputs[0].expression=expression;d.tests=[];
  assert.equal((await call('simulateAnthro',[{definition:d,input:{x:5,kelompok:'A'}}])).success,false,expression);
 }
 const bad=anthroDef();bad.tables[0].rows.push({keys:['[5;15]','A'],values:[7]});
 assert.equal((await call('simulateAnthro',[{definition:bad,input:{x:5,kelompok:'A'}}])).success,false);
 const hole=anthroDef();hole.tables[0].rows.splice(0,1);hole.tests=[];
 assert.equal((await call('simulateAnthro',[{definition:hole,input:{x:5,kelompok:'A'}}])).success,false);
 const overlap=anthroDef();overlap.classifications[0].range='[0;20]';assert.equal((await call('simulateAnthro',[{definition:overlap,input:{x:5,kelompok:'A'}}])).success,false);
 const failed=anthroDef();failed.tests[0].expected.hasil.value=99;
 const r=await call('saveAnthroDraft',[{methodId:'invalid_test',expectedLatest:0,definition:failed}]);assert.equal(r.success,true);assert.ok(r.tests.some(x=>!x.passed));
 const before=client.writes.length;
 assert.equal((await call('publishAnthro',[{methodId:'invalid_test',version:1,confirmed:true,reason:'Uji'}])).success,false);assert.equal(client.writes.length,before);
});
test('anthro incomplete classification does not invent a category; raw values classified before display rounding',async()=>{
 const {call}=setup();const def=anthroDef();def.outputs[0].expression='19.999';def.outputs[0].decimals=0;def.tests=[];const r=await call('simulateAnthro',[{definition:def,input:{x:5,kelompok:'A'}}]);assert.equal(r.results[0].display,20);assert.equal(r.results[0].category,'Kategori A');
 def.classifications=[{output:'hasil',label:'Kategori B',range:'[20;200]',source:'s1'}];
 const v=await call('simulateAnthro',[{definition:def,input:{x:5,kelompok:'A'}}]);assert.equal(v.results[0].category,null);assert.equal(v.results[0].classification,'outside');
});
test('anthro math conditions only evaluate selected numeric branch; no arbitrary JS',async()=>{
 const {call}=setup(),def=anthroDef();def.tests=[];def.outputs[0].expression='ifeq(x,0,7,10/x)';def.classifications=[];
 const a=await call('simulateAnthro',[{definition:def,input:{x:0,kelompok:'A'}}]);assert.equal(a.results[0].value,7);
 const b=await call('simulateAnthro',[{definition:def,input:{x:5,kelompok:'A'}}]);assert.equal(b.results[0].value,2);
 def.outputs[0].expression='iflt(x,2,1)';assert.equal((await call('simulateAnthro',[{definition:def,input:{x:1,kelompok:'A'}}])).success,false);
});

const importPack=(...keys)=>({format:'si-papi-anthro-import-v1',title:'Paket sintetis',notes:'Bukan data klinis',methods:keys.map(methodId=>({methodId,definition:anthroDef()}))});
const importExpected=p=>p.methods.map(m=>({methodId:m.methodId,latest:m.latest,active:m.active}));
test('anthro batch import preview is read-only; import creates all drafts and one audit in a single batch',async()=>{
 const {call,client}=setup(),pack=importPack('uji_batch_a','uji_batch_b');
 const p=await call('previewAnthroImport',[{package:pack}]);assert.equal(p.success,true,p.error);assert.equal(p.methods.length,2);assert.equal(p.hasExisting,false);assert.ok(p.methods.every(m=>m.tests.every(t=>t.passed)&&m.version===1&&m.active===null));assert.equal(client.writes.length,0);
 const args={package:pack,expected:importExpected(p),confirmed:true,allowExisting:false};
 assert.equal((await call('importAnthroDrafts',[{...args,confirmed:false}])).success,false);assert.equal(client.writes.length,0);
 const r=await call('importAnthroDrafts',[args]);assert.equal(r.success,true,r.error);assert.equal(r.methods.length,2);assert.equal(client.writes.length,1);
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 const list=await call('getAnthroAdmin');assert.equal(list.methods.length,2);assert.ok(list.methods.every(m=>m.latest===1&&m.active===null));
 const audit=await call('getAuditHistory',[{module:'asuhan'}]);assert.equal(audit.rows.length,1);assert.equal(audit.rows[0].action,'antropometri_impor_draf');assert.ok(!JSON.stringify(audit.rows).includes('Angka uji'));
 assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>['SI_PAPI_ANTRO_METODE','SI_PAPI_AUDIT'].includes(n)))));
});
test('anthro import existing method explicitly creates new draft, preserves active version, rejects stale preview',async()=>{
 const {call,client}=setup(),key='uji_existing',pack=importPack(key);
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:anthroDef()}]);
 const p1=await call('previewAnthroImport',[{package:pack}]);assert.equal(p1.hasExisting,true);assert.equal(p1.methods[0].latest,1);
 await call('publishAnthro',[{methodId:key,version:1,confirmed:true,reason:'Uji sintetis'}]);
 const before=client.writes.length;
 assert.equal((await call('importAnthroDrafts',[{package:pack,expected:importExpected(p1),confirmed:true,allowExisting:true}])).success,false);
 const p2=await call('previewAnthroImport',[{package:pack}]);assert.equal(p2.methods[0].active,1);
 const args={package:pack,expected:importExpected(p2),confirmed:true,allowExisting:false};
 assert.equal((await call('importAnthroDrafts',[args])).success,false);assert.equal(client.writes.length,before);
 const r=await call('importAnthroDrafts',[{...args,allowExisting:true}]);assert.equal(r.success,true,r.error);assert.equal(r.methods[0].version,2);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods[0].version,1);
 assert.equal((await call('getAnthroAdmin')).methods[0].latest,2);
 assert.equal((await call('importAnthroDrafts',[{...args,allowExisting:true}])).success,false);
});
test('anthro import rejects duplicates, invalid formulas, bad package/schema and oversize atomically',async()=>{
 const {call,client}=setup();
 const malicious=importPack('valid_a','bad_b');malicious.methods[1].definition.outputs[0].expression='eval(1)';
 const unexpected=importPack('bad_status');unexpected.methods[0].publish=true;
 const tooLarge=importPack('big');tooLarge.notes='x'.repeat(50000);
 for(const pack of [importPack('duplicate','duplicate'),malicious,unexpected,tooLarge,{...importPack('bad_format'),format:'other'},importPack(...Array.from({length:11},(_,i)=>'m'+i))]){
  const p=await call('previewAnthroImport',[{package:pack}]);assert.equal(p.success,false,JSON.stringify(p));
  const r=await call('importAnthroDrafts',[{package:pack,expected:[],confirmed:true,allowExisting:false}]);assert.equal(r.success,false);
 }
 assert.deepEqual((await call('getAnthroAdmin')).methods,[]);assert.equal(client.writes.length,0);
});
test('anthro imported source marker blocks publish until reviewed and saved as newer draft',async()=>{
 const {call}=setup(),pack=importPack('pending_biblio');pack.methods[0].definition.sources[0].author='[PERLU DILENGKAPI] Identitas sumber';
 const p=await call('previewAnthroImport',[{package:pack}]);assert.equal(p.success,true,p.error);assert.equal(p.methods[0].reviewRequired,true);
 const r=await call('importAnthroDrafts',[{package:pack,expected:importExpected(p),confirmed:true,allowExisting:false}]);assert.equal(r.success,true);
 const pub={methodId:'pending_biblio',version:1,confirmed:true,reason:'Uji'};
 const v=await call('publishAnthro',[pub]);assert.equal(v.success,false);assert.match(v.error,/perlu dilengkapi/i);
 const d=anthroDef();await call('saveAnthroDraft',[{methodId:'pending_biblio',expectedLatest:1,definition:d}]);
 assert.equal((await call('publishAnthro',[{...pub,version:2}])).success,true);
});
test('anthro failed confirmation/commit does not return successful import or create audit',async()=>{
 const {call,client}=setup(),pack=importPack('uji_fail_a','uji_fail_b');
 const p=await call('previewAnthroImport',[{package:pack}]);client.fail=true;
 await assert.rejects(()=>call('importAnthroDrafts',[{package:pack,expected:importExpected(p),confirmed:true,allowExisting:false}]),/tidak dapat dikonfirmasi/);
 assert.equal(client.writes.length,0);assert.deepEqual((await call('getAnthroAdmin')).methods,[]);assert.equal((await call('getAuditHistory',[{module:'asuhan'}])).total,0);
});

test('v141 simulation catalog and preset RPC require Asuhan; no access to patient sheets or writes',async()=>{
 const {call,client}=setup();
 for(const [method,args] of [['getAnthroSimulationCatalog',[]],['runAnthroSimulationCase',[{}]]]){
  for(const actor of [temperature,{...admin,asuhan:false},{uid:'',asuhan:true}])await assert.rejects(()=>call(method,args,actor),{status:403});
 }
 assert.equal(client.reads.length,0);
 assert.deepEqual((await call('getAnthroSimulationCatalog',[],clinical)).methods,[]);
 await call('saveAnthroDraft',[{methodId:'sim_uji',expectedLatest:0,definition:anthroDef()}]);
 client.reads.length=0;client.writes.length=0;
 const cat=await call('getAnthroSimulationCatalog',[],clinical);
 assert.equal(cat.mode,'simulation');assert.equal(cat.methods.length,1);
 assert.equal(cat.methods[0].status,'draft');assert.equal(cat.methods[0].caseCount,2);assert.equal(cat.methods[0].activeVersion,null);
 for(const key of ['definition','tests','tables','author','uid','events'])assert.ok(!Object.hasOwn(cat.methods[0],key));
 const args={methodId:'sim_uji',version:1,caseIndex:0};
 const result=await call('runAnthroSimulationCase',[args],clinical);
 assert.equal(result.mode,'simulation');assert.equal(result.passed,true);assert.equal(result.results[0].value,10);assert.equal(result.results[0].expected,10);
 for(const a of [{...args,input:{x:8,kelompok:'A'}},{...args,definition:anthroDef()},{...args,caseIndex:-1},{...args,caseIndex:2},{...args,caseIndex:'0'},{...args,version:99}])assert.equal((await call('runAnthroSimulationCase',[a],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{methodId:'sim_uji',version:1,input:{x:5,kelompok:'A'}}],clinical)).success,false);
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 assert.equal(client.writes.length,0);assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>n==='SI_PAPI_ANTRO_METODE'))));
});
test('v141 keeps older published clinical version while simulating latest draft; stale simulation denied',async()=>{
 const {call}=setup(),key='sim_versi';
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:anthroDef()}]);
 const publish={methodId:key,version:1,confirmed:true,reason:'Uji sintetis'};
 assert.equal((await call('publishAnthro',[publish])).success,true);
 let m=(await call('getAnthroSimulationCatalog',[],clinical)).methods[0];assert.equal(m.status,'active');assert.equal(m.activeVersion,1);
 const d=anthroDef();d.sources[0].location='[PERLU DILENGKAPI]';
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:d}]);
 m=(await call('getAnthroSimulationCatalog',[],clinical)).methods[0];assert.equal(m.status,'source_pending');assert.equal(m.version,2);assert.equal(m.activeVersion,1);
 assert.equal((await call('runAnthroSimulationCase',[{methodId:key,version:1,caseIndex:0}],clinical)).success,false);
 assert.equal((await call('runAnthroSimulationCase',[{methodId:key,version:2,caseIndex:0}],clinical)).passed,true);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods[0].version,1);
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:{x:5,kelompok:'A'}}],clinical)).success,true);
 assert.equal((await call('publishAnthro',[{...publish,version:2}])).success,false);
 assert.equal((await call('deactivateAnthro',[{methodId:key,version:1,reason:'Uji'}])).success,true);
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 assert.equal((await call('getAnthroSimulationCatalog',[],clinical)).methods[0].activeVersion,null);
});
test('v141 training-only remains blocked even when bibliography marker removed',async()=>{
 const {call,client}=setup();
 for(const [key,modify] of [
  ['sim_name',d=>d.name='[SIMULASI] Metode uji'],
  ['sim_option',d=>d.fields.push({id:'konfirmasi',label:'Khusus sintetis',unit:'',type:'select',options:['Ya - simulasi']})],
 ]){
  const d=anthroDef();modify(d);
  if(key==='sim_option')d.tests.forEach(t=>t.input.konfirmasi='Ya - simulasi');
  assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:d}])).success,true);
  const p=await call('publishAnthro',[{methodId:key,version:1,confirmed:true,reason:'Uji sintetis'}]);assert.equal(p.success,false);assert.match(p.error,/khusus simulasi/i);
  // Old/manual PUBLISH event must not bypass clinical guard.
  client.rows('ASUHAN_SPREADSHEET_ID','SI_PAPI_ANTRO_METODE').push([key,1,'PUBLISH',new Date().toISOString(),'legacy','legacy','','Uji lama']);
  assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:d.tests[0].input}],clinical)).success,false);
 }
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
 const cat=await call('getAnthroSimulationCatalog',[],clinical);assert.ok(cat.methods.every(m=>m.status==='simulation_only'&&m.activeVersion===null));
});
test('v141 absent cases, failed expectations and calculation errors stay nonclinical',async()=>{
 const {call}=setup();
 for(const [key,modify] of [
  ['no_cases',d=>d.tests=[]],
  ['mismatch',d=>d.tests[0].expected.hasil.value=99],
  ['bad_domain',d=>d.outputs[0].expression='1/(x-x)'],
 ]){
  const d=anthroDef();modify(d);assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:d}])).success,true);
  const r=await call('runAnthroSimulationCase',[{methodId:key,version:1,caseIndex:0}],clinical);
  if(key==='no_cases')assert.equal(r.success,false);else{assert.equal(r.success,true);assert.equal(r.passed,false);assert.equal(r.calculationFailed,key==='bad_domain');}
  assert.equal((await call('publishAnthro',[{methodId:key,version:1,confirmed:true,reason:'Uji'}])).success,false);
 }
 assert.equal((await call('getAnthroSimulationCatalog',[],clinical)).methods.find(m=>m.id==='no_cases').caseCount,0);
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
});

test('v142 category metadata is optional and versioned; changing category never publishes a draft',async()=>{
 const {call,client}=setup(),key='kategori_uji',d=anthroDef();
 d.fields.push({id:'jk',label:'Jenis kelamin',type:'select',unit:'',options:['Laki-laki','Wanita']});
 d.tests.forEach(t=>t.input.jk='Wanita');
 const a={methodId:key,expectedLatest:0,definition:d};
 assert.equal((await call('saveAnthroDraft',[a])).success,true);
 assert.equal((await call('getAnthroSimulationCatalog',[],clinical)).methods[0].category,'Lainnya');
 assert.deepEqual((await call('getAnthroSimulationCatalog',[],clinical)).methods[0].sexOptions,['Laki-laki','Perempuan']);
 assert.equal((await call('publishAnthro',[{methodId:key,version:1,confirmed:true,reason:'Uji sintetis'}])).success,true);
 const before=client.writes.length;
 const newer={...d,category:'Kategori uji baru'};
 assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:newer}],clinical).catch(e=>e)).status,403);
 for(const category of [123,{},'x'.repeat(61),'Baris|baru','Baris\nbaru']){
  assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:{...d,category}}])).success,false);
 }
 assert.equal(client.writes.length,before);
 assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:newer}])).success,true);
 const sim=(await call('getAnthroSimulationCatalog',[],clinical)).methods[0];
 assert.equal(sim.category,'Kategori uji baru');assert.equal(sim.version,2);assert.equal(sim.activeVersion,1);assert.equal(sim.status,'draft');
 const live=(await call('getAnthroCatalog',[],clinical)).methods[0];assert.equal(live.category,'Lainnya');assert.equal(live.version,1);
 const old=await call('getAnthroVersion',[{methodId:key,version:1}]);assert.ok(!Object.hasOwn(old.definition,'category'));
 const recent=await call('getAnthroVersion',[{methodId:key,version:2}]);assert.equal(recent.definition.category,'Kategori uji baru');
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:d.tests[0].input}],clinical)).results[0].value,10);
 assert.equal((await call('calculateAnthro',[{methodId:key,version:2,input:d.tests[0].input}],clinical)).success,false);
});
test('v142 import preserves category without bypassing simulation-only or reference restrictions',async()=>{
 const {call,client}=setup(),pack=importPack('kategori_sim');
 const d=pack.methods[0].definition;d.category='  estimasi berat badan  ';d.name='[SIMULASI] Metode uji';
 const preview=await call('previewAnthroImport',[{package:pack}]);assert.equal(preview.success,true);assert.equal(preview.methods[0].category,'Estimasi berat badan');assert.equal(client.writes.length,0);
 const r=await call('importAnthroDrafts',[{package:pack,expected:importExpected(preview),confirmed:true,allowExisting:false}]);assert.equal(r.success,true);
 const m=(await call('getAnthroAdmin')).methods[0];assert.equal(m.category,'Estimasi berat badan');assert.equal(m.active,null);
 const sim=(await call('getAnthroSimulationCatalog',[],clinical)).methods[0];assert.equal(sim.category,'Estimasi berat badan');assert.equal(sim.status,'simulation_only');assert.deepEqual(sim.sexOptions,[]);
 assert.equal((await call('publishAnthro',[{methodId:m.id,version:1,confirmed:true,reason:'Uji'}])).success,false);
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods,[]);
});
test('v142 legacy output IDs map to categories without changing definition',async()=>{
 const {methodCategory,methodSexOptions}=await import('../src/instalasi/anthropometry.js');
 for(const [id,label,expected] of [
 ['imt','IMT','Perhitungan IMT'],['bb_estimasi','BB','Estimasi berat badan'],
 ['tb_estimasi','TB','Estimasi tinggi badan'],['pb_rebah','Panjang badan tirah baring','Estimasi tinggi badan'],
 ['bbr','Rasio BBR','Penilaian status gizi'],['rasio','Persentase terhadap LiLA standar','Penilaian status gizi'],
 ['rasio','Rasio lain','Lainnya']
 ]){
  const d={outputs:[{id,label}]};const prior=JSON.stringify(d);assert.equal(methodCategory(d),expected);assert.equal(JSON.stringify(d),prior);
 }
 assert.equal(methodCategory({outputs:[{id:'bb_estimasi'},{id:'tb_estimasi'}]}),'Lainnya');
 assert.equal(methodCategory({category:'Kategori khusus',outputs:[{id:'imt'}]}),'Kategori khusus');
 assert.deepEqual(methodSexOptions({fields:[{type:'select',id:'jk',options:['Laki - Laki','Wanita','Tidak diketahui']}]}),['Laki-laki','Perempuan']);
 assert.deepEqual(methodSexOptions({name:'Metode wanita',fields:[]}),[]);
});

test('v143 derives integer navigation ranges from explicit age in years and inclusive/exclusive eligibility',async()=>{
 const {methodAgeRange,methodSexOptions}=await import('../src/instalasi/anthropometry.js');
 const age={id:'usia',label:'Usia',type:'number',unit:'tahun',min:18,max:90};
 const d={fields:[age],eligibility:[{field:'usia',match:'[20;65)'},{field:'usia',match:'(21;70]'}]};
 assert.deepEqual(methodAgeRange(d),{min:22,max:64});
 assert.deepEqual(methodAgeRange({fields:[age],eligibility:[{field:'usia',match:'65'}]}),{min:65,max:65});
 assert.deepEqual(methodAgeRange({fields:[age],eligibility:[{field:'usia',match:'(62.2;64.2)'}]}),{min:63,max:64});
 assert.deepEqual(methodAgeRange({fields:[age],eligibility:[{field:'usia',match:'[0;5]'}]}),{empty:true});
 assert.equal(methodAgeRange({fields:[{...age,unit:'bulan'}],eligibility:[]}),null);
 assert.equal(methodAgeRange({fields:[],eligibility:[]}),null);
 assert.equal(methodAgeRange({fields:[age,{...age,id:'umur'}],eligibility:[]}),null);
 assert.deepEqual(methodSexOptions({fields:[{type:'select',id:'jk',options:['Laki-laki','Wanita']}],eligibility:[{field:'jk',match:'Wanita'}]}),['Perempuan']);
});
test('v143 clinical and simulation metadata reflect respective versions without accepting age filters as clinical input',async()=>{
 const {call,client}=setup(),key='usia_uji',d=anthroDef();
 d.fields.push({id:'usia',label:'Usia',type:'number',unit:'tahun',min:18,max:90});
 d.eligibility.push({field:'usia',match:'[18;65)'});
 d.tests.forEach(t=>t.input.usia=25);
 assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:d}])).success,true);
 assert.equal((await call('publishAnthro',[{methodId:key,version:1,confirmed:true,reason:'Sintetis'}])).success,true);
 const newer=structuredClone(d);newer.eligibility.at(-1).match='[20;30]';
 assert.equal((await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:newer}])).success,true);
 const before=client.writes.length;
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods[0].ageRange,{min:18,max:64});
 const m=(await call('getAnthroSimulationCatalog',[],clinical)).methods[0];assert.deepEqual(m.ageRange,{min:20,max:30});assert.equal(m.status,'draft');
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:{...d.tests[0].input,usia:65}}],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{methodId:key,version:1,input:d.tests[0].input}],clinical)).success,true);
 assert.equal((await call('runAnthroSimulationCase',[{methodId:key,version:2,caseIndex:0,ageRange:'18-29'}],clinical)).success,false);
 assert.equal((await call('runAnthroSimulationCase',[{methodId:key,version:2,caseIndex:0}],clinical)).passed,true);
 assert.equal(client.writes.length,before);
});

test('v144 manual synthetic inputs calculate any valid draft, including methods without stored cases, without clinical publication or writes',async()=>{
 const {call,client,events}=setup(),d=anthroDef();
 d.name='[SIMULASI] Latihan';d.tests=[];d.sources[0].title='Sumber [PERLU DILENGKAPI]';
 assert.equal((await call('saveAnthroDraft',[{methodId:'manual_uji',expectedLatest:0,definition:d}])).success,true);
 client.reads.length=client.writes.length=events.length=0;
 const m=(await call('getAnthroSimulationCatalog',[],clinical)).methods[0];
 assert.deepEqual(m.fields,d.fields);assert.equal(m.notes,d.notes);assert.equal(m.caseCount,0);
 assert.ok(['simulation_only','source_pending'].includes(m.status));
 const r=await call('runAnthroSimulationInput',[{methodId:m.id,version:m.version,input:{x:8,kelompok:'B'},syntheticConfirmed:true}],clinical);
 assert.equal(r.success,true);assert.equal(r.mode,'simulation');assert.equal(r.synthetic,true);
 assert.equal(r.results[0].value,32);assert.equal(r.results[1].value,33);assert.equal(r.results[0].category,'Kategori B');
 assert.ok(!Object.hasOwn(r,'passed'));assert.ok(!Object.hasOwn(r.results[0],'expected'));assert.equal(r.inputs[0].value,8);
 assert.equal((await call('calculateAnthro',[{methodId:m.id,version:m.version,input:{x:8,kelompok:'B'}}],clinical)).success,false);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods.length,0);
 assert.equal(client.writes.length,0);assert.equal(events.length,0);assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>n==='SI_PAPI_ANTRO_METODE'))));
});
test('v144 manual simulation rejects unauthorized users, stale versions, arbitrary inputs, patient identifiers, missing confirmation and invalid measurements',async()=>{
 const {call,client}=setup();
 for(const actor of [temperature,{...admin,asuhan:false},{uid:'',asuhan:true},{uid:'bad',asuhan:'true'}])await assert.rejects(()=>call('runAnthroSimulationInput',[{}],actor),{status:403});
 assert.equal(client.reads.length,0);
 const d=anthroDef(),key='manual_uji';
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:d}]);
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:d}]);
 const arg={methodId:key,version:2,input:{x:8,kelompok:'A'},syntheticConfirmed:true},before=client.writes.length;
 for(const a of [{...arg,version:1},{...arg,syntheticConfirmed:false},{...arg,syntheticConfirmed:'true'},{...arg,definition:d},{...arg,clinical:true},{...arg,noRM:'fiktif'},{...arg,input:{x:8,kelompok:'A',nama:'fiktif'}},{...arg,input:{x:51,kelompok:'A'}},{...arg,input:{x:'8',kelompok:'A'}},{...arg,input:{x:8,kelompok:'C'}},{...arg,input:{x:8}},{...arg,input:{x:Infinity,kelompok:'A'}}]){
  const r=await call('runAnthroSimulationInput',[a],clinical);assert.equal(r.success,false);assert.ok(!Object.hasOwn(r,'results'));
 }
 assert.equal((await call('runAnthroSimulationInput',[arg],clinical)).success,true);
 assert.equal(client.writes.length,before);
});
test('v144 manual simulation uses the same exact table and numeric validation engine and keeps clinical active pointer untouched',async()=>{
 const {call,client}=setup(),key='manual_tabel',d=anthroDef();
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:0,definition:d}]);
 assert.equal((await call('publishAnthro',[{methodId:key,version:1,confirmed:true,reason:'Uji sintetis'}])).success,true);
 const draft=structuredClone(d);draft.tables[0].rows=draft.tables[0].rows.filter(row=>row.keys[1]!=='B');draft.tests=[];
 await call('saveAnthroDraft',[{methodId:key,expectedLatest:1,definition:draft}]);
 const before=client.writes.length,arg={methodId:key,version:2,input:{x:8,kelompok:'B'},syntheticConfirmed:true};
 const r=await call('runAnthroSimulationInput',[arg],clinical);assert.equal(r.success,false);assert.match(r.error,/Tidak ada satu baris referensi/);
 const r2=await call('runAnthroSimulationInput',[{...arg,input:{x:8,kelompok:'A'}}],clinical);assert.equal(r2.results[0].value,16);
 const active=await call('calculateAnthro',[{methodId:key,version:1,input:arg.input}],clinical);assert.equal(active.results[0].value,32);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods[0].version,1);assert.equal(client.writes.length,before);
});

test('v145 batch preview is read-only and both new RPCs require explicit admin and Asuhan rights',async()=>{
 const {call,client}=setup();
 for(const actor of [clinical,temperature,{...admin,asuhan:false},{...admin,admin:false}]){
  await assert.rejects(()=>call('previewAnthroPublication',[],actor),{status:403});
  await assert.rejects(()=>call('publishAnthroBatch',[{}],actor),{status:403});
 }
 assert.equal(client.reads.length,0);assert.equal(client.writes.length,0);
 const preview=await call('previewAnthroPublication');
 assert.deepEqual(preview.methods,[]);assert.equal(preview.maxBatch,100);
 assert.equal(client.writes.length,0);
 assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>n==='SI_PAPI_ANTRO_METODE'))));
});

const batchSelection=p=>p.methods.filter(m=>m.eligible).map(({methodId,version,active})=>({methodId,version,active}));
test('v145 publishes 37 eligible synthetic fixtures in one atomic write, with server actor, timestamp, source and arithmetic audit; no note required',async()=>{
 const {client,call,events}=setup();
 for(let i=0;i<37;i++){
  const d=anthroDef();d.name='Fixture '+i;
  const r=await call('saveAnthroDraft',[{methodId:'uji_batch_'+i,expectedLatest:0,definition:d}]);assert.ok(r.success,r.error);
 }
 const prior=client.writes.length,beforeEvents=events.length;
 const p=await call('previewAnthroPublication');
 assert.equal(p.methods.length,37);assert(p.methods.every(m=>m.eligible&&m.tests.every(t=>t.passed)&&m.sources[0].id==='s1'));
 assert.equal(client.writes.length,prior);assert.equal(events.length,beforeEvents);
 const selected=batchSelection(p);
 assert.equal((await call('publishAnthroBatch',[{selected,confirmed:false}])).success,false);
 const r=await call('publishAnthroBatch',[{selected,confirmed:true}]);assert.ok(r.success,r.error);assert.equal(r.count,37);
 assert.equal(client.writes.length,prior+1);assert.equal(events.length,beforeEvents+1);
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','SI_PAPI_ANTRO_METODE');
 const published=rows.filter(row=>row[2]==='PUBLISH');
 assert.equal(published.length,37);
 assert(published.every(row=>row[4]===admin.uid&&row[5]===admin.username&&!Number.isNaN(Date.parse(row[3]))&&row[7].includes('Referensi versi: s1')&&row[7].includes('2/2 lulus')&&row[7].includes('massal')));
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods.length,37);
 const audit=await call('getAuditHistory',[{module:'asuhan'}]);
 assert.equal(audit.rows[0].action,'antropometri_publikasi_massal');
 assert.ok(!JSON.stringify(audit.rows[0]).includes('Fixture'));
 assert.equal((await call('publishAnthroBatch',[{selected,confirmed:true}])).success,false);
 assert.equal(client.writes.length,prior+1);
 assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>['SI_PAPI_ANTRO_METODE','SI_PAPI_AUDIT'].includes(n)))));
});
test('v145 blocks incomplete, training, demo, insufficient, failed and historically published versions; mixed selection writes nothing',async()=>{
 const {client,call,events}=setup();
 const fixtures={
  ready:anthroDef(),pending:anthroDef(),training:anthroDef(),demo:anthroDef(),few:anthroDef(),failed:anthroDef(),historic:anthroDef(),active:anthroDef()
 };
 fixtures.pending.sources[0].author='[PERLU DILENGKAPI] Tim uji';
 fixtures.training.name='[SIMULASI] Fixture';
 fixtures.demo.sources.push({id:'latihan',title:'Contoh aritmetika internal (bukan buku klinis)',author:'Demo',location:'Latihan',url:''});
 fixtures.few.tests=fixtures.few.tests.slice(0,1);
 fixtures.failed.tests[0].expected.hasil.value=999;
 for(const [methodId,definition] of Object.entries(fixtures))assert.ok((await call('saveAnthroDraft',[{methodId,expectedLatest:0,definition}])).success);
 for(const methodId of ['historic','active'])assert.ok((await call('publishAnthro',[{methodId,version:1,confirmed:true}])).success);
 assert.ok((await call('deactivateAnthro',[{methodId:'historic',version:1,reason:'Uji'}])).success);
 const before=client.writes.length,beforeEvents=events.length,p=await call('previewAnthroPublication');
 assert.deepEqual(p.methods.filter(m=>m.eligible).map(m=>m.methodId),['ready']);
 for(const m of p.methods.filter(m=>!m.eligible)){
  const selected=[...batchSelection(p),{methodId:m.methodId,version:m.version,active:m.active}];
  assert.equal((await call('publishAnthroBatch',[{selected,confirmed:true}])).success,false,m.methodId);
  assert.ok(m.blockers.length);
 }
 assert.equal(client.writes.length,before);assert.equal(events.length,beforeEvents);
 const r=await call('publishAnthroBatch',[{selected:batchSelection(p),confirmed:true,note:'Catatan kolektif'}]);assert.ok(r.success,r.error);
 assert.equal(client.writes.length,before+1);
 const cat=(await call('getAnthroCatalog',[],clinical)).methods;
 assert.deepEqual(cat.map(m=>m.id).sort(),['active','ready']);
 const row=client.rows('ASUHAN_SPREADSHEET_ID','SI_PAPI_ANTRO_METODE').findLast(row=>row[2]==='PUBLISH'&&row[0]==='ready');
 assert.match(row[7],/Catatan tambahan: Catatan kolektif/);
 const sim=await call('getAnthroSimulationCatalog',[],clinical);assert.equal(sim.methods.length,8);
});
test('v145 stale version, stale active pointer, duplicates, forged actor and oversized selection are fail-closed',async()=>{
 const {client,call}=setup();
 const save=(methodId,expectedLatest)=>call('saveAnthroDraft',[{methodId,expectedLatest,definition:anthroDef()}]);
 for(const key of ['first','second'])assert.ok((await save(key,0)).success);
 assert.ok((await call('publishAnthro',[{methodId:'first',version:1,confirmed:true,reason:''}])).success);
 assert.ok((await save('first',1)).success);
 const selected=batchSelection(await call('previewAnthroPublication'));
 assert.equal(selected.find(x=>x.methodId==='first').active,1);
 assert.ok((await call('deactivateAnthro',[{methodId:'first',version:1,reason:'Uji'}])).success);
 const before=client.writes.length;
 const stale=await call('publishAnthroBatch',[{selected,confirmed:true}]);assert.equal(stale.success,false);assert.match(stale.error,/berubah/);
 assert.equal(client.writes.length,before);
 const selected2=batchSelection(await call('previewAnthroPublication'));
 assert.ok((await save('second',1)).success);
 const now=client.writes.length;
 for(const args of [{selected:selected2,confirmed:true},{selected:[],confirmed:true},{selected:Array(101).fill(selected2[0]),confirmed:true},{selected:[selected2[0],selected2[0]],confirmed:true},{selected:selected2,confirmed:true,username:'forged'},{selected:selected2,confirmed:true,note:'x'.repeat(401)},{selected:selected2,confirmed:'true'},{selected:[{...selected2[0],uid:'forged'}],confirmed:true}]){
  assert.equal((await call('publishAnthroBatch',[args])).success,false);
 }
 assert.equal(client.writes.length,now);
 const p=await call('previewAnthroPublication');assert.ok((await call('publishAnthroBatch',[{selected:batchSelection(p),confirmed:true}])).success);
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods.map(m=>m.version),[2,2]);
});
test('v145 batch commit failure returns no confirmed success or audit event',async()=>{
 const {client,call,events}=setup();
 assert.ok((await call('saveAnthroDraft',[{methodId:'failed_commit',expectedLatest:0,definition:anthroDef()}])).success);
 const p=await call('previewAnthroPublication'),before=client.writes.length,beforeEvents=events.length;
 client.fail=true;
 await assert.rejects(()=>call('publishAnthroBatch',[{selected:batchSelection(p),confirmed:true}]),/tidak dapat dikonfirmasi/);
 assert.equal(client.writes.length,before);assert.equal(events.length,beforeEvents);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods.length,0);
});

test('v145 formula catalog read rights require Asuhan only and never query patient or audit tabs',async()=>{
 const {call,client}=setup();
 for(const actor of [temperature,{...admin,asuhan:false}]){
  await assert.rejects(()=>call('getAnthroFormulaCatalog',[],actor),{status:403});
  await assert.rejects(()=>call('getAnthroFormulaDetail',[{methodId:'formula',version:1}],actor),{status:403});
 }
 assert.equal(client.reads.length,0);assert.equal(client.writes.length,0);
 const d=anthroDef();d.name='Rumus untuk telaah';d.sources[0].url='https://example.invalid/reference';d.fields.push({id:'usia',label:'Usia',type:'number',unit:'tahun',min:18,max:75.8});
 d.tests.forEach(t=>{t.input.usia=40;});
 assert.ok((await call('saveAnthroDraft',[{methodId:'formula',expectedLatest:0,definition:d}])).success);
 client.reads=[];const writes=client.writes.length;
 const list=await call('getAnthroFormulaCatalog',[],clinical);assert.equal(list.methodCount,1);assert.equal(list.methods[0].status,'draft');
 assert.equal(list.methods[0].clinicalAvailable,false);assert.deepEqual(list.methods[0].ageRange,{min:18,max:75});
 const r=await call('getAnthroFormulaDetail',[{methodId:'formula',version:1}],clinical);
 assert.ok(r.success,r.error);assert.equal(r.method.status,'draft');assert.equal(r.reference.outputs[0].expression,d.outputs[0].expression);
 assert.deepEqual(r.reference.tables,d.tables);assert.deepEqual(r.reference.classifications,d.classifications);assert.deepEqual(r.reference.eligibility,d.eligibility);
 assert.equal(r.reference.fields.find(f=>f.id==='usia').max,75.8);assert.deepEqual(r.reference.sources,d.sources);
 for(const forbidden of ['tests','events','author','uid','reason','input','expected'])assert.ok(!Object.hasOwn(r.reference,forbidden)&&!Object.hasOwn(r.method,forbidden));
 assert.equal((await call('getAnthroFormulaDetail',[{methodId:'formula',version:1,nama:'RAHASIA'}],clinical)).success,false);
 assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&(!x.names||x.names.every(n=>n==='SI_PAPI_ANTRO_METODE'))));
 assert.equal(client.writes.length,writes);
});
test('v145 formula catalog differentiates active and latest draft, rejects historical versions after pointer changes',async()=>{
 const {call,client}=setup();
 const d=anthroDef(),methodId='evolving';
 assert.ok((await call('saveAnthroDraft',[{methodId,expectedLatest:0,definition:d}])).success);
 assert.ok((await call('publishAnthro',[{methodId,version:1,confirmed:true}])).success);
 const newer=structuredClone(d);newer.name='Draf revisi';newer.sources[0].title='[PERLU DILENGKAPI] Sumber uji';
 assert.ok((await call('saveAnthroDraft',[{methodId,expectedLatest:1,definition:newer}])).success);
 const p=await call('getAnthroFormulaCatalog',[],clinical);
 assert.equal(p.methodCount,1);assert.equal(p.methods.length,2);
 const active=p.methods.find(m=>m.version===1),latest=p.methods.find(m=>m.version===2);
 assert.equal(active.status,'active');assert.equal(active.clinicalAvailable,true);assert.equal(active.isLatest,false);
 assert.equal(latest.status,'source_pending');assert.equal(latest.clinicalAvailable,false);assert.equal(latest.active,1);
 const r1=await call('getAnthroFormulaDetail',[{methodId,version:1}],clinical),r2=await call('getAnthroFormulaDetail',[{methodId,version:2}],clinical);
 assert.equal(r1.reference.sources[0].title,d.sources[0].title);
 assert.equal(r2.reference.sources[0].title,newer.sources[0].title);
 assert.equal((await call('getAnthroCatalog',[],clinical)).methods[0].version,1);
 assert.ok((await call('deactivateAnthro',[{methodId,version:1,reason:'Uji'}])).success);
 const writes=client.writes.length;
 assert.equal((await call('getAnthroFormulaDetail',[{methodId,version:1}],clinical)).success,false);
 assert.equal((await call('getAnthroFormulaCatalog',[],clinical)).methods.length,1);
 assert.equal(client.writes.length,writes);
});
test('v145 catalog status distinguishes simulation, blocked, inactive and invalid definitions without giving active permission',async()=>{
 const {client,call}=setup();
 const defs={training:anthroDef(),few:anthroDef(),bad:anthroDef(),retired:anthroDef(),invalid:anthroDef()};
 defs.training.name='[SIMULASI] Fixture';defs.few.tests=[];defs.bad.tests[0].expected.hasil.value=999;
 for(const [methodId,definition] of Object.entries(defs))assert.ok((await call('saveAnthroDraft',[{methodId,expectedLatest:0,definition}])).success);
 assert.ok((await call('publishAnthro',[{methodId:'retired',version:1,confirmed:true}])).success);
 assert.ok((await call('deactivateAnthro',[{methodId:'retired',version:1,reason:'Uji'}])).success);
 // Simulate corruption outside the application. Fail closed and keep remaining entries browsable.
 const row=client.rows('ASUHAN_SPREADSHEET_ID','SI_PAPI_ANTRO_METODE').find(r=>r[0]==='invalid');
 const broken=JSON.parse(row[6]);broken.outputs[0].expression='alert(1)';row[6]=JSON.stringify(broken);
 const writes=client.writes.length;
 const list=await call('getAnthroFormulaCatalog',[],clinical);
 assert.equal(list.methodCount,5);assert(list.methods.every(m=>!m.clinicalAvailable));
 assert.deepEqual(Object.fromEntries(list.methods.map(m=>[m.id,m.status])),{training:'simulation_only',few:'blocked',bad:'blocked',retired:'inactive',invalid:'invalid'});
 assert.equal((await call('getAnthroFormulaDetail',[{methodId:'invalid',version:1}],clinical)).success,false);
 assert.ok((await call('getAnthroFormulaDetail',[{methodId:'training',version:1}],clinical)).success);
 assert.equal(client.writes.length,writes);
});

test('temperature recorder is the verified profile name, not a selectable or forged request name, in both storage formats',async()=>{
 for(const mode of ['PER_ROOM','CENTRAL']){
  const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:mode});
  const name='Petugas Baru Uji',actor={...temperature,name};
  const target=mode==='PER_ROOM'?'Chiller 1':'Pencatatan_Suhu',col=mode==='PER_ROOM'?4:3;
  const original=structuredClone(client.rows('TEMP_SPREADSHEET_ID',target));
  const before=await call('getAppData',[],actor);assert.equal(before.pencatat,name);assert.deepEqual(before.petugas,[name]);
  const {petugas,...newRec}=rec;
  for(const [i,input] of [newRec,{...rec,petugas:'Nama Orang Lain',name:'Palsu',username:'palsu',uid:'palsu'},{...rec,petugas:{fake:true}}].entries()){
   const r=await call('saveTemperatureRecord',[{...input,tanggal:'2026-12-'+(14-i)}],actor);assert.equal(r.success,true);assert.equal(r.data.petugas,name);assert.equal(client.rows('TEMP_SPREADSHEET_ID',target).at(-1)[col],name);
  }
  assert.deepEqual(client.rows('TEMP_SPREADSHEET_ID',target).slice(0,original.length),original);
  assert.ok(client.reads.every(x=>!x.names?.includes('Pencatat_Suhu')));
  const report=await call('getSuhuData',[{petugas:name}],actor);assert.equal(report.total,3);assert.ok(report.petugas.includes('Demo Petugas'));
  const audit=await call('getAuditHistory',[{module:'suhu'}]);assert.equal(audit.total,3);assert.ok(audit.rows.every(x=>x.username===actor.username));
 }
});
test('temperature works without legacy staff master; admin room and limits, history and diagnostics still available',async()=>{
 for(const mode of ['PER_ROOM','CENTRAL']){
  const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:mode});
  client.store.get(ENV.TEMP_SPREADSHEET_ID).delete('Pencatat_Suhu');
  const a=await call('getAppData',[],temperature);assert.equal(a.success,true);assert.deepEqual(a.ruangan,['Chiller 1']);assert.equal(a.pencatat,temperature.name);
  assert.equal((await call('saveTemperatureRecord',[rec],temperature)).success,true);
  const m=await call('getMasterAdmin',[{module:'suhu'}]);assert.equal(m.success,true);assert.equal(m.staffMasterAvailable,false);assert.deepEqual(m.staff,[]);
  const r=await call('getSuhuData',[{}]);assert.ok(r.petugas.includes('Demo Petugas'));assert.ok(r.petugas.includes(temperature.name));
  assert.equal((await call('setTemperatureLimit',[{room:'Chiller 1',min:0,max:8,active:true}])).success,true);
  assert.ok((await call('getConfigurationStatus')).checks.filter(x=>/suhu/i.test(x.label)).every(x=>x.ok));
 }
});
test('recorder profile changes apply only to new rows; names stay literal and report filter lists other historical recorders',async()=>{
 const {client,call}=setup();
 const a={...temperature,name:'Nama Lama'},b={...temperature,name:'=Nama Baru'};
 for(const [i,actor] of [a,b].entries())assert.equal((await call('saveTemperatureRecord',[{...rec,tanggal:'2026-12-'+(14-i)}],actor)).success,true);
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');assert.equal(rows.at(-2)[4],a.name);assert.equal(rows.at(-1)[4],b.name);
 const saved=client.writes.at(-1).requests[0].appendCells.rows[0].values[4];assert.deepEqual(saved,{userEnteredValue:{stringValue:b.name}});
 const filtered=await call('getSuhuData',[{petugas:a.name,ruangan:'Chiller 1'}]);assert.equal(filtered.total,1);assert.ok(filtered.petugas.includes(b.name));assert.ok(filtered.petugas.includes('Demo Petugas'));
 const n=client.writes.length;
 for(const name of ['',null,' '.repeat(5),'x'.repeat(151)])assert.equal((await call('saveTemperatureRecord',[rec],{...temperature,name})).success,false);
 assert.equal(client.writes.length,n);
});

test('v145 schedule is role-scoped, defaults to 3 WITA slots, and persists configured times atomically',async()=>{
 const {call,client}=setup();
 const r=await call('getMasterAdmin',[{module:'suhu'}]);
 assert.deepEqual(r.schedules[0].times,['06:00','14:00','22:00']);
 await assert.rejects(call('setTemperatureSchedule',[{room:'Chiller 1',times:['06:00']}],temperature),/Akses ditolak/);
 await assert.rejects(call('setTemperatureSchedule',[{room:'Chiller 1',times:['06:00']}],{...admin,readOnlySuhu:true}),/Akses ditolak/);
 for(const times of [[],['25:00'],['06:00','06:00']])assert.equal((await call('setTemperatureSchedule',[{room:'Chiller 1',times}])).success,false);
 assert.equal(client.writes.length,0);
 assert.equal((await call('setTemperatureSchedule',[{room:'Chiller 1',times:['18:00','08:00']}])).success,true);
 assert.equal(client.writes.length,1);
 assert.deepEqual((await call('getMasterAdmin',[{module:'suhu'}])).schedules[0].times,['08:00','18:00']);
 assert.equal((await call('getDashboardData',[{period:'month'}],temperature)).schedule.length,2);
});
test('v145 readonly denies writes with explicit role and module rights but preserves reads',async()=>{
 const {call,client}=setup();
 await assert.rejects(call('hitungGiziDewasa',[adult],{...clinical,readOnlyAsuhan:true}),/Akses ditolak/);
 await assert.rejects(call('saveTemperatureRecord',[rec],{...temperature,readOnlySuhu:true}),/Akses ditolak/);
 assert.equal((await call('getSuhuData',[{}],{...temperature,readOnlySuhu:true})).success,true);
 assert.equal(client.writes.length,0);
});

test('v146 dashboard excludes unnamed adult rows and reports failures rather than false zero',async()=>{
 const {client,call}=setup();
 const d=formatDate(new Date(),'Asia/Makassar','yyyy-MM-dd');
 const row=header(20).map(()=> '');row[2]='Pasien Uji';row[7]=d;
 const blank=[...row];blank[2]='';
 client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').push(row,blank);
 assert.equal((await call('getDashboardData',[],clinical)).totalDewasa,1);
 assert.equal((await call('getDashboardData',[{period:'day'}],clinical)).totalDewasa,1);
 const old=client.readSheets.bind(client);
 client.readSheets=async(id,names,opt)=>{if(names.includes('Input_Dewasa'))throw Error('mock read failure');return old(id,names,opt);};
 const bad=await call('getDashboardData',[],clinical);
 assert.equal(bad.totalDewasa,null);assert.equal(bad.totalAsuhanGizi,null);
 assert.ok(bad.warnings.length);assert.equal(client.writes.length,0);
});

test('v147 anthropometry exact age interval retains fractional endpoints, inclusivity, legacy metadata and actual calculation checks',async()=>{
 const {methodAgeRange,methodAgeInterval}=await import('../src/instalasi/anthropometry.js');
 const age={id:'usia',label:'Usia',type:'number',unit:'tahun',min:17.6,max:75.8};
 const d={fields:[age],eligibility:[{field:'usia',match:'[17.6;65)'},{field:'usia',match:'(17.6;70]'}]};
 assert.deepEqual(methodAgeInterval(d),{min:17.6,max:65,lo:false,hi:false});
 assert.deepEqual(methodAgeRange(d),{min:18,max:64});
 assert.deepEqual(methodAgeInterval({fields:[age],eligibility:[{field:'usia',match:'[17.6;17.8]'}]}),{min:17.6,max:17.8,lo:true,hi:true});
 assert.deepEqual(methodAgeRange({fields:[age],eligibility:[{field:'usia',match:'[17.6;17.8]'}]}),{empty:true});
 assert.deepEqual(methodAgeInterval({fields:[age],eligibility:[{field:'usia',match:'17.5'}]}),{empty:true});
 assert.deepEqual(methodAgeInterval({fields:[age],eligibility:[{field:'usia',match:'[17.6;18)'},{field:'usia',match:'18'}]}),{empty:true});
 assert.equal(methodAgeInterval({fields:[{...age,unit:'bulan'}],eligibility:[]}),null);
 const {call,client}=setup(),methodId='fractional_age',def=anthroDef();
 def.fields.push(age);def.eligibility.push({field:'usia',match:'[17.6;65)'});def.tests.forEach(t=>t.input.usia=18.1);
 assert.equal((await call('saveAnthroDraft',[{methodId,expectedLatest:0,definition:def}])).success,true);
 assert.equal((await call('publishAnthro',[{methodId,version:1,confirmed:true}])).success,true);
 const exact={min:17.6,max:65,lo:true,hi:false},before=client.writes.length;
 assert.deepEqual((await call('getAnthroCatalog',[],clinical)).methods[0].ageInterval,exact);
 assert.deepEqual((await call('getAnthroSimulationCatalog',[],clinical)).methods[0].ageInterval,exact);
 assert.deepEqual((await call('getAnthroFormulaCatalog',[],clinical)).methods[0].ageInterval,exact);
 const args={methodId,version:1,input:{...def.tests[0].input,usia:17.6}};
 assert.equal((await call('calculateAnthro',[args],clinical)).success,true);
 assert.equal((await call('calculateAnthro',[{...args,input:{...args.input,usia:17.599}}],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{...args,input:{...args.input,usia:65}}],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{...args,ageFilter:'13-17'}],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{...args,patientName:'Uji'}],clinical)).success,false);
 assert.equal(client.writes.length,before);
});

test('v147 anthropometry catalogs isolate invalid definitions, preserve older valid active version and synchronize blocked status',async()=>{
 const {client,call}=setup();
 const good=anthroDef(),noTests=anthroDef();noTests.tests=[];
 for(const [methodId,definition] of [['good',good],['corrupt_active',good],['corrupt_latest',good],['blocked',noTests]]){
  assert.equal((await call('saveAnthroDraft',[{methodId,expectedLatest:0,definition}])).success,true);
  if(methodId!=='blocked')assert.equal((await call('publishAnthro',[{methodId,version:1,confirmed:true}])).success,true);
 }
 assert.equal((await call('saveAnthroDraft',[{methodId:'corrupt_latest',expectedLatest:1,definition:good}])).success,true);
 // Simulate invalid stored data without changing the append-only event structure.
 for(const [key,version] of [['corrupt_active',1],['corrupt_latest',2]]){
  const row=client.rows('ASUHAN_SPREADSHEET_ID','SI_PAPI_ANTRO_METODE').find(r=>r[0]===key&&r[1]===version&&r[2]==='DRAFT');
  const d=JSON.parse(row[6]);d.outputs[0].expression='forbidden(1)';row[6]=JSON.stringify(d);
 }
 const before=client.writes.length;
 const catalog=await call('getAnthroCatalog',[],clinical);assert.equal(catalog.success,true);assert.equal(catalog.unavailableCount,1);
 assert.deepEqual(catalog.methods.map(m=>[m.id,m.version]),[['good',1],['corrupt_latest',1]]);
 const sim=await call('getAnthroSimulationCatalog',[],clinical);assert.equal(sim.success,true);assert.equal(sim.unavailableCount,2);
 assert.deepEqual(sim.methods.map(m=>[m.id,m.status]),[['good','active'],['blocked','blocked']]);
 const refs=await call('getAnthroFormulaCatalog',[],clinical);
 assert.deepEqual(refs.methods.filter(m=>m.status==='invalid').map(m=>[m.id,m.version]),[['corrupt_active',1],['corrupt_latest',2]]);
 assert.equal(refs.methods.find(m=>m.id==='blocked').status,'blocked');
 assert.equal((await call('calculateAnthro',[{methodId:'corrupt_active',version:1,input:good.tests[0].input}],clinical)).success,false);
 assert.equal((await call('calculateAnthro',[{methodId:'corrupt_latest',version:1,input:good.tests[0].input}],clinical)).success,true);
 assert.equal((await call('runAnthroSimulationInput',[{methodId:'blocked',version:1,input:good.tests[0].input,syntheticConfirmed:true}],clinical)).success,true);
 assert.equal((await call('publishAnthro',[{methodId:'blocked',version:1,confirmed:true}])).success,false);
 assert.equal(client.writes.length,before);
});

test('Audit 3: invalid adult inputs and legacy PERKENI cannot write; corrected boundary, raw estimates, and old sheet schema preserved',async()=>{
 const {client,call}=setup();
 for(const variant of [{metodeBMR:'perkeni'},{bb:1001},{tb:301},{bb:0.1,tb:1,jenisKelamin:'Perempuan'},{aktivitas:'1.21'}]){
   const r=await call('hitungGiziDewasa',[{...adult,...variant}]);assert.equal(r.success,false,JSON.stringify(variant));
 }
 assert.equal(client.writes.length,0);
 const r=await call('hitungGiziDewasa',[{...adult,bb:73.996,tb:200}]);assert.equal(r.success,true,r.error);
 assert.equal(r.data.imt,'18.50');assert.equal(r.data.statusGizi,'Kurus');assert.match(r.data.standarIMT,/41\/2014/);
 assert.equal(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').at(-1).length,21);
 assert.equal(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').at(-1)[12],'Kurus');
 assert.ok(r.data.catatanPerhitungan.includes('bukan preskripsi'));assert.equal(r.data.aktivitas,1.375);
});

test('v147 audit 5 per-room header mapping fails closed, with a separate unavailable reminder and no write',async()=>{
 const {client,call,events}=setup();
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 [rows[0][3],rows[0][4]]=[rows[0][4],rows[0][3]];
 const original=structuredClone(rows);
 const form=await call('getAppData',[],temperature);assert.equal(form.success,true);
 assert.deepEqual(form.roomCapabilities['Chiller 1'],{writable:false,note:false});assert.match(form.warnings[0],/header/);
 const report=await call('getSuhuData',[{}],temperature);assert.equal(report.total,0);assert.match(report.warnings[0],/header/);
 const dash=await call('getDashboardData',[{period:'day'}],temperature);
 assert.equal(dash.outside,null);assert.equal(dash.schedule.length,3);assert.ok(dash.schedule.every(x=>x.status==='Data tidak tersedia'));
 const d=await call('saveTemperatureRecord',[rec],temperature);assert.equal(d.success,false);assert.match(d.message,/Header/);
 assert.deepEqual(rows,original);assert.equal(client.writes.length,0);assert.equal(events.length,0);
});
test('v147 audit 5 optional note capability preserves existing five-column room and does not lose a supplied note',async()=>{
 const {client,call}=setup();
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 for(const row of rows)row.pop();
 const before=structuredClone(rows);
 const cap=(await call('getAppData',[],temperature)).roomCapabilities['Chiller 1'];
 assert.deepEqual(cap,{writable:true,note:false});
 assert.match((await call('saveTemperatureRecord',[rec],temperature)).message,/Kolom Keterangan/);
 assert.equal(client.writes.length,0);assert.deepEqual(rows,before);
 const r=await call('saveTemperatureRecord',[{...rec,keterangan:''}],temperature);assert.equal(r.success,true);
 assert.deepEqual(rows.slice(0,-1),before);assert.equal(rows.at(-1).length,5);
 assert.equal(rows.at(-1)[3],-4.2);assert.equal(rows.at(-1)[4],temperature.name);
 assert.equal(client.writes.length,1);assert.ok(client.writes[0].requests.every(x=>x.appendCells||x.addSheet));
});
test('v147 audit 5 accepts documented header aliases, including a literal note and no remapping of old data',async()=>{
 const {client,call}=setup();
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 rows[0]=['Nomor Urut','Tanggal Pengukuran','Jam Pengukuran','Suhu (°C)','Nama Pencatat Suhu','Keterangan (opsional)'];
 assert.deepEqual((await call('getAppData')).roomCapabilities['Chiller 1'],{writable:true,note:true});
 const r=await call('saveTemperatureRecord',[{...rec,keterangan:'=4+5'}],temperature);
 assert.equal(r.success,true);assert.equal(rows.at(-1)[5],'=4+5');
});
test('v147 audit 5 central duplicate temperature or recorder headers never silently select a column',async()=>{
 for(const duplicate of ['Suhu','Nama Petugas','Waktu']){
  const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:'CENTRAL'});
  const rows=client.rows('TEMP_SPREADSHEET_ID','Pencatatan_Suhu');rows[0].push(duplicate);
  assert.match((await call('getSuhuData',[{}])).message,/Header.*ambigu/);
  assert.match((await call('saveTemperatureRecord',[rec])).message,/Header.*ambigu/);
  assert.equal(client.writes.length,0);
 }
});
test('v147 audit 5 central date and timestamp cannot conflict silently; separate date fallback and missing clock remain readable',async()=>{
 const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:'CENTRAL'});
 const rows=client.rows('TEMP_SPREADSHEET_ID','Pencatatan_Suhu');
 rows.splice(0,rows.length,['Timestamp','Ruangan','Suhu (°C)','Petugas','Keterangan','Tanggal','Jam'],
  ['2026-12-16 06:00','Chiller 1',0,'A','','2026-12-17','06:00'],
  ['2026-12-16 06:00','Chiller 1',-1,'B','','2026-12-16','06:30'],
  ['','Chiller 1',-2,'C','','2026-12-16','14:00'],
  ['2026-12-16 22:00','Chiller 1',3,'D','','2026-12-16','22:00']);
 const r=await call('getSuhuData',[{}],temperature);
 assert.equal(r.success,true);assert.equal(r.invalid,1);assert.equal(r.missingTime,1);
 assert.deepEqual(r.data.map(x=>[x.petugas,x.jam,x.suhu]),[['D','22:00',3],['C','14:00',-2],['B','',-1]]);
 assert.equal(r.rekapHarian.rows[0].mean,0);
 assert.equal(client.writes.length,0);
});
test('v147 audit 5 central legacy historical-only schema remains readable but cannot save or lose a note',async()=>{
 const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:'CENTRAL'});
 const rows=client.rows('TEMP_SPREADSHEET_ID','Pencatatan_Suhu');
 rows.splice(0,rows.length,['Timestamp','Ruangan','Suhu','Keterangan'],['2026-12-16 06:00','Chiller 1',-3,'lama']);
 const form=await call('getAppData',[],temperature);
 assert.deepEqual(form.roomCapabilities['Chiller 1'],{writable:false,note:false});
 assert.equal((await call('getSuhuData',[{}])).data[0].keterangan,'lama');
 assert.equal((await call('saveTemperatureRecord',[rec])).success,false);assert.equal(client.writes.length,0);
});
test('v147 audit 5 historical decimal zero and negative preserved, bogus numeric strings excluded from statistics',async()=>{
 const {client,call}=setup();
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 rows.splice(1,rows.length-1,...[0,-3.5,'4,5','0x10','1e2','NaN','',true,'2abc',1000001].map((v,i)=>[i+1,'2026-12-16','06:'+String(i).padStart(2,'0'),v,'A','']));
 rows.push([11,'2026-12-16','06:22:99',2,'A','']);
 rows.push([12,'2026-02-30','06:00',5,'A','']);
 const old=structuredClone(rows),r=await call('getSuhuData',[{}]);
 assert.equal(r.total,11);assert.equal(r.invalid,1);assert.equal(r.missingTime,1);assert.equal(r.missingValue,7);
 const sum=r.rekapHarian.rows[0];assert.deepEqual([sum.jumlah,sum.valid,sum.min,sum.max,sum.mean],[11,4,-3.5,4.5,.75]);
 assert.equal(r.data.find(x=>x.suhu===2).jam,'');assert.equal(r.data.filter(x=>x.suhu===null).length,7);
 assert.deepEqual(rows,old);assert.equal(client.writes.length,0);
});
test('v147 audit 5 rejects impossible seconds and future WITA dates; backdating and server attribution remain valid',async()=>{
 const {client,call,events}=setup();
 const future=formatDate(new Date(Date.now()+2*86400000),'Asia/Makassar','yyyy-MM-dd');
 for(const patch of [{jam:'12:00:99'},{tanggal:future}]){
  assert.equal((await call('saveTemperatureRecord',[{...rec,...patch}],temperature)).success,false);
 }
 assert.equal(client.writes.length,0);assert.equal(events.length,0);
 const r=await call('saveTemperatureRecord',[{...rec,petugas:'Forged'}],temperature);
 assert.equal(r.success,true);assert.equal(r.data.petugas,temperature.name);assert.equal(events.length,1);
});
test('v147 audit 5 report limit of 3000 raw rows does not truncate daily and monthly summary calculations',async()=>{
 const {client,call}=setup();
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 rows.splice(1,rows.length-1,...Array.from({length:3001},(_,i)=>[i+1,'2026-12-16','06:00',i===0?-100:0,'A','']));
 const r=await call('getSuhuData',[{from:'2026-12-16',to:'2026-12-16'}],temperature);
 assert.equal(r.total,3001);assert.equal(r.data.length,3000);assert.equal(r.truncated,true);
 assert.equal(r.rekapHarian.rows[0].valid,3001);assert.equal(r.rekapHarian.rows[0].min,-100);
 assert.equal(r.rekapBulanan.rows[0].mean,-.033);
 assert.equal(client.writes.length,0);
});

test('v147 temperature graph RPC is read-only, complete analytics beyond raw cap and filters deviations before truncation',async()=>{
 const {client,call}=setup();
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 rows.splice(1,rows.length-1,...Array.from({length:3001},(_,i)=>[i+1,'2026-12-16',i===3000?'05:00':'06:30',i===3000?9:0,'Demo Petugas','']));
 assert.equal((await call('setTemperatureLimit',[{room:'Chiller 1',min:-2,max:2,active:true}],admin)).success,true);
 const writes=client.writes.length;client.reads=[];
 const r=await call('getSuhuData',[{dashboard:true,from:'2026-12-16',to:'2026-12-16'}],temperature);
 assert.equal(r.success,true);assert.equal(r.data.length,3000);assert.equal(r.total,3001);assert.equal(r.truncated,true);
 const a=r.dashboard.overview[0];assert.equal(a.valid,3001);assert.equal(a.max,9);assert.equal(a.outside,1);assert.equal(a.outsideDays,1);
 assert.equal(r.dashboard.heatmap.rows[0].cells[0].filled,1);
 const filtered=await call('getSuhuData',[{deviationOnly:true,from:'2026-12-16',to:'2026-12-16'}],temperature);
 assert.equal(filtered.total,1);assert.equal(filtered.data[0].suhu,9);assert.equal(filtered.dashboard,undefined);
 const byStaff=await call('getSuhuData',[{dashboard:true,petugas:'Demo Petugas',from:'2026-12-16',to:'2026-12-16'}],temperature);
 assert.equal(byStaff.dashboard.heatmap.available,false);
 assert.equal((await call('getSuhuData',[{dashboard:true,deviationOnly:true}],temperature)).success,false);
 assert.equal(client.writes.length,writes);assert.ok(client.reads.every(r=>r.id===ENV.TEMP_SPREADSHEET_ID));
 await assert.rejects(()=>call('getSuhuData',[{dashboard:true}],clinical),/Akses ditolak/);
});
test('v147 temperature graph retains room availability, custom schedule and existing history without schedule data',async()=>{
 const {client,call}=setup();
 assert.equal((await call('setTemperatureSchedule',[{room:'Chiller 1',times:['00:00','12:00']}])).success,true);
 const r=await call('getSuhuData',[{dashboard:true,from:'2026-12-15',to:'2026-12-15'}],temperature);
 assert.equal(r.dashboard.heatmap.rows[0].cells[0].planned,2);
 assert.equal(r.dashboard.heatmap.rows[0].cells[0].filled,1);
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');rows[0][3]='SALAH';
 const broken=await call('getSuhuData',[{dashboard:true,from:'2026-12-15',to:'2026-12-15'}],temperature);
 assert.equal(broken.dashboard.partial,true);assert.equal(broken.dashboard.overview[0].available,false);assert.equal(broken.dashboard.heatmap.rows[0].cells[0].state,'unavailable');
 const old=await call('getSuhuData',[{}],temperature);assert.equal(old.success,true);assert.equal(old.dashboard,undefined);
});

test('v147 adult reference startup loads room and verified account, without reading staff master in the combined RPC',async()=>{
 const {call,client}=setup({...ENV,PES_FROM_HISTORY:'false'});
 const legacy={ruangan:await call('getDaftarRuangan',[],clinical),nutrisionis:await call('getDaftarNutrisionis',[],clinical),ncpt:await call('getDaftarNCPT',[],clinical),pes:await call('getDaftarReferensiPESDewasa',[],clinical)};
 assert.equal(client.reads.length,4);client.reads.length=0;
 const result=await call('getAdultReferences',[],clinical);
 for(const key of ['ruangan','ncpt','pes'])assert.deepEqual(result[key],legacy[key]);
 assert.deepEqual(legacy.nutrisionis,['Demo Gizi']);assert.deepEqual(result.nutrisionis,[clinical.name]);assert.equal(result.pencatat,clinical.name);
 assert.equal(result.session.timezone,'Asia/Makassar');assert.equal(client.reads.length,2);
 assert.ok(client.reads.every(x=>x.id===ENV.ASUHAN_SPREADSHEET_ID&&!x.names?.includes('Input_Dewasa')&&!x.names?.includes('Nama_Nutrisionis')));
 client.reads.length=0;await assert.rejects(call('getAdultReferences',[],temperature),{status:403});assert.equal(client.reads.length,0);
 assert.equal(client.writes.length,0);
});
test('v147 audit 7 historic PES explicitly enabled still reads only the authorised adult sheet',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'true'});
 const previous=await call('getDaftarReferensiPESDewasa',[],clinical);client.reads.length=0;
 const r=await call('getAdultReferences',[],clinical);assert.deepEqual(r.pes,previous);
 assert.ok(client.reads.some(x=>x.names?.includes('Input_Dewasa')));
 assert.ok(client.reads.every(x=>!x.names?.some(n=>/0_s_d_60|5_s_d_18/.test(n))));
});
test('v147 audit 7 temperature form loads only headers before selection; selected history equals legacy latest 15',async()=>{
 const {client,call}=setup();
 client.rows('TEMP_SPREADSHEET_ID','List_Ruangan').push(['Freezer Uji']);
 const store=client.store.get(ENV.TEMP_SPREADSHEET_ID);
 store.set('Freezer Uji',{properties:{title:'Freezer Uji',sheetId:99,gridProperties:{rowCount:1000,columnCount:6}},rows:[room,[1,'2026-12-16','05:30',-10,'Fiktif','']]});
 for(let i=1;i<=20;i++)client.rows('TEMP_SPREADSHEET_ID','Chiller 1').push([i+2,'2026-12-17',String(i).padStart(2,'0')+':00',i===20?0:-i,'Uji','']);
 const old=await call('getAppData',[],temperature);
 assert.equal(old.dashboard['Chiller 1'].length,15);client.reads.length=0;
 const refs=await call('getAppData',[{referenceOnly:true}],temperature);
 assert.deepEqual(refs.ruangan,old.ruangan);assert.deepEqual(refs.roomCapabilities,old.roomCapabilities);assert.equal(Object.keys(refs.dashboard).length,0);
 assert.ok(client.reads.find(x=>x.names?.includes('Chiller 1')).headerRow);
 assert.ok(client.reads.find(x=>x.names?.includes('Freezer Uji')).headerRow);
 client.reads.length=0;
 const r=await call('getSuhuData',[{ruangan:'Chiller 1',recentOnly:true}],temperature);
 assert.deepEqual(r.data,[...old.dashboard['Chiller 1']].reverse());assert.equal(r.data[0].suhu,0);assert.equal(r.total,22);
 assert.equal(r.rekapHarian,undefined);assert.ok(client.reads.every(x=>!x.names?.includes('Freezer Uji')&&!x.names?.includes('Pencatat_Suhu')));
 assert.equal(client.writes.length,0);
});
test('v147 audit 7 central header-only startup maintains note validation; full report and selected recent agree',async()=>{
 const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:'CENTRAL'});
 const refs=await call('getAppData',[{referenceOnly:true}],temperature);
 assert.deepEqual(refs.roomCapabilities['Chiller 1'],{writable:true,note:true});
 assert.ok(client.reads.find(x=>x.names?.includes('Pencatatan_Suhu')).headerRow);
 const full=await call('getSuhuData',[{ruangan:'Chiller 1'}],temperature);
 const recent=await call('getSuhuData',[{ruangan:'Chiller 1',recentOnly:true}],temperature);
 assert.deepEqual(full.data,recent.data);assert.ok(full.rekapHarian);
 await assert.rejects(call('getSuhuData',[{recentOnly:true,dashboard:true}],temperature),{status:400});
 await assert.rejects(call('getAppData',[{referenceOnly:false}],temperature),{status:400});
});
test('v147 audit 7 configuration check validates temperature headers without history and maintains separate scopes',async()=>{
 const {client,call}=setup();const result=await call('getConfigurationStatus',[],{...temperature,admin:true});
 assert.equal(result.success,true);assert.ok(result.checks.every(c=>c.ok));
 assert.ok(client.reads.find(x=>x.names?.includes('Chiller 1')).headerRow);
 assert.ok(client.reads.every(x=>x.id===ENV.TEMP_SPREADSHEET_ID));
});

// Audit 8: one authenticated session through the real Worker, private session
// DO, both write locks, real business dispatch and isolated in-memory transports.
import {makeWorker,SheetsDatabase,InstalasiWriteLock} from '../src/worker.js';
import {Problem} from '../src/errors.js';
import {KEYS,HDR_PASIEN,HDR_UKUR} from '../src/schema.js';
import {readFileSync} from 'node:fs';
function releaseStorage(){
 const m=new Map();let tail=Promise.resolve();
 const storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k),setAlarm:async()=>{},deleteAlarm:async()=>{},transaction:fn=>{const run=tail.then(()=>fn(storage));tail=run.catch(()=>{});return run;}};
 return storage;
}
function releaseHarness(identityEnv={}){
 const origin=identityEnv.APP_ORIGIN??'https://release-qa.invalid',now=Math.floor(Date.now()/1000);
 const client=new MockSheets(),logs=[],monitorCalls=[],monitorWrites=[];
 const tabs={1:[HDR_PASIEN.slice()],2:[HDR_UKUR.slice()]};
 const profile={name:'Petugas Uji Integrasi',role:'admin',active:true,accessNcp:true,accessApp2:true,accessAsuhan:true,accessSuhu:true};
 const identity={uid:'release-qa-uid',token:'fixture-token',p:profile,claims:{auth_time:now,iat:now,exp:now+3600}};
 const monitorTransport=async(path,body)=>{
  monitorCalls.push(path);
  if(path.startsWith('?'))return{properties:{title:'Fixture'},sheets:[{properties:{title:'Pasien',sheetId:1,gridProperties:{rowCount:500,columnCount:23}}},{properties:{title:'Pengukuran',sheetId:2,gridProperties:{rowCount:500,columnCount:18}}}]};
  if(path.startsWith('/values/Pasien'))return{values:structuredClone(tabs[1])};
  if(path.startsWith('/values:batchGet'))return{valueRanges:[{values:structuredClone(tabs[1])},{values:structuredClone(tabs[2])}]};
  assert.equal(path,':batchUpdate');monitorWrites.push(structuredClone(body.requests));
  const raw=r=>r.values.map(x=>x.userEnteredValue?.stringValue??x.userEnteredValue?.numberValue??'');
  for(const r of body.requests){if(r.appendCells){for(const row of r.appendCells.rows)tabs[r.appendCells.sheetId].push(raw(row));}else if(r.updateCells){const {range,rows}=r.updateCells;for(let i=0;i<rows.length;i++)tabs[range.sheetId][range.startRowIndex+i]=raw(rows[i]);}else assert.fail('Unexpected write request');}
  return {};
 };
 const execute=(method,args,actor,config,options)=>executeRpc(method,args,actor,config,{...options,client,logger:{info:x=>logs.push(x)}});
 const env={APP_ORIGIN:origin,...identityEnv,SESSION_SECRET_V2:'c'.repeat(64),INSTALASI_ASUHAN_SHEET_ID:ENV.ASUHAN_SPREADSHEET_ID,INSTALASI_SUHU_SHEET_ID:ENV.TEMP_SPREADSHEET_ID,SIPAPI_SHEET_ID:'monitor_test_001',ASSETS:{fetch:async req=>{const path=new URL(req.url).pathname;return new Response(req.method==='HEAD'?null:readFileSync(new URL('../assets'+path,import.meta.url),'utf8'),{headers:{'Content-Type':'text/html; charset=utf-8'}});}}};
 const namespace=create=>{const map=new Map();return{idFromName:k=>k,get:k=>{if(!map.has(k))map.set(k,create());return{fetch:(url,opt)=>map.get(k).fetch(new Request(url,opt))};}};};
 env.SHEETS_DB=namespace(()=>new SheetsDatabase({storage:releaseStorage()},env,{makeTransport:()=>monitorTransport}));
 env.INSTALASI_WRITE_LOCK=namespace(()=>new InstalasiWriteLock({storage:releaseStorage()},env,{execute}));
 const handler=makeWorker({verify:async token=>{if(token!==identity.token||!profile.active)throw new Problem(401,'Invalid fixture');return identity;},resolveActor:async uid=>({uid,username:'release.qa'}),executeInstalasi:execute});
 let cookie='';
 async function request(path,{method='GET',body,headers={}}={}){
  return handler(new Request(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='POST'?{Origin:origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
 }
 async function login(){const r=await request('/api/session',{method:'POST',body:{idToken:identity.token,expectedUid:identity.uid,remember:true,intent:'login'}});assert.equal(r.status,200,await r.text());cookie=r.headers.get('Set-Cookie').split(';')[0];}
 const rpcRaw=(method,args=[])=>request('/api/instalasi/rpc/'+method,{method:'POST',body:{args}});
 const monitorRaw=(action,args=[])=>request('/api/pasien',{method:'POST',body:{action,args}});
 async function result(rPromise){const r=await rPromise,body=await r.json();assert.equal(r.status,200,JSON.stringify(body));return body.result;}
 return{client,logs,monitorCalls,monitorWrites,tabs,identity,profile,request,login,rpcRaw,monitorRaw,rpc:(method,args)=>result(rpcRaw(method,args)),monitor:(action,args)=>result(monitorRaw(action,args))};
}
test('audit8 release journey: actual assets, real session, every module page and renew bridge',async()=>{
 const h=releaseHarness({APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaFixtureOnly',CMS_FOUNDATION_ENABLED:'false',PEDIATRIC_ADIME_ENABLED:'false',DATABASE_INSPECTION_ENABLED:'false'});
 for(const path of ['/apps/ncp','/apps/status-gizi','/apps/instalasi?page=home'])assert.equal((await h.request(path)).status,303);
 const publicPage=await h.request('/');assert.equal(publicPage.status,200);assert.match(publicPage.headers.get('Content-Security-Policy'),/https:\/\/apis\.google\.com/);
 await h.login();
 for(const path of ['/apps/ncp','/apps/status-gizi',...['home','asuhan','antropometri','suhu_form','suhu_grafik','admin','antropometri_admin'].map(p=>'/apps/instalasi?page='+p)]){
  const r=await h.request(path);assert.equal(r.status,200,path);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('X-Frame-Options'),'DENY');
  const html=await r.text();assert.ok(html.includes(h.identity.uid),path);assert.doesNotMatch(html,/<!--SIPAPI_NAV-->/);
  if(path.includes('instalasi')){const nonce=r.headers.get('Content-Security-Policy').match(/'nonce-([^']+)'/)[1];assert.ok(html.includes('nonce="'+nonce+'"'),path);}
  const head=await h.request(path,{method:'HEAD'});assert.equal(head.status,200,path);assert.equal(await head.text(),'');
 }
 const bridge=await h.request('/session-renew');assert.equal(bridge.headers.get('X-Frame-Options'),'SAMEORIGIN');assert.match(bridge.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);
 assert.equal((await h.request('/private/status-gizi.html')).status,404);
 assert.equal((await h.request('/private/ncp.html')).status,404);
 assert.equal(h.client.reads.length,0);assert.equal(h.monitorCalls.length,0);
});
test('audit8 integrated temperature and adult writes retain verified attribution and separate storage',async()=>{
 const h=releaseHarness();await h.login();
 const refs=await h.rpc('getAppData',[{referenceOnly:true}]);assert.equal(refs.success,true);assert.equal(refs.pencatat,h.profile.name);
 assert.equal(refs.roomCapabilities['Chiller 1'].note,true);assert.deepEqual(Object.keys(refs.dashboard),[]);
 let r=await h.rpc('saveTemperatureRecord',[{...rec,suhu:0,petugas:'FORGED'}]);assert.equal(r.success,true,r.error);
 const temp=h.client.rows('TEMP_SPREADSHEET_ID','Chiller 1').at(-1);assert.equal(temp[3],0);assert.equal(temp[4],h.profile.name);
 const recent=await h.rpc('getSuhuData',[{ruangan:'Chiller 1',recentOnly:true}]);assert.equal(recent.data[0].suhu,0);
 assert.equal(recent.data[0].petugas,h.profile.name);
 const report=await h.rpc('getSuhuData',[{ruangan:'Chiller 1',from:'2026-12-01',to:'2026-12-31',dashboard:true}]);assert.equal(report.success,true);assert.ok(report.dashboard);
 const before=h.client.writes.length;const a=await h.rpc('getAdultReferences');assert.ok(a);
 r=await h.rpc('hitungGiziDewasa',[adult]);assert.equal(r.success,true,r.error);assert.equal(h.client.writes.length,before+1);
 assert.ok(Number.isFinite(r.data.tdee));
 const history=await h.rpc('getRiwayatDewasa');assert.equal(history.data[0].diet,adult.diet);
 const dashboard=await h.rpc('getDashboardData',[{period:'all'}]);assert.equal(dashboard.totalDewasa,1);assert.ok(dashboard.totalSuhu>=2);
 for(const module of ['ASUHAN_SPREADSHEET_ID','TEMP_SPREADSHEET_ID']){const row=h.client.rows(module,'SI_PAPI_AUDIT').at(-1);assert.equal(row[1],h.identity.uid);assert.equal(row[2],'release.qa');assert.equal(row[4],'BERHASIL');assert.ok(!row.includes(adult.nama));}
 assert.equal(h.monitorCalls.length,0);assert.equal(h.monitorWrites.length,0);assert.equal(h.logs.length,2);
});
test('audit8 monitoring save/readback/search and conflict through real Worker and durable lock',async()=>{
 const h=releaseHarness();await h.login();
 const f={...Object.fromEntries(KEYS.map(k=>[k,''])),rm:'TEST-QA-ONLY',nm:'Bayi Sintetis',bk:'A',sex:'M',dob:'2026-12-01',dt:'2026-12-02',username:'FORGED',uid:'FORGED'};
 const measurement=[{d:'2026-12-02',w:2000,l:40,h:30}];
 const saved=await h.monitor('savePatient',[f,measurement,'']);assert.equal(saved.status,'ok');assert.equal(saved.measurementCount,1);
 for(const id of [1,2])assert.deepEqual(h.tabs[id][1].slice(-4),['release.qa',h.identity.uid,'release.qa',h.identity.uid]);
 const loaded=await h.monitor('getPatient',[f.rm,f.bk]);assert.equal(loaded.version,saved.version);assert.equal(loaded.log[0].w,2000);
 const results=await h.monitor('searchPatients',['TEST-QA']);assert.equal(results[0].rm,f.rm);
 const count=await h.monitor('summaryMonitoring',[{period:'month'}]);assert.equal(count.patients,1);assert.ok(!JSON.stringify(count).includes(f.rm)&&!JSON.stringify(count).includes(f.nm));
 const writes=h.monitorWrites.length;assert.equal((await h.monitorRaw('savePatient',[f,measurement,''])).status,409);assert.equal(h.monitorWrites.length,writes);
 await h.monitor('savePatient',[f,measurement,saved.version]);assert.equal(h.monitorWrites.length,writes+1);
 assert.equal(h.client.writes.length,0);assert.equal(h.client.reads.length,0);
});
test('audit8 catalog stays read-only and module revocation/readonly/logout cannot reach storage',async()=>{
 const h=releaseHarness();await h.login();
 const catalog=await h.rpc('getAnthroFormulaCatalog');assert.equal(catalog.success,true);assert.equal(catalog.methodCount,0);
 assert.equal((await h.rpc('getAnthroSimulationCatalog')).success,true);
 const before=h.client.reads.length;
 h.profile.readOnlySuhu=true;h.profile.readOnlyAsuhan=true;h.profile.readOnlyApp2=true;
 assert.equal((await h.rpcRaw('saveTemperatureRecord',[rec])).status,403);assert.equal((await h.rpcRaw('hitungGiziDewasa',[adult])).status,403);assert.equal((await h.monitorRaw('savePatient',[{}])).status,403);
 assert.equal(h.client.reads.length,before);assert.equal(h.monitorCalls.length,0);
 h.profile.accessSuhu=false;h.profile.accessAsuhan=false;h.profile.accessApp2=false;h.profile.accessNcp=false;
 assert.equal((await h.rpcRaw('getAnthroFormulaCatalog')).status,403);
 assert.equal((await h.monitorRaw('listPatients')).status,403);
 assert.equal((await h.request('/apps/ncp')).status,303);
 const out=await h.request('/api/logout',{method:'POST',body:{expectedUid:h.identity.uid,idToken:h.identity.token}});assert.equal(out.status,200);
 h.profile.accessNcp=true;assert.equal((await h.request('/api/session?view=ncp')).status,401);
 assert.equal(h.client.writes.length,0);assert.equal(h.monitorWrites.length,0);
});
test('audit8 integrated anthropometry draft catalog, formula detail and manual simulation never promote incomplete sources',async()=>{
 const h=releaseHarness();await h.login();const d=anthroDef();
 d.name='[SIMULASI] Latihan integrasi';d.tests=[];d.sources[0].title='Sumber [PERLU DILENGKAPI]';
 const methodId='release_stub',version=1;
 assert.equal((await h.rpc('saveAnthroDraft',[{methodId,expectedLatest:0,definition:d}])).success,true);
 const n=h.client.writes.length;
 assert.equal((await h.rpc('getAnthroFormulaCatalog')).methodCount,1);
 const detail=await h.rpc('getAnthroFormulaDetail',[{methodId,version}]);assert.equal(detail.success,true);
 const simulation=await h.rpc('runAnthroSimulationInput',[{methodId,version,input:{x:8,kelompok:'B'},syntheticConfirmed:true}]);assert.equal(simulation.results[0].value,32);
 assert.equal(simulation.mode,'simulation');assert.equal((await h.rpc('getAnthroCatalog')).methods.length,0);
 assert.equal((await h.rpc('calculateAnthro',[{methodId,version,input:{x:8,kelompok:'B'}}])).success,false);
 const preview=await h.rpc('previewAnthroPublication');assert.equal(preview.methods[0].eligible,false);
 assert.equal(h.client.writes.length,n);
});
test('audit8 integrated private clinical draft is versioned and never writes Google Sheets or trusts a client UID',async()=>{
 const h=releaseHarness();await h.login();
 async function draft(body){const response=await h.request('/api/instalasi/draft',{method:'POST',body});return {status:response.status,body:await response.json()};}
 const d={fields:{noRMDewasa:'SYNTHETIC-DRAFT'},diagnoses:[]};
 const saved=await draft({action:'save',uid:'FORGED',draft:d,expectedVersion:''});assert.equal(saved.status,200,JSON.stringify(saved.body));
 const loaded=await draft({action:'get'});assert.equal(loaded.body.draft.fields.noRMDewasa,d.fields.noRMDewasa);assert.deepEqual(loaded.body.draft.diagnoses,[]);assert.ok(Object.entries(loaded.body.draft.fields).every(([k,v])=>k==='noRMDewasa'||v===''));assert.equal(loaded.body.version,saved.body.version);
 assert.equal((await draft({action:'save',draft:d,expectedVersion:''})).status,409);
 assert.equal((await draft({action:'delete',expectedVersion:saved.body.version})).status,200);
 assert.equal((await draft({action:'get'})).body.draft,null);
 assert.equal(h.client.reads.length,0);assert.equal(h.client.writes.length,0);assert.equal(h.monitorWrites.length,0);
 h.profile.readOnlyAsuhan=true;assert.equal((await draft({action:'save',draft:d,expectedVersion:''})).status,403);
});

test('PES permits over 30 ordered diagnoses; old rows and column format remain unchanged',async()=>{
 const {client,call}=setup();
 assert.equal((await call('hitungGiziDewasa',[adult])).success,true);
 const previous=structuredClone(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'));
 const values=Array.from({length:101},(_,i)=>`Diagnosis ${i+1} berkaitan dengan etiologi ditandai dengan data aktual`);
 const result=await call('hitungGiziDewasa',[{...adult,diagnosisGizi:values}]);
 assert.equal(result.success,true,result.error);
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
 assert.deepEqual(rows[0],previous[0]);assert.deepEqual(rows.slice(1,-1),previous.slice(1));
 assert.equal(rows.at(-1)[17],values.join(' | '));assert.equal(rows.at(-1).length,21);
 const writes=client.writes.length;
 const tooLong=await call('hitungGiziDewasa',[{...adult,diagnosisGizi:Array(24).fill('x'.repeat(2000))}]);
 assert.equal(tooLong.success,false);assert.equal(client.writes.length,writes);
});
test('PES and intervention suggestions read diagnosis and diet columns only, do not write, no raw patient text or usage numbers',async()=>{
 const {client,call}=setup();
 const p='[NI-1.2] Asupan energi tidak adekuat';
 const d=p+' berkaitan dengan penurunan nafsu makan pasien RAHASIA ditandai dengan asupan 300 kkal';
 assert.equal((await call('hitungGiziDewasa',[{...adult,diagnosisGizi:[d]}])).success,true);
 const writes=client.writes.length;const r=await call('getDaftarReferensiPESDewasa');
 assert.equal(r.success,true);assert.equal(r.problems[0].kode,'NI-1.2');
 assert.deepEqual(r.byProblem['NI-1.2'].etiologies,['Penurunan nafsu makan']);
 assert.deepEqual(r.byProblem['NI-1.2'].indicators,['Asupan makanan dibandingkan kebutuhan']);
 assert.doesNotMatch(JSON.stringify(r),/RAHASIA|300 kkal|000789|recency|"count"|"rank"/);
 assert.ok(client.reads.some(x=>x.diagnosisOnly));assert.equal(client.writes.length,writes);
});
test('PES opt-out returns no history and does not fetch sheet',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'false'});
 const r=await call('getDaftarReferensiPESDewasa');assert.equal(r.historyEnabled,false);assert.deepEqual(r.problems,[]);assert.equal(client.reads.length,0);
});

test('final integrated PES: combined references reads R:S only, history survives, frequency sorted without counts or patient detail',async()=>{
 const h=releaseHarness();await h.login();
 const terms=await h.rpc('getDaftarNCPT');
 const a=terms.find(x=>x.kode==='NI-1.1'),b=terms.find(x=>x.kode==='NI-1.2');
 const pes=(t)=>`[${t.kode}] ${t.nama} berkaitan dengan mual pasien FIKTIF ditandai dengan asupan 300 kkal`;
 const values=[pes(a),pes(b),...Array(31).fill(pes(a))];
 const r=await h.rpc('hitungGiziDewasa',[{...adult,diagnosisGizi:values}]);assert.equal(r.success,true,r.error);
 assert.equal(h.client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').at(-1)[17],values.join(' | '));
 h.client.reads.length=0;
 const refs=await h.rpc('getAdultReferences');assert.ok(refs.pes.success);
 assert.deepEqual(refs.pes.problems.map(x=>x.kode),[a.kode,b.kode]);
 assert.doesNotMatch(JSON.stringify(refs.pes),/FIKTIF|300 kkal|000789|"count"|"rank"/);
 const reads=h.client.reads.filter(x=>x.names?.includes('Input_Dewasa'));assert.equal(reads.length,1);assert.equal(reads[0].diagnosisOnly,true);assert.equal(reads[0].interventionHistory,true);
 assert.deepEqual(reads[0].names,['Input_Dewasa']);
});
test('final integrated PES: real session and private preferences lock, no spreadsheet reads/writes and server permission',async()=>{
 const h=releaseHarness();await h.login();
 const pref=(body)=>h.request('/api/instalasi/pes-preferences',{method:'POST',body});
 const saved=await pref({kind:'personal',action:'add',code:'NI-1.2',uid:'FORGED',admin:true});assert.equal(saved.status,200);
 assert.deepEqual((await saved.json()).items,[{code:'NI-1.2',etiology:'',indicator:''}]);
 const team=await pref({kind:'shared',action:'add',code:'NI-1.2',etiology:'Penurunan nafsu makan'});assert.equal(team.status,200);
 h.profile.role='user';
 assert.equal((await pref({kind:'shared',action:'remove',code:'NI-1.2',admin:true})).status,403);
 assert.equal((await pref({kind:'shared',action:'list'})).status,200);
 h.profile.readOnlyAsuhan=true;
 assert.equal((await pref({kind:'personal',action:'remove',code:'NI-1.2',readOnly:false})).status,403);
 h.profile.accessAsuhan=false;
 assert.equal((await pref({kind:'personal',action:'list'})).status,403);
 assert.equal(h.client.reads.length,0);assert.equal(h.client.writes.length,0);assert.equal(h.monitorCalls.length,0);
});

test('final optional PES history outage leaves master references usable and never invents history',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'true'});
 const read=client.readSheets.bind(client);
 client.readSheets=async(id,names,options)=>{if(options?.diagnosisOnly)throw Error('TEST-HISTORY-UNAVAILABLE');return read(id,names,options);};
 const refs=await call('getAdultReferences',[],clinical);
 assert.equal(refs.success,true);assert.deepEqual(refs.ruangan,['Melati']);assert.ok(refs.ncpt.length>100);
 assert.equal(refs.pes.success,false);assert.ok(!('problems' in refs.pes));assert.equal(client.writes.length,0);
});

test('adult recorder uses verified profile even with no staff master; old records and historical names remain unchanged',async()=>{
 const {client,call}=setup();
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
 // Existing historical row, same 20-column schema, with legacy human-entered recorder.
 const old=Array(20).fill('');old[2]='Synthetic historical';old[3]='0001';old[7]='2026-01-01';old[19]='Petugas Lama';rows.push(old);
 const before=structuredClone(rows);
 client.store.get(ENV.ASUHAN_SPREADSHEET_ID).delete('Nama_Nutrisionis');
 const refs=await call('getAdultReferences',[],clinical);
 assert.equal(refs.pencatat,clinical.name);assert.deepEqual(refs.nutrisionis,[clinical.name]);
 const {nutrisionis,...without}=adult;
 const r=await call('hitungGiziDewasa',[without],clinical);
 assert.equal(r.success,true,r.error);assert.equal(r.data.nutrisionis,clinical.name);
 const renamed={...clinical,name:'Nama akun baru'};
 const r2=await call('hitungGiziDewasa',[{...adult,nutrisionis:'Nama orang lain',actor:{name:'Palsu'},name:'Palsu'}],renamed);
 assert.equal(r2.success,true,r2.error);assert.equal(r2.data.nutrisionis,renamed.name);
 const persisted=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
 assert.deepEqual(persisted[0].slice(0,20),before[0]);assert.deepEqual(persisted.slice(1,-2),before.slice(1));
 assert.deepEqual(persisted.slice(-2).map(r=>r[19]),[clinical.name,renamed.name]);
 assert.equal(persisted[1].length,20);assert.ok(persisted.slice(-2).every(r=>r.length===21));
 const history=await call('getRiwayatDewasa',[],clinical);
 assert.ok(history.data.some(r=>r.nutrisionis==='Petugas Lama'));
 assert.ok(history.data.some(r=>r.nutrisionis===clinical.name));
 assert.ok(history.data.some(r=>r.nutrisionis===renamed.name));
 assert.ok(client.reads.every(x=>!x.names?.includes('Nama_Nutrisionis')));
});
test('adult recorder fails closed on missing/invalid profile name, and profile text stays literal in Sheets',async()=>{
 const {client,call}=setup();
 for(const name of ['', '   ', null, 123, 'x'.repeat(151)]){
  const res=await call('hitungGiziDewasa',[adult],{...clinical,name});
  assert.equal(res.success,false);assert.match(res.error,/Nutrisionis/);
 }
 assert.equal(client.writes.length,0);
 await assert.rejects(call('hitungGiziDewasa',[adult],{...clinical,readOnlyAsuhan:true}),/Akses ditolak/);
 const name='=1+1';
 const result=await call('hitungGiziDewasa',[{...adult,nutrisionis:{untrusted:true}}],{...clinical,name});
 assert.equal(result.success,true,result.error);
 const record=client.writes[0].requests.flatMap(r=>r.appendCells?.rows||[]).find(r=>r.values.length===21);
 assert.deepEqual(record.values[19],{userEnteredValue:{stringValue:name}});
});
test('adult server route and private write lock attribute final record to the verified profile, not payload',async()=>{
 const h=releaseHarness();await h.login();
 const refs=await h.rpc('getAdultReferences');assert.equal(refs.pencatat,h.profile.name);
 const r=await h.rpc('hitungGiziDewasa',[{...adult,nutrisionis:'Forged staff',name:'Forged user',uid:'forged'}]);
 assert.equal(r.success,true,r.error);assert.equal(r.data.nutrisionis,h.profile.name);
 assert.equal(h.client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').at(-1)[19],h.profile.name);
 h.profile.readOnlyAsuhan=true;
 assert.equal((await h.rpcRaw('hitungGiziDewasa',[adult])).status,403);
});

test('macro: existing A:T remains byte-for-byte unchanged; initial header and estimate append atomic; old history null',async()=>{
 const {client,call,events}=setup(),rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
 const old=Array(20).fill('');old[2]='Synthetic old record';old[3]='0002';old[19]='Legacy';rows.push(old);
 const before=structuredClone(rows);
 const legacy=await call('getRiwayatDewasa');assert.equal(legacy.data[0].estimasi,null);assert.equal(client.writes.length,0);
 const macro={energyMode:'manual',energy:2000,balance:'carb',protein:{mode:'gram',value:50},fat:{mode:'persen',value:25}};
 const x=await call('hitungGiziDewasa',[{...adult,macro,protein:999,estimasi:{forged:true}}],clinical);
 assert.equal(x.success,true,x.error);const m=x.data.estimasi.macro;
 assert.equal(m.target,2000);assert.equal(m.protein.gram,50);assert.equal(m.protein.kcal,200);assert.equal(m.protein.percent,10);
 assert.equal(m.fat.kcal,500);assert.equal(m.carb.kcal,1300);assert.notEqual(m.estimate,m.target);
 assert.deepEqual(rows[0].slice(0,20),before[0]);assert.deepEqual(rows[1],before[1]);assert.equal(rows[0][20],'SI_PAPI_ESTIMASI_DEWASA_V1');
 assert.equal(rows[2][19],clinical.name);assert.deepEqual(JSON.parse(rows[2][20]),x.data.estimasi);
 const tx=client.writes[0].requests;
 assert.deepEqual(tx.find(r=>r.updateCells).updateCells.range,{sheetId:3,startRowIndex:0,endRowIndex:1,startColumnIndex:20,endColumnIndex:21});
 assert.ok(tx.some(r=>r.appendCells?.rows[0].values.length===21));assert.equal(events.length,1);assert.doesNotMatch(events[0],/2000|000789|Synthetic/);
 const history=(await call('getRiwayatDewasa',[],clinical)).data;
 assert.deepEqual(history.find(r=>r.noRM===adult.noRM).estimasi,x.data.estimasi);assert.equal(history.find(r=>r.noRM==='0002').estimasi,null);
 assert.equal((await call('hitungGiziDewasa',[{...adult,macro}],clinical)).success,true);
 assert.ok(!client.writes.at(-1).requests.some(r=>r.updateCells));
});

test('macro: incompatible column or blank formula is not overwritten, existing history still readable',async()=>{
 for(const occupied of ['Reserved for another application',{effectiveValue:{stringValue:''},userEnteredValue:{formulaValue:'=""'},formattedValue:''}]){
  const {client,call,events}=setup(),rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
  const old=Array(21).fill('');old[2]='Synthetic';old[20]=occupied;rows.push(old);const before=structuredClone(rows);
  const x=await call('hitungGiziDewasa',[adult]);assert.equal(x.success,false);assert.match(x.error,/Kolom U/);
  assert.equal(client.writes.length,0);assert.equal(events.length,0);assert.deepEqual(rows,before);
  assert.equal((await call('getRiwayatDewasa')).data[0].estimasi,null);
 }
 const {client,call}=setup();client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa')[0].push('Unrelated header');
 assert.equal((await call('hitungGiziDewasa',[adult])).success,false);assert.equal(client.writes.length,0);
});

test('macro: safely expands a 20-column sheet and handles failure before audit',async()=>{
 const {client,call,events}=setup();const sheet=client.store.get(ENV.ASUHAN_SPREADSHEET_ID).get('Input_Dewasa');
 sheet.properties.gridProperties.columnCount=20;client.fail=true;
 await assert.rejects(()=>call('hitungGiziDewasa',[adult]),/Penyimpanan tidak dapat dikonfirmasi/);
 assert.equal(events.length,0);assert.equal(sheet.rows[0].length,20);assert.equal(sheet.properties.gridProperties.columnCount,20);
 client.fail=false;
 const x=await call('hitungGiziDewasa',[adult]);assert.equal(x.success,true,x.error);
 // request-local metadata must never mutate actual remote configuration on a failed batch.
 assert.equal(sheet.rows[0][20],'SI_PAPI_ESTIMASI_DEWASA_V1');assert.equal(sheet.rows[1].length,21);assert.ok(client.writes[0].requests.some(r=>r.appendDimension?.length===1));assert.equal(sheet.properties.gridProperties.columnCount,21);
});

test('macro: unbalanced or malformed payload never commits; permissions and old clinical guard remain unchanged',async()=>{
 const {client,call}=setup();
 const base={energyMode:'manual',energy:2000,balance:'manual',protein:{mode:'gram',value:50},fat:{mode:'persen',value:25},carb:{mode:'kkal',value:20}};
 for(const macro of [base,{...base,carb:{mode:'kkal',value:3000}},{...base,energy:0},{...base,energy:true},{...base,protein:{mode:'persen',value:101}},{...base,target:2000},{...base,protein:{mode:'kkal',value:'=1+1'}},null]){
  const x=await call('hitungGiziDewasa',[{...adult,macro}]);assert.equal(x.success,false,JSON.stringify(macro));
 }
 await assert.rejects(()=>call('hitungGiziDewasa',[adult],{...clinical,readOnlyAsuhan:true}),/Akses ditolak/);
 await assert.rejects(()=>call('hitungGiziDewasa',[adult],temperature),/Akses ditolak/);
 const valid={...base,carb:{mode:'kkal',value:1300}};
 for(const patch of [{tglLahir:'2010-01-01'},{metodeBMR:'perkeni'},{aktivitas:99}]){
  assert.equal((await call('hitungGiziDewasa',[{...adult,...patch,macro:valid}])).success,false);
 }
 assert.equal(client.writes.length,0);
 assert.equal((await call('hitungGiziDewasa',[{...adult,macro:valid}],clinical)).success,true);
});

test('energy: manual and custom total stored with version 2, verified recorder, raw inputs; existing v1 and legacy records remain unchanged',async()=>{
 const {client,call,events}=setup(),rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
 const legacy=Array(20).fill('');legacy[2]='Synthetic legacy patient';legacy[3]='0002';rows.push(legacy);
 const old=await call('hitungGiziDewasa',[{...adult,noRM:'0003'}],clinical);assert.equal(old.success,true);assert.equal(old.data.estimasi.version,1);
 const before=structuredClone(rows);
 const manual={mode:'manual',basis:'Protokol uji',note:'Uji aritmetis',confirmed:true,value:2050.375};
 const r=await call('hitungGiziDewasa',[{...adult,metodeBMR:'manual',energySource:manual,aktivitas:'',faktorStres:'',noRM:'0004',nutrisionis:'Forged'}],clinical);
 assert.equal(r.success,true,r.error);assert.equal(r.data.bmr,null);assert.equal(r.data.faktorStres,null);assert.equal(r.data.aktivitas,null);
 assert.equal(r.data.estimasi.version,2);assert.equal(r.data.tdee,2050.375);assert.equal(r.data.estimasi.macro.target,2050.375);assert.equal(r.data.estimasi.macro.estimate,2050.375);
 assert.deepEqual(r.data.estimasi.source,{config:manual,inputs:{},total:2050.375});
 const custom={mode:'custom',basis:'Rumus sintetis',note:'',confirmed:true,expression:'(BB + USIA) * A',parameters:{A:20}};
 const r2=await call('hitungGiziDewasa',[{...adult,metodeBMR:'custom',energySource:custom,noRM:'0005',bb:60,aktivitas:1.725,faktorStres:1.3}],clinical);
 assert.equal(r2.success,true,r2.error);assert.equal(r2.data.estimasi.macro.target,(60+36)*20);
 assert.deepEqual(r2.data.estimasi.source.inputs,{BB:60,USIA:36,A:20});assert.equal(r2.data.bmr,null);
 assert.deepEqual(rows.slice(0,before.length),before);assert.equal(rows[0].length,21);assert.equal(rows.at(-1)[13],'custom');assert.equal(rows.at(-1)[14],'');assert.equal(rows.at(-1)[19],clinical.name);
 const records=(await call('getRiwayatDewasa',[],clinical)).data;
 assert.equal(records.find(r=>r.noRM==='0002').estimasi,null);
 assert.deepEqual(records.find(r=>r.noRM==='0003').estimasi,old.data.estimasi);
 assert.deepEqual(records.find(r=>r.noRM==='0004').estimasi,r.data.estimasi);
 assert.deepEqual(records.find(r=>r.noRM==='0005').estimasi,r2.data.estimasi);
 assert.ok(events.every(e=>!e.includes('Rumus sintetis')&&!e.includes('0004')));
});
test('energy: invalid source, forgery, unbalanced macros, and adult/role boundaries fail without writes',async()=>{
 const {client,call,events}=setup(),config={mode:'custom',basis:'Synthetic protocol',note:'',confirmed:true,expression:'BB * A',parameters:{A:30}};
 const base={...adult,metodeBMR:'custom',energySource:config};
 for(const bad of [
  {...base,energySource:{...config,confirmed:false}}, {...base,energySource:{...config,basis:''}},
  {...base,energySource:{...config,result:2000}}, {...base,energySource:{...config,parameters:{A:30,BB:999}}},
  {...base,energySource:{...config,expression:'fetch("https://example.invalid")'}}, {...base,energySource:{...config,expression:'A/0'}},
  {...base,energySource:{...config,expression:'BBI*A'},tb:99}, {...base,energySource:{...config,expression:'X+A'}},
  {...base,metodeBMR:'mifflin'}, {...base,metodeBMR:'perkeni'}, {...base,tglLahir:'2010-01-01'}, {...base,bb:0},
  {...base,macro:{energyMode:'estimate',balance:'manual',protein:{mode:'persen',value:1},fat:{mode:'persen',value:2},carb:{mode:'persen',value:3}}}
 ]){
   const x=await call('hitungGiziDewasa',[bad],clinical);assert.equal(x.success,false,JSON.stringify(bad));
 }
 await assert.rejects(()=>call('hitungGiziDewasa',[base],{...clinical,readOnlyAsuhan:true}),/Akses ditolak/);
 await assert.rejects(()=>call('hitungGiziDewasa',[base],temperature),/Akses ditolak/);
 assert.equal(client.writes.length,0);assert.equal(events.length,0);
 const r=await call('hitungGiziDewasa',[{...base,energySource:{...config,note:'=1+1',basis:'<img src=x>'}}],clinical);
 assert.equal(r.success,true,r.error);
 const rec=client.writes[0].requests.flatMap(v=>v.appendCells?.rows||[]).find(x=>x.values.length===21);
 assert.ok(typeof rec.values[20].userEnteredValue.stringValue==='string');assert.ok(!('formulaValue'in rec.values[20].userEnteredValue));
});

test('protein weight: server derives weight, stores v3 with existing header; old records unchanged and read-only guard retained',async()=>{
 const {client,call,events}=setup(),rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
 const old=await call('hitungGiziDewasa',[{...adult,noRM:'0002'}],clinical);assert.equal(old.success,true);
 const before=structuredClone(rows),macro={energyMode:'manual',energy:2000,balance:'carb',protein:{mode:'gkg_bb',value:1.25},fat:{mode:'persen',value:25}};
 const a=await call('hitungGiziDewasa',[{...adult,noRM:'0003',macro,bb:64,bbi:999,protein:999}],clinical);
 assert.equal(a.success,true,a.error);assert.equal(a.data.estimasi.version,3);assert.equal(a.data.estimasi.macro.proteinBasis.weight,64);assert.equal(a.data.estimasi.macro.protein.gram,80);
 const manual={mode:'manual',basis:'Synthetic',note:'',confirmed:true,value:2000};
 const weighted={...macro,energyMode:'estimate',protein:{mode:'gkg_bbi',value:1.25}};delete weighted.energy;
 const b=await call('hitungGiziDewasa',[{...adult,noRM:'0004',metodeBMR:'manual',energySource:manual,macro:weighted,bbi:999}],clinical);
 assert.equal(b.success,true,b.error);assert.equal(b.data.estimasi.macro.proteinBasis.weight,58.5);assert.equal(b.data.estimasi.macro.protein.gram,73.125);assert.equal(b.data.estimasi.source.total,2000);
 assert.deepEqual(rows.slice(0,before.length),before);assert.equal(rows[0][20],'SI_PAPI_ESTIMASI_DEWASA_V1');
 const history=(await call('getRiwayatDewasa',[],clinical)).data;
 for(const [rm,data] of [['0002',old],['0003',a],['0004',b]])assert.deepEqual(history.find(r=>r.noRM===rm).estimasi,data.data.estimasi);
 const writes=client.writes.length,audits=events.length;
 for(const patch of [{tb:99,macro:weighted,metodeBMR:'manual',energySource:manual},{macro:{...macro,protein:{...macro.protein,weight:999}}},{macro:{...macro,protein:{mode:'gkg_bb',value:9999}}},{tglLahir:'2010-01-01',macro}]){
  assert.equal((await call('hitungGiziDewasa',[{...adult,...patch}],clinical)).success,false);
 }
 await assert.rejects(()=>call('hitungGiziDewasa',[{...adult,macro}],{...clinical,readOnlyAsuhan:true}),/Akses ditolak/);
 assert.equal(client.writes.length,writes);assert.equal(events.length,audits);
});

test('integrated patch: duplicate minute rejected, same slot asks for explicit repeat reason, history preserved and audit once',async()=>{
 for(const mode of ['PER_ROOM','CENTRAL']){
  const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:mode});
  const first=await call('saveTemperatureRecord',[rec],temperature);assert.equal(first.success,true);
  const count=client.writes.length;
  const duplicate=await call('saveTemperatureRecord',[{...rec,suhu:1}],temperature);
  assert.equal(duplicate.duplicate,true);assert.equal(duplicate.existing.petugas,temperature.name);assert.equal(client.writes.length,count);
  const later={...rec,jam:'07:20'},repeat=await call('saveTemperatureRecord',[later],temperature);
  assert.equal(repeat.repeatRequired,true);assert.equal(client.writes.length,count);
  const confirm=await call('saveTemperatureRecord',[{...later,repeatOf:repeat.existing.timestamp,repeatReason:'Verifikasi alat'}],temperature);
  assert.equal(confirm.success,true);assert.equal(client.writes.length,count+1);
  assert.equal((await call('getSuhuData',[{from:rec.tanggal,to:rec.tanggal}])).data.length,2);
  assert.equal((await call('getAuditHistory',[{module:'suhu'}])).total,2);
 }
});
test('integrated patch: one explicit WITA schedule applies to all rooms and new equipment',async()=>{
 const {client,call}=setup();
 const before=structuredClone(client.rows('TEMP_SPREADSHEET_ID','Chiller 1'));
 assert.equal((await call('setTemperatureSchedule',[{global:true,times:['08:00','16:00']}])).success,false);
 assert.equal((await call('setTemperatureSchedule',[{global:true,confirm:true,times:['08:00','16:00']}])).success,true);
 assert.equal((await call('setMasterAdmin',[{module:'suhu',type:'room',action:'add',name:'Freezer Uji'}])).success,true);
 const config=await call('getMasterAdmin',[{module:'suhu'}]);assert.equal(config.schedules.length,2);
 assert.ok(config.schedules.every(x=>x.global&&x.times.join(',')==='08:00,16:00'));
 assert.deepEqual(client.rows('TEMP_SPREADSHEET_ID','Chiller 1'),before);
 assert.equal((await call('setTemperatureSchedule',[{room:'Chiller 1',times:['06:00']}])).success,false);
});
test('integrated patch: today panel uses valid latest measurement, actual zero, recorder and no fallback to prior days',async()=>{
 const {client,call}=setup();
 const today=formatDate(new Date(),'Asia/Makassar','yyyy-MM-dd');
 const rows=client.rows('TEMP_SPREADSHEET_ID','Chiller 1');
 rows.push([3,today,'00:00',0,'Pencatat Uji','']);
 const got=await call('getSuhuData',[{todayOnly:true}],temperature);
 assert.equal(got.today,today);assert.equal(got.data[0].suhu,0);assert.equal(got.data[0].petugas,'Pencatat Uji');assert.equal(client.writes.length,0);
});

test('intervention and monitoring suggestions reuse authorised R:S history without exposing values or patients',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'true'});
 const diet1='Diet uji | Tujuan dan target intervensi: pemenuhan kebutuhan energi 1750 kkal untuk IDENTITAS_UJI | Bentuk, rute, jadwal dan frekuensi pemberian diet: Makanan Lunak, Oral, 2 kali | Edukasi / konseling dan koordinasi pelayanan: edukasi pola makan | Indikator, target, jadwal monitoring dan evaluasi: berat badan 48 kg, Hb 7.1, setiap 3 hari | Evaluasi asuhan sebelumnya / tindak lanjut: evaluasi ulang asupan IDENTITAS_UJI';
 const diet2='Diet uji | Bentuk, rute, jadwal dan frekuensi pemberian diet: Makanan Biasa, Oral | Indikator, target, jadwal monitoring dan evaluasi: berat badan 60 kg';
 for(const diet of [diet1,diet2,diet1])assert.equal((await call('hitungGiziDewasa',[{...adult,diet}],clinical)).success,true);
 const before=client.writes.length;client.reads.length=0;
 const response=await call('getAdultReferences',[],clinical);
 const r=response.pes.interventionSuggestions;
 assert.deepEqual(r.pagtGoals,['Pemenuhan kebutuhan energi dan zat gizi']);
 assert.deepEqual(r.pagtMonitoring,['Antropometri – berat badan','Biokimia – hemoglobin']);
 assert.deepEqual(r.pagtFollow,['Evaluasi ulang asupan']);
 assert.deepEqual(new Set(r.pagtRoute.slice(0,2)),new Set(['Makanan Lunak','Oral']));
 assert.equal(r.pagtRoute.at(-1),'Makanan Biasa');
 assert.doesNotMatch(JSON.stringify(response.pes),/IDENTITAS_UJI|1750|48 kg|7\.1|000789|3 hari|"count"|"rank"/);
 const reads=client.reads.filter(x=>x.names?.includes('Input_Dewasa'));
 assert.equal(reads.length,1);assert.equal(reads[0].interventionHistory,true);
 assert.equal(client.writes.length,before);
 client.reads.length=0;
 await assert.rejects(call('getDaftarReferensiPESDewasa',[],temperature),{status:403});
 assert.equal(client.reads.length,0);
});
test('intervention suggestions are disabled by the existing PES history opt-out',async()=>{
 const {client,call}=setup({...ENV,PES_FROM_HISTORY:'false'});
 const r=await call('getDaftarReferensiPESDewasa',[],clinical);
 assert.equal(r.historyEnabled,false);assert.ok(Object.values(r.interventionSuggestions).every(x=>x.length===0));
 assert.equal(client.reads.length,0);assert.equal(client.writes.length,0);
});

test('UAT adult preview independently validates with no writes or audit, and matches final saved data',async()=>{
 const {client,call,events}=setup();
 const snapshot=structuredClone(client.store);
 const preview=await call('previewGiziDewasa',[adult],clinical);
 assert.equal(preview.success,true,preview.error);
 assert.deepEqual(client.store,snapshot);assert.equal(client.writes.length,0);assert.equal(events.length,0);
 const saved=await call('hitungGiziDewasa',[adult],clinical);assert.equal(saved.success,true,saved.error);assert.deepEqual(preview.data,saved.data);
 const invalid=await call('previewGiziDewasa',[{...adult,bb:0}],clinical);assert.equal(invalid.success,false);
 await assert.rejects(()=>call('previewGiziDewasa',[adult],temperature),/Akses ditolak/);
});

// New child workflow: mock Google Sheets and the exact opt-in staging identity.
const PED_ENV={...ENV,APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:'si-papi-gizi-staging',PEDIATRIC_ADIME_ENABLED:'true'};
const childInput=()=>({ruangan:'Melati',nama:'UJI FIKTIF ANAK',noRM:'0000042',tglLahir:'2022-12-17',tglMasukRS:'2026-12-16',tglAssesment:'2026-12-17',jenisKelamin:'Laki - Laki',bb:15,tb:100,measure:'TB',statusGizi:'Contoh status',statusSource:'Rujukan UAT fiktif',diagnosisGizi:['Diagnosis UAT'],biokimia:'Catatan UAT',fisikKlinis:'Catatan uji',diet:'Diet uji | Indikator, target, jadwal monitoring dan evaluasi: Catatan uji',requestId:crypto.randomUUID(),pediatric:{method:'schofield-w',uat:true,eligible:true,target:'',fluid:'',protein:'',fat:'',carb:'',basis:''}});
test('pediatric preview never writes; actual save creates separate typed sheet, audit and immutable history; duplicate request rejected',async()=>{
 const {client,call,events}=setup(PED_ENV);
 const a=await call('hitungGiziDewasa',[adult],clinical);assert.equal(a.success,true,a.error);
 const old=structuredClone(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'));
 const z=childInput();const before=client.writes.length;
 const pre=await call('previewAsuhanPediatrik',[z],clinical);assert.equal(pre.success,true,pre.error);assert.equal(client.writes.length,before);assert.equal(pre.data.pediatricEstimate.bmr,22.706*15+504.3);
 const save=await call('saveAsuhanPediatrik',[{...z,nutrisionis:'forged',bmr:123,statusGizi:z.statusGizi}],clinical);
 assert.equal(save.success,true,save.error);assert.deepEqual(save.data,pre.data);
 assert.equal(client.writes.length,before+1);const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1');
 assert.equal(rows.length,2);assert.equal(rows[1][3],'0000042');assert.equal(rows[1][19],clinical.name);
 assert.deepEqual(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'),old);assert.match(events.at(-1),/asuhan_anak_uat_simpan/);assert.doesNotMatch(events.at(-1),/FIKTIF|0000042/);
 const h=await call('getRiwayatTerpadu',[],clinical);assert.equal(h.success,true,h.error);assert.equal(h.data.length,2);const c=h.data.find(x=>x.kelompok==='anak');
 assert.equal(c.noRM,z.noRM);assert.equal(c.statusGizi,z.statusGizi);assert.equal(c.statusSource,z.statusSource);assert.equal(c.diet,z.diet);assert.deepEqual(c.pediatricEstimate,pre.data.pediatricEstimate);assert.equal(c.estimasi,null);
 const find=await call('cariPasienTerpaduByRM',[z.noRM],clinical);assert.equal(find.nama,z.nama);assert.equal(find.found,true);
 assert.equal((await call('saveAsuhanPediatrik',[z],clinical)).success,false);assert.equal(client.writes.length,before+1);
 assert.equal((await call('getRiwayatDewasa',[],clinical)).data.length,1);
});
test('pediatric direct methods fail closed without exact stage, and ACL/read-only remain enforced before Sheets access',async()=>{
 for(const env of [ENV,{...PED_ENV,APP_ORIGIN:'https://si-papigizi.web.id'},{...PED_ENV,FIREBASE_PROJECT_ID:'si-papigizi'},{...PED_ENV,PEDIATRIC_ADIME_ENABLED:'false'}]){
  const {client,call}=setup(env);await assert.rejects(()=>call('saveAsuhanPediatrik',[childInput()],admin),{status:404});assert.equal(client.reads.length,0);
 }
 const {client,call}=setup(PED_ENV);
 for(const [method,args,actor] of [['previewAsuhanPediatrik',[childInput()],temperature],['saveAsuhanPediatrik',[childInput()],{...clinical,readOnlyAsuhan:true}],['getRiwayatTerpadu',[],temperature]])await assert.rejects(()=>call(method,args,actor),{status:403});
 assert.equal(client.reads.length,0);
});
test('pediatric invalid age, date, inputs, missing confirmation, adult factors or partial targets are rejected without mutation',async()=>{
 const {client,call}=setup(PED_ENV);const z=childInput();
 for(const bad of [{tglLahir:'2008-12-17'},{tglLahir:'2026-12-01',tglMasukRS:'2026-12-16'},{tglMasukRS:'2027-01-01'},{bb:0},{measure:''},{noRM:''},{statusSource:''},{metodeBMR:'mifflin'},{pediatric:{...z.pediatric,uat:false}},{pediatric:{...z.pediatric,eligible:false}},{pediatric:{...z.pediatric,target:'100'}},{pediatric:{...z.pediatric,protein:'1',fat:'',carb:''}},{pediatric:{...z.pediatric,method:'unknown'}}]){
  const r=await call('saveAsuhanPediatrik',[{...z,...bad}],clinical);assert.equal(r.success,false,JSON.stringify(bad));
 }
 assert.equal(client.writes.length,0);
 assert.equal((await call('hitungGiziDewasa',[{...adult,tglLahir:'2022-12-17'}],clinical)).success,false);
});
test('manual child values preserve nulls and raw snapshot; neonatal records only manual; header conflicts are never repaired silently',async()=>{
 const {client,call}=setup(PED_ENV);const z=childInput();
 const x={...z,tglLahir:'2026-12-01',measure:'PB',pediatric:{method:'manual',uat:true,target:'',protein:'',fat:'',carb:'',fluid:'',basis:''}};
 const r=await call('saveAsuhanPediatrik',[x],clinical);assert.equal(r.success,true,r.error);assert.equal(r.data.pediatricEstimate.bmr,null);assert.equal(r.data.pediatricEstimate.target,null);
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1');rows[0][0]='CUSTOM HEADER';const before=client.writes.length;
 assert.equal((await call('saveAsuhanPediatrik',[childInput()],clinical)).success,false);assert.equal(client.writes.length,before);assert.equal(rows[0][0],'CUSTOM HEADER');
 assert.equal((await call('getRiwayatTerpadu',[],clinical)).success,false);
});
test('manual pediatric data stores entered numbers as arithmetic only, retains all fields and aborts on mock Sheets failure',async()=>{
 const {client,call}=setup(PED_ENV);const z=childInput();
 z.pediatric={method:'manual',uat:true,target:'100',protein:'1',fat:'2',carb:'3',fluid:'100',basis:'Angka fiktif semata untuk kasus uji'};
 const p=await call('previewAsuhanPediatrik',[z],clinical);assert.equal(p.success,true,p.error);assert.equal(p.data.pediatricEstimate.total,34);assert.equal(p.data.pediatricEstimate.delta,-66);
 client.fail=true;await assert.rejects(()=>call('saveAsuhanPediatrik',[z],clinical),/Penyimpanan tidak dapat dikonfirmasi/);assert.equal(client.writes.length,0);
 client.fail=false;const result=await call('saveAsuhanPediatrik',[z],clinical);assert.equal(result.success,true,result.error);
 assert.deepEqual((await call('getRiwayatTerpadu',[],clinical)).data[0].pediatricEstimate,p.data.pediatricEstimate);
});

test('ADIME rekap admin: creates append-only derived tabs with typed dates; rerun no-op and source conflict stops',async()=>{
 const {client,call}=setup(PED_ENV);
 const adultSave=await call('hitungGiziDewasa',[adult],clinical);assert.equal(adultSave.success,true,adultSave.error);
 const child={...childInput(),anthroEligible:true};
 const pre=await call('previewAsuhanPediatrik',[child],clinical);assert.equal(pre.success,true,pre.error);assert.ok(pre.data.pediatricEstimate.anthro.indices.length);
 const saved=await call('saveAsuhanPediatrik',[child],clinical);assert.equal(saved.success,true,saved.error);
 const sourceBefore=structuredClone([client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'),client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1')]);
 for(const a of [clinical,{...admin,readOnlyAsuhan:true},temperature])await assert.rejects(()=>call('syncRekapADIME',[true],a),{status:403});
 const before=client.writes.length;client.fail=true;
 await assert.rejects(()=>call('syncRekapADIME',[true],admin),/Penyimpanan tidak dapat dikonfirmasi/);assert.equal(client.writes.length,before);
 client.fail=false;
 const sync=await call('syncRekapADIME',[true],admin);assert.equal(sync.success,true,sync.error);assert.equal(sync.created,2);
 const requests=client.writes.at(-1).requests;
 assert.equal(requests.filter(x=>x.addSheet).length,2);
 assert.equal(requests.filter(x=>x.setBasicFilter).length,2);
 const recap=client.rows('ASUHAN_SPREADSHEET_ID','Rekap_ADIME');assert.equal(recap.length,3);
 assert.deepEqual([client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'),client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1')],sourceBefore);
 const again=await call('syncRekapADIME',[true],admin);assert.equal(again.success,true,again.error);assert.equal(again.noop,true);assert.equal(client.writes.length,before+1);
 recap[1][4]='Perubahan tidak sah';
 const fail=await call('syncRekapADIME',[true],admin);assert.equal(fail.success,false);assert.match(fail.error,/berbeda dari sumber/);assert.equal(client.writes.length,before+1);
});
test('Rekap no production endpoint even with enabled string; no Sheets access',async()=>{
 const {call,client}=setup({...PED_ENV,FIREBASE_PROJECT_ID:'si-papigizi'});await assert.rejects(()=>call('syncRekapADIME',[true],admin),{status:404});assert.equal(client.reads.length,0);
});

test('pediatric spreadsheet N/O record all valid automatic indices and source without changing a manual note, older rows or adults',async()=>{
 const {client,call}=setup(PED_ENV);
 const saveAdult=await call('hitungGiziDewasa',[adult],clinical);assert.equal(saveAdult.success,true,saveAdult.error);
 const adultRows=structuredClone(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'));
 const legacy=childInput();const first=await call('saveAsuhanPediatrik',[legacy],clinical);assert.equal(first.success,true,first.error);
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1');
 // Reproduce the old schema in fake Sheets only; there is no live update.
 const oldJson=JSON.parse(rows[1][20]);delete oldJson.documentation;rows[1][20]=JSON.stringify(oldJson);
 const old=structuredClone(rows);
 const next={...childInput(),noRM:'0000043',anthroEligible:true,statusGizi:'',statusSource:''};
 const before=client.writes.length,pre=await call('previewAsuhanPediatrik',[next],clinical);assert.equal(pre.success,true,pre.error);assert.equal(client.writes.length,before);
 const saved=await call('saveAsuhanPediatrik',[next],clinical);assert.equal(saved.success,true,saved.error);assert.deepEqual(saved.data,pre.data);
 assert.deepEqual(rows.slice(0,2),old);assert.deepEqual(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa'),adultRows);
 assert.equal(rows[0][13],'Status Gizi Terdokumentasi');assert.equal(rows[0][14],'Sumber Status Gizi');assert.equal(rows[0].length,23);
 const a=saved.data.pediatricEstimate.anthro;assert.equal(a.indices.length,4);
 for(const i of a.indices){assert.ok(rows[2][13].includes(i.index+': '));if(i.z!==null){assert.ok(rows[2][13].includes(i.z.toFixed(2)+' SD'));assert.ok(rows[2][13].includes(i.category));}}
 assert.ok(rows[2][14].includes(a.reference));assert.ok(rows[2][14].includes('WHO 2006'));assert.deepEqual(JSON.parse(rows[2][20]),a? saved.data.pediatricEstimate:null);
 const history=await call('getRiwayatTerpadu',[],clinical);assert.equal(history.success,true,history.error);
 const older=history.data.find(x=>x.kelompok==='anak'&&x.noRM===legacy.noRM),current=history.data.find(x=>x.noRM===next.noRM);
 assert.equal(older.statusGizi,legacy.statusGizi);assert.equal(older.statusSource,legacy.statusSource);
 assert.equal(current.statusGizi,'');assert.equal(current.statusSource,'');assert.deepEqual(current.pediatricEstimate.anthro,a);
 const mixed={...childInput(),noRM:'0000044',tglLahir:'2018-06-17',anthroEligible:true,bb:25,tb:125};
 const mixedSave=await call('saveAsuhanPediatrik',[mixed],clinical);assert.equal(mixedSave.success,true,mixedSave.error);
 assert.match(rows[3][13],/^Manual: Contoh status \| Otomatis: IMT\/U:/);assert.match(rows[3][14],/WHO 2007/);
 const roundtrip=(await call('getRiwayatTerpadu',[],clinical)).data.find(x=>x.noRM===mixed.noRM);
 assert.equal(roundtrip.statusGizi,mixed.statusGizi);assert.equal(roundtrip.statusSource,mixed.statusSource);assert.deepEqual(roundtrip.pediatricEstimate,mixedSave.data.pediatricEstimate);
});
test('pediatric N/O never fabricate a category if criteria are not confirmed or measurement invalid',async()=>{
 const {client,call}=setup(PED_ENV);
 for(const [n,extra] of [[1,{anthroEligible:false}],[2,{anthroEligible:true,measure:'PB'}]]){
  const y={...childInput(),noRM:'000000'+n,statusGizi:'',statusSource:'',...extra};
  const result=await call('saveAsuhanPediatrik',[y],clinical);assert.equal(result.success,true,result.error);
  assert.equal(result.data.pediatricEstimate.anthro.indices.length,0);
  const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1');
  assert.match(rows[n][13],/^Belum tersedia — /);assert.equal(rows[n][14],'Belum tersedia');assert.doesNotMatch(rows[n][13],/Gizi baik|Normal|Obesitas/);
 }
});

test('clinical production mock: confirmation, unchanged calculation, snapshot and audit; no UAT or rekap write',async()=>{
 const {client,call,events}=setup({...PED_ENV,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi'});
 const z=childInput();
 // Fictitious test values in a mock only, never a production connection.
 assert.equal((await call('saveAsuhanPediatrik',[z],clinical)).success,false);
 z.pediatric.uat=false;
 assert.equal((await call('saveAsuhanPediatrik',[z],clinical)).success,false);
 assert.equal(client.writes.length,0);
 z.pediatric.clinicalConfirmed=true;
 const pre=await call('previewAsuhanPediatrik',[z],clinical);
 assert.equal(pre.success,true,pre.error);assert.equal(client.writes.length,0);
 assert.equal(pre.data.workflowMode,'clinical');assert.equal(pre.data.uat,false);
 assert.equal(pre.data.pediatricEstimate.bmr,22.706*15+504.3);
 const saved=await call('saveAsuhanPediatrik',[z],clinical);assert.equal(saved.success,true,saved.error);
 assert.match(events.at(-1),/asuhan_anak_simpan/);
 const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1');
 assert.equal(JSON.parse(rows[1][20]).workflowMode,'clinical');
 const h=await call('getRiwayatTerpadu',[],clinical);assert.equal(h.data[0].workflowMode,'clinical');assert.equal(h.data[0].uat,false);
 // Legacy snapshots without the marker never get reclassified as clinical.
 const legacy=JSON.parse(rows[1][20]);delete legacy.workflowMode;rows[1][20]=JSON.stringify(legacy);
 const old=await call('getRiwayatTerpadu',[],clinical);assert.equal(old.data[0].workflowMode,'uat');assert.equal(old.data[0].uat,true);
 await assert.rejects(()=>call('syncRekapADIME',[true],admin),{status:404});
});

test('clinical label correction derives mode on server, persists the correct note, and leaves legacy rows intact',async()=>{
 const production={...PED_ENV,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi'};
 for(const [env,mode] of [[PED_ENV,'uat'],[production,'clinical']]){
  const {client,call}=setup(env);
  const isClinical=mode==='clinical',opposite=isClinical?'uat':'clinical';
  const z={...childInput(),anthroEligible:true,workflowMode:opposite};
  z.pediatric={...z.pediatric,uat:!isClinical,workflowMode:opposite,...(isClinical?{clinicalConfirmed:true}:{})};
  const before=client.writes.length;
  const pre=await call('previewAsuhanPediatrik',[z],clinical);assert.equal(pre.success,true,pre.error);
  assert.equal(client.writes.length,before);assert.equal(pre.data.workflowMode,mode);
  const expected=isClinical?/^Dokumentasi mode klinis\./:/^Data fiktif staging\./;
  assert.match(pre.data.pediatricEstimate.anthro.note,expected);
  assert.ok(pre.data.pediatricEstimate.anthro.indices.length>0);
  const saved=await call('saveAsuhanPediatrik',[z],clinical);
  assert.equal(saved.success,true,saved.error);
  assert.deepEqual(saved.data,pre.data);
  const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Anak_ADIME_v1');
  assert.match(rows[1][14],new RegExp(expected.source.slice(1)));
  assert.match(JSON.parse(rows[1][20]).anthro.note,expected);
  const oldSnapshot=JSON.parse(rows[1][20]);delete oldSnapshot.workflowMode;
  oldSnapshot.anthro.note='Data fiktif staging. Catatan UAT historis.';
  rows[1][20]=JSON.stringify(oldSnapshot);
  const previous=structuredClone(rows);
  const h=await call('getRiwayatTerpadu',[],clinical);
  assert.equal(h.success,true,h.error);assert.equal(h.data[0].workflowMode,'uat');
  assert.equal(h.data[0].pediatricEstimate.anthro.note,oldSnapshot.anthro.note);
  assert.deepEqual(rows,previous);
  const invalid={...z,anthroEligible:false,requestId:crypto.randomUUID()};
  const q=await call('previewAsuhanPediatrik',[invalid],clinical);assert.equal(q.success,true,q.error);
  assert.equal(q.data.pediatricEstimate.anthro.indices.length,0);
  assert.match(q.data.pediatricEstimate.anthro.note,expected);
 }
});

test('D1 history learns only after the successful Sheets commit, separately for adult and pediatric, never preview or failed save',async()=>{
 const observations=[];
 let commitCount=()=>0;
 const db={prepare(sql){
  if(sql.startsWith('SELECT scope'))return {first:async()=>({scope:'staging'})};
  assert.match(sql,/INSERT INTO diagnosis_history_v1/);
  return {bind(...params){return {run:async()=>{observations.push({commit:commitCount(),params});return {success:true};}};}};
 }};
 const {client,call}=setup({...PED_ENV,DIAGNOSIS_HISTORY_ENABLED:'true',DIAGNOSIS_DB:db});
 commitCount=()=>client.writes.length;
 const diagnosis='[NI-1.2] Asupan energi tidak adekuat berkaitan dengan penurunan nafsu makan ditandai dengan DATA FIKTIF [Evaluasi: Teratasi]';
 const a={...adult,diagnosisGizi:[diagnosis]};
 const child={...childInput(),diagnosisGizi:[diagnosis]};
 assert.equal((await call('previewGiziDewasa',[a],clinical)).success,true);
 assert.equal((await call('previewAsuhanPediatrik',[child],clinical)).success,true);
 assert.equal(observations.length,0);assert.equal(client.writes.length,0);
 assert.equal((await call('hitungGiziDewasa',[{...a,bb:0}],clinical)).success,false);
 client.fail=true;await assert.rejects(()=>call('hitungGiziDewasa',[a],clinical),/Penyimpanan tidak dapat dikonfirmasi/);
 assert.equal(observations.length,0);assert.equal(client.writes.length,0);
 client.fail=false;
 const result=await call('hitungGiziDewasa',[a],clinical);assert.equal(result.success,true);assert.equal(result.diagnosisHistory,'updated');
 const c=await call('saveAsuhanPediatrik',[child],clinical);assert.equal(c.success,true,c.error);assert.equal(c.diagnosisHistory,'updated');
 assert.deepEqual(observations.map(o=>[o.commit,o.params[1]]),[[1,'dewasa'],[2,'anak']]);
 assert.ok(observations.every(o=>!JSON.stringify(o.params).includes('DATA FIKTIF')&&!JSON.stringify(o.params).includes(adult.noRM)));
 assert.equal((await call('saveAsuhanPediatrik',[child],clinical)).success,false);
 assert.equal(observations.length,2);
});

test('auxiliary D1 failure cannot undo a confirmed assessment or instruct users to repeat the Sheets write',async()=>{
 const {client,call}=setup({...PED_ENV,DIAGNOSIS_HISTORY_ENABLED:'true',DIAGNOSIS_DB:{prepare(){throw Error('D1 outage');}}});
 const input={...adult,diagnosisGizi:['[NI-1.2] Asupan energi tidak adekuat berkaitan dengan penurunan nafsu makan ditandai dengan UJI FIKTIF [Evaluasi: Membaik]']};
 const result=await call('hitungGiziDewasa',[input],clinical);
 assert.equal(result.success,true,result.error);
 assert.equal(result.diagnosisHistory,'unavailable');
 assert.equal(client.writes.length,1);
 assert.equal(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').length,2);
 assert.equal(result.data.diagnosisGizi,input.diagnosisGizi[0]);
});


test('staging child arithmetic can use staff-selected energy per actual kg and adjustable macro units without adult factors',async()=>{
 const {client,call}=setup(PED_ENV);const z=childInput();
 z.pediatric={method:'manual',uat:true,eligible:false,basis:'Fiktif untuk uji aritmetis',target:'',energyPerKg:'10',protein:'',fat:'',carb:'',fluid:'',macroConfig:{energyMode:'estimate',balance:'carb',protein:{mode:'gkg_bb',value:'0.5'},fat:{mode:'persen',value:'20'}}};
 const before=client.writes.length,preview=await call('previewAsuhanPediatrik',[z],clinical);assert.equal(preview.success,true,preview.error);assert.equal(client.writes.length,before);
 const e=preview.data.pediatricEstimate;assert.equal(e.target,150);assert.equal(e.bmr,null);assert.equal(e.protein,7.5);assert.equal(e.fat,30/9);assert.equal(e.carb,22.5);assert.equal(e.total,150);assert.equal(e.delta,0);assert.deepEqual(e.targetSource,{mode:'perkg',factor:10,weight:15});
 const saved=await call('saveAsuhanPediatrik',[z],clinical);assert.equal(saved.success,true,saved.error);assert.deepEqual(saved.data.pediatricEstimate,e);
 assert.deepEqual((await call('getRiwayatTerpadu',[],clinical)).data[0].pediatricEstimate,e);
 assert.equal(client.writes.length,before+1);
});
test('staging child macro fails closed for adult BBI, unbalanced sums, conflicting sources, missing data and invalid factors',async()=>{
 const {client,call}=setup(PED_ENV);const z=childInput(),p={method:'manual',uat:true,basis:'Uji aritmetis',target:'100',protein:'',fat:'',carb:'',macroConfig:{energyMode:'estimate',balance:'carb',protein:{mode:'persen',value:20},fat:{mode:'persen',value:20}}};
 for(const bad of [{energyPerKg:'10'},{target:'',energyPerKg:'-1'},{target:''},{basis:''},{protein:'1'},{macroConfig:{...p.macroConfig,protein:{mode:'gkg_bbi',value:1}}},{macroConfig:{...p.macroConfig,energyMode:'manual',energy:'100'}},{macroConfig:{...p.macroConfig,protein:{mode:'persen',value:90},fat:{mode:'persen',value:90}}},{macroConfig:{...p.macroConfig,protein:{mode:'gram',value:''}}}]){
  const result=await call('saveAsuhanPediatrik',[{...z,pediatric:{...p,...bad}}],clinical);assert.equal(result.success,false,JSON.stringify(bad));
 }
 assert.equal(client.writes.length,0);
});

test('RC audit: personal D1 never delivers aggregate PES from either legacy RPC; intervention and static categories remain',async()=>{
 for(const identity of [
  {APP_ORIGIN:'https://si-papi-gizi-staging.agusmanik25.workers.dev',FIREBASE_PROJECT_ID:'si-papi-gizi-staging'},
  {APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi',DIAGNOSIS_HISTORY_PRODUCTION_ENABLED:'true'},
  {APP_ORIGIN:'https://wrong.invalid',FIREBASE_PROJECT_ID:'si-papigizi'},
 ]){
  const {client,call}=setup({...ENV,...identity,DIAGNOSIS_HISTORY_ENABLED:'true',PES_FROM_HISTORY:'true'});
  const rows=client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa');
  const r=Array(20).fill('');
  r[17]='[NI-1.2] Asupan energi tidak adekuat berkaitan dengan penurunan nafsu makan ditandai dengan data fiktif';
  r[18]='Tujuan dan target intervensi: pemenuhan kebutuhan energi';
  rows.push(r);
  for(const method of ['getDaftarReferensiPESDewasa','getAdultReferences']){
   client.reads.length=0;
   const response=await call(method,[],clinical);
   const ref=method==='getAdultReferences'?response.pes:response;
   assert.equal(ref.success,true);assert.deepEqual(ref.problems,[]);assert.deepEqual(ref.byProblem,{});
   assert.equal(ref.historyEnabled,false);
   assert.ok(ref.etiologies.includes('Penurunan nafsu makan'));
   assert.deepEqual(ref.interventionSuggestions.pagtGoals,['Pemenuhan kebutuhan energi dan zat gizi']);
   assert.ok(client.reads.some(x=>x.names?.includes('Input_Dewasa')&&x.interventionOnly===true));
   assert.equal(client.writes.length,0);
  }
  const d1=await call('getDiagnosisHistoryD1',['dewasa'],clinical);
  assert.equal(d1.enabled,true);assert.equal(d1.available,false);assert.deepEqual(d1.problems,[]);
 }
});

test('RC production child arithmetic retains clinical confirmation, mode, snapshot, and original calculations',async()=>{
 const {client,call}=setup({...PED_ENV,APP_ORIGIN:'https://si-papigizi.web.id',FIREBASE_PROJECT_ID:'si-papigizi'});
 const z=childInput();
 z.pediatric={method:'manual',uat:false,eligible:false,energyPerKg:'10',target:'',protein:'',fat:'',carb:'',fluid:'',basis:'Fiktif mock; angka dari petugas',macroConfig:{energyMode:'estimate',balance:'carb',protein:{mode:'gkg_bb',value:'0.5'},fat:{mode:'persen',value:'20'}}};
 assert.equal((await call('saveAsuhanPediatrik',[z],clinical)).success,false);assert.equal(client.writes.length,0);
 z.pediatric.clinicalConfirmed=true;
 const preview=await call('previewAsuhanPediatrik',[z],clinical);assert.equal(preview.success,true,preview.error);
 assert.equal(preview.data.workflowMode,'clinical');assert.equal(preview.data.pediatricEstimate.target,150);
 assert.equal(preview.data.pediatricEstimate.protein,7.5);assert.equal(preview.data.pediatricEstimate.fat,30/9);assert.equal(preview.data.pediatricEstimate.carb,22.5);
 assert.match(preview.data.pediatricEstimate.anthro.note,/^Dokumentasi mode klinis\./);
 assert.equal(client.writes.length,0);
 const saved=await call('saveAsuhanPediatrik',[z],clinical);assert.equal(saved.success,true,saved.error);
 assert.deepEqual(saved.data.pediatricEstimate,preview.data.pediatricEstimate);
 const after=(await call('getRiwayatTerpadu',[],clinical)).data[0];assert.equal(after.workflowMode,'clinical');assert.equal(after.uat,false);assert.deepEqual(after.pediatricEstimate,saved.data.pediatricEstimate);
});
