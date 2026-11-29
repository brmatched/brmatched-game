'use strict';
const fs=require('fs'), vm=require('vm'),assert=require('assert/strict'),path=require('path');
const root=path.resolve(__dirname,'..'),scope={};vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\nthis.HEROES=HEROES_DATA;',scope);
const rh=scope.HEROES.find(h=>h.id==='robinhood');assert(rh,'Robin Hood ausente');
assert.equal(rh.hp,13);assert.equal(rh.move,2);assert.equal(rh.range,2);
assert.equal(rh.sidekick.count,4);assert.equal(rh.sidekick.hp,1);assert.equal(rh.sidekick.range,1);
assert.equal(rh.cards.length,11);assert.equal(rh.cards.reduce((n,c)=>n+c.count,0),30);
const expected={"A Hunter's Eye":[3,'ATAQUE',5,'HERO',4], 'Disarming Shot':[2,'ATAQUE',4,'HERO',3], 'Ambush':[2,'ATAQUE',2,'ANY',3], 'Highway Robbery':[4,'ATAQUE',2,'SIDEKICK',2], 'Piercing Shot':[2,'ATAQUE',2,'HERO',3], 'Snark':[3,'VERSATIL',3,'ANY',1], 'Wily Fighting':[3,'VERSATIL',3,'ANY',1], 'Feint':[3,'VERSATIL',2,'ANY',2], 'Regroup':[3,'VERSATIL',1,'ANY',2], 'Defenders of Sherwood':[2,'DEFESA',3,'ANY',2], 'Steal From the Rich':[3,'ESQUEMA',0,'HERO',3]};
for(const [name, attrs] of Object.entries(expected)) {
 const card=rh.cards.find(c=>c.originalName===name);assert(card,name);
 assert.deepEqual([card.count,card.type,card.val,card.who,card.boost],attrs,name);
 assert(fs.existsSync(path.join(root,card.img)),`Sem arte provisória para ${name}`);
}
for(const p of [rh.iconImg,rh.sidekick.iconImg,rh.abilityCard,rh.cardBack])assert(fs.existsSync(path.join(root,p)),p);
const e=fs.readFileSync(path.join(root,'engine.js'),'utf8');
for(const flag of ['isRobinRobbery','isRobinAmbush','isRobinDisarming','isRobinSnark','isRobinWily','isRobinDefenders','isRobinSteal','HABILIDADE_ROBIN_HOOD'])assert(e.includes(flag),flag);
console.log('OK Robin Hood: 13 PV, 4 ajudantes, 30 cartas oficiais (11 modelos), 11 interfaces provisórias, 7 efeitos exclusivos cadastrados.');
