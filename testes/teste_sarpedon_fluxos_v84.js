'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const dados=fs.readFileSync(path.join(root,'dados.js'),'utf8');
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const partidas=fs.readFileSync(path.join(root,'partidas.js'),'utf8');
const ctx=vm.createContext({console, Set, Map});
// Executa dados reais e funções reais do grafo, alcance e preparação.
vm.runInContext(dados,ctx);
vm.runInContext(engine.slice(0,engine.indexOf('// Aceita tanto o combatente')),ctx);
const start=engine.indexOf('function isSameConnectedSetupArea(');
const end=engine.indexOf('function autoPlaceAiSidekicks(',start);
assert(start>=0 && end>start,'Funções de preparação presentes');
vm.runInContext('function isNodeOccupied(id){return globalThis.occupiedNodes.has(id);}\n'+engine.slice(start,end),ctx);
vm.runInContext(`BOARD_NODES=ARENAS_DATA.sarpedon.nodes.map(n=>({...n,zones:[...n.zones],colors:[...n.colors]})); BOARD_EDGES=ARENAS_DATA.sarpedon.edges.map(e=>[...e]); rebuildGraph(); globalThis.testFunctions={calcDistance,shareZone,getValidSidekickSetupNodes,getTotalNodes,ARENAS_DATA,BOARD_NODES,BOARD_EDGES,ADJ_LIST};`,ctx);
ctx.occupiedNodes=new Set([11,26]);
const t=ctx.testFunctions, m=t.ARENAS_DATA.sarpedon;
assert.equal(t.getTotalNodes(),38);
assert.equal(m.edges.length,61);
assert.notEqual(m.startNodes[0],m.startNodes[1]);
assert(t.calcDistance(11,26)<99,'Há trajeto entre as posições iniciais');
for(let i=0;i<38;i++){
 assert(t.calcDistance(11,i)<99,`Nó ${i} alcançável do início 1`);
 assert(t.calcDistance(26,i)<99,`Nó ${i} alcançável do início 2`);
 assert.equal(t.calcDistance(i,i),0,`Distância reflexiva do nó ${i}`);
 for(let j=0;j<38;j++)assert.equal(t.calcDistance(i,j),t.calcDistance(j,i),'Grafo não direcionado');
}
for(const [a,b] of m.edges) assert.equal(t.calcDistance(a,b),1,`Aresta ${a}-${b} transitável em 1 movimento`);
const valid1=Array.from(t.getValidSidekickSetupNodes({pos:11}));
const valid2=Array.from(t.getValidSidekickSetupNodes({pos:26}));
assert(valid1.length>0 && valid2.length>0,'Dois jogadores conseguem posicionar ajudante');
for(const [start,possibilities] of [[11,valid1],[26,valid2]]){
 assert(!possibilities.includes(start));
 assert(!possibilities.includes(start===11?26:11));
 assert(possibilities.every(n=>t.calcDistance(start,n)<99));
}
// Cada combinação de heróis deve conseguir concluir a preparação inicial:
// Alice/Arthur/Sinbad precisam de um ajudante; Medusa precisa de três Harpias.
const allHeroes=JSON.parse(JSON.stringify(vm.runInContext('HEROES_DATA',ctx)));
assert.equal(allHeroes.length,4);
let matchups=0;
for (const p1 of allHeroes) for (const p2 of allHeroes) {
  ctx.occupiedNodes=new Set([11,26]);
  for (const [hero,pos] of [[p1,11],[p2,26]]) {
    for (let i=0; i<(hero.sidekick?.count||0); i++) {
      const options=Array.from(t.getValidSidekickSetupNodes({pos}));
      assert(options.length,`Sem espaço válido para ${hero.id} em ${pos}`);
      ctx.occupiedNodes.add(options[0]);
    }
  }
  matchups++;
}
assert.equal(matchups,16);
ctx.occupiedNodes=new Set([11,26]);
assert(t.shareZone(20,21),'Casas de três cores compartilham zona');
assert(!t.shareZone(0,29),'Selva e navio vermelho não compartilham zona');
// Evita regressão: partidas de Sarpedon salvas precisam ser restauradas no Sarpedon,
// inclusive os IDs de casa 31-37 que não existem no Marmoreal.
assert.match(partidas,/const savedMapId = state\.arena === 'sarpedon' \? 'sarpedon' : 'marmoreal'/);
assert.match(partidas,/const limit = savedMap\?\.nodes\?\.length/);
assert.match(partidas,/activeArenaId=savedMapId; selectedBattleArena=savedMapId;/);
assert.match(partidas,/applyArenaMap\(activeArenaId\);drawBoardSvg\(\)/);
console.log('OK: Sarpedon 38 casas / 61 linhas, distâncias, ataques por zona, preparação dos dois lados e restauração da arena');
console.log('16 combinações de heróis concluíram a preparação simulada.');
console.log('Origem para destino em movimentos:',t.calcDistance(11,26),' | preparações disponíveis:',valid1.length,valid2.length);
