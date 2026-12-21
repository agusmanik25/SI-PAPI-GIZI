import {isCustomEnergy,normalizeEnergySource,calculateEnergySource} from './energy-custom.js';
import {MACRO_HEADER,normalizeMacro,createEstimate,readEstimate} from './macronutrients.js';
import {adultEnergyNutrition,BMI_KEMENKES} from './nutrition.js';
import {PES_CATALOG} from './pes-catalog.js';
import {rankPES} from './pes-suggestions.js';
import {rankIntervention} from './intervention-suggestions.js';
import {adminList,adminVersion,saveDraft,previewImport,importDrafts,simulateDraft,publishVersion,previewPublication,publishBatch,deactivateVersion,catalog,formulaCatalog,formulaDetail,calculateActive,simulationCatalog,runSimulationCase,runSimulationInput} from './anthropometry.js';
import {AppError} from './errors.js';
import {temperatureOverview,temperatureHeatmap} from './temperature-dashboard.js';
import {activeMaster,masterInfo,updateMaster,previewRename,renameMaster,updateLimit,readLimits,readAudit,evaluateTemperature,summarizeTemperature,schedulesFor,updateSchedule,scheduleStatus} from './management.js';
// Port of the v2.0.0 business rules. Clinical formulas and column mapping retained.
// Runs with a request-local snapshot and typed Google Sheets API writes, not Apps Script.
export function createCore(runtime) {
// Worker secrets and environment variables; all values resolved per request.
const APP_TITLE = 'Sistem Informasi Instalasi Gizi RSMS';
function prop_(name, fallback) { return runtime.prop(name, fallback); }
function access_() { return runtime.actor; }
function authorize_(module) {
  const a = access_();
  if (!a.uid || (module === 'asuhan' && !a.asuhan) || (module === 'suhu' && !a.suhu) || (!module && !a.asuhan && !a.suhu)) {
    throw new Error('Akses ditolak. Hubungi administrator untuk mengaktifkan akun SI-PAPI Anda.');
  }
  return a;
}
function spreadsheet_(module) { return runtime.spreadsheet(module); }
function tz_() { return runtime.timezone; }
function text_(value, label, required, max) {
  if (value != null && typeof value !== 'string' && typeof value !== 'number') throw new Error(label + ' tidak valid.');
  const s = String(value == null ? '' : value).trim();
  if (required && !s) throw new Error(label + ' wajib diisi.');
  if (s.length > (max || 2000)) throw new Error(label + ' terlalu panjang.');
  return s;
}
function num_(value, label, positive) {
  if (value === '' || value == null || typeof value === 'boolean' || !['number','string'].includes(typeof value) || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim())) throw new Error(label + ' harus berupa angka.');
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n)>1000000 || (positive && n <= 0)) throw new Error(label + ' tidak valid.');
  return n;
}
function isoDate_(value, label) {
  const s = text_(value, label, true, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(label + ' tidak valid.');
  const dt = new Date(s + 'T00:00:00Z');
  if (isNaN(dt.getTime()) || dt.toISOString().slice(0,10) !== s) throw new Error(label + ' tidak valid.');
  return s;
}
function dateString_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return runtime.formatDate(value,'yyyy-MM-dd');
  const s = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}(?:$|[ T])/.test(s)) { try { return isoDate_(s.slice(0,10), 'Tanggal'); } catch(e) { return ''; } }
  const m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (m) { try { return isoDate_(m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'), 'Tanggal'); } catch(e) { return ''; } }
  return '';
}
function timeString_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return runtime.formatDate(value,'HH:mm');
  if (typeof value === 'number' && value >= 0 && value < 1) { const min = Math.min(1439,Math.floor(value * 1440 + 0.00001)); return String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0'); }
  const m = String(value == null ? '' : value).trim().match(/^(\d{1,2}):(\d{2})(?::[0-5]\d)?$/);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? m[1].padStart(2,'0')+':'+m[2] : '';
}
function safeCell_(v) { return v; } // Explicit stringValue/numberValue in Sheets adapter, never formulaValue.
function withLock_(fn) { runtime.assertWrite(); return fn(); } // Serialized by the Worker Durable Object.
function appendRecord_(sheet, values, rmIndex) {
  if (sheet.getLastRow() < 1) throw new Error('Header sheet belum tersedia: ' + sheet.getName());
  if (sheet.getMaxColumns() < values.length) throw new Error('Kolom sheet tidak cukup: ' + sheet.getName());
  return withLock_(() => {
    const row = values.map(safeCell_);
    // Kolom A merupakan nomor urut pada format yang diwarisi.
    const last = sheet.getLastRow();
    const oldNo = last > 1 ? Number(sheet.getRange(last,1).getValue()) : 0;
    row[0] = Math.max(last-1, Number.isFinite(oldNo) ? oldNo : 0) + 1;
    if (typeof rmIndex === 'number') row[rmIndex] = String(values[rmIndex]);
    sheet.appendRow(row);
    // Writes are staged and committed only after a successful operation.
    return row[0];
  });
}
function err_(e) {
  // Jangan mengirim stack trace atau ID spreadsheet ke browser.
  console.error('Operasi aplikasi gagal: ' + (e && e.name ? e.name : 'Error'));
  const message = String(e && e.message || '');
  // Jangan meneruskan pesan layanan Google yang mungkin memuat identitas file.
  if (/^(Akses ditolak|Konfigurasi |Database |Dataset |Kuota |Google Sheets |Autentikasi |Snapshot |Sheet |Header |Kolom |Data |Sistem sibuk|Tanggal |Tgl |Usia |Kategori |Jenis kelamin|Ruangan |Petugas |Nutrisionis |No\. RM|Nama |BB |TB |Aktivitas|Faktor |Metode |Diagnosis |Suhu |Jam |Mode |Rentang |Riwayat |Referensi |Keterangan|Biokimia|Fisik klinis|Diet|Alamat|Jenis atau tindakan master|Status master|Status batas|Batas suhu|Suhu minimum|Tab ruangan)/.test(message)) return message;
  return 'Operasi gagal. Periksa konfigurasi, izin dan struktur spreadsheet, lalu coba lagi.';
}
function fail_(e) { const message = err_(e); return {success:false, error:message, message:message}; }
function recordEvent_(action, actor) { runtime.recordEvent(action,actor); }
function listValues_(ss, name, skipHeader) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' tidak ditemukan.');
  const start = skipHeader ? 2 : 1;
  if (sh.getLastRow() < start) return [];
  return [...new Set(sh.getRange(start,1,sh.getLastRow()-start+1,1).getDisplayValues().map(r=>r[0].trim()).filter(Boolean))];
}
function requireSheet_(ss, name, columns) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' tidak ditemukan.');
  if (sh.getLastRow() < 1 || sh.getLastColumn() < columns) throw new Error('Header atau kolom sheet ' + name + ' tidak sesuai. Periksa panduan.');
  return sh;
}


