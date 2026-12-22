import {AppError} from './errors.js';
import {encode64} from '../auth.js';
import {readWithBackoff,boundedSheetsJson,MAX_SHEETS_BYTES} from '../sheets-read.js';
const b64url=bytes=>encode64(new Uint8Array(bytes));
const encoder=new TextEncoder(), oauth='https://oauth2.googleapis.com/token', scope='https://www.googleapis.com/auth/spreadsheets';
const tokenCache=new Map();
async function safeStep(phase,fn){
  try{return await fn();}
  catch(e){
    if(e instanceof AppError)throw e;
    const kind=e instanceof TypeError?'TYPE':e?.name==='TimeoutError'?'TIMEOUT':e?.name==='AbortError'?'ABORT':'RUNTIME';
    throw new AppError('Google Sheets - '+phase+' gagal ['+kind+'].',503);
  }
}

function credentials(env){
  let json;try{json=JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON||'');}catch{throw new AppError('Konfigurasi kredensial Google belum tersedia.',503);}
  if(!json||json.type!=='service_account'||typeof json.client_email!=='string'||!json.client_email.endsWith('.gserviceaccount.com')||typeof json.private_key!=='string')throw new AppError('Konfigurasi service account Google belum lengkap.',503);
  const pem=json.private_key.replace(/\\n/g,'\n');
  if(!pem.includes('-----BEGIN PRIVATE KEY-----')||!pem.includes('-----END PRIVATE KEY-----'))throw new AppError('Konfigurasi private key Google tidak valid.',503);
  return {email:json.client_email,key:pem,keyId:typeof json.private_key_id==='string'?json.private_key_id:''};
}
async function sha256(s){return b64url(await crypto.subtle.digest('SHA-256',encoder.encode(s)));}
export async function googleToken(env,fetcher=fetch){
  const c=credentials(env),cacheKey=c.email+':'+await safeStep('hash kredensial',()=>sha256(c.key));
  const cached=tokenCache.get(cacheKey);
  if(cached&&cached.exp>Date.now()+60000)return cached.token;
  let key;
  try{const raw=Uint8Array.from(atob(c.key.replace(/-----[A-Z ]+-----|\s/g,'')),v=>v.charCodeAt(0));key=await crypto.subtle.importKey('pkcs8',raw,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);}catch{throw new AppError('Konfigurasi private key Google tidak valid.',503);}
  const now=Math.floor(Date.now()/1000), header={alg:'RS256',typ:'JWT'};
  if(c.keyId)header.kid=c.keyId;
  const claims={iss:c.email,scope,aud:oauth,iat:now,exp:now+3600};
  const unsigned=b64url(encoder.encode(JSON.stringify(header)))+'.'+b64url(encoder.encode(JSON.stringify(claims)));
  const sig=b64url(await safeStep('tanda tangan OAuth',()=>crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encoder.encode(unsigned))));
  const res=await safeStep('koneksi OAuth',()=>fetcher(oauth,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+sig}).toString(),signal:AbortSignal.timeout(12000),redirect:'manual'}));
  if(res.status>=300&&res.status<400)throw new AppError('Autentikasi Google: pengalihan HTTP ditolak.',503);
  if(!res.ok)throw new AppError('Autentikasi database Google gagal. Periksa service account.',503);
  let result;try{result=await res.json();}catch{throw new AppError('Autentikasi Google: respons token tidak valid.',503);}
  if(typeof result.access_token!=='string'||!result.access_token||!Number.isFinite(Number(result.expires_in)))throw new AppError('Autentikasi Google: respons token tidak valid.',503);
  if(tokenCache.size>=8&&!tokenCache.has(cacheKey))tokenCache.delete(tokenCache.keys().next().value);
  tokenCache.set(cacheKey,{token:result.access_token,exp:Date.now()+Math.min(3600,Number(result.expires_in))*1000});
  return result.access_token;
}
const tooLarge=()=>new AppError('Dataset terlalu besar untuk satu permintaan. Hubungi administrator untuk optimasi riwayat.',413);
const invalid=()=>new AppError('Google Sheets - respons database tidak valid.',502);
export class GoogleSheetsClient {
  constructor(env,fetcher=(...args)=>fetch(...args)){this.env=env;this.fetcher=(...args)=>fetcher(...args);this.token=null;}
  async request(path,{method='GET',body,onBytes}={}){
    this.token ||= await safeStep('autentikasi token',()=>googleToken(this.env,this.fetcher));
    const send=()=>this.fetcher('https://sheets.googleapis.com/v4/spreadsheets/'+path,{method,headers:{Authorization:'Bearer '+this.token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(25000)});
    const res=await (method==='GET'?safeStep('koneksi API',()=>readWithBackoff(send)):send());
    if(res.status>=300&&res.status<400)throw new AppError('Google Sheets menolak pengalihan HTTP.',502);
    if(!res.ok){
      if(res.status===403||res.status===404)throw new AppError('Database tidak dapat diakses. Periksa ID dan izin service account.',503);
      if(res.status===429)throw new AppError('Kuota Google Sheets sedang penuh. Coba kembali beberapa saat lagi.',503);
      if(method==='POST')throw new AppError('Penyimpanan tidak dapat dikonfirmasi. Periksa riwayat sebelum mencoba kembali.',502);
      throw new AppError('Google Sheets menolak pembacaan data (HTTP '+res.status+').',502);
    }
    const decode=()=>boundedSheetsJson(res,tooLarge,invalid,onBytes);
    return method==='GET'?safeStep('baca respons API',decode):decode();
  }
  validId(id){if(typeof id!=='string'||!(/^[A-Za-z0-9_-]{10,200}$/.test(id)))throw new AppError('Konfigurasi ID database belum valid.',503);return id;}
  metadata(id){
    const query=new URLSearchParams({fields:'properties(timeZone),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount),sheetType))'});
    return this.request(this.validId(id)+'?'+query);
  }
  async readSheets(id,names,{headerOnly=false,headerRow=false,diagnosisOnly=false,interventionHistory=false,interventionOnly=false}={}){
    if(!names.length)return [];
    const all=[];let bytes=0,cells=0;
    // Metadata and data fetched by exact user-independent sheet names. No direct arbitrary range RPC.
    for(let i=0;i<names.length;i+=12){
      const query=new URLSearchParams({fields:'sheets(properties(sheetId,title),data(startRow,startColumn,rowData(values(userEnteredValue,effectiveValue,formattedValue,effectiveFormat(numberFormat(type))))))'});
      for(const n of names.slice(i,i+12))query.append('ranges',"'"+n.replace(/'/g,"''")+"'"+(headerRow?"!1:1":headerOnly?"!A1:E1":interventionOnly?"!S:S":diagnosisOnly?(interventionHistory?"!R:S":"!R:R"):""));
      const res=await this.request(this.validId(id)+'?'+query,{onBytes:n=>{bytes+=n;if(bytes>MAX_SHEETS_BYTES)throw tooLarge();}});
      for(const sh of res.sheets||[])for(const block of sh.data||[])for(const row of block.rowData||[]){
        cells+=(row.values||[]).length;
        if(cells>750000)throw tooLarge();
      }
      all.push(...(res.sheets||[]));
    }
    return all;
  }
  batchUpdate(id,requests){
    return this.request(this.validId(id)+':batchUpdate',{method:'POST',body:{requests,includeSpreadsheetInResponse:false}});
  }
}
