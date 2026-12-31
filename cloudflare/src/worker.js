import {ANAK_ROUTE,ANAK_API,anakMode,anakEnabled,canAnak,requireAnak,anakPreview,AnakStore,anakInternal,decorateEnvironment} from './anak-remaja.js';
import {decorateSessionHtml} from './session-browser.js';
import {pediatricAdimeEnabled,pediatricMode} from './pediatric-adime.js';
import {cmsEnabled,requireCms} from './cms-foundation.js';
import {cmsV150Enabled} from './cms-v150.js';
import {renderPage} from './instalasi/ui.js';
import {encode64} from './auth.js';
import {databaseInspectionEnabled,inspectDatabase} from './database-inspection.js';
import {GROWTH_CHARTS} from './growth-chart-assets.js';
import {PWA_ASSETS,pwaEnabled,pwaCsp,decoratePwaHtml,RETIRE_SCRIPT} from './pwa/routes.js';
import {enabled as mealplanEnabled,rights as mealplanRights,handleMealplan} from './mealplan/api.js';
import {Problem,json,errorResponse} from './errors.js';
import {verifyIdentity,issueCookie,readCookie,clearCookie} from './auth.js';
import {firebaseWebConfig,projectFirebaseWebConfig} from './firebase-web-config.js';
import {controlSession,privateSessionPolicy,sessionPolicyAlarm} from './session-policy.js';
import {makeSheets} from './sheets.js';
import {sheetsTransport} from './google.js';
import {usernameLogin,adminUsernames,usernameInternal,usernameAlarm,actorForUid} from './username.js';
import {instalasiActor,instalasiPage,instalasiRpc,InstalasiWriteLock,canViewInstalasi} from './instalasi/routes.js';
import {privateExtended} from './instalasi/extended.js';
import {offlineEnabled,requestOperation,onceOffline} from './uat-offline.js';
import {fetchSettings,navigationSettings} from './uat-settings.js';
import {navigationActor,navigationStyle,renderNavigation,accessStamp} from './navigation.js';
import {AppError as InstalasiError} from './instalasi/errors.js';
export {InstalasiWriteLock};
const RIGHTS=Object.freeze({ncp:'accessNcp','status-gizi':'accessApp2'});
const API_ACTIONS=['ping','listPatients','searchPatients','getPatient','savePatient','summaryMonitoring'];
const CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const PORTAL_CSP="default-src 'none'; script-src 'unsafe-inline' https://www.gstatic.com https://apis.google.com; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://www.gstatic.com; frame-src https://*.firebaseapp.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const common={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
function secure(res,csp=CSP){
 const h=new Headers(res.headers);
 for(const [k,v] of Object.entries(common))h.set(k,v);
 h.set('Content-Security-Policy',csp);
 h.delete('ETag');h.delete('Last-Modified');
 return new Response(res.body,{status:res.status,headers:h});
}
async function securePage(response,csp,env,method,who){
 const pwa=pwaEnabled(env),policy=pwa?pwaCsp(csp):csp;
 if(response.status!==200||method==='HEAD'||(!pwa&&!who))return secure(response,policy);
 const headers=new Headers(response.headers);
 headers.delete('Content-Length');headers.set('Content-Type','text/html; charset=utf-8');
 let html=await response.text();
 if(who)html=decorateSessionHtml(html,csp,who);
 if(pwa)html=decoratePwaHtml(html,csp);
 return secure(new Response(html,{status:response.status,headers}),policy);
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
 if(req.headers.get('origin')!==origin||(req.headers.has('Sec-Fetch-Site')&&req.headers.get('Sec-Fetch-Site')!=='same-origin'))throw new Problem(403,'Asal permintaan tidak diizinkan.');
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
// Only the existing public Firebase bootstrap routes may project staging config.
async function firebaseAsset(env,origin,path,method){
 const config=firebaseWebConfig(env);
 const response=await asset(env,origin,path,method);
 if(config===null)return response; // canonical production: unchanged asset and policy
 const headers=new Headers(response.headers);
 headers.delete('Content-Length');headers.delete('Content-Encoding');
 headers.set('Content-Type','text/html; charset=utf-8');
 const html=method==='HEAD'?null:projectFirebaseWebConfig(await response.text(),config);
 return new Response(html,{status:response.status,headers});
}
async function sessionActivity(env,body){
 if(!env.SHEETS_DB)throw new Problem(503,'Riwayat login belum tersedia.');
 const o=env.SHEETS_DB.get(env.SHEETS_DB.idFromName('sipapi-login-audit-v1'));
 return o.fetch('https://internal.invalid/session-audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
}
async function internal(env,body){
 if(!env.SHEETS_DB)throw new Problem(503,'Backend Sheets belum dikonfigurasi.');
 const id=env.SHEETS_DB.idFromName('sipapi-sheets-v1'); // one stable lock across revisions
 return env.SHEETS_DB.get(id).fetch('https://internal.invalid/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
}
// Navigation is optional: derive visibility from the existing Meal Plan ACL only.
// A disabled or unavailable Meal Plan must not prevent other modules from opening.
async function mealplanNavigationAllowed(env,who,settings){
 if(!mealplanEnabled(env)||settings?.menus?.mealplan===false)return false;
 try{return (await mealplanRights(env,who)).includes('module');}catch{return false;}
}
export function makeWorker({verify=verifyIdentity,read=readCookie,issue=issueCookie,login=usernameLogin,manage=adminUsernames,resolveActor=actorForUid,sessionControl=controlSession,executeInstalasi}={}){
 return async(req,env)=>{
  const path=new URL(req.url).pathname;
  const app=/^\/apps\/(ncp|status-gizi)\/?$/.exec(path);
  const instalasi=/^\/apps\/instalasi\/?$/.test(path);
  try{
   const origin=checkOrigin(req,env);
   const identityFromCookie=async()=>{const who=await verify(await read(req.headers.get('cookie'),env.SESSION_SECRET_V2),env);if(who?.p?.active!==true||!['admin','user'].includes(who.p.role))throw new Problem(403,'Akun tidak aktif.');const expected=req.headers.get('X-SIPAPI-User');if(expected&&expected!==who.uid)throw new Problem(401,'Akun sesi berubah. Kembali ke portal.');return who;};
   const session=async()=>{const who=await identityFromCookie();await sessionControl(env,who,'check');return who;};
   // Narrow public allowlist. Never expose arbitrary ASSETS or private routes.
   if(Object.hasOwn(PWA_ASSETS,path)&&['GET','HEAD'].includes(req.method)){
    if(new URL(req.url).search)throw new Problem(404,'Aset PWA tidak ditemukan.');
    if(!pwaEnabled(env)&&path!=='/service-worker.js')throw new Problem(404,'PWA dinonaktifkan.');
    const response=!pwaEnabled(env)?new Response(req.method==='HEAD'?null:RETIRE_SCRIPT):await asset(env,origin,path,req.method);
    const headers=new Headers({'Content-Type':PWA_ASSETS[path]});
    if(path==='/service-worker.js')headers.set('Service-Worker-Allowed','/');
    return secure(new Response(req.method==='HEAD'?null:response.body,{headers}));
   }
   if((path==='/'||path==='/index.html')&&['GET','HEAD'].includes(req.method))return securePage(await firebaseAsset(env,origin,'/index.html',req.method),PORTAL_CSP,env,req.method);
   if(path==='/session-renew'&&req.method==='GET'){
    const response=secure(await firebaseAsset(env,origin,'/session-renew.html','GET'),PORTAL_CSP.replace("frame-ancestors 'none'","frame-ancestors 'self'"));
    response.headers.set('X-Frame-Options','SAMEORIGIN');return response;
   }
   if(path==='/api/login/username'){
    const b=await bodyJson(req,origin);firebaseWebConfig(env);return secure(json(await login(req,b,env)));
   }
   // Separate UAT-only route. Session/auth, same-origin body guard and existing no-store policy still apply.
   if(path===ANAK_API+'/access'&&req.method==='GET'){
    const who=await session();return secure(json({enabled:anakEnabled(env),allowed:canAnak(env,who.p)}));
   }
   if(path===ANAK_ROUTE&&['GET','HEAD'].includes(req.method)){
    if(!anakEnabled(env))throw new Problem(404,'Fitur tidak tersedia.');
    const who=await session();requireAnak(env,who.p);
    const response=await asset(env,origin,'/private/status-gizi-anak-remaja.html',req.method);
    if(req.method==='HEAD')return securePage(response,CSP,env,req.method);
    const uid=String(who.uid).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const navSettings=await navigationSettings(env,who),actor={...navigationActor(who.p),...navSettings,anakRemaja:true,pediatricAdime:pediatricAdimeEnabled(env),mealplan:await mealplanNavigationAllowed(env,who,navSettings),databaseInspection:databaseInspectionEnabled(env)};
    const html=(await response.text()).replace(/<head>/i,()=>'<head><meta name="sipapi-anak-mode" content="'+anakMode(env)+'"><meta name="sipapi-user" content="'+uid+'"><meta name="sipapi-view" content="status-gizi-anak-remaja"><meta name="sipapi-access" content="'+accessStamp(actor)+'"><meta name="sipapi-readonly-app2" content="'+(who.p.readOnlyApp2===true)+'">').replace('<!--SIPAPI_NAV-->',()=>renderNavigation(actor,'status-gizi-anak-remaja')).replace('</head>',navigationStyle+'</head>');
    return securePage(new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}),CSP,env,req.method,who);
   }
   if(path===ANAK_API){
    if(!anakEnabled(env))throw new Problem(404,'Fitur tidak tersedia.');
    const b=await bodyJson(req,origin,16384),who=await session();
    if(!['preview','list','append'].includes(b.action))throw new Problem(400,'Operasi tidak dikenal.');
    requireAnak(env,who.p,b.action==='append');
    if(b.action==='preview')return secure(json({preview:anakPreview(b.input,{mode:anakMode(env)})}));
    if(!env.SHEETS_DB)throw new Problem(503,'Backend belum siap.');
    const actor={uid:who.uid,p:{active:who.p.active,role:who.p.role,accessApp2:who.p.accessApp2,readOnlyApp2:who.p.readOnlyApp2}};
    if(b.action==='append'){
     const registered=await resolveActor(who.uid,env);
     if(registered.uid!==who.uid)throw new Problem(403,'Aktor tidak valid.');
     actor.username=registered.username;
    }
    const db=env.SHEETS_DB.get(env.SHEETS_DB.idFromName('sipapi-sheets-v1'));
    return secure(await db.fetch('https://internal.invalid/anak-remaja-uat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:b.action,input:b.input,actor})}));
   }
   // Meal Plan is opt-in and independent of existing clinical routes.
   if(path==='/api/mealplan'){
    const who=await session(),b=await bodyJson(req,origin,262144);
    return secure(json(await handleMealplan(env,who,b)));
   }
   const chart=/^\/api\/growth-chart\/([a-f0-9]{24}\.(?:webp|jpg|png))$/.exec(path);
   if(chart&&['GET','HEAD'].includes(req.method)&&Object.hasOwn(GROWTH_CHARTS,chart[1])){
    if(new URL(req.url).search)throw new Problem(404,'Grafik tidak ditemukan.');
    const {p}=await session();requireApp(p,'status-gizi');
    const response=await asset(env,origin,'/private/growth-charts/'+chart[1],req.method);
    return secure(new Response(req.method==='HEAD'?null:response.body,{headers:{'Content-Type':GROWTH_CHARTS[chart[1]].contentType}}));
   }
   if(path==='/api/mealplan/reference'&&req.method==='GET'){
    const who=await session();
    if(!mealplanEnabled(env))throw new Problem(503,'Meal Plan Beta belum diaktifkan.');
    if(!(await mealplanRights(env,who)).includes('module'))throw new Problem(403,'Izin Meal Plan tidak diberikan.');
    const response=await asset(env,origin,'/private/mealplan-reference.json','GET');
    return secure(new Response(response.body,{headers:{'Content-Type':'application/json; charset=utf-8'}}));
   }
   if(path==='/api/mealplan/access'&&req.method==='GET'){
    const who=await session();
    if(!mealplanEnabled(env))return secure(json({enabled:false,allowed:false,admin:false,permissions:[]}));
    const permissions=await mealplanRights(env,who);
    return secure(json({enabled:true,allowed:permissions.includes('module'),admin:who.p.role==='admin',permissions}));
   }
   if(['/apps/mealplan','/apps/mealplan-access'].includes(path)&&['GET','HEAD'].includes(req.method)){
    const who=await session();
    if(!mealplanEnabled(env))throw new Problem(503,'Meal Plan Beta belum diaktifkan.');
    const adminPage=path==='/apps/mealplan-access';
    if(adminPage?who.p.role!=='admin':!(await mealplanRights(env,who)).includes('module'))throw new Problem(403,'Izin Meal Plan tidak diberikan.');
    const response=await asset(env,origin,adminPage?'/private/mealplan-access.html':'/private/mealplan.html',req.method);
    if(req.method==='HEAD')return securePage(response,CSP,env,req.method);
    const safeUid=String(who.uid).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const html=decorateEnvironment((await response.text()).replace(/<head>/i,()=>'<head><meta name="sipapi-user" content="'+safeUid+'">'),env,'mealplan');
    return securePage(new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}),CSP,env,req.method,who);
   }
   if(path==='/api/admin/usernames'){
    const b=await bodyJson(req,origin);const who=await session();
    if(who.p.role!=='admin'||who.p.active!==true)throw new Problem(403,'Hanya administrator aktif.');
    return secure(json(await manage(b,who,env)));
   }
   if(path==='/api/session'&&req.method==='POST'){
    const b=await bodyJson(req,origin);
    const who=await verify(b.idToken,env);
    if(b.expectedUid!==undefined&&b.expectedUid!==who.uid)throw new Problem(403,'Akun berubah.');
    if(b.remember!==undefined&&typeof b.remember!=='boolean')throw new Problem(400,'Pilihan sesi tidak valid.');
    if(b.intent!==undefined&&!['login','renew'].includes(b.intent))throw new Problem(400,'Operasi sesi tidak valid.');
    // A background renewal may not replace a different currently authenticated browser session.
    if(req.headers.get('cookie')){
     let current=null;
     try{current=await verify(await read(req.headers.get('cookie'),env.SESSION_SECRET_V2),env);}
     catch(e){if(!(e instanceof Problem)||![401,403].includes(e.status))throw e;}
     if(current&&(current.uid!==who.uid||current.claims?.auth_time!==who.claims?.auth_time)){
      if(b.intent!=='login'||!Number.isInteger(who.claims?.auth_time)||Math.floor(Date.now()/1000)-who.claims.auth_time>=300)throw new Problem(409,'Akun sesi berubah. Masuk kembali dari portal.');
     }
    }
    // Validate freshness and signing configuration before creating any policy record.
    await issue(who,env.SESSION_SECRET_V2,undefined,{remember:true});
    const policy=await sessionControl(env,who,b.intent==='renew'?'check':'open',b.remember===true);
    const cookie=await issue(who,env.SESSION_SECRET_V2,undefined,{remember:policy.remember});
    if(who.claims&&Number.isInteger(who.claims.auth_time))try{await sessionActivity(env,{action:'record',uid:who.uid,name:who.p.name,authTime:who.claims.auth_time,provider:who.claims.firebase?.sign_in_provider});}catch{/* login is not blocked by unavailable audit storage */}
    return secure(json({ok:true,uid:who.uid,authTime:who.claims?.auth_time},200,{'Set-Cookie':cookie}));
   }
   if(path==='/api/admin/login-history'){
    await bodyJson(req,origin);const who=await session();if(who.p.role!=='admin')throw new Problem(403,'Hanya administrator.');
    return secure(await sessionActivity(env,{action:'list'}));
   }
   if(path==='/api/admin/database-inspection'){
    const who=await session(),b=await bodyJson(req,origin,4096);return secure(json(await inspectDatabase(env,who,b)));
   }
   if(path==='/api/nutrition-formulas'){
    const b=await bodyJson(req,origin,50000),who=await session(),p=who.p;
    if(p.active!==true||p.accessAsuhan!==true||(b.action!=='read'&&(p.role!=='admin'||p.readOnlyAsuhan===true)))throw new Problem(403,'Akses rumus kebutuhan tidak diberikan.');
    const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName('sipapi-nutrition-formulas-v147'));
    return secure(await obj.fetch('https://internal.invalid/nutrition-formulas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,actor:{uid:who.uid,admin:p.role==='admin',asuhan:true,readOnly:p.readOnlyAsuhan===true}})}));
   }
   if(path==='/api/clinical-references'){
    const b=await bodyJson(req,origin,120000),who=await session(),p=who.p;
    if(p.accessAsuhan!==true&&p.accessNcp!==true)throw new Problem(403,'Akses referensi tidak diberikan.');
    if(b.action!=='read'&&(p.role!=='admin'||p.accessAsuhan!==true||p.readOnlyAsuhan===true))throw new Problem(403,'Hak administrasi referensi tidak diberikan.');
    if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Referensi tidak tersedia.');
    const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName('sipapi-clinical-references-v147'));
    return secure(await obj.fetch('https://internal.invalid/clinical-references',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,actor:{uid:who.uid,admin:p.role==='admin',asuhan:p.accessAsuhan===true,ncp:p.accessNcp===true,readOnly:p.readOnlyAsuhan===true}})}));
   }
   if(path==='/apps/clinical-references'&&['GET','HEAD'].includes(req.method)){
    const who=await session();if(who.p.role!=='admin'||who.p.accessAsuhan!==true||who.p.readOnlyAsuhan===true)throw new Problem(403,'Hak administrasi referensi tidak diberikan.');
    const response=await asset(env,origin,'/private/clinical-references.html',req.method);
    if(req.method==='HEAD')return securePage(response,CSP,env,req.method);
    const safeUid=who.uid.replace(/[^a-zA-Z0-9_-]/g,'');
    const html=(await response.text()).replace(/<head>/i,()=>'<head><meta name="sipapi-user" content="'+safeUid+'">');
    return securePage(new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}),CSP,env,req.method,who);
   }
   if(path==='/api/instalasi/lab-catalog'){
    const b=await bodyJson(req,origin,40000),who=await session(),p=who.p;
    if(p.active!==true||p.accessAsuhan!==true||!['personal','shared'].includes(b.kind))throw new Problem(403,'Akses asuhan tidak diberikan.');
    if(b.action!=='list'&&(p.readOnlyAsuhan===true||b.kind==='shared'&&p.role!=='admin'))throw new Problem(403,'Hak tulis tidak diberikan.');
    if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Layanan pemeriksaan tidak tersedia.');
    const id=b.kind==='personal'?'adult-lab-catalog:'+who.uid:'adult-lab-catalog-shared';
    const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName(id));
    return secure(await obj.fetch('https://internal.invalid/adult-lab-catalog',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,actor:{uid:who.uid,admin:p.role==='admin',asuhan:true,readOnly:p.readOnlyAsuhan===true}})}));
   }
   if(path==='/api/instalasi/pes-preferences'){
    const b=await bodyJson(req,origin,8192),who=await session();
    if(who.p.accessAsuhan!==true||!['personal','shared'].includes(b.kind))throw new Problem(403,'Akses asuhan tidak diberikan.');
    if(b.action!=='list'&&(who.p.readOnlyAsuhan===true||b.kind==='shared'&&who.p.role!=='admin'))throw new Problem(403,'Hak tulis tidak diberikan.');
    if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Layanan referensi tidak tersedia.');
    const id=b.kind==='personal'?'adult-pes-favorites:'+who.uid:'adult-pes-templates';
    const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName(id));
    return secure(await obj.fetch('https://internal.invalid/instalasi-pes-preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,uid:who.uid,admin:who.p.role==='admin',readOnly:who.p.readOnlyAsuhan===true})}));
   }
   if(path==='/api/instalasi/draft'){
    const b=await bodyJson(req,origin,256000),who=await session();
    if(who.p.accessAsuhan!==true||who.p.readOnlyAsuhan===true)throw new Problem(403,'Akses penyimpanan draf tidak diberikan.');
    if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Layanan draf tidak tersedia.');
    const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName('adult-draft-v1:'+who.uid));
    return secure(await obj.fetch('https://internal.invalid/instalasi-draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,uid:who.uid})}));
   }
   if(path==='/api/logout'){
    const b=await bodyJson(req,origin,8192),expected=b.expectedUid??req.headers.get('X-SIPAPI-User');
    if(expected!==null&&expected!==undefined&&(typeof expected!=='string'||!expected||expected.length>128))throw new Problem(400,'UID sesi tidak valid.');
    let tokenWho=null,cookieWho=null;
    // A fresh Firebase token can revoke the authentication event even when its short cookie expired.
    if(b.idToken!==undefined){
     if(!expected)throw new Problem(400,'UID sesi diperlukan.');
     try{tokenWho=await verify(b.idToken,env);}catch(e){if(!(e instanceof Problem)||![401,403].includes(e.status))throw e;}
    }
    if(req.headers.get('cookie')){
     try{cookieWho=await verify(await read(req.headers.get('cookie'),env.SESSION_SECRET_V2),env);}
     catch(e){if(!(e instanceof Problem)||![401,403].includes(e.status))throw e;}
    }
    if(expected&&[tokenWho,cookieWho].some(w=>w&&w.uid!==expected))throw new Problem(409,'Akun sesi berubah.');
    if(tokenWho&&cookieWho&&(tokenWho.uid!==cookieWho.uid||tokenWho.claims?.auth_time!==cookieWho.claims?.auth_time))throw new Problem(409,'Akun sesi berubah.');
    const who=tokenWho||cookieWho;
    if(b.expectedAuthTime!==undefined){
     if(!expected||!Number.isInteger(b.expectedAuthTime)||b.expectedAuthTime<=0)throw new Problem(400,'Identitas sesi tidak valid.');
     if([tokenWho,cookieWho].some(w=>w&&w.claims?.auth_time!==b.expectedAuthTime))throw new Problem(409,'Peristiwa sesi berubah.');
    }
    if(who)await sessionControl(env,who,'revoke');
    return secure(json({ok:true,revoked:!!who},200,{'Set-Cookie':clearCookie()}));
   }
   if(path==='/api/uat-offline'&&req.method==='GET'){const who=await session();return secure(json({enabled:offlineEnabled(env),uid:who.uid}));}
   if(path==='/api/ui-settings'){const b=await bodyJson(req,origin,16384),who=await session();return secure(await fetchSettings(env,who,b));}
   if(path==='/cms'&&['GET','HEAD'].includes(req.method)){
    if(!cmsEnabled(env))throw new Problem(404,'CMS Foundation belum aktif.');
    const who=await session();requireCms(env,who.p);
    const actor={...navigationActor(who.p),uid:who.uid,cmsFoundation:true,databaseInspection:databaseInspectionEnabled(env),mealplanAdmin:mealplanEnabled(env),mealplan:await mealplanNavigationAllowed(env,who,null)};
    const nonce=encode64(crypto.getRandomValues(new Uint8Array(18)));
    const csp=CSP.replace("script-src 'unsafe-inline'","script-src 'nonce-"+nonce+"'").replace("style-src 'unsafe-inline' https://fonts.googleapis.com","style-src 'unsafe-inline'").replace("font-src https://fonts.gstatic.com","font-src 'self'");
    return secure(new Response(req.method==='HEAD'?null:decorateSessionHtml(renderPage('cms',actor,nonce,cmsV150Enabled(env)),csp,who),{headers:{'Content-Type':'text/html; charset=utf-8'}}),csp);
   }
   if(path==='/api/session'&&req.method==='GET'){
    const {uid,p,claims}=await session(),view=new URL(req.url).searchParams.get('view');
    if(view!==null){
     if(view==='cms')requireCms(env,p);
     else if(view==='status-gizi-anak-remaja')requireAnak(env,p);
     else if(Object.hasOwn(RIGHTS,view))requireApp(p,view);
     else if(!canViewInstalasi(view,{...instalasiActor({uid,p},{includeMonitoring:true}),databaseInspection:databaseInspectionEnabled(env),...(['katalog','rumus'].includes(view)?await navigationSettings(env,{uid,p}):{})}))throw new Problem(403,'Akses halaman tidak diberikan.');
    }
    return secure(json({ok:true,uid,authTime:claims?.auth_time,access:accessStamp(navigationActor(p))}));
   }
   if(app&&['GET','HEAD'].includes(req.method)){
    const who=await session(),{p,uid}=who;requireApp(p,app[1]);
    const response=await asset(env,origin,'/private/'+app[1]+'.html',req.method);
    if(req.method==='HEAD')return securePage(response,CSP,env,req.method);
    const safeUid=String(uid).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const readonly=app[1]==='status-gizi'&&p.readOnlyApp2===true;
    let html=(await response.text()).replace(/<head>/i,()=>'<head><meta name="sipapi-user" content="'+safeUid+'"><meta name="sipapi-view" content="'+app[1]+'"><meta name="sipapi-access" content="'+accessStamp(navigationActor(p))+'"><meta name="sipapi-readonly-app2" content="'+readonly+'">');
    if(app[1]==='status-gizi')html=decorateEnvironment(html,env,'status-gizi');
    if(app[1]==='status-gizi'&&offlineEnabled(env)){
     for(const [name,info] of Object.entries(GROWTH_CHARTS)){
      const chart=await asset(env,origin,'/private/growth-charts/'+name,'GET');
      const bytes=new Uint8Array(await chart.arrayBuffer());let encoded='';
      for(let offset=0;offset<bytes.length;offset+=0x6000)encoded+=btoa(String.fromCharCode(...bytes.subarray(offset,offset+0x6000)));
      html=html.replaceAll('/api/growth-chart/'+name,'data:'+info.contentType+';base64,'+encoded);
     }
    }
    const navSettings=await navigationSettings(env,{uid,p});
    if(html.includes('<!--SIPAPI_NAV-->')){
     const mealplan=app[1]!=='ncp'&&await mealplanNavigationAllowed(env,{uid,p},navSettings);
     html=html.replace('<!--SIPAPI_NAV-->',()=>renderNavigation({...navigationActor(p),...navSettings,mealplan,anakRemaja:app[1]!=='ncp'&&canAnak(env,p),pediatricAdime:app[1]!=='ncp'&&pediatricAdimeEnabled(env),databaseInspection:databaseInspectionEnabled(env)},app[1])).replace(/<\/head>/i,navigationStyle+'</head>');
    }
    return securePage(new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}),CSP,env,req.method,who);
   }
   const check=/^\/api\/check\/(ncp|status-gizi)$/.exec(path);
   if(check&&req.method==='GET'){const {p}=await session();requireApp(p,check[1]);return secure(json({ok:true}));}
   if(instalasi&&['GET','HEAD'].includes(req.method)){
    const who=await session();const navSettings=await navigationSettings(env,who);
    const actor={...instalasiActor(who,{includeMonitoring:true}),...navSettings,anakRemaja:canAnak(env,who.p),cmsFoundation:cmsEnabled(env)&&who.p.role==='admin',pediatricAdime:pediatricAdimeEnabled(env),pediatricMode:pediatricMode(env),databaseInspection:databaseInspectionEnabled(env),mealplan:req.method==='GET'&&await mealplanNavigationAllowed(env,who,navSettings)};
    const {response,csp}=instalasiPage(req,actor);
    return securePage(response,csp,env,req.method,who);
   }
   if(path.startsWith('/api/instalasi/rpc/')){
    const match=/^\/api\/instalasi\/rpc\/([A-Za-z][A-Za-z0-9]*)$/.exec(path);
    if(!match)throw new Problem(404,'Fungsi tidak ditemukan.');
    if(req.headers.get('Sec-Fetch-Site')&&req.headers.get('Sec-Fetch-Site')!=='same-origin')throw new Problem(403,'Asal permintaan tidak diizinkan.');
    const b=await bodyJson(req,origin,['hitungGiziDewasa','previewGiziDewasa','saveAsuhanPediatrik','previewAsuhanPediatrik'].includes(match[1])?256000:65536);
    const who=await session();
    const operation=requestOperation(req,env,['hitungGiziDewasa','saveTemperatureRecord'].includes(match[1]));
    return secure(await instalasiRpc(match[1],b.args,who,env,{resolveActor,execute:executeInstalasi,operation}));
   }
   if(path==='/api/pasien'){
    const b=await bodyJson(req,origin);const who=await session();requireApp(who.p,'status-gizi');
    if(!API_ACTIONS.includes(b.action)||!Array.isArray(b.args))throw new Problem(400,'Operasi tidak dikenal.');
    if(b.action==='savePatient'&&who.p.readOnlyApp2===true)throw new Problem(403,'Akun hanya dapat melihat data pemantauan.');
    const actor=b.action==='savePatient'?await resolveActor(who.uid,env):undefined;
    const operation=requestOperation(req,env,b.action==='savePatient');
    return secure(await internal(env,{action:b.action,args:b.args,actor,operation}));
   }
   if(path==='/api/admin/lock'){
    const b=await bodyJson(req,origin);const {p}=await session();requireApp(p,'status-gizi');
    if(p.role!=='admin'||(b.action==='clear'&&p.readOnlyApp2===true))throw new Problem(403,'Hanya administrator dengan akses tulis.');
    if(!['status','clear'].includes(b.action))throw new Problem(400,'Operasi tidak dikenal.');
    return secure(await internal(env,{action:b.action==='status'?'lockStatus':'lockClear',id:b.id,confirmation:b.confirmation}));
   }
   // No fallback to ASSETS: even guessed /private/* paths fail closed.
   return secure(json({error:'Halaman tidak ditemukan.'},404));
  }catch(e){
   if((app||instalasi||path==='/apps/mealplan'||path==='/apps/mealplan-access')&&e instanceof Problem&&[401,403].includes(e.status))return secure(new Response(null,{status:303,headers:{Location:'/'}}));
   if(e instanceof InstalasiError)return secure(json({error:e.message},e.status));
   return secure(errorResponse(e));
  }
 };
}
const handler=makeWorker();
export default {fetch:handler};
export class SheetsDatabase {
 constructor(ctx,env,{makeTransport=sheetsTransport}={}){this.ctx=ctx;this.env=env;this.makeTransport=makeTransport;}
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
 async alarm(){await usernameAlarm(this.ctx.storage);await sessionPolicyAlarm(this.ctx.storage);}
 async fetch(req){
  if(new URL(req.url).pathname==='/anak-remaja-uat')return anakInternal(req,this.env,{acquire:()=>this.acquire(),release:t=>this.release(t)},{storeFactory:e=>new AnakStore(e,this.makeTransport(e))});
  if(new URL(req.url).pathname==='/session-policy')return privateSessionPolicy(this.ctx.storage,req);
  if(new URL(req.url).pathname==='/session-audit')return privateExtended(this.ctx.storage,req,'login');
  if(['/username-registry','/username-rate'].includes(new URL(req.url).pathname))return usernameInternal(this.ctx.storage,req);
  try{
   if(req.method!=='POST'||new URL(req.url).pathname!=='/rpc')throw new Problem(404,'Operasi tidak tersedia.');
   const {action,args,id,confirmation,actor,operation}=await req.json();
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
   const api=makeSheets({transport:this.makeTransport(this.env),restrictUnderFive:anakEnabled(this.env),lock:{acquire:()=>this.acquire(),release:t=>this.release(t)}});
   if(operation&&(!offlineEnabled(this.env)||action!=='savePatient'))throw new Problem(403,'Antrean tidak diizinkan.');
   const result=await onceOffline(this.ctx.storage,operation,actor?.uid,action,args,()=>api.dispatch(action,args,actor),r=>r?.status==='ok');
   return json({ok:true,result});
  }catch(e){return errorResponse(e);}
 }
}
