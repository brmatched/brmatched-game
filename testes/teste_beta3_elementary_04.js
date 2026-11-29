'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('engine.js','utf8');
function extract(name){const start=src.indexOf(`function ${name}(`);assert(start>=0,name);const brace=src.indexOf('{',start);let depth=0,quote=null,escape=false;for(let i=brace;i<src.length;i++){const c=src[i];if(quote){if(escape){escape=false;continue;}if(c==='\\'){escape=true;continue;}if(c===quote)quote=null;continue;}if('"\'`'.includes(c)){quote=c;continue;}if(c==='{')depth++;if(c==='}'&&!--depth)return src.slice(start,i+1);}throw Error(name)}
let optionsSeen=[],log=[],choice=null,shown=null;
const c={
 fighter1:{id:'dracula',discard:[]},fighter2:{id:'sherlock',discard:[]},pendingAttackCard:null,pendingDefenseCard:null,pendingArthurBoostCard:null,
 addBattleLog:x=>log.push(x), v59Choose:(options,controller,title,cb)=>{optionsSeen=options;cb(choice ?? options[4]);},
 activePlayer:1, updateArenaUI:()=>{}, playCombatReveal:s=>{shown=s}, isCardValidForDefense:()=>true,
 aliceSizeCombatBonus:()=>0,countVoyages:()=>0,shareZone:()=>false,
 window:{BRMatchedFX:{}},
};vm.createContext(c);
for(const name of ['brm3ElementaryOptions','brm3ResolveElementaryDefense','executeCombatCalculation','brmCombatWinner'])vm.runInContext(extract(name),c);
const attack={name:'Service Revolver',type:'ATAQUE',who:'SIDEKICK',val:5,boost:3};
c.pendingAttackCard=attack;c.fighter1.discard=[{type:'ATAQUE',val:4},attack,{type:'VERSATIL',val:4}];
let opts=c.brm3ElementaryOptions(c.fighter1);assert.equal(opts.length,11);assert.equal(opts[4].score>opts[5].score,true,'IA não pode ler ataque comprometido');
choice={value:5};const defense={name:'Elementary',type:'DEFESA',who:'HERO',val:3};let resumes=0;
c.brm3ResolveElementaryDefense(defense,c.fighter1,c.fighter2,()=>resumes++);
assert.equal(resumes,1);assert.equal(defense.brm3ElementaryPrediction,5);assert(log[0].includes('virada para cima'));
c.brm3ResolveElementaryDefense(defense,c.fighter1,c.fighter2,()=>resumes++);assert.equal(resumes,2);assert.equal(log.length,2,'não pode abrir escolha duas vezes');
c.tempAttacker={obj:{pos:1,startTurnPos:1},isHero:false};c.tempTarget={obj:{pos:2,startTurnPos:2},isHero:true};
c.executeCombatCalculation(attack,defense);assert(shown);assert.equal(shown.atkPower,0);assert.equal(shown.netDamage,0);assert.equal(shown.atkFeinted,true);assert.equal(shown.defenderWonCombat,true);
const missed={...defense,brm3ElementaryPrediction:4};c.executeCombatCalculation(attack,missed);assert.equal(shown.atkPower,5);assert.equal(shown.netDamage,2);assert.equal(!!shown.atkFeinted,false);
const protectedAttack={...attack,who:'HERO',val:5};c.fighter1.id='sherlock';c.executeCombatCalculation(protectedAttack,defense);assert.equal(shown.atkPower,0);assert.equal(shown.atkFeinted,false,'efeitos imunes a cancelamento não devem ser cancelados');
console.log('OK Elementary: 11 previsões cegas; jogada face para cima; escolha única; acerto, erro, dano e imunidade a cancelamento.');
