'use strict';
// Regressão atualizada: a movimentação é centralizada na função
// queueMadAsAHatterMovements, usada tanto no ataque como na defesa.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const engine = fs.readFileSync(path.join(root,'engine.js'),'utf8');
const data = fs.readFileSync(path.join(root,'dados.js'),'utf8');
const ctx = { console, Math, Date, setTimeout(){}, clearTimeout(){},
  window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},
  localStorage:{getItem(){return null}} };
vm.createContext(ctx);
vm.runInContext(data+'\n'+engine,ctx);
const run = s=>vm.runInContext(s,ctx);
const card = run("HEROES_DATA.find(h=>h.id==='alice').cards.find(c=>c.isMadAsAHatter)");
assert.equal(card.who,'ANY');
assert.equal(card.type,'VERSATIL');
assert.match(engine,/queueMadAsAHatterMovements\(state\.tempTarget\.player, state\.tempTarget\.obj\)/);
assert.match(engine,/queueMadAsAHatterMovements\(state\.tempAttacker\.player, state\.tempAttacker\.obj\)/);
const alice={name:'Alice',hp:13,pos:4};
const rabbit={name:'Coelho Raivoso',hp:8,pos:5};
ctx.__alice=alice;ctx.__rabbit=rabbit;
run("getAllMyFighters=function(seat){return seat===1?[{player:1,obj:__alice,isHero:true},{player:1,obj:__rabbit,isHero:false}]:[]}");
for(const target of [alice,rabbit]){
  ctx.__target=target;
  run('postCombatQueue=[];queueMadAsAHatterMovements(1,__target)');
  const got=Array.from(run('postCombatQueue')).map(e=>({name:e.unit.obj.name,dist:e.dist}));
  assert.equal(got.length,2);
  assert.deepEqual(new Set(got.map(x=>x.name)),new Set(['Alice','Coelho Raivoso']));
  assert(got.every(x=>x.dist===2));
}
rabbit.hp=0;rabbit.pos=-1;
run('postCombatQueue=[];queueMadAsAHatterMovements(1,__alice)');
assert.equal(run('postCombatQueue.length'),1);
assert.equal(run('postCombatQueue[0].unit.obj.name'),'Alice');
console.log('OK: movimentação por efeito da carta Alice/Coelho, defesa e ataque, com combatentes vivos.');
