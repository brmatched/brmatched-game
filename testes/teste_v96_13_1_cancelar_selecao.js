"use strict";
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const match=code.match(/function cancelAttackSelection\(\) \{[\s\S]*?\n\}\n\n\/\/ Esc/);
assert.ok(match,'função de cancelamento não encontrada');
assert.match(html,/id="btn-cancel-attack-select"/);
assert.match(html,/onclick="cancelAttackSelection\(\)"/);
assert.match(css,/#arena-screen #btn-cancel-attack-select\[hidden\]/);
function harness(stage,changes={}){
 let events=[],ctx={interactionState:stage,isGameOver:false,currentGameMode:'multi',activePlayer:1,
 tempAttackCardIdx:2,tempAttacker:{name:'Merlin'},tempTarget:{name:'Medusa'},pendingAttackCard:null,pendingArthurBoostCard:null,
 localHandLocked:()=>false,hideCardPreview:()=>events.push('hide'),playSoundEffect:()=>events.push('sound'),setBannerLog:()=>events.push('banner'),updateArenaUI:()=>events.push('ui'),...changes};
 vm.createContext(ctx);vm.runInContext(match[0].replace(/\n\n\/\/ Esc$/,''),ctx);return {ctx,events};
}
for(const stage of ['ATTACK_SELECT_ATTACKER','ATTACK_SELECT_TARGET','ARTHUR_PRE_BOOST_SELECT']){
 const {ctx,events}=harness(stage);assert.equal(ctx.cancelAttackSelection(),true);assert.equal(ctx.interactionState,'IDLE');assert.equal(ctx.tempAttackCardIdx,-1);assert.equal(ctx.tempAttacker,null);assert.equal(ctx.tempTarget,null);assert.deepEqual(events,['hide','sound','banner','ui']);
}
for(const [stage,changes] of [['DEFEND_SELECT_CARD',{}],['IDLE',{}],['ATTACK_SELECT_TARGET',{pendingAttackCard:{}}],['ARTHUR_PRE_BOOST_SELECT',{pendingArthurBoostCard:{}}],['ATTACK_SELECT_TARGET',{currentGameMode:'solo',activePlayer:2}],['ATTACK_SELECT_TARGET',{localHandLocked:()=>true}]]){
 const {ctx,events}=harness(stage,changes);assert.equal(ctx.cancelAttackSelection(),false);assert.equal(ctx.interactionState,stage);assert.deepEqual(events,[]);
}
console.log('V96.13.1: cancelamento antes da confirmação preserva a carta e não altera ações.');
