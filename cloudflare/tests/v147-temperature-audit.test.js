import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {scheduleStatus,evaluateTemperature,summarizeTemperature} from '../src/instalasi/management.js';
import {formatDate} from '../src/instalasi/data.js';
const read=k=>readFileSync(new URL('../'+k,import.meta.url),'utf8');
const date='2026-12-18',slots=[{room:'A',times:['06:00','14:00','22:00']},{room:'B',times:['00:00','11:30']}];
const states=(rows,now,unavailable=[])=>scheduleStatus(slots,rows,date,now,unavailable).map(x=>x.status);
test('v147 audit 5 WITA slot boundaries, exactly midnight and each new slot, no prior-day carryover',()=>{
 const rows=[
  {ruangan:'A',tanggal:'2026-12-17',jam:'22:10',suhu:8},
  {ruangan:'A',tanggal:date,jam:'06:00',suhu:0},
  {ruangan:'A',tanggal:date,jam:'14:00',suhu:-2},
  {ruangan:'A',tanggal:date,jam:'22:00',suhu:1},
  {ruangan:'B',tanggal:date,jam:'00:00',suhu:4},
  {ruangan:'B',tanggal:date,jam:'11:30',suhu:null}
 ];
 assert.equal(formatDate(new Date('2026-12-17T16:00:00Z'),'Asia/Makassar','yyyy-MM-dd'),date);
 assert.equal(formatDate(new Date('2026-12-17T16:00:00Z'),'Asia/Makassar','HH:mm'),'00:00');
 assert.deepEqual(states(rows,'00:00'),['Belum waktunya','Belum waktunya','Belum waktunya','Sudah dicatat','Belum waktunya']);
 assert.deepEqual(states(rows,'06:00'),['Sudah dicatat','Belum waktunya','Belum waktunya','Sudah dicatat','Belum waktunya']);
 assert.deepEqual(states(rows,'14:00'),['Sudah dicatat','Sudah dicatat','Belum waktunya','Sudah dicatat','Belum dicatat']);
 assert.deepEqual(states(rows,'22:00'),['Sudah dicatat','Sudah dicatat','Sudah dicatat','Sudah dicatat','Belum dicatat']);
});
test('v147 audit 5 no credit for bogus clock, future reading, invalid numeric value or unavailable tab',()=>{
 const rows=[
  {ruangan:'A',tanggal:date,jam:'06:1a',suhu:0},
  {ruangan:'A',tanggal:date,jam:'06:00',suhu:'0'},
  {ruangan:'A',tanggal:date,jam:'14:30',suhu:-1},
  {ruangan:'B',tanggal:date,jam:'00:00',suhu:0}
 ];
 assert.deepEqual(states(rows,'14:00',['B']),['Terlewat','Belum dicatat','Belum waktunya','Data tidak tersedia','Data tidak tersedia']);
});
test('v147 audit 5 same inclusive configured limits, no invented limit, negative and exact zero statistics',()=>{
 const limits=[{room:'A',min:-3,max:0}];
 assert.deepEqual([-4,-3,0,.01,null].map(v=>evaluateTemperature(v,'A',limits)),['Di bawah batas','Dalam batas','Dalam batas','Di atas batas','Tidak ada nilai']);
 assert.equal(evaluateTemperature(0,'B',limits),'Batas belum diatur');
 const rows=[-4,-3,0,.01,null].map(suhu=>({tanggal:date,ruangan:'A',suhu}));
 rows.push({tanggal:date,ruangan:'B',suhu:0});
 const s=summarizeTemperature(rows,'day',limits).rows;
 assert.deepEqual([s[0].valid,s[0].jumlah,s[0].min,s[0].max,s[0].mean,s[0].luarBatas],[4,5,-4,.01,-1.748,2]);
 assert.deepEqual([s[1].valid,s[1].min,s[1].mean,s[1].tanpaBatas],[1,0,0,1]);
});
test('v147 audit 5 form note capabilities block incorrect tab, keep typed note, allow empty optional note',()=>{
 const html=read('web/instalasi/IndexSuhu.html');
 const src=html.slice(html.indexOf('function selectedCapability()'),html.indexOf('function render()'));
 const nodes={room:{value:''},note:{value:''},noteHint:{}};
 const ctx=vm.createContext({$:k=>nodes[k],busy:false,roomCapabilities:JSON.parse('{"A":{"writable":true,"note":true},"B":{"writable":true,"note":false},"C":{"writable":false,"note":false},"__proto__":{"writable":true,"note":false}}')});
 vm.runInContext(src,ctx);
 assert.equal(ctx.noteAndRoomInfo(),false);assert.equal(nodes.note.disabled,true);
 nodes.room.value='A';assert.equal(ctx.noteAndRoomInfo(),true);assert.equal(nodes.note.disabled,false);
 nodes.note.value='Catatan belum tersimpan';nodes.room.value='B';assert.equal(ctx.noteAndRoomInfo(),false);assert.equal(nodes.note.value,'Catatan belum tersimpan');assert.equal(nodes.note.disabled,false);
 assert.match(nodes.noteHint.textContent,/kosongkan sebelum menyimpan/);
 nodes.note.value='';assert.equal(ctx.noteAndRoomInfo(),true);assert.equal(nodes.note.disabled,true);
 nodes.room.value='C';assert.equal(ctx.noteAndRoomInfo(),false);assert.match(nodes.noteHint.textContent,/header/);
 nodes.room.value='__proto__';assert.equal(ctx.noteAndRoomInfo(),true);
 nodes.room.value='toString';assert.equal(ctx.noteAndRoomInfo(),false);
});
test('v147 audit 5 chart preserves per-room series, chronology, numeric zero and negative; excludes null without converting to zero',()=>{
 const html=read('web/instalasi/TemperaturePlot.html');
 const ctx=vm.createContext({});
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 const input={rooms:['A','B'],view:'raw',records:[
  {ruangan:'A',tanggal:'2026-12-18',jam:'14:00',timestamp:'2026-12-18 14:00',suhu:0},
  {ruangan:'B',tanggal:'2026-12-18',jam:'14:00',timestamp:'2026-12-18 14:00',suhu:8},
  {ruangan:'A',tanggal:'2026-12-18',jam:'06:00',timestamp:'2026-12-18 06:00',suhu:-2},
  {ruangan:'A',tanggal:'2026-12-18',jam:'05:00',timestamp:'2026-12-18 05:00',suhu:null},
  {ruangan:'B',tanggal:'2026-12-18',jam:'03:00',timestamp:'2026-12-18 03:00',suhu:'7'}
 ]};
 const data=JSON.parse(JSON.stringify(ctx.temperaturePlotModel(input)));
 assert.deepEqual(data.series.map(s=>[s.room,s.points.map(p=>p.y)]),[['A',[-2,0]],['B',[8]]]);
 assert.equal(data.series[0].points[1].x-data.series[0].points[0].x,8*3600000);
 assert.equal(data.limit,null);
 assert.match(read('web/instalasi/GrafikSuhu.html'),/Sumbu waktu WITA proporsional/);
});
