'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.resolve(__dirname,'..');const code=fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8');
let trials=0,unreachable=0,reachable=0,selected=0;
for(const arena of ['marmoreal','sarpedon'])for(const foe of ['arthur','medusa','alice','sinbad']){
 const fakeMath=Object.create(Math);fakeMath.random=()=>0.99;const sandbox={console,Math:fakeMath,Date,setTimeout(){},clearTimeout(){},window:{addEventListener(){},BRMatchedOptions:{getDifficulty(){return 'hard'}}},
  document:{addEventListener(){},getElementById(id){return id==='arena-screen'?{classList:{contains(){return true}},querySelector(){return null},style:{}}:null}},
  localStorage:{getItem(){return null}}};
 vm.createContext(sandbox);vm.runInContext(code,sandbox);
 const run=x=>vm.runInContext(x,sandbox);
 run(`applyArenaMap('${arena}');
 fighter1={id:'${foe}',name:'Adversário',hp:15,maxHp:15,pos:0,range:1,hand:[],deck:[],discard:[],sidekicks:[]};
 fighter2={id:'bigfoot',name:'Pé Grande',hp:16,maxHp:16,pos:1,range:1,move:3,sidekicks:[{name:'Jackalope',hp:6,pos:2,range:1}],hand:[],deck:[],discard:[]};
 fighter1.owner=fighter1;fighter2.owner=fighter2;
 currentGameMode='solo';activePlayer=2;actionsLeft=2;interactionState='IDLE';isGameOver=false;
 globalThis.__cards=[];
 playCardAction=function(i){globalThis.__cards.push(fighter2.hand[i].name)};
 addBattleLog=function(){};checkGameWinner=function(){return false;};drawCard=function(){return true;};performAiManeuvers=function(){};
 `);
 const count=run('BOARD_NODES.length');
 for(let j=0;j<count;j++)for(let t=0;t<count;t++){
  if(j===t||j===1||t===1)continue;
  run(`fighter2.sidekicks[0].pos=${j};fighter1.pos=${t};fighter2.hand=[{name:'Chifres de Jackalope',type:'ESQUEMA',who:'ANY',isJackalopeHorns:true}];globalThis.__cards=[];actionsLeft=2;interactionState='IDLE';isProcessingTurn=false;`);
  const choice=run('brmAiJackalopeHornsOpportunity(fighter2.sidekicks[0],getAllMyFighters(1),2)');
  const legal=Array.from(run('getValidMoves(fighter2.sidekicks[0],5,2,true)'));
  const good=[j,...legal].some(dest=>run(`calcDistance(${dest},${t})===1`));
  assert.equal(!!choice,good,`${arena}/${foe}: Jackalope ${j} alvo ${t}`);
  if(good){reachable++;assert.equal(run(`calcDistance(${choice.dest},${t})`),1);}
  else unreachable++;
  // Execute a IA com os dois jogadores em casas diferentes.
  run('runAiTurn();');
  const played=run('globalThis.__cards.length');
  if(good){assert.equal(played,1);selected++;}else assert.equal(played,0);
  trials++;
 }
}
assert(unreachable>0&&reachable>0);
console.log(`OK: ${trials} decisões em ambos mapas/quatro adversários; ${reachable} oportunidades reais e ${unreachable} falsas recusadas.`);
