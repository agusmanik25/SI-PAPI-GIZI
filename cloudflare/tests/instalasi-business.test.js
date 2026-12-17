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
 async readSheets(id,names,{headerOnly=false}={}){this.reads.push({id,names:[...names],headerOnly});return names.map(name=>{const s=this.store.get(id).get(name);return {properties:s.properties,data:[{startRow:0,startColumn:0,rowData:(headerOnly?s.rows.slice(0,1):s.rows).map(r=>({values:r.map(cell)}))}]};});}
 async batchUpdate(id,requests){
  if(this.fail)throw Error('mock commit failure');
  this.writes.push({id,requests:structuredClone(requests)});const book=this.store.get(id);
  for(const r of requests){if(r.addSheet){const p=r.addSheet.properties;book.set(p.title,{properties:p,rows:[]});}
   if(r.appendCells){const sh=[...book.values()].find(s=>s.properties.sheetId===r.appendCells.sheetId);
    for(const row of r.appendCells.rows)sh.rows.push(row.values.map(c=>{const v=c.userEnteredValue||{};assert.ok(!Object.hasOwn(v,'formulaValue'));return v.stringValue??v.numberValue??v.boolValue??'';}));}}
  return {};
 }
}
function setup(env=ENV){
 const client=new MockSheets(),events=[];
 const call=(name,args=[],actor=admin)=>executeRpc(name,args,actor,env,{client,write:!!API[name]?.write,logger:{info:v=>events.push(v)}});
 return {client,env,call,events};
}
test('32 public business endpoints and role gate',async()=>{
 assert.equal(Object.keys(API).length,32);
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
 const r=client.rows('TEMP_SPREADSHEET_ID','Chiller 1').at(-1);assert.equal(r[3],-4.2);assert.equal(r[0],3);
 assert.equal((await call('getSuhuData',[{from:'2026-12-17'}])).data.length,1);
 assert.equal((await call('getAppData')).dashboard['Chiller 1'].length,3);
 assert.equal(events.length,1);assert.ok(!events[0].includes(rec.keterangan));
 assert.ok(client.reads.every(x=>x.id===ENV.TEMP_SPREADSHEET_ID));assert.ok(client.reads.every(x=>!x.names?.includes('RAHASIA_BUKAN_MASTER')));
});
test('invalid temperature rejected and text is never a formula',async()=>{
 const {client,call}=setup();
 for(const x of [{ruangan:'List_Ruangan'},{petugas:'Unknown'},{tanggal:'2026-02-30'},{jam:'25:00'},{suhu:'2abc'},{suhu:''},{suhu:'=1+1'}])assert.equal((await call('saveTemperatureRecord',[{...rec,...x}])).success,false);
 assert.equal(client.writes.length,0);
 assert.equal((await call('saveTemperatureRecord',[{...rec,suhu:0,keterangan:'=1+1'}])).success,true);
 assert.deepEqual(client.writes[0].requests[0].appendCells.rows[0].values[5],{userEnteredValue:{stringValue:'=1+1'}});
});
test('central temperature storage and filtering',async()=>{
 const {client,call}=setup({...ENV,TEMP_STORAGE_MODE:'CENTRAL'});
 assert.equal((await call('getSuhuData',[{}])).data[0].suhu,-3);
 assert.equal((await call('saveTemperatureRecord',[rec])).success,true);
 const r=client.rows('TEMP_SPREADSHEET_ID','Pencatatan_Suhu').at(-1);assert.equal(r[0],'2026-12-17 07:10');assert.equal(r[3],'Demo Petugas');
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
 assert.equal(client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').at(-1).length,20);
 assert.equal((await call('cariPasienDewasaByRM',['000789'])).nama,adult.nama);
 assert.equal((await call('getRiwayatDewasa')).data[0].diet,'diet uji');
 assert.equal((await call('hitungGiziDewasa',[{...adult,metodeBMR:'unknown'}])).success,false);
 const b=setup();b.client.store.get(ENV.ASUHAN_SPREADSHEET_ID).delete('Input_Dewasa');
 assert.equal((await b.call('hitungGiziDewasa',[adult])).success,true);
 assert.equal(b.client.writes.length,1);assert.equal(b.client.writes[0].requests.length,6);
 assert.equal(b.client.rows('ASUHAN_SPREADSHEET_ID','Input_Dewasa').length,2);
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
 assert.ok(p.etiologies.includes('E'));
 const r=await call('getConfigurationStatus');assert.ok(r.checks.length===8);assert.ok(!JSON.stringify(r).includes('000789'));
});
test('error after stage never returns success or logs record event',async()=>{
 const {client,call,events}=setup();
 client.fail=true;await assert.rejects(()=>call('saveTemperatureRecord',[rec]),/tidak dapat dikonfirmasi/);assert.equal(events.length,0);assert.equal(client.rows('TEMP_SPREADSHEET_ID','Chiller 1').length,3);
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
 const r=await call('getSuhuData',[{petugas:'Demo Petugas'}],temperature);
 assert.equal(r.data.length,3);assert.equal(r.rekapBulanan.rows[0].jumlah,3);assert.equal(r.rekapBulanan.rows[0].valid,2);assert.equal(r.rekapBulanan.rows[0].min,-4.2);assert.equal(r.rekapBulanan.rows[0].max,0);assert.equal(r.rekapBulanan.rows[0].mean,-2.1);assert.equal(r.rekapBulanan.rows[0].luarBatas,1);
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
 assert.equal((await change('staff','deactivate','Demo Petugas')).success,true);assert.equal((await call('saveTemperatureRecord',[rec])).success,false);
 assert.equal((await call('getSuhuData',[{petugas:'Demo Petugas'}])).data.length,3);
});
test('audit only confirmed writes, bound to actual actor, no clinical or temperature content',async()=>{
 const {client,call}=setup();
 await call('hitungGiziDewasa',[adult],clinical);await call('saveTemperatureRecord',[rec],temperature);
 const a=await call('getAuditHistory',[{module:'asuhan'}]),t=await call('getAuditHistory',[{module:'suhu'}]);
 assert.equal(a.total,1);assert.equal(t.total,1);assert.equal(a.rows[0].username,clinical.username);assert.equal(t.rows[0].username,temperature.username);
 assert.equal(a.rows[0].action,'asuhan_dewasa_simpan');assert.ok(!JSON.stringify(a).includes(adult.noRM));assert.ok(!JSON.stringify(a).includes(adult.nama));assert.ok(!JSON.stringify(t).includes(rec.keterangan));
 client.fail=true;await assert.rejects(()=>call('saveTemperatureRecord',[rec]),/tidak dapat dikonfirmasi/);assert.equal((await call('getAuditHistory',[{module:'suhu'}])).total,1);assert.ok(client.reads.some(x=>x.headerOnly&&x.names.includes('SI_PAPI_AUDIT')));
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
