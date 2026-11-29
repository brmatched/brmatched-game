'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const root=require('path').join(__dirname,'..');
const noop=()=>{};
function element(){const cls={contains:()=>true,add:noop,remove:noop,toggle:noop};return {style:{setProperty:noop},classList:cls,appendChild:noop,replaceChildren:noop,addEventListener:noop,removeEventListener:noop,setAttribute:noop,querySelector:()=>element(),querySelectorAll:()=>[],getBoundingClientRect:()=>({width:100,height:100,left:0,top:0}),innerHTML:'',innerText:'',textContent:'',value:'',dataset:{},hidden:false};}
const els=new Map();const doc={getElementById(id){if(!els.has(id))els.set(id,element());return els.get(id)},querySelector:()=>element(),querySelectorAll:()=>[],createElement:()=>element(),addEventListener:noop,body:element(),documentElement:element()};
const fx=new Proxy({}, {get:()=>noop});const win={addEventListener:noop,removeEventListener:noop,BRMatchedFX:fx,BRMatchedFinalFX:fx,BRMatchedAdvancedFX:fx,BRMatchedPolishFX:fx,BRMatchedOptimizeFX:fx,BRMatchedLearning:fx,BRMatchedOptions:{getDifficulty:()=> 'normal'}};
const c={window:win,document:doc,console:{log:noop,warn:noop,error:noop,info:noop},setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop,alert:noop,confirm:()=>true,Image:function(){},Audio:function(){},localStorage:{getItem:()=>null,setItem:noop},navigator:{userAgent:'test'},performance:{now:()=>0},requestAnimationFrame:noop,URL,Math,Date};
vm.createContext(c);vm.runInContext(fs.readFileSync(root+'/dados.js','utf8'),c,{timeout:3000});
vm.runInContext(fs.readFileSync(root+'/engine.js','utf8'),c,{timeout:5000});
const evalc=(src)=>vm.runInContext(src,c,{timeout:1000});
const heroes=evalc('HEROES_DATA.map(h=>h.id)'), allMaps=evalc('Object.keys(ARENAS_DATA)'), maps=evalc('Object.keys(ARENAS_DATA).filter(id=>ARENAS_DATA[id].ready!==false)');
assert.equal(heroes.length,10);assert.equal(allMaps.length,6);assert.ok(maps.length>=4);
// Apenas a camada visual é interceptada; cálculo, dano, descarte e resolução permanecem no motor real.
let combatStates=[],errors=[];
c.playCombatReveal=(state)=>{combatStates.push({attack:state.card.name,defense:state.defCardUsed?.name||null,damage:state.netDamage,attackerWon:state.attackerWonCombat});c.finalizeCombatPhaseTwo(state)};
c.updateArenaUI=noop;c.addBattleLog=noop;c.setBannerLog=noop;c.spawnFloatingText=noop;c.triggerCellAnimation=noop;c.playSoundEffect=noop;c.hideCardPreview=noop;c.checkGameWinner=()=>false;c.processNextPostCombatMove=noop;c.checkHandLimitBeforeEndTurn=noop;c.brmCombatDamageLog=noop;c.brmCardCombatLog=noop;c.trackTimeout=noop;c.brmm3noop=noop;
c.v59Choose=(options,seat,title,cb)=>cb(options.find(x=>x.score===Math.max(...options.map(o=>o.score||0)))||options[0]);
c.v59ChooseDiscard=(victim,seat,source,done)=>{if(victim.hand.length)victim.discard.push(victim.hand.shift());done()};
const coverage={},pairResults=[],cardsSeen=new Set();
for(const hero of evalc('HEROES_DATA.slice(-4)'))for(const card of hero.cards)coverage[hero.id+'|'+card.name]={hero:hero.id,card:card.name,attempted:0,passed:0,failed:0,errors:[]};
const init=(a,b,map)=>{evalc(`applyArenaMap(${JSON.stringify(map)});rebuildGraph()`);const build=(h,pos)=>({id:h.id,name:h.name,hp:h.hp,maxHp:h.hp,pos,startTurnPos:pos,isHero:true,range:h.range,move:h.move,sidekicks:[],deck:c.createDeck(h),hand:[],discard:[],fogNodes:[],size:h.id==='alice'?'BIG':null,form:h.id==='jekyll'?'JEKYLL':null});
 const n=evalc('BOARD_NODES.length');let x=build(a,0),y=build(b,n>1?1:0);x.owner=x;y.owner=y;c.p1ref=x;c.p2ref=y;evalc("fighter1=p1ref;fighter2=p2ref;activePlayer=1;currentGameMode='solo';actionsLeft=2;interactionState='IDLE';isGameOver=false;");c.brm3InitializeFog(x);c.brm3InitializeFog(y);return [x,y]};