// Asuhan gizi: fungsi perhitungan diwarisi, bukan validasi standar klinis baru.
function hitungUmurBulan_(birth, exam) {
  birth=isoDate_(birth,'Tgl lahir'); exam=isoDate_(exam,'Tanggal pengukuran');
  if (birth > exam) throw new Error('Tanggal pengukuran tidak boleh mendahului tanggal lahir.');
  const b=birth.split('-').map(Number), d=exam.split('-').map(Number);
  return (d[0]-b[0])*12+d[1]-b[1]-(d[2]<b[2]?1:0);
}
function getDaftarRuangan() { authorize_('asuhan'); return activeMaster(spreadsheet_('asuhan'),'asuhan','room',true); }
function getDaftarNutrisionis() { authorize_('asuhan'); return activeMaster(spreadsheet_('asuhan'),'asuhan','staff',true); }
function validateAsuhan_(data,actor) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Data tidak valid.');
  const d={};
  [['ruangan','Ruangan',true,150],['noRM','No. RM',true,100],['biokimia','Biokimia',false,2000],['fisikKlinis','Fisik klinis',false,2000],['diet','Diet',false,2000]].forEach(x=>d[x[0]]=text_(data[x[0]],x[1],x[2],x[3]));
  // Identity is determined at the server from the verified profile, never from the form.
  d.nutrisionis=recorderName_(actor,'Nutrisionis');
  d.jenisKelamin=text_(data.jenisKelamin,'Jenis kelamin',true,20);
  if (!['Laki - Laki','Perempuan'].includes(d.jenisKelamin)) throw new Error('Jenis kelamin tidak valid.');
  d.bb=num_(data.bb,'BB (kg)',true); d.tb=num_(data.tb,'TB (cm)',true);
  // Tolak input yang menghasilkan nilai matematika non-finite.
  if (!Number.isFinite(d.bb/Math.pow(d.tb/100,2))) throw new Error('BB atau TB di luar rentang numerik.');
  d.tglLahir=isoDate_(data.tglLahir,'Tgl lahir');
  d.diagnosisGizi=Array.isArray(data.diagnosisGizi)? data.diagnosisGizi.map(v=>text_(v,'Diagnosis gizi',false,2000)).filter(Boolean):[text_(data.diagnosisGizi,'Diagnosis gizi',false,2000)].filter(Boolean);
  if (d.diagnosisGizi.join(' | ').length>45000) throw new Error('Total teks diagnosis melebihi kapasitas penyimpanan satu asesmen (45.000 karakter). Tidak ada diagnosis yang disimpan.');
  if (!d.diagnosisGizi.length) throw new Error('Diagnosis gizi wajib diisi.');
  const ss=spreadsheet_('asuhan');
  if (!activeMaster(ss,'asuhan','room',true).includes(d.ruangan)) throw new Error('Ruangan tidak tersedia pada daftar referensi.');
  d.nama=text_(data.nama,'Nama pasien',true,200);
  d.tglAssesment=isoDate_(data.tglAssesment,'Tanggal asesmen');
  d.tglMasukRS=isoDate_(data.tglMasukRS,'Tanggal masuk RS');
  if(d.tglMasukRS<d.tglLahir || d.tglMasukRS>d.tglAssesment) throw new Error('Tanggal masuk RS tidak sesuai urutan tanggal.');
  if(hitungUmurBulan_(d.tglLahir,d.tglAssesment)<216) throw new Error('Usia pasien belum 18 tahun. Periksa kategori.');
  d.metodeBMR=text_(data.metodeBMR,'Metode BMR',true,20);
  if(!['mifflin','harris','perkeni','manual','custom'].includes(d.metodeBMR)) throw new Error('Metode BMR tidak valid.');
  if(d.metodeBMR==='perkeni') throw new Error('Metode PERKENI lama belum memuat seluruh koreksi pedoman diabetes. Pilih metode estimasi lain atau konsultasikan protokol klinis.');
  if(isCustomEnergy(d.metodeBMR)){
    d.energySource=normalizeEnergySource(data.energySource,d.metodeBMR);
    d.aktivitas=null;d.faktorStres=null;
  }else{
    if(data.energySource!==undefined)throw new Error('Data perhitungan mandiri tidak berlaku pada metode otomatis.');
    d.aktivitas=num_(data.aktivitas,'Aktivitas fisik',true); d.faktorStres=num_(data.faktorStres,'Faktor stres',true);
    if(![1.2,1.375,1.55,1.725].includes(d.aktivitas)) throw new Error('Aktivitas fisik tidak valid.');
    if(![1,1.1,1.2,1.3].includes(d.faktorStres)) throw new Error('Faktor stres tidak valid.');
  }
  d.macro=normalizeMacro(data.macro);
  return d;
}
function rows_(ss, sheetName, cols, rmIndex) {
  const sh=requireSheet_(ss,sheetName,cols), last=sh.getLastRow();
  if(last<2) return [];
  const vals=sh.getRange(2,1,last-1,cols).getValues();
  if(rmIndex != null) {
    const ids=sh.getRange(2,rmIndex+1,last-1,1).getDisplayValues();
    vals.forEach((r,i)=>r[rmIndex]=ids[i][0]);
  }
  return vals;
}
function patientSearch_(data, idx, noRM) {
  return data.filter(r=>String(r[idx]).trim()===noRM);
}
function cariPasienDewasaByRM(noRM) {
  authorize_('asuhan');
  try {
    noRM=text_(noRM,'No. RM',true,100);
    const ss=spreadsheet_('asuhan');
    if(!ss.getSheetByName('Input_Dewasa')) return {found:false};
    const found=patientSearch_(rows_(ss,'Input_Dewasa',20,3),3,noRM).reverse().sort((a,b)=>dateString_(b[7]).localeCompare(dateString_(a[7])));
    if(!found.length) return {found:false};
    const r=found[0];return {found:true,ruangan:r[1]||'',nama:r[2]||'',tglLahir:dateString_(r[4]),jenisKelamin:r[5]||''};
  } catch(e){return {found:false,error:err_(e)};}
}
function getDaftarReferensiPESDewasa() {
  authorize_('asuhan');
  try {
    const catalog=getDaftarNCPT();
    const enabled=prop_('PES_FROM_HISTORY','true').toLowerCase()==='true';
    const ss=enabled?spreadsheet_('asuhan'):null;
    const sheet=ss?.getSheetByName('Input_Dewasa');
    const last=sheet?.getLastRow()||0;
    const rows=last>1?sheet.getRange(2,18,last-1,2).getValues():[];
    return {success:true,historyEnabled:enabled,...rankPES(catalog,rows.map(row=>row[0])),interventionSuggestions:rankIntervention(rows.map(row=>row[1]))};
  } catch(e){return fail_(e);}
}

