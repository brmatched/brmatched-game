'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '..', 'engine.js'), 'utf8');
function section(start, next) {
  const a = src.indexOf(start);
  assert(a >= 0, `Função ausente: ${start}`);
  const b = src.indexOf(next, a + start.length);
  assert(b > a, `Fim de função ausente: ${next}`);
  return src.slice(a,b);
}
const helper = section('function queueMadAsAHatterMovements(', 'function finalizeCombatPhaseTwo(');
const drag = section('function getDraggableCombatActor()', 'function combatDragCellAt(');
const sandbox = {
  postCombatQueue: [], currentGameMode: 'solo', activePlayer: 2,
  interactionState: 'POST_COMBAT_MOVE', isMapEditorActive: false,
  isGameOver: false, localHandLocked: () => false,
  getValidMoves: () => [2,3],
  alice: {name:'Alice',hp:13,pos:1}, rabbit:{name:'Coelho Raivoso',hp:8,pos:4},
  getAllMyFighters(player) {
    assert.equal(player,1);
    return [
      {player:1,isHero:true,obj:this.alice,owner:this.alice},
      {player:1,isHero:false,obj:this.rabbit,owner:this.alice}
    ];
  }
};
// avoid this-binding issues in VM
sandbox.getAllMyFighters = player => {
 assert.equal(player,1);
 return [{player:1,isHero:true,obj:sandbox.alice,owner:sandbox.alice},
         {player:1,isHero:false,obj:sandbox.rabbit,owner:sandbox.alice}];
};
vm.createContext(sandbox);
vm.runInContext(helper + drag, sandbox);
function reset() { sandbox.postCombatQueue = []; }
// Defender is rabbit, turn belongs to AI. Rabbit moves, then Alice.
assert.equal(vm.runInContext('queueMadAsAHatterMovements(1,rabbit)', sandbox),2);
assert.deepEqual(Array.from(sandbox.postCombatQueue.map(x=>x.unit.obj.name)),['Coelho Raivoso','Alice']);
assert(sandbox.postCombatQueue.every(x=>x.dist===2 && x.effect==='MAD_AS_A_HATTER'));
assert.equal(vm.runInContext('getDraggableCombatActor().unit.name',sandbox),'Coelho Raivoso');
sandbox.postCombatQueue.shift();
assert.equal(vm.runInContext('getDraggableCombatActor().unit.name',sandbox),'Alice');
reset();
assert.equal(vm.runInContext('queueMadAsAHatterMovements(1,alice)',sandbox),2);
assert.deepEqual(Array.from(sandbox.postCombatQueue.map(x=>x.unit.obj.name)),['Alice','Coelho Raivoso']);
reset();
sandbox.rabbit.hp=0;
assert.equal(vm.runInContext('queueMadAsAHatterMovements(1,alice)',sandbox),1);
assert.equal(sandbox.postCombatQueue[0].unit.obj.name,'Alice');
// Never grant control over the AI's own movement.
sandbox.postCombatQueue=[{unit:{player:2,obj:{name:'IA',hp:5,pos:8}},dist:2}];
assert.equal(vm.runInContext('getDraggableCombatActor()',sandbox),null);
assert(src.includes("dCard.isMadAsAHatter || dCard.name === 'Mad as a Hatter'"));
assert(src.includes("queueMadAsAHatterMovements(state.tempTarget.player, state.tempTarget.obj)"));
assert(src.includes("queueMadAsAHatterMovements(state.tempAttacker.player, state.tempAttacker.obj)"));
console.log('OK: defesa e ataque do Chapeleiro: Alice e Coelho, turno do bot, arrastar, pular e combatente derrotado.');
