'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const code=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
function sourceOf(name){
 const at=code.indexOf(`function ${name}(`);
 assert(at>=0,`Função ${name} ausente`);
 const start=code.indexOf('{',at);let depth=0;
 for(let i=start;i<code.length;i++){
  if(code[i]==='{')depth++;
  else if(code[i]==='}' && !--depth)return code.slice(at,i+1);
 }
 throw new Error('Função não encerrada: '+name);
}
const fighter={name:'Sinbad',move:2,hand:[{name:'Regroup',boost:2}],discard:[]};
const hero={name:'Sinbad',hp:15,pos:1};
const marujo={name:'Marujo',hp:6,pos:2};
const ui={btn:{style:{},disabled:false,textContent:'',title:''}};
const ctxt={
 fighter1:fighter,fighter2:{},interactionState:'MANEUVER_QUEUE',activePlayer:1,
 currentManeuverActor:null,currentManeuverBoostBonus:0,isSelectingBoostCard:false,
 maneuverOptionsCollapsed:false,maneuverFightersQueue:[{obj:hero,owner:fighter},{obj:marujo,owner:fighter}],
 playSoundEffect(){},setBannerLog(){},updateArenaUI(){},addBattleLog(){},localHandLocked(){return false},
 countVoyages(){return 0},document:{getElementById(id){return id==='btn-boost-move'?ui.btn:null}}
};
vm.createContext(ctxt);
vm.runInContext(['activateManeuverBoostMode','applyBoostCardToManeuver','getManeuverMaxDist'].map(sourceOf).join('\n'),ctxt);
assert.match(html,/id="btn-boost-move"[^>]+onclick="activateManeuverBoostMode\(\)"/);
assert.match(code,/interactionState === 'MANEUVER_QUEUE' && currentManeuverBoostBonus === 0 && !isLocked/);
ctxt.activateManeuverBoostMode();
assert.equal(ctxt.isSelectingBoostCard,true,'BOOST deve funcionar sem personagem selecionado');
ctxt.applyBoostCardToManeuver(0);
assert.equal(ctxt.currentManeuverBoostBonus,2,'BOOST utiliza o valor da carta');
assert.equal(fighter.hand.length,0,'Carta gasta sai da mão');
assert.equal(fighter.discard.length,1,'Carta gasta vai para descarte');
assert.equal(ctxt.getManeuverMaxDist({owner:fighter}),4,'Alcance do reforço afeta a manobra');
ctxt.currentManeuverActor={obj:marujo,owner:fighter};
assert.equal(ctxt.getManeuverMaxDist({owner:fighter}),4,'BOOST continua válido para outro combatente');
ctxt.activateManeuverBoostMode();
assert.equal(ctxt.isSelectingBoostCard,false,'Não reforçar duas vezes');
console.log('V97.8.3: BOOST visível desde o início, seleção anterior ao movimento, descarte, bônus comum e antiduplo aprovados.');
