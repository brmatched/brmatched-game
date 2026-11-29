'use strict';
const assert = require('node:assert/strict');
const {HERO,makeMatch,recordTurnStart,command} = require('../server/match');
const effects = require('../server/effects_v70');
const choices = require('../server/choices_v71');
const heroes=['medusa','arthur','alice','sinbad'];
let total=0;
function given(hero,name,suffix=''){
 const source=HERO[hero].cards.find(c=>c.name===name);
 assert(source,`Carta não encontrada ${hero}/${name}`);
 return {...source,uid:`paridade-${hero}-${name}-${suffix}-${++total}`};
}
function game(a,b){
 const m=makeMatch({hero:a},{hero:b});m.phase='ACTIVE';
 m.players[0].units[0].pos=0;m.players[1].units[0].pos=1;
 recordTurnStart(m);return m;
}
// Matriz: valores impressos e Finta funcionam em todos os confrontos.
for (const a of heroes) for (const b of heroes){
 const m=game(a,b),ac=given(a,'Feint'),dc=given(b,'Regroup');
 const r=effects.resolve(m,m.players[0],m.players[1],m.players[0].units[0],m.players[1].units[0],ac,dc);
 assert.equal(r.canceledDefense,true);
 assert.equal(r.atk,2+(a==='alice'?2:0));assert.equal(r.def,1);
 assert.equal(r.won,true);
 assert.equal(r.damage,1+(a==='alice'?2:0));
 assert.equal(m.players[1].units[0].hp,HERO[b].hp-(1+(a==='alice'?2:0)));
}
// Bewilderment: no motor local o vencedor depende do dano final, não apenas dos valores.
{
 const m=game('medusa','arthur');
 const merlin={id:'sidekick-1',name:'Merlin',hero:false,hp:7,maxHp:7,pos:1,range:2};
 m.players[1].units.push(merlin);
 const ac=given('medusa','Gaze of Stone');const dc=given('arthur','Bewilderment');
 const r=effects.resolve(m,m.players[0],m.players[1],m.players[0].units[0],merlin,ac,dc);
 assert.equal(r.atk,2);assert.equal(r.damage,0);assert.equal(r.won,false);
 assert.equal(merlin.hp,7);
 choices.postCombat(m,m.players[0],m.players[1],m.players[0].units[0],merlin,ac,dc,r);
 assert.equal(m.pendingChoice?.kind,'TELEPORT');
}
// Quando Finta cancela Bewilderment, o ataque volta a causar dano e vencer.
{
 const m=game('medusa','arthur');
 const merlin={id:'sidekick-1',name:'Merlin',hero:false,hp:7,maxHp:7,pos:1,range:2};
 m.players[1].units.push(merlin);
 const ac=given('medusa','Feint'),dc=given('arthur','Bewilderment');
 const r=effects.resolve(m,m.players[0],m.players[1],m.players[0].units[0],merlin,ac,dc);
 assert.equal(r.won,true);assert.equal(r.damage,2);assert.equal(merlin.hp,5);
 choices.postCombat(m,m.players[0],m.players[1],m.players[0].units[0],merlin,ac,dc,r);
 assert.equal(m.pendingChoice,null);
}
// Ataque letal encerra antes de ações APÓS (exaustão por compra de carta).
{
 const m=game('medusa','arthur');
 m.players[0].units[0].hp=1;
 m.players[1].units[0].hp=1;
 m.players[0].deck=[];
 const ac=given('medusa','Snipe');
 m.players[0].hand=[ac];m.players[1].hand=[];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.phase,'FINISHED');assert.equal(m.winner,1);
 assert.equal(m.players[0].units[0].hp,1,'não pode sofrer exaustão APÓS o fim do jogo');
}
// Sem morte, o efeito APÓS continua valendo, incluindo exaustão.
{
 const m=game('medusa','arthur');
 m.players[0].units[0].hp=3;
 m.players[1].units[0].hp=9;
 m.players[0].deck=[];
 const ac=given('medusa','Snipe');
 m.players[0].hand=[ac];m.players[1].hand=[];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.phase,'ACTIVE');
 assert.equal(m.players[0].units[0].hp,1);
}
console.log('V79: 16 confrontos Finta/Regroup, Bewilderment, Finta, vitória letal e compra pós-combate passaram.');
