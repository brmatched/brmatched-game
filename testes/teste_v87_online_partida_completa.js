'use strict';
// Dois clientes HTTP independentes completam uma partida sem manipular o estado.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'brmatched-v87-match-'));
process.env.BRMATCHED_DATA_FILE=path.join(tmp,'rooms.json');
const {createServer}=require('../server/index');
const {RULES,zone,adjacent}=require('../server/match');
async function run(){
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  async function call(method,endpoint,body,token){
   const r=await fetch(base+endpoint,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(token?{'authorization':'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
   let j=await r.json();assert(r.ok,JSON.stringify({endpoint,status:r.status,error:j.error}));return j;
  }
  const p1=await call('POST','/api/rooms',{});
  const p2=await call('POST','/api/rooms/join',{roomId:p1.roomId});
  const id=p1.roomId,tokens=[p1.token,p2.token];let rev=p2.state.revision;
  const get=async(seat)=>await call('GET',`/api/rooms/${id}`,null,tokens[seat-1]);
  let commands=0,turns=0,maneuvers=0,defenses=0,choices=0;
  async function act(seat,action,payload={}){
   const answer=await call('POST',`/api/rooms/${id}/command`,{revision:rev,action,payload},tokens[seat-1]);
   rev=answer.state.revision;commands++;return answer.state.match;
  }
  await act(1,'SELECT_HERO',{hero:'reiarthur'});
  await act(2,'SELECT_HERO',{hero:'sinbad'});
  await act(1,'SET_READY',{ready:true});
  await act(2,'SET_READY',{ready:true});
  let match=await act(1,'START_MATCH');
  assert.equal(match.phase,'SETUP');
  const secret1=(await get(1)).state.match.hand[0].id;
  assert(!JSON.stringify((await get(2)).state).includes('"id":"'+secret1+'"'),'Mão do Jogador 1 vazou ao Jogador 2');
  for(let i=0;i<20&&match.phase==='SETUP';i++){
   const seat=match.setup.seat;
   const start=match.players[seat-1].units[0].pos;
   const occupied=new Set(match.players.flatMap(p=>p.units.filter(u=>u.hp>0).map(u=>u.pos)));
   const to=RULES.BOARD_NODES.findIndex((n,j)=>!occupied.has(j)&&(adjacent(start,j)||zone(start,j)));
   assert(to>=0,'Posicionamento não tem casa disponível');
   match=await act(seat,'PLACE_SIDEKICK',{to});
  }
  assert.equal(match.phase,'ACTIVE');
  let guard=0;
  while(match.phase!=='FINISHED'){
   assert(++guard<250,'Partida online não terminou após 250 ciclos');
   if(match.choice&&!match.choice.waiting){
    match=await act(match.choice.seat,'MAKE_CHOICE',{optionId:match.choice.options[0].id});choices++;continue;
   }
   const seat=match.turn;
   if(match.actions>0){
    match=await act(seat,'MANEUVER');maneuvers++;
    if(match.phase==='FINISHED')break;
    if(match.choice&&!match.choice.waiting)continue;
    match=await act(seat,'END_MOVE');
    if(match.phase==='FINISHED')break;
   }else{
    const owner=(await get(seat)).state.match;
    if(owner.hand.length>7){match=await act(seat,'DISCARD_TO_LIMIT',{cardId:owner.hand[0].id});continue;}
    match=await act(seat,'END_TURN');turns++;
   }
  }
  assert.equal(match.phase,'FINISHED');assert([1,2,'draw','DRAW',0].includes(match.winner),JSON.stringify({winner:match.winner}));
  assert.equal(match.players.length,2);
  assert(match.players.some(p=>p.units[0].hp===0),'Ao menos um herói deve cair');
  const result={winner:match.winner,turns,maneuvers,choices,commands,heroes:match.players.map(p=>p.hero),health:match.players.map(p=>p.units[0].hp),onlineClients:2};
  console.log('V87 partida completa HTTP:',JSON.stringify(result));
 }finally{await new Promise(resolve=>server.close(resolve));fs.rmSync(tmp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1});
