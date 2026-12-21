import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../assets/private/ncp.html',import.meta.url),'utf8');
const css=html.match(/<style id="sipapi-ncp-dark-contrast">([\s\S]*?)<\/style>/)[1];
const contrast=(fg,bg)=>{
 const L=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
 const a=L(fg),b=L(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
};
test('NCP dark screen symptom controls preserve label associations, current data and change handlers',()=>{
 for(const id of ['clinMual','clinMuntah','clinDiare','clinKonstipasi','clinDisfagia','clinMengunyah','clinEdema','clinAsites']){
  assert.match(html,new RegExp('<input type="checkbox" id="'+id+'" onchange="toggleCheckboxClass\\(this\\); updateReport\\(\\);">'));
 }
 assert.match(css,/^\s*\/\*[\s\S]*?\*\/\s*@media screen\{/);
 assert.match(css,/\.checkbox-item\{background:#203b42!important;color:#e5f1f0!important;border-color:#58747b!important\}/);
 assert.match(css,/\.checkbox-item\.checked,[\s\S]*?\.checkbox-item:has\(input\[type="checkbox"\]:checked\)\{background:#204b42!important;color:#e5f1f0!important/);
 assert.match(css,/\.checkbox-item:focus-within\{outline:2px solid #a1eadc/);
 assert.match(css,/\.checkbox-item:hover\{background:#294b51!important/);
 assert.doesNotMatch(css,/display:none|pointer-events|visibility:hidden|@media print/);
 for(const bg of ['#203b42','#204b42','#294b51'])assert.ok(contrast('#e5f1f0',bg)>=4.5);
});
test('NCP dark screen title, labels, units and tabs use readable contrast without changing print rules',()=>{
 assert.match(css,/\.card-title\{color:#e5f1f0!important/);
 assert.match(css,/:is\(\.form-label,\.compare-pct\)\{color:#e5f1f0!important/);
 assert.match(css,/:is\(\.input-unit-label,\.card > p\)\{color:#c5dbdc!important/);
 assert.match(css,/\.nav-tab\.active\{background:#09665e;color:#fff\}/);
 assert.ok(contrast('#c5dbdc','#203b42')>=4.5);
 assert.ok(contrast('#e5f1f0','#1b3339')>=4.5);
 assert.ok(contrast('#ffffff','#09665e')>=4.5);
 assert.match(html,/id="rKlinisVital"/);
 assert.match(html,/id="pctEnergi"/);
});

test('ADIME white paper overrides global dark text and table backgrounds in screen and print, retaining report actions',()=>{
 const report=html.match(/<style id="sipapi-ncp-report-contrast">([\s\S]*?)<\/style>/)[1];
 assert.match(report,/\.report-paper\{color-scheme:light;background:#fff!important;color:#111827!important\}/);
 assert.match(report,/\.report-paper :is\(h1,h2,h3,h4,strong,label\)\{color:#111827!important\}/);
 assert.match(report,/\.report-paper :is\(table,td\)\{background:#fff!important\}/);
 assert.match(report,/@media screen\{[\s\S]*?\.report-paper \.report-table th\{background:#eef4f3!important\}/);
 assert.match(report,/@media print\{[\s\S]*?\.report-paper \.report-table th\{background:#f3f4f6!important;color:#111827!important\}/);
 assert.match(report,/\.action-buttons-report \.btn-outline\{color:#a1eadc!important/);
 assert.ok(contrast('#111827','#ffffff')>=4.5);
 assert.ok(contrast('#111827','#eef4f3')>=4.5);
 assert.ok(contrast('#a1eadc','#203b42')>=4.5);
 for(const id of ['rNama','rRm','rUsiaGender','rMedis','rLabRows','rDiagnosisContainer','rIntNama','rMeAntrop'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const handler of ['resetForm()','copyReportText()','printNcpReport()'])assert.ok(html.includes('onclick="'+handler+'"'));
 assert.doesNotMatch(report,/display:none|visibility:hidden|pointer-events/);
});
