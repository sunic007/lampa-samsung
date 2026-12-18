// Offline controller/DOM contract test; no app boot, network or persisted settings.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code = fs.readFileSync('parts/bsstream/15-topnav.js', 'utf8');
const start = code.indexOf('    function topTab(e)');
const end = code.indexOf('    /**', start);
let focused, entered = 0;
const node = () => ({ attrs:{}, getBoundingClientRect:() => ({width:80,height:48,left:10,right:90,top:10,bottom:58}),
    setAttribute(k,v) { this.attrs[k]=v; }, getAttribute(k) { return this.attrs[k]; }, focus() { focused=this; context.document.activeElement=this; } });
const nodes = [node(),node(),node()];
const context = {TN:{on:true,shown:true},TOP:'top',TOP_LIVE:{content:1},
    document:{activeElement:null,querySelectorAll:()=>nodes}, window:{innerWidth:1280,innerHeight:720,getComputedStyle:()=>({visibility:'visible'})},
    Lampa:{Controller:{enabled:()=>({name:'content'})}}, $:()=>({trigger:type=>{if(type==='hover:enter') entered++;}})};
vm.createContext(context); vm.runInContext(code.slice(start,end),context);
const key = (keyCode,extra={}) => ({keyCode,target:{tagName:'DIV'},preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra});
let e=key(9); context.topTab(e); assert.equal(focused,nodes[0]); assert.ok(e.prevented);
context.topTab(key(9)); assert.equal(focused,nodes[1]);
context.topTab(key(9,{shiftKey:true})); assert.equal(focused,nodes[0]);
context.document.activeElement=null; context.topTab(key(9,{shiftKey:true})); assert.equal(focused,nodes[2]);
e=key(9,{target:{tagName:'INPUT'}}); context.topTab(e); assert.equal(e.prevented,undefined);
e=key(37); context.topTab(e); assert.equal(e.prevented,undefined);
e=key(9,{isComposing:true}); context.topTab(e); assert.equal(e.prevented,undefined);
context.topTab(key(13,{target:nodes[0]})); assert.equal(entered,1);
nodes[0].attrs['data-top']='mine';
context.topFocus=key=>{ assert.equal(key,'mine'); context.Lampa.Controller.enabled=()=>({name:'top'}); };
let restored;
context.Lampa.Controller.toggle=name=>{restored=name;};
context.document.activeElement=null; context.topTab(key(9)); assert.equal(context.TN.tabPrev,'content');
context.topTab(key(9)); assert.equal(restored,'content'); assert.equal(focused,nodes[1]);
context.Lampa.Controller.enabled=()=>({name:'modal'}); e=key(9); context.topTab(e); assert.equal(e.prevented,undefined);
console.log('UI Tab audit: 10 contracts passed (stub DOM; no browser geometry verification).');
