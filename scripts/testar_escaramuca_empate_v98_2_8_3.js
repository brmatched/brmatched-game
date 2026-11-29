'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'engine.js'), 'utf8');
function extract(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'Função ausente: ' + name);
  const next = source.indexOf('\n}\n', start);
  assert.ok(next > start, 'Fim da função não encontrado: ' + name);
  return source.slice(start, next + 2);
}
let checks = 0;
const assertCheck = (...args) => {assert.equal(...args); checks++;};
const hero1 = {name:'Pé Grande',hp:16,pos:4};
const hero2 = {name:'Alice',hp:13,pos:5};
const a = {player:1, obj:hero1, owner:hero1, isHero:true};
const b = {player:2, obj:hero2, owner:hero2, isHero:true};
const context = {
  postCombatQueue:[], pendingCombatMoveChoice:null,
  interactionState:'IDLE', currentGameMode:'solo',
  getFighterAt(pos) {return pos === 4 ? a : pos === 5 ? b : null;},
  localHandLocked:()=>false, isMapEditorActive:false, isGameOver:false,
  updateArenaUI:()=>{}, setBannerLog:()=>{},
  playSoundEffect:()=>{}, processNextPostCombatMove:()=>{},
  getValidMoves:()=>[],
};
vm.createContext(context);
vm.runInContext(extract('brmCombatWinner') + '\n' + extract('resolveCombatMoverSelection') + '\n' + extract('onCellClicked'),context);
assertCheck(context.brmCombatWinner(0),'defender','empate 4x4 deve vencer defesa');
assertCheck(context.brmCombatWinner(1),'attacker','ataque 5x4 deve vencer atacante');
assertCheck(context.brmCombatWinner(0),'defender','defesa 5x4 deve vencer defensor');
// Defesa por empate com Escaramuça: oferecer escolha do lutador ao jogador que defendeu.
let pending = context.resolveCombatMoverSelection(1,a,b,2,'Escaramuça');
assertCheck(pending,true);
assertCheck(context.interactionState,'CHOOSE_COMBAT_MOVER');
assertCheck(context.pendingCombatMoveChoice.controllerPlayer,1);
// Se jogador decidir mover Alice, a equipe da Alice continua sendo jogador 2.
context.onCellClicked(5);
assertCheck(context.postCombatQueue.length,1);
assertCheck(context.postCombatQueue[0].unit.player,2,'nao atribuir personagem rival ao defensor');
assertCheck(context.postCombatQueue[0].dist,2);
assertCheck(context.postCombatQueue[0].unit.obj,hero2);
// Se escolher a si mesmo, a equipe continua jogador 1.
context.postCombatQueue.length = 0;
context.resolveCombatMoverSelection(1,a,b,2,'Escaramuça');
context.onCellClicked(4);
assertCheck(context.postCombatQueue[0].unit.player,1);
// A IA que defendeu, quando mover adversario, preserva o dono real do combatente.
context.postCombatQueue.length = 0;
const aiDefender = {...b, obj:{...hero2, hp:3}};
context.resolveCombatMoverSelection(2,aiDefender,a,2,'Escaramuça');
assertCheck(context.postCombatQueue.length,1);
assertCheck(context.postCombatQueue[0].unit.player,1,'IA nao pode usar seu proprio lado para mover inimigo');
// Caso só reste um lutador, ainda respeitar jogador de origem.
context.postCombatQueue.length = 0;
context.resolveCombatMoverSelection(1,{...a,obj:{...hero1,hp:0}},b,2,'Escaramuça');
assertCheck(context.postCombatQueue[0].unit.player,2);
// O gatilho da defesa deve depender de defenderWonCombat, e o empate de dano 0.
assert.match(source, /if \(dCard\.isSkirmish && state\.defenderWonCombat\)/);
assert.match(source, /defenderWonCombat: combatWinner === 'defender'/);
assert.match(source, /if \(aCard\.isSkirmish && state\.attackerWonCombat/);
console.log('OK: '+checks+' verificações de empate, escolha e propriedade dos combatentes.');
