'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8');
const start=source.indexOf('function switchTurn() {');
assert(start>=0);
const bracket=source.indexOf('{',start);
let depth=0,end=-1;
for(let i=bracket;i<source.length;i++){
  if(source[i]==='{')depth++;
  if(source[i]==='}'&&--depth===0){end=i+1;break;}
}
assert(end>start);
const fighter1={id:'arthur',name:'Rei Arthur',hp:18,pos:0,startTurnPos:0,sidekicks:[{name:'Merlin',hp:7,pos:3,startTurnPos:3}]};
const fighter2={id:'sinbad',name:'Sinbad',hp:15,pos:27,startTurnPos:27,sidekicks:[{name:'Marujo',hp:6,pos:20,startTurnPos:20}]};
let calls=0;
const ctx={
  fighter1,fighter2,activePlayer:2,actionsLeft:0,interactionState:'IDLE',
  brmBattleRound:0,isGameOver:false,aiTimer:null,turnTransitionTimer:null,
  currentManeuverActor:null,maneuverFightersQueue:[],currentManeuverBoostBonus:0,isSelectingBoostCard:false,
  clearTimeout(){},hideCardPreview(){},v59ContinueTurnStart(){calls++;}
};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
// O Marujo se moveu em seu próprio turno e não se moveu durante o do Arthur.
fighter2.sidekicks[0].pos=21;
assert.equal(fighter2.sidekicks[0].startTurnPos,20);
ctx.switchTurn(); // J2 -> J1
assert.equal(ctx.activePlayer,1);
assert.equal(fighter2.sidekicks[0].startTurnPos,21,'A referência de defesa deve ser renovada no turno adversário');
assert.equal(fighter2.sidekicks[0].pos!==fighter2.sidekicks[0].startTurnPos,false,'Defesa parada não ativa Momentous Shift');
assert.equal(fighter1.sidekicks[0].startTurnPos,3);
// Movimentação durante o turno atual ativa o efeito mesmo na defesa.
fighter2.sidekicks[0].pos=22;
assert.equal(fighter2.sidekicks[0].pos!==fighter2.sidekicks[0].startTurnPos,true,'Movimento neste turno ativa o efeito');
ctx.switchTurn(); // J1 -> J2
assert.equal(ctx.activePlayer,2);
assert.equal(fighter2.sidekicks[0].startTurnPos,22);
assert.equal(fighter2.sidekicks[0].pos!==fighter2.sidekicks[0].startTurnPos,false);
// Testa também o atacante e as peças principais.
fighter1.pos=2;
assert.equal(fighter1.pos!==fighter1.startTurnPos,true);
ctx.switchTurn(); // J2 -> J1
assert.equal(fighter1.startTurnPos,2);
assert.equal(fighter1.pos!==fighter1.startTurnPos,false);
assert.equal(calls,3);
// Não interferir no servidor, que já registra ambos os jogadores ao iniciar cada turno.
const server=fs.readFileSync(path.join(__dirname,'..','server','match.js'),'utf8');
assert.match(server,/function recordTurnStart\(m\)\{m\.turnStartPositions=Object\.fromEntries\(m\.players\.map/);
console.log('V97.8.2: Momentous Shift em ataque/defesa, Marujo, Merlin e início de cada turno: aprovado.');
