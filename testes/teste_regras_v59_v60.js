'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..');
const nodes={};
function el(id){if(!nodes[id]) nodes[id]={id,style:{},classList:{add(){},remove(){}},children:[],replaceChildren(){this.children=[]},appendChild(child){this.children.push(child)},textContent:''};return nodes[id];}
const context={console,Math,Date,setTimeout(){return 1},clearTimeout(){},window:{addEventListener(){},BRMatchedFX:{}},document:{getElementById:el,createElement(){return {className:'',type:'',textContent:'',onclick:null}}},localStorage:{getItem(){return null}}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'engine.js'),'utf8'),context);
const data=vm.runInContext('HEROES_DATA',context);
assert.equal(data.length,4);
const cardTotal=data.reduce((sum,h)=>sum+h.cards.reduce((n,c)=>n+c.count,0),0);
assert.equal(cardTotal,120,'4 baralhos de 30 cartas');
for(const hero of data){
 assert.equal(hero.cards.reduce((n,c)=>n+c.count,0),30,hero.id);
 for(const card of hero.cards){
  assert(card.name && card.img && card.desc,`carta incompleta: ${hero.id} ${card.name}`);
  assert(['ATAQUE','DEFESA','VERSATIL','ESQUEMA'].includes(card.type),card.name);
  assert(['ANY','HERO','SIDEKICK'].includes(card.who),card.name);
 }
}
// Escolha real de um alvo pelo humano.
let chosen=null;
vm.runInContext("currentGameMode='solo'",context);
context.chooseResult = value => chosen=value;
vm.runInContext("v59Choose([{label:'Medusa',id:1},{label:'Harpia',id:2}],1,'Escolha um alvo',chooseResult)",context);
assert.equal(el('v59-choice-options').children.length,2);
assert.equal(chosen,null,'escolha humana não deve ser automática');
el('v59-choice-options').children[1].onclick();
assert.equal(chosen.id,2,'jogador escolhe o segundo alvo');
// IA seleciona a opção mais valiosa sem abrir modal.
chosen=null;
vm.runInContext("v59Choose([{label:'A',score:1},{label:'B',score:20}],2,'IA',chooseResult)",context);
assert.equal(chosen.label,'B');
// A vítima decide qual carta descartar.
const hand=[{name:'Finta',val:2},{name:'Excalibur!',val:6}];
context.victim={name:'Arthur',hand,discard:[]};
context.addBattleLog=()=>{};
context.updateArenaUI=()=>{};
let done=0;
context.done=()=>done++;
vm.runInContext("v59ChooseDiscard(victim,1,'Hiss and Slither',done)",context);
assert.equal(hand.length,2);
el('v59-choice-options').children[0].onclick();
assert.equal(hand.length,1);
assert.equal(hand[0].name,'Excalibur!');
assert.equal(context.victim.discard[0].name,'Finta');
assert.equal(done,1);
// Encadeamento de efeitos sem avançar antes da escolha.
let chain=[];
context.a=()=>chain.push('a');context.b=()=>chain.push('b');context.c=()=>chain.push('fim');
vm.runInContext('v59RunQueuedChoices([next=>{a();next()},next=>{b();next()}],c)',context);
assert.deepEqual(chain,['a','b','fim']);
// Regressões de código: reforço de Arthur mantém índice; efeitos pós-combate existem.
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
assert(engine.includes('if (boostIndex < tempAttackCardIdx) tempAttackCardIdx--;'));
assert(engine.includes('aCard.discardOpponent && state.enemyOwner.hand.length > 0'));
assert(engine.includes('v59AfterCombatChoices.push(done => v59Choose(options, state.tempAttacker.player'));
assert(engine.includes('v59Choose(options, activePlayer, \'Medusa: escolha quem recebe 1 de dano\''));
assert(engine.includes('v59Choose(options, controller, `${card.name}: escolha o alvo`'));
console.log('V59/V60: 120 cartas auditadas estruturalmente; seleção de alvo, descarte, IA, fila de efeitos e reforço de Arthur aprovados.');
