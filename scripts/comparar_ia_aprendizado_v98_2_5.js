'use strict';
// COMPARAÇÃO CONTROLADA: mesmas sementes e IA real, com resolução de combates simplificada.
// SIMULAÇÃO TÁTICA: chama a IA real (runAiTurn), as rotas e elegibilidade reais.
// Resolve combate e esquemas por um modelo simplificado: NÃO homologa regras completas.
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'ia_aprendizado_v98_2_3.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8');
const opponents=['arthur','medusa','alice','sinbad'];const maps=['marmoreal','sarpedon'];
const results=[];let faults=[];const perPair=12;
let scenarioMode='training';
const learningStorage={};
const learningStats=[];
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
function duel(opp,mapId,seed,mode=scenarioMode){
 const random=rng(seed), fakeMath=Object.create(Math);fakeMath.random=random;
 const ctx={console:{log(){},warn(){},error(){}},Math:fakeMath,Date,
   setTimeout(){return 1},clearTimeout(){},
   window:{addEventListener(){},BRMatchedOptions:{getDifficulty(){return 'hard'}}},
   document:{addEventListener(){},getElementById(id){return id==='arena-screen'?{classList:{contains(){return true}},querySelector(){return null},style:{}}:null}},
   localStorage:{getItem(k){return learningStorage[k]||null},setItem(k,v){learningStorage[k]=v}},alert(){}};
 ctx.window.localStorage=ctx.localStorage;
 vm.createContext(ctx);vm.runInContext(src,ctx);
 if(mode==='baseline') vm.runInContext(`window.BRMatchedLearning=Object.freeze({...window.BRMatchedLearning, bonus(){return 0;}, start(){return false;},settle(){return false;},finish(){return false;}})`,ctx);
 const setup=vm.runInContext(`(()=>{
  applyArenaMap('${mapId}');
  const make=(id,start)=>{const d=HEROES_DATA.find(h=>h.id===id);const deck=createDeck(d);
   const f={id:d.id,name:d.name,hp:d.hp,maxHp:d.hp,pos:start,startTurnPos:start,range:d.range,move:d.move,
     sidekick:d.sidekick,sidekicks:[],hand:deck.splice(0,5),deck,discard:[]};f.owner=f;return f};
  return {a:make('bigfoot',ARENAS_DATA['${mapId}'].startNodes[0]),b:make('${opp}',ARENAS_DATA['${mapId}'].startNodes[1])};})()`,ctx);
 const stats={bigfootWins:0,opponentWins:0,actions:0,attacks:0,maneuvers:0,schemes:0,horns:0,hornsMiss:0,turns:0,unfinished:0,bigfootRemaining:0,opponentRemaining:0,heroHpMargin:0,damageToBigfoot:0,damageToOpponent:0,blockedAttacks:0};
 const scoreCards=(c)=>Number(c?.val)||0;
 function fighters(f){return [f,...(f.sidekicks||[])].filter(u=>u.hp>0&&u.pos>=0);}
 function kill(unit){unit.hp=Math.max(0,unit.hp);if(unit.hp===0)unit.pos=-1;}
 function findOwner(unit){return fighters(setup.a).includes(unit)?setup.a:setup.b;}
 // Posicionar ajudantes antes do primeiro turno (casa livre e zona inicial).
 for(const a of [setup.a,setup.b]) {
  ctx.__actor=a;ctx.__defender=a===setup.a?setup.b:setup.a;vm.runInContext('fighter2=__actor;fighter1=__defender',ctx);
  const meta=a.sidekick;if(!meta)continue;
  for(let i=0;i<meta.count;i++){
   const choices=vm.runInContext('getValidSidekickSetupNodes(fighter2)',ctx);
   if(!choices.length){faults.push(`${mapId}/${opp}/seed${seed}: falta espaço para ajudante`);break;}
   const pos=choices[Math.floor(random()*choices.length)];
   a.sidekicks.push({name:meta.name,hp:meta.hp,maxHp:meta.hp,pos,range:meta.range,startTurnPos:pos,isHero:false,owner:a});
  }
 }
 const jscode=`
 globalThis.__simEvents=[];
 currentGameMode='solo';activePlayer=2;interactionState='IDLE';isGameOver=false;
 updateArenaUI=function(){};addBattleLog=function(){};
 checkGameWinner=function(){return false;};
 playCardAction=function(i){globalThis.__simEvents.push({kind:'scheme',idx:i})};
 processCombatLogic=function(){globalThis.__simEvents.push({kind:'attack',idx:tempAttackCardIdx,atk:tempAttacker.obj,target:tempTarget.obj})};
 drawCard=function(f){if(f.deck.length){f.hand.push(f.deck.pop());return true;} const alive=[f,...(f.sidekicks||[])].filter(x=>x.hp>0);alive.forEach(u=>u.hp=Math.max(0,u.hp-2));return f.hp>0};
 performAiManeuvers=function(){globalThis.__simEvents.push({kind:'maneuver'})};
 `;vm.runInContext(jscode,ctx);
 let actor=setup.a,defender=setup.b;
 const maxRounds=64;
 for(let round=0;round<maxRounds&&setup.a.hp>0&&setup.b.hp>0;round++){
  stats.turns++;
  for(const a of [actor,defender])for(const u of fighters(a))u.startTurnPos=u.pos;
  ctx.__actor=actor;ctx.__defender=defender;vm.runInContext("fighter2=__actor;fighter1=__defender;activePlayer=2;interactionState='IDLE';isGameOver=false;currentGameMode='solo'",ctx);
  for(let action=0;action<2&&actor.hp>0&&defender.hp>0;action++){
   vm.runInContext(`actionsLeft=${2-action};isProcessingTurn=true`,ctx);ctx.__simEvents.length=0;
   try {vm.runInContext('runAiTurn()',ctx);}catch(e){faults.push(`${mapId}/${opp}/seed${seed}: IA lançou ${e.stack}`);break;}
   const event=ctx.__simEvents[0];if(!event){faults.push(`${mapId}/${opp}/seed${seed}: IA sem ação rodada ${round}`);break;}
   stats.actions++;
   if(event.kind==='attack'){
    stats.attacks++;
    const card=actor.hand[event.idx];if(!card){faults.push('carta de ataque indisponível');continue;}
    const [played]=actor.hand.splice(event.idx,1);actor.discard.push(played);
    const enemy=event.target, base=scoreCards(card), isVers=card.type==='VERSATIL';
    let defenses=defender.hand.map((c,i)=>({c,i})).filter(x=>(x.c.type==='DEFESA'||x.c.type==='VERSATIL')&&(x.c.who==='ANY'||(x.c.who==='HERO')===(enemy===defender)));
    let def=0;if(defenses.length&&random()>.15){defenses.sort((x,y)=>scoreCards(y.c)-scoreCards(x.c));const chosen=defenses[0];def=scoreCards(chosen.c);defender.discard.push(defender.hand.splice(chosen.i,1)[0]);}
    const damage=Math.max(0,base-def);if(def>0)stats.blockedAttacks++;const effective=Math.min(Math.max(0,enemy.hp),damage);if(defender===setup.a)stats.damageToBigfoot+=effective;else stats.damageToOpponent+=effective;enemy.hp-=damage;kill(enemy);
   }else if(event.kind==='scheme'){
    stats.schemes++;const card=actor.hand[event.idx];if(!card){faults.push('esquema indisponível');continue;}
    actor.discard.push(actor.hand.splice(event.idx,1)[0]);
    if(card.isJackalopeHorns){stats.horns++;const jack=fighters(actor).find(u=>u!==actor);
     if(jack){const options=vm.runInContext('brmAiJackalopeHornsOpportunity(fighter2.sidekicks.find(s=>s.hp>0&&s.pos>=0),getAllMyFighters(1),2)',ctx);
      if(options){jack.pos=options.dest;options.target.hp-=2;kill(options.target);}else stats.hornsMiss++;}
    }else if(card.isBigfootTreeCrash){const legal=vm.runInContext('getValidMoves(fighter2,5,2,true)',ctx);
     const candidates=[actor.pos,...legal];candidates.sort((x,y)=>{
      const mind=z=>Math.min(...fighters(defender).map(d=>vm.runInContext(`calcDistance(${z},${d.pos})`,ctx)));
      return mind(x)-mind(y);});actor.pos=candidates[0];
    }else if(card.draw){for(let i=0;i<card.draw&&actor.deck.length;i++)actor.hand.push(actor.deck.pop());}
   }else if(event.kind==='maneuver'){
    stats.maneuvers++;
    if(actor.deck.length)actor.hand.push(actor.deck.pop());else for(const unit of fighters(actor)){unit.hp=Math.max(0,unit.hp-2);kill(unit);}
    for(const u of fighters(actor)){
     const legal=vm.runInContext(`getValidMoves(${u===actor?'fighter2':`fighter2.sidekicks[${actor.sidekicks.indexOf(u)}]`},${actor.move||2},2)`,ctx);
     const candidates=[u.pos,...legal];
     const dist=z=>Math.min(...fighters(defender).map(e=>vm.runInContext(`calcDistance(${z},${e.pos})`,ctx)));
     candidates.sort((x,y)=>dist(x)-dist(y));u.pos=candidates[0];
    }
   }
   if(actor.hand.length>7){actor.hand.sort((x,y)=>scoreCards(x)-scoreCards(y));while(actor.hand.length>7)actor.discard.push(actor.hand.shift());}
   const committed=vm.runInContext('pendingArthurBoostCard',ctx);if(committed){actor.discard.push(committed);vm.runInContext('pendingArthurBoostCard=null',ctx);}if(actor.hand.length+actor.deck.length+actor.discard.length!==30){faults.push(`${opp}/${mapId}/${seed}: carta sumiu/duplicou (${actor.id} tem ${actor.hand.length+actor.deck.length+actor.discard.length})`);break;}
  }
  if(actor.id==='bigfoot'&&actor.deck.length&&fighters(defender).every(u=>!vm.runInContext(`shareZone(${actor.pos},${u.pos})`,ctx))){actor.hand.push(actor.deck.pop());if(actor.hand.length>7)actor.discard.push(actor.hand.shift());}
  vm.runInContext('window.BRMatchedLearning.settle(fighter2,fighter1)',ctx);
  [actor,defender]=[defender,actor];
 }
 if(setup.a.hp>0&&setup.b.hp>0)stats.unfinished++;
 stats.bigfootRemaining=Math.max(0,setup.a.hp);stats.opponentRemaining=Math.max(0,setup.b.hp);stats.heroHpMargin=stats.bigfootRemaining-stats.opponentRemaining;
 learningStats.push(vm.runInContext('window.BRMatchedLearning.stats()',ctx));
 if(setup.a.hp>setup.b.hp)stats.bigfootWins++;else if(setup.b.hp>setup.a.hp)stats.opponentWins++;
 return stats;
}
// Etapa 1: treino adaptativo usando outras sementes; o baseline permanece sem aprendizado.
let trainingDuelCount=0;
for(const map of maps)for(const opp of opponents)for(let i=0;i<perPair;i++){
  const seed=910000+i*7919+opponents.indexOf(opp)*167+maps.indexOf(map)*909;
  duel(opp,map,seed,'training');trainingDuelCount++;
}
const afterTraining=JSON.parse(learningStorage.brmatched_ai_learning_v1||'{}');
const learningTotalsBefore=Object.fromEntries(Object.entries(afterTraining.heroes||{}).map(([id,pattern])=>[id,Object.values(pattern).reduce((n,x)=>n+x.n,0)]));
// Etapa 2: medir com as mesmas sementes, uma vez com pesos desligados,
// outra com o perfil treinado ativo. O modelo tático é o mesmo nos dois grupos.
const groups={baseline:[],trained:[]};
for(const map of maps)for(const opp of opponents){
 for(let i=0;i<perPair;i++){
  const seed=300000+i*7919+opponents.indexOf(opp)*167+maps.indexOf(map)*909;
  for(const mode of ['baseline','trained']){
   const stats=duel(opp,map,seed,mode);
   groups[mode].push({opponent:opp,map,seed,...stats});
  }
 }
}
const sum=(rows,k)=>rows.reduce((a,x)=>a+x[k],0);
function aggregate(rows){const count=rows.length;return {duels:count,turns:sum(rows,'turns'),attacks:sum(rows,'attacks'),maneuvers:sum(rows,'maneuvers'),schemes:sum(rows,'schemes'),horns:sum(rows,'horns'),hornsMiss:sum(rows,'hornsMiss'),unfinished:sum(rows,'unfinished'),heroHpMarginTotal:sum(rows,'heroHpMargin'),meanHeroHpMargin:Number((sum(rows,'heroHpMargin')/count).toFixed(3)),damageToBigfoot:sum(rows,'damageToBigfoot'),damageToOpponent:sum(rows,'damageToOpponent'),bigfootHpLead:rows.filter(x=>x.heroHpMargin>0).length,bigfootHpTied:rows.filter(x=>x.heroHpMargin===0).length,opponentHpLead:rows.filter(x=>x.heroHpMargin<0).length};}
const paired=groups.baseline.map((b,i)=>({opponent:b.opponent,map:b.map,seed:b.seed,marginDelta:groups.trained[i].heroHpMargin-b.heroHpMargin}));
const report={description:'Benchmark comparativo pareado de IA (runAiTurn real, combate/esquemas simplificados). NAO constitui partidas completas nem evidência de melhora estatística. O placar é saldo de pontos de vida de heróis, não vitórias oficiais.',trainingDuels:trainingDuelCount,learningObservationsBeforeEvaluation:learningTotalsBefore,sameSeeds:true,evaluationDuelsPerGroup:groups.baseline.length,baseline:aggregate(groups.baseline),trained:aggregate(groups.trained),paired:{trainedBetter:paired.filter(x=>x.marginDelta>0).length,equal:paired.filter(x=>x.marginDelta===0).length,baselineBetter:paired.filter(x=>x.marginDelta<0).length,meanMarginDelta:Number((paired.reduce((s,x)=>s+x.marginDelta,0)/paired.length).toFixed(3))},perMatchup:Object.fromEntries(opponents.map(opp=>[opp,Object.fromEntries(maps.map(map=>[map,{baseline:aggregate(groups.baseline.filter(x=>x.opponent===opp&&x.map===map)),trained:aggregate(groups.trained.filter(x=>x.opponent===opp&&x.map===map))}]))])),failures:faults};
const save=process.env.BRM_COMPARE_OUT;
if(save)fs.writeFileSync(save,JSON.stringify(report,null,2),'utf8');
console.log(JSON.stringify({trainingDuels:report.trainingDuels,observations:report.learningObservationsBeforeEvaluation,evaluationDuelsPerGroup:report.evaluationDuelsPerGroup,baseline:report.baseline,trained:report.trained,paired:report.paired,failures:report.failures.slice(0,12)},null,2));
assert.equal(faults.length,0,'Falhas nas simulações');
