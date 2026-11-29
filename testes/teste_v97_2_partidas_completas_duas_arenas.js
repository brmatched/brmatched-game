'use strict';
/* Dois agentes automatizados independentes jogam partidas completas pelo mesmo
 * motor de regras do servidor. Não substitui o bot gráfico do modo Solo. */
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {MAPS,HERO,makeMatch,command,view,plain}=require('../server/match');
const heroes=['medusa','arthur','alice','sinbad'];
const N=Math.max(1,Math.min(3,Number(process.env.BOT_GAMES_PER_PAIR||1)));
const maps=['marmoreal','sarpedon'];
function available(m,seat,c,type,u){return (c.type===type||c.type==='VERSATIL') && plain(c) && (c.who==='ANY'||(c.who==='HERO')===u.hero);}
function setup(m){let guard=0;while(m.phase==='SETUP'){
 assert(++guard<20,'setup travado');const p=m.players.find(p=>p.units.length-1<(HERO[p.hero].sidekick?.count||0));assert(p);
 const hero=p.units[0];const taken=new Set(m.players.flatMap(p=>p.units.filter(u=>u.hp>0).map(u=>u.pos)));
 const options=MAPS[m.mapId].nodes.map((_,i)=>i).filter(i=>!taken.has(i)&&m.setupArea(i,hero.pos));
 assert(options.length,'Sem local para ajudante');command(m,p.seat,'PLACE_SIDEKICK',{to:options[0]});
 }choices(m);}
function choices(m){let guard=0;while(m.pendingChoice&&m.phase!=='FINISHED'){
 assert(++guard<200,`Fila de efeitos travada: ${m.pendingChoice?.kind}`);
 const choice=m.pendingChoice;assert(choice.options.length,`Sem escolhas: ${choice.kind}`);
 const own=view(m,choice.seat),opponent=view(m,3-choice.seat);
 assert.equal(own.choice.waiting,false);assert.equal(opponent.choice.waiting,true);
 assert.equal(opponent.choice.options,undefined);
 const preferred=choice.options.find(o=>o.id==='SKIP'||o.id==='PASS'||o.id==='NO')||choice.options[0];
 command(m,choice.seat,'MAKE_CHOICE',{optionId:preferred.id});
 }}
