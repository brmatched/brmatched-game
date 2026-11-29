'use strict';
const assert=require('node:assert/strict');
const lobby=require('../server/lobby');
const engine=require('../server/match');
const {createServer}=require('../server/index');
function rejected(fn,code){assert.throws(fn,e=>e.status===code);}
async function main(){
  const a=lobby.create(), b=lobby.join(a.roomId);
  let state=lobby.getState(a.roomId,a.token).state;
  const id='original_00001';
  let r=lobby.command(a.roomId,a.token,state.revision,'SELECT_HERO',{hero:'medusa'},id);
  assert.equal(r.state.revision,state.revision+1);
  const before=r.state.revision;
  // Repetir requisição cujo retorno foi perdido: não consome a revisão.
  const dup=lobby.command(a.roomId,a.token,state.revision,'SELECT_HERO',{hero:'medusa'},id);
  assert.equal(dup.duplicate,true);assert.equal(dup.state.revision,before);
  rejected(()=>lobby.command(a.roomId,a.token,state.revision,'SELECT_HERO',{hero:'alice'},id),409);
  rejected(()=>lobby.command(a.roomId,a.token,state.revision,'SET_READY',{ready:true},id),409);
  rejected(()=>lobby.command(a.roomId,a.token,state.revision,'SELECT_HERO',{hero:'medusa'},'short'),400);
  // Mesmo identificador é independente para cada assento.
  const other=lobby.command(a.roomId,b.token,b.state.revision+1,'SELECT_HERO',{hero:'sinbad'},id);
  assert.equal(other.state.players[1].hero,'sinbad');
  // Preparação de partida: estado secreto não sai no snapshot do adversário.
  let revision=other.state.revision;
  revision=lobby.command(a.roomId,a.token,revision,'SET_READY',{ready:true},'r_ready_001').state.revision;
  revision=lobby.command(a.roomId,b.token,revision,'SET_READY',{ready:true},'r_ready_002').state.revision;
  revision=lobby.command(a.roomId,a.token,revision,'START_MATCH',{},'r_start_001').state.revision;
  const mine=lobby.getState(a.roomId,a.token).state, theirs=lobby.getState(a.roomId,b.token).state;
  assert.equal(mine.match.hand.length,5);assert.equal(theirs.match.hand.length,5);
  assert.equal(mine.match.players[1].handCount,5);
  assert(!JSON.stringify(mine).includes(theirs.match.hand[0].id),'Token de carta adversária não pode aparecer');
  // Falha após alteração parcial: recuperação do estado, inclusive revisão.
  const original=engine.command;
  const room=lobby.roomWithToken(a.roomId,a.token).room;
  const previous=JSON.stringify(room.match), rev=room.revision;
  try{
    engine.command=(m)=>{m.players[0].units[0].hp=1;m.log.push('ERRO PARCIAL');throw Object.assign(new Error('falha simulada'),{status:409});};
    rejected(()=>lobby.command(a.roomId,a.token,rev,'MANEUVER',{},'r_fail_001'),409);
  }finally{engine.command=original;}
  assert.equal(JSON.stringify(room.match),previous,'Estado deve ser restaurado integralmente');
  assert.equal(room.revision,rev,'Revisão não muda em transação rejeitada');
  assert(!room.players[0].requests.has('r_fail_001'),'Falha não é cacheada');
  const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const url=`http://127.0.0.1:${server.address().port}`;
    const health=await (await fetch(url+'/api/health')).json();assert.equal(health.version>=76,true);
    const resp=await fetch(`${url}/api/rooms/${a.roomId}`,{headers:{Authorization:'Bearer '+a.token}});
    assert.equal(resp.status,200);assert.equal((await resp.json()).state.revision,rev);
  }finally{await new Promise(resolve=>server.close(resolve));}
  console.log('V75: comandos idempotentes, rejeição de replay divergente, sigilo, rollback e recuperação por API aprovados.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
