'use strict';
const assert=require('node:assert/strict');
const match=require('../server/match');
const fx=require('../server/effects_v70');
const hero=id=>({hero:id==='arthur'?'reiarthur':id});
function cardOf(id,name){const c=match.HERO[id].cards.find(c=>c.name===name);assert(c,name);return {...c,uid:'test-'+id+'-'+name};}
function state(a,b){
 const m=match.makeMatch(hero(a),hero(b));m.phase='ACTIVE';m.turn=1;m.actions=2;
 const [x,y]=match.RULES.BOARD_EDGES[0];
 m.players[0].units[0].pos=x;m.players[1].units[0].pos=y;
 match.recordTurnStart(m);return m;
}
function fight(m,ac,dc=null,unitId='hero'){
 const a=m.players[0],d=m.players[1];a.hand=[ac];d.hand=dc?[dc]:[];
 match.command(m,1,'ATTACK',{unitId,targetId:'hero',cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') match.command(m,1,'ATTACK_BOOST',{cardId:null});
 const secretView=JSON.stringify(match.view(m,2));
 assert(!secretView.includes(ac.name),'Carta do ataque vazou antes da defesa');
 match.command(m,2,'DEFEND',{cardId:dc?.uid??null});
 return {a,d};
}
const check=(name,fn)=>{fn();console.log('OK',name);};
check('Finta de defesa cancela efeito, mas não o ataque impresso',()=>{
 const m=state('medusa','arthur');const initial=m.players[0].deck.length;
 fight(m,cardOf('medusa','Snipe'),cardOf('arthur','Feint'));
 assert.equal(m.players[1].units[0].hp,17);assert.equal(m.players[0].deck.length,initial);
});
check('Finta de ataque cancela efeito de defesa',()=>{
 const m=state('arthur','medusa');const initial=m.players[1].deck.length;
 fight(m,cardOf('arthur','Feint'),cardOf('medusa','Snipe'));
 assert.equal(m.players[1].deck.length,initial);
});
check('Reagrupar compra duas cartas se o ataque vencer',()=>{
 const m=state('medusa','arthur');const d=m.players[0].deck.length;
 fight(m,cardOf('medusa','Regroup'));
 assert.equal(m.players[0].deck.length,d-2);
});
check('Reagrupar de defesa compra uma carta se o ataque vencer',()=>{
 const m=state('arthur','medusa');const d=m.players[1].deck.length;
 fight(m,cardOf('arthur','Excalibur!'),cardOf('medusa','Regroup'));
 assert.equal(m.players[1].deck.length,d-1);
});
check('Bônus de Alice gigante aplica-se apenas à heroína',()=>{
 const m=state('alice','arthur');
 fight(m,cardOf('alice','Momentous Shift'));
 assert.equal(m.players[1].units[0].hp,13); // ataque 3+2
 const n=state('alice','arthur');
 n.players[0].units.push({id:'sidekick-1',name:'Coelho Raivoso',hp:8,maxHp:8,pos:n.players[0].units[0].pos,range:1,hero:false});
 // O ajudante não ganha bônus de tamanho.
 n.players[0].units[0].pos=-1;
 fight(n,cardOf('alice','Momentous Shift'),null,'sidekick-1');
 assert.equal(n.players[1].units[0].hp,15);
});
check('Claws That Catch ganha dois de valor contra herói',()=>{
 const m=state('alice','arthur'),p=m.players[0];
 p.units.push({id:'sidekick-1',name:'Coelho',hp:8,maxHp:8,pos:p.units[0].pos,range:1,hero:false});
 p.units[0].pos=-1;
 fight(m,cardOf('alice','Claws That Catch'),null,'sidekick-1');
 assert.equal(m.players[1].units[0].hp,13);
});
check('Gaze of Stone causa dano extra após vencer',()=>{
 const m=state('medusa','arthur');
 fight(m,cardOf('medusa','Gaze of Stone'));
 assert.equal(m.players[1].units[0].hp,8);
});
check('Grail restaura PV para oito quando herói sobrevive com até quatro',()=>{
 const m=state('arthur','arthur');m.players[1].units[0].hp=7;
 fight(m,cardOf('arthur','Excalibur!'),cardOf('arthur','The Holy Grail'));
 assert.equal(m.players[1].units[0].hp,8);
});
check('Momentous Shift usa valor 5 quando combatente mudou de espaço no turno',()=>{
 const m=state('arthur','medusa'),u=m.players[0].units[0];
 const p=m.players[1].units[0].pos;
 const alternative=match.RULES.BOARD_EDGES.find(([a,b])=>a!==u.pos&&b!==u.pos&&(match.adjacent(a,p)||match.adjacent(b,p)));
 assert(alternative);
 const changed=[...alternative].find(n=>n!==u.pos&&match.adjacent(n,p));
 assert(Number.isInteger(changed));u.pos=changed;
 fight(m,cardOf('arthur','Momentous Shift'));
 assert.equal(m.players[1].units[0].hp,11);
});
check('Drink Me compra duas cartas e alterna Alice',()=>{
 const m=state('alice','arthur'),p=m.players[0],start=p.deck.length;
 p.hand=[cardOf('alice','Drink Me')];
 match.command(m,1,'SCHEME',{unitId:'hero',cardId:p.hand[0].uid});
 assert.equal(p.size,'SMALL');assert.equal(p.deck.length,start-2);assert.equal(m.actions,1);
});
check('Clutching Claws passa a exigir descarte escolhido pelo defensor na V71',()=>{
 const m=state('medusa','arthur'),p=m.players[0],d=m.players[1];p.hand=[cardOf('medusa','Clutching Claws')];
 d.hand=[cardOf('arthur','Feint'),cardOf('arthur','Regroup')];
 p.units.push({id:'sidekick-1',name:'Harpia',hp:1,maxHp:1,pos:p.units[0].pos,range:1,hero:false});p.units[0].pos=-1;
 match.command(m,1,'ATTACK',{unitId:'sidekick-1',targetId:'hero',cardId:p.hand[0].uid});if(m.pending?.stage==='PRE_BOOST') match.command(m,1,'ATTACK_BOOST',{cardId:null});
 match.command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pendingChoice.kind,'DISCARD');assert.equal(m.pendingChoice.seat,2);
 assert.throws(()=>match.command(m,1,'MAKE_CHOICE',{optionId:d.hand[0].uid}),/outro jogador/);
 match.command(m,2,'MAKE_CHOICE',{optionId:d.hand[0].uid});
 assert.equal(d.hand.length,1);assert.equal(m.pendingChoice,null);
});
check('Apenas o defensor autorizado pode defender e valores de carta privada não vazam',()=>{
 const m=state('arthur','medusa');const a=m.players[0];a.hand=[cardOf('arthur','Excalibur!')];
 match.command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:a.hand[0].uid});if(m.pending?.stage==='PRE_BOOST') match.command(m,1,'ATTACK_BOOST',{cardId:null});
 assert.throws(()=>match.command(m,1,'DEFEND',{cardId:null}),/Somente o defensor/);
 assert(!JSON.stringify(match.view(m,2)).includes('Excalibur!'));
});
check('Sinbad recebe +1 por Viagem anterior no descarte, sem contar a carta atual',()=>{
 const m=state('sinbad','arthur'),p=m.players[0];
 p.discard.push(cardOf('sinbad','Voyage Home'));
 fight(m,cardOf('sinbad','Voyage to the City of the King of Serendib'));
 assert.equal(m.players[1].units[0].hp,15);
});
check('Riches Beyond Compare compra três cartas via esquema seguro',()=>{
 const m=state('sinbad','arthur'),p=m.players[0],before=p.deck.length;
 p.hand=[cardOf('sinbad','Riches Beyond Compare')];
 match.command(m,1,'SCHEME',{unitId:'hero',cardId:p.hand[0].uid});
 assert.equal(p.deck.length,before-3);assert.equal(m.actions,1);
});
check('Segundo Golpe só oferece reforço após defesa e revelação das duas cartas',()=>{
 const m=state('medusa','arthur'),a=m.players[0],d=m.players[1];
 const shot=cardOf('medusa','Second Shot'),boost=cardOf('medusa','Snipe'),defense=cardOf('arthur','Feint');
 a.hand=[shot,boost];d.hand=[];
 match.command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:shot.uid});if(m.pending?.stage==='PRE_BOOST') match.command(m,1,'ATTACK_BOOST',{cardId:null});
 assert(!JSON.stringify(match.view(m,2)).includes('Second Shot'));
 match.command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pending.stage,'BOOST');
 assert.equal(match.view(m,2).pending.revealedAttack.name,'Second Shot');
 assert.throws(()=>match.command(m,2,'ATTACK_BOOST',{cardId:null}),/Somente o atacante/);
 match.command(m,1,'ATTACK_BOOST',{cardId:boost.uid});
 assert.equal(d.units[0].hp,14); // 3 + reforço 1
 assert.equal(a.hand.length,0);
 assert.equal(m.pending,null);
});
check('Finta bloqueia o reforço do Segundo Golpe',()=>{
 const m=state('medusa','arthur'),a=m.players[0],d=m.players[1];
 const shot=cardOf('medusa','Second Shot'),extraCard=cardOf('medusa','Snipe'),feint=cardOf('arthur','Feint');
 a.hand=[shot,extraCard];d.hand=[feint];
 match.command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:shot.uid});if(m.pending?.stage==='PRE_BOOST') match.command(m,1,'ATTACK_BOOST',{cardId:null});
 match.command(m,2,'DEFEND',{cardId:feint.uid});
 assert.equal(m.pending,null);assert.equal(d.units[0].hp,17);assert.equal(a.hand.length,1);
});
check('Alice escolhe tamanho antes de finalizar a preparação',()=>{
 const m=match.makeMatch(hero('alice'),hero('arthur'));
 match.command(m,1,'SET_ALICE_SIZE',{size:'SMALL'});
 assert.equal(m.players[0].size,'SMALL');
 assert.throws(()=>match.command(m,2,'SET_ALICE_SIZE',{size:'SMALL'}),/Somente Alice/);
 assert.throws(()=>match.command(m,1,'SET_ALICE_SIZE',{size:'INVALID'}),/Tamanho inválido/);
});
console.log('V70 — 17 grupos de efeitos e segurança aprovados.');
