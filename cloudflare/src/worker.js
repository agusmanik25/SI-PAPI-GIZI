import {Problem,json,errorResponse} from './errors.js';
import {verifyIdentity,issueCookie,readCookie,clearCookie} from './auth.js';
import {makeSheets} from './sheets.js';
import {sheetsTransport} from './google.js';
import {usernameLogin,adminUsernames,usernameInternal,usernameAlarm,actorForUid} from './username.js';
import {instalasiActor,instalasiPage,instalasiRpc,InstalasiWriteLock} from './instalasi/routes.js';
import {AppError as InstalasiError} from './instalasi/errors.js';
export {InstalasiWriteLock};
const RIGHTS=Object.freeze({ncp:'accessNcp','status-gizi':'accessApp2'});
const API_ACTIONS=['ping','listPatients','searchPatients','getPatient','savePatient'];
const CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const PORTAL_CSP="default-src 'none'; script-src 'unsafe-inline' https://www.gstatic.com; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://www.gstatic.com; frame-src https://*.firebaseapp.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const common={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
function secure(res,csp=CSP){
 const h=new Headers(res.headers);
 for(const [k,v] of Object.entries(common))h.set(k,v);
 h.set('Content-Security-Policy',csp);
 h.delete('ETag');h.delete('Last-Modified');
 return new Response(res.body,{status:res.status,headers:h});
}
function checkOrigin(req,env) {
 const configured=env.APP_ORIGIN;
 let expected;
 try{expected=new URL(configured);if(expected.protocol!=='https:'||expected.origin!==configured||configured.includes('GANTI_'))throw Error();}catch{throw new Problem(503,'Alamat aplikasi belum dikonfigurasi.');}
 if(new URL(req.url).origin!==configured)throw new Problem(403,'Host tidak diizinkan.');
 return configured;
}
async function bodyJson(req,origin,max=262144){
 if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');
 if(req.headers.get('origin')!==origin)throw new Problem(403,'Asal permintaan tidak diizinkan.');
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))throw new Problem(415,'Gunakan JSON.');
 if(Number(req.headers.get('content-length'))>max||!req.body)throw new Problem(413,'Permintaan tidak valid atau terlalu besar.');
 const reader=req.body.getReader();let total=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw new Problem(413,'Permintaan terlalu besar.');}chunks.push(value);}
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 try{const o=JSON.parse(new TextDecoder().decode(bytes));if(!o||typeof o!=='object'||Array.isArray(o))throw Error();return o;}catch{throw new Problem(400,'JSON tidak valid.');}
}
function requireApp(p,app){if(!Object.hasOwn(RIGHTS,app)||p[RIGHTS[app]]!==true)throw new Problem(403,'Akses aplikasi tidak diberikan.');}
async function asset(env,origin,path,method){
 const r=await env.ASSETS.fetch(new Request(origin+path,{method:method==='HEAD'?'HEAD':'GET'}));
 if(r.status!==200)throw new Problem(503,'Berkas aplikasi tidak tersedia.');
 return r;
}
async function internal(env,body){
 if(!env.SHEETS_DB)throw new Problem(503,'Backend Sheets belum dikonfigurasi.');
 const id=env.SHEETS_DB.idFromName('sipapi-sheets-v1'); // one stable lock across revisions
 return env.SHEETS_DB.get(id).fetch('https://internal.invalid/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
}
export function makeWorker({verify=verifyIdentity,read=readCookie,issue=issueCookie,login=usernameLogin,manage=adminUsernames,resolveActor=actorForUid,executeInstalasi}={}){
 return async(req,env)=>{
  const path=new URL(req.url).pathname;
  const app=/^\/apps\/(ncp|status-gizi)\/?$/.exec(path);
  const instalasi=/^\/apps\/instalasi\/?$/.test(path);
  try{
   const origin=checkOrigin(req,env);
   const session=async()=>verify(await read(req.headers.get('cookie'),env.SESSION_SECRET_V2),env);
   if((path==='/'||path==='/index.html')&&['GET','HEAD'].includes(req.method))return secure(await asset(env,origin,'/index.html',req.method),PORTAL_CSP);
   if(path==='/api/login/username'){
    const b=await bodyJson(req,origin);return secure(json(await login(req,b,env)));
   }
   if(path==='/api/admin/usernames'){
    const b=await bodyJson(req,origin);const who=await session();
    if(who.p.role!=='admin'||who.p.active!==true)throw new Problem(403,'Hanya administrator aktif.');
    return secure(json(await manage(b,who,env)));
   }
   if(path==='/api/session'&&req.method==='POST'){
    const b=await bodyJson(req,origin);
    const who=await verify(b.idToken,env);
    const cookie=await issue(who,env.SESSION_SECRET_V2);
    return secure(json({ok:true,uid:who.uid},200,{'Set-Cookie':cookie}));
   }
   if(path==='/api/logout'){
    await bodyJson(req,origin);return secure(json({ok:true},200,{'Set-Cookie':clearCookie()}));
   }
   if(path==='/api/session'&&req.method==='GET'){
    const {uid}=await session();return secure(json({ok:true,uid}));
   }
   if(app&&['GET','HEAD'].includes(req.method)){
    const {p}=await session();requireApp(p,app[1]);
    return secure(await asset(env,origin,'/private/'+app[1]+'.html',req.method));
   }
   const check=/^\/api\/check\/(ncp|status-gizi)$/.exec(path);
   if(check&&req.method==='GET'){const {p}=await session();requireApp(p,check[1]);return secure(json({ok:true}));}
   if(instalasi&&['GET','HEAD'].includes(req.method)){
    const actor=instalasiActor(await session());
    const {response,csp}=instalasiPage(req,actor);
    return secure(response,csp);
   }
   if(path.startsWith('/api/instalasi/rpc/')){
    const match=/^\/api\/instalasi\/rpc\/([A-Za-z][A-Za-z0-9]*)$/.exec(path);
    if(!match)throw new Problem(404,'Fungsi tidak ditemukan.');
    if(req.headers.get('Sec-Fetch-Site')&&req.headers.get('Sec-Fetch-Site')!=='same-origin')throw new Problem(403,'Asal permintaan tidak diizinkan.');
    const b=await bodyJson(req,origin,65536);
    const who=await session();
    return secure(await instalasiRpc(match[1],b.args,who,env,{resolveActor,execute:executeInstalasi}));
   }
   if(path==='/api/pasien'){
    const b=await bodyJson(req,origin);const who=await session();requireApp(who.p,'status-gizi');
    if(!API_ACTIONS.includes(b.action)||!Array.isArray(b.args))throw new Problem(400,'Operasi tidak dikenal.');
    const actor=b.action==='savePatient'?await resolveActor(who.uid,env):undefined;
    return secure(await internal(env,{action:b.action,args:b.args,actor}));
   }
   if(path==='/api/admin/lock'){
    const b=await bodyJson(req,origin);const {p}=await session();requireApp(p,'status-gizi');
    if(p.role!=='admin')throw new Problem(403,'Hanya administrator.');
    if(!['status','clear'].includes(b.action))throw new Problem(400,'Operasi tidak dikenal.');
    return secure(await internal(env,{action:b.action==='status'?'lockStatus':'lockClear',id:b.id,confirmation:b.confirmation}));
   }
   // No fallback to ASSETS: even guessed /private/* paths fail closed.
   return secure(json({error:'Halaman tidak ditemukan.'},404));
  }catch(e){
   if((app||instalasi)&&e instanceof Problem&&[401,403].includes(e.status))return secure(new Response(null,{status:303,headers:{Location:'/'}}));
   if(e instanceof InstalasiError)return secure(json({error:e.message},e.status));
   return secure(errorResponse(e));
  }
 };
}
const handler=makeWorker();
export default {fetch:handler};
export class SheetsDatabase {
 constructor(ctx,env){this.ctx=ctx;this.env=env;}
 async acquire(){
  const token={id:crypto.randomUUID(),startedAt:Date.now()};
  await this.ctx.storage.transaction(async tx=>{
   if(await tx.get('writeLock'))throw new Problem(409,'Database sedang dikunci. Hubungi administrator jika kunci tidak terlepas.');
   await tx.put('writeLock',token);
  });
  return token;
 }
 async release(token){
  await this.ctx.storage.transaction(async tx=>{
   const current=await tx.get('writeLock');
   if(current?.id===token.id)await tx.delete('writeLock');
  });
 }
 async alarm(){await usernameAlarm(this.ctx.storage);}
 async fetch(req){
  if(['/username-registry','/username-rate'].includes(new URL(req.url).pathname))return usernameInternal(this.ctx.storage,req);
  try{
   if(req.method!=='POST'||new URL(req.url).pathname!=='/rpc')throw new Problem(404,'Operasi tidak tersedia.');
   const {action,args,id,confirmation,actor}=await req.json();
   if(action==='lockStatus')return json({ok:true,result:(await this.ctx.storage.get('writeLock'))||null});
   if(action==='lockClear'){
    if(confirmation!=='SAYA SUDAH MEMERIKSA SPREADSHEET'||typeof id!=='string')throw new Problem(400,'Konfirmasi tidak valid.');
    await this.ctx.storage.transaction(async tx=>{
     const lock=await tx.get('writeLock');
     if(!lock||lock.id!==id||Date.now()-lock.startedAt<900000)throw new Problem(409,'Kunci tidak cocok atau masih baru. Tunggu dan periksa terlebih dahulu.');
     await tx.delete('writeLock');
    });
    return json({ok:true,result:{cleared:true}});
   }
   if(!API_ACTIONS.includes(action)||!Array.isArray(args))throw new Problem(400,'Operasi tidak dikenal.');
   const api=makeSheets({transport:sheetsTransport(this.env),lock:{acquire:()=>this.acquire(),release:t=>this.release(t)}});
   const result=await api.dispatch(action,args,actor);
   return json({ok:true,result});
  }catch(e){return errorResponse(e);}
 }
}
