'use strict';
const assert=require('assert').strict,fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.resolve(__dirname,'..');
const src=['ia_aprendizado_v98_2_3.js','dados.js','engine.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
const maps=['marmoreal','sarpedon'];const heroes=['arthur','medusa','alice','sinbad','bigfoot'];let checks=0;
for(const map of maps)for(const hero of heroes){
  const memory={};
  const ctx={console,setTimeout(){},clearTimeout(){},Date,Math:Object.create(Math),
    window:null,localStorage:{getItem:k=>memory[k]||null,setItem(k,v){memory[k]=v}},
    document:{addEventListener(){},getElementById(id){return id==='arena-screen'?{classList:{contains(){return true}},querySelector(){return null},style:{}}:null}}};
  ctx.window=ctx;ctx.window.addEventListener=()=>{};ctx.window.BRMatchedOptions={getDifficulty(){return 'hard'}};
  ctx.Math.random=()=>0.99;vm.createContext(ctx);vm.runInContext(src,ctx);
  const run=s=>vm.runInContext(s,ctx);
  const positions=run(`ARENAS_DATA['${map}'].startNodes`);
  run(`applyArenaMap('${map}');
    fighter1={id:'alice',name:'Alice',hp:16,maxHp:16,pos:${positions[0]},range:1,sidekicks:[],hand:[],deck:[{}],discard:[]};
    fighter2={id:'${hero}',name:'IA',hp:16,maxHp:16,pos:${positions[1]},range:1,move:2,sidekicks:[],hand:[],deck:[{}],discard:[]};
    fighter1.owner=fighter1;fighter2.owner=fighter2;
    currentGameMode='solo';activePlayer=2;actionsLeft=2;interactionState='IDLE';isGameOver=false;
    globalThis.__used=[];
    fighter2.hand=[{name:'Ataque de Teste',type:'ATAQUE',who:'ANY',val:3,boost:1}];
    getAllMyFighters=function(seat){const f=seat===1?fighter1:fighter2;return [{player:seat,obj:f,isHero:true,owner:f}];};
    canAttack=function(){return true;};
    processCombatLogic=function(){globalThis.__used.push(fighter2.hand[tempAttackCardIdx].name);};
    addBattleLog=function(){};
    checkGameWinner=function(){return false;};`);
  run('runAiTurn();');
  assert.equal(run('globalThis.__used[0]'),'Ataque de Teste');checks++;
  assert.equal(run('window.BRMatchedLearning.stats()[fighter2.id].decisions'),0);checks++;
  run('fighter1.hp=13;window.BRMatchedLearning.settle(fighter2,fighter1);');
  assert.equal(run('window.BRMatchedLearning.stats()[fighter2.id].decisions'),1);checks++;
}
console.log(`OK: ${checks} testes de integração em cinco heróis e dois mapas.`);
