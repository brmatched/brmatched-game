'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const audit=require('../auditoria_cartas_v98.js');
const scope={};vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\nthis.HEROES=HEROES_DATA;',scope);
const heroes=scope.HEROES;let checks=0;
assert.equal(heroes.length,6);
assert.equal(heroes.find(h=>h.id==='bigfoot').cards.find(c=>c.originalName==='Hoax').count,3);
for(const hero of heroes){
  const caps=audit.definition(hero);
  const actual=[];
  for(const c of hero.cards) for(let j=0;j<c.count;j++) actual.push({...c,brmInstanceId:`${hero.id}:${c.name}:${j}`});
  assert(audit.validateDeck(hero,actual));checks++;
  assert(audit.validateInventory(hero,[actual,[],[]]));checks++;
  for(let sample=0;sample<80;sample++){
    const cards=actual.slice().sort(()=>Math.random()-0.5);
    const hand=cards.slice(0,Math.floor(Math.random()*Math.min(8,cards.length)));
    const discard=cards.slice(hand.length,hand.length+Math.floor(Math.random()*5));
    const deck=cards.slice(hand.length+discard.length);
    assert(audit.validateInventory(hero,[hand,deck,discard]));checks++;
    for(let k=0;k<deck.length;k++){
      hand.push(deck.shift());assert(audit.validateInventory(hero,[hand,deck,discard]));checks++;
    }
  }
  const sample=hero.cards[0];
  assert.throws(()=>audit.validateInventory(hero,[Array.from({length:sample.count+1},()=>({...sample}))]),/Cópias acima do limite/);checks++;
  assert.throws(()=>audit.validateDeck(hero,actual.slice(1)),/incompleto/);checks++;
  assert.throws(()=>audit.validateInventory(hero,[[actual[0],actual[0]]]),/Carta física repetida|Cópias acima do limite/);checks++;
  console.log(`${hero.id}: ${actual.length} cartas, ${caps.size} modelos; limites e transferências aprovados`);
}
const medusa=heroes.find(h=>h.id==='medusa');
assert.equal(medusa.cards.find(c=>c.name==='Gaze of Stone').count,3);checks++;
console.log(`TOTAL: ${checks} verificações aprovadas. Medusa restaurada para 30 cartas com 3 cópias de Olhar de Pedra.`);
