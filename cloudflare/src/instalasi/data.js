import {readDiagnosisHistory,learnDiagnosisHistory,diagnosisHistoryEnabled,diagnosisHistoryRequested} from './diagnosis-history.js';
import {ADIME_REKAP_NAMES} from './adime-rekap.js';
import {CHILD_SHEET,isPediatricRpc,pediatricAdimeEnabled,pediatricRpcEnabled} from '../pediatric-adime.js';
import {AppError} from './errors.js';
import {SnapshotBook} from './sheets.js';
import {GoogleSheetsClient} from './google.js';
import {createCore} from './core.js';
import {ANTHRO_SHEET} from './anthropometry.js';
import {MASTER_CONFIG,TEMP_CONFIG,SCHEDULE_CONFIG,AUDIT_SHEET,appendAudit} from './management.js';

export const API=Object.freeze({
 syncRekapADIME:{role:'admin',module:'asuhan',args:1,write:true},
 previewAsuhanPediatrik:{role:'asuhan',args:1},saveAsuhanPediatrik:{role:'asuhan',args:1,write:true},getRiwayatTerpadu:{role:'asuhan',args:0},cariPasienTerpaduByRM:{role:'asuhan',args:1},
 getSessionInfo:{role:'any',args:0},getDashboardData:{role:'any',args:1,optional:true},getConfigurationStatus:{role:'admin',args:0},
 getDiagnosisHistoryD1:{role:'asuhan',module:'asuhan',args:1},getAdultReferences:{role:'asuhan',args:0},getDaftarRuangan:{role:'asuhan',args:0},getDaftarNutrisionis:{role:'asuhan',args:0},getDaftarNCPT:{role:'asuhan',args:0},getDaftarReferensiPESDewasa:{role:'asuhan',args:0},
 cariPasienDewasaByRM:{role:'asuhan',args:1},
 previewGiziDewasa:{role:'asuhan',args:1},hitungGiziDewasa:{role:'asuhan',args:1,write:true},getRiwayatDewasa:{role:'asuhan',args:0},
 getAppData:{role:'suhu',args:1,optional:true},getSuhuData:{role:'suhu',args:1,optional:true},saveTemperatureRecord:{role:'suhu',args:1,write:true},
 getMasterAdmin:{role:'admin',args:1,moduleArg:true},previewMasterRename:{role:'admin',args:1,moduleArg:true},renameMasterAdmin:{role:'admin',args:1,moduleArg:true,write:true},setMasterAdmin:{role:'admin',args:1,moduleArg:true,write:true},setTemperatureSchedule:{role:'admin',args:1,module:'suhu',write:true},setTemperatureLimit:{role:'admin',args:1,module:'suhu',write:true},getAuditHistory:{role:'admin',args:1,moduleArg:true},
 getAnthroCatalog:{role:'asuhan',args:0},getAnthroFormulaCatalog:{role:'asuhan',module:'asuhan',args:0},getAnthroFormulaDetail:{role:'asuhan',module:'asuhan',args:1},getAnthroSimulationCatalog:{role:'asuhan',args:0},runAnthroSimulationCase:{role:'asuhan',args:1},runAnthroSimulationInput:{role:'asuhan',module:'asuhan',args:1},calculateAnthro:{role:'asuhan',args:1},getAnthroAdmin:{role:'admin',module:'asuhan',args:0},previewAnthroImport:{role:'admin',module:'asuhan',args:1},importAnthroDrafts:{role:'admin',module:'asuhan',args:1,write:true},getAnthroVersion:{role:'admin',module:'asuhan',args:1},simulateAnthro:{role:'admin',module:'asuhan',args:1},saveAnthroDraft:{role:'admin',module:'asuhan',args:1,write:true},previewAnthroPublication:{role:'admin',module:'asuhan',args:0},publishAnthroBatch:{role:'admin',module:'asuhan',args:1,write:true},publishAnthro:{role:'admin',module:'asuhan',args:1,write:true},deactivateAnthro:{role:'admin',module:'asuhan',args:1,write:true}
});
export function authorizeMethod(method,args,actor){
  if(!Object.hasOwn(API,method))throw new AppError('Fungsi tidak ditemukan.',404);
  const spec=API[method];
  if(!actor?.uid||(actor.asuhan!==true&&actor.suhu!==true)|| (spec.role!=='any'&&actor[spec.role]!==true))throw new AppError('Akses ditolak.',403);
  if(!Array.isArray(args)||args.length>spec.args||(!spec.optional&&args.length!==spec.args))throw new AppError('Parameter tidak valid.');
  const module=spec.moduleArg?args[0]?.module:spec.module;
  if((spec.moduleArg||spec.module)&&(!['asuhan','suhu'].includes(module)||actor[module]!==true))throw new AppError('Akses ditolak. Hak modul diperlukan.',403);
  if(spec.write&&((module==='asuhan'||spec.role==='asuhan')&&actor.readOnlyAsuhan===true||(module==='suhu'||spec.role==='suhu')&&actor.readOnlySuhu===true))throw new AppError('Akses ditolak. Akun hanya dapat membaca modul ini.',403);
  return spec;
}
const masters=['Ruangan','Nama_Nutrisionis'];
const adult='Input_Dewasa';
const tempMaster=['List_Ruangan'];
const norm=s=>String(s).trim().replace(/\s+/g,' ').toLowerCase();
function config(env,name,fallback=''){return String(env[name]??fallback).trim();}
function validateTimezone(tz){
  try{return new Intl.DateTimeFormat('en-US',{timeZone:tz}).resolvedOptions().timeZone;}catch{throw new AppError('Konfigurasi zona waktu tidak valid.',503);}
}
export function formatDate(date,tz,format){
  if(!(date instanceof Date)||isNaN(date.getTime()))return '';
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]));
  return format==='HH:mm'?parts.hour+':'+parts.minute:parts.year+'-'+parts.month+'-'+parts.day;
}
function asuhanNames(method,arg,env){
  switch(method){
   case 'getAdultReferences':return ['Ruangan',MASTER_CONFIG];
   case 'getDaftarRuangan':return ['Ruangan',MASTER_CONFIG];
   case 'getDaftarNutrisionis':return ['Nama_Nutrisionis',MASTER_CONFIG];

   case 'syncRekapADIME':return [adult,CHILD_SHEET,...ADIME_REKAP_NAMES];
   case 'getRiwayatTerpadu':case 'cariPasienTerpaduByRM':return [adult,CHILD_SHEET];
   case 'previewAsuhanPediatrik':return ['Ruangan',MASTER_CONFIG];
   case 'saveAsuhanPediatrik':return ['Ruangan',adult,CHILD_SHEET,MASTER_CONFIG];
   case 'getRiwayatDewasa':case 'cariPasienDewasaByRM':return [adult];
   case 'getDaftarReferensiPESDewasa':return config(env,'PES_FROM_HISTORY','true').toLowerCase()==='true'?[adult]:null;

   case 'previewGiziDewasa':return ['Ruangan',MASTER_CONFIG];
   case 'hitungGiziDewasa':return ['Ruangan',adult,MASTER_CONFIG];
   case 'getMasterAdmin':return arg?.module==='asuhan'?[...masters,MASTER_CONFIG]:null;
   case 'setMasterAdmin':return arg?.module==='asuhan'?[...masters,MASTER_CONFIG]:null;
   case 'previewMasterRename':case 'renameMasterAdmin':return arg?.module==='asuhan'?[...masters,adult,MASTER_CONFIG]:null;
   case 'getAuditHistory':return arg?.module==='asuhan'?[AUDIT_SHEET]:null;
   case 'previewAnthroImport':case 'importAnthroDrafts':case 'getAnthroCatalog':case 'getAnthroFormulaCatalog':case 'getAnthroFormulaDetail':case 'getAnthroSimulationCatalog':case 'runAnthroSimulationCase':case 'runAnthroSimulationInput':case 'calculateAnthro':case 'getAnthroAdmin':case 'getAnthroVersion':case 'saveAnthroDraft':case 'previewAnthroPublication':case 'publishAnthroBatch':case 'publishAnthro':case 'deactivateAnthro':return [ANTHRO_SHEET];
   case 'getDashboardData':return [adult];
   case 'getConfigurationStatus':return ['Ruangan',adult,MASTER_CONFIG,ANTHRO_SHEET];
   default:return null;
  }
}
async function bookFor(client,env,module,write,tz){
  const id=config(env,module==='suhu'?'TEMP_SPREADSHEET_ID':'ASUHAN_SPREADSHEET_ID');
  if(!id)throw new AppError('Konfigurasi database '+module+' belum tersedia.',503);
  if(id===config(env,module==='suhu'?'ASUHAN_SPREADSHEET_ID':'TEMP_SPREADSHEET_ID'))throw new AppError('Konfigurasi database asuhan dan suhu harus menggunakan spreadsheet yang berbeda.',503);
  if(id===config(env,'FORBIDDEN_SHEET_ID'))throw new AppError('Database modul Instalasi harus dipisahkan dari database Status Gizi.',503);
  const metadata=await client.metadata(id);
  const book=new SnapshotBook(id,metadata,write);
  if(!book.timezone||validateTimezone(book.timezone)!==validateTimezone(tz))throw new AppError('Konfigurasi zona waktu spreadsheet '+module+' harus sesuai dengan INSTALASI_TIMEZONE.',503);
  return book;
}
async function loadSuhu(client,env,book,method,arg){
  if(method==='getAuditHistory'){await book.load(client,[AUDIT_SHEET]);return;}
  const adminOnly=['getMasterAdmin','setMasterAdmin','setTemperatureSchedule','setTemperatureLimit'].includes(method);
  // Legacy staff master is for historical filters and master administration only.
  const legacy=(method==='getSuhuData'&&arg?.recentOnly!==true&&arg?.todayOnly!==true)||['getMasterAdmin','setMasterAdmin','previewMasterRename','renameMasterAdmin'].includes(method);
  await book.load(client,[...tempMaster,...(legacy?['Pencatat_Suhu']:[]),MASTER_CONFIG,TEMP_CONFIG,...(['getDashboardData','getMasterAdmin','setTemperatureSchedule','renameMasterAdmin','saveTemperatureRecord'].includes(method)||(method==='getSuhuData'&&arg?.dashboard===true)?[SCHEDULE_CONFIG]:[])]);
  if(API[method]?.write)await book.load(client,[AUDIT_SHEET],{headerOnly:true});
  if(adminOnly)return;
  const mode=config(env,'TEMP_STORAGE_MODE','PER_ROOM').toUpperCase();
  const referencesOnly=(method==='getAppData'&&arg?.referenceOnly===true)||method==='getConfigurationStatus';
  if(mode==='CENTRAL'){await book.load(client,['Pencatatan_Suhu'],referencesOnly?{headerRow:true}:undefined);return;}
  if(mode!=='PER_ROOM')throw new AppError('Mode penyimpanan suhu tidak valid.');
  const master=book.getSheetByName('List_Ruangan');
  if(!master||master.getLastRow()<1)return; // The core supplies master validation/error.
  const skip=config(env,'TEMP_MASTER_HAS_HEADER','false').toLowerCase()==='true';
  const start=skip?2:1;if(master.getLastRow()<start)return;
  const rooms=master.getRange(start,1,master.getLastRow()-start+1,1).getDisplayValues().map(r=>r[0].trim()).filter(Boolean);
  const selected=(method==='saveTemperatureRecord'||method==='getSuhuData')&&typeof arg?.ruangan==='string'&&arg.ruangan.trim()!==''?arg.ruangan.trim():null;
  const allowed=(selected?rooms.filter(r=>r===selected):rooms).map(norm).filter(x=>!['list_ruangan','pencatat_suhu','pencatatan_suhu'].includes(x)&&!/^si_papi_/.test(x));
  const names=book.getSheets().filter(s=>allowed.includes(norm(s.getName()))).map(s=>s.getName());
  await book.load(client,names,referencesOnly?{headerRow:true}:undefined);
}
export async function executeRpc(method,args,actor,env,{client,write=false,logger=console}={}){
  if(isPediatricRpc(method)&&!pediatricRpcEnabled(env,method))throw new AppError('Fungsi tidak ditemukan.',404);
  const spec=authorizeMethod(method,args,actor);
  if(method==='getAppData'&&args.length&&(!args[0]||typeof args[0]!=='object'||Array.isArray(args[0])||Object.keys(args[0]).length!==1||args[0].referenceOnly!==true))throw new AppError('Parameter tidak valid.');
  if(method==='getSuhuData'&&args[0]?.todayOnly===true&&Object.keys(args[0]).some(k=>k!=='todayOnly'))throw new AppError('Parameter ringkasan harian tidak valid.');
  if(method==='getSuhuData'&&args[0]?.recentOnly===true&&(!args[0].ruangan||args[0].dashboard===true||args[0].deviationOnly===true||args[0].from||args[0].to||args[0].petugas))throw new AppError('Parameter riwayat terakhir tidak valid.');
  if(Boolean(spec.write)!==write)throw new AppError('Jalur operasi tulis tidak valid.',403);
  if(method==='getDiagnosisHistoryD1')return readDiagnosisHistory(args[0],actor,env);
  const tz=config(env,'APP_TIMEZONE','Asia/Makassar');validateTimezone(tz);
  const clientInstance=client||new GoogleSheetsClient(env);
  const books=new Map(),failures=new Map(),events=[];
  const combined=method==='getDashboardData'||method==='getConfigurationStatus';
  const asuhan=actor.asuhan?asuhanNames(method,args[0],env):null;
  const suhu=actor.suhu&&(combined||['getAppData','getSuhuData','saveTemperatureRecord','setTemperatureSchedule','setTemperatureLimit'].includes(method)||(['getMasterAdmin','setMasterAdmin','getAuditHistory','previewMasterRename','renameMasterAdmin'].includes(method)&&args[0]?.module==='suhu'));
  const stage=async(module,fn)=>{
    let phase='metadata atau zona waktu';
    try{const book=await bookFor(clientInstance,env,module,write,tz);phase='pembacaan tab';await fn(book);books.set(module,book);}
    catch(e){
      const safe=e instanceof AppError?e:new AppError('Database '+module+': '+phase+' gagal ['+(e instanceof TypeError?'TYPE':'RUNTIME')+'].',503);
      if(combined)failures.set(module,safe);else throw safe;
    }
  };
  // Read only the sheets needed for the permitted endpoint and selected module.
  if(asuhan)await stage('asuhan',async book=>{await book.load(clientInstance,asuhan,method==='getDaftarReferensiPESDewasa'?{diagnosisOnly:true,interventionHistory:true,interventionOnly:diagnosisHistoryRequested(env)}:undefined);if(method==='getAdultReferences'&&config(env,'PES_FROM_HISTORY','true').toLowerCase()==='true'){try{await book.load(clientInstance,[adult],{diagnosisOnly:true,interventionHistory:true,interventionOnly:diagnosisHistoryRequested(env)});}catch{/* Optional suggestions remain unavailable; master references still load. */}}if(write)await book.load(clientInstance,[AUDIT_SHEET],{headerOnly:true});});
  if(suhu)await stage('suhu',book=>loadSuhu(clientInstance,env,book,method,args[0]));
  const runtime={
    actor,timezone:tz,prop:(name,fallback)=>name==='PES_PRIVATE_ONLY'?(diagnosisHistoryRequested(env)?'true':'false'):config(env,name,fallback),
    spreadsheet(module){if(failures.has(module))throw failures.get(module);const book=books.get(module);if(!book)throw new AppError('Konfigurasi snapshot database belum tersedia.',503);return book;},
    formatDate:(date,fmt)=>formatDate(date,tz,fmt),
    assertWrite(){if(!write)throw new AppError('Operasi tulis tidak diizinkan.',403);},
    recordEvent:(action,a)=>events.push({action,uid:a.uid,username:a.username,at:new Date().toISOString()})
  };
  const core=createCore(runtime);
  const result=core[method](...args);
  if(write&&result?.success===true){
    const changed=[...books.values()].filter(b=>b.pending.length>0);
    if(method==='syncRekapADIME'&&result.noop===true&&changed.length===0&&events.length===0)return result;
    if(changed.length!==1)throw new AppError('Penyimpanan tidak dapat dikonfirmasi. Periksa riwayat sebelum mencoba kembali.',502);
    if(events.length!==1)throw new AppError('Penyimpanan tidak dapat dikonfirmasi. Aksi audit belum tersedia.',503);
    appendAudit(changed[0],actor,events[0].action);
    try{await changed[0].commit(clientInstance);}
    catch(e){if(e instanceof AppError&&e.status===503)throw e;throw new AppError('Penyimpanan tidak dapat dikonfirmasi. Periksa riwayat sebelum mencoba kembali.',502);}
    for(const event of events)logger.info?.(JSON.stringify(event));
    // Auxiliary D1 learning occurs strictly after the canonical Sheets commit.
    // Failure is reported independently and must never invite a duplicate save.
    if(diagnosisHistoryEnabled(env)&&['hitungGiziDewasa','saveAsuhanPediatrik'].includes(method)){
      let state='unavailable';
      try{state=await learnDiagnosisHistory(method,result,actor,env)||'unavailable';}
      catch{/* No diagnosis or patient data in logs. */}
      if(state==='unavailable')logger.warn?.('Diagnosis suggestion history could not be updated; assessment committed.');
      return {...result,diagnosisHistory:state};
    }
  }
  return result;
}
