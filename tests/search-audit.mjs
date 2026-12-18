// Offline regressions against the editable parts. No network, storage or generated bundle.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read = name => fs.readFileSync(new URL('../parts/bsstream/' + name, import.meta.url), 'utf8');
const data = read('60-episodes-search-data.js');
const screen = read('70-search-screen.js');
const context = vm.createContext({ window: {}, isArr: Array.isArray, isTv: c => !!c.first_air_date, SS_KEEP: 200 });
vm.runInContext(screen.slice(screen.indexOf('    function ssYear('), screen.indexOf('    /** Элементы-')), context);
vm.runInContext(data.slice(data.indexOf('    function ssNorm('), data.indexOf('    /** Выбор над результатами')), context);
const st = context.ssStore('dune');
const rows = Array.from({length: 220}, (_, i) => ({id:i + 1,title:'Unrelated ' + i,release_date:'2020-01-01',popularity:1000 + i}));
context.ssAdd(st, [{type:'movie',results:rows}], 'Plugin', {title:'Plugin'});
const dune = [
  {id:438631,title:'Дюна',original_title:'Dune',release_date:'2021-09-15',popularity:1},
  {id:693134,title:'Дюна: Часть вторая',original_title:'Dune: Part Two',release_date:'2024-02-27',popularity:2}
];
context.ssAdd(st, [{type:'movie',results:dune}], 'TMDB', {title:'TMDB'});
assert.equal(st.list.length, 200);
assert.deepEqual(Array.from(context.ssOrder(st.list, st.q).slice(0,2), e => e.c.id), [438631,693134]);
const ru = context.ssStore('Дюна');
context.ssAdd(ru,[{type:'movie',results:dune}],'TMDB',{title:'TMDB'});
assert.equal(ru.list.length,2, 'different release years must not deduplicate');
const element = () => ({children:[],style:{},value:'',events:{},setAttribute(){},
  appendChild(child){this.children.push(child)},addEventListener(name,fn){this.events[name]=fn}});
const heard = [];
const dom = vm.createContext({window:{},document:{createElement:element},Q_MAX:80,KB_KEY:'kb',
  lsGet:()=>'',lsSet:()=>{},div:()=>element(),voiceOk:()=>false,
  $:()=>({toggleClass(){}})});
vm.runInContext(screen.slice(screen.indexOf('    function ssKeyboard('),screen.indexOf('    function SearchScreen(')),dom);
const kb=dom.ssKeyboard(element(),{nativeInput:true,label:'Search',heard:value=>heard.push(value)});
kb.input.value='Дюна Dune';kb.input.events.input();assert.equal(heard.pop(),'Дюна Dune');
kb.input.events.compositionstart();kb.input.value='に';kb.input.events.input();assert.equal(heard.length,0);
assert.equal(kb.composing(),true);kb.input.events.compositionend();assert.equal(heard.pop(),'に');
assert.equal(kb.composing(),false);kb.show('に');assert.equal(kb.input.value,'に');
const keyCode = screen.slice(screen.indexOf('        function onKey(e)'), screen.indexOf('        function kbOff()'));
const self = {};
let searches = 0;
const input = {tagName:'INPUT'};
const ctx = vm.createContext({q:'abc',dead:false,self,KB:{input,composing:()=>false},
  Lampa:{Controller:{enabled:()=>({name:'content'})},Activity:{active:()=>({activity:{component:self}})}},
  timer:0,clearTimeout:()=>{},find:()=>searches++,changed:()=>{},type:()=>{}});
vm.runInContext(keyCode,ctx);
const event = (key, target = {}, extra = {}) => ({key,target,prevented:false,stopped:false,
  preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},stopImmediatePropagation(){this.stopped=true},...extra});
let e = event('Backspace');ctx.onKey(e);assert.equal(ctx.q,'ab');assert.ok(e.prevented && e.stopped);
e=event('Delete');ctx.onKey(e);assert.equal(ctx.q,'ab');assert.ok(e.prevented);
for (const key of ['a','c','v','x','Home','End','ArrowLeft','ArrowRight','Backspace','Delete']) {
  e=event(key,input,{ctrlKey:key.length===1});ctx.onKey(e);
  assert.equal(e.prevented,false, key + ' retains browser editing default');assert.equal(e.stopped,true);
}
for (const extra of [{isComposing:true},{keyCode:229}]) {
  e=event('Enter',input,extra);ctx.onKey(e);assert.equal(e.prevented,false);assert.equal(searches,0);
}
e=event('Enter',input);ctx.onKey(e);assert.equal(searches,1);assert.equal(e.prevented,true);
e=event('Enter',input);ctx.onNativeKeyUp(e);assert.equal(e.stopped,true);assert.equal(e.prevented,false);
e=event('Backspace',{tagName:'TEXTAREA'});ctx.onKey(e);assert.equal(e.prevented,false);assert.equal(ctx.q,'ab');
console.log('search-audit: offline relevance, bounded storage, deduplication, Backspace, native editing and IME guards passed');
