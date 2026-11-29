'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8');
const begin=source.indexOf('function aiScoreManeuverDestination(');
const next=source.indexOf('\nfunction performAiManeuvers(',begin);
assert(begin>=0&&next>begin,'Rotina de avaliação de manobra não encontrada');
const fn=source.slice(begin,next);
const ctx={window:{BRMatchedOptions:{getDifficulty:()=> 'hard'}},
  getCombatantRange:()=>1,calcDistance:(a,b)=>Math.abs(a-b),
  shareZone:()=>false,brmAiLearnBonus:()=>0,Math};
vm.createContext(ctx);
vm.runInContext(fn,ctx);
const mover={obj:{pos:4,hp:4,maxHp:6},isHero:false,owner:{range:1}};
const ai={id:'bigfoot',hp:16,maxHp:16,deck:[1,2,3],hand:[]};
const target={obj:{hp:5,pos:7},isHero:true,owner:{range:1}};
const score=ctx.aiScoreManeuverDestination(mover,6,[target],ai);
assert(Number.isFinite(score),'O escore da manobra deve ser um número finito');
console.log('OK: IA calcula destino de manobra sem ReferenceError (aiDifficulty), incluindo ajudantes.');
