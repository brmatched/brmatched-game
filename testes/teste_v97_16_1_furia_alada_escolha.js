'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const code = fs.readFileSync(path.join(root,'engine.js'),'utf8');
assert(!code.includes('let spawnNode = BOARD_NODES.map(n => n.id).find(node => node !== owner.pos'), 'o retorno automático antigo não deve existir');
const sandbox={console,Math,Date,window:{addEventListener(){},BRMatchedAdvancedFX:{summon(){}},BRMatchedPolishFX:{sidekickReturn(){}},BRMatchedFX:{heroAbility(){}}}, document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}},setTimeout(){},clearTimeout(){}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+code,sandbox);
function run(code){return vm.runInContext(code,sandbox)}
let tests=0;
for(const map of ['marmoreal','sarpedon']){
 run(`applyArenaMap('${map}')`);
 const start=run(`ARENAS_DATA['${map}'].startNodes[0]`);
 const other=run(`ARENAS_DATA['${map}'].startNodes[1]`);
 run(`fighter1={id:'medusa',name:'Medusa',pos:${start},hp:16,sidekicks:[{name:'Harpias',hp:0,maxHp:1,pos:-1},{name:'Harpias',hp:1,maxHp:1,pos:2}]};fighter2={id:'arthur',pos:${other},hp:18,sidekicks:[]};activePlayer=1;currentGameMode='solo';pendingWingedFrenzyRevive={owner:fighter1,player:1};`);
 const options=Array.from(run('wingedFrenzyReviveNodes(fighter1)'));
 assert(options.length>0,`deve haver casas disponíveis em ${map}`);tests++;
 assert(options.every(id=>run(`shareZone(${start},${id})`)),`nenhuma casa fora da zona em ${map}`);tests++;
 assert(!options.includes(other),`casa do inimigo ocupada em ${map}`);tests++;
 assert.equal(run('fighter1.sidekicks[0].hp'),0,'a Harpia deve continuar morta enquanto seleciona');tests++;
 run('updateArenaUI=()=>{};addBattleLog=()=>{};checkGameWinner=()=>false;checkHandLimitBeforeEndTurn=()=>{};');
 assert.equal(run(`completeWingedFrenzyRevive(${other})`),false,'não pode reviver sobre adversário');tests++;
 assert.equal(run('fighter1.sidekicks[0].hp'),0,'posição inválida não revive');tests++;
 assert.equal(run(`completeWingedFrenzyRevive(${options[0]})`),true,'a escolha manual deve reviver');tests++;
 assert.equal(run('fighter1.sidekicks[0].pos'),options[0]);tests++;
 assert.equal(run('pendingWingedFrenzyRevive'),null,'decisão encerrada');tests++;
}
// A fila de movimentação precisa preceder a seleção de retorno.
assert(code.indexOf('if (!isGameOver && pendingWingedFrenzyRevive && startWingedFrenzyReviveChoice()) return;') > code.indexOf('function processNextPostCombatMove()'));tests++;
const server=fs.readFileSync(path.join(root,'server','choices_v71.js'),'utf8');
assert(server.includes('for(const fighter of m.players[seat-1].units)'), 'somente os lutadores próprios devem mover no Online');tests++;
console.log(`Fúria Alada: ${tests} verificações aprovadas.`);
