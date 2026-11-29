'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..');
const created=[];let reduced=false;let enabled=true;
function mockClass(){return {contains(c){return c==='active'?true:c==='graphics-no-motion'?!enabled:c==='graphics-low'?false:false;},add(){},remove(){}};}
const boardCell={getBoundingClientRect(){return {left:100,top:150,width:60,height:60}}};
const arena={classList:mockClass()};
const body={classList:mockClass(),appendChild(e){created.push(e);}};
const doc={body,activeElement:null, getElementById(id){return id==='arena-screen'?arena:null;},querySelector(q){return q.includes('.board-cell')?boardCell:null;},addEventListener(){},createElement(tag){return {tagName:tag,style:{},dataset:{},children:[],className:'',setAttribute(){},appendChild(el){this.children.push(el);},addEventListener(){},remove(){this.removed=true;}};}};
const ctx={window:{matchMedia(){return {matches:reduced}},setTimeout(){},BRMatchedFX:null},document:doc,console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'efeitos.js'),'utf8'),ctx);
const fx=ctx.window.BRMatchedFX;
let count=0;
for(const hero of ['alice','arthur','medusa','sinbad']) {
 assert.strictEqual(fx.heroAbility(hero,15,'test'),true);
 const marker=created.at(-1);
 assert(marker.className.includes('brm-hero-'+hero));
 assert(marker.children.length===1);
 assert(marker.style.left==='130px' && marker.style.top==='180px');
 count++;
}
const baseline=created.length;
assert.strictEqual(fx.heroAbility('unknown',15),false);
assert.strictEqual(fx.heroAbility('alice',null),false);
assert.strictEqual(created.length,baseline);count++;
enabled=false;
assert.strictEqual(fx.heroAbility('alice',15),false);
assert.strictEqual(created.length,baseline);count++;
enabled=true;reduced=true;
assert.strictEqual(fx.heroAbility('medusa',15),false);
assert.strictEqual(created.length,baseline);count++;
reduced=false;
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
for(const term of ["heroAbility('alice'","heroAbility('arthur'","heroAbility('medusa'","heroAbility('sinbad'"]) {
 assert(engine.includes(term),term);count++;
}
console.log('V36:',count,'grupos aprovados (4 heróis, supressão, eventos integrados)');
