'use strict';
const assert=require('node:assert/strict');
const {makeMatch,command,view,HERO,recordTurnStart,restoreMatch}=require('../server/match');
let serial=0;
const c=(hero,name)=>({...HERO[hero].cards.find(c=>c.name===name),uid:`v86-${++serial}-${name}`});
function game(a='arthur',b='medusa'){
 const m=makeMatch({hero:a},{hero:b});m.phase='ACTIVE';m.turn=1;m.actions=2;
 m.players[0].units[0].pos=0;m.players[1].units[0].pos=1;recordTurnStart(m);return m;
}
function attack(m,c){command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:c.uid});}
function t(label,fn){fn();console.log('V86 OK',label);}
t('Arthur compromete reforço antes da defesa e não vaza carta',()=>{
 const m=game(),p=m.players[0],d=m.players[1];const ac=c('arthur','Excalibur!'),bc=c('arthur','Noble Sacrifice');p.hand=[ac,bc];d.hand=[];
 attack(m,ac);assert.equal(m.pending.stage,'PRE_BOOST');
 assert.throws(()=>command(m,2,'DEFEND',{cardId:null}),{status:409});
 assert.equal(view(m,2).pending.revealedAttack,undefined);
 command(m,1,'ATTACK_BOOST',{cardId:bc.uid});
 assert.equal(m.pending.stage,'DEFEND');assert.equal(p.hand.length,0);
 const hidden=JSON.stringify(view(m,2));
 assert(!hidden.includes('Excalibur!'));assert(!hidden.includes('Noble Sacrifice'));
 const loaded=restoreMatch(JSON.parse(JSON.stringify(m)));
 assert.equal(loaded.pending.preBoostValue,3);
 command(loaded,2,'DEFEND',{cardId:null});
 assert.equal(loaded.pending,null);assert.equal(loaded.players[1].units[0].hp,7); // 16 - (6+3)
 assert.equal(loaded.players[0].discard.length,2);
});
t('defesa Feint anula reforço prévio comprometido, sem devolver carta',()=>{
 const m=game(),ac=c('arthur','Excalibur!'),bc=c('arthur','Noble Sacrifice'),dc=c('medusa','Feint');m.players[0].hand=[ac,bc];m.players[1].hand=[dc];
 attack(m,ac);command(m,1,'ATTACK_BOOST',{cardId:bc.uid});command(m,2,'DEFEND',{cardId:dc.uid});
 assert.equal(m.players[1].units[0].hp,12); // (6-2), boost de 3 anulado
 assert.equal(m.players[0].discard.length,2);
});
t('Noble Sacrifice permite UM reforço durante o combate + passiva antes',()=>{
 const m=game(),a=c('arthur','Noble Sacrifice'),pre=c('arthur','Feint'),during=c('arthur','Excalibur!');
 m.players[0].hand=[a,pre,during];m.players[1].hand=[];
 attack(m,a);assert.equal(m.pending.stage,'PRE_BOOST');command(m,1,'ATTACK_BOOST',{cardId:pre.uid});
 assert.equal(m.pending.stage,'DEFEND');command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pending.stage,'BOOST');assert.equal(m.pending.boostSteps.length,1);
 command(m,1,'ATTACK_BOOST',{cardId:during.uid});
 assert.equal(m.players[1].units[0].hp,10); // 16-(2+1+3)
});
t('Merlin não abre reforço passivo de Arthur',()=>{
 const m=game();m.players[0].units.push({id:'sidekick-1',name:'Merlin',hp:7,maxHp:7,pos:0,range:2,hero:false});m.players[0].units[0].pos=8;
 const ac=c('arthur','Aid the Chosen One');m.players[0].hand=[ac];m.players[1].hand=[];
 command(m,1,'ATTACK',{unitId:'sidekick-1',targetId:'hero',cardId:ac.uid});
 assert.equal(m.pending.stage,'DEFEND');command(m,2,'DEFEND',{cardId:null});assert.equal(m.pending,null);
});
t('Second Shot permite reforço apenas após defesa/revelação',()=>{
 const m=game('medusa','arthur');const ac=c('medusa','Second Shot'),bc=c('medusa','Feint');m.players[0].hand=[ac,bc];m.players[1].hand=[];
 attack(m,ac);assert.equal(m.pending.stage,'DEFEND');
 command(m,2,'DEFEND',{cardId:null});assert.equal(m.pending.stage,'BOOST');
 assert.equal(view(m,2).pending.revealedAttack.name,'Second Shot');
 command(m,1,'ATTACK_BOOST',{cardId:bc.uid});assert.equal(m.pending,null);
});
const local=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','engine.js'),'utf8');
assert.match(local,/const combatBoosts = \[preArthurBoost, boostCardUsed\]/);
assert.match(local,/A passiva de Arthur já foi comprometida antes da defesa/);
console.log('V86: sigilo, persistência, pré-revelação, reforços distintos e cancelamento verificados.');
