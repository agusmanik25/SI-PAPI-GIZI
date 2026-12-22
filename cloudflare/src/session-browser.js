// Server-backed session stamp. No token, patient data, or credentials enter browser storage.
// Existing protected source templates (including NCP) remain byte-identical.
export function protectedSessionClient(stamp){
 const key='sipapi.logout.event.v1';
 let busy=false,closed=false,checking=false;
 const matches=x=>x&&x.uid===stamp.uid&&x.authTime===stamp.authTime;
 const readSignal=()=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
 function leave(fragment='sesi-berakhir'){
  if(closed)return;closed=true;
  document.documentElement.style.visibility='hidden';
  location.replace('/#'+fragment);
 }
 function publish(){try{localStorage.setItem(key,JSON.stringify({...stamp,at:Date.now()}));}catch{}}
 window.addEventListener('storage',e=>{if(e.key===key){try{if(matches(JSON.parse(e.newValue)))leave();}catch{}}});
 async function verify(){
  if(closed||busy||checking||document.hidden)return;
  if(matches(readSignal())){leave();return;}
  checking=true;
  try{
   const r=await fetch('/api/session',{credentials:'same-origin',cache:'no-store',headers:{'X-SIPAPI-User':stamp.uid}});
   if(r.status===403){leave();return;}
   if(r.status===401){
    // Do not race existing iframe renewal of a short-lived cookie.
    if(typeof window.sipapiRenewSession!=='function')leave();
    return;
   }
   if(r.ok&&!matches(await r.json()))leave('sesi-berubah');
   // Existing per-module guards handle connection errors/access changes. Do not revoke on network failure.
  }catch{}finally{checking=false;}
 }
 window.addEventListener('focus',verify);
 window.addEventListener('pageshow',verify);
 document.addEventListener('visibilitychange',verify);
 document.addEventListener('click',async e=>{
  const a=e.target?.closest?.('a[href="/#keluar"]');
  if(!a||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(busy||closed)return;
  busy=true;a.setAttribute('aria-busy','true');
  try{
   const r=await fetch('/api/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-SIPAPI-User':stamp.uid},body:JSON.stringify({expectedUid:stamp.uid,expectedAuthTime:stamp.authTime})});
   if(r.status===409){leave('sesi-berubah');return;}
   if(!r.ok||(await r.json()).revoked!==true)throw Error('unconfirmed');
   publish();leave();
  }catch{window.alert('Logout belum terkonfirmasi. Coba kembali saat koneksi normal; jangan tinggalkan perangkat bersama.');}
  finally{busy=false;a.removeAttribute('aria-busy');}
 },true);
 if(matches(readSignal()))leave();
}
export function decorateSessionHtml(html,csp,who){
 const uid=who?.uid,authTime=who?.claims?.auth_time;
 if(typeof uid!=='string'||!Number.isInteger(authTime))return html;
 const nonce=csp.match(/script-src 'nonce-([A-Za-z0-9_+/=\-]+)'/)?.[1];
 if(csp.includes("script-src 'nonce-")&&!nonce)throw Error('Nonce sesi tidak tersedia');
 const stamp=JSON.stringify({uid,authTime}).replace(/</g,'\\u003c');
 return html.replace(/<\/head>/i,()=>'<script'+(nonce?' nonce="'+nonce+'"':'')+'>('+protectedSessionClient.toString()+')('+stamp+');</script></head>');
}