let total=0,pass=0,failed=0;
for(const map of maps){for(const aid of heroes){for(const bid of heroes){if(!['sherlock','dracula','invisible','jekyll'].includes(aid)&&!['sherlock','dracula','invisible','jekyll'].includes(bid))continue;
 const a=evalc('HEROES_DATA.find(h=>h.id==='+JSON.stringify(aid)+')'),b=evalc('HEROES_DATA.find(h=>h.id==='+JSON.stringify(bid)+')');let pair={map,a:aid,b:bid,combats:0,passes:0,failures:0};
 for(const attackerSide of [0,1]){const attackerHero=attackerSide===0?a:b,defenderHero=attackerSide===0?b:a;const scenarios=[...attackerHero.cards.filter(x=>x.type==='ATAQUE'||x.type==='VERSATIL').map(card=>({card,role:'attack'})),...defenderHero.cards.filter(x=>x.type==='DEFESA'||x.type==='VERSATIL').map(card=>({card,role:'defense'}))];for(const {card,role} of scenarios){
 total++;const key=(role==='attack'?(attackerSide===0?aid:bid):(attackerSide===0?bid:aid))+'|'+card.name;if(coverage[key])coverage[key].attempted++;
 try{const [p,q]=init(a,b,map),attacker=attackerSide===0?p:q,defender=attackerSide===0?q:p;c.playerNum=attackerSide+1;evalc("activePlayer=playerNum");const baseAttack=attackerHero.cards.find(x=>x.type==='ATAQUE'||x.type==='VERSATIL');const atk={...(role==='attack'?card:baseAttack)};const def=role==='defense'?card:defenderHero.cards.find(x=>x.type==='DEFESA'||x.type==='VERSATIL'); const d=def?{...def}:null;
 c.atkRef={obj:attacker,owner:attacker,player:attackerSide+1,isHero:true};c.defRef={obj:defender,owner:defender,player:2-attackerSide,isHero:true};c.atkCardRef=atk;c.defCardRef=d;evalc("tempAttacker=atkRef;tempTarget=defRef;pendingAttackCard=atkCardRef;pendingDefenseCard=defCardRef;");
 // Predictive-choice cards get a pre-combat decision from the same engine.
 if(d?.name==='Elementary'){d.brm3ElementaryPrediction=Number(atk.val);d.brm3ElementaryResolved=true;}
 if(d?.name==='Deduce Strategy')d.brm3DeduceChoice=true;
 if(atk?.name==='Deduce Strategy')atk.brm3DeduceChoice=true;
 const previous=combatStates.length;c.executeCombatCalculation(atk,d);assert.equal(combatStates.length,previous+1);assert(Number.isFinite(defender.hp)&&defender.hp>=0&&defender.hp<=defender.maxHp);assert(Number.isFinite(attacker.hp)&&attacker.hp>=0&&attacker.hp<=attacker.maxHp);pair.combats++;pair.passes++;pass++;if(coverage[key])coverage[key].passed++;cardsSeen.add(key);
 }catch(e){failed++;pair.failures++;if(coverage[key]){coverage[key].failed++;if(coverage[key].errors.length<3)coverage[key].errors.push(String(e.message).slice(0,180));}if(errors.length<80)errors.push({map,a:aid,b:bid,card:card.name,role,error:String(e.stack||e).slice(0,450)});}
 }}pairResults.push(pair);
}}}
const report={engine:'engine.js executeCombatCalculation + finalizeCombatPhaseTwo (without GUI)',warning:'Combat scenarios, not complete matches; does not certify conditional branches or all effects',heroes,maps,total,pass,failed,pairs:pairResults.length,uniqueNewModelsUsed:[...cardsSeen].filter(x=>coverage[x]).length,totalNewModels:Object.keys(coverage).length,coverage:Object.values(coverage),errors};
fs.writeFileSync(root+'/RESULTADOS_MOTOR_LOCAL_07.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({total,pass,failed,pairs:pairResults.length,uniqueNewModelsUsed:report.uniqueNewModelsUsed,totalNewModels:report.totalNewModels,firstErrors:errors.slice(0,6)},null,2));
