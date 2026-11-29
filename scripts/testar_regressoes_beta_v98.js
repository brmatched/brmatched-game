"use strict";
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
assert.match(engine,/wingedFrenzyReviveNodes/);
assert.match(engine,/completeWingedFrenzyRevive/);
assert.match(engine,/getValidSidekickSetupNodes/);
assert.match(engine,/getSidekickSetupAnchor/);
const sandbox={console,Math,Date,window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}},setTimeout(){},clearTimeout(){}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+engine,sandbox);
let total=0;
for(const mapId of ['marmoreal','sarpedon']){
  const run=s=>vm.runInContext(s,sandbox);
  run(`applyArenaMap('${mapId}')`);
  const start=run(`ARENAS_DATA['${mapId}'].startNodes[0]`),other=run(`ARENAS_DATA['${mapId}'].startNodes[1]`);
  for(const hero of ['medusa','sinbad']){
    run(`fighter1={id:'${hero}',pos:${start},setupAnchorPos:${start},hp:15,sidekicks:[]}; fighter2={id:'arthur',pos:${other},hp:18,sidekicks:[]};`);
    const allowed=Array.from(run('getValidSidekickSetupNodes(fighter1)'));
    assert(allowed.length>0,`${hero} ${mapId} deve ter casas válidas`);
    for(const to of allowed){assert(run(`isSameConnectedSetupArea(${start},${to})`));total++;}
  }
  run(`fighter1={id:'medusa',pos:${start},hp:16,sidekicks:[{name:'Harpias',hp:0,maxHp:1,pos:-1}]};fighter2={id:'arthur',pos:${other},hp:18,sidekicks:[]};`);
  const options=Array.from(run('wingedFrenzyReviveNodes(fighter1)'));
  assert(options.length>0);assert(options.every(n=>n!==other));total++;
}
console.log(`OK: ${total} verificações dos ajudantes e Fúria Alada (Marmoreal/Sarpedon).`);
