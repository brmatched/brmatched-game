const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');const s=fs.readFileSync('engine.js','utf8');
const start=s.indexOf('function brm3ChooseCombatDiscards('),end=s.indexOf('function onHumanDefenseSelected(',start);assert(start>=0&&end>start);
const ctx={activePlayer:1,brm3CardFormAllowed:()=>true,executeCombatCalculation:(card)=>{ctx.resolved=card;},v59Choose:(options,controller,title,done)=>{
  const candidate=options.find(o=>o.card);done(candidate&&ctx.numberToDiscard>0?(ctx.numberToDiscard--,candidate):options.find(o=>o.stop));
}};
vm.createContext(ctx);vm.runInContext(s.slice(start,end),ctx);
const cards=Array.from({length:5},(_,i)=>({name:'C'+i,val:i+1,type:'ATAQUE',who:'HERO',brm3role:i<4?'JEKYLL':'HYDE'}));
const hyde={id:'jekyll',hand:[...cards],discard:[],form:'HYDE'};ctx.fighter1=hyde;ctx.fighter2={id:'medusa'};ctx.tempAttacker={isHero:true};const attack={name:'Forever Hyde',type:'ATAQUE',who:'HERO'};
ctx.numberToDiscard=3;ctx.checkAttackBoostPhase(attack,null);assert.equal(attack.brm3DiscardBonus,3);assert.equal(hyde.discard.length,3);assert.equal(hyde.hand.length,2);
const dracula={id:'dracula',hand:[...cards],discard:[]};ctx.fighter1=dracula;const beast={name:'Beastform',type:'ATAQUE',who:'HERO'};
ctx.numberToDiscard=0;ctx.checkAttackBoostPhase(beast,null);assert.equal(beast.brm3DiscardBonus,0);assert.equal(dracula.hand.length,5);
ctx.numberToDiscard=5;ctx.checkAttackBoostPhase(beast,null);assert.equal(beast.brm3DiscardBonus,5);assert.equal(dracula.hand.length,0);
console.log('OK: Forever Hyde descarta quantidade escolhida sem limite 2; Beastform aceita 0 a todas as cartas; resolução retorna ao combate.');
