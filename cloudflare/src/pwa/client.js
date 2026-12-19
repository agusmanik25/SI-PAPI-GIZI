// Inline client uses the existing page CSP (nonce on Instalasi), without adding script origins.
export const PWA_CLIENT=String.raw`(()=>{
'use strict';
if(typeof window==='undefined'||!window.isSecureContext||window.top!==window.self)return;
const portal=['/','/index.html'].includes(location.pathname);
let registration=null,installEvent=null,lastCheck=0,updateBusy=false,updateReady=false,controllerChanged=false,registrationFailed=false;
const panel=document.createElement('aside');panel.id='sipapi-pwa-panel';panel.className=portal?'sipapi-pwa-portal':'sipapi-pwa-private';panel.setAttribute('aria-label','Status aplikasi');
const css=document.createElement('style');css.textContent='#sipapi-pwa-panel{box-sizing:border-box;font:12px/1.45 system-ui,sans-serif;color:#143b38;background:#f1f7f5;border:1px solid #c7ded7;border-radius:10px;padding:6px 10px;display:flex;align-items:center;flex-wrap:wrap;gap:7px;max-width:calc(100vw - 20px)}#sipapi-pwa-panel.sipapi-pwa-portal{margin:8px auto;width:max-content}#sipapi-pwa-panel.sipapi-pwa-private{position:fixed;bottom:8px;left:8px;z-index:40;pointer-events:none;max-width:min(320px,calc(100vw - 20px));box-shadow:0 2px 8px #0002}#sipapi-pwa-panel button{font:inherit;border:1px solid #a7c9be;border-radius:6px;background:white;color:#07574e;padding:4px 8px;cursor:pointer}#sipapi-pwa-panel button[hidden]{display:none!important}#sipapi-pwa-panel span{overflow-wrap:anywhere}#sipapi-pwa-panel [data-offline=true]{color:#9a3412;font-weight:700}@media print{#sipapi-pwa-panel{display:none!important}}';
document.head.append(css);
const connectivity=document.createElement('span');connectivity.setAttribute('role','status');
const status=document.createElement('span');status.setAttribute('role','status');
const install=document.createElement('button');install.type='button';install.textContent='Instal aplikasi';install.hidden=!portal;
const update=document.createElement('button');update.type='button';update.textContent='Aktifkan pembaruan';update.hidden=true;
const reload=document.createElement('button');reload.type='button';reload.textContent='Muat ulang portal';reload.hidden=true;
panel.append(connectivity,status,install,update,reload);
if(portal)document.body.prepend(panel);else document.body.append(panel);
const installed=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function render(){
 const online=navigator.onLine!==false;connectivity.textContent=online?'Online (jaringan)':'Offline — perlu koneksi';connectivity.dataset.offline=String(!online);
 install.hidden=!portal||installed();
 update.hidden=!portal||!updateReady||!online;
 reload.hidden=!portal||!controllerChanged||!online;
 status.textContent=registrationFailed?'PWA tidak tersedia; gunakan portal biasa.':updateReady?(portal?'Pembaruan siap. Simpan pekerjaan sebelum mengaktifkan.':'Pembaruan siap; simpan pekerjaan, lalu kembali ke portal.'):controllerChanged?(portal?'Pembaruan aktif. Muat ulang setelah pekerjaan tersimpan.':'Versi baru aktif; halaman ini tidak dimuat ulang. Simpan dahulu.'):'';
}
window.addEventListener('beforeinstallprompt',e=>{if(!portal)return;e.preventDefault();installEvent=e;render();});
window.addEventListener('appinstalled',()=>{installEvent=null;render();});
install.addEventListener('click',async()=>{
 if(installEvent){const event=installEvent;installEvent=null;try{await event.prompt();await event.userChoice;}catch{}}
 else window.alert('Jika browser mendukung: buka menu browser → Instal aplikasi / Tambahkan ke layar utama. Di Safari iPhone/iPad: Bagikan → Tambahkan ke Layar Utama.');
 render();
});
function waiting(){if(registration?.waiting&&navigator.serviceWorker.controller)updateReady=true;render();}
function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed')waiting();if(worker.state==='redundant')render();});}
async function check(force=false){
 if(!registration||updateBusy||navigator.onLine===false||document.visibilityState==='hidden')return;
 if(!force&&Date.now()-lastCheck<30000)return;
 lastCheck=Date.now();updateBusy=true;
 try{await registration.update();waiting();}catch{/* ordinary network path remains available */}finally{updateBusy=false;}
}
update.addEventListener('click',()=>{
 if(!portal||!registration?.waiting||!window.confirm('Pastikan pekerjaan di portal dan tab lain telah tersimpan. Aktifkan pembaruan? Tidak ada tab yang dimuat ulang otomatis.'))return;
 registration.waiting.postMessage({type:'SIPAPI_ACTIVATE_RELEASE'});update.disabled=true;setTimeout(()=>{update.disabled=false;waiting();},5000);
});
reload.addEventListener('click',()=>{
 if(portal&&window.confirm('Pastikan semua perubahan di portal telah disimpan. Muat ulang halaman sekarang?'))location.reload();
});
window.addEventListener('online',()=>{render();void check(true);});window.addEventListener('offline',render);
window.addEventListener('focus',()=>{render();void check();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden'){render();void check();}});
render();
if(!('serviceWorker' in navigator)){registrationFailed=true;render();return;}
let hadController=!!navigator.serviceWorker.controller;
navigator.serviceWorker.addEventListener('controllerchange',()=>{
 if(hadController||updateReady){controllerChanged=true;updateReady=false;}hadController=!!navigator.serviceWorker.controller;render();
 // No reload, navigation, form handling, or writes on this event.
});
navigator.serviceWorker.register('/service-worker.js',{scope:'/',updateViaCache:'none'}).then(r=>{
 registration=r;r.addEventListener('updatefound',()=>watch(r.installing));watch(r.installing);waiting();void check(true);
 setInterval(()=>void check(),300000);
}).catch(()=>{registrationFailed=true;render();});
})();`;
