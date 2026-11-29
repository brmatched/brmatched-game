const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
let created=0, frames=0, arrivals=0;
class MockElement {
  constructor(){this.style={};this.classList={classes:new Set(),contains(x){return this.classes.has(x)},add(x){this.classes.add(x)},remove(...xs){xs.forEach(x=>this.classes.delete(x))}};this.offsetWidth=75;}
  getBoundingClientRect(){return {left:20,top:30,width:76,height:76}}
  animate(){frames++;return {addEventListener(){}}}
  remove(){}
  focus(){}
}
const elements={
  'arena-screen':new MockElement(),
  'board-nodes-container .board-cell[data-id="1"]':new MockElement(),
  'board-nodes-container .board-cell[data-id="2"]':new MockElement(),
  'visual-draw-pile':new MockElement(),
  'cards-hand-rack':new MockElement(),
};
elements['arena-screen'].classList.add('active');
const document={hidden:false,body:{classList:{classes:new Set(),contains(x){return this.classes.has(x)}} ,appendChild(){created++}},getElementById(id){return elements[id] || null},querySelector(sel){return elements[sel.replace(/^#/, '')] || null},createElement(){return new MockElement()},addEventListener(){}};
const window={matchMedia(){return {matches:false}},setTimeout(){}};
const ctx=vm.createContext({document,window,Element:MockElement,console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../efeitos.js'),'utf8'),ctx);
const fx=window.BRMatchedFX;
assert.strictEqual(typeof fx.moveUnit,'function');
fx.moveUnit({iconImg:'LAYOUT/MARCADORES/merlin.png'},1,2,'walk');
assert.equal(created,1); assert.equal(frames,1);
fx.moveUnit({iconImg:'test.png'},1,1,'walk'); assert.equal(frames,1);
document.body.classList.classes.add('graphics-no-motion');
fx.moveUnit({iconImg:'test.png'},1,2,'walk'); assert.equal(frames,1);
document.body.classList.classes.delete('graphics-no-motion');
document.body.classList.classes.add('graphics-low');
fx.moveUnit({iconImg:'test.png'},1,2,'walk'); assert.equal(frames,1);
document.body.classList.classes.delete('graphics-low');
fx.moveUnit({iconImg:'test.png'},1,2,'teleport'); assert.equal(frames,2);
console.log('V37: movimento, teleporte e bloqueio de animações — 5 testes aprovados.');
