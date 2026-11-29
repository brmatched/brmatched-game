'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('engine.js','utf8');
function extract(name){const start=source.indexOf(`function ${name}(`);assert(start>=0,name);const signatureEnd=source.indexOf(') {',start);assert(signatureEnd>start,name+' signature');const open=signatureEnd+2;let q=null,esc=false,d=0;for(let i=open;i<source.length;i++){const c=source[i];if(q){if(esc){esc=false;continue;}if(c==='\\'){esc=true;continue;}if(c===q)q=null;continue;}if('"\'`'.includes(c)){q=c;continue;}if(c==='{')d++;if(c==='}'&&!--d)return source.slice(start,i+1);}throw Error(name)}
const records=[];
function record(name,fn){try{fn();records.push({name,status:'PASS'});}catch(e){records.push({name,status:'FAIL',error:String(e.stack||e)});}}
record('Coded Notes: 3 compras + 2 devoluções com ordem, cartas conservadas',()=>{
  let choices=[],calls=0;
  const owner={id:'invisible',hp:12,pos:0,hand:[{name:'Old',val:2}],deck:[{name:'A',val:1},{name:'B',val:2},{name:'C',val:3},{name:'D',val:4}],discard:[]};
  const ctx={postCombatQueue:[],brm3FogAt:()=>false,drawCard:o=>{if(!o.deck.length)return false;o.hand.push(o.deck.pop());return true;},updateArenaUI:()=>{},v59Choose:(opts,p,t,cb)=>{choices.push(t);cb(opts[0]);}};vm.createContext(ctx);vm.runInContext(extract('brm3AfterCombatCard'),ctx);
  const state={tempTarget:{obj:{pos:1}},tempAttacker:{obj:{pos:0}},owner,enemyOwner:{hand:[]},attackerWonCombat:false,defenderWonCombat:false};const todo=[];
  ctx.brm3AfterCombatCard({name:'Coded Notes'},state,owner,1,true,todo);assert.equal(todo.length,1);todo[0](()=>calls++);
  assert.equal(calls,1);assert.equal(owner.hand.length,2);assert.equal(owner.deck.length,3);assert.equal(choices.length,2);assert.equal(owner.deck.at(-1).name,'D');
});
record('The Game is Afoot: movimento pós-combate já previsto no fluxo genérico (sem duplicação)',()=>{
  const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync('dados.js','utf8')+';globalThis.data=HEROES_DATA;',ctx);
  const card=ctx.data.find(h=>h.id==='sherlock').cards.find(c=>c.name==='The Game is Afoot');
  assert.equal(card.pushSelf,3);assert(source.includes('postCombatQueue.push({ unit: state.tempAttacker, dist: aCard.pushSelf'));
  assert(!source.includes("if(card.name==='The Game is Afoot' && cardOwner"));
});
record('Confirm Suspicion: IA não lê a mão oculta para prever valor',()=>{
  const snippet=source.slice(source.indexOf("if(owner.id==='sherlock' && card.name==='Confirm Suspicion')"),source.indexOf("if(owner.id==='jekyll' && card.name==='Calming Research')"));
  assert(snippet.includes('score:1}));'));assert(!snippet.includes('score:foe.hand.some'));
});
record('Deduce Strategy: escolha da defesa executada antes do combate',()=>{
  const atk={name:'Service Revolver',val:5,boost:1,type:'ATAQUE'},def={name:'Deduce Strategy',val:3,boost:1,type:'VERSATIL'};
  let calls=0,resolved=null;
  const ctx={activePlayer:1,fighter1:{id:'dracula',hand:[]},fighter2:{id:'sherlock',hand:[]},v59Choose:(opts,p,title,cb)=>{calls++;assert.equal(p,2);cb(opts[0]);},executeCombatCalculation:(a,d)=>{resolved={a,d}},pendingAttackCard:atk};vm.createContext(ctx);vm.runInContext(extract('checkAttackBoostPhase'),ctx);
  ctx.checkAttackBoostPhase(atk,def);assert.equal(calls,1);assert.equal(def.brm3DeduceChoice,true);assert(resolved);assert.equal(resolved.a,atk);
});
record('Deduce Strategy: jogador pode recusar substituição',()=>{
  const atk={name:'Deduce Strategy',val:3,boost:1,type:'VERSATIL'},def={name:'Other',val:2,boost:4,type:'DEFESA'};
  let chosen=false;const ctx={activePlayer:1,fighter1:{id:'sherlock',hand:[]},fighter2:{id:'medusa'},v59Choose:(opts,p,t,cb)=>{chosen=true;cb(opts.find(o=>!o.apply));},executeCombatCalculation:()=>{}};vm.createContext(ctx);vm.runInContext(extract('checkAttackBoostPhase'),ctx);
  ctx.checkAttackBoostPhase(atk,def);assert(chosen);assert.equal(atk.brm3DeduceChoice,false);
});
record('Deduce Strategy: cálculo usa BOOST sem modificar valor impresso',()=>{
  const ctx={activePlayer:1,fighter1:{id:'medusa',deck:[],discard:[],hand:[]},fighter2:{id:'sherlock',deck:[],discard:[],hand:[]},tempAttacker:{obj:{pos:0,startTurnPos:0},isHero:true},tempTarget:{obj:{pos:1,startTurnPos:1},isHero:true},pendingArthurBoostCard:null,
    isCardValidForDefense:()=>true,aliceSizeCombatBonus:()=>0,brmCombatWinner:d=>d>0?'attacker':'defender',countVoyages:()=>0,updateArenaUI:()=>{},playCombatReveal:s=>ctx.result=s,window:{BRMatchedFX:{}}};
  vm.createContext(ctx);vm.runInContext(extract('executeCombatCalculation'),ctx);
  const atk={name:'Service Revolver',val:5,boost:1},def={name:'Deduce Strategy',val:3,boost:1,type:'VERSATIL',brm3DeduceChoice:true};ctx.executeCombatCalculation(atk,def);
  assert.equal(ctx.result.atkPower,1);assert.equal(ctx.result.netDamage,0);assert.equal(atk.val,5);
});
record('Mistform: escolha casa livre + ação adicional no motor de esquemas',()=>{
  const owner={id:'dracula',name:'Drácula',pos:0,hp:10,maxHp:13,hand:[{name:'Mistform',type:'ESQUEMA',who:'HERO'}],discard:[],deck:[],brm3key:'dracula'};
  let resumed=0;
  const ctx={fighter1:owner,fighter2:{id:'medusa',hp:16,pos:3,sidekicks:[]},activePlayer:1,currentGameMode:'multi',actionsLeft:2,interactionState:'IDLE',isGameOver:false,
   isProcessingTurn:false,turnTransitionTimer:null,postCombatQueue:[],BOARD_NODES:Array.from({length:5},(_,id)=>({id})),
   localHandLocked:()=>false,clearTimeout:()=>{},hideCardPreview:()=>{},brm3CardFormAllowed:()=>true,getAllMyFighters:()=>[{obj:owner,isHero:true}],validarCartaJogada:()=>true,
   playSoundEffect:()=>{},addBattleLog:()=>{},isNodeOccupied:id=>id===3,v59Choose:(o,p,t,cb)=>{assert.equal(p,1);assert(!o.some(x=>x.pos===3));cb(o.find(x=>x.pos===4));},brmRobinResumeScheme:()=>resumed++};
  vm.createContext(ctx);vm.runInContext(extract('playCardAction'),ctx);ctx.playCardAction(0);
  assert.equal(owner.pos,4);assert.equal(ctx.actionsLeft,2);assert.equal(owner.discard.length,1);assert.equal(resumed,1);
});
record('Surprise Attack: cancela defesa e move somente névoa sob o Invisível',()=>{
  const owner={id:'invisible',hp:15,pos:2,fogNodes:[0,2,4]},other={id:'dracula',pos:6,hand:[],discard:[],deck:[]};
  const ctx={postCombatQueue:[],BOARD_NODES:Array.from({length:8},(_,id)=>({id})),calcDistance:(a,b)=>Math.abs(a-b),
    isNodeOccupied:()=>false,addBattleLog:()=>{},updateArenaUI:()=>{},v59Choose:(o,p,t,cb)=>{assert(o.length);assert(o.every(x=>x.index===1));cb(o.find(x=>x.to===7)||o[0]);}};
  vm.createContext(ctx);for(const name of ['brm3FogAt','brm3MoveFog','brm3AfterCombatCard'])vm.runInContext(extract(name),ctx);
  const state={tempAttacker:{obj:owner},tempTarget:{obj:other},attackerWonCombat:true};const queue=[];
  ctx.brm3AfterCombatCard({name:'Surprise Attack'},state,owner,1,true,queue);assert.equal(queue.length,1);let completed=0;queue[0](()=>completed++);
  assert.equal(completed,1);assert.notEqual(owner.fogNodes[1],2);assert.equal(owner.fogNodes[0],0);assert.equal(owner.fogNodes[2],4);
  assert(source.includes("card.name==='Surprise Attack' && owner.id==='invisible'"));
});
record('Coded Notes: compra não ocorre duas vezes no processamento pós-combate',()=>{
  assert(source.includes("!['Scientific Method','Coded Notes'].includes(dCard.name)"));
});
let failed=records.filter(x=>x.status==='FAIL');fs.writeFileSync('RESULTADOS_VALIDACAO_06.json',JSON.stringify({suite:'motor real: testes dirigidos',records,passed:records.length-failed.length,failed:failed.length},null,2));
for(const r of records)console.log(r.status,r.name,r.error||'');if(failed.length)process.exitCode=1;
