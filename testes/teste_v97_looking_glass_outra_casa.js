'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,recordTurnStart}=require('../server/match');
const effects=require('../server/effects_v70');
const choices=require('../server/choices_v71');
for(const mapId of ['marmoreal','sarpedon']){
 for(const order of ['first','second']){
  const m=makeMatch({hero:'medusa'},{hero:'alice'},mapId);
  m.phase='ACTIVE';m.turn=1;const atk=m.players[0],def=m.players[1];atk.units[0].pos=0;def.units[0].pos=1;recordTurnStart(m);
  const a={...HERO.medusa.cards.find(c=>c.name==='Snipe'),uid:'attack'};
  const d={...HERO.alice.cards.find(c=>c.name==='Looking Glass'),uid:'defense'};
  const r=effects.resolve(m,atk,def,atk.units[0],def.units[0],a,d);
  choices.postCombat(m,atk,def,atk.units[0],def.units[0],a,d,r);
  assert.equal(m.pendingChoice.kind,'LOOKING_OPTION');
  if(order==='second')choices.apply(m,2,'HEAL');
  choices.apply(m,2,'TELEPORT');
  assert.equal(m.pendingChoice.kind,'TELEPORT');
  const old=def.units[0].pos;
  assert(!m.pendingChoice.options.some(o=>o.id===String(old)),'Looking Glass não pode ficar na própria casa');
  const target=m.pendingChoice.options.find(o=>o.pos!==undefined);
  assert(target);
  choices.apply(m,2,target.id);
  assert.equal(def.units[0].pos,target.pos);
  assert.notEqual(def.units[0].pos,old);
  if(order==='first'){
   assert.equal(m.pendingChoice.kind,'LOOKING_OPTION');
   choices.apply(m,2,'HEAL');
  }
  assert.equal(m.pendingChoice,null);
 }
}
console.log('V97: Looking Glass escolhe sempre outra casa; 2 mapas × 2 ordens: OK');