function previewGiziDewasa(data) { return hitungGiziDewasa(data,true); }
function hitungGiziDewasa(data,preview=false) {
  const actor=authorize_('asuhan');
  try {
    data=validateAsuhan_(data,actor);
    var ss = spreadsheet_('asuhan');
    var bb = parseFloat(data.bb);
    var tb = parseFloat(data.tb);
    var jk = data.jenisKelamin;
    var fAktivitas = data.aktivitas;
    var fStres = data.faktorStres;
    var metodeBMR = data.metodeBMR || "mifflin";

    var usia = Math.floor(hitungUmurBulan_(data.tglLahir,data.tglAssesment)/12);

    const nutrition=adultEnergyNutrition({
      bb,tb,usia,jk,metodeBMR,aktivitas:fAktivitas,faktorStres:fStres
    },data.energySource,calculateEnergySource);

    const {imt,bbi,statusGizi:katGizi,bmr,tdee,air,notes}=nutrition;
    const estimasi=createEstimate(nutrition,{bb,usia,metodeBMR,aktivitas:fAktivitas,faktorStres:fStres},data.macro);
    const {protein,fat:lemak,carb:karbo}=estimasi.macro;

    var diagnosisGiziGabungan = Array.isArray(data.diagnosisGizi) ? data.diagnosisGizi.join(" | ") : (data.diagnosisGizi || "-");

    var resData = {
      ruangan: data.ruangan || "-",
      nama: data.nama || "-", noRM: data.noRM || "-", tglLahir: data.tglLahir || "-",
      jenisKelamin: jk, tglMasukRS: data.tglMasukRS || "-", tglAssesment: data.tglAssesment || "-",
      bb: bb, tb: tb, imt: imt.toFixed(2), bbi: bbi===null?"-":bbi.toFixed(1), statusGizi: katGizi,
      standarIMT:BMI_KEMENKES, usia, aktivitas:fAktivitas, catatanPerhitungan:notes.join(" "),
      metodeBMR: metodeBMR, faktorStres: fStres,
      biokimia: data.biokimia || "-", fisikKlinis: data.fisikKlinis || "-",
      diagnosisGizi: diagnosisGiziGabungan, diet: data.diet || "-",
      nutrisionis: data.nutrisionis || "-",
      bmr: bmr===null?null:Math.round(bmr), tdee: nutrition.source?tdee:Math.round(tdee),
      protein: protein.gram.toFixed(1), lemak: lemak.gram.toFixed(1), karbo: karbo.gram.toFixed(1), air: Math.round(air), estimasi
    };

    if(preview)return {success:true,data:resData};
    var sheet = ss.getSheetByName("Input_Dewasa");
    if (!sheet) {
      withLock_(() => {
      sheet = ss.getSheetByName("Input_Dewasa");
      if(sheet) return;
      sheet = ss.insertSheet("Input_Dewasa");
      sheet.appendRow([
        "NO", "RUANGAN", "NAMA", "No RM", "TGL LAHIR", "Jenis Kelamin",
        "Tanggal Masuk RS", "Tanggal Assesment", "Berat Badan (Kg)",
        "Tinggi Badan (cm)", "IMT (kg/m2)", "BBI (kg)", "STATUS GIZI",
        "METODE BMR", "FAKTOR STRES", "BIOKIMIA", "FISIK KLINIS", "DIAGNOSIS GIZI", "DIET", "NUTRISIONIS", MACRO_HEADER
      ]);
      /* staged write; commit at request boundary */
      });
    }

    sheet=requireSheet_(ss,"Input_Dewasa",20);
    sheet.ensureReservedHeader(21,MACRO_HEADER);
    var no = 0;
    appendRecord_(sheet,[
      no, resData.ruangan, resData.nama, resData.noRM, resData.tglLahir, resData.jenisKelamin,
      resData.tglMasukRS, resData.tglAssesment, resData.bb, resData.tb,
      resData.imt, resData.bbi, resData.statusGizi, resData.metodeBMR, resData.faktorStres,
      resData.biokimia, resData.fisikKlinis, resData.diagnosisGizi, resData.diet, resData.nutrisionis, JSON.stringify(estimasi)
    ],3);

    recordEvent_('asuhan_dewasa_simpan',actor);
    return { success: true, data: resData };
  } catch (e) {
    return fail_(e);
  }
}

function getRiwayatDewasa() {
  authorize_('asuhan');
  try {
    const ss=spreadsheet_('asuhan');
    if(!ss.getSheetByName('Input_Dewasa')) return {success:true,data:[]};
    const sh=requireSheet_(ss,'Input_Dewasa',20);
    const hasEstimate=sh.getLastColumn()>=21&&sh.getRange(1,21).getValue()===MACRO_HEADER;
    const data=rows_(ss,'Input_Dewasa',hasEstimate?21:20,3).filter(r=>r[2]).map(r=>({ruangan:r[1]||'-',nama:r[2],noRM:r[3]||'-',jk:r[5]||'-',tglLahir:dateString_(r[4])||'-',tglMasukRS:dateString_(r[6])||'-',tglAssesment:dateString_(r[7])||'-',bb:r[8],tb:r[9],imt:r[10],bbi:r[11],statusGizi:r[12]||'-',biokimia:r[15]??'',fisikKlinis:r[16]??'',diagnosisGizi:r[17]||'-',diet:r[18]||'-',nutrisionis:r[19]||'-',estimasi:hasEstimate?readEstimate(r[20]):null})).sort((a,b)=>b.tglAssesment.localeCompare(a.tglAssesment));
    return {success:true,data:data};
  } catch(e){return fail_(e);}
}


