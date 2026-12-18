import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderPage,routes} from '../src/instalasi/ui.js';
import {navigationActor,navigationStyle} from '../src/navigation.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=(html,id)=>html.match(new RegExp('<style id="'+id+'">([\\s\\S]*?)</style>'))?.[1];
const shared=read('web/instalasi/Appearance.html').match(/<style>([\s\S]*?)<\/style>/)[1];
const audit=shared.slice(shared.indexOf('/* v1.4.7 visual audit:'));
const portal=read('assets/index.html'), ncp=read('assets/private/ncp.html'), monitoring=read('assets/private/status-gizi.html');
const contrast=(fg,bg)=>{
 const L=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
 const a=L(fg),b=L(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
};
test('visual audit shared screen CSS is exactly synchronized to portal, both legacy apps, and all generated Instalasi pages',()=>{
 for(const html of [portal,ncp,monitoring])assert.ok(html.includes(shared));
 const actor=navigationActor({name:'Pengujian fiktif',role:'admin',active:true,accessNcp:true,accessApp2:true,accessAsuhan:true,accessSuhu:true});
 for(const route of Object.keys(routes)){
  const html=renderPage(route,actor,'nonce-test');
  assert.ok(html.includes(audit),route);
  assert.match(html,/<meta name="viewport" content="width=device-width,\s*initial-scale=1"/);
 }
 assert.match(audit,/@media screen\{/);
 assert.doesNotMatch(audit,/@media print|pointer-events|display:none|visibility:hidden/);
});
test('visual audit specifies legible dark text for calculator metrics, formula labels and temperature status',()=>{
 for(const selector of ['.metric','.eyebrow','.formula-expression','.formula-reference summary','.clinical-extras summary','.sim-label','.status-pill[data-level="warn"]','.status-pill[data-level="ok"]','.text-danger','.text-success','.input-group-text','.card-header']){
  assert.ok(audit.includes(selector),selector);
 }
 for(const [fg,bg] of [
 ['#a1eadc','#112227'],['#a1eadc','#1b3339'],['#a1eadc','#203b42'],['#ffe6b5','#1b3339'],['#c9f5df','#203b42'],
 ['#c5dbdc','#1b3339'],['#ffc4ca','#203b42'],['#e5f1f0','#294b51'],
 ['#c9f5df','#204b42'],['#ffe6b5','#473c24'],['#ffe2e5','#512c34'],['#ffffff','#086269'],
 ['#111827','#ffffff'],['#344a4f','#ffffff'],['#526b73','#ffffff']
 ])assert.ok(contrast(fg,bg)>=4.5,fg+' on '+bg+' = '+contrast(fg,bg));
});
test('visual audit portal phone uses wrapping tab and dialog actions with touch targets',()=>{
 const rules=css(portal,'sipapi-portal-visual-audit');assert.ok(rules);
 assert.ok(rules.includes('.pill-status.yes{background:#204b42;color:#c9f5df}'));
 assert.ok(rules.includes('.pill-status.no{background:#512c34;color:#ffe2e5}'));
 assert.ok(rules.includes('.section-tabs .tab-btn{min-height:44px;flex:1 1 auto}'));
 assert.ok(rules.includes('.dialog-actions{flex-wrap:wrap}'));
 assert.ok(rules.includes('.password button,.table-btn,.xbtn,.text-btn{min-height:44px}'));
 assert.match(rules,/@media screen and \(max-width:600px\)/);
});
test('visual audit NCP step bar and bottom actions no longer cover navigation or report; narrow clinical tables scroll locally',()=>{
 const rules=css(ncp,'sipapi-ncp-visual-audit');assert.ok(rules);
 assert.ok(rules.includes('.nav-tabs-container{position:relative;top:auto;z-index:auto;'));
 assert.ok(rules.includes('.floating-navigation{position:relative;bottom:auto;left:auto;transform:none;z-index:auto;'));
 assert.ok(rules.includes('.lab-table,.report-table{display:block;max-width:100%;min-width:0;overflow-x:auto;'));
 assert.ok(rules.includes('.report-field-span{grid-column:1/-1}'));
 assert.ok(rules.includes('.result-badge.warning{background:#473c24;'));
 assert.ok(rules.includes('.diagnosis-item-card{background:#203b42;'));
 assert.ok(rules.includes('.diagnosis-item-card .delete-btn{min-width:44px;min-height:44px}'));
 assert.ok(rules.includes('.result-badge.danger{background:#512c34;'));
 assert.ok(rules.includes('.tab-content:not(#laporan)'));
 assert.ok(ncp.includes('.report-paper{color-scheme:light;background:#fff!important;color:#111827!important}'));
 for(const id of ['ncpTabs','btnNext','btnPrev','labHb','rLabRows'])assert.ok(ncp.includes('id="'+id+'"'));
 // Existing print rules are outside the new screen-only rules.
 assert.doesNotMatch(rules,/@media print/);
});
test('visual audit monitoring cards, status and search remain dark-readable while scientific plot stays white',()=>{
 const rules=css(monitoring,'sipapi-monitoring-visual-audit');assert.ok(rules);
 assert.ok(rules.includes('--tx:#e5f1f0;--mu:#c5dbdc;--bd:#476269;--ok:#204b42'));
 assert.ok(rules.includes('.c{background:#1b3339;border-color:#476269;color:#e5f1f0}'));
 assert.ok(rules.includes('.w canvas{background:#fff}'));
 assert.ok(rules.includes('#qs{width:0;min-width:0}'));
 assert.ok(rules.includes('.c .r{flex-wrap:wrap;overflow-wrap:anywhere}'));
 for(const id of ['savePatientBtn','out','loglist','qs'])assert.ok(monitoring.includes('id="'+id+'"'));
});
test('visual audit phone shared forms and navigation have bounded width, readable size, and 44px controls',()=>{
 assert.ok(audit.includes('font-size:16px!important'));
 assert.ok(audit.includes('max-width:600px'));
 assert.ok(audit.includes('max-width:360px'));
 assert.ok(navigationStyle.includes('#sipapi-main-nav .sipapi-tools button,#sipapi-main-nav #sipapiTheme,#sipapi-main-nav .sipapi-account summary,#sipapi-main-nav .sipapi-dropdown a{min-height:44px}'));
 assert.ok(navigationStyle.includes('max-width:calc(100vw - 24px);overflow-wrap:anywhere'));
 const theme=read('web/instalasi/Theme.html');
 assert.ok(theme.includes('.grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}'));
 const adult=css(read('web/instalasi/IndexAsuhan.html'),'sipapi-adult-mobile-audit');assert.ok(adult);
 assert.ok(adult.includes('.adult-lab-grid label:first-child{grid-column:1/-1}'));
 assert.ok(adult.includes('.adult-vital-grid{grid-template-columns:1fr}'));
 assert.ok(read('web/instalasi/AnthroAdmin.html').includes('minmax(min(100%,150px),1fr)'));
});
test('visual audit temperature and adult canvas preserve dark axis contrast on white without altering print rules',()=>{
 assert.ok(audit.includes(':is(.chartbox,.chart-container) canvas{background:#fff;border-radius:8px}'));
 assert.ok(audit.includes('.local-chart-key{background:#203b42;color:#e5f1f0'));
 assert.ok(contrast('#526b73','#ffffff')>=4.5);
 assert.ok(contrast('#e5f1f0','#203b42')>=4.5);
 assert.ok(shared.includes('@media print'));
 assert.ok(read('web/instalasi/NativeChart.html').includes("ctx.fillStyle='#526b73'"));
});
