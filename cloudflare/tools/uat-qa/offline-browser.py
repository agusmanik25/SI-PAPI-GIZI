"""Offline browser test against an intercepted fixture, never remote services.

Requires Python Playwright and Chromium. All requests, including the staging
origin, are intercepted. No Firebase account, real Google Sheets or secrets.
Run from cloudflare: python3 tools/uat-qa/offline-browser.py
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from os import environ
import json
ROOT=Path(__file__).resolve().parents[2]
SCRIPT=(ROOT/'web/instalasi/OfflineQueue.html').read_text()
ORIGIN='https://si-papi-gizi-staging.agusmanik25.workers.dev'
PASSWORD='FIKTIF-qa-queue-2026'
METHODS={'asuhan':('hitungGiziDewasa',[{'noRM':'UAT-OFF-ADULT','nama':'FIKTIF'}]),
         'suhu_form':('saveTemperatureRecord',[{'ruangan':'Chiller Uji','tanggal':'2026-12-20','jam':'10:00','suhu':4.5}]),
         'status-gizi':('savePatient',[{'rm':'UAT-OFF-NEO','nm':'FIKTIF'},[],''])}
PATHS={'asuhan':'/api/instalasi/rpc/hitungGiziDewasa','suhu_form':'/api/instalasi/rpc/saveTemperatureRecord','status-gizi':'/api/pasien'}
def rows(page):
    return page.evaluate("""async()=>{const d=await new Promise((res,rej)=>{let r=indexedDB.open('sipapi-uat-encrypted-outbox',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
      const out=await new Promise((res,rej)=>{const q=d.transaction('queue').objectStore('queue').getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
      d.close();return out.map(r=>({id:r.id,uid:r.uid,view:r.view,review:r.review,keys:Object.keys(r),cipherBytes:r.cipher.byteLength}));}""")
def start(browser,view,uid='qa-fiktif',readonly=False):
    ctx=browser.new_context(service_workers='block',ignore_https_errors=False)
    state={'receipts':{},'posts':[],'writes':0,'mode':'ok','uid':uid,'view':view,'access':'QA-FIXTURE','readonly':readonly}
    def intercept(route):
        req=route.request; path=req.url.removeprefix(ORIGIN)
        # No request leaves this handler.
        if not req.url.startswith(ORIGIN+'/'):return route.abort()
        if not path.startswith('/api/'):
            ro={'asuhan':'asuhan','suhu_form':'suhu','status-gizi':'app2'}[state['view']]
            return route.fulfill(content_type='text/html',body=f'<html><head><meta name="sipapi-user" content="{state["uid"]}"><meta name="sipapi-view" content="{state["view"]}"><meta name="sipapi-access" content="QA-FIXTURE"><meta name="sipapi-readonly-{ro}" content="{str(state["readonly"]).lower()}"></head><body><main></main>{SCRIPT}</body></html>')
        if req.headers.get('x-sipapi-user')!=state['uid']:return route.fulfill(status=403,json={})
        if path=='/api/uat-offline':return route.fulfill(json={'enabled':True,'uid':state['uid']})
        if path.startswith('/api/session?'):return route.fulfill(json={'uid':state['uid'],'access':state['access']})
        if path!=PATHS[view] or req.method!='POST':return route.abort()
        op=req.headers.get('x-sipapi-operation'); assert op
        body=req.post_data_json;state['posts'].append((op,body))
        if state['mode']=='reject':return route.fulfill(status=409,json={'error':'conflict fixture'})
        if op not in state['receipts']:
            state['receipts'][op]=body;state['writes']+=1
        else:assert state['receipts'][op]==body
        if state['mode']=='drop':
            state['mode']='ok'
            return route.abort('failed')
        return route.fulfill(json={'result':{'success':True,'status':'ok'}})
    ctx.route('**/*',intercept)
    page=ctx.new_page()
    page.goto(ORIGIN+'/fixture')
    if not readonly:page.get_by_text('Antrean offline · Uji staging (data fiktif)',exact=True).wait_for()
    return ctx,page,state
def unlock(page):
    page.get_by_text('Antrean offline · Uji staging (data fiktif)',exact=True).click()
    page.get_by_label('Frasa sandi antrean').fill(PASSWORD)
    page.get_by_role('button',name='Buka / siapkan antrean').click()
    page.get_by_role('status').get_by_text('Tidak ada operasi menunggu.',exact=True).wait_for()
def enqueue(page,method,args):
    return page.evaluate('async ([method,args])=>{try{await window.sipapiQueueOffline(method,args);return "ok"}catch(e){return e.message}}',[method,args])
def offline(ctx,page):
    ctx.set_offline(True)
    page.wait_for_function('!navigator.onLine')
def online(ctx,page):
    ctx.set_offline(False)
    page.wait_for_function('navigator.onLine')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    for view,(method,args) in METHODS.items():
        ctx,page,state=start(browser,view)
        unlock(page)
        offline(ctx,page)
        assert enqueue(page,method,args)=='ok'
        record=rows(page);assert len(record)==1 and record[0]['cipherBytes']>16
        assert set(record[0]['keys'])=={'id','uid','view','created','salt','iv','review','cipher'}
        assert state['writes']==0 and not state['posts']
        assert 'sama sudah berada' in enqueue(page,method,args)
        online(ctx,page)
        page.get_by_role('status').get_by_text('1 operasi dikonfirmasi server. Muat ulang riwayat.',exact=True).wait_for()
        assert state['writes']==1 and len(state['posts'])==1 and not rows(page)
        page.get_by_role('button',name='Sinkronkan sekarang').click()
        page.get_by_role('status').get_by_text('Tidak ada operasi menunggu.',exact=True).wait_for()
        assert state['writes']==1
        ctx.close();print('PASS',view,'offline encrypted, duplicate local rejected, online auto sync once, queue cleared',flush=True)
    # Lost response: retry only the same UUID, not a second write; server receipt
    # model mirrors actual onceOffline, covered separately by Node tests.
    ctx,page,state=start(browser,'asuhan');unlock(page);offline(ctx,page)
    assert enqueue(page,*METHODS['asuhan'])=='ok';state['mode']='drop';online(ctx,page)
    page.get_by_role('status').get_by_text('Koneksi terputus.',exact=False).wait_for()
    assert len(rows(page))==1 and state['writes']==1
    page.get_by_role('button',name='Sinkronkan sekarang').click()
    page.get_by_role('status').get_by_text('1 operasi dikonfirmasi server.',exact=False).wait_for()
    assert len(state['posts'])==2 and state['posts'][0][0]==state['posts'][1][0] and state['writes']==1 and not rows(page)
    ctx.close();print('PASS lost response: same UUID, no duplicate write',flush=True)
    ctx,page,state=start(browser,'suhu_form');unlock(page);offline(ctx,page)
    assert enqueue(page,*METHODS['suhu_form'])=='ok';state['mode']='reject';online(ctx,page)
    page.get_by_role('status').get_by_text('Sinkronisasi perlu diperiksa',exact=False).wait_for()
    assert rows(page)[0]['review'] and state['writes']==0
    page.get_by_role('button',name='Sinkronkan sekarang').click()
    page.get_by_role('status').get_by_text('Ada operasi perlu pemeriksaan',exact=False).wait_for()
    assert len(state['posts'])==1 and state['writes']==0
    ctx.close();print('PASS server conflict quarantines record and stops retry',flush=True)
    ctx,page,state=start(browser,'status-gizi');unlock(page);offline(ctx,page)
    assert enqueue(page,*METHODS['status-gizi'])=='ok';state['access']='REVOKED';online(ctx,page)
    page.get_by_role('status').get_by_text('Antrean terkunci.',exact=False).wait_for()
    assert len(rows(page))==1 and state['writes']==0
    # Same browser, another account: existing ciphertext must not be sent.
    state['uid']='qa-other';state['access']='QA-FIXTURE';page.reload()
    unlock(page)
    assert len(rows(page))==1 and rows(page)[0]['uid']=='qa-fiktif' and state['writes']==0
    ctx.close();print('PASS changed access and different account cannot sync previous ciphertext',flush=True)
    ctx,page,state=start(browser,'asuhan',readonly=True)
    assert page.evaluate('typeof window.sipapiQueueOffline')=='undefined'
    assert not page.get_by_text('Antrean offline · Uji staging (data fiktif)',exact=True).count()
    ctx.close();print('PASS read-only no offline queue',flush=True)
    browser.close()
print('7 browser scenarios passed; all HTTP intercepted; no live staging or production data touched.')