// Dua format penyimpanan yang ditemukan dalam sumber awal. Pilih satu format; tidak ada migrasi otomatis.
function tempMode_() {
  const mode=prop_('TEMP_STORAGE_MODE','PER_ROOM').trim().toUpperCase();
  if(!['PER_ROOM','CENTRAL'].includes(mode)) throw new Error('Mode penyimpanan suhu tidak valid.');
  return mode;
}
function tempMaster_(ss,includeLegacyStaff=false) {
  const skip=prop_('TEMP_MASTER_HAS_HEADER','false').toLowerCase()==='true';
  const rooms=listValues_(ss,'List_Ruangan',skip);
  const staff=includeLegacyStaff&&ss.getSheetByName('Pencatat_Suhu')?listValues_(ss,'Pencatat_Suhu',skip):[];
  const keys=rooms.map(normRoom_);
  if(new Set(keys).size!==keys.length) throw new Error('Ruangan memiliki nama yang bertabrakan.');
  if(rooms.some(x=>(['list_ruangan','pencatat_suhu','pencatatan_suhu'].includes(normRoom_(x))||/^si_papi_/.test(normRoom_(x))))) throw new Error('Ruangan tidak boleh menggunakan nama sheet konfigurasi.');
  return {rooms,staff,activeRooms:activeMaster(ss,'suhu','room',skip),limits:readLimits(ss)};
}
function normRoom_(s){return String(s).trim().replace(/\s+/g,' ').toLowerCase();}
// Validate actual header labels before reading/writing positional legacy columns.
const tempAliases={
 timestamp:['timestamp','waktu','waktupencatatan','tanggaljam','datetime'],
 date:['tanggal','tgl','tanggalpengukuran','tanggalpencatatan'],
 time:['jam','jampengukuran','jampencatatan','waktupengukuran','waktupencatatan','waktu'],
 room:['ruangan','namaruangan','alat','ruanganalat','ruang','ruanganlemaripendingin'],
 temp:['suhu','suhuc','suhucelsius','temperatur','temperature','suhupengukuran','suhuderajatc','suhucelcius'],
 staff:['petugas','namapetugas','pencatat','pencatatsuhu','namapencatatsuhu','namapencatat','petugaspencatat'],
 note:['keterangan','catatan','tindaklanjut','keteranganopsional','catatanopsional','keterangansuhu','catatansuhu','keterangancatatan'],no:['no','nomor','nourut','nomorurut']
};
const headerKey_=v=>String(v).toLowerCase().replace(/[^a-z0-9]/g,'');
// Timestamp aliases take precedence in the central schema. In PER_ROOM "Waktu" in C is a clock.
function roomSheet_(ss,room) {
  const matches=ss.getSheets().filter(sh=>normRoom_(sh.getName())===normRoom_(room));
  if(matches.length!==1) throw new Error('Sheet ruangan tidak ditemukan atau memiliki nama ambigu.');
  const sh=matches[0];
  if(sh.getLastRow()<1 || sh.getLastColumn()<5 ||
     sh.getRange(1,1,1,5).getDisplayValues()[0].some((v,i)=>!tempAliases[['no','date','time','temp','staff'][i]].includes(headerKey_(v)))) {
    throw new Error('Header sheet ruangan tidak sesuai urutan A–E (No, Tanggal, Jam, Suhu, Petugas).');
  }
  return sh;
}
function roomNote_(sh){return sh.getLastColumn()>=6&&tempAliases.note.includes(headerKey_(sh.getRange(1,6).getDisplayValue()));}
function centralSchema_(ss, writing) {
  const sh=ss.getSheetByName('Pencatatan_Suhu');
  if(!sh || sh.getLastRow()<1) throw new Error('Sheet Pencatatan_Suhu atau header belum tersedia.');
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(headerKey_);
  const c=Object.create(null);
  for(const [key,aliases] of Object.entries(tempAliases)){
    const allowed=key==='time'?aliases.filter(v=>!tempAliases.timestamp.includes(v)):aliases;
    const found=headers.flatMap((h,i)=>allowed.includes(h)?[i]:[]);
    if(found.length>1)throw new Error('Header Pencatatan_Suhu ambigu. Pastikan setiap kolom hanya memiliki satu header yang dikenali.');
    c[key]=found[0]??-1;
  }
  if(c.room<0 || c.temp<0 || (c.timestamp<0 && c.date<0)) throw new Error('Header Pencatatan_Suhu tidak dikenali. Periksa panduan format.');
  if(writing && (c.staff<0 || (c.timestamp<0 && c.time<0))) throw new Error('Kolom petugas dan waktu diperlukan untuk menyimpan data suhu terpusat.');
  return {sh:sh,c:c,cols:headers.length};
}
function temperatureValue_(value){
  // Numeric Google cells and unambiguous decimal text; no hexadecimal, scientific notation, or implicit zero.
  if(typeof value==='number')return Number.isFinite(value)&&Math.abs(value)<=1000000?value:null;
  if(typeof value!=='string'||!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value.trim()))return null;
  const n=Number(value.trim().replace(',','.'));
  return Number.isFinite(n)&&Math.abs(n)<=1000000?n:null;
}
function reading_(room,date,time,temp,staff,note) {
  const d=dateString_(date), t=timeString_(time);
  if(!d) return null;
  const n=temperatureValue_(temp);
  return {ruangan:String(room||''),tanggal:d,jam:t,timestamp:d+(t?' '+t:''),suhu:n,petugas:String(staff||''),keterangan:String(note||'')};
}
function dateTimeParts_(value) {
  if(value instanceof Date && !isNaN(value.getTime())) return [dateString_(value),timeString_(value)];
  const s=String(value||'').trim(), m=s.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/-]\d{1,2}[\/-]\d{4})(?:[ T](\d{1,2}:\d{2}(?::\d{2})?))?$/);
  return m?[dateString_(m[1]),timeString_(m[2])]:['',''];
}
function readTemps_(ss, master, query) {
  query=query||{};
  const selected=query.ruangan?text_(query.ruangan,'Ruangan',true,150):'';
  if(selected&&tempMode_()==='PER_ROOM'&&!master.rooms.includes(selected)) throw new Error('Ruangan tidak terdaftar.');
  const selectedStaff=query.petugas?text_(query.petugas,'Petugas',true,150):'';
  const from=query.from?isoDate_(query.from,'Tanggal awal'):'';
  const to=query.to?isoDate_(query.to,'Tanggal akhir'):'';
  if(from&&to&&from>to) throw new Error('Rentang tanggal tidak valid.');
  const rows=[],warnings=[],unavailableRooms=[],staffNames=new Set();
  let total=0,invalid=0,missingTime=0,missingValue=0;
  function accept(r) {
    if(!r){invalid++;return;}
    if(selected&&r.ruangan!==selected) return;
    if(from&&r.tanggal<from || to&&r.tanggal>to) return;
    if(r.petugas)staffNames.add(r.petugas);
    if(selectedStaff&&r.petugas!==selectedStaff)return;
    if(!r.jam)missingTime++;
    if(r.suhu===null)missingValue++;
    rows.push({...r,statusSuhu:evaluateTemperature(r.suhu,r.ruangan,master.limits)});
  }
  if(tempMode_()==='PER_ROOM') {
    (selected?[selected]:master.rooms).forEach(room=>{
      let sh;try { sh=roomSheet_(ss,room); } catch(e) {warnings.push(room+': tab atau header tidak tersedia/sesuai.');unavailableRooms.push(room); return;}
      const n=sh.getLastRow()-1;
      if(n<=0) return;
      const hasNote=roomNote_(sh);
      const cells=sh.getRange(2,1,n,hasNote?6:5).getValues();
      cells.forEach(r=>{if(r.every(v=>v==='')) return;total++;accept(reading_(room,r[1],r[2],r[3],r[4],r[5]));});
    });
  } else {
    const {sh,c,cols}=centralSchema_(ss,false);
    const n=sh.getLastRow()-1;
    if(n>0) sh.getRange(2,1,n,cols).getValues().forEach(r=>{
      if(r.every(v=>v==='')) return;
      const raw=String(r[c.room]||'').trim();
      const room=master.rooms.find(x=>normRoom_(x)===normRoom_(raw))||raw;
      total++;
      const stamp=c.timestamp>=0&&r[c.timestamp]!==''?dateTimeParts_(r[c.timestamp]):null;
      const date=c.date>=0&&r[c.date]!==''?dateTimeParts_(r[c.date]):null;
      if(!room||(stamp&&!stamp[0])||(date&&!date[0])||(stamp&&date&&stamp[0]!==date[0])){invalid++;return;}
      const p=stamp||date||['',''];
      if(c.time>=0&&r[c.time]!==''){
        const clock=timeString_(r[c.time]);
        if(!clock||(p[1]&&p[1]!==clock)){p[1]='';}else p[1]=clock;
      }else if(stamp&&date&&date[1]&&stamp[1]&&date[1]!==stamp[1])p[1]='';
      accept(reading_(room,p[0],p[1],r[c.temp],c.staff>=0?r[c.staff]:'',c.note>=0?r[c.note]:''));
    });
  }
  rows.sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
  return {rows,total,invalid,missingTime,missingValue,warnings,unavailableRooms,staffNames:[...staffNames]};
}
function getAppData(query) {
  const actor=authorize_('suhu');
  try{
    const ss=spreadsheet_('suhu'), m=tempMaster_(ss), referencesOnly=query?.referenceOnly===true;
    const res=referencesOnly?{rows:[],warnings:[],invalid:0,missingTime:0,missingValue:0}:readTemps_(ss,m,{}), dashboard=Object.create(null);
    // Keep the legacy all-room response for old clients. New clients load only the selected history.
    if(!referencesOnly){
      const grouped=new Map();
      for(const r of res.rows){let items=grouped.get(r.ruangan);if(!items){items=[];grouped.set(r.ruangan,items);}if(items.length<15)items.push(r);}
      m.rooms.forEach(room=>dashboard[room]=(grouped.get(room)||[]).reverse());
    }
    const roomCapabilities=Object.create(null);
    for(const room of m.activeRooms){
      try{
        const note=tempMode_()==='PER_ROOM'?roomNote_(roomSheet_(ss,room)):centralSchema_(ss,true).c.note>=0;
        roomCapabilities[room]={writable:true,note};
      }catch{roomCapabilities[room]={writable:false,note:false};if(referencesOnly)res.warnings.push(room+': tab atau header tidak tersedia/sesuai.');}
    }
    return {success:true,ruangan:m.activeRooms,pencatat:recorderName_(actor),petugas:[recorderName_(actor)],limits:m.limits,dashboard,roomCapabilities,...(referencesOnly?{session:getSessionInfo()} : {}),warnings:res.warnings,invalid:res.invalid,missingTime:res.missingTime,missingValue:res.missingValue,mode:tempMode_(),timezone:tz_()};
  }catch(e){return fail_(e);}
}
function getSuhuData(query) {
  authorize_('suhu');
  try{
    const ss=spreadsheet_('suhu'),m=tempMaster_(ss,query?.recentOnly!==true&&query?.todayOnly!==true);
    if(query?.todayOnly===true){
      const current=new Date(),today=runtime.formatDate(current,'yyyy-MM-dd'),now=runtime.formatDate(current,'HH:mm');
      const r=readTemps_(ss,{...m,rooms:m.activeRooms},{from:today,to:today});
      const latest=new Map();
      for(const entry of r.rows)if(entry.jam&&entry.jam<=now&&entry.suhu!==null&&!latest.has(entry.ruangan))latest.set(entry.ruangan,entry);
      return {success:true,today,now,data:m.activeRooms.map(ruangan=>latest.get(ruangan)||{ruangan,tanggal:today,jam:'',suhu:null,petugas:'',statusSuhu:r.unavailableRooms.includes(ruangan)?'Data tidak tersedia':'Belum dicatat'}),warnings:r.warnings,invalid:r.invalid,missingTime:r.missingTime,missingValue:r.missingValue,timezone:tz_()};
    }
    const r=readTemps_(ss,m,query);
    if(query?.dashboard===true&&query?.deviationOnly===true)throw new Error('Data dashboard harus mencakup seluruh pengukuran sesuai filter.');
    if(query?.deviationOnly===true){
      r.rows=r.rows.filter(x=>x.statusSuhu==='Di bawah batas'||x.statusSuhu==='Di atas batas');
      r.missingTime=r.rows.filter(x=>!x.jam).length;r.missingValue=0;
    }
    if(query?.recentOnly===true)return {success:true,data:r.rows.slice(0,15),total:r.rows.length,warnings:r.warnings,invalid:r.invalid,missingTime:r.missingTime,missingValue:r.missingValue,timezone:tz_()};
    const rooms=[...new Set(m.rooms.concat(r.rows.map(v=>v.ruangan),query?.ruangan?[String(query.ruangan)]:[]))];
    const result={success:true,data:r.rows.slice(0,3000),ruangan:rooms,petugas:[...new Set(m.staff.concat(r.staffNames,query?.petugas?[String(query.petugas)]:[]))],limits:m.limits,rekapHarian:summarizeTemperature(r.rows,'day',m.limits),rekapBulanan:summarizeTemperature(r.rows,'month',m.limits),total:r.rows.length,truncated:r.rows.length>3000,warnings:r.warnings,invalid:r.invalid,missingTime:r.missingTime,missingValue:r.missingValue,timezone:tz_()};
    if(query?.dashboard===true){
      const current=new Date(),today=runtime.formatDate(current,'yyyy-MM-dd'),now=runtime.formatDate(current,'HH:mm');
      const scopedRooms=query.ruangan?rooms.filter(x=>x===String(query.ruangan).trim()):rooms;
      let heatmap;
      try{
        const active=m.activeRooms.filter(x=>scopedRooms.includes(x));
        heatmap=temperatureHeatmap(r.rows,schedulesFor(ss,active),{from:String(query.from||'').trim(),to:String(query.to||'').trim(),today,now,unavailable:r.unavailableRooms,invalid:r.invalid,staffFiltered:!!query.petugas});
      }catch(e){heatmap={available:false,reason:'Jadwal ruangan tidak dapat dibaca. Periksa konfigurasi admin.'};}
      result.dashboard={today,now,overview:temperatureOverview(r.rows,scopedRooms,m.limits,r.unavailableRooms),heatmap,partial:r.unavailableRooms.length>0||r.invalid>0};
    }
    return result;
  }catch(e){return fail_(e);}
}
// Identity comes only from the verified profile forwarded by the private write lock.
function recorderName_(actor,label='Petugas pencatat') {
  if(typeof actor.name!=='string')throw new Error(label+' tidak valid. Periksa nama akun.');
  return text_(actor.name,label,true,150);
}
function saveTemperatureRecord(data) {
  const actor=authorize_('suhu');
  try{
    if(!data||typeof data!=='object'||Array.isArray(data)) throw new Error('Data tidak valid.');
    const ss=spreadsheet_('suhu'),m=tempMaster_(ss);
    const room=text_(data.ruangan,'Ruangan',true,150),staff=recorderName_(actor),date=isoDate_(data.tanggal,'Tanggal pencatatan'),clock=timeString_(text_(data.jam,'Jam',true,8)),temp=num_(data.suhu,'Suhu',false);let note=text_(data.keterangan,'Keterangan',false,1000);
    if(!clock) throw new Error('Jam tidak valid.');
    const now=new Date(),today=runtime.formatDate(now,'yyyy-MM-dd'),currentClock=runtime.formatDate(now,'HH:mm');
    if(date>today||(date===today&&clock>currentClock))throw new Error('Tanggal atau jam pencatatan tidak boleh berada di masa depan (WITA).');
    if(!m.activeRooms.includes(room)) throw new Error('Ruangan tidak terdaftar.');
    // The private Durable Object serializes this fresh read, the decision and the commit.
    // Exact minute duplicates are never written, even when the value differs.
    if(tempMode_()==='PER_ROOM')roomSheet_(ss,room);
    else centralSchema_(ss,true);
    const prior=readTemps_(ss,m,{ruangan:room,from:date,to:date});
    if(prior.unavailableRooms.length)throw new Error('Header atau tab ruangan tidak tersedia.');
    const exact=prior.rows.find(x=>x.jam===clock);
    if(exact)return {success:false,duplicate:true,error:'Data sudah tercatat pada ruangan, tanggal dan jam yang sama.',existing:exact};
    const times=schedulesFor(ss,[room])[0].times;
    // Unscheduled readings before the first slot can still be recorded.
    const start=times.filter(t=>t<=clock).at(-1),end=times.find(t=>t>clock)||'24:00';
    const existing=start&&prior.rows.find(x=>x.suhu!==null&&x.jam>=start&&x.jam<end);
    if(existing){
      if(data.repeatOf!==existing.timestamp||typeof data.repeatReason!=='string'||!data.repeatReason.trim())
        return {success:false,repeatRequired:true,existing,error:'Data sudah tercatat pada periode jadwal ini. Konfirmasi pengukuran ulang dan isi alasan.'};
      const reason=text_(data.repeatReason,'Keterangan pengukuran ulang',true,500);
      note='Pengukuran ulang: '+reason+(note?' | '+note:'');
      if(note.length>1000)throw new Error('Keterangan terlalu panjang.');
    }
    if(tempMode_()==='PER_ROOM') {
      const sh=roomSheet_(ss,room);
      const hasNote=roomNote_(sh);
      if(note&&!hasNote) throw new Error('Kolom Keterangan (F) belum tersedia pada sheet ruangan.');
      const values=[0,date,clock,temp,staff];if(hasNote) values.push(note);
      appendRecord_(sh,values);
    } else {
      const {sh,c,cols}=centralSchema_(ss,true);
      if(note&&c.note<0) throw new Error('Kolom Keterangan belum tersedia.');
      withLock_(()=>{
        const row=new Array(cols).fill('');
        if(c.no>=0) {
          const last=sh.getLastRow(), prior=last>1?Number(sh.getRange(last,c.no+1).getValue()):0;
          row[c.no]=Math.max(last-1,Number.isFinite(prior)?prior:0)+1;
        }
        if(c.timestamp>=0) row[c.timestamp]=date+' '+clock;
        if(c.date>=0) row[c.date]=date;
        if(c.time>=0) row[c.time]=clock;
        row[c.room]=room;row[c.temp]=temp;row[c.staff]=staff;if(c.note>=0)row[c.note]=note;
        sh.appendRow(row.map(safeCell_));/* staged write; commit at request boundary */
      });
    }
    recordEvent_('suhu_simpan',actor);
    return {success:true,message:'Data pencatatan suhu berhasil disimpan.',data:{ruangan:room,tanggal:date,jam:clock,suhu:temp,petugas:staff,keterangan:note,statusSuhu:evaluateTemperature(temp,room,m.limits)}};
  }catch(e){return fail_(e);}
}


