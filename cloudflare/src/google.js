import {encode64,decode64,enc} from './auth.js';
import {Problem} from './errors.js';
import {readWithBackoff,boundedSheetsJson} from './sheets-read.js';
const TOKEN_URL='https://oauth2.googleapis.com/token';
const SCOPE='https://www.googleapis.com/auth/spreadsheets';
const ACCOUNT='sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com';
let cache=null,keyBinding=null,keyPromise=null;
function credentials(raw){
  let c;
  try{c=JSON.parse(raw)}catch{}
  if(c?.type!=='service_account'||c.client_email!==ACCOUNT||c.project_id!=='si-papigizi'||typeof c.private_key!=='string'||!c.private_key.startsWith('-----BEGIN PRIVATE KEY-----')||typeof c.private_key_id!=='string')throw new Problem(503,'Kredensial Sheets belum siap.');
  return c;
}
async function signingKey(c){
  if(keyBinding!==c.private_key){keyBinding=c.private_key;keyPromise=null;cache=null;}
  if(!keyPromise){
    const pem=c.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
    keyPromise=crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),x=>x.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  }
  return keyPromise;
}
export async function accessToken(raw,fetcher=fetch){
  const c=credentials(raw);
  const signing=await signingKey(c);
  const now=Math.floor(Date.now()/1000);
  if(cache?.expires>now+60&&cache.keyId===c.private_key_id)return cache.token;
  const b64=x=>encode64(enc.encode(JSON.stringify(x)));
  const input=b64({alg:'RS256',typ:'JWT',kid:c.private_key_id})+'.'+b64({iss:c.client_email,scope:SCOPE,aud:TOKEN_URL,iat:now,exp:now+900});
  const sig=encode64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signing,enc.encode(input))));
  const res=await fetcher(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:input+'.'+sig}),signal:AbortSignal.timeout(15000),redirect:'manual'});
  if(!res.ok)throw new Problem(503,'Token Google Sheets tidak dapat dibuat.');
  const j=await res.json();
  if(typeof j.access_token!=='string'||!Number.isFinite(Number(j.expires_in)))throw new Problem(503,'Token Google Sheets tidak valid.');
  cache={token:j.access_token,expires:now+Math.min(3600,Number(j.expires_in)),keyId:c.private_key_id};return cache.token;
}
export function sheetsTransport(env,fetcher=fetch){
  const id=env.SIPAPI_SHEET_ID;
  if(typeof id!=='string'||!/^[\w-]{20,200}$/.test(id)||id.startsWith('GANTI_'))throw new Problem(503,'Spreadsheet uji belum dikonfigurasi.');
  const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id);
  return async(suffix,body)=>{
    const token=await accessToken(env.GOOGLE_SHEETS_CREDENTIALS_V2,fetcher);
    const send=()=>fetcher(base+suffix,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000),redirect:'manual'});
    const r=await (body?send():readWithBackoff(send));
    if(!r.ok)throw new Problem(503,r.status===429?'Kuota Google Sheets sedang penuh. Coba kembali beberapa saat lagi.':body?'Penyimpanan belum terkonfirmasi. Periksa riwayat sebelum mengulang.':'Database sementara tidak dapat dibaca.');
    return boundedSheetsJson(r,()=>new Problem(413,'Dataset terlalu besar. Hubungi administrator.'),()=>new Problem(502,'Respons database tidak valid.'));
  };
}
