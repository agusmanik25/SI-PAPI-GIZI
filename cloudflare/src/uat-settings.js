import {Problem,json,errorResponse} from './errors.js';
export const MENU_KEYS=Object.freeze(['home','ncp','app2','asuhan','antropometri','suhu','mealplan','katalog']);
const fresh=()=>({revision:0,menus:Object.fromEntries(MENU_KEYS.map(k=>[k,true])),catalog:{}});
export async function settingsInternal(storage,req){
 try {
  return await settingsInternalImpl(storage,req);
 } catch(e) {
  if(e instanceof Problem) return errorResponse(e);
  throw e;
 }
}
async function settingsInternalImpl(storage,req){
 if(req.method!=='POST')throw new Problem(403,'Akses ditolak.');
 const {action,actor,menus,revision,target,allowed,limit=50,before,filter='all'}=await req.json();
 if(!actor||typeof actor.uid!=='string'||!actor.uid||actor.uid.length>128)throw new Problem(403,'Akses ditolak.');
 const key='ui-settings-v147';
 const safe=s=>({revision:s.revision,menus:s.menus,catalog:s.catalog[actor.uid]!==false});
 if(action==='read')return json(safe((await storage.get(key))||fresh()));
 if(actor.admin!==true)throw new Problem(403,'Hanya administrator.');
 if(action==='audit-read'){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50)
   throw new Problem(400,'Batas catatan tidak valid.');
  if(before!==undefined&&(!Number.isSafeInteger(before)||before<1))
   throw new Problem(400,'Cursor tidak valid.');
  if(!['all','save','catalog'].includes(filter))
   throw new Problem(400,'Filter tidak valid.');

  const state=(await storage.get(key))||fresh();
  const latest=state.revision;
  const start=Math.min(latest,before===undefined?latest:before-1);
  const entries=[];
  let cursor=start;

  while(cursor>0&&start-cursor<100&&entries.length<limit){
   const record=await storage.get(`ui-settings-audit:${cursor}`);
   if(record&&['save','catalog'].includes(record.action)&&
      (filter==='all'||record.action===filter)){
    entries.push({
     uid:record.uid,
     action:record.action,
     revision:record.revision,
     at:record.at,
     ...(record.action==='save'
      ?{menus:Object.fromEntries(MENU_KEYS.map(k=>[k,record.menus?.[k]]))}
      :{target:record.target,allowed:record.allowed})
    });
   }
   cursor--;
  }

  return json({
   revision:latest,
   entries,
   nextBefore:cursor>0?cursor+1:null
  },200,{'Cache-Control':'no-store'});
 }

 if(action==='admin-read'){const s=(await storage.get(key))||fresh();return json({...safe(s),catalogOverrides:s.catalog});}
 if(action!=='save'&&action!=='catalog')throw new Problem(400,'Operasi tidak dikenal.');
 return storage.transaction(async tx=>{
  const s=(await tx.get(key))||fresh();
  if(s.revision!==revision)throw new Problem(409,'Pengaturan berubah. Muat ulang.');
  if(action==='save'){
   if(!menus||Object.keys(menus).length!==MENU_KEYS.length||MENU_KEYS.some(k=>typeof menus[k]!=='boolean'))throw new Problem(400,'Pilihan menu tidak valid.');
   s.menus=Object.fromEntries(MENU_KEYS.map(k=>[k,menus[k]]));
  }else{
   if(typeof target!=='string'||!/^[-_a-zA-Z0-9]{1,128}$/.test(target)||typeof allowed!=='boolean')throw new Problem(400,'Pengguna tidak valid.');
   if(allowed)delete s.catalog[target];else{if(Object.keys(s.catalog).length>=1000&&!Object.hasOwn(s.catalog,target))throw new Problem(400,'Batas pengaturan tercapai.');s.catalog[target]=false;}
  }
  ++s.revision;await tx.put(key,s);await tx.put(`ui-settings-audit:${s.revision}`,{uid:actor.uid,action,revision:s.revision,at:new Date().toISOString(),...(action==='save'?{menus:s.menus}:{target,allowed})});return json({...safe(s),catalogOverrides:s.catalog});
 });
}
export const stagingSettingsEnabled=env=>env?.UAT_UI_SETTINGS==='true'&&env?.FIREBASE_PROJECT_ID==='si-papi-gizi-staging'&&env?.APP_ORIGIN==='https://si-papi-gizi-staging.agusmanik25.workers.dev';
export const productionSettingsEnabled=env=>env?.PRODUCTION_UI_SETTINGS==='true'&&env?.FIREBASE_PROJECT_ID==='si-papigizi'&&env?.APP_ORIGIN==='https://si-papigizi.web.id';
export const settingsEnabled=env=>stagingSettingsEnabled(env)||productionSettingsEnabled(env);
export async function fetchSettings(env,who,body={action:'read'}){
 if(!settingsEnabled(env))throw new Problem(503,'Pengaturan tampilan belum diaktifkan pada lingkungan ini.');

 if(body.action==='audit-read'&&!stagingSettingsEnabled(env))
  throw new Problem(403,'Audit Log Viewer belum diaktifkan.');
 if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Pengaturan tampilan belum tersedia.');
 const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName('sipapi-ui-settings-v147'));
 return obj.fetch('https://internal.invalid/ui-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,actor:{uid:who.uid,admin:who.p.role==='admin'}})});
}
export async function navigationSettings(env,who){
 if(!settingsEnabled(env))return {menus:{},catalog:true};
 try{const r=await fetchSettings(env,who);if(r.ok)return await r.json();}catch{}
 return {menus:{},catalog:false};
}
