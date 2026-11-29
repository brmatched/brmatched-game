'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const sandbox={console,Math,Date,setTimeout(){},clearTimeout(){},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),sandbox);
const run=s=>vm.runInContext(s,sandbox);
function validLocal(mapId, heroId){
  run(`applyArenaMap(${JSON.stringify(mapId)})`);
  const start = run(`ARENAS_DATA[${JSON.stringify(mapId)}].startNodes[0]`);
  run(`fighter1={id:${JSON.stringify(heroId)},name:${JSON.stringify(heroId)},pos:${start},setupAnchorPos:${start},sidekick:{name:'x',count:1,hp:1,range:1},sidekicks:[],hp:10}`);
  return Array.from(run('getValidSidekickSetupNodes(fighter1)'));
}
let checks=0;
const cases=[
  {hero:'medusa', map:'marmoreal'},
  {hero:'sinbad', map:'marmoreal'},
  {hero:'arthur', map:'marmoreal'},
  {hero:'alice', map:'marmoreal'},
  {hero:'yennenga', map:'marmoreal'},
  {hero:'medusa', map:'sarpedon'},
  {hero:'sinbad', map:'sarpedon'}
];
for(const c of cases){
  const valid=validLocal(c.map,c.hero);
  assert(valid.length>=1, `${c.hero} em ${c.map}: precisa haver pelo menos uma casa válida`); checks++;
  const map = run(`ARENAS_DATA[${JSON.stringify(c.map)}]`);
  const start = map.startNodes[0];
  for(const node of valid){
    const ok=run(`isSameConnectedSetupArea(${start}, ${node})`);
    assert.equal(ok,true,`${c.hero} em ${c.map}: casa ${node} fora da região contínua`); checks++;
  }
}
console.log(`V97.8.1: ${checks} verificações de preparação genérica de ajudantes aprovadas.`);
