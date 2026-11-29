'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'brm-v95-'));
process.env.BRMATCHED_DATA_FILE=path.join(temp,'rooms.json');
const {createServer}=require('../server/index');
async function main(){
 const http=createServer();await new Promise(r=>http.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+http.address().port;
 let checks=0;const ok=(v,msg)=>{assert(v,msg);checks++;};
 async function req(method,ep,body,token,expected=200){
  const res=await fetch(base+ep,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(token?{'authorization':'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
  let obj=await res.json();assert.equal(res.status,expected,JSON.stringify(obj));return obj;
 }
 let a,b,stream1,stream2;
 try{
  a=await req('POST','/api/rooms',{},null,201);b=await req('POST','/api/rooms/join',{roomId:a.roomId});
  const endpoint='/api/rooms/'+a.roomId;let revision=b.state.revision;
  const command=async(token,action,payload={},requestId)=>{const data={revision,action,payload};if(requestId)data.requestId=requestId;const o=await req('POST',endpoint+'/command',data,token);revision=o.state.revision;return o;};
  const sse=async token=>{
   const response=await fetch(base+endpoint+'/events?token='+token, {headers:{accept:'text/event-stream'}});
   assert.equal(response.status,200);
   ok(response.headers.get('content-type').includes('text/event-stream'),'SSE válido');
   return {response,reader:response.body.getReader()};
  };
  stream1=await sse(a.token);stream2=await sse(b.token);
  const read=async stream=>{
   const timeout=AbortSignal.timeout(6000);
   // Stream initial data may contain several events; single chunk is enough for JSON snapshot presence.
   const chunk=await Promise.race([stream.reader.read(),new Promise((_,rej)=>timeout.addEventListener('abort',()=>rej(Error('SSE timeout')), {once:true}))]);
   const data=new TextDecoder().decode(chunk.value||new Uint8Array());
   ok(data.includes('state')&&data.includes(a.roomId),'SSE entrega snapshot ao conectar');
   ok(!data.includes(a.token)&&!data.includes(b.token),'SSE não expõe credenciais');
  };
  await read(stream1);await read(stream2);
  ok((await req('GET',endpoint,null,a.token)).state.players.every(p=>p.connected),'ambos conectados');
  const hero=await command(a.token,'SELECT_HERO',{hero:'reiarthur'},'v95_select_a');
  ok(hero.state.players[0].hero==='reiarthur','atualização persistida');
  const same=await req('POST',endpoint+'/command',{revision:revision-1,action:'SELECT_HERO',payload:{hero:'reiarthur'},requestId:'v95_select_a'},a.token);
  ok(same.duplicate===true&&same.state.revision===revision,'reenvio idempotente');
  const denied=await req('GET',endpoint,null,'0'.repeat(48),403);
  ok(!!denied.error,'token incorreto rejeitado');
  await stream2.reader.cancel();
  // Node readable cancel sends remote close asynchronously.
  let disconnected=false;
  for(let i=0;i<30;i++){
   const snap=(await req('GET',endpoint,null,a.token)).state;
   if(!snap.players[1].connected){disconnected=true;break;}
   await new Promise(r=>setTimeout(r,25));
  }
  ok(disconnected,'desconexão detectada');
  stream2=await sse(b.token);
  await read(stream2);
  ok((await req('GET',endpoint,null,a.token)).state.players[1].connected,'reconexão com mesma credencial');
  const newRev=(await req('GET',endpoint,null,b.token)).state.revision;
  ok(newRev===revision,'reconexão não duplica comandos nem altera revisão');
  await command(b.token,'SELECT_HERO',{hero:'alice'},'v95_select_b');
  ok((await req('GET',endpoint,null,a.token)).state.players[1].hero==='alice','cliente 1 recebe mudança cliente 2');
  ok((await req('GET','/api/health',null,null)).version===95,'identificação V95');
  console.log('V95: '+checks+' verificações de SSE, desconexão, reconexão, revisão, idempotência e acesso aprovadas.');
 }finally{
  for(const st of [stream1,stream2]){try{await st?.reader?.cancel();}catch{}}
  await new Promise(r=>http.close(r));fs.rmSync(temp,{recursive:true,force:true});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
