'use strict';
// Homologação real HTTP em 16 pares, dois clientes isolados e retomada após restart.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {RULES,connectedSetupArea}=require('../server/match');
const heroes=['medusa','reiarthur','alice','sinbad'];
const work=fs.mkdtempSync(path.join(os.tmpdir(),'brmatched-v80-e2e-'));
const database=path.join(work,'rooms.json');
const entry=path.resolve(__dirname,'../server/index.js');
let processServer=null,base='';
function start(){return new Promise((resolve,reject)=>{
 let log='';const child=spawn(process.execPath,['-e',"const {createServer}=require(process.argv[1]);const s=createServer();s.listen(0,'127.0.0.1',()=>console.log('READY:'+s.address().port));",entry],
  {env:{...process.env,BRMATCHED_DATA_FILE:database},stdio:['ignore','pipe','pipe']});
 processServer=child;child.stderr.on('data',x=>log+=x.toString());
 let output='',done=false;const timeout=setTimeout(()=>{if(!done){done=true;child.kill();reject(new Error('Timeout ao abrir servidor: '+log));}},10000);
 child.stdout.on('data',x=>{output+=x.toString();const m=output.match(/READY:(\d+)/);if(m&&!done){done=true;clearTimeout(timeout);base='http://127.0.0.1:'+m[1];resolve();}});
 child.on('exit',code=>{if(!done){done=true;clearTimeout(timeout);reject(new Error('Servidor saiu '+code+' '+log));}});
 });}
function stop(){return new Promise(resolve=>{if(!processServer)return resolve();const child=processServer;processServer=null;child.once('exit',resolve);child.kill('SIGTERM');setTimeout(resolve,2500).unref();});}
async function send(method,route,body=null,token=null,allowError=false){
 const res=await fetch(base+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const json=await res.json();if(!allowError)assert(res.ok,JSON.stringify({route,status:res.status,...json}));return {status:res.status,...json};
}
function availableSidekick(match){
 const current=match.setup;const p=match.players[current.seat-1],hero=p.units[0];const blocked=new Set(match.players.flatMap(p=>p.units.filter(u=>u.hp>0).map(u=>u.pos)));
 return RULES.BOARD_NODES.findIndex((node,n)=>!blocked.has(n)&&(RULES.BOARD_EDGES.some(([a,b])=>(a===hero.pos&&b===n)||(b===hero.pos&&a===n))||connectedSetupArea(hero.pos,n)));
}
async function main(){
 await start();const checks=[];
 try{
  const health=await send('GET','/api/health');assert.equal(health.version,95);
  for(const heroA of heroes)for(const heroB of heroes){
   const a=await send('POST','/api/rooms',{});
   const b=await send('POST','/api/rooms/join',{roomId:a.roomId});
   const id=a.roomId;let revision=b.state.revision;
   async function action(seat,op,payload={},requestId=null){
    const r=await send('POST',`/api/rooms/${id}/command`,{revision,action:op,payload,...(requestId?{requestId}:{})},seat===1?a.token:b.token);
    revision=r.state.revision;return r;
   }
   const wrong=await send('GET',`/api/rooms/${id}`,null,'0'.repeat(48),true);
   assert.equal(wrong.status,403);
   await action(1,'SELECT_HERO',{hero:heroA});await action(2,'SELECT_HERO',{hero:heroB});
   await action(1,'SET_READY',{ready:true});await action(2,'SET_READY',{ready:true});
   await action(1,'START_MATCH',{},'start'+id);
   const aa=await send('GET',`/api/rooms/${id}`,null,a.token),bb=await send('GET',`/api/rooms/${id}`,null,b.token);
   assert.equal(aa.state.match.hand.length,5);assert.equal(bb.state.match.hand.length,5);
   const ids1=aa.state.match.hand.map(c=>c.id),ids2=bb.state.match.hand.map(c=>c.id);
   assert.equal(new Set([...ids1,...ids2]).size,10);
   assert(!JSON.stringify(bb.state).includes(`"id":"${ids1[0]}"`));
   assert(!JSON.stringify(aa.state).includes(`"id":"${ids2[0]}"`));
   const before=revision;
   const duplicate=await send('POST',`/api/rooms/${id}/command`,{revision:before-1,action:'START_MATCH',payload:{},requestId:'start'+id},a.token);
   assert.equal(duplicate.duplicate,true);assert.equal(duplicate.state.revision,before);
   const stale=await send('POST',`/api/rooms/${id}/command`,{revision:before-1,action:'MANEUVER',payload:{}},a.token,true);
   assert.equal(stale.status,409);
   let snap=aa.state.match,guard=0;
   while(snap.phase==='SETUP'){
     assert(guard++<10,'Preparação não terminou');const n=availableSidekick(snap);assert(n>=0);
     const r=await action(snap.setup.seat,'PLACE_SIDEKICK',{to:n});snap=r.state.match;
   }
   assert.equal(snap.phase,'ACTIVE');
   while(snap.choice && !snap.choice.waiting){
      const r=await action(snap.choice.seat,'MAKE_CHOICE',{optionId:snap.choice.options[0].id});snap=r.state.match;
   }
   // Após todas as escolhas do primeiro turno, fazer manobra; confirmar que só o jogador do turno age.
   if(!snap.choice){
     const forbidden=await send('POST',`/api/rooms/${id}/command`,{revision,action:'MANEUVER',payload:{}},b.token,true);
     assert.equal(forbidden.status,403);
     const moved=await action(1,'MANEUVER');assert.equal(moved.state.match.actions,1);
     assert(moved.state.match.hand.length>=0);
     await action(1,'END_MOVE');
   }
   checks.push(`${heroA} vs ${heroB}`);
   if(checks.length===1){
     await stop();await start();
     const restored=await send('GET',`/api/rooms/${id}`,null,a.token);
     assert.equal(restored.state.revision,revision);
     assert.equal(restored.state.match.turn,1);
     assert(!JSON.stringify(restored.state).includes(`"id":"${ids2[0]}"`));
   }
  }
  const inaccessible=await fetch(base+'/server/data/rooms.json');assert.equal(inaccessible.status,404);
  assert(fs.existsSync(database));
  console.log('V80: '+checks.length+' pares via servidor HTTP, mãos privadas, preparo, bloqueio de turno, requestId, estado desatualizado e reinício: OK');
 }finally{await stop();fs.rmSync(work,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1});
