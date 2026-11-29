'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'efeitos.js'),'utf8');
const css=fs.readFileSync(path.join(root,'animacoes_v96_4.css'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.match(html,/animacoes_v96_4\.css/);
for(const hero of ['arthur','medusa','alice','sinbad']){assert.match(code,new RegExp(`\\b${hero}: \\{ label:`));assert.match(css,new RegExp(`\\.brm-strike-${hero}\\b`));}
assert.match(css,/prefers-reduced-motion/);assert.match(css,/graphics-no-motion/);assert.match(css,/graphics-low/);
const mounted=[];
function makeNode(tag){const el={tag,children:[],style:{},className:'',dataset:{},classList:{contains:()=>true,remove(){},add(){}},listeners:{},appendChild(child){this.children.push(child);return child},setAttribute(){},addEventListener(type,fn){this.listeners[type]=fn},remove(){this.removed=true},getBoundingClientRect(){return {left:50,top:80,width:40,height:40}}};return el}
const body=makeNode('body');body.classList.contains=()=>false;body.appendChild=(el)=>{mounted.push(el);return el};
const cell=makeNode('cell');const arena=makeNode('arena');
const document={body,hidden:false,activeElement:null,getElementById(id){return id==='arena-screen'?arena:null},querySelector(sel){return sel.includes('.board-cell')?cell:null},createElement:makeNode,addEventListener(){}};
const ctx={window:{matchMedia:()=>({matches:false}),setTimeout(){}},document,Element:{prototype:{animate(){}}},console};
vm.runInNewContext(code,ctx,{filename:'efeitos.js'});
const fx=ctx.window.BRMatchedFX;
function state(hero,netDamage,def=true,isHero=true){return {owner:{id:hero,size:'BIG'},tempAttacker:{isHero,obj:{pos:2}},tempTarget:{obj:{pos:4}},netDamage,defCardUsed:def?{}:null}}
for(const hero of ['arthur','medusa','alice','sinbad']){
 let n=mounted.filter(x=>x.className.includes('brm-strike-fx')).length;fx.combatStart(state(hero,3));assert.equal(mounted.filter(x=>x.className.includes('brm-strike-fx')).length,n+1,hero+' preparation');assert.match(mounted.at(-1).className,new RegExp('brm-strike-'+hero));
 n=mounted.filter(x=>x.className.includes('brm-strike-fx')).length;fx.combatResult(state(hero,3));assert.equal(mounted.filter(x=>x.className.includes('brm-strike-fx')).length,n+1,hero+' impact');assert.match(mounted.at(-1).className,/brm-strike-impact/);
 n=mounted.filter(x=>x.className.includes('brm-strike-fx')).length;fx.combatResult(state(hero,0));assert.equal(mounted.filter(x=>x.className.includes('brm-strike-fx')).length,n+1,hero+' block');assert.match(mounted.at(-1).className,/brm-strike-defended/);
}
let n=mounted.filter(x=>x.className.includes('brm-strike-fx')).length;fx.combatResult(state('arthur',0,false));assert.equal(mounted.filter(x=>x.className.includes('brm-strike-fx')).length,n,'no fake shield without defense');
n=mounted.filter(x=>x.className.includes('brm-strike-fx')).length;fx.combatStart(state('arthur',4,true,false));assert.equal(mounted.filter(x=>x.className.includes('brm-strike-fx')).length,n,'no hero-specific effect for sidekick');
document.body.classList.contains=(cls)=>cls==='graphics-no-motion';n=mounted.filter(x=>x.className.includes('brm-strike-fx')).length;fx.combatResult(state('medusa',2));assert.equal(mounted.filter(x=>x.className.includes('brm-strike-fx')).length,n,'reduce motion honored');
console.log('V96.4: 4 heroes, attack windup, hit, block, hidden information safety and reduced motion OK');
