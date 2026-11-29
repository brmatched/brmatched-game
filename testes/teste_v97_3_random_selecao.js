"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.match(html,/id="btn-random-heroes"[^>]+randomizeHeroes\(\)/);
assert.match(html,/id="btn-random-map"[^>]+randomizeBattleArena\(\)/);
const start=source.indexOf('function brmRandomIndex('),end=source.indexOf('function cycleHero(',start);
assert(start>=0&&end>start);
let states=[],renders=[],status={textContent:''},hero1={name:'Medusa'},hero2={name:'Arthur'};
const env={
 Math,console,Uint32Array,Array,Number,crypto:undefined,
 HEROES_DATA:[{name:'Medusa'},{name:'Rei Arthur'},{name:'Alice'},{name:'Sinbad'}],
 ARENAS_DATA:{marmoreal:{name:'Marmoreal'},sarpedon:{name:'Sarpedon'}},
 p1HeroIdx:0,p2HeroIdx:1,p1Confirmed:true,p2Confirmed:true,currentGameMode:'multi',
 document:{getElementById:(id)=>id==='selection-random-status'?status:null},
 renderSelectionCard:(who)=>renders.push(who),updateConfirmButtons:()=>{},
 isBattleArenaReady:()=>true,selectBattleArena:(id)=>states.push(id),playSoundEffect:()=>{},
 window:{BRMatchedExtraFX:{heroSelect:()=>{}}}
};
vm.createContext(env);
vm.runInContext(source.slice(start,end),env);
for(let n=0;n<200;n++){
 const oldMap=states.length;
 env.randomizeHeroes();
 assert.notEqual(env.p1HeroIdx,env.p2HeroIdx,'sortear heróis diferentes');
 assert.equal(states.length,oldMap,'sorteio dos heróis não altera mapa');
 assert.equal(env.p1Confirmed,false);assert.equal(env.p2Confirmed,false);
 const a=env.p1HeroIdx,b=env.p2HeroIdx;
 env.randomizeBattleArena();
 assert(['marmoreal','sarpedon'].includes(states.at(-1)));
 assert.equal(env.p1HeroIdx,a);assert.equal(env.p2HeroIdx,b);
}
assert(renders.includes('p1')&&renders.includes('p2'));
env.currentGameMode='solo';env.randomizeHeroes();
assert.equal(env.p2Confirmed,true,'IA permanece pronta no modo solo');
console.log('V97.3: dois botões independentes, 200 sorteios distintos, estado de confirmação OK');
