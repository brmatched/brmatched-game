'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const path = require('path');
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'dados.js'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
// Executa as declarações de dados isoladamente: as cartas são cadastradas em dados.js.
const context=vm.createContext({console});
vm.runInContext(src + '\n;globalThis.__bigfootForTest = HEROES_DATA.find(h => h.id === "bigfoot");',context,{filename:'dados.js'});
const bigfoot=context.__bigfootForTest;
assert(bigfoot, 'Pé Grande não cadastrado');
const cards=bigfoot.cards;
const expected={
 'Crash Through the Trees': ['ESQUEMA', 0, 'HERO', 2, 3],
 'Disengage': ['ATAQUE',4,'ANY',2,2],
 'Feint': ['VERSATIL',2,'ANY',3,2],
 'Hoax': ['VERSATIL',4,'ANY',3,2],
 "It's Just Your Imagination": ['DEFESA',3,'ANY',2,3],
 'Jackalope Horns': ['ESQUEMA',0,'SIDEKICK',3,2],
 'Larger Than Life': ['ATAQUE',6,'HERO',3,3],
 'Momentous Shift': ['VERSATIL',3,'ANY',3,1],
 'Regroup': ['VERSATIL',1,'ANY',3,2],
 'Savagery': ['ATAQUE',4,'HERO',3,3],
 'Skirmish': ['VERSATIL',4,'ANY',3,1]
};
assert.strictEqual(cards.length,11);
assert.strictEqual(cards.reduce((n,c)=>n+c.count,0),30);
for (const card of cards){
 const exp=expected[card.originalName];assert(exp, 'Carta inesperada '+card.originalName);
 assert.deepStrictEqual(Array.from([card.type,card.val,card.who,card.count,card.boost]),exp,card.originalName);
 assert(fs.existsSync(path.join(root, card.img)),'Arte ausente: '+card.img);
}
const hoax=cards.find(c=>c.originalName==='Hoax');
assert.strictEqual(hoax.pushSelf,5,'Boato precisa mover até 5 casas');
assert.strictEqual(hoax.ignoreEnemiesOnMove,true,'Boato precisa atravessar inimigos');
assert(engine.includes('dist: dCard.pushSelf, ignoreEnemies: !!dCard.ignoreEnemiesOnMove'),'Boato na defesa não preserva movimento/atravessar');
assert(engine.includes('dist: aCard.pushSelf, ignoreEnemies: !!aCard.ignoreEnemiesOnMove'),'Boato no ataque não preserva movimento/atravessar');
assert(engine.includes('getValidMoves(next.unit.obj, next.dist, next.unit.player, next.ignoreEnemies)'), 'Movimento pós combate ignora parâmetros');
const horns=cards.find(c=>c.originalName==='Jackalope Horns');
assert(horns.desc.includes('um único lutador adjacente'),'Texto de Chifres precisa limitar a um alvo');
assert(engine.includes("card.who === 'SIDEKICK' && !f.isHero"),'IA precisa respeitar exclusividade do ajudante');
assert(engine.includes('if (card.isJackalopeHorns) pendingJackalopeHorns'),'Esquema precisa selecionar Jackalope');
assert(engine.includes('v59Choose(options,pending.player'),'Chifres precisa selecionar o alvo do dano');
assert.strictEqual(cards.find(c=>c.originalName==='Disengage').who,'ANY');
assert.strictEqual(bigfoot.hp,16);assert.strictEqual(bigfoot.move,3);assert.strictEqual(bigfoot.sidekick.hp,6);
console.log('✓ 11 cartas / 30 cópias: tipo, valor, usuário, BOOST, quantidade e artes conferidos.');
console.log('✓ Boato: 5 espaços, atravessa adversários, aplicado após ataque e defesa.');
console.log('✓ Chifres de Jackalope: exclusivo do ajudante, alvo único adjacente.');
console.log('✓ Desengajar: continua permitido para qualquer lutador.');
