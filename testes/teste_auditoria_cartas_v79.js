'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,view}=require('../server/match');
const effects=require('../server/effects_v70');
const sizes=[];
let totalCopies=0, models=0;
for(const [id,h] of Object.entries(HERO)){
  assert(h.cards.length>0,id);
  models+=h.cards.length;
  const sum=h.cards.reduce((n,c)=>n+c.count,0);
  assert.equal(sum,30,`${id}: total deve ter 30 cartas`);
  totalCopies+=sum;
  for(const c of h.cards){
    assert.equal(effects.supported(c),true,`${id}: ${c.name} rejeitada pelo motor online`);
    assert(['ATAQUE','DEFESA','VERSATIL','ESQUEMA'].includes(c.type),c.name);
    assert(['ANY','HERO','SIDEKICK'].includes(c.who),c.name);
    assert(Number.isInteger(c.val)&&c.val>=0,c.name);
    assert(Number.isInteger(c.boost)&&c.boost>=0,c.name);
  }
  sizes.push(`${id}: ${h.cards.length} modelos / ${sum} cópias`);
}
assert.equal(models,58);assert.equal(totalCopies,120);
for(const a of Object.keys(HERO))for(const b of Object.keys(HERO)){
 const m=makeMatch({hero:a},{hero:b});
 const s1=view(m,1),s2=view(m,2);
 assert.equal(s1.hand.length,5);assert.equal(s2.hand.length,5);
 assert.equal(s1.players[1].hand,undefined,'mão adversária não deve constar na visão pública');
 assert.equal(s2.players[0].hand,undefined,'mão adversária não deve constar na visão pública');
 assert.equal(s1.players[1].handCount,5);assert.equal(s2.players[0].handCount,5);
 assert(s1.hand.every(c=>c.id.startsWith('p1-')),'IDs de cartas por jogador');
 assert(s2.hand.every(c=>c.id.startsWith('p2-')),'IDs de cartas por jogador');
}
console.log('V79 auditoria: '+sizes.join(' | ')+'; 120 cartas, 16 pares de heróis e privacidade verificados estruturalmente.');
