// Offline regressions: editable parts only. --baseline reads HEAD without staging or writing git.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const baseline = process.argv.includes('--baseline');
const read = p => baseline ? execFileSync('git', ['show', 'HEAD:' + p], {encoding:'utf8'}) : fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('parts/bsstream/80-settings-css-export.js');
const top = read('parts/bsstream/15-topnav.js');
const source = read('parts/bsstream/50-source-more.js');
const player = read('src/bsplayer.js');
let failures = 0;
function test(name, run) {
    try { run(); console.log('PASS ' + name); }
    catch (e) { failures++; console.error('FAIL ' + name + ': ' + e.message.split('\n')[0]); }
}
test('K: all editable parts parse together without generating a bundle', () => {
    const dir = new URL('../parts/bsstream/', import.meta.url);
    const files = fs.readdirSync(dir).filter(p=>p.endsWith('.js')).sort();
    new vm.Script(files.map(p=>read('parts/bsstream/' + p)).join('\n'));
    new vm.Script(player);
    const ctx=vm.createContext({RAIL:[],ICONS:{film:'<svg />'},hard:()=>'',HARD_DARK:[],HARD_LIGHT:[],T:{}});
    vm.runInContext(css.slice(css.indexOf('    function css('),css.indexOf('    hookSearch();')),ctx);
    assert.ok(ctx.css('#ff0000').includes('selectbox'));
});
test('A: native focus reveals touch menu only', () => {
    const events = {}, calls = [];
    const ctx = vm.createContext({TN:{el:{touch:true}}, $:()=>({on(){return this}}),
        phoneLook:()=>true, hasCls:(el)=>el.touch, touchReveal:(...args)=>calls.push(args)});
    vm.runInContext(top.slice(top.indexOf('    function topBind('), top.indexOf('    // Desktop Tab')), ctx);
    const parent = {}, el = {parentNode:parent, addEventListener:(name, fn)=>events[name]=fn};
    ctx.topBind(el, 'mine');
    assert.equal(typeof events.focus, 'function');
    events.focus(); assert.equal(calls.length, 1); assert.equal(calls[0][0], parent);
    ctx.TN.el.touch=false; events.focus(); assert.equal(calls.length, 1);
    assert.match(css, /\.bs-tn--touch \.bs-tn__i--mine\{[^}]*order:-1/);
});
test('B: hit target >=44px is scoped away from TV', () => {
    assert.match(css, /\.bs-tn--touch \.bs-tn__i\{[^}]*min-height:48px/);
    assert.doesNotMatch(css, /body\.bs-stream-top \.bs-tn \.bs-tn__i\{[^}]*min-height:48px/);
});
test('C: focus does not scale hit rectangle; logo slot already reserved', () => {
    assert.match(css, /focusFill\('\.bs-sh__btn', 0\)/);
    assert.match(css, /\.bs-sh__logo\{position:relative;height:7\.2em/);
});
test('D: search grid minimum 140px, breakpoint below TV', () => {
    assert.match(css, /max-width:1279px/);
    assert.match(css, /@supports\(display:grid\).*minmax\(140px,1fr\)/);
    assert.match(css, /\.bs-ss__grid>\.bs-ss__tile[^}]*min-width:140px/);
});
test('E: small phone retains primary continue label', () => {
    assert.match(css, /max-width:360px\).*bs-sf-play__s\{display:none\}.*bs-sf-play__t\{flex-shrink:0\}/);
});
test('F: actual source screen, full width and wrapping; Back preserved', () => {
    assert.match(css, /\.bs-sx \.bs-sx__left,\.bs-sx \.bs-sx__right\{width:100%/);
    assert.match(css, /\.bs-sx__name,\.bs-sx__state\{[^}]*white-space:normal/);
    assert.match(css, /\.bs-sx \.bs-sx__state\{[^}]*flex-basis:100%/);
    assert.match(source, /bs-sx__back selector/);
    assert.match(source, /backButton\).*on\('hover:enter'.*Activity.backward/);
    assert.match(source, /back: function \(\) \{ Lampa.Activity.backward\(\); \}/);
});
test('J: browser shortcuts, editing, dialogs, TV and double click', () => {
    const calls = [], video = {volume:0.5, muted:false};
    let tv=false, opened=true, controller='player';
    const events = {};
    const ctx = vm.createContext({window:{BSDevice:{tv:()=>tv},addEventListener:(name, fn)=>events[name]=fn},
        document:{addEventListener:(name,fn,capture)=>{assert.equal(capture,false);events['document-'+name]=fn}},
        Lampa:{Platform:{is:name=>name==='browser'},Player:{opened:()=>opened,close:()=>calls.push('close')},
            PlayerVideo:{video:()=>video,playpause:()=>calls.push('pause'),rewind:x=>calls.push(x?'forward':'back'),volume:x=>calls.push(x)},
            Controller:{enabled:()=>({name:controller})},Utils:{toggleFullscreen:()=>calls.push('full')}}});
    const start = player.indexOf('    function desktopPlayerReady(');
    assert.ok(start >= 0, 'desktop key handler must exist');
    vm.runInContext(player.slice(start, player.indexOf('    function start() {', start)), ctx);
    const event = (code, target={}, extra={}) => ({keyCode:code,target,prevented:false,stopped:false,
        preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},stopImmediatePropagation(){this.stopped=true},...extra});
    for (const [code, expected] of [[32,'pause'],[37,'back'],[39,'forward'],[38,0.55],[40,0.45],[70,'full'],[27,'close']]) {
        const e=event(code);ctx.desktopPlayerKey(e);assert.equal(calls.pop(),expected);assert.ok(e.prevented && e.stopped);
    }
    ctx.desktopPlayerKey(event(77));assert.equal(video.muted,true);
    for (const target of [{tagName:'INPUT'},{tagName:'TEXTAREA'},{tagName:'SELECT'},{parentNode:{isContentEditable:true}}]) {
        for (const code of [32,37,38,39,40,77,70,27]) {
            const e=event(code,target);ctx.desktopPlayerKey(e);assert.equal(e.prevented,false);assert.equal(e.stopped,false);
            ctx.desktopPlayerEditingKey(e);assert.equal(e.stopped,true);assert.equal(e.prevented,false);
        }
    }
    const ime=event(229,{tagName:'INPUT'},{isComposing:true});ctx.desktopPlayerKey(ime);ctx.desktopPlayerEditingKey(ime);assert.ok(ime.stopped && !ime.prevented);
    for (const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{repeat:true}]) {
        const e=event(70,{},extra);ctx.desktopPlayerKey(e);assert.equal(calls.length,0);
    }
    controller='select';ctx.desktopPlayerKey(event(70));assert.equal(calls.length,0);
    controller='player';tv=true;ctx.desktopPlayerKey(event(70));assert.equal(calls.length,0);
    tv=false;opened=false;ctx.desktopPlayerKey(event(70));assert.equal(calls.length,0);opened=true;
    ctx.desktopPlayerDoubleClick(event(0,{className:'player-video'}));assert.equal(calls.pop(),'full');
    ctx.desktopPlayerDoubleClick(event(0,{className:'selector',parentNode:{className:'player-video'}}));assert.equal(calls.length,0);
    ctx.desktopPlayerKeys();ctx.desktopPlayerKeys();assert.equal(typeof events.keydown,'function');
    const up=event(70,{tagName:'INPUT'});events['document-keyup'](up);assert.ok(up.stopped && !up.prevented);
});
process.exitCode = failures ? 1 : 0;
