'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const text=fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8');
let passed=0;
function context(){
 const box={console,Math,Date,setTimeout(){},clearTimeout(){},alert(){},window:{addEventListener(){},BRMatchedFX:{combatResult(){}},BRMatchedAdvancedFX:{phase(){}}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}}};
 vm.createContext(box);vm.runInContext(text,box);
 vm.runInContext(`
  globalThis.__events=[];
  const noop=()=>{};
  checkGameWinner=()=>false; isGameOver=false;
  updateArenaUI=noop; spawnFloatingText=noop; triggerCellAnimation=noop; playSoundEffect=noop;
  setBannerLog=noop; addBattleLog=noop; brmCardCombatLog=noop; brmCombatDamageLog=noop;
  processNextPostCombatMove=()=>{globalThis.__events.push('move_resume')};
  openLookingGlassModal=()=>{globalThis.__events.push('looking_glass')};
  openInspectHandModal=()=>{globalThis.__events.push('inspect')};
  openSnickerSnackModal=()=>{globalThis.__events.push('snicker')};
  drawCard=(owner)=>{owner.hand.push({name:'comprada'});return true};
  finishRemainingCombatEffects=(tasks)=>{for (const f of tasks) f(()=>{}); globalThis.__events.push('finish_effects');};
  brmCombatWinner=(damage)=>damage>0?'attacker':'defender';
  currentGameMode='multi'; activePlayer=1; actionsLeft=1;
  fighter1={id:'robinhood',name:'Robin Hood',hp:13,maxHp:13,pos:1,range:2,hand:[],deck:[],discard:[],sidekicks:[]};
  fighter2={id:'alice',name:'Alice',hp:13,maxHp:13,pos:2,range:1,hand:[],deck:[],discard:[],sidekicks:[]};
  globalThis.__state=(defCard)=>({
   owner:fighter1,enemyOwner:fighter2, card:{name:'Olho de Caçador',type:'ATAQUE',val:5},
   defCardUsed:defCard||null,atkFeinted:false,defFeinted:false,atkPower:5,defPower:3,netDamage:2,
   attackerWonCombat:true,defenderWonCombat:false,boostApplied:0,
   tempAttacker:{player:1,obj:fighter1,isHero:true,owner:fighter1},
   tempTarget:{player:2,obj:fighter2,isHero:true,owner:fighter2},
   visualLogs:[]
  });
 `,box);
 return expr=>vm.runInContext(expr,box);
}
function test(label, setup, check){
 const run=context(); if(setup)run(setup); run('finalizeCombatPhaseTwo(globalThis.__state(globalThis.__defense))');
 assert.equal(run(check),true,label); passed++; console.log('OK',label);
}
// Casos sem interrupção e modal. O movimento deve existir após o ataque normal e cancelado em caso de morte.
test('Ataque normal agenda movimento opcional', 'globalThis.__defense=null',"postCombatQueue.length===1 && postCombatQueue[0].effect==='HABILIDADE_ROBIN_HOOD' && postCombatQueue[0].dist===2");
test('Espelho da defesa não elimina a habilidade', "globalThis.__defense={name:'Espelho',type:'DEFESA',val:3,isLookingGlass:true}","postCombatQueue.some(m=>m.effect==='HABILIDADE_ROBIN_HOOD') && globalThis.__events.includes('looking_glass')");
test('Ilusão com janela posterga e preserva movimento', "globalThis.__defense={name:'Ilusão',type:'DEFESA',val:3,isBewilderment:true}","typeof pendingBewildermentAfterEffect==='function' && (pendingBewildermentAfterEffect(),postCombatQueue.some(m=>m.effect==='HABILIDADE_ROBIN_HOOD'))");
{
 const run=context();
 run(`fighter1.sidekicks=[{name:'Fora da Lei 1',hp:1,pos:3}]; const sk=fighter1.sidekicks[0];
 const state=globalThis.__state(null);state.tempAttacker={player:1,obj:sk,isHero:false,owner:fighter1};
 brmRobinScheduleAttackMove(state);globalThis.__sidekick=sk;`);
 assert.equal(run("postCombatQueue.length===1 && postCombatQueue[0].unit.obj===globalThis.__sidekick"),true);
 passed++;console.log('OK Ajudante recebe habilidade após atacar');
 run('postCombatQueue=[];globalThis.__sidekick.hp=0;brmRobinScheduleAttackMove({owner:fighter1,tempAttacker:{obj:globalThis.__sidekick}})');
 assert.equal(run('postCombatQueue.length===0'),true);passed++;console.log('OK Ajudante derrotado não se move');
}
{
 const run=context();
 run(`fighter1.sidekicks=[{name:'Fora da Lei 1',hp:0,pos:-1},{name:'Fora da Lei 2',hp:1,pos:5}];
 BOARD_NODES=[{id:0},{id:1},{id:2},{id:3},{id:4},{id:5}];
 shareZone=()=>true;isNodeOccupied=(n)=>n===1||n===2||n===5;
 v59Choose=(options,player,title,onChosen)=>onChosen(options[0]);
 globalThis.__done=false;brmRobinReviveOutlaw(fighter1,1,()=>{globalThis.__done=true});`);
 assert.equal(run('fighter1.sidekicks[0].hp===1 && fighter1.sidekicks[0].pos===0 && globalThis.__done'),true);
 passed++;console.log('OK Defensores de Sherwood revive um Fora da Lei derrotado');
}
{
 const run=context();
 run(`fighter2.sidekicks=[{name:'Alvo adjacente',hp:1,pos:4},{name:'Alvo distante',hp:2,pos:6}];
 getAllMyFighters=(p)=>p===2?fighter2.sidekicks.map(obj=>({obj,player:2,isHero:false})):[];
 calcDistance=(a,b)=>Math.abs(a-b);killSidekick=(o)=>{o.pos=-1};
 brmRobinWilyDamage({obj:{hp:1,pos:3}},2);`);
 assert.equal(run('fighter2.sidekicks[0].hp===0 && fighter2.sidekicks[0].pos===-1 && fighter2.sidekicks[1].hp===2'),true);
 passed++;console.log('OK Luta Astuta danifica apenas adversários adjacentes');
}
{
 const run=context();
 run(`isCardValidForDefense=()=>true;aliceSizeCombatBonus=()=>0;
  playCombatReveal=(state)=>{globalThis.__result=state};
  tempAttacker={player:1,obj:fighter1,isHero:true,owner:fighter1};
  tempTarget={player:2,obj:fighter2,isHero:true,owner:fighter2};
  fighter2.hand=[{name:'Carta descartada',boost:3}];
  executeCombatCalculation({name:'Emboscada',val:2,isRobinAmbush:true},null);`);
 assert.equal(run('globalThis.__result.atkPower===5 && fighter2.hand.length===0 && fighter2.discard.length===1'),true);
 passed++;console.log('OK Emboscada descarta e soma o BOOST da carta adversária');
 run(`fighter2.discard=[];fighter2.hand=[];
  executeCombatCalculation({name:'Assalto na Estrada',val:2,isRobinRobbery:true},{name:'Defesa comum',type:'DEFESA',val:5});`);
 assert.equal(run('globalThis.__result.defPower===0 && globalThis.__result.defFeinted===true'),true);
 passed++;console.log('OK Assalto na Estrada ignora defesa e cancela seus efeitos');
 run(`executeCombatCalculation({name:'Assalto na Estrada',val:2,isRobinRobbery:true},{name:'Finta',type:'VERSATIL',val:2,isFeint:true});`);
 assert.equal(run('globalThis.__result.atkFeinted===true && globalThis.__result.defPower===2'),true);
 passed++;console.log('OK Finta defensiva cancela o efeito de Assalto na Estrada');
}
console.log(`AUDITORIA ROBIN V98.3.5: ${passed} verificações de efeitos e fluxo aprovadas.`);
