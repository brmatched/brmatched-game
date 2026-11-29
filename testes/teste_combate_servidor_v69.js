'use strict';
const assert=require('node:assert/strict');
const engine=require('../server/match');
const a=engine.makeMatch({hero:'arthur'},{hero:'medusa'});
const b=a.players[1],p=a.players[0];
// Preparação é feita sem confiar em qualquer coordenada enviada de fora.
for(const node of [1])engine.command(a,1,'PLACE_SIDEKICK',{to:node});
for(const node of [26,29,30])engine.command(a,2,'PLACE_SIDEKICK',{to:node});
assert.equal(a.phase,'ACTIVE');
// Força cartas conhecidas em posições permitidas, apenas em teste unitário,
// garantindo o cálculo de dano e a não divulgação da carta antes da defesa.
p.units[0].pos=4;b.units[0].pos=5;
const attack={uid:'arthur-test',name:'Excalibur!',type:'ATAQUE',val:6,boost:3,who:'HERO'};
const defense={uid:'medusa-test',name:'Escudo de ensaio',type:'DEFESA',val:2,boost:1,who:'HERO'};
p.hand=[attack];b.hand=[defense];
const initial=engine.view(a,2);
assert.equal(initial.hand[0].id,'medusa-test');assert.equal(initial.players[0].handCount,1);
assert.throws(()=>engine.command(a,2,'ATTACK',{unitId:'hero',targetId:'hero',cardId:defense.uid}),{status:403});
engine.command(a,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:attack.uid});if(a.pending?.stage==='PRE_BOOST') engine.command(a,1,'ATTACK_BOOST',{cardId:null});
assert.equal(a.pending.card.uid,attack.uid);
assert.equal(a.players[0].discard.length,0,'A carta de ataque é secreta até a defesa');
assert(!JSON.stringify(engine.view(a,2)).includes('Excalibur!'),'Defensor não pode saber a carta antes de defender');
assert.throws(()=>engine.command(a,1,'DEFEND',{cardId:null}),{status:403});
assert.throws(()=>engine.command(a,2,'DEFEND',{cardId:'falsa'}),{status:422});
engine.command(a,2,'DEFEND',{cardId:defense.uid});
assert.equal(a.pending,null);assert.equal(b.units[0].hp,12);assert.equal(p.discard.length,1);assert.equal(b.discard.length,1);
// Cartas especiais são recusadas, sem reduzir ação nem retirar a carta da mão.
a.actions=1;p.hand=[{uid:'special',name:'Segundo Golpe',type:'ATAQUE',val:3,who:'HERO',canBoostAtk:true}];
const acts=a.actions;
assert.throws(()=>engine.command(a,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:'special'}),{status:501});
assert.equal(a.actions,acts);assert.equal(p.hand.length,1);
console.log('V69: ataque oculto até defesa, dano, autorização, rejeição de cartas falsas e bloqueio de efeitos ainda não implementados.');
