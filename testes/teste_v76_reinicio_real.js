'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {RULES}=require('../server/match');
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'brmatched-v76-'));
const file=path.join(dataDir,'session.json');
const serverEntry=path.resolve(__dirname,'../server/index.js');
const env={...process.env,BRMATCHED_DATA_FILE:file};
async function boot(){
  const code="const {createServer}=require(process.argv[1]);const s=createServer();s.listen(0,'127.0.0.1',()=>console.log('READY:'+s.address().port));";
  const child=spawn(process.execPath,['-e',code,serverEntry],{env,stdio:['ignore','pipe','pipe']});
  let stderr='';child.stderr.on('data',c=>{stderr+=c.toString()});
  return await new Promise((resolve,reject)=>{
    let received=''; const timer=setTimeout(()=>{child.kill();reject(new Error('Servidor não iniciou: '+stderr));},7000);
    child.once('exit',(code)=>{clearTimeout(timer);reject(new Error('Servidor encerrou sem iniciar '+code+' '+stderr));});
    child.stdout.on('data',(chunk)=>{received+=chunk.toString();const m=received.match(/READY:(\d+)/);if(m){clearTimeout(timer);resolve({child,url:'http://127.0.0.1:'+m[1]});}});
  });
}
async function stop(server){return new Promise(resolve=>{server.child.once('exit',resolve);server.child.kill('SIGTERM');setTimeout(resolve,2000).unref();});}
async function req(server,method,route,data,token){
  const res=await fetch(server.url+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
  const obj=await res.json();if(res.status>=400)throw Object.assign(new Error(obj.error),{status:res.status});return obj;
}
function neighbour(from,blocked){
 return RULES.BOARD_EDGES.flatMap(([a,b])=>a===from?[b]:b===from?[a]:[]).find(n=>!blocked.has(n));
}
async function main(){
  let server=await boot();
  try{
    const a=await req(server,'POST','/api/rooms');
    const b=await req(server,'POST','/api/rooms/join',{roomId:a.roomId});
    assert.match(a.token,/^[a-f0-9]{48}$/);
    let rev=b.state.revision;
    async function command(seat,action,payload={},requestId){
      const token=seat===1?a.token:b.token;
      const response=await req(server,'POST',`/api/rooms/${a.roomId}/command`,{revision:rev,action,payload,...(requestId?{requestId}:{})},token);
      rev=response.state.revision;return response;
    }
    await command(1,'SELECT_HERO',{hero:'alice'},'v76_hero_a');
    await command(2,'SELECT_HERO',{hero:'sinbad'},'v76_hero_b');
    await command(1,'SET_READY',{ready:true},'v76_ready_a');
    await command(2,'SET_READY',{ready:true},'v76_ready_b');
    await command(1,'START_MATCH',{},'v76_start_match');
    const start=await req(server,'GET',`/api/rooms/${a.roomId}`,null,a.token);
    assert.equal(start.state.match.hand.length,5);
    const privateIds=start.state.match.hand.map(c=>c.id);
    const enemy=await req(server,'GET',`/api/rooms/${a.roomId}`,null,b.token);
    for(const id of privateIds)assert(!JSON.stringify(enemy).includes('"id":"'+id+'"'));
    assert(fs.existsSync(file),'O arquivo persistente deve existir');
    const stat=fs.statSync(file);assert.equal(stat.mode & 0o077,0,'Arquivo secreto não pode ser legível por outros usuários');
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    assert.equal(saved.format,1);assert.equal(saved.rooms.length,1);
    assert(!saved.rooms[0].players[0].connections,'Conexões temporárias não devem ser restauradas');
    const beforeRev=rev;
    await stop(server);server=null;

    server=await boot();
    const recovered=await req(server,'GET',`/api/rooms/${a.roomId}`,null,a.token);
    assert.equal(recovered.state.revision,beforeRev);
    assert.deepEqual(recovered.state.match.hand.map(c=>c.id),privateIds);
    const otherAfter=await req(server,'GET',`/api/rooms/${a.roomId}`,null,b.token);
    assert.equal(otherAfter.state.match.hand.length,5);
    for(const id of privateIds)assert(!JSON.stringify(otherAfter).includes('"id":"'+id+'"'));
    // Replay de requisição antiga após reinício não deve alterar a partida.
    const replay=await req(server,'POST',`/api/rooms/${a.roomId}/command`,{revision:beforeRev-1,action:'START_MATCH',payload:{},requestId:'v76_start_match'},a.token);
    assert.equal(replay.duplicate,true);assert.equal(replay.state.revision,beforeRev);

    // A partida recuperada continua aceitando preparação dos ajudantes.
    const p1=RULES.P1_START_NODE,p2=RULES.P2_START_NODE;
    const n1=neighbour(p1,new Set([p1,p2]));assert(Number.isInteger(n1));
    await command(1,'PLACE_SIDEKICK',{to:n1},'v76_place_a');
    const n2=neighbour(p2,new Set([p1,p2,n1]));assert(Number.isInteger(n2));
    await command(2,'PLACE_SIDEKICK',{to:n2},'v76_place_b');
    const now=await req(server,'GET',`/api/rooms/${a.roomId}`,null,a.token);
    assert.equal(now.state.match.phase,'ACTIVE');
    await command(1,'MANEUVER',{},'v76_maneuver');
    await stop(server);server=null;
    server=await boot();
    const active=await req(server,'GET',`/api/rooms/${a.roomId}`,null,a.token);
    assert.equal(active.state.match.phase,'ACTIVE');
    assert.equal(active.state.match.turn,1);
    assert.equal(active.state.match.actions,1);
    const finalFile=JSON.parse(fs.readFileSync(file,'utf8'));
    assert.equal(finalFile.rooms[0].match.players[0].moveAllowance!==null,true);
    // Simula um checkpoint com escolha privada pendente e verifica retomada.
    await stop(server);server=null;
    const pendingFile=JSON.parse(fs.readFileSync(file,'utf8'));
    const persistedMatch=pendingFile.rooms[0].match;
    const targetCard=persistedMatch.players[1].hand[0];
    persistedMatch.pendingChoice={seat:2,kind:'DISCARD',prompt:'Descarte 1 carta',
      options:[{id:targetCard.uid,label:targetCard.name,cardId:targetCard.uid}],
      meta:{source:'teste de retomada',affectedSeat:2}};
    fs.writeFileSync(file,JSON.stringify(pendingFile),{mode:0o600});
    server=await boot();
    const ownChoice=await req(server,'GET',`/api/rooms/${a.roomId}`,null,b.token);
    const otherChoice=await req(server,'GET',`/api/rooms/${a.roomId}`,null,a.token);
    assert.equal(ownChoice.state.match.choice.waiting,false);
    assert.equal(ownChoice.state.match.choice.options[0].id,targetCard.uid);
    assert.equal(otherChoice.state.match.choice.waiting,true);
    assert(!JSON.stringify(otherChoice).includes('"id":"'+targetCard.uid+'"'));
    rev=ownChoice.state.revision;
    await command(2,'MAKE_CHOICE',{optionId:targetCard.uid},'v76_choice_recovery');
    const resolved=await req(server,'GET',`/api/rooms/${a.roomId}`,null,b.token);
    assert.equal(resolved.state.match.choice,null);
    assert(resolved.state.match.players[1].discard.some(c=>c.id===targetCard.uid));
    // Ficheiro secreto não pode ser obtido por URL HTTP.
    const leak=await fetch(server.url+'/server/data/rooms.json');assert.equal(leak.status,404);
    console.log('V76: reinicialização real (2 vezes), recuperação de baralhos/turnos, idempotência, sigilo e continuação de partida aprovados.');
  }finally{
    if(server)await stop(server);
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
