'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,command,view,recordTurnStart}=require('../server/match');
const c=(hero,name,uid)=>({...HERO[hero].cards.find(c=>c.name===name),uid:uid||hero+':'+name});
function game(a,b){const m=makeMatch({hero:a},{hero:b});m.phase='ACTIVE';m.players[0].units[0].pos=0;m.players[1].units[0].pos=1;recordTurnStart(m);return m;}
const log=(name,fn)=>{fn();console.log('V74 OK:',name);};
log('Noble Sacrifice é ATAQUE e não pode ser utilizada na defesa',()=>{
 const m=game('medusa','arthur');m.players[0].hand=[c('medusa','Snipe')];
 const d=m.players[1];d.hand=[c('arthur','Noble Sacrifice'),c('arthur','Excalibur!')];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:m.players[0].hand[0].uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 assert.throws(()=>command(m,2,'DEFEND',{cardId:d.hand[0].uid}),/Carta não pode defender/);
 assert.equal(m.pending.stage,'DEFEND');
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pending,null);
});
log('Arthur: habilidade passiva apenas nos ataques do Rei Arthur',()=>{
 const m=game('arthur','medusa'),p=m.players[0];
 p.hand=[c('arthur','Swift Strike'),c('arthur','Feint')];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:p.hand[0].uid});
 assert.equal(m.pending.stage,'PRE_BOOST');
 command(m,1,'ATTACK_BOOST',{cardId:p.hand[0].uid});
 assert.equal(m.pending.stage,'DEFEND');
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.players[1].units[0].hp,12); // 16 - (3 + Feint de Arthur com BOOST 1)
});
log('Arthur com Noble Sacrifice permite dois reforços consecutivos',()=>{
 const m=game('arthur','medusa'),p=m.players[0];
 p.hand=[c('arthur','Noble Sacrifice'),c('arthur','Feint'),c('arthur','Excalibur!')];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:p.hand[0].uid});
 assert.equal(m.pending.stage,'PRE_BOOST');
 command(m,1,'ATTACK_BOOST',{cardId:p.hand[0].uid});
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pending.boostSteps.length,1);
 command(m,1,'ATTACK_BOOST',{cardId:p.hand[0].uid});
 assert.equal(m.pending,null);assert.equal(m.players[1].units[0].hp,10); // Noble 2 + Feint B1 + Excalibur B3
});
log('Medusa: passiva no início do turno aguarda decisão do dono',()=>{
 const m=game('arthur','medusa'),p=m.players[1],other=m.players[0];
 const medusa=p.units[0],arthur=other.units[0];
 // força duas casas compartilhando uma cor
 const choice=Array.from({length:m.nodeCount},(_,i)=>i).find(i=>i!==medusa.pos&&m.zone(medusa.pos,i));
 assert(Number.isInteger(choice));arthur.pos=choice;
 m.actions=0;command(m,1,'END_TURN');
 assert.equal(m.pendingChoice?.kind,'DAMAGE');assert.equal(m.pendingChoice.seat,2);
 assert.equal(view(m,1).choice.waiting,true);
 assert.throws(()=>command(m,1,'MAKE_CHOICE',{optionId:'1:hero'}),/outro jogador/);
 command(m,2,'MAKE_CHOICE',{optionId:'1:hero'});
 assert.equal(arthur.hp,17);
});
log('Winged Frenzy: atravessa inimigo, move cada lutador e retorna Harpia',()=>{
 const m=game('medusa','arthur'),p=m.players[0];
 p.units.push({id:'sidekick-1',name:'Harpias',hp:0,maxHp:1,pos:-1,hero:false,range:1});
 p.hand=[c('medusa','Winged Frenzy')];
 command(m,1,'SCHEME',{unitId:'hero',cardId:p.hand[0].uid});
 assert.equal(m.pendingChoice?.kind,'MOVE_EFFECT');assert(m.pendingChoice.options.some(o=>o.id==='3'));
 assert(!m.pendingChoice.options.some(o=>o.id==='1'));
 command(m,1,'MAKE_CHOICE',{optionId:'3'});
 assert.equal(p.units[0].pos,3);
 assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
 command(m,1,'MAKE_CHOICE',{optionId:'1'});
 assert.equal(m.pendingChoice.kind,'REVIVE_HARPIA');
 const to=m.pendingChoice.options[0]?.id;assert(to!==undefined);
 command(m,1,'MAKE_CHOICE',{optionId:to});
 assert.equal(p.units[1].hp,1);assert.equal(p.units[1].pos,Number(to));
});
log('Finta defensiva anula reforços de Noble Sacrifice no ataque',()=>{
 const m=game('arthur','medusa');m.players[0].hand=[c('arthur','Noble Sacrifice'),c('arthur','Feint')];m.players[1].hand=[c('medusa','Feint')];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:m.players[0].hand[0].uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 command(m,2,'DEFEND',{cardId:m.players[1].hand[0].uid});
 assert.equal(m.pending,null);
 assert.equal(m.players[1].units[0].hp,16); // ATAQUE 2 = DEFESA 2, sem bônus
});
