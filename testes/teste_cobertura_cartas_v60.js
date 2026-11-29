'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..');
const ctx={window:{addEventListener(){}},document:{},console,Math,Date,setTimeout(){},clearTimeout(){}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(root,'engine.js'),'utf8'),ctx);
const heroes=vm.runInContext('HEROES_DATA',ctx);
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
let tested=0;
for(const h of heroes){
 const deck=vm.runInContext('createDeck(HEROES_DATA.find(h=>h.id==='+JSON.stringify(h.id)+'))',ctx);
 assert.equal(deck.length,30,`baralho ${h.id}`);
 for(const c of h.cards){
   for(const k of Object.keys(c)){
     if(['name','type','val','who','count','boost','img','desc'].includes(k))continue;
     assert(k==='pushOther' && c.isLeapAwaySinbad ? engine.includes('isLeapAwaySinbad') : engine.includes('.'+k),`${h.id}: ${c.name}: efeito ${k} não referenciado no motor`);
   }
   tested+=c.count;
 }
}
// Exceção: pushOther é representado por isLeapAwaySinbad na lógica.
assert(engine.includes('isLeapAwaySinbad'));
assert.equal(vm.runInContext('BOARD_NODES.length',ctx),31);
assert.equal(vm.runInContext('BOARD_EDGES.length',ctx),42);
assert.equal(heroes.length*heroes.length,16);
const alice=heroes.find(h=>h.id==='alice');
assert.equal(vm.runInContext("aliceSizeCombatBonus({id:'alice',size:'BIG'}, {isHero:false},'attack')",ctx),0);
assert.equal(vm.runInContext("aliceSizeCombatBonus({id:'alice',size:'BIG'}, {isHero:true},'attack')",ctx),2);
assert.equal(vm.runInContext("aliceSizeCombatBonus({id:'alice',size:'SMALL'}, {isHero:true},'defense')",ctx),1);
assert.equal(tested,120);
console.log('V60: 120 cópias de cartas / 4 baralhos / 31 casas / 42 ligações / 16 confrontos; metadados de efeitos referenciados e bônus Alice testados.');
