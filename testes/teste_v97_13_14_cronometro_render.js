'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'brm-clock-test-'));
process.env.BRMATCHED_DATA_FILE=path.join(tmp,'rooms.json');
const lobby=require('../server/lobby');
let checks=0;
const one=lobby.create();const two=lobby.join(one.roomId);
function command(session,action,payload={}){
 const state=lobby.getState(session.roomId,session.token).state;
 return lobby.command(session.roomId,session.token,state.revision,action,payload).state;
}
try{
 let s=lobby.getState(one.roomId,one.token).state;
 assert.equal(s.turnClock.seconds,0);checks++;
 assert.throws(()=>command(two,'SET_TURN_CLOCK',{seconds:60}),/Somente o criador/);checks++;
 assert.throws(()=>command(one,'SET_TURN_CLOCK',{seconds:31}),/Duração de turno inválida/);checks++;
 s=command(one,'SET_TURN_CLOCK',{seconds:120});assert.equal(s.turnClock.seconds,120);checks++;
 command(one,'SELECT_HERO',{hero:'medusa'});
 command(two,'SELECT_HERO',{hero:'reiarthur'});
 command(one,'SET_READY',{ready:true});
 assert.throws(()=>command(one,'SET_TURN_CLOCK',{seconds:300}),/Desmarque pronto/);checks++;
 command(two,'SET_READY',{ready:true});
 s=command(one,'START_MATCH');assert.equal(s.turnClock.startedAt,null);checks++;
 assert.throws(()=>command(one,'SET_TURN_CLOCK',{seconds:60}),/Partida já iniciada/);checks++;
 let m=lobby.roomWithToken(one.roomId,one.token).room.match;
 while(m.phase==='SETUP'){
  const next=m.players.find(p=>p.units.length-1<({medusa:3,arthur:1}[p.hero]??0));
  assert(next,'esperava jogador pendente');
  const unit=next.units[0],occupied=new Set(m.players.flatMap(p=>p.units.map(u=>u.pos)));
  const to=Array.from({length:m.nodeCount},(_,i)=>i).find(i=>!occupied.has(i)&&m.setupArea(unit.pos,i));
  assert(Number.isInteger(to),'casa válida para ajudante');
  command(next.seat===1?one:two,'PLACE_SIDEKICK',{to});
 }
 s=lobby.getState(one.roomId,one.token).state;
 assert.equal(s.match.phase,'ACTIVE');
 assert(Number.isFinite(s.turnClock.startedAt));checks++;
 const start=s.turnClock.startedAt;
 command(one,'MANEUVER');command(one,'END_MOVE');
 command(one,'MANEUVER');command(one,'END_MOVE');
 s=lobby.getState(one.roomId,one.token).state;
 assert.equal(s.turnClock.startedAt,start,'ações na mesma vez não reiniciam o relógio');checks++;
 const oldNow=Date.now;Date.now=()=>oldNow()+1000;
 try{s=command(one,'END_TURN');}finally{Date.now=oldNow;}
 assert.equal(s.match.turn,2);assert(s.turnClock.startedAt>start);checks++;
 assert.equal(s.turnClock.mode,'advisory');checks++;
 const raw=JSON.parse(fs.readFileSync(process.env.BRMATCHED_DATA_FILE,'utf8'));
 assert.equal(raw.rooms[0].turnSeconds,120);assert(Number.isFinite(raw.rooms[0].turnStartedAt));checks+=2;
 const js=fs.readFileSync(path.join(__dirname,'..','online_v69.js'),'utf8');
 assert(js.includes('lastRenderedMatchRevision!==state.revision'));checks++;
 assert(js.includes('const url=imgPath(img);if(token.getAttribute'));checks++;
 assert(js.includes('if(!document.hidden)updateTurnClock()'));checks++;
 console.log(`V97.13/14: ${checks} testes de cronômetro, permissões, persistência e desempenho aprovados.`);
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
