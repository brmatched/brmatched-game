 'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ref=require('./referencia_unmatched_bol1_v85.json');
const src=fs.readFileSync(path.join(__dirname,'..','dados.js'),'utf8');
const sandbox=Object.create(null);
vm.runInNewContext(src+'\nthis.__heroes=HEROES_DATA;',sandbox,{timeout:1500});
const heroes=sandbox.__heroes;
let models=0,copies=0;
assert.equal(heroes.length,4);
for(const hero of heroes){
 const expected=ref.heroes[hero.id];assert(expected,`Baralho desconhecido: ${hero.id}`);
 assert.equal(hero.cards.length,expected.length,`${hero.id}: modelos`);
 const found=new Set();
 for(const card of hero.cards){
   const original=expected.find(x=>x.name===card.name);
   assert(original,`${hero.id}: carta não encontrada na referência: ${card.name}`);
   assert(!found.has(card.name),`${hero.id}: modelo duplicado: ${card.name}`);
   found.add(card.name);
   for(const key of ['type','who','val','boost','count'])
     assert.equal(card[key],original[key],`${hero.id}/${card.name}: ${key} (atual=${card[key]}, original=${original[key]})`);
   models++;copies+=card.count;
 }
 assert.equal(hero.cards.reduce((n,c)=>n+c.count,0),30,`cópias ${hero.id}`);
 console.log(`${hero.id}: ${hero.cards.length} modelos / 30 cartas / 100% metadata conforme referência`);
}
assert.equal(models,58);assert.equal(copies,120);
// Não sacrificar as personalizações visuais já solicitadas pelo usuário.
const alice=heroes.find(h=>h.id==='alice');assert.equal(alice.sidekick.hp,8);
console.log(`Fidelidade metadata: ${models} modelos / ${copies} cópias aprovados.`);
