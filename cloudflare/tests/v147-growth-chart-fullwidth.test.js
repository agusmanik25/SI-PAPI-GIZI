import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const html=readFileSync(new URL('../assets/private/status-gizi.html',import.meta.url),'utf8');
test('growth chart tabs and visible panels span both screen grid columns',()=>{
 assert.match(html,/@media screen\{\s+body>#growth-chart-switch,body>\.growth-chart-panel\{grid-column:1\/-1;width:100%;min-width:0;max-width:100%\}/);
 assert.match(html,/\.growth-chart-panel>\.chart-zoom-wrap\{width:100%;min-width:0;max-width:100%\}/);
 assert.match(html,/\.growth-chart-panel>\.chart-zoom-wrap canvas\{display:block;width:100%;max-width:100%;height:auto\}/);
 assert.match(html,/@media\(max-width:800px\)\{body\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(html,/\.growth-chart-panel\[hidden\][^}]*display:none!important/);
 for(const id of ['fenton','who6','who60'])assert.match(html,new RegExp('class="c growth-chart-panel" id="growthChart-'+id+'"'));
});
test('expanded charts always grow beyond panel width, scroll internally, and print at normal width',()=>{
 assert.match(html,/\.chart-zoom-wrap\{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain\}/);
 assert.match(html,/\.growth-chart-panel>\.chart-zoom-wrap\[data-chart-expanded="true"\] canvas\{width:max\(900px,140%\)!important;max-width:none!important;height:auto!important\}/);
 assert.match(html,/@media print\{\.chart-zoom-control\{display:none!important\}\.chart-zoom-wrap\[data-chart-expanded="true"\] canvas\{width:100%!important;max-width:100%!important;height:auto!important\}/);
});
test('all status-gizi script blocks including clinical logic and embedded reference datasets are byte-identical to the deployed staging source baseline',()=>{
 const blocks=html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi);
 assert.equal(blocks.length,12);
 assert.equal(createHash('sha256').update(blocks.join('\n')).digest('hex'),'9142730656ff90605410c0d0b02c97c44f7215655153e51c30b881a75d0c3b76');
});