function getDashboardData(arg={}) {
  const a=authorize_();
  const period=arg?.period??'all';if(!['all','day','month','year'].includes(period))throw new AppError('Periode tidak valid.');
  const current=new Date(),today=runtime.formatDate(current,'yyyy-MM-dd'),now=runtime.formatDate(current,'HH:mm');
  const prefix=today.slice(0,period==='day'?10:period==='month'?7:period==='year'?4:0);
  const inPeriod=d=>d&&d<=today&&d.startsWith(prefix);
  const result={success:true,period,today,totalDewasa:null,totalAsuhanGizi:null,totalSuhu:null,suhuRecords:[],warnings:[]};
  if(a.asuhan) try {
    const ss=spreadsheet_('asuhan'),sh=ss.getSheetByName('Input_Dewasa');
    let count=0;
    if(sh){
      requireSheet_(ss,'Input_Dewasa',20);
      const n=sh.getLastRow()-1;
      if(n>0){
        // Only count names/assessment dates; no allocation/sort of patient details.
        const names=sh.getRange(2,3,n,1).getValues(),dates=period==='all'?null:sh.getRange(2,8,n,1).getValues();
        for(let i=0;i<n;i++)if(names[i][0]&&(!dates||inPeriod(dateString_(dates[i][0]))))count++;
      }
    }
    result.totalDewasa=count;
    result.totalAsuhanGizi=result.totalDewasa;
  }catch(e){result.totalDewasa=result.totalAsuhanGizi=null;result.warnings.push('Ringkasan asuhan: '+err_(e));}
  if(a.suhu) try {
    const ss=spreadsheet_('suhu'), m=tempMaster_(ss),r=readTemps_(ss,m,{});
    result.totalSuhu=r.rows.filter(x=>inPeriod(x.tanggal)).length;result.suhuRecords=r.rows.slice(0,10);
    result.outside=r.unavailableRooms.length?null:r.rows.filter(x=>inPeriod(x.tanggal)&&['Di bawah batas','Di atas batas'].includes(x.statusSuhu)).length;
    result.schedule=scheduleStatus(schedulesFor(ss,m.activeRooms),r.rows,today,now,r.unavailableRooms);
    result.warnings=result.warnings.concat(r.warnings);
    if(r.invalid)result.warnings.push(r.invalid+' baris suhu memiliki tanggal/ruangan yang tidak dapat dibaca.');
    if(r.missingTime)result.warnings.push(r.missingTime+' catatan suhu tanpa jam valid; tidak dihitung sebagai pemenuhan jadwal.');
    if(r.missingValue)result.warnings.push(r.missingValue+' catatan suhu tanpa nilai valid; tidak dihitung dalam statistik nilai atau pemenuhan jadwal.');
  }catch(e){result.warnings.push('Ringkasan suhu: '+err_(e));}
  return result;
}

