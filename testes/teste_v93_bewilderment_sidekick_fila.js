'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../engine.js'),'utf8');
function block(name){const pattern=new RegExp('function '+name+'\\([^)]*\\) \\{[\\s\\S]*?\\n\\}');const match=source.match(pattern);assert(match,'Função '+name+' não encontrada');return match[0]}
const arthur={id:'arthur',name:'Rei Arthur',pos:11,hp:18,maxHp:18,hand:[],deck:[],discard:[]};
const merlin={id:'sidekick-1',name:'Merlin',pos:3,hp:7,maxHp:7,isHero:false};
const alice={id:'alice',name:'Alice',pos:23,hp:13,maxHp:13,hand:[],deck:[],discard:[]};
const events=[];
const context={
  fighter1:alice,fighter2:arthur,currentGameMode:'multi',activePlayer:1,
  interactionState:'IDLE',pendingBewildermentChoice:false,pendingTeleportUnit:null,pendingTeleportController:0,pendingBewildermentAfterEffect:null,
  postCombatQueue:[],pendingCombatMoveChoice:null,pendingArthurBoostCard:null,
  tempAttacker:null,tempTarget:null,tempAttackCardIdx:-1,
  checkGameWinner:()=>false,window:{BRMatchedFX:{combatResult:()=>{}}},
  spawnFloatingText:()=>{},triggerCellAnimation:()=>{},setBannerLog:()=>{},updateArenaUI:()=>{},
  addBattleLog:()=>{},playSoundEffect:()=>{},localHandLocked:()=>false,
  processNextPostCombatMove:()=>events.push('NEXT'),
  v59RunQueuedChoices:(q,done)=>{events.push('CHOICES');done()},
  resolveCombatMoverSelection:()=>false,
  drawCard:()=>null,BOARD_NODES:Array.from({length:31},(_,id)=>({id})),isNodeOccupied:()=>false,
  calcDistance:(a,b)=>Math.abs(a-b),getAllMyFighters:()=>[],
};
vm.createContext(context);
for(const fn of ['finishRemainingCombatEffects','finalizeCombatPhaseTwo','resumeBewildermentAfterEffect','skipCurrentFighterMove'])vm.runInContext(block(fn),context);
const defend={isBewildermentNew:true,name:'Bewilderment'};
const attack={name:'Swift Strike',pushSelf:4};
const target={obj:merlin,isHero:false,player:2,owner:arthur};
const attacker={obj:alice,isHero:true,player:1,owner:alice};
context.finalizeCombatPhaseTwo({card:attack,defCardUsed:defend,defFeinted:false,atkFeinted:false,defenderWonCombat:true,attackerWonCombat:false,tempTarget:target,tempAttacker:attacker,owner:alice,enemyOwner:arthur,boostApplied:0});
assert.equal(context.pendingTeleportUnit,merlin,'A carta deve afetar Merlin, não o Rei Arthur');
assert.equal(context.pendingTeleportController,2,'O controlador da decisão deve ser o defensor');
assert.equal(context.interactionState,'LOOKING_GLASS_TELEPORT');
assert.equal(arthur.pos,11);
assert.equal(context.postCombatQueue.length,1,'Movimento de ataque deve aguardar escolha de Bewilderment');
assert.equal(events.length,0);
context.skipCurrentFighterMove();
assert.equal(merlin.pos,3,'Merlin pode permanecer na própria casa');
assert.equal(arthur.pos,11);
assert.equal(context.pendingTeleportUnit,null);
assert.deepEqual(events,['CHOICES','NEXT'],'Outros pós-efeitos devem ser retomados');
assert.equal(context.postCombatQueue.length,1,'Movimento pendente não deve ser perdido');
const moveHandler=source.match(/if \(interactionState === 'LOOKING_GLASS_TELEPORT'\) \{[\s\S]*?\n  \}/);
assert(moveHandler && moveHandler[0].includes('targetUnit.pos = cellId'), 'O caminho de movimentação deve agir na peça selecionada');
console.log('V93 OK: Bewilderment do Merlin permite ficar, não movimenta Arthur e preserva fila de outros pós-efeitos');
// Exercita o caminho real de clique em destino, inclusive retomada da fila.
{
  const merlin2={id:'sidekick-1',name:'Merlin',pos:3,hp:7};
  const arthur2={id:'arthur',name:'Rei Arthur',pos:11,hp:18,sidekicks:[merlin2]};
  const moved=[];
  const ctx={interactionState:'LOOKING_GLASS_TELEPORT',pendingTeleportUnit:merlin2,pendingBewildermentChoice:true,pendingTeleportController:2,
    fighter1:{id:'alice'},fighter2:arthur2,isNodeOccupied:()=>false,window:{BRMatchedFX:{moveUnit:(unit,from,to)=>moved.push({unit,from,to})}},
    playSoundEffect:()=>{},addBattleLog:()=>{},updateArenaUI:()=>{},resumeBewildermentAfterEffect:()=>moved.push('RESUME'),setBannerLog:()=>{}};
  vm.createContext(ctx);
  vm.runInContext('function clickTeleport(cellId){'+moveHandler[0]+'}',ctx);
  ctx.clickTeleport(17);
  assert.equal(merlin2.pos,17);
  assert.equal(arthur2.pos,11);
  assert.equal(moved[0].unit,merlin2);
  assert.equal(moved[1],'RESUME');
  assert.equal(ctx.pendingTeleportController,0);
}
console.log('V93 OK: clique em destino movimenta o ajudante correto e retoma efeitos');
