 'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const server=require('../server/match.js');
const ctx={console,Math,Date,setTimeout(){},clearTimeout(){},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),ctx);
const run=x=>vm.runInContext(x,ctx);
for(const id of ['marmoreal','sarpedon']) {
  const m=server.makeMatch({hero:'medusa'},{hero:'arthur'},id);
  let [a,b]=m.players.map(p=>p.units[0].pos);
  if(id==='sarpedon')run('BOARD_NODES=ARENAS_DATA.sarpedon.nodes.map(n=>({...n,zones:[...n.zones],colors:[...n.colors]}));BOARD_EDGES=ARENAS_DATA.sarpedon.edges.map(e=>[...e]);rebuildGraph();');
  run(`fighter1={pos:${a},hp:16,sidekicks:[]};fighter2={pos:${b},hp:18,sidekicks:[]};`);
  const valid=Array.from(run('getValidSidekickSetupNodes(fighter1)'));
  for(let i=0;i<m.nodeCount;i++){
    assert.equal(valid.includes(i),i!==a&&i!==b&&m.setupArea(a,i),`${id}: local ${a}→${i}`);
  }
  // Apenas a mesma região contínua de cor permite preparar as Harpias.
  const free=Array.from({length:m.nodeCount},(_,i)=>i).filter(i=>i!==a&&i!==b&&m.setupArea(a,i));
  assert(free.length>=3,`${id}: espaço para 3 Harpias`);
  for(const to of free.slice(0,3)) server.command(m,1,'PLACE_SIDEKICK',{to});
  assert.equal(m.players[0].units.length,4,`${id}: três Harpias em zonas válidas`);
}
// Reproducible out-of-zone adjacency: map node 2 is adjacent to node 6,
// but their zone colors do not overlap. The old OR condition allowed it.
const x=server.makeMatch({hero:'medusa'},{hero:'arthur'},'marmoreal');
assert(x.adjacent(2,6));assert(!x.zone(2,6));
x.players[0].units[0].pos=2;
assert.throws(()=>server.command(x,1,'PLACE_SIDEKICK',{to:6}),/Casa de preparação inválida/);
run('BOARD_NODES=ARENAS_DATA.marmoreal.nodes;BOARD_EDGES=ARENAS_DATA.marmoreal.edges;rebuildGraph();fighter1={pos:2,hp:16,sidekicks:[]};fighter2={pos:27,hp:18,sidekicks:[]}');
assert.equal(run('getValidSidekickSetupNodes(fighter1).includes(6)'),false);
const good=Array.from({length:x.nodeCount},(_,i)=>i).find(i=>i!==2&&i!==27&&x.setupArea(2,i));
assert(Number.isInteger(good));
server.command(x,1,'PLACE_SIDEKICK',{to:good});
assert.equal(x.players[0].units[1].pos,good);
console.log('V97.8: validação de regiões contínuas para Harpias (Solo, Local, IA e Online) OK');
