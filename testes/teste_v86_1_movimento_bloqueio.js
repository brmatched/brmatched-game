'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const engine=fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8');
const source=engine.slice(engine.indexOf('function getLegalMovementRoutes('),engine.indexOf('// Regra de exaustão'));
assert.ok(source.includes('occupant.player !== movingPlayerNum'));
const fighters=new Map();
const context=vm.createContext({
  ADJ_LIST:[[1],[0,2],[1,3],[2]],
  getFighterAt:(pos)=>fighters.get(pos)||null,
  Map,Set,Number
});
vm.runInContext(source,context);
const move=()=>Array.from(context.getValidMoves({pos:0},3,1));
fighters.set(1,{player:2});
assert.deepEqual(move(),[],'Não pode atravessar Merlin inimigo no corredor 0-1-2-3');
fighters.set(1,{player:1});
assert.deepEqual(move(),[2,3],'Pode atravessar aliado, mas não parar na casa dele');
fighters.delete(1);fighters.set(2,{player:2});
assert.deepEqual(move(),[1],'Não pode chegar à casa após o inimigo');
fighters.delete(2);
assert.deepEqual(move(),[1,2,3],'Pode avançar por casas desocupadas');
context.ADJ_LIST=[[1,2],[0,3],[0,3],[1,2,4],[3]];
fighters.set(1,{player:2});
assert.deepEqual(move(),[2,3,4],'Pode contornar um adversário por um caminho alternativo de até 3 passos');
const r=context.getLegalMovementRoutes({pos:0},3,1);
assert.deepEqual(Array.from(r.get(4)),[0,2,3,4]);
const match=require('../server/match');
const m=match.makeMatch({hero:'medusa'},{hero:'arthur'});
assert.ok(m.players[0].units[0]);
// A mesma regra deve ser aplicada no servidor, inclusive a passagem por aliados.
const server=fs.readFileSync(path.join(__dirname,'..','server','match.js'),'utf8');
assert.match(server,/p\.seat!==seat/);
// Teste de integração: deslocamento 0→1→3 por aliado é permitido; por inimigo, proibido.
const on=match.makeMatch({hero:'medusa'},{hero:'arthur'});
on.phase='ACTIVE';on.turn=1;on.actions=2;on.players[0].moveAllowance=3;
on.players[0].units.push({id:'ally',name:'Harpia',hp:1,pos:1,hero:false});
on.players[1].units[0].pos=27;
match.command(on,1,'MOVE',{unitId:'hero',to:3});
assert.equal(on.players[0].units[0].pos,3,'O herói atravessou uma aliada');
const blocked=match.makeMatch({hero:'medusa'},{hero:'arthur'});
blocked.phase='ACTIVE';blocked.turn=1;blocked.players[0].moveAllowance=3;
blocked.players[1].units[0].pos=1;
assert.throws(()=>match.command(blocked,1,'MOVE',{unitId:'hero',to:3}),/fora do alcance/,
  'O servidor deve impedir a travessia do inimigo no único corredor');
const testPath=vm.runInNewContext(`(function(){ const edges=[[0,1],[1,2],[2,3]]; ${server.match(/function pathLen\(from,to,blocks\)\{[^\n]+\}/)[0]}; return pathLen; })()`);
assert.equal(testPath(0,3,new Set([1])),Infinity);
assert.equal(testPath(0,3,new Set()),3);
console.log('OK: inimigos bloqueiam passagem, aliados permitem passagem e rotas alternativas são válidas.');
