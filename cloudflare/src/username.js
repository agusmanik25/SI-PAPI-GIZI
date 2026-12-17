// Registry is private Durable Object storage, not a publicly readable Firestore index.
import {Problem,json,errorResponse} from './errors.js';
import {verifyIdentity,enc} from './auth.js';
const invalid=()=>new Problem(401,'Username atau password tidak valid, atau akun tidak dapat digunakan.');
const bad=()=>new Problem(400,'Username, UID atau email tidak valid.');
export function normalizeUsername(value){
 if(typeof value!=='string')throw bad();
 const name=value.trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(name))throw bad();
 return name;
}
function emailValue(value){
 if(typeof value!=='string')throw bad();
 const email=value.trim().toLowerCase();
 if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw bad();
 return email;
}
function uidValue(uid){
 if(typeof uid!=='string'||!uid||uid.length>128||/[\/\u0000-\u001f]/.test(uid)||uid==='.'||uid==='..')throw bad();
 return uid;
}
function obj(env,name){if(!env.SHEETS_DB)throw new Problem(503,'Layanan username belum siap.');return env.SHEETS_DB.get(env.SHEETS_DB.idFromName(name));}
async function rpc(env,object,path,body){
 const r=await obj(env,object).fetch('https://internal.invalid/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();
 if(!r.ok)throw new Problem(r.status,typeof data.error==='string'?data.error:'Layanan username tidak tersedia.');
 return data;
}
const registry=(env,body)=>rpc(env,'sipapi-username-registry-v1','username-registry',body);
async function throttle(req,env){
 const ip=req.headers.get('CF-Connecting-IP')||'unknown';
 if(!/^[a-fA-F0-9]{64}$/.test(env.SESSION_SECRET_V2||''))throw new Problem(503,'Kunci sesi belum siap.');
 const digest=await crypto.subtle.digest('SHA-256',enc.encode(env.SESSION_SECRET_V2+'|username-rate|'+ip));
 const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 await rpc(env,'sipapi-username-rate-v1:'+key,'username-rate',{});
}
// Public route returns email ONLY after Firebase password and UID/profile verification.
// The SDK then establishes its usual Firebase session (no custom signing key required).
export async function usernameLogin(req,body,env,{fetcher=fetch,verify=verifyIdentity}={}){
 await throttle(req,env);
 let username;
 try{username=normalizeUsername(body.username);}catch{throw invalid();}
 if(typeof body.password!=='string'||!body.password||body.password.length>4096)throw invalid();
 const {record}=await registry(env,{action:'lookup',username});
 // Unknown usernames still take the password API path; never use its result.
 const email=record?.email||'unused-login-alias@example.invalid';
 const r=await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:body.password,returnSecureToken:true}),signal:AbortSignal.timeout(10000)
 });
 if(r.status===429)throw new Problem(429,'Percobaan terlalu banyak. Coba kembali nanti.');
 if([400,401,403].includes(r.status))throw invalid();
 if(!r.ok)throw new Problem(503,'Layanan autentikasi sementara tidak tersedia.');
 const data=await r.json();
 if(!record||data.localId!==record.uid||typeof data.idToken!=='string')throw invalid();
 let identity;
 try{identity=await verify(data.idToken,env,fetcher);}catch(e){
  if(e instanceof Problem&&[401,403].includes(e.status))throw invalid();
  throw e;
 }
 if(identity.uid!==record.uid||identity.p.active!==true)throw invalid();
 // Reject alias change during the authentication round-trip.
 const latest=(await registry(env,{action:'lookup',username})).record;
 if(!latest||latest.uid!==record.uid||latest.email!==record.email)throw invalid();
 return {ok:true,email:record.email,uid:record.uid};
}
// Caller has already verified the Firebase session; role is rechecked on every request.
export async function adminUsernames(body,identity,env,fetcher=fetch){
 if(identity.p.role!=='admin'||identity.p.active!==true)throw new Problem(403,'Hanya administrator aktif.');
 if(body.action==='list')return registry(env,{action:'list'});
 if(body.action!=='set')throw bad();
 const uid=uidValue(body.uid),username=normalizeUsername(body.username),email=emailValue(body.email);
 // Keep profile and Authentication unchanged; require an existing profile readable by admin.
 const r=await fetcher('https://firestore.googleapis.com/v1/projects/'+env.FIREBASE_PROJECT_ID+'/databases/(default)/documents/users/'+encodeURIComponent(uid),{
  headers:{Authorization:'Bearer '+identity.token},signal:AbortSignal.timeout(10000)
 });
 if([401,403,404].includes(r.status))throw new Problem(403,'Profil pengguna tidak dapat diverifikasi.');
 if(!r.ok)throw new Problem(503,'Database pengguna sementara tidak tersedia.');
 return registry(env,{action:'set',uid,username,email});
}
// Called only after a server-validated session, never from request body.
export async function actorForUid(uid,env){
 const {record}=await registry(env,{action:'byUid',uid:uidValue(uid)});
 if(!record||record.uid!==uid)throw new Problem(409,'Username belum diatur. Hubungi administrator sebelum menyimpan data.');
 return {uid,username:normalizeUsername(record.username)};
}
export async function usernameRegistry(storage,body){
 if(body.action==='byUid')return {record:(await storage.get('uid:'+uidValue(body.uid)))||null};
 if(body.action==='lookup')return {record:(await storage.get('alias:'+normalizeUsername(body.username)))||null};
 if(body.action==='list'){
  const records=await storage.list({prefix:'uid:',limit:1001});
  if(records.size>1000)throw new Problem(503,'Batas registry terlampaui.');
  return {ok:true,records:[...records.values()]};
 }
 if(body.action!=='set')throw bad();
 const uid=uidValue(body.uid), username=normalizeUsername(body.username),email=emailValue(body.email);
 return storage.transaction(async tx=>{
  const old=await tx.get('uid:'+uid),owner=await tx.get('alias:'+username),emailOwner=await tx.get('email:'+email);
  if((owner&&owner.uid!==uid)||(emailOwner&&emailOwner!==uid))throw new Problem(409,'Username atau email sudah dipetakan ke akun lain.');
  if(!old){const count=(await tx.get('aliasCount'))||0;if(count>=1000)throw new Problem(409,'Batas 1.000 username tercapai.');await tx.put('aliasCount',count+1);}
  if(old&&old.username!==username)await tx.delete('alias:'+old.username);
  if(old&&old.email!==email)await tx.delete('email:'+old.email);
  const record={uid,username,email};
  await tx.put('uid:'+uid,record);await tx.put('alias:'+username,record);await tx.put('email:'+email,uid);
  return {ok:true,record};
 });
}
export async function usernameRate(storage,now=Date.now()){
 const expires=await storage.transaction(async tx=>{
  let rate=await tx.get('usernameRate');
  if(!rate||rate.expires<=now)rate={count:0,expires:now+300000};
  if(rate.count>=60)throw new Problem(429,'Percobaan terlalu banyak. Tunggu beberapa menit.');
  await tx.put('usernameRate',{count:rate.count+1,expires:rate.expires});
  return rate.expires;
 });
 await storage.setAlarm(expires);
 return {ok:true};
}
export async function usernameAlarm(storage,now=Date.now()){
 await storage.transaction(async tx=>{
  const rate=await tx.get('usernameRate');
  if(rate&&rate.expires<=now)await tx.delete('usernameRate');
 });
}
export async function usernameInternal(storage,req){
 try{
  if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');
  const path=new URL(req.url).pathname;
  if(path==='/username-registry')return json(await usernameRegistry(storage,await req.json()));
  if(path==='/username-rate')return json(await usernameRate(storage));
  throw new Problem(404,'Operasi tidak tersedia.');
 }catch(e){return errorResponse(e);}
}
