'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,command,view,recordTurnStart}=require('../server/match');
function ca(hero,name){const v=HERO[hero].cards.find(c=>c.name===name);assert(v,`${hero}:${name}`);return {...v,uid:`v72-${hero}-${name}`};}
function game(a,b){const m=makeMatch({hero:a},{hero:b});m.phase='ACTIVE';m.players[0].units[0].pos=0;m.players[1].units[0].pos=1;recordTurnStart(m);return m;}
function check(name,f){f();console.log('OK V72',name);}
check('Snicker-Snack: o atacante escolhe carta adversária após vencer; vítima não vê as opções',()=>{
 const m=game('alice','arthur');const c=ca('alice','Snicker-Snack');const privateCard=ca('arthur','Excalibur!');
 m.players[0].hand=[c];m.players[1].hand=[privateCard];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:c.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pendingChoice?.kind,'INSPECT_DISCARD');
 assert.equal(m.pendingChoice?.seat,1);
 assert.equal(view(m,2).choice.waiting,true);
 assert(view(m,1).choice.options.some(o=>o.id===privateCard.uid));
 assert.throws(()=>command(m,2,'MAKE_CHOICE',{optionId:privateCard.uid}),/outro jogador/);
 command(m,1,'MAKE_CHOICE',{optionId:privateCard.uid});
 assert.equal(m.players[1].hand.length,0);assert.equal(m.players[1].discard.at(-1).name,'Excalibur!');
});
check('Looking Glass: escolhe 2 opções distintas e pode posicionar Alice',()=>{
 const m=game('arthur','alice');const c=ca('alice','Looking Glass');m.players[1].hand=[c];
 const alice=m.players[1].units[0];alice.hp=6;
 m.players[0].hand=[ca('arthur','Swift Strike')];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:m.players[0].hand[0].uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 command(m,2,'DEFEND',{cardId:c.uid});
 assert.equal(m.pendingChoice.kind,'LOOKING_OPTION');
 command(m,2,'MAKE_CHOICE',{optionId:'HEAL'});
 assert.equal(m.pendingChoice.kind,'LOOKING_OPTION');
 assert(!view(m,2).choice.options.some(o=>o.id==='HEAL'));
 command(m,2,'MAKE_CHOICE',{optionId:'TELEPORT'});
 assert.equal(m.pendingChoice.kind,'TELEPORT');
 assert.throws(()=>command(m,2,'MAKE_CHOICE',{optionId:'0'}),/indisponível/);
 command(m,2,'MAKE_CHOICE',{optionId:'3'});
 assert.equal(alice.pos,3);assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
});
check('Prophecy: esconde 4 cartas, escolhe 2, devolve 2 ao topo na ordem selecionada',()=>{
 const m=game('arthur','alice');const c=ca('arthur','Prophecy');const p=m.players[0];
 const four=['Excalibur!','Swift Strike','Feint','Regroup'].map(x=>ca('arthur',x));
 p.hand=[c];p.deck=[...four];p.units.push({id:'sidekick-1',name:'Merlin',hero:false,pos:5,hp:7,maxHp:7,range:2});
 command(m,1,'SCHEME',{unitId:'sidekick-1',cardId:c.uid});
 assert.equal(m.pendingChoice.kind,'PROPHECY_KEEP');
 assert.equal(view(m,2).choice.waiting,true);
 command(m,1,'MAKE_CHOICE',{optionId:four[0].uid});
 assert.equal(m.pendingChoice.kind,'PROPHECY_KEEP');
 command(m,1,'MAKE_CHOICE',{optionId:four[1].uid});
 assert.equal(m.pendingChoice.kind,'PROPHECY_ORDER');
 command(m,1,'MAKE_CHOICE',{optionId:four[2].uid});
 assert.equal(p.deck.at(-1).uid,four[2].uid);
 assert.equal(p.deck.at(-2).uid,four[3].uid);
 assert.equal(p.hand.length,2);assert.equal(m.pendingChoice,null);
});
check('Lady of the Lake: busca Excalibur do baralho com decisão validada no servidor',()=>{
 const m=game('arthur','alice'),p=m.players[0],c=ca('arthur','The Lady of the Lake'),exc=ca('arthur','Excalibur!');
 p.deck=[exc];p.hand=[c];command(m,1,'SCHEME',{unitId:'hero',cardId:c.uid});
 assert.equal(p.hand.at(-1).uid,exc.uid);assert.equal(p.deck.length,0);
});
check('Command the Storms: movimentações individuais de ambos os jogadores; sem controlar cartas privadas',()=>{
 const m=game('arthur','alice'),p=m.players[0],c=ca('arthur','Command the Storms');
 p.hand=[c];p.units.push({id:'sidekick-1',name:'Merlin',hero:false,pos:5,hp:7,maxHp:7,range:2});
 command(m,1,'SCHEME',{unitId:'sidekick-1',cardId:c.uid});
 const ids=[];
 while(m.pendingChoice){const first=m.pendingChoice;ids.push(first.meta.unitId);
  const option=first.options.find(o=>o.id===String(m.players[first.meta.seat-1].units.find(u=>u.id===first.meta.unitId).pos));
  assert(option);command(m,1,'MAKE_CHOICE',{optionId:option.id});
 }
 assert.equal(ids.length,3);assert(ids.includes('sidekick-1'));
});
check('Winged Frenzy habilitado na V74 com escolhas em sequência',()=>{
 const m=game('medusa','alice'),p=m.players[0],c=ca('medusa','Winged Frenzy');p.hand=[c];
 command(m,1,'SCHEME',{unitId:'hero',cardId:c.uid});
 assert.equal(p.hand.length,0);assert.equal(m.actions,1);
 assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
});
