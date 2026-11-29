'use strict';
const assert=require('node:assert/strict');
const m=require('../server/match');
const mk=id=>({hero:id==='arthur'?'reiarthur':id});
const card=(hero,name)=>{const c=m.HERO[hero].cards.find(x=>x.name===name);assert(c);return {...c,uid:`${hero}:${name}`};};
function state(a,b){const x=m.makeMatch(mk(a),mk(b));x.phase='ACTIVE';let [from,to]=m.RULES.BOARD_EDGES[0];x.players[0].units[0].pos=from;x.players[1].units[0].pos=to;m.recordTurnStart(x);return x;}
function attack(x,cardA,cardD=null){x.players[0].hand=[cardA];x.players[1].hand=cardD?[cardD]:x.players[1].hand;
 m.command(x,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:cardA.uid});if(x.pending?.stage==='PRE_BOOST') m.command(x,1,'ATTACK_BOOST',{cardId:null});
 m.command(x,2,'DEFEND',{cardId:cardD?.uid??null});}
const check=(name,fn)=>{fn();console.log('OK',name);};
check('Viagem de Sinbad: descarte ALEATÓRIO, sem escolha do adversário',()=>{
 const x=state('sinbad','arthur'),a=card('sinbad','Voyage to the Creature With Eyes Like Coals of Fire');
 const privateOne=card('arthur','Excalibur!'),privateTwo=card('arthur','Feint');
 x.players[1].hand=[privateOne,privateTwo];attack(x,a);
 assert.equal(x.pendingChoice,null);
 assert.equal(x.players[1].hand.length,1);
 assert.equal(x.players[1].discard.length,1);
 assert([privateOne.name,privateTwo.name].includes(x.players[1].discard[0].name));
 assert.equal(m.view(x,1).choice,null);
});
check('Viagem dos Macacos: dano adicional sempre no adversário envolvido',()=>{
 const x=state('sinbad','arthur');const hp=x.players[1].units[0].hp;
 attack(x,card('sinbad','Voyage to the City of the Man-Eating Apes'));
 assert.equal(x.pendingChoice,null);
 assert.equal(x.players[1].units[0].hp,hp-4); // 2 de combate + 2 APÓS
});
check('Movimento após combate selecionável, alcance por caminhos e ocupação',()=>{
 const x=state('arthur','medusa');attack(x,card('arthur','Swift Strike'));
 assert.equal(x.pendingChoice.kind,'MOVE_EFFECT');
 const opts=m.view(x,1).choice.options;
 assert(opts.length>=2);assert(opts.find(v=>v.id===String(x.players[0].units[0].pos)));
 assert(!opts.find(v=>v.id===String(x.players[1].units[0].pos)));
 assert.throws(()=>m.command(x,1,'MAKE_CHOICE',{optionId:'999'}),/indisponível/);
 const chosen=opts.find(v=>v.id!==String(x.players[0].units[0].pos));
 m.command(x,1,'MAKE_CHOICE',{optionId:chosen.id});
 assert.equal(x.players[0].units[0].pos,Number(chosen.id));
});
check('Esquema A Momentary Glance só aceita alvo na zona da Medusa',()=>{
 const x=state('medusa','arthur');const c=card('medusa','A Momentary Glance');x.players[0].hand=[c];
 m.command(x,1,'SCHEME',{unitId:'hero',cardId:c.uid});
 const valid=m.view(x,1).choice.options;assert(valid.length>0);assert(valid.some(v=>v.id==='1:hero'));
 const hp=x.players[1].units[0].hp;
 m.command(x,1,'MAKE_CHOICE',{optionId:'2:hero'});
 assert.equal(x.players[1].units[0].hp,hp-2);
});
check('Finta de defesa cancela a fila de descarte do atacante',()=>{
 const x=state('sinbad','arthur');const ac=card('sinbad','Voyage to the Creature With Eyes Like Coals of Fire');
 attack(x,ac,card('arthur','Feint'));
 assert.equal(x.pendingChoice,null);
});
check('Eat Me alterna Alice e oferece deslocamento opcional',()=>{
 const x=state('alice','arthur'),c=card('alice','Eat Me');x.players[0].hand=[c];
 m.command(x,1,'SCHEME',{unitId:'hero',cardId:c.uid});
 assert.equal(x.players[0].size,'SMALL');assert.equal(x.pendingChoice.kind,'MOVE_EFFECT');
 m.command(x,1,'MAKE_CHOICE',{optionId:String(x.players[0].units[0].pos)});
 assert.equal(x.pendingChoice,null);
});
check('Snicker-Snack agora é aceito e aguarda escolha segura após combate',()=>{
 const x=state('alice','arthur'),c=card('alice','Snicker-Snack');x.players[0].hand=[c];
 m.command(x,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:c.uid});if(x.pending?.stage==='PRE_BOOST') m.command(x,1,'ATTACK_BOOST',{cardId:null});
 assert.equal(x.pending.stage,'DEFEND');assert.equal(x.actions,1);
});
console.log('V71: sete cenários autoritativos aprovados.');
