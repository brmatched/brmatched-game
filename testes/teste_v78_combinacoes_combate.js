'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,command,view,recordTurnStart}=require('../server/match');
const effects=require('../server/effects_v70');
const choices=require('../server/choices_v71');
const card=(hero,name,tag='')=>{const c=HERO[hero].cards.find(c=>c.name===name);assert(c,`Carta não encontrada: ${hero}/${name}`);return {...c,uid:`v78-${hero}-${name}-${tag}`};};
const game=(a,b)=>{const m=makeMatch({hero:a},{hero:b});m.phase='ACTIVE';m.players[0].units[0].pos=0;m.players[1].units[0].pos=1;recordTurnStart(m);return m;};
const attack=(m,ac,dc=null)=>{m.players[0].hand=[ac];m.players[1].hand=dc?[dc]:[];command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});command(m,2,'DEFEND',{cardId:dc?.uid??null});};
const t=(name,fn)=>{fn();console.log('OK V78:',name);};

t('Momentous Shift no ataque mantém reforço concedido pela passiva de Arthur',()=>{
 const m=game('arthur','medusa'),p=m.players[0];
 p.units[0].pos=4; // mudou de casa desde o início do turno
 const ms=card('arthur','Momentous Shift');const b=card('arthur','Feint','boost');
 p.hand=[ms,b];m.players[1].hand=[];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:ms.uid});
 assert.equal(m.pending.stage,'PRE_BOOST');
 command(m,1,'ATTACK_BOOST',{cardId:b.uid});
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.players[1].units[0].hp,10); // 16 - (5+1): Feint de Arthur BOOST 1
});

t('Momentous Shift em defesa mantém reforço numérico (ordem matemática)',()=>{
 const m=game('medusa','arthur');m.players[1].units[0].pos=4;
 const def=card('arthur','Momentous Shift');
 const result=effects.resolve(m,m.players[0],m.players[1],m.players[0].units[0],m.players[1].units[0],card('medusa','Snipe'),def,0,2);
 assert.equal(result.def,7);
});

t('Finta em defesa cancela Momentous Shift mas não o reforço da carta',()=>{
 const m=game('arthur','medusa');m.players[0].units[0].pos=4;
 const r=effects.resolve(m,m.players[0],m.players[1],m.players[0].units[0],m.players[1].units[0],card('arthur','Momentous Shift'),card('medusa','Feint'),2,0);
 assert.equal(r.atk,3); // Feint cancela alteração e reforço da habilidade do Arthur
 assert.equal(r.canceledAttack,true);
});

t('Finta de ataque cancela todos os efeitos especiais do defensor',()=>{
 const m=game('medusa','arthur');const d=m.players[1].units[0];
 const r=effects.resolve(m,m.players[0],m.players[1],m.players[0].units[0],d,card('medusa','Feint'),card('arthur','Regroup'));
 choices.postCombat(m,m.players[0],m.players[1],m.players[0].units[0],d,card('medusa','Feint'),card('arthur','Regroup'),r);
 assert.equal(m.pendingChoice,null);
});

t('Noble Sacrifice, reforço Arthur, mais dois reforços e sigilo até defesa',()=>{
 const m=game('arthur','medusa');const p=m.players[0];p.hand=[card('arthur','Noble Sacrifice'),card('arthur','Feint','b1'),card('arthur','Excalibur!','b2')];m.players[1].hand=[];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:p.hand[0].uid});
 assert.equal(m.pending.stage,'PRE_BOOST');
 command(m,1,'ATTACK_BOOST',{cardId:p.hand[0].uid});
 const before=view(m,2);assert.equal(before.pending.revealedAttack,undefined);assert.equal(before.players[0].handCount,1);assert.equal(before.hand.length,0);
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pending.boostSteps.length,1);
 command(m,1,'ATTACK_BOOST',{cardId:p.hand[0].uid});
 assert.equal(m.pending,null);assert.equal(p.hand.length,0);
});

t('Finta do defensor cancela Segundo Golpe, mas não altera o ataque impresso',()=>{
 const m=game('medusa','arthur'),p=m.players[0];p.hand=[card('medusa','Second Shot'),card('medusa','Feint','boost')];m.players[1].hand=[card('arthur','Feint')];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:p.hand[0].uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});command(m,2,'DEFEND',{cardId:m.players[1].hand[0].uid});
 assert.equal(m.pending,null);assert.equal(p.hand.length,1);
});

t('Regroup do defensor compra duas cartas quando vence a defesa',()=>{
 const m=game('medusa','arthur'),p=m.players[1];p.deck=[card('arthur','Feint','draw1'),card('arthur','Feint','draw2')];
 const before=p.hand.length;
 attack(m,card('medusa','Regroup'),card('arthur','Regroup'));
 assert.equal(p.hand.length,2);assert.equal(p.deck.length,0);
});

t('Efeito pós-combate de descarte pertence ao oponente e não expõe sua mão',()=>{
 const m=game('medusa','arthur');
 m.players[0].units[0].pos=4;
 const harpy={id:'sidekick-1',name:'Harpia',hp:1,maxHp:1,pos:0,hero:false,range:2};m.players[0].units.push(harpy);
 const ac=card('medusa','Clutching Claws');const privateCard=card('arthur','Excalibur!');
 m.players[0].hand=[ac];m.players[1].hand=[privateCard];
 command(m,1,'ATTACK',{unitId:'sidekick-1',targetId:'hero',cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pendingChoice.kind,'DISCARD');assert.equal(m.pendingChoice.seat,2);
 assert.equal(view(m,1).choice.waiting,true);assert.equal(view(m,1).choice.options,undefined);
 assert.equal(view(m,2).choice.options[0].id,privateCard.uid);
 assert.throws(()=>command(m,1,'MAKE_CHOICE',{optionId:privateCard.uid}),/outro jogador/);
 command(m,2,'MAKE_CHOICE',{optionId:privateCard.uid});
 assert.equal(m.players[1].hand.length,0);
});

t('Fila de duas escolhas: defesa antes do ataque, depois volta ao turno',()=>{
 const m=game('medusa','medusa');
 const first=card('medusa','Clutching Claws');
 const other=card('medusa','Clutching Claws','def');
 const victim=m.players[1];victim.hand=[card('medusa','Feint','discard')];
 // Simula pós-combate com dois descartes; nunca ultrapassa a escolha pendente.
 choices.discard(m,2,1,other.name);choices.discard(m,1,2,first.name);choices.next(m);
 assert.equal(m.pendingChoice.seat,1);
 assert.throws(()=>command(m,2,'END_TURN'),/Aguardando escolha/);
 const a=m.pendingChoice.options[0].id;command(m,1,'MAKE_CHOICE',{optionId:a});
 assert.equal(m.pendingChoice.seat,2);
 command(m,2,'MAKE_CHOICE',{optionId:m.pendingChoice.options[0].id});
 assert.equal(m.pendingChoice,null);
});

t('Eliminação por efeito especial finaliza o combate e impede novas ações',()=>{
 const m=game('arthur','medusa');const foe=m.players[1].units[0];foe.hp=1;
 const ac=card('arthur','Excalibur!');attack(m,ac);
 assert.equal(m.phase,'FINISHED');assert.equal(m.winner,1);
 assert.throws(()=>command(m,1,'MANEUVER'),/encerrada/);
});

console.log('V78: 10 cenários de combate e filas aprovados.');
