'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../engine.js'),'utf8');
function functionSource(name){
 const at=source.indexOf(`function ${name}(`);
 assert.ok(at>=0,`não encontrou ${name}`);
 const start=source.indexOf('{',at);
 let level=0;
 for(let i=start;i<source.length;i++){
  if(source[i]==='{')level++;
  if(source[i]==='}'&&!--level)return source.slice(at,i+1);
 }
 throw Error(`função incompleta: ${name}`);
}
const hero={name:'Sinbad',hp:15,pos:1};
const sidekick={name:'Marujo',hp:6,pos:2};
const context={
 interactionState:'MANEUVER_QUEUE',activePlayer:1,
 currentManeuverActor:null,
 maneuverFightersQueue:[{obj:hero,player:1},{obj:sidekick,player:1}],
 currentManeuverBoostBonus:0,isSelectingBoostCard:false,actionsLeft:1,
 setBannerLog(){},updateArenaUI(){},getManeuverMaxDist(){return 2;},
 checkHandLimitBeforeEndTurn(){throw Error('não deve encerrar turno')}
};
vm.createContext(context);
vm.runInContext(functionSource('selectManeuverActor')+'\n'+functionSource('startNextManeuverPiece'),context);
assert.equal(context.currentManeuverActor,null,'herói não pode ser escolhido automaticamente');
assert.equal(context.selectManeuverActor(sidekick),true,'deve selecionar Marujo primeiro');
assert.equal(context.currentManeuverActor.obj,sidekick);
assert.equal(context.selectManeuverActor(hero),false,'não troca de personagem durante movimento já escolhido');
context.startNextManeuverPiece();
assert.equal(context.currentManeuverActor,null);
assert.equal(context.maneuverFightersQueue.length,1);
assert.equal(context.maneuverFightersQueue[0].obj,hero,'Marujo não pode voltar para a fila');
assert.equal(context.selectManeuverActor(sidekick),false,'não pode manobrar a mesma peça duas vezes');
assert.equal(context.selectManeuverActor(hero),true,'deve permitir herói em segundo lugar');
context.startNextManeuverPiece();
assert.equal(context.interactionState,'IDLE','manobra deve terminar após ambos');
assert.equal(context.maneuverFightersQueue.length,0);
assert.match(source,/clicked && clicked\.player === activePlayer && selectManeuverActor\(clicked\.obj\)/,'clique deve selecionar um personagem');
assert.match(source,/const dragCandidates = getDraggableCombatActor\(\)/,'arrasto deve aceitar a peça de origem');
assert.match(source,/\? selectManeuverActor\(actor\)/,'arrasto deve selecionar o personagem correto');
assert.match(source,/if \(!currentManeuverActor\) \{\s*\/\/ Sem seleção, pular encerra a manobra/,'pular sem selecionar deve encerrar a manobra');
console.log('V84: Marujo antes de Sinbad, sem movimentos duplicados, cliques e arrasto verificados.');