// Diagnostik baca-saja untuk administrator. Tidak mengirimkan ID atau isi data pasien.
function getConfigurationStatus() {
  const a=authorize_();
  if(!a.admin) throw new Error('Akses ditolak. Hanya administrator.');
  const checks=[];
  function check(label,fn){try{const detail=fn();checks.push({label:label,ok:true,detail:detail||'Tersedia'});}catch(e){checks.push({label:label,ok:false,detail:err_(e)});}}
  if(a.asuhan){
  check('Database asuhan',()=>{spreadsheet_('asuhan');return 'Dapat diakses';});
  check('Daftar ruangan asuhan',()=>{const n=getDaftarRuangan().length;if(!n)throw new Error('Data daftar ruangan kosong.');return n+' entri';});
  check('Pencatat asuhan',()=>{recorderName_(a,'Nutrisionis');return 'Nama mengikuti profil akun login; master nutrisionis lama bukan syarat penyimpanan.';});
  check('Konfigurasi antropometri',()=>{const r=adminList(spreadsheet_('asuhan'),a);return r.methods.length+' metode terdaftar; '+r.methods.filter(m=>m.active!==null).length+' aktif';});
  check('Input_Dewasa',()=>{const ss=spreadsheet_('asuhan');if(!ss.getSheetByName('Input_Dewasa'))return 'Belum ada; akan dibuat saat penyimpanan dewasa pertama.';requireSheet_(ss,'Input_Dewasa',20);return 'Header dan jumlah kolom minimum tersedia.';});
  }
  if(a.suhu){
  check('Database suhu',()=>{spreadsheet_('suhu');return 'Dapat diakses';});
  check('Daftar master suhu',()=>{const m=tempMaster_(spreadsheet_('suhu'));if(!m.rooms.length)throw new Error('Data ruangan kosong.');return m.rooms.length+' ruangan / alat; pencatat mengikuti akun login';});
  check('Format penyimpanan suhu',()=>{const ss=spreadsheet_('suhu'),m=tempMaster_(ss),mode=tempMode_();if(mode==='CENTRAL'){centralSchema_(ss,true);}else m.rooms.forEach(r=>roomSheet_(ss,r));return mode+' – struktur minimum tersedia';});
  }
  return {success:true,checks:checks,timezone:tz_(),checkedAt:new Date().toISOString()};
}


