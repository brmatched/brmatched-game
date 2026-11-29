'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const store=new Map(),logs=[];
const ctx={console,Math,Date,setTimeout(){},clearTimeout(){},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null},querySelectorAll(){return []}},localStorage:{getItem(k){return store.get(k)||null},setItem(k,v){store.set(k,v)},removeItem(k){store.delete(k)}}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
for(const id of ['marmoreal','sarpedon'])assert(run(`validateArenaMap(ARENAS_DATA.${id}).valid`),id+' baseline deve ser válido');
let tests=2;
const invalids={
 edgeMissing:'a.edges=[[0,1]]',
 duplicateEdge:'a.edges.push([...a.edges[0]])',
 selfLoop:'a.edges.push([0,0])',
 outOfBounds:'a.edges.push([0,999])',
 isolated:'a.edges=a.edges.filter(e=>!e.includes(0))',
 badZone:'a.nodes[0].zones=["transparente"]',
 badColor:'a.nodes[0].colors=["red","pink"]',
 duplicateZone:'a.nodes[0].zones=["pink","pink"];a.nodes[0].colors=["pink","pink"]',
 duplicateStart:'a.startNodes=[0,0]',
 invalidStart:'a.startNodes=[-1,27]',
 missingStart:'a.startNodes=[]',
 missingNode:'a.nodes.pop()',
 missingCoordinate:'a.nodes[0].x=NaN',
 invalidDivision:'a.nodes[0].divisions=4',
 impossibleSetup:'a.nodes.forEach((n,i)=>{n.zones=[i===0?"pink":i===27?"gold":"blue"];n.colors=[...n.zones];n.divisions=1});'
};
for(const [caseName,change] of Object.entries(invalids)){
 const result=run(`(()=>{const a={...ARENAS_DATA.marmoreal,nodes:ARENAS_DATA.marmoreal.nodes.map(n=>({...n,zones:[...n.zones],colors:[...n.colors]})),edges:ARENAS_DATA.marmoreal.edges.map(e=>[...e]),startNodes:[...ARENAS_DATA.marmoreal.startNodes]};${change};return validateArenaMap(a);})()`);
 assert(!result.valid,caseName+' deveria ser rejeitado');
 tests++;
}
// Preparação exige uma região contínua; a mesma cor isolada não basta.
assert.equal(run('shareZone(0,17)'),true);
assert.equal(run('isSameConnectedSetupArea(0,17)'),false);
assert.equal(run('calcDistance(0,17)')===1,false);
run('fighter1={id:"medusa",pos:0,sidekicks:[]};fighter2={id:"sinbad",pos:27,sidekicks:[]};');
assert(!run('getValidSidekickSetupNodes(fighter1).includes(17)'));
tests+=4;
// Editor não pode persistir um rascunho desconectado.
run("isMapEditorActive=true;activeArenaId='marmoreal';BOARD_EDGES=[[0,1]];rebuildGraph()");
assert.equal(run('saveCalibratedMap()'),false);
assert.equal(store.has('brmatched_map_edits_marmoreal'),false);
assert(run('isBattleArenaReady("marmoreal")'));
tests+=3;
run('BOARD_EDGES=ARENAS_DATA.marmoreal.edges.map(e=>[...e]);rebuildGraph()');
assert.equal(run('saveCalibratedMap()'),true);
assert(store.has('brmatched_map_edits_marmoreal'));
tests+=2;
// Dados antigos inválidos jamais devem substituir o mapa estável na inicialização.
const saved=JSON.parse(store.get('brmatched_map_edits_marmoreal')); saved.edges=[[0,1]];
store.set('brmatched_map_edits_marmoreal',JSON.stringify(saved));
run('loadCalibratedMap("marmoreal")');
assert.equal(store.has('brmatched_map_edits_marmoreal'),false);
assert(run('validateArenaMap(ARENAS_DATA.marmoreal).valid'));
tests+=2;
const {makeMatch,command,zone,adjacent,connectedSetupArea}=require('../server/match');
const match=makeMatch({hero:'medusa'},{hero:'arthur'});
assert(zone(0,17)&&!adjacent(0,17)&&!connectedSetupArea(0,17));
assert.throws(()=>command(match,1,'PLACE_SIDEKICK',{to:17}),/Casa de preparação inválida/);
assert.equal(match.players[0].units.length,1);
command(match,1,'PLACE_SIDEKICK',{to:1});
command(match,1,'PLACE_SIDEKICK',{to:10});
command(match,1,'PLACE_SIDEKICK',{to:2});
assert.throws(()=>command(match,2,'PLACE_SIDEKICK',{to:0}),/Casa de preparação inválida/);
tests+=5;
console.log(`V87: ${tests} verificações de validade, descarte de rascunho e regra oficial de posicionamento aprovadas.`);