function units(p){return p.units.filter(u=>u.hp>0&&u.pos>=0);}
function occupied(m,except){return new Set(m.players.flatMap(p=>units(p).filter(u=>u!==except).map(u=>u.pos)));}
function defend(m,seat){const p=m.players[seat-1],u=p.units.find(u=>u.id===m.pending.targetUnit);
 const cards=p.hand.filter(c=>available(m,seat,c,'DEFESA',u));cards.sort((a,b)=>(b.val||0)-(a.val||0));
 command(m,seat,'DEFEND',{cardId:cards[0]?.uid||null});
 while(m.pending?.stage==='BOOST'){
 const step=m.pending.boostSteps[0];const who=m.players[step.seat-1];
 const best=who.hand.filter(c=>c.uid).sort((a,b)=>(a.boost||0)-(b.boost||0))[0];
 command(m,step.seat,'ATTACK_BOOST',{cardId:best?.uid||null});
 }choices(m);
}
function attack(m,seat){const p=m.players[seat-1],enemy=m.players[2-seat];const options=[];
 for(const a of units(p))for(const t of units(enemy)){
  const inRange=a.range===2?m.zone(a.pos,t.pos):m.adjacent(a.pos,t.pos);if(!inRange)continue;
  for(const c of p.hand.filter(c=>available(m,seat,c,'ATAQUE',a)))options.push({a,t,c,score:(c.val||0)*10+(t.hero?30:0)+(t.hp<=(c.val||0)?50:0)});
 }
 if(!options.length)return false;
 options.sort((a,b)=>b.score-a.score);const {a,t,c}=options[0];
 command(m,seat,'ATTACK',{unitId:a.id,targetId:t.id,cardId:c.uid});if(m.pending?.stage==='PRE_BOOST') command(m,seat,'ATTACK_BOOST',{cardId:null});
 defend(m,3-seat);return true;
}
function maneuver(m,seat){const p=m.players[seat-1],enemy=m.players[2-seat];
 command(m,seat,'MANEUVER');choices(m);if(m.phase==='FINISHED')return;
 const moves=p.moveAllowance;
 for(const a of units(p)){
 const blocked=occupied(m,a),destinations=MAPS[m.mapId].nodes.map((_,i)=>i).filter(i=>!blocked.has(i)&&m.pathLen(a.pos,i,blocked)<=moves);
 const closest=(node)=>Math.min(...units(enemy).map(t=>m.pathLen(node,t.pos,new Set([...blocked].filter(x=>x!==t.pos)))));
 const before=closest(a.pos);
 const best=destinations.map(n=>({node:n,d:closest(n)})).sort((x,y)=>x.d-y.d)[0];
 if(best&&best.node!==a.pos&&best.d<before)command(m,seat,'MOVE',{unitId:a.id,to:best.node});
 }
 command(m,seat,'END_MOVE');
}
function check(m){const positions=new Set();for(const p of m.players){
 const ids=[...p.hand,...p.deck,...p.discard].map(c=>c.uid);assert.equal(new Set(ids).size,ids.length,'Carta duplicada');
 for(const u of units(p)){assert(u.hp<=u.maxHp,'Vida acima do máximo');assert(!positions.has(u.pos),'Casa ocupada duas vezes');positions.add(u.pos)}
 const own=view(m,p.seat),op=view(m,3-p.seat);
 assert(own.hand.every(c=>!op.hand.some(x=>x.id===c.id)),'Vazamento de carta');
 }}
function play(a,b,mapId){const m=makeMatch({hero:a},{hero:b},mapId);setup(m);let turns=0,attacks=0,moves=0,decisions=0;
 while(m.phase!=='FINISHED'&&turns<180){
  choices(m);if(m.phase==='FINISHED')break;
  const seat=m.turn,p=m.players[seat-1];
  while(m.actions>0&&m.phase!=='FINISHED'){
   if(attack(m,seat))attacks++;else{maneuver(m,seat);moves++;}
   choices(m);if(m.phase==='FINISHED')break;
  }
  if(m.phase==='FINISHED')break;
  while(p.hand.length>7)command(m,seat,'DISCARD_TO_LIMIT',{cardId:p.hand[p.hand.length-1].uid});
  command(m,seat,'END_TURN');choices(m);check(m);turns++;
 }
 assert.equal(m.phase,'FINISHED',`${a} vs ${b} em ${mapId}: não terminou em 180 turnos`);check(m);
 return {turns,attacks,moves,decisions,winner:m.winner};
}
let total=0,sumTurns=0,sumAttacks=0,sumMoves=0,maxTurns=0;const perMap={};
const started=performance.now();
for(const mapId of maps){
 perMap[mapId]={matches:0,turns:0,attacks:0,maneuvers:0};
 for(const a of heroes)for(const b of heroes)for(let i=0;i<N;i++){
  const r=play(a,b,mapId);total++;sumTurns+=r.turns;sumAttacks+=r.attacks;sumMoves+=r.moves;maxTurns=Math.max(maxTurns,r.turns);
  perMap[mapId].matches++;perMap[mapId].turns+=r.turns;perMap[mapId].attacks+=r.attacks;perMap[mapId].maneuvers+=r.moves;
  console.log(`${mapId}: ${a}/${b} #${i+1}: ${r.turns} turnos, ${r.attacks} ataques, ${r.moves} manobras, vencedor ${r.winner}`);
 }
}
const elapsed=Math.round(performance.now()-started);
console.log(JSON.stringify({matches:total,turns:sumTurns,attacks:sumAttacks,maneuvers:sumMoves,maxTurns,perMap,elapsedMs:elapsed,avgLogicMs:Math.round(elapsed/total*100)/100}));
