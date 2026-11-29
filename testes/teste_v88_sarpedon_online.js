'use strict';
const assert=require('node:assert/strict');
const TEMP_DATA=mkTempData();
function mkTempData(){const f=require('node:fs'),os=require('node:os'),path=require('node:path');const root=f.mkdtempSync(path.join(os.tmpdir(),'brm-v88-'));process.env.BRMATCHED_DATA_FILE=path.join(root,'rooms.json');return root;}
const {createServer}=require('../server/index');
const {RULES,MAPS}=require('../server/match');
const {mkdtempSync,rmSync}=require('node:fs');
const os=require('node:os'),path=require('node:path');
// The caller should provide isolated BRMATCHED_DATA_FILE to avoid production room mutations.
async function run(){
 const http=createServer();await new Promise(r=>http.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+http.address().port;let checks=0;
 const assertIt=(x,msg)=>{assert(x,msg);checks++};
 try{
  async function request(method,endpoint,data,token,expected=200){const response=await fetch(url+endpoint,{method,headers:{...(data?{'content-type':'application/json'}:{}),...(token?{'authorization':'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined});let j=await response.json();assert.equal(response.status,expected,JSON.stringify(j));return j;}
  let c=await request('POST','/api/rooms',{},null,201);let d=await request('POST','/api/rooms/join',{roomId:c.roomId});let rev=d.state.revision;
  const id=c.roomId, tokens=[c.token,d.token];
  const call=async(seat,action,payload={},expect=200)=>{let out=await request('POST',`/api/rooms/${id}/command`,{revision:rev,action,payload},tokens[seat-1],expect);if(out.state)rev=out.state.revision;return out};
  assertIt(c.state.mapId==='marmoreal','padrão preservado');
  assertIt((await call(2,'SELECT_MAP',{mapId:'sarpedon'},403)).error,'convidado não pode trocar mapa');
  assertIt((await call(1,'SELECT_MAP',{mapId:'nope'},400)).error,'mapa inválido rejeitado');
  assertIt((await call(1,'SELECT_MAP',{mapId:'sarpedon'})).state.mapId==='sarpedon','sarpedon selecionado');
  await call(1,'SELECT_HERO',{hero:'medusa'});await call(2,'SELECT_HERO',{hero:'medusa'});
  await call(1,'SET_READY',{ready:true});await call(2,'SET_READY',{ready:true});
  assertIt((await call(1,'SELECT_MAP',{mapId:'marmoreal'})).state.bothReady===false,'mudança cancela ready');
  assertIt((await request('GET',`/api/rooms/${id}`,null,tokens[1])).state.mapId==='marmoreal','mapa sincronizado');
  await call(1,'SELECT_MAP',{mapId:'sarpedon'});await call(1,'SET_READY',{ready:true});await call(2,'SET_READY',{ready:true});
  let m=(await call(1,'START_MATCH')).state.match;
  assertIt(m.mapId==='sarpedon'&&m.board.nodes.length===38&&m.board.edges.length===61,'sarpedon é usado no estado, não só na interface');
  assertIt(m.players[0].units[0].pos===11&&m.players[1].units[0].pos===26,'posições de início corretas');
  assertIt((await call(1,'SELECT_MAP',{mapId:'marmoreal'},409)).error,'mapa bloqueado depois de iniciar');
  for(let i=0;m.phase==='SETUP'&&i<20;i++){
   const seat=m.setup.seat,hero=m.players[seat-1].units[0];
   const occupied=new Set(m.players.flatMap(p=>p.units.filter(u=>u.hp>0).map(u=>u.pos)));
   const node=m.board.nodes.find(n=>!occupied.has(n.id)&&n.zones.some(z=>m.board.nodes[hero.pos].zones.includes(z)));
   assertIt(!!node,'ajudante tem casa livre');m=(await call(seat,'PLACE_SIDEKICK',{to:node.id})).state.match;
  }
  assertIt(m.phase==='ACTIVE','preparação concluída no sarpedon');
  const foreign=(await request('GET',`/api/rooms/${id}`,null,tokens[1])).state.match;
  assertIt(foreign.mapId==='sarpedon'&&foreign.board.nodes.length===38,'segundo cliente recebe mesmo mapa');
  const privateCard=(await request('GET',`/api/rooms/${id}`,null,tokens[0])).state.match.hand[0].id;
  assertIt(!JSON.stringify(foreign).includes(privateCard),'privacidade mão preservada');
  let turns=0,moves=0,commands=0;
  while(m.phase!=='FINISHED'&&turns<120){
   if(m.choice){if(m.choice.waiting)throw Error('Escolha travada');m=(await call(m.choice.seat,'MAKE_CHOICE',{optionId:m.choice.options[0].id})).state.match;continue;}
   const seat=m.turn;
   if(m.actions>0){m=(await call(seat,'MANEUVER')).state.match;commands++;if(m.phase==='FINISHED')break;m=(await call(seat,'END_MOVE')).state.match;commands++;moves++;}
   else {const own=(await request('GET',`/api/rooms/${id}`,null,tokens[seat-1])).state.match;
    if(own.hand.length>7){m=(await call(seat,'DISCARD_TO_LIMIT',{cardId:own.hand[0].id})).state.match;commands++;}
    else {m=(await call(seat,'END_TURN')).state.match;commands++;turns++;}
   }
  }
  assertIt(m.phase==='FINISHED','partida completa online Sarpedon');
  assertIt([0,1,2].includes(m.winner),'vencedor registrado');
  console.log('V88: '+checks+' verificações; '+turns+' turnos; '+moves+' manobras; '+commands+' ações; vencedor '+m.winner+'; PASSOU');
 }finally{await new Promise(r=>http.close(r));}
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>rmSync(TEMP_DATA,{recursive:true,force:true}));
