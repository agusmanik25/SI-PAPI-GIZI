// A verified Firebase authentication event has one server-owned session policy.
// Only private Durable Objects store the mode and revocation marker, never ID tokens.
import {Problem,json,errorResponse} from './errors.js';
export const PERSONAL=7*86400,SHARED=8*3600,FRESH=300;
const denied=()=>new Problem(401,'Sesi berakhir atau sudah keluar. Silakan masuk kembali.');
function validEvent(uid,authTime,now){
 if(typeof uid!=='string'||!uid||uid.length>128||/[\/\u0000-\u001f]/.test(uid)||!Number.isInteger(authTime)||authTime<=0||authTime>now+30||now-authTime>=PERSONAL)throw denied();
}
export async function sessionPolicy(storage,b,now=Math.floor(Date.now()/1000)){
 const {action,uid,authTime,remember}=b||{};
 validEvent(uid,authTime,now);
 if(!['open','check','revoke'].includes(action)||(action==='open'&&typeof remember!=='boolean'))throw new Problem(400,'Operasi sesi tidak valid.');
 const result=await storage.transaction(async tx=>{
  let state=await tx.get('sessionPolicy');
  if(state&&(state.uid!==uid||state.authTime!==authTime))throw denied();
  if(action==='revoke'){
   state={uid,authTime,remember:false,revoked:true};await tx.put('sessionPolicy',state);
   return {remember:false,revoked:true};
  }
  if(!state){
   if(action!=='open'||now-authTime>=FRESH)throw denied();
   state={uid,authTime,remember,revoked:false};await tx.put('sessionPolicy',state);
  }
  if(state.revoked)throw denied();
  // The initial mode is immutable for this Firebase authentication event.
  // A browser preference change cannot extend a shared session or accidentally
  // shorten a personal session when reopening another tab.
  const deadline=authTime+(state.remember?PERSONAL:SHARED);
  if(now>=deadline)throw denied();
  return {remember:state.remember,deadline};
 });
 // Retain expired or revoked shorter sessions until the longest possible renewal horizon.
 if(action!=='check')await storage.setAlarm((authTime+PERSONAL)*1000);
 return result;
}
export async function sessionPolicyAlarm(storage,now=Date.now()){
 const state=await storage.get('sessionPolicy');if(!state)return;
 const expires=(state.authTime+PERSONAL)*1000;
 if(now>=expires)await storage.delete('sessionPolicy');else await storage.setAlarm(expires);
}
export async function privateSessionPolicy(storage,req){
 try{
  if(req.method!=='POST')throw new Problem(405,'Metode tidak diizinkan.');
  return json(await sessionPolicy(storage,await req.json()));
 }catch(e){return errorResponse(e);}
}
export async function controlSession(env,who,action,remember){
 const uid=who?.uid,authTime=who?.claims?.auth_time;
 validEvent(uid,authTime,Math.floor(Date.now()/1000));
 if(!env.SHEETS_DB)throw new Problem(503,'Layanan sesi belum tersedia.');
 const id=env.SHEETS_DB.idFromName('sipapi-session-policy-v1:'+JSON.stringify([uid,authTime]));
 const r=await env.SHEETS_DB.get(id).fetch('https://internal.invalid/session-policy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,uid,authTime,...(action==='open'?{remember:remember===true}:{})})});
 if(!r.ok){if([401,403].includes(r.status))throw denied();throw new Problem(503,'Layanan sesi belum tersedia.');}
 const result=await r.json();
 if(action==='revoke'){if(result.revoked!==true)throw new Problem(503,'Keluar belum terkonfirmasi.');}
 else if(typeof result.remember!=='boolean'||!Number.isInteger(result.deadline))throw new Problem(503,'Kebijakan sesi tidak dapat diverifikasi.');
 return result;
}
