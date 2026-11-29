'use strict';
// Teste de reconexão: comando aplicado com resposta perdida, mesma credencial,
// isolamento entre usuários e rejeição de requestId reutilizado.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'brm-v975-'));
process.env.BRMATCHED_DATA_FILE=path.join(tmp,'salas.json');
const {createServer}=require('../server/index');
async function main(){
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 async function http(method,ep,body,token,expected=200){
  const r=await fetch(base+ep,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
  const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));return data;
 }
 try{
  const host=await http('POST','/api/rooms',{},null,201);
  const guest=await http('POST','/api/rooms/join',{roomId:host.roomId});
  const prefix='/api/rooms/'+host.roomId;
  const id='v975_lost_response_0001';
  const sent=await http('POST',prefix+'/command',{revision:guest.state.revision,action:'SELECT_HERO',payload:{hero:'medusa'},requestId:id},host.token);
  assert.equal(sent.state.players[0].hero,'medusa');
  // Simula a perda da resposta de POST: a interface consulta o recibo.
  const receipt=await http('GET',prefix+'/requests/'+id,null,host.token);
  assert.equal(receipt.accepted,true);assert.equal(receipt.revision,sent.state.revision);
  assert.equal(receipt.state.players[0].hero,'medusa');
  assert.equal((await http('GET',prefix+'/requests/'+id,null,guest.token)).accepted,false,'Recibos são individuais');
  assert.equal((await http('GET',prefix+'/requests/unseen_request_111',null,host.token)).accepted,false);
  await http('GET',prefix+'/requests/'+id,null,'0'.repeat(48),403);
  await http('GET',prefix+'/requests/'+id,null,null,404);
  await http('GET',prefix+'/requests/invalid.id',null,host.token,404);
  const again=await http('POST',prefix+'/command',{revision:guest.state.revision,action:'SELECT_HERO',payload:{hero:'medusa'},requestId:id},host.token);
  assert.equal(again.duplicate,true);assert.equal(again.state.revision,sent.state.revision);
  // Outros comandos normalmente seguem depois de sincronizar o revision.
  const next=await http('POST',prefix+'/command',{revision:sent.state.revision,action:'SELECT_HERO',payload:{hero:'alice'},requestId:'v975_new_command_0002'},guest.token);
  assert.equal(next.state.revision,sent.state.revision+1);
  assert.equal((await http('GET',prefix+'/requests/'+id,null,host.token)).revision,next.state.revision);
  console.log('V97.5: recibos isolados por jogador, reconciliação, idempotência, credenciais e revisão aprovados.');
 }finally{await new Promise(r=>server.close(r));fs.rmSync(tmp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1});
