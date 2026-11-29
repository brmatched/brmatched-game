'use strict';
// SIMULAÇÃO TÁTICA: chama a IA real (runAiTurn), as rotas e elegibilidade reais.
// Resolve combate e esquemas por um modelo simplificado: NÃO homologa regras completas.
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'ia_aprendizado_v98_2_3.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8');
const opponents=['arthur','medusa','alice','sinbad','bigfoot'];const maps=['marmoreal','sarpedon'];
const results=[];let faults=[];const perPair=10;
const learningStorage={};
const learningStats=[];
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
function duel(opp,mapId,seed){
 const random=rng(seed), fakeMath=Object.create(Math);fakeMath.random=random;
 const ctx={console:{log(){},warn(){},error(){}},Math:fakeMath,Date,
   setTimeout(){return 1},clearTimeout(){},
   window:{addEventListener(){},BRMatchedOptions:{getDifficulty(){return 'hard'}}},
   document:{addEventListener(){},getElementById(id){return id==='arena-screen'?{classList:{contains(){return true}},querySelector(){return null},style:{}}:null}},
   localStorage:{getItem(k){return learningStorage[k]||null},setItem(k,v){learningStorage[k]=v}},alert(){}};
 ctx.window.localStorage=ctx.localStorage;
 vm.createContext(ctx);vm.runInContext(src,ctx);
 const setup=vm.runInContext(`(()=>{
  applyArenaMap('${mapId}');
  const make=(id,start)=>{const d=HEROES_DATA.find(h=>h.id===id);const deck=createDeck(d);
   const f={id:d.id,name:d.name,hp:d.hp,maxHp:d.hp,pos:start,startTurnPos:start,range:d.range,move:d.move,
     sidekick:d.sidekick,sidekicks:[],hand:deck.splice(0,5),deck,discard:[]};f.owner=f;return f};
  return {a:make('robinhood',ARENAS_DATA['${mapId}'].startNodes[0]),b:make('${opp}',ARENAS_DATA['${mapId}'].startNodes[1])};})()`,ctx);
 const stats={robinWins:0,opponentWins:0,actions:0,attacks:0,maneuvers:0,schemes:0,horns:0,hornsMiss:0,turns:0,unfinished:0};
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
   const event=ctx.__simEvents[0];if(!event){if(actor.hp<=0)break;faults.push(`${mapId}/${opp}/seed${seed}: IA sem ação rodada ${round}`);break;}
   stats.actions++;
   if(event.kind==='attack'){
    stats.attacks++;
    const card=actor.hand[event.idx];if(!card){faults.push('carta de ataque indisponível');continue;}
    const [played]=actor.hand.splice(event.idx,1);actor.discard.push(played);
    const enemy=event.target, base=scoreCards(card), isVers=card.type==='VERSATIL';
    let defenses=defender.hand.map((c,i)=>({c,i})).filter(x=>(x.c.type==='DEFESA'||x.c.type==='VERSATIL')&&(x.c.who==='ANY'||(x.c.who==='HERO')===(enemy===defender)));
    let def=0;if(defenses.length&&random()>.15){defenses.sort((x,y)=>scoreCards(y.c)-scoreCards(x.c));const chosen=defenses[0];def=scoreCards(chosen.c);defender.discard.push(defender.hand.splice(chosen.i,1)[0]);}
    const damage=Math.max(0,base-def);enemy.hp-=damage;kill(enemy);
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
  if(actor.id==='__never__'&&actor.deck.length&&fighters(defender).every(u=>!vm.runInContext(`shareZone(${actor.pos},${u.pos})`,ctx))){actor.hand.push(actor.deck.pop());if(actor.hand.length>7)actor.discard.push(actor.hand.shift());}
  vm.runInContext('window.BRMatchedLearning.settle(fighter2,fighter1)',ctx);
  [actor,defender]=[defender,actor];
 }
 if(setup.a.hp>0&&setup.b.hp>0)stats.unfinished++;
 learningStats.push(vm.runInContext('window.BRMatchedLearning.stats()',ctx));
 if(setup.a.hp>setup.b.hp)stats.robinWins++;else if(setup.b.hp>setup.a.hp)stats.opponentWins++;
 return stats;
}
for(const map of maps)for(const opp of opponents){
 const total={opponent:opp,map,duels:perPair,robinWins:0,opponentWins:0,unfinished:0,turns:0,attacks:0,maneuvers:0,schemes:0,horns:0,hornsMiss:0,actions:0};
 for(let i=0;i<perPair;i++){const s=duel(opp,map,1000+i*7919+opponents.indexOf(opp)*167+maps.indexOf(map)*909);for(const k of Object.keys(s))total[k]+=s[k];}
 results.push(total);
}
const profiles=JSON.parse(learningStorage.brmatched_ai_learning_v1||'{}');
assert(profiles.heroes && Object.keys(profiles.heroes).length>=2, 'Aprendizado não persistiu entre duelos');
for(const [id,items] of Object.entries(profiles.heroes))for(const [k,item] of Object.entries(items)){assert(item.n>=0 && item.n<=250,id+' número de experiências fora dos limites');assert(item.mean>=-1&&item.mean<=1,id+' média fora dos limites');}
const report={learningHeroes:Object.keys(profiles.heroes),learningPatterns:Object.fromEntries(Object.entries(profiles.heroes).map(([k,v])=>[k,Object.keys(v).length])),description:'100 duelos Robin Hood vs cinco oponentes, duas arenas, ambos bots com runAiTurn real e resolução de cartas/combate simplificados. NÃO são partidas homologadas no motor completo.',count:results.reduce((sum,x)=>sum+x.duels,0),failures:faults,results};
console.log(JSON.stringify(report,null,2));
assert.equal(faults.length,0,'Falhas nas simulações');
