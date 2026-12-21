import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {temperatureOverview,temperatureHeatmap} from '../src/instalasi/temperature-dashboard.js';
import {renderPage} from '../src/instalasi/ui.js';
const day='2026-12-18';
const rec=(room,date,jam,suhu,extra={})=>({ruangan:room,tanggal:date,jam,timestamp:date+(jam?' '+jam:''),suhu,petugas:'Demo',...extra});
const limits=[{room:'A',min:-3,max:0}];
const read=k=>readFileSync(new URL('../'+k,import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
const plotContext=()=>{const ctx=vm.createContext({});vm.runInContext(read('web/instalasi/TemperaturePlot.html').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);return ctx;};
test('temperature dashboard uses all valid readings, exact inclusive current limits, no mixing temperatures or false zero',()=>{
 const input=[rec('A',day,'06:00',-3),rec('A',day,'14:00',0),rec('A','2026-12-17','06:00',1),rec('A','2026-12-17','14:00',-1),rec('A','2026-12-16','06:00',null),rec('A','2026-12-15','06:00',-1),rec('A','2026-12-15','14:00',null),rec('B',day,'06:00',25)];
 const [a,b,c]=temperatureOverview(input,['A','B','C'],limits,['C']);
 assert.deepEqual([a.records,a.valid,a.min,a.max,a.mean,a.outside,a.withinDays,a.outsideDays,a.unknownDays,a.recordedDays],[7,5,-3,1,-.8,1,1,1,2,4]);
 assert.equal(a.latest.suhu,0);assert.equal(a.latest.status,'Dalam batas');
 assert.equal(b.noLimit,1);assert.equal(b.withinDays,0);assert.equal(b.unknownDays,1);assert.equal(b.mean,25);
 assert.equal(c.available,false);assert.equal(c.mean,null);assert.equal(c.latest,null);
});
test('temperature heatmap counts only elapsed slots, exact boundaries, duplicate observations once and zero valid',()=>{
 const schedules=[{room:'A',times:['06:00','14:00','22:00']},{room:'B',times:['00:00','12:00']},{room:'C',times:['15:00']}];
 const rows=[rec('A',day,'06:00',0),rec('A',day,'06:05',1),rec('A',day,'14:30',-3),rec('A','2026-12-17','22:00',-2),rec('A','2026-12-17','14:00',null),rec('B',day,'00:00',2),rec('B',day,'12:00',3)];
 const heat=temperatureHeatmap(rows,schedules,{from:'2026-12-17',to:day,today:day,now:'13:00',unavailable:['B']});
 assert.deepEqual(heat.dates,['2026-12-17',day]);assert.equal(heat.basis,'current');
 assert.deepEqual(heat.rows[0].cells.map(x=>[x.filled,x.due,x.planned,x.state]),[[1,3,3,'partial'],[1,1,3,'complete']]);
 assert.equal(heat.rows[1].cells[1].state,'unavailable');assert.equal(heat.rows[1].cells[1].filled,null);
 assert.equal(heat.rows[2].cells[1].state,'upcoming');assert.equal(heat.rows[2].cells[1].due,0);
});
test('temperature heatmap caps 30 days, supports historical range, excludes future dates and staff-filtered compliance',()=>{
 const scopes={today:day,now:'13:00'};
 const all=temperatureHeatmap([],[],{...scopes,from:'2025-01-01',to:'2028-01-01'});
 assert.equal(all.dates.length,30);assert.equal(all.from,'2026-11-19');assert.equal(all.to,day);
 const before=temperatureHeatmap([],[],{...scopes,from:'2026-11-01',to:'2026-11-05'});
 assert.equal(before.dates.length,5);assert.equal(before.to,'2026-11-05');
 assert.equal(temperatureHeatmap([],[],{...scopes,from:'2027-01-01'}).available,false);
 assert.equal(temperatureHeatmap([],[],{...scopes,staffFiltered:true}).available,false);
});
test('temperature 30 day trend uses weighted daily aggregates, preserves extrema and gaps, month increments',()=>{
 const ctx=plotContext(),daily=[{ruangan:'A',periode:'2026-12-01',min:0,max:6,mean:2,valid:3,jumlah:3,luarBatas:1,tanpaBatas:0},{ruangan:'A',periode:'2026-12-02',min:null,max:null,mean:null,valid:0,jumlah:1,luarBatas:0},{ruangan:'A',periode:'2026-12-03',min:-2,max:0,mean:-1,valid:2,jumlah:2,luarBatas:0,tanpaBatas:0}];
 const m=ctx.temperaturePlotModel({daily,overview:[{room:'A',limit:limits[0]}],rooms:['A'],view:'day',from:'2026-11-19',to:day});
 assert.deepEqual(plain(m.series[0].points.map(p=>[p.period,p.y,p.min,p.max,p.outside])),[['2026-12-01',2,0,6,true],['2026-12-03',-1,-2,0,false]]);
 assert.equal(ctx.tempAdjacent(...m.series[0].points,'day'),false);assert.equal(m.limit.min,-3);assert.ok(m.min<-3&&m.max>6);
 const mo=ctx.temperaturePlotModel({monthly:daily.filter(r=>r.valid).map((r,i)=>({...r,periode:i?'2026-12':'2026-10'})),rooms:['A'],view:'month'});
 assert.equal(ctx.tempAdjacent(...mo.series[0].points,'month'),false);
});
test('temperature actual axis preserves uneven observation intervals, omits date-only and null, reveals measured note literally',()=>{
 const ctx=plotContext();
 const rows=[rec('A',day,'06:00',0,{statusSuhu:'Dalam batas'}),rec('A',day,'06:15',-1,{keterangan:'<img src=x>',statusSuhu:'Di bawah batas'}),rec('A',day,'14:00',2),rec('A',day,'',7),rec('A',day,'15:00',null),rec('B',day,'06:00',25)];
 const m=ctx.temperaturePlotModel({records:rows,rooms:['A','B'],overview:[{room:'A',limit:limits[0]}],view:'raw',from:day,to:day});
 const p=m.series[0].points;assert.equal(p.length,3);assert.equal(p[1].x-p[0].x,15*60000);assert.equal(p[2].x-p[1].x,7.75*3600000);assert.equal(p[1].outside,true);
 assert.match(ctx.tempPointText(p[1]),/<img src=x>/);assert.equal(m.limit,null);assert.equal(m.series[0].limit.min,-3);
});
test('temperature dashboard generated page retains role-scoped navigation, nonce, reports and accessible date drill down',()=>{
 const page=renderPage('suhu_grafik',{uid:'u',name:'Demo',suhu:true},'safe');
 for(const m of page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){assert.match(m[1],/nonce="safe"/);new vm.Script(m[2]);}
 assert.match(page,/id="detailDate" type="date"/);assert.match(page,/id="printGraph"/);
 assert.match(page,/deviationOnly:true/);assert.match(page,/jadwal yang berlaku saat ini/);assert.match(page,/id="heatRows"/);
 assert.match(page,/data-days="365"/);assert.match(page,/data-days="all"/);
 assert.match(page,/id="exportRaw"/);assert.match(page,/id="exportSummary"/);assert.match(page,/id="printRaw"/);assert.match(page,/id="printSummary"/);
});

test('temperature dashboard mock DOM initializes 30 WITA days, supports comparison, period, deviation history, detail and print',async()=>{
 class Node{
  constructor(tag='div'){this.tagName=tag;this.children=[];this.value='';this.textContent='';this.style={};this.dataset={};this.attrs={};this.listeners={};this.disabled=false;this.checked=false;this.hidden=false;this.clientWidth=760;this.classList={add(){},remove(){},contains(){return true}};}
  setAttribute(k,v){this.attrs[k]=String(v);}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;this.textContent='';}
  insertRow(){const r=new Node('tr');this.append(r);return r;}
  insertCell(){const r=new Node('td');this.append(r);return r;}
  createTHead(){const r=new Node('thead');this.append(r);return r;}
  createTBody(){const r=new Node('tbody');this.append(r);return r;}
  addEventListener(k,f){this.listeners[k]=f;}
  removeEventListener(k){delete this.listeners[k];}
  querySelectorAll(q){return this.children.flatMap(x=>(q==='input:checked'&&x.tagName==='input'&&x.checked?[x]:[]).concat(x.querySelectorAll(q)));}
  scrollIntoView(){}focus(){}
  getBoundingClientRect(){return {left:0,top:0,width:760,height:370};}
  getContext(){return new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});}
  toDataURL(){return 'data:image/png;base64,DEMO';}
  async decode(){}
 }
 const ids={},$=id=>ids[id]??(ids[id]=new Node());
 const periods=['1','7','30','90','365','custom','all'].map(days=>{const n=new Node('button');n.dataset.days=days;return n;});
 $('plotView').value='auto';$('period').value='day';$('chart').parentElement=new Node();
 const rows=[rec('A',day,'06:00',0,{statusSuhu:'Dalam batas'}),rec('A',day,'07:00',4,{statusSuhu:'Di atas batas'}),rec('B',day,'06:00',25,{statusSuhu:'Batas belum diatur'})];
 const overview=temperatureOverview(rows,['A','B'],limits);
 const fixture={success:true,ruangan:['A','B'],petugas:['Demo'],data:rows,total:rows.length,truncated:false,rekapHarian:{rows:[{ruangan:'A',periode:day,min:0,max:4,mean:2,valid:2,jumlah:2,luarBatas:1,tanpaBatas:0}],total:1,truncated:false},rekapBulanan:{rows:[],total:0,truncated:false},dashboard:{today:day,now:'13:00',overview,heatmap:temperatureHeatmap(rows,[{room:'A',times:['06:00','14:00','22:00']}],{today:day,now:'13:00'}),partial:false}};
 let prints=0,previews=0,requests=[],excelRows=null,printed=[];
 const ctx=vm.createContext({
  $,document:{createElement:tag=>new Node(tag),querySelectorAll:q=>q==='[data-days]'?periods:[],body:new Node('body')},window:{devicePixelRatio:1,print:()=>{prints++;printed=$('tempPrint').children.slice();}},ResizeObserver:class{observe(){}disconnect(){}},
  status:(n,msg)=>{n.textContent=msg;},options:(n,values)=>{if(!values.includes(n.value))n.value='';},fillTable:(n,rows)=>{n.rows=rows;},formatTemp:v=>String(v),warnText:()=>'',must:r=>r,downloadXlsx:(_name,rows)=>excelRows=rows,printReport:()=>{},showPrintPreview:paper=>{previews++;printed=paper.children.slice();},witaDateTime:()=>day,
  run:async(name,q)=>{requests.push([name,q]);if(name==='getSessionInfo')return {today:day};if(q.deviationOnly)return {data:[rows[1]],total:1,truncated:false};if(!q.dashboard)return {data:rows.filter(r=>r.ruangan===q.ruangan),total:2,truncated:false};const result=structuredClone(fixture);if(q.ruangan){result.data=result.data.filter(r=>r.ruangan===q.ruangan);result.total=result.data.length;}return result;}
 });
 vm.runInContext(read('web/instalasi/TemperaturePlot.html').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 vm.runInContext(read('web/instalasi/TemperatureReport.html').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 const script=read('web/instalasi/GrafikSuhu.html').match(/<script>([\s\S]*?)<\/script>/)[1].replace("applyPreset('30');","globalThis.initial=applyPreset('30');");
 vm.runInContext(script,ctx);await ctx.initial;
 assert.equal($('from').value,'2026-11-19');assert.equal($('to').value,day);assert.match($('chartTitle').textContent,/harian/);
 assert.equal($('chartRoom').value,'A');assert.equal($('metrics').children.length,4);assert.equal($('heatRows').children.length,1);
 const checkbox=$('compareList').children[0].children[0];checkbox.checked=true;checkbox.listeners.change();assert.match($('chartLimit').textContent,/tanpa pita batas bersama/);
 $('plotView').value='raw';$('plotView').listeners.change();assert.match($('chartTitle').textContent,/Pengukuran aktual/);
 $('historyView').value='outside';await ctx.changeHistory();assert.equal($('records').rows.length,1);assert.equal($('records').rows[0].suhu,4);
 await ctx.openDetail('A',day);assert.equal($('detailsPanel').hidden,false);assert.equal($('detailRows').rows.length,2);assert.equal(requests.at(-1)[1].from,day);
 await $('printGraph').onclick();assert.equal(prints,0);assert.equal(previews,1);assert.ok($('tempPrint').children.length>0);
 // A report is explicitly all staff, 30 days, scoped to one focus room even in comparison mode.
 assert.equal($('print30').disabled,false);
 await $('excel30').onclick();assert.ok(excelRows);assert.equal(requests.at(-1)[1].petugas,'');assert.equal(requests.at(-1)[1].from,'2026-11-19');assert.equal(requests.at(-1)[1].ruangan,'A');
 await $('print30').onclick();assert.equal(prints,0);assert.equal(previews,2);assert.ok(printed.some(n=>n.tagName==='img'));assert.equal(printed.find(n=>n.tagName==='table').children[1].children.length,30);
 await ctx.applyPreset('7');assert.equal($('from').value,'2026-12-12');assert.equal($('to').value,day);
 assert.ok(requests.some(([name,q])=>name==='getSuhuData'&&q.dashboard===true));
});
