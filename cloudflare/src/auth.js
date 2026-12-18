import { Problem } from './errors.js';
const enc=new TextEncoder(),dec=new TextDecoder();
const encode64=(bytes)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode64=(str)=>{if(!/^[A-Za-z0-9_-]+$/.test(str))throw Error('bad base64');return Uint8Array.from(atob(str.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-str.length%4)%4)),c=>c.charCodeAt(0));};
export {encode64,decode64,enc};
const COOKIE='__Host-sipapi';
const invalid=()=>new Problem(401,'Sesi tidak berlaku. Silakan masuk kembali.');
function config(env){
  if(env.FIREBASE_PROJECT_ID!=='si-papigizi'||typeof env.FIREBASE_WEB_API_KEY!=='string'||!env.FIREBASE_WEB_API_KEY.startsWith('AIza'))throw new Problem(503,'Konfigurasi Firebase belum siap.');
}
function claimsFor(idToken,project,now){
  try {
    if(typeof idToken!=='string'||idToken.length>3000)throw Error();
    const pieces=idToken.split('.');
    if(pieces.length!==3)throw Error();
    const header=JSON.parse(dec.decode(decode64(pieces[0])));
    const c=JSON.parse(dec.decode(decode64(pieces[1])));
    if(header.alg!=='RS256'||typeof header.kid!=='string'||c.iss!=='https://securetoken.google.com/'+project||c.aud!==project||
      typeof c.sub!=='string'||!c.sub||c.sub.length>128||/[\/\u0000-\u001f]/.test(c.sub)||c.sub==='.'||c.sub==='..'||!Number.isInteger(c.exp)||c.exp<=now||
      !Number.isInteger(c.iat)||c.iat>now+30||!Number.isInteger(c.auth_time)||c.auth_time<=0||c.auth_time>now+30||c.auth_time>c.iat+30||c.exp<=c.iat||now-c.auth_time>=7*86400)throw Error();
    return c;
  }catch{throw invalid();}
}
export function profileFromFields(f){
  const p={name:f?.name?.stringValue,role:f?.role?.stringValue,active:f?.active?.booleanValue,accessNcp:f?.accessNcp?.booleanValue,accessApp2:f?.accessApp2?.booleanValue,accessAsuhan:f?.accessAsuhan?.booleanValue===true,accessSuhu:f?.accessSuhu?.booleanValue===true};
  for(const k of ['readOnlyAsuhan','readOnlySuhu','readOnlyApp2'])if(Object.hasOwn(f||{},k)&&f[k]?.booleanValue!==false)p[k]=true;
  if(p.active!==true||!['admin','user'].includes(p.role)||typeof p.name!=='string'||!p.name.trim())throw new Problem(403,'Akun tidak aktif atau profil tidak tersedia.');
  return p;
}
export async function verifyIdentity(idToken,env,fetcher=fetch,now=Math.floor(Date.now()/1000)) {
  config(env);
  const c=claimsFor(idToken,env.FIREBASE_PROJECT_ID,now);
  // The claims above are untrusted until Google's authenticated accounts:lookup
  // accepts this ID token and returns the matching localId in this project.
  const r=await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken}),signal:AbortSignal.timeout(10000)
  });
  if(r.status===400||r.status===401||r.status===403)throw invalid();
  if(!r.ok)throw new Problem(503,'Layanan autentikasi sementara tidak tersedia.');
  const {users}=await r.json();
  const u=Array.isArray(users)&&users.length===1?users[0]:null;
  if(!u||u.localId!==c.sub||u.disabled===true)throw invalid();
  if(u.validSince!==undefined&&(!Number.isFinite(Number(u.validSince))||c.auth_time<Number(u.validSince)))throw invalid();
  // Use the user's ID token, not an admin key: Firestore Security Rules apply.
  const url='https://firestore.googleapis.com/v1/projects/'+env.FIREBASE_PROJECT_ID+'/databases/(default)/documents/users/'+encodeURIComponent(c.sub);
  const profile=await fetcher(url,{headers:{Authorization:'Bearer '+idToken},signal:AbortSignal.timeout(10000)});
  if([401,403,404].includes(profile.status))throw new Problem(403,'Profil pengguna tidak dapat diverifikasi.');
  if(!profile.ok)throw new Problem(503,'Database pengguna sementara tidak tersedia.');
  const p=profileFromFields((await profile.json()).fields);
  return {uid:c.sub,p,claims:c,token:idToken};
}
async function hmacKey(secret){
  if(typeof secret!=='string'||!/^[a-fA-F0-9]{64}$/.test(secret))throw new Problem(503,'Kunci sesi Cloudflare belum siap.');
  return crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),x=>parseInt(x,16)),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
export async function issueCookie(identity,secret,now=Math.floor(Date.now()/1000),options){
  const {auth_time,iat,exp:tokenExp}=identity.claims;
  // New clients request an explicit persistence mode. Legacy clients keep the original policy.
  const lifetime=options?.remember===true?7*86400:options?.remember===false?8*3600:300;
  if(!Number.isInteger(auth_time)||auth_time>now+30||now-auth_time>=lifetime|| (options&&(!Number.isInteger(iat)||now-iat>300||iat>now+30)))throw new Problem(401,'Masa login berakhir. Silakan masuk kembali.');
  const exp=Math.min(now+1800,tokenExp,options?auth_time+lifetime:tokenExp);
  if(exp<=now)throw invalid();
  const payload=encode64(enc.encode(JSON.stringify({token:identity.token,exp})));
  const sig=encode64(new Uint8Array(await crypto.subtle.sign('HMAC',await hmacKey(secret),enc.encode(payload))));
  const value=payload+'.'+sig;
  if(value.length>3800)throw new Problem(503,'Sesi terlalu besar untuk browser.');
  return COOKIE+'='+value+'; Path=/'+(options?.remember===false?'':'; Max-Age='+(exp-now))+'; Secure; HttpOnly; SameSite=Lax';
}
export const clearCookie=()=>COOKIE+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax';
export async function readCookie(raw,secret,now=Math.floor(Date.now()/1000)){
  const match=(raw||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
  if(match.length!==1)throw invalid();
  const value=match[0].slice(COOKIE.length+1);
  if(value.length>3800)throw invalid();
  const parts=value.split('.');
  if(parts.length!==2)throw invalid();
  const key=await hmacKey(secret);
  try {
    if(!await crypto.subtle.verify('HMAC',key,decode64(parts[1]),enc.encode(parts[0])))throw Error();
    const d=JSON.parse(dec.decode(decode64(parts[0])));
    if(!Number.isInteger(d.exp)||d.exp<=now||typeof d.token!=='string')throw Error();
    return d.token;
  }catch{throw invalid();}
}
