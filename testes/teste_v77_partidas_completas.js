'use strict';
const assert=require('node:assert/strict');
const {RULES,HERO,makeMatch,command,view,plain,recordTurnStart,connectedSetupArea}=require('../server/match');
const heroes=['medusa','arthur','alice','sinbad'];
const pick=(p,type,heroOnly=true)=>p.hand.find(c=>(c.type===type||c.type==='VERSATIL')&&plain(c)&&(c.who==='ANY'||c.who==='HERO'));
function chooseAll(m,max=100){let resolved=0;while(m.pendingChoice){assert(resolved++<max,'Fila de escolhas excedeu o limite');const ch=m.pendingChoice;assert(ch.options.length,'Escolha não apresenta opções');const own=view(m,ch.seat),other=view(m,3-ch.seat);assert.equal(own.choice.waiting,false);assert.equal(other.choice.waiting,true);assert.equal(other.choice.options,undefined);command(m,ch.seat,'MAKE_CHOICE',{optionId:ch.options[0].id});}return resolved;}
function setup(m){
 const used=new Set(m.players.map(p=>p.units[0].pos));
 let guard=0;while(m.phase==='SETUP'){
  assert(guard++<12,'Preparação não termina');
  const p=m.players.find(p=>p.units.length-1<(HERO[p.hero].sidekick?.count||0));
  const to=[...Array(RULES.BOARD_NODES.length).keys()].find(n=>!used.has(n)&&(m.adjacent(p.units[0].pos,n)||connectedSetupArea(p.units[0].pos,n)));
  assert.notEqual(to,undefined,'Sem casa para ajudante');command(m,p.seat,'PLACE_SIDEKICK',{to});used.add(to);
 }
 assert.equal(m.phase,'ACTIVE');chooseAll(m);
}
function assertState(m){
 const occupied=new Set();for(const p of m.players){
  assert(p.hand.length>=0&&p.deck.length>=0);for(const u of p.units){
   assert(u.hp>=0&&u.hp<=u.maxHp);if(u.hp){assert(u.pos>=0&&u.pos<m.nodeCount);assert(!occupied.has(u.pos),'Lutadores ocupam a mesma casa');occupied.add(u.pos);}else assert.equal(u.pos,-1);
  }
  const ids=[...p.hand,...p.deck,...p.discard].map(c=>c.uid);assert.equal(ids.length,new Set(ids).size,'Carta duplicada em zonas do mesmo jogador');
 }
 const both=view(m,1),enemy=view(m,2);
 for(const c of both.hand){assert(!enemy.hand.some(x=>x.id===c.id),'Mão rival vazou');}
 for(const c of enemy.hand){assert(!both.hand.some(x=>x.id===c.id),'Mão rival vazou');}
}
function play(a,b){
 const m=makeMatch({hero:a},{hero:b});setup(m);
 const [n1,n2]=RULES.BOARD_EDGES[0];
 // Aproxima somente os heróis; os ajudantes continuam em jogo.
 const occupiedSidekick=new Set(m.players.flatMap(p=>p.units.slice(1).filter(u=>u.hp>0).map(u=>u.pos)));
 const freeEdge=RULES.BOARD_EDGES.find(([x,y])=>!occupiedSidekick.has(x)&&!occupiedSidekick.has(y));
 assert(freeEdge,'Sem casas para aproximar os heróis');
 m.players[0].units[0].pos=freeEdge[0];m.players[1].units[0].pos=freeEdge[1];recordTurnStart(m);
 let turns=0,attacks=0;
 while(m.phase!=='FINISHED'&&turns<180){
  chooseAll(m);if(m.phase==='FINISHED')break;
  const seat=m.turn,p=m.players[seat-1],other=m.players[2-seat],a=p.units[0],d=other.units[0];
  if(!a.hp||!d.hp)break;
  if(m.actions>0){
   const ac=pick(p,'ATAQUE');
   if(ac&&attacks<12&&(a.range===2?m.zone(a.pos,d.pos):m.adjacent(a.pos,d.pos))){
    command(m,seat,'ATTACK',{unitId:'hero',targetId:'hero',cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') command(m,seat,'ATTACK_BOOST',{cardId:null});
    const dc=pick(other,'DEFESA');
    command(m,3-seat,'DEFEND',{cardId:dc?dc.uid:null});
    while(m.pending?.stage==='BOOST'){const step=m.pending.boostSteps[0];command(m,step.seat,'ATTACK_BOOST',{cardId:null});}
    chooseAll(m);attacks++;
   }
  }
  if(m.phase==='FINISHED')break;
  while(m.actions>0&&m.phase!=='FINISHED'){
   command(m,seat,'MANEUVER');chooseAll(m);
   if(m.phase!=='FINISHED')command(m,seat,'END_MOVE');
  }
  if(m.phase==='FINISHED')break;
  while(p.hand.length>7)command(m,seat,'DISCARD_TO_LIMIT',{cardId:p.hand[0].uid});
  command(m,seat,'END_TURN');chooseAll(m);assertState(m);turns++;
 }
 assert.equal(m.phase,'FINISHED',`${a} x ${b}: partida não terminou`);
 assert.notEqual(m.winner,null);assertState(m);
 return {turns,attacks,winner:m.winner};
}
for(const a of heroes)for(const b of heroes){const x=play(a,b);console.log(`V77 ${a} x ${b}: ${x.turns} turnos, ${x.attacks} ataques, vencedor ${x.winner}`);}
console.log('V77: 16 confrontos completos, com verificações de estado, cartas e sigilo concluídos.');
