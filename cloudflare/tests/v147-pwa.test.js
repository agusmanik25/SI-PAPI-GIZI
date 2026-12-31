import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {makeWorker} from '../src/worker.js';
import {PWA_ASSETS,decoratePwaHtml,pwaCsp,RETIRE_SCRIPT} from '../src/pwa/routes.js';
const origin='https://example.test',assetRoot=new URL('../assets/',import.meta.url);
const file=path=>readFileSync(new URL(path.slice(1),assetRoot));
const script=file('/service-worker.js').toString();
const pinned=JSON.parse(script.match(/const PUBLIC=Object.freeze\((.*)\);/)[1]);
const release=JSON.parse(script.match(/const RELEASE=(.*);/)[1]);
const cacheName='sipapi-pwa-public-v1-'+release;
function harness({failPath,corruptPath}={}){
 const events={},store=new Map([['other-cache',new Map()],['sipapi-pwa-public-v1-old',new Map()]]),requests=[];
 let claims=0,skips=0,offline=false,code=200;
 const caches={async open(name){if(!store.has(name))store.set(name,new Map());const map=store.get(name);return {match:async req=>map.get(req.url)?.clone(),put:async(req,res)=>map.set(req.url,res.clone()),delete:async req=>map.delete(req.url)}},keys:async()=>[...store.keys()],delete:async name=>store.delete(name)};
 const self={location:{origin},addEventListener:(name,cb)=>events[name]=cb,clients:{claim:async()=>{claims++}},skipWaiting:async()=>{skips++}};
 const fetch=async(req,options)=>{const path=new URL(req.url).pathname;requests.push({req,path,options});if(offline||failPath===path)throw Error('offline');if(path==='/')return new Response('server access decision',{status:code});return new Response(corruptPath===path?'bad':file(path),{headers:{'Content-Type':pinned[path].type}})};
 vm.runInNewContext(script,{self,caches,fetch,URL,Request,Response,crypto:webcrypto,Uint8Array,Object,Error});
 async function event(name,extra={}){let work;events[name]({waitUntil:p=>work=p,...extra});return work;}
 function request(path,{method='GET',mode='navigate',headers=new Headers(),base=origin}={}){let result;events.fetch({request:{method,mode,headers,url:base+path},respondWith:r=>result=r});return result;}
 return {event,request,store,requests,setOffline:v=>offline=v,setCode:v=>code=v,claims:()=>claims,skips:()=>skips};
}
test('manifest is standalone with valid 192, 512, maskable PNG; exact allowlist hashes and release',()=>{
 const m=JSON.parse(file('/pwa/manifest.webmanifest'));assert.equal(m.id,'/');assert.equal(m.start_url,'/');assert.equal(m.scope,'/');assert.equal(m.display,'standalone');assert.equal(m.icons.length,3);
 for(const icon of m.icons){const png=file(icon.src);assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),Number(icon.sizes.split('x')[0]));assert.equal(png.readUInt32BE(20),Number(icon.sizes.split('x')[1]));}
 assert.equal(m.icons.filter(i=>i.purpose==='maskable').length,1);
 assert.deepEqual(Object.keys(pinned).sort(),Object.keys(PWA_ASSETS).filter(x=>x!=='/service-worker.js').sort());
 for(const [path,meta] of Object.entries(pinned))assert.equal(meta.sha256,createHash('sha256').update(file(path)).digest('hex'));
 assert.match(release,/^1\.4\.7-[0-9a-f]{20}$/);
});
test('install verifies assets and does not skip waiting; activate removes only own old caches',async()=>{
 const h=harness();await h.event('install');assert.equal(h.skips(),0);assert.equal(h.store.get(cacheName).size,Object.keys(pinned).length);
 assert(h.requests.every(x=>x.req.credentials==='omit'&&x.req.redirect==='error'&&x.req.cache==='no-store'));
 await h.event('activate');assert.equal(h.claims(),1);assert(h.store.has('other-cache'));assert(!h.store.has('sipapi-pwa-public-v1-old'));assert(h.store.has(cacheName));
});
test('failed or altered asset prevents new release installation and retains previous release',async()=>{
 for(const options of [{failPath:'/pwa/offline.html'},{corruptPath:'/pwa/icon-192.png'}]){const h=harness(options);await assert.rejects(h.event('install'));assert(!h.store.has(cacheName));assert(h.store.has('sipapi-pwa-public-v1-old'));assert.equal(h.skips(),0);}
});
test('private pages, renewal, APIs, POST, Range and third party bypass service worker; portal stays network-first',async()=>{
 const h=harness();await h.event('install');for(const path of ['/apps/ncp','/apps/status-gizi','/apps/instalasi?page=asuhan','/apps/mealplan','/apps/mealplan-access','/session-renew','/api/session','/api/mealplan/reference','/private/mealplan.html','/pwa/icon-192.png?x=1'])assert.equal(h.request(path),undefined,path);
 assert.equal(h.request('/',{method:'POST'}),undefined);assert.equal(h.request('/pwa/icon-192.png',{headers:new Headers({Range:'bytes=0-1'})}),undefined);assert.equal(h.request('/pwa/icon-192.png',{base:'https://third.test'}),undefined);
 for(const code of [200,401,403,503]){h.setCode(code);const r=await h.request('/');assert.equal(r.status,code);assert.equal(await r.text(),'server access decision');}
 h.setOffline(true);const offline=await h.request('/');assert.equal(offline.status,200);assert.match(await offline.text(),/Koneksi tidak tersedia/);
 assert.equal(h.request('/apps/ncp'),undefined);
 assert(![...h.store.get(cacheName).keys()].some(u=>!/\/pwa\//.test(u)));
});
test('altered cached asset is replaced only by integrity-verified network response',async()=>{
 const h=harness();await h.event('install');const map=h.store.get(cacheName);map.set(origin+'/pwa/offline.html',new Response('tampered',{headers:{'Content-Type':'text/html'}}));
 const r=await h.request('/pwa/offline.html');assert.match(await r.text(),/Koneksi tidak tersedia/);
 map.set(origin+'/pwa/offline.html',new Response('tampered',{headers:{'Content-Type':'text/html'}}));h.setOffline(true);
 assert.equal((await h.request('/pwa/offline.html')).status,503);
});
test('activation message restricted to portal and does not reload tabs',async()=>{
 const h=harness();
 for(const url of [origin+'/apps/instalasi?page=asuhan','https://evil.test/',origin+'/api/session'])await h.event('message',{source:{url},data:{type:'SIPAPI_ACTIVATE_RELEASE'}});
 assert.equal(h.skips(),0);await h.event('message',{source:{url:origin+'/'},data:{type:'SIPAPI_ACTIVATE_RELEASE'}});assert.equal(h.skips(),1);
 assert.doesNotMatch(script,/clients\.openWindow|\.navigate\(/);
});
test('CSP preserves nonce and all restrictions; injected PWA does not affect original scripts',()=>{
 const csp="default-src 'none'; script-src 'nonce-abC_12-'; frame-ancestors 'none'; form-action 'none'";
 const html='<html><head></head><body><script nonce="abC_12-">original()</script></body></html>';
 const result=decoratePwaHtml(html,csp);
 assert.match(result,/nonce="abC_12-">original\(\)/);assert.match(result,/<script nonce="abC_12-">\(\(\)=>/);
 assert.match(result,/rel="manifest"/);assert.equal(pwaCsp(csp),csp+"; worker-src 'self'; manifest-src 'self'");
 assert.doesNotMatch(pwaCsp(csp),/unsafe-inline|unsafe-eval/);
 assert.match(RETIRE_SCRIPT,/sipapi-pwa-public-v1-/);assert.match(RETIRE_SCRIPT,/registration.unregister/);assert.doesNotMatch(RETIRE_SCRIPT,/indexedDB|localStorage|sessionStorage/);
});
test('worker exposes only public PWA allowlist, no-store and correct MIME; disable and existing private gates',async()=>{
 const w=makeWorker({read:async()=>{throw new (await import('../src/errors.js')).Problem(401,'No');}});
 const workerOrigin='https://si-papigizi.web.id';
 const env={APP_ORIGIN:workerOrigin,FIREBASE_PROJECT_ID:'si-papigizi',FIREBASE_WEB_API_KEY:'AIzaFixtureOnly',ASSETS:{fetch:async req=>{const p=new URL(req.url).pathname;return new Response(file(p));}}};
 const r=async(path,opts={},override={})=>w(new Request(workerOrigin+path,opts),{...env,...override});
 for(const [path,type] of Object.entries(PWA_ASSETS)){const response=await r(path);assert.equal(response.status,200,path);assert.equal(response.headers.get('Content-Type'),type);assert.match(response.headers.get('Cache-Control'),/no-store/);}
 assert.equal((await r('/service-worker.js')).headers.get('Service-Worker-Allowed'),'/');
 assert.equal((await r('/service-worker.js',{method:'HEAD'})).status,200);
 assert.equal((await r('/service-worker.js',{method:'POST'})).status,404);
 assert.equal((await r('/pwa/manifest.webmanifest?x=1')).status,404);
 assert.equal((await r('/pwa/unknown.js')).status,404);
 assert.equal((await r('/private/mealplan-reference.json')).status,404);
 assert.equal((await r('/apps/mealplan')).status,303);
 assert.equal((await r('/api/mealplan/reference')).status,401);
 assert.match(await (await r('/')).text(),/rel="manifest"/);
 const disabled={PWA_ENABLED:'false'};assert.equal((await r('/pwa/manifest.webmanifest',{},disabled)).status,404);
 assert.match(await (await r('/service-worker.js',{},disabled)).text(),/registration.unregister/);
 assert.doesNotMatch(await (await r('/',{},disabled)).text(),/rel="manifest"/);
 const renew=await r('/session-renew');assert.doesNotMatch(await renew.text(),/sipapi-pwa-panel/);
});
import {PWA_CLIENT} from '../src/pwa/client.js';
function clientHarness(path='/'){
 const emitter=()=>{const events={};return {addEventListener:(k,fn)=>(events[k]??=[]).push(fn),async fire(k,e={}){for(const fn of events[k]??[])await fn(e);}}};
 const node=tag=>({...emitter(),tag,children:[],dataset:{},append(...children){this.children.push(...children)},prepend(...children){this.children.unshift(...children)},setAttribute(){},hidden:false});
 const doc={...emitter(),visibilityState:'visible',createElement:node,head:node('head'),body:node('body')};
 let reloads=0,confirm=true,alerts=0,updates=0,prompts=0,messages=[],intervals=[];
 const waiting={postMessage:m=>messages.push(m)},reg={...emitter(),waiting,installing:null,async update(){updates++;}};
 const sw={...emitter(),controller:{},register:async(url,opts)=>{assert.equal(url,'/service-worker.js');assert.equal(opts.scope,'/');assert.equal(opts.updateViaCache,'none');return reg;}};
 const win={...emitter(),isSecureContext:true,matchMedia:()=>({matches:false}),confirm:()=>confirm,alert:()=>alerts++};win.top=win;win.self=win;
 const nav={serviceWorker:sw,onLine:true};const location={pathname:path,reload:()=>reloads++};
 vm.runInNewContext(PWA_CLIENT,{window:win,document:doc,navigator:nav,location,Date,setTimeout:()=>0,setInterval:(fn,ms)=>intervals.push({fn,ms})});
 return {win,nav,doc,reg,sw,waiting,messages,intervals,get:()=>({reloads,alerts,updates,prompts}),setConfirm:v=>confirm=v,async installEvent(){await win.fire('beforeinstallprompt',{preventDefault(){},async prompt(){prompts++;},userChoice:Promise.resolve({outcome:'accepted'})})}};
}
test('portal client install CTA, background checks, offline indicator and explicit update/reload only',async()=>{
 const h=clientHarness();await new Promise(r=>setImmediate(r));const [connection,status,install,update,reload]=h.doc.body.children[0].children;
 assert.equal(connection.textContent,'Online (jaringan)');assert.equal(install.hidden,false);assert.equal(update.hidden,false);assert.equal(h.intervals[0].ms,300000);
 await h.installEvent();await install.fire('click');assert.equal(h.get().prompts,1);
 h.setConfirm(false);await update.fire('click');assert.equal(h.messages.length,0);
 h.setConfirm(true);await update.fire('click');assert.equal(h.messages[0].type,'SIPAPI_ACTIVATE_RELEASE');assert.equal(h.get().reloads,0);
 h.reg.waiting=null;await h.sw.fire('controllerchange');assert.equal(reload.hidden,false);assert.equal(h.get().reloads,0);
 h.nav.onLine=false;await h.win.fire('offline');assert.match(connection.textContent,/Offline/);assert.equal(reload.hidden,true);
 h.nav.onLine=true;await h.win.fire('online');assert.equal(reload.hidden,false);
 h.setConfirm(false);await reload.fire('click');assert.equal(h.get().reloads,0);
 h.setConfirm(true);await reload.fire('click');assert.equal(h.get().reloads,1);
 assert.match(status.textContent,/Pembaruan aktif/);
});
test('clinical tab sees update status, never reloads or handles form data on controller change',async()=>{
 const h=clientHarness('/apps/instalasi');await new Promise(r=>setImmediate(r));
 const [connection,status,install,update,reload]=h.doc.body.children[0].children;
 assert.equal(install.hidden,true);assert.equal(update.hidden,true);assert.equal(reload.hidden,true);assert.match(status.textContent,/simpan pekerjaan/);
 h.reg.waiting=null;await h.sw.fire('controllerchange');assert.match(status.textContent,/tidak dimuat ulang/);
 assert.equal(h.get().reloads,0);assert.equal(h.messages.length,0);assert.equal(reload.hidden,true);
});