function adminModule_(arg){
  const a=authorize_(),module=arg?.module;
  if(a.admin!==true||!['asuhan','suhu'].includes(module)||a[module]!==true)throw new Error('Akses ditolak.');
  return {a,module,book:spreadsheet_(module),skip:module==='asuhan'||prop_('TEMP_MASTER_HAS_HEADER','false').toLowerCase()==='true'};
}
function getMasterAdmin(arg){try{const {a,module,book,skip}=adminModule_(arg);return masterInfo(book,a,module,skip);}catch(e){return fail_(e);}}
function renameReferenceCount_(book,module,type,name){
 let count=0;
 if(module==='asuhan'){
   if(!book.getSheetByName('Input_Dewasa'))return 0;
   const sh=requireSheet_(book,'Input_Dewasa',20),n=sh.getLastRow()-1;
   if(n>0)count=sh.getRange(2,type==='room'?2:20,n,1).getDisplayValues().filter(x=>normRoom_(x[0])===normRoom_(name)).length;
 }else if(tempMode_()==='PER_ROOM'){
   const m=tempMaster_(book);
   for(const room of (type==='room'?[name]:m.rooms)){
     const sh=roomSheet_(book,room),n=sh.getLastRow()-1;if(n<=0)continue;
     if(type==='room')count+=sh.getRange(2,1,n,Math.min(6,sh.getLastColumn())).getDisplayValues().filter(r=>r.some(v=>v!=='')).length;
     else count+=sh.getRange(2,5,n,1).getDisplayValues().filter(r=>normRoom_(r[0])===normRoom_(name)).length;
   }
 }else{
   const {sh,c}=centralSchema_(book,true),n=sh.getLastRow()-1,col=type==='room'?c.room:c.staff;
   if(n>0)count=sh.getRange(2,col+1,n,1).getDisplayValues().filter(r=>normRoom_(r[0])===normRoom_(name)).length;
 }
 return count;
}
function previewMasterRename(arg){try{const {a,module,book,skip}=adminModule_(arg),mode=module==='suhu'?tempMode_():'';const names=previewRename(book,a,arg,skip,mode);return {success:true,references:renameReferenceCount_(book,module,arg.type,names.old),...names};}catch(e){return fail_(e);}}
function renameMasterAdmin(arg){try{const {a,module,book,skip}=adminModule_(arg),mode=module==='suhu'?tempMode_():'';const names=previewRename(book,a,arg,skip,mode);if(arg.backupConfirmed!==true||!Number.isSafeInteger(arg.expectedReferences)||arg.expectedReferences!==renameReferenceCount_(book,module,arg.type,names.old))throw new Error('Data referensi berubah atau backup belum dikonfirmasi. Periksa ulang sebelum mengganti nama.');const r=renameMaster(book,a,arg,skip,mode);recordEvent_('master_'+arg.type+'_rename',a);return r;}catch(e){return fail_(e);}}
function setMasterAdmin(arg){try{const {a,module,book,skip}=adminModule_(arg);const r=updateMaster(book,a,arg,skip,module==='suhu'?tempMode_():'');recordEvent_('master_'+arg.type+'_'+arg.action,a);return r;}catch(e){return fail_(e);}}
function setTemperatureSchedule(arg){try{const {a,book,skip}=adminModule_({...arg,module:'suhu'});const r=updateSchedule(book,a,arg,skip);recordEvent_('jadwal_suhu_update',a);return r;}catch(e){return fail_(e);}}
function setTemperatureLimit(arg){try{const {a,book,skip}=adminModule_({...arg,module:'suhu'});const r=updateLimit(book,a,arg,skip);recordEvent_('batas_suhu_update',a);return r;}catch(e){return fail_(e);}}
// Anthro validation errors are AppError messages composed from bounded, validated identifiers.
function anthroSafe_(fn){try{return fn();}catch(e){if(e instanceof AppError)return {success:false,error:e.message,message:e.message};return fail_(e);}}
function getAnthroFormulaCatalog(){return anthroSafe_(()=>formulaCatalog(spreadsheet_('asuhan'),authorize_('asuhan')));}
function getAnthroFormulaDetail(arg){return anthroSafe_(()=>formulaDetail(spreadsheet_('asuhan'),authorize_('asuhan'),arg));}
function getAnthroCatalog(){return anthroSafe_(()=>catalog(spreadsheet_('asuhan'),authorize_('asuhan')));}
function getAnthroSimulationCatalog(){return anthroSafe_(()=>simulationCatalog(spreadsheet_('asuhan'),authorize_('asuhan')));}
function runAnthroSimulationCase(arg){return anthroSafe_(()=>runSimulationCase(spreadsheet_('asuhan'),authorize_('asuhan'),arg));}
function runAnthroSimulationInput(arg){return anthroSafe_(()=>runSimulationInput(spreadsheet_('asuhan'),authorize_('asuhan'),arg));}
function calculateAnthro(arg){return anthroSafe_(()=>calculateActive(spreadsheet_('asuhan'),authorize_('asuhan'),arg));}
function getAnthroAdmin(){return anthroSafe_(()=>adminList(spreadsheet_('asuhan'),authorize_('asuhan')));}
function getAnthroVersion(arg){return anthroSafe_(()=>adminVersion(spreadsheet_('asuhan'),authorize_('asuhan'),arg));}
function previewAnthroImport(arg){return anthroSafe_(()=>previewImport(spreadsheet_('asuhan'),authorize_('asuhan'),arg));}
function importAnthroDrafts(arg){return anthroSafe_(()=>{const a=authorize_('asuhan'),r=importDrafts(spreadsheet_('asuhan'),a,arg);recordEvent_('antropometri_impor_draf',a);return r;});}
function simulateAnthro(arg){return anthroSafe_(()=>simulateDraft(authorize_('asuhan'),arg));}
function saveAnthroDraft(arg){return anthroSafe_(()=>{const a=authorize_('asuhan'),r=saveDraft(spreadsheet_('asuhan'),a,arg);recordEvent_('antropometri_draf',a);return r;});}
function previewAnthroPublication(){return anthroSafe_(()=>previewPublication(spreadsheet_('asuhan'),authorize_('asuhan')));}
function publishAnthroBatch(arg){return anthroSafe_(()=>{const a=authorize_('asuhan'),r=publishBatch(spreadsheet_('asuhan'),a,arg);recordEvent_('antropometri_publikasi_massal',a);return r;});}
function publishAnthro(arg){return anthroSafe_(()=>{const a=authorize_('asuhan'),r=publishVersion(spreadsheet_('asuhan'),a,arg);recordEvent_('antropometri_publikasi',a);return r;});}
function deactivateAnthro(arg){return anthroSafe_(()=>{const a=authorize_('asuhan'),r=deactivateVersion(spreadsheet_('asuhan'),a,arg);recordEvent_('antropometri_nonaktif',a);return r;});}
function getAuditHistory(arg){try{const {a,module,book}=adminModule_(arg);return readAudit(book,a,module);}catch(e){return fail_(e);}}

