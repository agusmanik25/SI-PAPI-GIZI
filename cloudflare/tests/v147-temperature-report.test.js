import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {temperatureHeatmap,temperatureOverview} from '../src/instalasi/temperature-dashboard.js';
import {summarizeTemperature} from '../src/instalasi/management.js';
const read=k=>readFileSync(new URL('../'+k,import.meta.url),'utf8');
const ctx=vm.createContext({warnText:r=>r.warnings.join('\n')});
for(const f of ['TemperaturePlot','TemperatureReport'])vm.runInContext(read('web/instalasi/'+f+'.html').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
const today='2026-12-18',from='2026-11-19',to=today,room='Freezer <demo>',now='13:00',limits=[{room,min:-3,max:0}],schedules=[{room,times:['06:00','14:00','22:00']}];
const rec=(tanggal,jam,suhu,keterangan='')=>({ruangan:room,tanggal,jam,timestamp:tanggal+' '+jam,suhu,petugas:'=literal',statusSuhu:suhu===null?'Suhu tidak valid':suhu>0?'Di atas batas':'Dalam batas',keterangan});
const plain=v=>JSON.parse(JSON.stringify(v));
function response(rows,schedule=schedules,extra={}){
 return {data:rows,total:rows.length,truncated:false,warnings:[],rekapHarian:summarizeTemperature(rows,'day',limits),dashboard:{today,now,overview:temperatureOverview(rows,[room],limits),heatmap:temperatureHeatmap(rows,schedule,{from,to,today,now}),partial:false},...extra};
}
test('30-day report has exactly 30 dates, every configured slot, blanks and all readable records, including duplicates, missing time, negative and zero',()=>{
 const rows=[rec(from,'06:00',0,'<literal>'),rec(from,'06:15',-2),rec(from,'05:00',1),rec(from,'',null),rec(today,'14:01',2),rec(today,'06:00',null)];
 const r=ctx.temperatureReport30({response:response(rows),room,from,to});
 assert.equal(r.days.length,30);assert.equal(r.days[0].date,from);assert.equal(r.days.at(-1).date,to);
 assert.deepEqual(plain(r.days[0].slots.map(s=>[s.status,s.rows.length])),[['Sudah dicatat',2],['Terlewat',0],['Terlewat',0]]);
 assert.equal(r.days[0].other.length,2);assert.deepEqual(plain(r.days.at(-1).slots.map(s=>s.status)),['Belum dicatat','Belum waktunya','Belum waktunya']);
 assert.equal(r.counts.filled,1);assert.equal(r.counts.due,88);assert.equal(r.counts.planned,90);
 const all=r.days.flatMap(d=>[...d.slots.flatMap(s=>s.rows),...d.other]);assert.equal(all.length,rows.length);assert.equal(new Set(all).size,rows.length);
 const grid=ctx.temp30Grid(r);assert.match(grid[0][1],/06:00 WITA · 0 °C/);assert.match(grid[0][1],/<literal>/);assert.match(grid[0][4],/Jam tidak valid/);assert.match(grid.at(-1)[2],/waktu mendatang/);
 const excel=ctx.temp30ExcelRows(r);const header=excel.findIndex(r=>r[0]==='Tanggal WITA');
 const detail=excel.slice(header+1);assert.equal(detail.filter(r=>r[4]===0).length,1);assert.equal(detail.filter(r=>r[4]===-2).length,1);assert.equal(detail.filter(r=>r[5]==='=literal').length,rows.length);
});
test('30-day export blocks incomplete/truncated response, unavailable data, and wrong period or room',()=>{
 const good=response([rec(from,'06:00',0)]);
 for(const r of [{...good,truncated:true},{...good,total:2},{...good,rekapHarian:{truncated:true}},{...good,dashboard:{...good.dashboard,overview:[{room,available:false}]}},{...good,data:[{...good.data[0],ruangan:'Other'}]}])
  assert.throws(()=>ctx.temperatureReport30({response:r,room,from,to}));
 assert.throws(()=>ctx.temperatureReport30({response:good,room,from:'2026-11-20',to}));
 assert.throws(()=>ctx.temperatureReport30({response:good,room,from:'2026-11-20',to:'2026-12-19'}));
});
test('30-day report handles custom schedules and no active schedule without inventing slots, propagates partial data warnings',()=>{
 const rows=[rec(from,'07:30',-1)],base=response(rows,[{room,times:['07:30','15:45']}]);
 const r=ctx.temperatureReport30({response:base,room,from,to});
 assert.deepEqual(plain(r.times),['07:30','15:45']);assert.equal(r.counts.planned,60);
 const no=response(rows,[]);no.dashboard.partial=true;no.warnings=['Tab tidak terbaca'];
 const report=ctx.temperatureReport30({response:no,room,from,to});
 assert.equal(report.times.length,0);assert.equal(report.days[0].other.length,1);
 assert.match(report.notices.join(' '),/Jadwal aktif tidak tersedia.*PERINGATAN.*Tab tidak terbaca/);
});
test('30-day report supports month boundary and presents empty days instead of 0',()=>{
 const r=ctx.temperatureReport30({response:response([]),room,from,to});
 assert.equal(r.days[12].date,'2026-12-01');assert.equal(r.days[0].slots[0].status,'Terlewat');
 assert.equal(r.overview.min,null);assert.equal(r.records,0);
 assert.equal(ctx.temp30Grid(r).length,30);assert.match(ctx.temp30Metadata(r).join(' '),/Min: —/);
});
test('30-day Excel retains full detail if grid cell exceeds Excel text length',()=>{
 const rows=Array.from({length:40},(_,i)=>rec(from,'06:00',0,'A'.repeat(900)+i));
 const r=ctx.temperatureReport30({response:response(rows),room,from,to});
 const excel=ctx.temp30ExcelRows(r),grid=excel.find(row=>row[0]===from);
 assert.match(grid[1],/Rincian numerik/);assert.equal(excel.filter(row=>row[5]==='=literal').length,40);
});
test('30-day Excel has optional wrapped columns and safe string cells while legacy writer remains unchanged',()=>{
 const c=vm.createContext({TextEncoder});
 vm.runInContext(read('web/instalasi/Reports.html').match(/<script>([\s\S]*?)<\/script>/)[1],c);
 const bytes=c.makeXlsx([['Tanggal','Suhu','Petugas'],['2026-12-18',0,'=literal\ncatatan']],{temperatureGrid:true});
 const dv=new DataView(bytes.buffer),dec=new TextDecoder(),files=new Map();
 for(let i=0;dv.getUint32(i,true)===0x04034b50;){const len=dv.getUint32(i+18,true),nl=dv.getUint16(i+26,true),xl=dv.getUint16(i+28,true),start=i+30+nl+xl;files.set(dec.decode(bytes.slice(i+30,i+30+nl)),dec.decode(bytes.slice(start,start+len)));i=start+len;}
 assert.equal(files.size,6);assert.match(files.get('xl/styles.xml'),/wrapText="1"/);
 assert.match(files.get('xl/worksheets/sheet1.xml'),/<cols>.*customWidth="1"/);
 assert.match(files.get('xl/worksheets/sheet1.xml'),/<c r="B2" s="1"><v>0<\/v>/);
 assert.match(files.get('xl/worksheets/sheet1.xml'),/t="inlineStr".*=literal\ncatatan/s);
 assert.ok(!files.get('xl/worksheets/sheet1.xml').includes('<f>'));
 assert.match(files.get('xl/_rels/workbook.xml.rels'),/styles.xml/);
});
