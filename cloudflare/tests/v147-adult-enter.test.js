import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import pages from '../src/instalasi/generated/pages.js';

const marker='BEGIN ADULT ENTER NAVIGATION V147';
const source=pages.asuhan.match(/<!-- BEGIN ADULT ENTER NAVIGATION V147 -->\s*<script>([\s\S]*?)<\/script>/)?.[1];
function fixture(){
 const listeners={},ordered=[],timers=new Map();let focus=null,observer,id=0;
 class Field{
  constructor(name,attrs={}){Object.assign(this,{name,tag:'input',type:'text',tabIndex:0,visible:true,visibility:'visible',disabled:false,readOnly:false,attrs:{},...attrs});}
  matches(s){return s==='input,select,textarea'?['input','select','textarea'].includes(this.tag):s==='input,textarea'?['input','textarea'].includes(this.tag):s===':disabled'?this.disabled||this.fieldsetDisabled:s===this.tag;}
  closest(){return this.hiddenParent||this.closedDetails||this.inertParent?{}:null;}
  getClientRects(){return this.visible?[{}]:[];}
  focus(){focus=this;}
  hasAttribute(k){return Object.hasOwn(this.attrs,k);}
  setAttribute(k,v){this.attrs[k]=v;}
  querySelectorAll(){return [];}
 }
 const form={querySelectorAll:()=>ordered,addEventListener:(key,fn)=>listeners[key]=fn};
 const add=(name,attrs)=>{const field=new Field(name,attrs);ordered.push(field);return field;};
 const first=add('rm'),hidden=add('extra',{hiddenParent:true}),readonly=add('bbi',{readOnly:true}),disabled=add('busy',{disabled:true}),closed=add('collapsed',{closedDetails:true}),noBox=add('displayNone',{visible:false}),neg=add('negativeTab',{tabIndex:-1}),fieldset=add('fieldset',{fieldsetDisabled:true}),visibility=add('visibility',{visibility:'hidden'}),inert=add('inert',{inertParent:true}),hiddenInput=add('hiddenInput',{type:'hidden'}),name=add('name'),textarea=add('notes',{tag:'textarea',type:'textarea'}),select=add('choice',{tag:'select',type:'select-one'}),etiology=add('etiology',{list:{options:[{}]}}),last=add('last'),recorder=add('staff',{readOnly:true}),button=add('save',{tag:'button',type:'submit'});
 const ctx={document:{getElementById:k=>{assert.equal(k,'formDewasa');return form;}},HTMLElement:Field,getComputedStyle:el=>({visibility:el.visibility}),MutationObserver:class{constructor(fn){observer=fn;}observe(){}} ,setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:key=>timers.delete(key)};
 runInNewContext(source,ctx);
 function key(el,opts={}){focus=el;let prevented=false;listeners.keydown({target:el,key:'Enter',preventDefault:()=>prevented=true,...opts});return {focus,prevented};}
 function submit(){let blocked=false,stopped=false;listeners.submit({preventDefault:()=>blocked=true,stopImmediatePropagation:()=>stopped=true});return {blocked,stopped};}
 function flush(){for(const fn of timers.values())fn();timers.clear();}
 return {first,name,textarea,select,etiology,last,recorder,button,key,submit,flush,add:(n,a)=>{const el=add(n,a);observer([{addedNodes:[el]}]);return el;},hidden,readonly,disabled,closed};
}
test('adult Enter navigation is scoped only to the adult page',()=>{
 assert.ok(source);
 for(const [page,html] of Object.entries(pages))if(page!=='asuhan')assert.ok(!html.includes(marker),page);
 assert.match(pages.asuhan,/<button type="submit"[^>]*id="btnDewasa"/);
});
test('Enter follows visible editable field order and skips readonly, collapsed, disabled, hidden and non-input controls',()=>{
 const f=fixture();
 assert.deepEqual(f.key(f.first),{focus:f.name,prevented:true});
 assert.deepEqual(f.key(f.name),{focus:f.textarea,prevented:true});
 assert.deepEqual(f.key(f.textarea),{focus:f.select,prevented:true});
 assert.deepEqual(f.key(f.recorder),{focus:f.recorder,prevented:true});
 assert.deepEqual(f.key(f.last),{focus:f.last,prevented:true});
 assert.deepEqual(f.key(f.button),{focus:f.button,prevented:false});
 assert.deepEqual(f.submit(),{blocked:false,stopped:false});
});
test('Tab, modifier keys, textarea Shift+Enter and composition keep native behavior',()=>{
 const f=fixture();
 for(const opts of [{key:'Tab'},{isComposing:true},{keyCode:229},{ctrlKey:true},{metaKey:true},{altKey:true},{defaultPrevented:true}])assert.equal(f.key(f.first,opts).prevented,false);
 assert.equal(f.key(f.textarea,{shiftKey:true}).prevented,false);
 assert.deepEqual(f.key(f.first,{repeat:true}),{focus:f.first,prevented:true});
});
test('select and datalist keep native choice while suppressing implicit submission',()=>{
 const f=fixture();
 for(const field of [f.select,f.etiology]){
  assert.equal(f.key(field).prevented,false);
  assert.deepEqual(f.submit(),{blocked:true,stopped:true});
  f.flush();assert.deepEqual(f.submit(),{blocked:false,stopped:false});
 }
 f.etiology.list.options=[];
 assert.deepEqual(f.key(f.etiology),{focus:f.last,prevented:true});
});
test('dynamic fields and freshly visible clinical panels participate without re-binding',()=>{
 const f=fixture(),added=f.add('new-PES');
 assert.equal(f.first.attrs.enterkeyhint,'next');
 assert.equal(added.attrs.enterkeyhint,'next');
 assert.equal(f.recorder.attrs.enterkeyhint,undefined);
 assert.deepEqual(f.key(f.last),{focus:added,prevented:true});
 f.hidden.hiddenParent=false;
 assert.deepEqual(f.key(f.first),{focus:f.hidden,prevented:true});
 f.closed.closedDetails=false;
 assert.deepEqual(f.key(f.hidden),{focus:f.closed,prevented:true});
});