// ================================================================
// PROVIDER DATA KAMUS eNCPT 2023 UNTUK AUTOCOMPLETE
// ================================================================
function getDaftarNCPT() {
  authorize_("asuhan");
  return PES_CATALOG;
}

function getAdultReferences() {
  const actor=authorize_('asuhan'),pencatat=recorderName_(actor,'Nutrisionis');
  return {success:true,ruangan:getDaftarRuangan(),pencatat,nutrisionis:[pencatat],ncpt:getDaftarNCPT(),pes:getDaftarReferensiPESDewasa(),session:getSessionInfo()};
}
function getSessionInfo() {
  const a = authorize_(),current=new Date();
  return {name:a.name, asuhan:a.asuhan, suhu:a.suhu, admin:a.admin,...(a.readOnlyAsuhan?{readOnlyAsuhan:true}:{}),...(a.readOnlySuhu?{readOnlySuhu:true}:{}), today:runtime.formatDate(current,'yyyy-MM-dd'), now:runtime.formatDate(current,'HH:mm'), timezone:tz_()};
}

return Object.freeze({getSessionInfo,getAdultReferences,getDashboardData,getConfigurationStatus,getDaftarRuangan,getDaftarNutrisionis,getDaftarNCPT,getDaftarReferensiPESDewasa,cariPasienDewasaByRM,hitungGiziDewasa,previewGiziDewasa,getRiwayatDewasa,getAppData,getSuhuData,saveTemperatureRecord,getMasterAdmin,setMasterAdmin,previewMasterRename,renameMasterAdmin,setTemperatureLimit,setTemperatureSchedule,getAuditHistory,getAnthroCatalog,getAnthroFormulaCatalog,getAnthroFormulaDetail,getAnthroSimulationCatalog,runAnthroSimulationCase,runAnthroSimulationInput,calculateAnthro,getAnthroAdmin,getAnthroVersion,previewAnthroImport,importAnthroDrafts,simulateAnthro,saveAnthroDraft,previewAnthroPublication,publishAnthroBatch,publishAnthro,deactivateAnthro});
}
