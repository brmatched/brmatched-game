'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const src = fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8');
let checks=0;
for(const arena of ['marmoreal','sarpedon']) for(const opponent of ['arthur','medusa','alice','sinbad']){
  const sandbox={console,Date,Math:Object.create(Math),setTimeout(){},clearTimeout(){},
    window:{addEventListener(){},BRMatchedOptions:{getDifficulty(){return 'hard';}}},
    document:{addEventListener(){},getElementById(id){return id==='arena-screen'?{classList:{contains(){return true}},querySelector(){return null},style:{}}:null}},
    localStorage:{getItem(){return null}}};
  sandbox.Math.random=()=>0.99;
  vm.createContext(sandbox);vm.runInContext(src,sandbox);
  const run=s=>vm.runInContext(s,sandbox);
  run(`applyArenaMap('${arena}');`);
  const first=run(`ARENAS_DATA['${arena}'].startNodes[0]`);
  const second=run(`ARENAS_DATA['${arena}'].startNodes[1]`);
  run(`fighter1={id:'${opponent}',name:'adversário',hp:15,maxHp:15,pos:${first},range:1,sidekicks:[],hand:[],deck:[{}],discard:[]};
    fighter2={id:'bigfoot',name:'Pé Grande',hp:16,maxHp:16,pos:${second},range:1,move:3,sidekicks:[{name:'Jackalope',hp:6,pos:${second},range:1}],hand:[],deck:[{}],discard:[]};
    fighter1.owner=fighter1;fighter2.owner=fighter2;
    currentGameMode='solo';activePlayer=2;actionsLeft=2;interactionState='IDLE';isGameOver=false;
    globalThis.__played=[];
    playCardAction=function(i){globalThis.__played.push(fighter2.hand[i].name);};
    getAllMyFighters=function(seat){const f=seat===1?fighter1:fighter2; return [{player:seat,obj:f,isHero:true,owner:f},...(f.sidekicks||[]).filter(sk=>sk.hp>0).map(sk=>({player:seat,obj:sk,isHero:false,owner:f}))];};
    aiPresentationDelay=function(){return 0;};
    addBattleLog=function(){};performAiManeuvers=function(){};drawCard=function(){return true;};checkGameWinner=function(){return false;};`);
  // Jackalope em alcance tático de 5 movimentos + 1 adjacência.
  run(`fighter1.pos=${second};fighter2.sidekicks[0].pos=${second};fighter2.hand=[{name:'Chifres de Jackalope',type:'ESQUEMA',who:'ANY',isJackalopeHorns:true}];runAiTurn();`);
  assert.equal(run('globalThis.__played[0]'),'Chifres de Jackalope',`${opponent}/${arena}: Jackalope deveria usar o esquema`);checks++;
  // Se Jackalope morreu, não pode desperdiçar a carta.
  run(`globalThis.__played=[];fighter2.sidekicks[0].hp=0;runAiTurn();`);
  assert.equal(run('globalThis.__played.length'),0,`${opponent}/${arena}: não pode usar Chifres com Jackalope derrotado`);checks++;
  // Atravessar Árvores útil em evasão com pouca vida.
  run(`globalThis.__played=[];fighter2.hp=3;fighter2.hand=[{name:'Atravessar as Árvores',type:'ESQUEMA',who:'HERO',isBigfootTreeCrash:true}];runAiTurn();`);
  assert.equal(run('globalThis.__played[0]'),'Atravessar as Árvores',`${opponent}/${arena}: carta de mobilidade deveria ser considerada`);checks++;
  // Decisão de ataque: usar apenas cartas legais e valorizar o nocaute do herói.
  run(`globalThis.__played=[];fighter2.hp=16;fighter1.hp=3;
    fighter2.hand=HEROES_DATA.find(h=>h.id==='bigfoot').cards.filter(c=>c.type==='ATAQUE').map(c=>({...c}));
    canAttack=function(){return true;};
    processCombatLogic=function(){globalThis.__played.push(fighter2.hand[tempAttackCardIdx].name);};
    runAiTurn();`);
  assert(run('globalThis.__played.length')===1,`${opponent}/${arena}: IA deve escolher uma carta de ataque`);checks++;
}
console.log(`OK: ${checks} decisões reais de runAiTurn(), Pé Grande vs Arthur/Medusa/Alice/Sinbad em Marmoreal e Sarpedon.`);
