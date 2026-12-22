import {Problem} from './errors.js';
import {stagingIdentity,productionIdentity} from './release-identity.js';
import {sheetsTransport} from './google.js';
import {GoogleSheetsClient} from './instalasi/google.js';
import {HDR_PASIEN,HDR_UKUR} from './schema.js';

const modules=Object.freeze({
 app2:{access:'accessApp2',readonly:'readOnlyApp2',id:'SIPAPI_SHEET_ID',credential:'GOOGLE_SHEETS_CREDENTIALS_V2'},
 asuhan:{access:'accessAsuhan',readonly:'readOnlyAsuhan',id:'INSTALASI_ASUHAN_SHEET_ID',credential:'INSTALASI_GOOGLE_CREDENTIALS'},
 suhu:{access:'accessSuhu',readonly:'readOnlySuhu',id:'INSTALASI_SUHU_SHEET_ID',credential:'INSTALASI_GOOGLE_CREDENTIALS'}
});
export const databaseInspectionEnabled=env=>stagingIdentity(env)||productionIdentity(env)&&(env.DATABASE_INSPECTION_ENABLED===undefined||env.DATABASE_INSPECTION_ENABLED==='true');
export const canInspectDatabase=a=>a?.databaseInspection===true&&a?.admin===true&&((a.app2===true&&!a.readOnlyApp2)||(a.asuhan===true&&!a.readOnlyAsuhan)||(a.suhu===true&&!a.readOnlySuhu));
function emailFor(env,spec){
 let c;try{c=JSON.parse(env[spec.credential]);}catch{throw new Problem(503,'Kredensial database belum siap.');}
 if(c?.type!=='service_account'||c.project_id!==env.FIREBASE_PROJECT_ID||typeof c.client_email!=='string'||!c.client_email.endsWith('@'+env.FIREBASE_PROJECT_ID+'.iam.gserviceaccount.com')||!/^[-a-z0-9]+@[-a-z0-9.]+$/.test(c.client_email))throw new Problem(503,'Identitas service account belum terverifikasi.');
 return c.client_email;
}
export function parseSpreadsheetLink(value){
 if(typeof value!=='string'||value.length>500)throw new Problem(400,'Link spreadsheet tidak valid.');
 const m=/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,200})(?:\/edit(?:[?#][^\s]*)?)?$/.exec(value.trim());
 if(!m)throw new Problem(400,'Gunakan link Google Sheets yang sah (docs.google.com/spreadsheets/d/...).');
 return m[1];
}
async function metadata(env,kind,id){
 if(kind==='app2')return sheetsTransport({...env,SIPAPI_SHEET_ID:id})('?fields=properties(timeZone),sheets(properties(sheetId,title,sheetType,gridProperties(rowCount,columnCount)))');
 return new GoogleSheetsClient({GOOGLE_SERVICE_ACCOUNT_JSON:env.INSTALASI_GOOGLE_CREDENTIALS}).metadata(id);
}
export async function inspectDatabase(env,who,body,{read=metadata}={}){
 const p=who?.p;
 if(!databaseInspectionEnabled(env))throw new Problem(404,'Fitur inspeksi tidak tersedia.');
 if(p?.active!==true||p.role!=='admin')throw new Problem(403,'Hanya administrator aktif.');
 const module=body?.module;
 if(typeof module!=='string'||!Object.hasOwn(modules,module))throw new Problem(400,'Modul tidak dikenal.');
 const spec=modules[module];if(p[spec.access]!==true||p[spec.readonly]===true)throw new Problem(403,'Izin modul tidak diberikan.');
 if(!['status','check'].includes(body.action))throw new Problem(400,'Hanya status dan pemeriksaan metadata tersedia.');
 const email=emailFor(env,spec),active=env[spec.id];
 const schema=module==='app2'?{Pasien:HDR_PASIEN,Pengukuran:HDR_UKUR}:null;
 const production=productionIdentity(env);
 const status={environment:production?'production':'staging',serviceAccount:email,configured:typeof active==='string'&&/^[\w-]{20,200}$/.test(active),activeSuffix:typeof active==='string'?active.slice(-6):null,schema,activationAvailable:false};
 if(body.action==='status')return status;
 if(production&&!status.configured)throw new Problem(503,'Database aktif belum dikonfigurasi.');
 const id=production?(body.link===undefined?active:parseSpreadsheetLink(body.link)):parseSpreadsheetLink(body.link);
 if(production&&id!==active)throw new Problem(403,'Produksi hanya mengizinkan metadata database aktif.');
 if(Object.values(modules).some(s=>s.id!==spec.id&&env[s.id]===id))throw new Problem(409,'Link sama dengan database aktif modul lain.');
 let result;try{result=await read(env,module,id);}catch{throw new Problem(503,'Metadata spreadsheet tidak dapat dibaca. Periksa akses service account.');}
 if(!Array.isArray(result?.sheets))throw new Problem(502,'Metadata spreadsheet tidak valid.');
 // Metadata only: never return cell values, titles, names of patients, or access tokens.
 return {...status,readable:true,sameAsActive:id===active,sheetCount:result.sheets.length,timeZone:typeof result.properties?.timeZone==='string'?result.properties.timeZone:null,headerStatus:'Belum diperiksa; tidak ada perubahan.'};
}
