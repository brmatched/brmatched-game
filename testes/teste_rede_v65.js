'use strict';
const assert=require('node:assert/strict');
const {createServer}=require('../server/index');
async function run(){
  const server=createServer();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const json=async(path,method='GET',payload=null,token=null)=>{
    const r=await fetch(url+path,{method,headers:{...(payload?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:payload?JSON.stringify(payload):undefined});
    return {status:r.status,data:await r.json()};
  };
  try {
    let h=await json('/api/health');assert.equal(h.data.combatOnline,true);
    const c=await json('/api/rooms','POST',{});
    assert.equal(c.status,201);assert.match(c.data.roomId,/^[A-F0-9]{10}$/);
    const id=c.data.roomId,p1=c.data.token;
    assert(!JSON.stringify(c.data.state).includes(p1));
    const missing=await json('/api/rooms/'+id,'GET',null,'0'.repeat(48));assert.equal(missing.status,403);
    const j=await json('/api/rooms/join','POST',{roomId:id});assert.equal(j.status,200);const p2=j.data.token;
    assert.equal((await json('/api/rooms/join','POST',{roomId:id})).status,409);
    assert.notEqual(p1,p2);
    let s=await json('/api/rooms/'+id,'GET',null,p1);assert.equal(s.status,200);assert.equal(s.data.state.players.length,2);
    const seq=s.data.state.revision;
    assert.equal((await json('/api/rooms/'+id+'/command','POST',{revision:seq,action:'SET_READY',payload:{ready:true}},p1)).status,400);
    assert.equal((await json('/api/rooms/'+id+'/command','POST',{revision:seq,action:'SELECT_HERO',payload:{hero:'bad'}},p1)).status,400);
    const a=await json('/api/rooms/'+id+'/command','POST',{revision:seq,action:'SELECT_HERO',payload:{hero:'alice'}},p1);assert.equal(a.status,200);
    assert.equal((await json('/api/rooms/'+id+'/command','POST',{revision:seq,action:'SELECT_HERO',payload:{hero:'medusa'}},p2)).status,409);
    let b=await json('/api/rooms/'+id+'/command','POST',{revision:a.data.state.revision,action:'SELECT_HERO',payload:{hero:'medusa'}},p2);
    let r=await json('/api/rooms/'+id+'/command','POST',{revision:b.data.state.revision,action:'SET_READY',payload:{ready:true}},p1);
    r=await json('/api/rooms/'+id+'/command','POST',{revision:r.data.state.revision,action:'SET_READY',payload:{ready:true}},p2);
    assert.equal(r.data.state.bothReady,true);
    for (const forbidden of ['ATTACK','MANEUVER','END_TURN','DEFEND']) {
      const deny=await json('/api/rooms/'+id+'/command','POST',{revision:r.data.state.revision,action:forbidden,payload:{}},p1);
      assert.equal(deny.status,501);
    }
    const evt=await fetch(url+'/api/rooms/'+id+'/events?token='+p1);
    assert.equal(evt.status,200);
    const reader=evt.body.getReader();
    const first=(await reader.read()).value;
    const chunk=Buffer.from(first).toString('utf8');
    assert(chunk.includes('event: state'));
    assert(!chunk.includes(p1)&&!chunk.includes(p2));
    await reader.cancel();
    const staticIndex=await fetch(url+'/');assert.equal(staticIndex.status,200);assert((await staticIndex.text()).includes('online.html'));
    assert.equal((await fetch(url+'/server/index.js')).status,404);
    assert.equal((await fetch(url+'/server/lobby.js')).status,404);
    assert.equal((await fetch(url+'/..%2fserver%2findex.js')).status,403);
    console.log('V65: health, códigos, credenciais, limite de jogadores, revisão, escolha, pronto, bloqueio de combate, SSE, privacidade e estáticos aprovados.');
  } finally {server.closeAllConnections();await new Promise(r=>server.close(r));}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
