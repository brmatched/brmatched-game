"use strict";
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'animacoes_v96_7.js'),'utf8');
const cls=new Set();let classes={add:s=>cls.add(s),remove:s=>cls.delete(s)};
const elements=new Map([
 ['arena-screen',{classList:{contains:v=>v==='active'}}],
 ['p1-card-display',{classList:classes,offsetWidth:90}],
 ['p2-card-display',{classList:classes,offsetWidth:90}],
 ['arena-preview',{classList:classes,offsetWidth:90}],
 ['selected-arena-badge',{classList:classes,offsetWidth:90}],
 ['game-over-overlay',{style:{display:'flex'},classList:classes,offsetWidth:90}],
 ['connection-state',{classList:classes,offsetWidth:90}]
]);
const spawned=[];const document={hidden:false,body:{classList:{contains:()=>false},appendChild:n=>spawned.push(n)},getElementById:id=>elements.get(id),querySelectorAll:()=>[],createElement:()=>({className:'',textContent:'',setAttribute(){},remove(){}})};
const window={setTimeout:()=>1,clearTimeout(){},matchMedia:()=>({matches:false})};
vm.runInNewContext(source,{document,window});const fx=window.BRMatchedExtraFX;
assert.ok(fx);for(const k of ['heroSelect','mapChange','opening','heroArrival','victory','connection','onlineStart','clear']) assert.equal(typeof fx[k],'function');
assert.equal(fx.heroSelect('p1'),true);
fx.mapChange('marmoreal');fx.opening();fx.victory(true,'VITÓRIA');fx.connection('retrying');
assert.ok(spawned.length>=1);
for(const file of ['index.html','online.html']){const s=fs.readFileSync(path.join(root,file),'utf8');assert.ok(s.includes('animacoes_v96_7.js')&&s.includes('animacoes_v96_7.css'));}
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
for(const x of ['BRMatchedExtraFX?.heroSelect','BRMatchedExtraFX?.mapChange','BRMatchedExtraFX?.opening','BRMatchedExtraFX?.victory']) assert.ok(engine.includes(x),x);
const online=fs.readFileSync(path.join(root,'online_v69.js'),'utf8');assert.ok(online.includes('BRMatchedExtraFX?.connection')&&online.includes('BRMatchedExtraFX?.onlineStart'));
console.log('teste_v96_7_animacoes: OK');
