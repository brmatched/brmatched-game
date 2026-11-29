'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
function cls(){const data=new Set();return {add(x){data.add(x);},remove(...xs){for(const x of xs)data.delete(x);},toggle(x,on){if(on)data.add(x);else data.delete(x);},contains(x){return data.has(x);}};}
const cells=[0,1,2,3].map(i=>({dataset:{node:String(i)},circle:{classList:cls()},querySelector(sel){return sel==='circle'?this.circle:null;}}));
const elements={
  board:{classList:cls(),querySelectorAll(sel){return sel==='.online-board-cell'?cells:[];},getBoundingClientRect(){return {left:0,top:0,width:200,height:120};}},
  'decision-panel':{classList:cls()},hand:{classList:cls(),getBoundingClientRect(){return {left:100,top:180,width:100,height:50};}},
};
for(const seat of [1,2]) for(const id of [`online-deck-count-p${seat}`,`online-discard-count-p${seat}`,`online-deck-p${seat}`,`online-discard-p${seat}`])elements[id]={classList:cls(),getBoundingClientRect(){return {left:seat*75,top:40,width:50,height:50};},textContent:''};
const spawned=[];
const body={classList:cls(),appendChild(el){spawned.push(el);}};
const document={hidden:false,body,createElement(tag){return {tagName:tag,classList:cls(),style:{},setAttribute(){},animate(){return {addEventListener(){}};},remove(){}};},getElementById(id){return elements[id]||null;}};
const window={matchMedia(){return {matches:false};},setTimeout(fn){/* don't expire early */}};
const context={window,document,Element:function(){},console};
vm.runInNewContext(fs.readFileSync(path.join(root,'online_v96_3.js'),'utf8'),context);
const fx=window.BRMatchedOnlineFX;
function match(handOpponent=5,options=null,otherHp=10){return {phase:'ACTIVE',turn:1,winner:null,publicLog:[],choice:options,players:[
 {seat:1,handCount:5,deckCount:25,discard:[],units:[{id:'hero',pos:0,hp:12}]},
 {seat:2,handCount:handOpponent,deckCount:25,discard:[],units:[{id:'hero',pos:2,hp:otherHp}]}
]};}
const s=(revision,m)=>({roomId:'PUBLIC',revision,match:m});
fx.update(s(1,match()),1);
assert.equal(cells.some(c=>c.circle.classList.contains('brm-online-valid')),false);
fx.update(s(2,match(6,{kind:'MOVE_EFFECT',seat:1,waiting:false,options:[{id:'1',label:'Casa 1'},{id:'3',label:'Casa 3'}]})),1);
assert.equal(cells[1].circle.classList.contains('brm-online-valid'),true);
assert.equal(cells[3].circle.classList.contains('brm-online-valid'),true);
assert.equal(cells[2].circle.classList.contains('brm-online-valid'),false);
assert.equal(elements['decision-panel'].classList.contains('brm-choice-outline'),true);
// Entrega SSE repetida: nenhuma animação extra
const oldCount=spawned.length;
fx.update(s(2,match(6,{kind:'MOVE_EFFECT',seat:1,waiting:false,options:[{id:'1',label:'Casa 1'},{id:'3',label:'Casa 3'}]})),1);
assert.equal(spawned.length,oldCount);
// J2 recebe decisão privada, usuário J1 não destaca nem descobre opções
fx.update(s(3,match(6,{kind:'MOVE_EFFECT',seat:2,waiting:false,options:[{id:'0',label:'SOMENTE J2'}]})),1);
assert.equal(cells.some(c=>c.circle.classList.contains('brm-online-valid')),false);
assert.equal(elements['decision-panel'].classList.contains('brm-choice-outline'),false);
// Um ganho real de vida pública produz feedback sem mostrar cartas
fx.update(s(4,match(6,null,12)),1);
assert(spawned.some(x=>String(x.textContent).includes('J2: +2 PV')));
assert(!spawned.some(x=>String(x.textContent).includes('SOMENTE J2')));
console.log('V96.6: fluxo online em memória — seleção autorizada, sigilo, idempotência e cura pública OK');
