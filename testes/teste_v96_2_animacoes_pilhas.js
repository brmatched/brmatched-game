'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const script = fs.readFileSync(path.join(__dirname, '../efeitos.js'),'utf8');
const animations = [];
const boxes = { 'arena-screen': {width:100,height:100}, 'visual-draw-pile-p1':{width:80,height:110}, 'visual-draw-pile-p2':{width:80,height:110}, 'visual-discard-slot-p1':{width:80,height:110}, 'visual-discard-slot-p2':{width:80,height:110}, 'cards-hand-rack':{width:300,height:170} };
const nodes = {};
function el(id) {
  if (!nodes[id]) nodes[id] = {id, classList:{contains:x=>x==='active',add(){},remove(){}}, getBoundingClientRect(){const d=boxes[id]||{width:0,height:0}; return {left:0,top:0,...d};}, style:{}, appendChild(){}, remove(){}, setAttribute(){}, addEventListener(){}, animate(frames,options){animations.push({id,frames,options,kind:this.className,background:this.style.backgroundImage});return {addEventListener(){}};} };
  return nodes[id];
}
const document={hidden:false,body:{classList:{contains:()=>false},appendChild(x){x.animate = function(f,o){animations.push({frames:f,options:o,kind:this.className,background:this.style.backgroundImage});return {addEventListener(){}};};}},getElementById:el,querySelector:()=>null,createElement(){return {className:'',style:{},remove(){},setAttribute(){},addEventListener(){},animate(f,o){animations.push({kind:this.className,background:this.style.backgroundImage});return {addEventListener(){}};}};},addEventListener(){}};
const p1={cardBack:'ARTHUR.png',discard:[]},p2={cardBack:'ALICE.png',discard:[]};
const context={document,window:{matchMedia:()=>({matches:false}),setTimeout(){},clearTimeout(){}},Element:function(){},fighter1:p1,fighter2:p2,currentGameMode:'solo',localHandPendingPlayer:null,localHandViewer:()=>1};
context.Element.prototype.animate=function(){};
vm.createContext(context);vm.runInContext(script,context);
const fx=context.window.BRMatchedFX;
function count(){return animations.length;}
fx.draw(p1);assert.equal(count(),1);assert.equal(animations.at(-1).background,'url("ARTHUR.png")');
fx.draw(p2);assert.equal(count(),1,'Compra da IA jamais entra no leque humano');
fx.syncDiscard(p1,p2,p1);
p1.discard.push({});fx.syncDiscard(p1,p2,p1);assert.equal(count(),2);assert.equal(animations.at(-1).background,'url("ARTHUR.png")');
p2.discard.push({});fx.syncDiscard(p1,p2,p1);assert.equal(count(),2,'Descarte do bot não sai da mão do humano');
context.currentGameMode='multi';context.localHandViewer=()=>2;
fx.draw(p1);assert.equal(count(),2);
fx.draw(p2);assert.equal(count(),3);assert.equal(animations.at(-1).background,'url("ALICE.png")');
p2.discard.push({});fx.syncDiscard(p1,p2,p2);assert.equal(count(),4);
context.localHandPendingPlayer=1;fx.draw(p2);p2.discard.push({});fx.syncDiscard(p1,p2,p2);assert.equal(count(),4,'Mão protegida não deve animar');
context.document.body.classList.contains=x=>x==='graphics-no-motion';fx.draw(p1);assert.equal(count(),4,'Sem animações mantém estado');
for(const id of ['visual-draw-pile-p1','visual-draw-pile-p2','visual-discard-slot-p1','visual-discard-slot-p2']) assert.ok(script.includes(id.split('-p')[0]+'-p'));
console.log('V96.2: origem/destino P1/P2, privacidade, handoff e reduzido aprovados.');
