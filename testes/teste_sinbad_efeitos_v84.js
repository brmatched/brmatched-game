'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,command}=require('../server/match');
const effects=require('../server/effects_v70');
const voyageNames=HERO.sinbad.cards.filter(c=>c.isVoyage).map(c=>c.name);
assert.equal(voyageNames.length,7,'Sinbad possui 7 Viagens distintas');
function setup(attackerCard,defenderCard=null){
 const m=makeMatch({hero:'sinbad'},{hero:'arthur'}),s=m.players[0],a=m.players[1];
 const sin=s.units[0],foe=a.units[0];
 // Cartas de teste independentes, não alteram o baralho real salvo.
 const ac={...HERO.sinbad.cards.find(c=>c.name===attackerCard),uid:'tested'};
 const dc=defenderCard?{...HERO.arthur.cards.find(c=>c.name===defenderCard),uid:'defense'}:null;
 assert.ok(ac); if(defenderCard)assert.ok(dc);
 s.discard.push(ac);m.turnStartPositions={1:{hero:sin.pos},2:{hero:foe.pos}};
 return {m,s,a,sin,foe,ac,dc};
}
let x=setup('Voyage to the City of the King of Serendib');
const before=x.s.hand.length;effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);
assert.equal(x.s.hand.length,before+1,'Serendib compra uma carta após o combate');
x=setup('Voyage to the Island That Was a Whale');x.sin.hp=9;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);assert.equal(x.sin.hp,11,'Ilha Baleia cura Sinbad em 2');
x=setup('Voyage to the Island That Was a Whale');x.sin.hp=14;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);assert.equal(x.sin.hp,15,'cura não ultrapassa a vida máxima');
x=setup('Voyage Home');
const recovered=HERO.sinbad.cards.filter(c=>c.isVoyage&&c.name!=='Voyage Home').slice(0,3).map((c,i)=>({...c,uid:'other'+i}));
x.s.discard.push(...recovered);const oldHand=x.s.hand.length;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);
assert.equal(x.s.hand.length,oldHand+3,'Voyage Home recupera outras viagens');
assert.ok(recovered.every(c=>!x.s.discard.includes(c)));
x=setup('Voyage to the City of the Man-Eating Apes');
const baseline=effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null).atk;
x=setup('Voyage to the City of the Man-Eating Apes');
x.s.discard.push(...HERO.sinbad.cards.filter(c=>c.isVoyage).slice(0,2).map((c,i)=>({...c,uid:'voyage'+i})));
assert.equal(effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null).atk,baseline+2,'bônus de viagem +1 para cada outra viagem descartada');
x=setup('By Fortune and Fate');let hand=x.s.hand.length;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);assert.equal(x.s.hand.length,hand+2,'Por Sorte e Destino compra 2 após ataque');
x=setup('Exploit');hand=x.s.hand.length;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);assert.equal(x.s.hand.length,hand+1,'Exploit compra 1');
x=setup('Commanding Impact');hand=x.s.hand.length;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);assert.equal(x.s.hand.length,hand+1,'Commanding Impact compra 1');
x=setup('Regroup');hand=x.s.hand.length;
effects.resolve(x.m,x.s,x.a,x.sin,x.foe,x.ac,null);assert.equal(x.s.hand.length,hand+2,'Regroup vence ataque e compra 2');
// Descarte e esquema são efetivamente validados por outros testes de fila.
console.log('OK Sinbad: compras de ataque, cura, teto de vida, bônus das viagens, Voyage Home e Regroup executados.');
