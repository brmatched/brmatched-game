'use strict';
const assert=require('node:assert/strict');
const {createServer}=require('../server/index');
const rules=require('../server/match');
const lore=rules.RULES;
async function run(){
 assert.equal(lore.HEROES_DATA.length,4);assert.equal(lore.BOARD_NODES.length,31);assert.equal(lore.BOARD_EDGES.length,42);
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+server.address().port;
 async function req(path,method='GET',payload,token){const response=await fetch(root+path,{method,headers:{...(payload?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:payload?JSON.stringify(payload):undefined});return {status:response.status,data:await response.json()};}
 try{
  const created=await req('/api/rooms','POST',{});const room=created.data.roomId,p1=created.data.token;
  const joined=await req('/api/rooms/join','POST',{roomId:room});const p2=joined.data.token;
  async function state(token){return (await req('/api/rooms/'+room,'GET',null,token)).data.state;}
  async function act(token,action,payload={},revisionOverride){const revision=revisionOverride??(await state(token)).revision;return req('/api/rooms/'+room+'/command','POST',{revision,action,payload},token);}
  assert.equal((await act(p1,'START_MATCH')).status,400);
  assert.equal((await act(p1,'SELECT_HERO',{hero:'medusa'})).status,200);
  assert.equal((await act(p2,'SELECT_HERO',{hero:'reiarthur'})).status,200);
  assert.equal((await act(p1,'SET_READY',{ready:true})).status,200);
  assert.equal((await act(p2,'SET_READY',{ready:true})).status,200);
  const started=await act(p1,'START_MATCH');assert.equal(started.status,200);
  assert.equal(started.data.state.phase,'SETUP');
  assert.equal(started.data.state.match.hand.length,5);
  assert.equal((await state(p2)).match.hand.length,5);
  assert(!JSON.stringify(started.data).includes(p2));
  const alt=await state(p2);
  assert.notDeepEqual(started.data.state.match.hand.map(c=>c.id),alt.match.hand.map(c=>c.id));
  assert.equal((await act(p2,'PLACE_SIDEKICK',{to:26})).status,403);
  assert.equal((await act(p1,'PLACE_SIDEKICK',{to:0})).status,422);
  assert.equal((await act(p1,'PLACE_SIDEKICK',{to:1})).status,200);
  assert.equal((await act(p1,'PLACE_SIDEKICK',{to:2})).status,200);
  assert.equal((await act(p1,'PLACE_SIDEKICK',{to:3})).status,200);
  assert.equal((await act(p2,'PLACE_SIDEKICK',{to:26})).status,200);
  let s=await state(p1);assert.equal(s.phase,'ACTIVE');assert.equal(s.match.turn,1);
  assert.equal(s.match.players[0].units.length,4);assert.equal(s.match.players[1].units.length,2);
  assert.equal((await act(p2,'MANEUVER')).status,403);
  const stale=s.revision;
  assert.equal((await act(p1,'MANEUVER')).status,200);
  assert.equal((await act(p1,'MANEUVER',{},stale)).status,409);
  assert.equal((await act(p1,'MANEUVER')).status,422);
  assert.equal((await act(p1,'MOVE',{unitId:'hero',to:27})).status,422);
  assert.equal((await act(p1,'MOVE',{unitId:'hero',to:0})).status,422);
  assert.equal((await act(p1,'END_MOVE')).status,200);
  assert.equal((await act(p1,'END_TURN')).status,422);
  assert.equal((await act(p1,'MANEUVER')).status,200);
  assert.equal((await act(p1,'END_MOVE')).status,200);
  assert.equal((await act(p1,'END_TURN')).status,200);
  assert.equal((await state(p2)).match.turn,2);
  assert.equal((await act(p1,'MANEUVER')).status,403);
  assert.equal((await act(p2,'ATTACK',{unitId:'hero',targetId:'hero',cardId:'invalid'})).status,422);
  assert.equal((await act(p2,'END_TURN')).status,422);
  assert.equal((await req('/api/rooms/'+room,'GET',null,'0'.repeat(48))).status,403);
  assert.equal((await fetch(root+'/online.html')).status,200);
  assert.equal((await fetch(root+'/server/match.js')).status,404);
  console.log('V69: autenticação, início, 4+2 combatentes, mão privada, colocação, turno, movimento, limite de ações, revisão, arquivo e regras validados.');
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
