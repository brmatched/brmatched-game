'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const {makeMatch,command,MAPS}=require('../server/match');
const sandbox={console,Math,Date,setTimeout(){},clearTimeout(){},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),sandbox);
const run=s=>vm.runInContext(s,sandbox);
let checks=0;
for(const mapId of ['marmoreal','sarpedon']){
 const m=makeMatch({hero:'medusa'},{hero:'arthur'},mapId);
 run(`applyArenaMap(${JSON.stringify(mapId)})`);
 const origin=m.players[0].units[0].pos;
 const other=m.players[1].units[0].pos;
 run(`fighter1={id:'medusa',name:'Medusa',pos:${origin},sidekicks:[],hp:16};fighter2={id:'arthur',name:'Rei Arthur',pos:${other},sidekicks:[],hp:18}`);
 const valid=Array.from(run('getValidSidekickSetupNodes(fighter1)'));
 for(let to=0;to<m.nodeCount;to++){
  const shouldBeValid=to!==origin&&to!==other&&m.setupArea(origin,to);
  assert.equal(valid.includes(to),shouldBeValid,`${mapId}: destaque incorreto na casa ${to}`);checks++;
 }
 assert(valid.length>=3,`${mapId}: três Harpias precisam de casas válidas`);
 const isolated=MAPS[mapId].nodes.findIndex((node,to)=>to!==origin&&to!==other&&m.zone(origin,to)&&!m.setupArea(origin,to));
 if(isolated>=0){
  assert(!valid.includes(isolated),`${mapId}: cor igual desconectada não deve ficar verde`);
  assert.throws(()=>command(m,1,'PLACE_SIDEKICK',{to:isolated}),/Casa de preparação inválida/);
  assert.equal(m.players[0].units.length,1,'Tentativa inválida não coloca Harpia');
  checks+=3;
 }
 for(const to of valid.slice(0,3)){
  command(m,1,'PLACE_SIDEKICK',{to});
  assert(m.setupArea(origin,to));checks++;
 }
 assert.equal(m.players[0].units.length,4,`${mapId}: três Harpias em casas legais`);checks++;
}
// Regressão reproduzida: em Marmoreal, a Medusa na casa 0 compartilha
// rosa com a casa 17, mas esse trecho não é contíguo.
const reg=makeMatch({hero:'medusa'},{hero:'arthur'},'marmoreal');
assert(reg.zone(0,17));assert(!reg.setupArea(0,17));
assert.throws(()=>command(reg,1,'PLACE_SIDEKICK',{to:17}),/Casa de preparação inválida/);
assert(reg.setupArea(0,10));checks+=4;
console.log(`V97.8: ${checks} verificações de regiões contíguas, seleção local e rejeição no servidor aprovadas.`);
