import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {protectedSessionClient,decorateSessionHtml} from '../src/session-browser.js';
const stamp={uid:'demo',authTime:123456};
const eventKey='sipapi.logout.event.v1';
function browser({reply={ok:true,status:200,json:async()=>({revoked:true})},signal=null,fetchError=false}={}){
 const events={},docEvents={},calls=[],storage=[],redirects=[],alerts=[];
 const document={documentElement:{style:{}},hidden:false,addEventListener:(name,fn)=>docEvents[name]=fn};
 const window={addEventListener:(name,fn)=>events[name]=fn,alert:s=>alerts.push(s)};
 const localStorage={getItem:()=>signal?JSON.stringify(signal):null,setItem:(k,v)=>storage.push([k,JSON.parse(v)])};
 vm.runInNewContext('('+protectedSessionClient.toString()+')('+JSON.stringify(stamp)+')',{window,document,localStorage,location:{replace:s=>redirects.push(s)},fetch:async(...args)=>{calls.push(args);if(fetchError)throw Error('offline');return reply;},Date});
 const click=async()=>{let prevented=false;const a={setAttribute(){},removeAttribute(){}};await docEvents.click({target:{closest:()=>a},button:0,preventDefault:()=>prevented=true,stopImmediatePropagation(){}});return prevented;};
 return {events,docEvents,calls,storage,redirects,alerts,document,click};
}
test('session browser: actual click performs one cookie-only POST then broadcasts and hides before redirect',async()=>{
 const b=browser();assert.equal(await b.click(),true);assert.equal(b.calls.length,1);
 assert.equal(b.calls[0][0],'/api/logout');assert.deepEqual(JSON.parse(b.calls[0][1].body),{expectedUid:stamp.uid,expectedAuthTime:stamp.authTime});
 assert.deepEqual([b.storage[0][0],b.storage[0][1].uid,b.storage[0][1].authTime],[eventKey,stamp.uid,stamp.authTime]);
 assert.equal(b.document.documentElement.style.visibility,'hidden');assert.deepEqual(b.redirects,['/#sesi-berakhir']);
 await b.click();assert.equal(b.calls.length,1);
});
test('session browser: other tabs of the same auth event leave without issuing writes; different auth events ignore signal',()=>{
 const a=browser(),b=browser();
 a.events.storage({key:eventKey,newValue:JSON.stringify({...stamp,authTime:stamp.authTime+1})});assert.equal(a.redirects.length,0);
 for(const x of [a,b]){x.events.storage({key:eventKey,newValue:JSON.stringify(stamp)});assert.equal(x.document.documentElement.style.visibility,'hidden');assert.deepEqual(x.redirects,['/#sesi-berakhir']);assert.equal(x.calls.length,0);}
 assert.equal(browser({signal:stamp}).redirects.length,1);
});
test('session browser: failure or revoked=false never broadcasts a false logout',async()=>{
 for(const options of [{fetchError:true},{reply:{ok:true,status:200,json:async()=>({revoked:false})}}]){
  const b=browser(options);await b.click();assert.equal(b.redirects.length,0);assert.equal(b.storage.length,0);assert.match(b.alerts[0],/belum terkonfirmasi/);
 }
});
test('session browser: 409 leaves stale page without broadcasting a signal or revoking the replacement session',async()=>{
 const b=browser({reply:{ok:false,status:409}});await b.click();assert.deepEqual(b.redirects,['/#sesi-berubah']);assert.equal(b.storage.length,0);
});
test('session browser: focus detects a replacement event for the same UID',async()=>{
 const b=browser({reply:{ok:true,status:200,json:async()=>({...stamp,authTime:stamp.authTime+1})}});
 await b.events.focus();assert.deepEqual(b.redirects,['/#sesi-berubah']);
});
test('session browser: cookie-only portal state is never treated as logged out just because Firebase user is null',()=>{
 const s=readFileSync(new URL('../assets/index.html',import.meta.url),'utf8');
 assert.match(s,/if\(!user\)\{if\(stamp!==generation\)return;await showCookieSession\(stamp\);return;\}/);
 assert.match(s,/backend\('\/api\/session','GET',\{\},''\)/);
 assert.match(s,/expectedUid:stamp.uid,expectedAuthTime:stamp.authTime/);
 assert.match(s,/if\(result.revoked!==true\)throw Error\('unconfirmed'\)/);
 assert.match(s,/function reloadPortalSession\(fragment\)\{history.replaceState[^}]+location.reload\(\)/);
});
test('session browser: script injection escapes closing tags and respects nonce',()=>{
 const out=decorateSessionHtml('<html><head></head><body></body></html>',"script-src 'nonce-test123'",{uid:'</script><script>attack',claims:{auth_time:1}});
 assert.match(out,/<script nonce="test123">/);assert.ok(!out.includes('</script><script>attack'));assert.ok(out.includes('\\u003c/script>'));
});
