'use strict';
const assert=require('node:assert/strict');
const {createServer}=require('../server/index');
async function run(){
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 async function req(url,method='GET',body,token){const res=await fetch(origin+url,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json()};}
 try{
  const a=(await req('/api/rooms','POST',{})).data;
  const b=(await req('/api/rooms/join','POST',{roomId:a.roomId})).data;
  const path='/api/rooms/'+a.roomId;
  async function state(token){return (await req(path,'GET',null,token)).data.state;}
  async function action(token,cmd,payload={}){return req(path+'/command','POST',{revision:(await state(token)).revision,action:cmd,payload},token);}
  assert.equal((await action(a.token,'SELECT_HERO',{hero:'alice'})).status,200);
  assert.equal((await action(b.token,'SELECT_HERO',{hero:'sinbad'})).status,200);
  assert.equal((await action(a.token,'SET_READY',{ready:true})).status,200);
  assert.equal((await action(b.token,'SET_READY',{ready:true})).status,200);
  assert.equal((await action(a.token,'START_MATCH')).status,200);
  assert.equal((await action(a.token,'SET_ALICE_SIZE',{size:'SMALL'})).status,200);
  assert.equal((await state(b.token)).match.players[0].size,'SMALL');
  assert.equal((await action(b.token,'SET_ALICE_SIZE',{size:'BIG'})).status,403);
  assert.equal((await action(a.token,'SET_ALICE_SIZE',{size:'LARGE'})).status,422);
  assert.equal((await state(b.token)).match.hand.length,5);
  assert.equal((await req('/server/effects_v70.js')).status,404);
  console.log('V70: API de tamanho da Alice, autenticação, validação e privacidade aprovadas.');
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
