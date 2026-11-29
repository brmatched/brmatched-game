'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createServer}=require('../server/index');
const root=path.join(__dirname,'..');
async function main(){
 const page=fs.readFileSync(path.join(root,'online.html'),'utf8');
 const ui=fs.readFileSync(path.join(root,'online_v69.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'online_v74.css'),'utf8');
 for(const id of ['decision-panel','decision-option','decision-submit','ability-p1','ability-p2','board','hand','hero-info-p1','hero-info-p2'])assert(page.includes(`id="${id}"`),id);
 for(const prop of ['tokenImgs','portraits','art-hand-card','boostSeat'])assert(ui.includes(prop),prop);
 assert(css.includes("LAYOUT/MAPAS/MARMOREAL.png"));
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;const base=`http://127.0.0.1:${port}`;
 async function req(url,method='GET',body=null,token=null){
   const res=await fetch(base+url,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   return {status:res.status,data:await res.json()};
 }
 try{
   const health=await req('/api/health');assert.equal(health.data.version>=76,true);
   const created=await req('/api/rooms','POST',{});assert.equal(created.status,201);
   const code=created.data.roomId,p1=created.data.token;
   const joined=await req('/api/rooms/join','POST',{roomId:code});const p2=joined.data.token;
   let r=await req(`/api/rooms/${code}`,'GET',null,p1);
   for(const [seat,hero,token] of [[1,'medusa',p1],[2,'alice',p2]]){
     let x=await req(`/api/rooms/${code}`,'POST',null,token); // invalid endpoint expected 405
     assert(x.status===405);
     r=await req(`/api/rooms/${code}`,'GET',null,token);
     const chosen=await req(`/api/rooms/${code}/command`,'POST',{revision:r.data.state.revision,action:'SELECT_HERO',payload:{hero}},token);
     assert.equal(chosen.status,200);r=chosen;
   }
   for(const token of [p1,p2]){
     r=await req(`/api/rooms/${code}`,'GET',null,token);
     const ready=await req(`/api/rooms/${code}/command`,'POST',{revision:r.data.state.revision,action:'SET_READY',payload:{ready:true}},token);
     assert.equal(ready.status,200);
   }
   r=await req(`/api/rooms/${code}`,'GET',null,p1);
   const started=await req(`/api/rooms/${code}/command`,'POST',{revision:r.data.state.revision,action:'START_MATCH',payload:{}},p1);
   assert.equal(started.status,200);
   const v1=(await req(`/api/rooms/${code}`,'GET',null,p1)).data.state.match;
   const v2=(await req(`/api/rooms/${code}`,'GET',null,p2)).data.state.match;
   assert.equal(v1.yourSeat,1);assert.equal(v2.yourSeat,2);
   assert.equal(v1.hand.length,5);assert.equal(v2.hand.length,5);
   assert.equal(v1.players[1].handCount,5);assert.equal(v1.players[1].hand,undefined);
   assert.equal(v2.players[0].hand,undefined);
   console.log('V74: HTTP, lobby, privacidade e estrutura da arena aprovados.');
 }finally{await new Promise(resolve=>server.close(resolve));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
