import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderPage} from '../src/instalasi/ui.js';
const source=readFileSync(new URL('../web/instalasi/IndexAsuhan.html',import.meta.url),'utf8');
const css=source.match(/<style id="sipapi-asuhan-healthcare-contrast">([\s\S]*?)<\/style>/)[1];
const contrast=(fg,bg)=>{
 const L=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
 const a=L(fg),b=L(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
};
test('adult PES dark colors and full-width editing preserve existing and dynamically added fields and disabled state',()=>{
 assert.match(css,/@media screen\{/);
 assert.match(css,/\.diagnosis-box \.text-primary\{color:#9ce9dc!important\}/);
 assert.match(css,/\.diagnosis-box \.input-group-text\{background:#29474b!important[^}]+color:#d9eceb!important\}/);
 assert.match(css,/\[data-ui-click="remove-adult"\]:disabled\{[^}]+cursor:not-allowed\}/);
 assert.match(css,/\.ncpt-dropdown-list\{background:#203b42;color:#e5f1f0/);
 assert.match(css,/\.input-group:not\(\.autocomplete-container\) \.form-control\{grid-column:1\/-1\}/);
 assert.doesNotMatch(css,/display:none|pointer-events|visibility:hidden|@media print/);
 for(const [fg,bg] of [['#9ce9dc','#1b3339'],['#d9eceb','#29474b'],['#ffdce1','#4b2d35'],['#a8bec3','#263e43'],['#a1eadc','#203b42']])assert.ok(contrast(fg,bg)>=4.5);
 assert.equal((source.match(/class="form-control diagnosis-problem"/g)||[]).length,2);
 assert.equal((source.match(/class="form-control form-control-sm diagnosis-etiology"/g)||[]).length,2);
 assert.equal((source.match(/class="form-control form-control-sm diagnosis-sign"/g)||[]).length,2);
 assert.match(source,/data-ui-click="remove-adult" disabled/);
 assert.match(source,/function hapusBarisDiagnosis\(btn\) \{ if\(document.querySelectorAll\('\.diagnosis-row'\).length>1\)\{btn.closest\('\.diagnosis-row'\).remove\(\);/);
});
test('adult assessment results and history dark surfaces retain data and print controls',()=>{
 const html=renderPage('asuhan',{asuhan:true,uid:'u',name:'U'},'nonce-test');
 assert.match(html,/id="sipapi-asuhan-healthcare-contrast"/);
 for(const id of ['dewasaIMT','dewasaBBI','dewasaBMR','dewasaTDEE','dewasaProtein','dewasaLemak','dewasaKarbo','adultSummary','adultPrint','printAdult','btnDewasa','draftSave','nutrisionisDewasa'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(css,/:is\(\.gizi-box,\.gizi-box \.bg-white,\.history-summary\)\{background:#203b42!important/);
 assert.match(css,/#resultDewasa \.text-warning\{color:#ffdda0!important/);
 assert.ok(contrast('#ffdda0','#203b42')>=4.5);
 assert.ok(contrast('#a1e8b7','#203b42')>=4.5);
});
