import {Problem,json} from './errors.js';
export const MENU_KEYS=Object.freeze(['home','ncp','app2','asuhan','antropometri','suhu','mealplan','katalog']);
const fresh=()=>({revision:0,menus:Object.fromEntries(MENU_KEYS.map(k=>[k,true])),catalog:{}});
export async function settingsInternal(storage,req){
 if(req.method!=='POST')throw new Problem(403,'Akses ditolak.');
 const {action,actor,menus,revision,target,allowed}=await req.json();
 if(!actor||typeof actor.uid!=='string'||!actor.uid||actor.uid.length>128)throw new Problem(403,'Akses ditolak.');
 const key='ui-settings-v147';
 const safe=s=>({revision:s.revision,menus:s.menus,catalog:s.catalog[actor.uid]!==false});
 if(action==='read')return json(safe((await storage.get(key))||fresh()));
 if(actor.admin!==true)throw new Problem(403,'Hanya administrator.');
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
  ++s.revision;await tx.put(key,s);return json({...safe(s),catalogOverrides:s.catalog});
 });
}
export const settingsEnabled=env=>env?.UAT_UI_SETTINGS==='true'&&env?.FIREBASE_PROJECT_ID==='si-papi-gizi-staging'&&env?.APP_ORIGIN==='https://si-papi-gizi-staging.agusmanik25.workers.dev';
export async function fetchSettings(env,who,body={action:'read'}){
 if(!settingsEnabled(env))throw new Problem(503,'Pengaturan tampilan belum diaktifkan di staging.');
 if(!env.INSTALASI_WRITE_LOCK)throw new Problem(503,'Pengaturan tampilan belum tersedia.');
 const obj=env.INSTALASI_WRITE_LOCK.get(env.INSTALASI_WRITE_LOCK.idFromName('sipapi-ui-settings-v147'));
 return obj.fetch('https://internal.invalid/ui-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,actor:{uid:who.uid,admin:who.p.role==='admin'}})});
}
export async function navigationSettings(env,who){
 if(!settingsEnabled(env))return {menus:{},catalog:true};
 try{const r=await fetchSettings(env,who);if(r.ok)return await r.json();}catch{}
 return {menus:{},catalog:false};
}
