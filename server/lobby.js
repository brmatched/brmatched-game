'use strict';
/* BRMATCHED V65 — lobby autoritativo, sem executar regras de combate.
   Estado secreto (tokens) nunca é enviado no snapshot público. */
const {randomBytes} = require('node:crypto');
const matchEngine=require('./match');
const store=require('./persistence_v76');
const HEROES = Object.freeze(['medusa', 'reiarthur', 'alice', 'sinbad']);
const LIMIT = 60;
const TTL_MS = 2 * 60 * 60 * 1000;
const REQUEST_CACHE_LIMIT = 64;
const TURN_CLOCK_CHOICES = Object.freeze([0,60,120,180,300]); // 0 = sem cronômetro // últimas ações identificadas por jogador
const rooms = new Map();
function serializedRooms(){
 return [...rooms.values()].map(r=>({id:r.id,revision:r.revision,lastTouch:r.lastTouch,mapId:r.mapId||'marmoreal',
   turnSeconds:r.turnSeconds||0,turnStartedAt:r.turnStartedAt||null,
   players:r.players.map(p=>p?{seat:p.seat,token:p.token,hero:p.hero,ready:p.ready,
     requests:[...p.requests.entries()]}:null),match:r.match}));
}
function persist(){store.save(serializedRooms());}
function recover(){
 const now=Date.now(), records=store.load();let restored=0,expired=0;
 for(const r of records){
   if(!r||typeof r.id!=='string'||!/^[A-F0-9]{10}$/.test(r.id)||
       !Number.isSafeInteger(r.revision)||r.revision<0||
       !Number.isFinite(r.lastTouch)||!Array.isArray(r.players)||r.players.length!==2)
     throw new Error('Sala persistida inválida');
   if(now-r.lastTouch>TTL_MS){expired++;continue;}
   if(rooms.has(r.id))throw new Error('Sala duplicada no disco');
   const players=r.players.map((x,i)=>{
     if(x===null)return null;
     if(!x||x.seat!==i+1||typeof x.token!=='string'||!/^[a-f0-9]{48}$/.test(x.token)||
         (x.hero!==null&&!HEROES.includes(x.hero))||typeof x.ready!=='boolean'||!Array.isArray(x.requests))
       throw new Error('Jogador persistido inválido');
     return {seat:x.seat,token:x.token,hero:x.hero,ready:x.ready,connections:0,
       requests:new Map(x.requests.slice(-REQUEST_CACHE_LIMIT))};
   });
   const mapId=r.mapId||r.match?.mapId||'marmoreal';
   if(!matchEngine.MAPS[mapId]||(r.match&&r.match.mapId&&r.match.mapId!==mapId))throw new Error('Mapa persistido inválido');
   if(!TURN_CLOCK_CHOICES.includes(r.turnSeconds||0))throw new Error('Cronômetro persistido inválido');
   if(r.turnStartedAt!=null&&(!Number.isFinite(r.turnStartedAt)||r.turnStartedAt<0))throw new Error('Início de turno persistido inválido');
   const match=r.match?matchEngine.restoreMatch(r.match):null;
   rooms.set(r.id,{id:r.id,revision:r.revision,lastTouch:r.lastTouch,mapId,turnSeconds:r.turnSeconds||0,turnStartedAt:r.turnStartedAt||null,players,match,listeners:new Set()});restored++;
 }
 if(expired)persist();
 return {restored,expired};
}
// A recuperação só acontece na inicialização, antes de aceitar conexões.
const recovery=recover();
const code = () => randomBytes(5).toString('hex').toUpperCase();
const token = () => randomBytes(24).toString('hex');
function error(message, status=400) { const e=new Error(message); e.status=status; return e; }
function prune() {
  const now = Date.now();
  let changed=false;
  for (const [id,room] of rooms) if (now-room.lastTouch>TTL_MS) {
    for(const listener of room.listeners) listener(null, true);
    rooms.delete(id);changed=true;
  }
  if(changed)persist();
}
function snapshot(room,seat=null) {
  return Object.freeze({version:2,roomId:room.id,mapId:room.mapId||'marmoreal',revision:room.revision,phase:room.match?.phase||'LOBBY',
    turnClock:{seconds:room.turnSeconds||0,startedAt:room.match?.phase==='ACTIVE'?(room.turnStartedAt||null):null,serverNow:Date.now(),mode:'advisory'},
    players:room.players.map(p=>p ? {seat:p.seat,hero:p.hero,ready:p.ready,connected:p.connections>0} : null),
    bothReady:room.players.every(Boolean)&&room.players.every(p=>p.ready),
    match:room.match&&seat?matchEngine.view(room.match,seat):null,
    message:room.match?'Mapa '+(room.mapId||'marmoreal')+' sincronizado; regras validadas pelo servidor.':'Lobby online aguardando início da partida.'});
}
// V97.15: no mesmo broadcast, reutiliza o snapshot por assento.
// A mão do jogador continua privativa; não há cache entre revisões.
function send(room) {
 const seatViews=new Map();
 for(const listener of [...room.listeners]){
  const seat=listener.seat;
  if(!seatViews.has(seat))seatViews.set(seat,snapshot(room,seat));
  listener(seatViews.get(seat),false);
 }
}
function roomWithToken(id,secret) {
  prune();
  const room=rooms.get(id);
  if (!room || typeof secret!=='string') throw error('Sala ou credencial inválida',404);
  const player=room.players.find(p=>p?.token===secret);
  if (!player) throw error('Sala ou credencial inválida',403);
  return {room,player};
}
function create() {
  prune();
  if(rooms.size>=LIMIT) throw error('Limite de salas atingido',503);
  let id; do{id=code();}while(rooms.has(id));
  const first={seat:1,token:token(),hero:null,ready:false,connections:0,requests:new Map()};
  const room={id,revision:0,players:[first,null],mapId:'marmoreal',turnSeconds:0,turnStartedAt:null,listeners:new Set(),match:null,lastTouch:Date.now()};
  rooms.set(id,room);
  try{persist();}catch(e){rooms.delete(id);throw e;}
  return {roomId:id,token:first.token,seat:1,state:snapshot(room)};
}
function join(id) {
  prune();
  if(typeof id!=='string'|| !/^[A-F0-9]{10}$/.test(id)) throw error('Código de sala inválido');
  const room=rooms.get(id);
  if(!room) throw error('Sala não encontrada',404);
  if(room.players[1]) throw error('Sala já está completa',409);
  const player={seat:2,token:token(),hero:null,ready:false,connections:0,requests:new Map()};
  const oldRev=room.revision,oldTouch=room.lastTouch;
  room.players[1]=player; room.revision++;room.lastTouch=Date.now();
  try{persist();}catch(e){room.players[1]=null;room.revision=oldRev;room.lastTouch=oldTouch;throw e;}
  send(room);
  return {roomId:id,token:player.token,seat:2,state:snapshot(room)};
}
function getState(id,secret){const {room,player}=roomWithToken(id,secret);return {seat:player.seat,state:snapshot(room,player.seat)};}
// Consulta autenticada do recibo: reconcilia uma ação cujo POST foi
// confirmado pelo servidor, mas cuja resposta se perdeu na rede.
// Nunca revela a mão, o payload ou o histórico privado do adversário.
function getRequestStatus(id,secret,requestId){
 const {room,player}=roomWithToken(id,secret);
 if(typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(requestId))throw error('Identificador de requisição inválido',400);
 const receipt=player.requests.get(requestId);
 return {accepted:!!receipt,requestId,revision:room.revision,state:snapshot(room,player.seat)};
}
function command(id,secret,expectedRevision,action,payload,requestId=null) {
  const {room,player}=roomWithToken(id,secret);
  // Resposta perdida: mesma ação + mesmo identificador retorna o estado atual
  // sem executar novamente. A cache é individual e nunca armazena cartas.
  if(requestId!==null) {
    if(typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(requestId))throw error('Identificador de requisição inválido',400);
    const previous=player.requests.get(requestId);
    if(previous){
      if(previous.action!==action||previous.revision!==expectedRevision||previous.payload!==JSON.stringify(payload))
        throw error('Identificador reutilizado com outro comando',409);
      return {seat:player.seat,state:snapshot(room,player.seat),duplicate:true};
    }
  }
  const preCommand={revision:room.revision,lastTouch:room.lastTouch,
    mapId:room.mapId,turnSeconds:room.turnSeconds,turnStartedAt:room.turnStartedAt,match:room.match?JSON.parse(JSON.stringify(room.match)):null,
    players:room.players.map(p=>p?{...p,requests:new Map(p.requests)}:null)};
  const originalRevision=room.revision;
  const storedAction=JSON.stringify(payload);
  const previousPhase=room.match?.phase||null, previousTurn=room.match?.turn||null;
  // Garantia de atomicidade: um efeito que falha parcialmente não pode
  // consumir cartas nem causar danos antes do erro. Métodos da geometria
  // são propriedades não enumeráveis, preservadas no objeto original.
  try {
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision!==room.revision) {
    throw error('Estado desatualizado. Atualize a sala e tente novamente.',409);
  }
  if(room.match && ['SELECT_HERO','SET_READY','START_MATCH','SELECT_MAP','SET_TURN_CLOCK'].includes(action)) throw error('Partida já iniciada',409);
  if(action==='START_MATCH') {
    if(!room.players.every(Boolean)||!room.players.every(p=>p.ready))throw error('Ambos precisam estar prontos');
    room.match=matchEngine.makeMatch(room.players[0],room.players[1],room.mapId||'marmoreal');
  } else if(action==='PLACE_SIDEKICK'||['SET_ALICE_SIZE','MANEUVER','MOVE','END_MOVE','ATTACK','DEFEND','END_TURN','DISCARD_TO_LIMIT','BOOST','ATTACK_BOOST','SCHEME','MAKE_CHOICE'].includes(action)) {
    if(!room.match)throw error('Partida não iniciada',501);
    matchEngine.command(room.match,player.seat,action,payload);
  } else if(action==='SET_TURN_CLOCK') {
    if(player.seat!==1)throw error('Somente o criador da sala define o cronômetro',403);
    if(!payload||!TURN_CLOCK_CHOICES.includes(payload.seconds))throw error('Duração de turno inválida',422);
    if(room.players.some(p=>p?.ready))throw error('Desmarque pronto antes de alterar o cronômetro',409);
    room.turnSeconds=payload.seconds;
  } else if(action==='SELECT_MAP') {
    if(!payload||!matchEngine.MAPS[payload.mapId])throw error('Mapa inválido');
    if(player.seat!==1)throw error('Somente o criador da sala escolhe o mapa',403);
    room.mapId=payload.mapId;
    room.players.forEach(p=>{if(p)p.ready=false;});
  } else if(action==='SELECT_HERO') {
    if(!payload || !HEROES.includes(payload.hero)) throw error('Herói inválido');
    player.hero=payload.hero;player.ready=false;
  } else if(action==='SET_READY') {
    if(!payload||typeof payload.ready!=='boolean') throw error('Pronto inválido');
    if(payload.ready&&!player.hero) throw error('Selecione um herói antes de confirmar');
    player.ready=payload.ready;
  } else if(action==='LEAVE') {
    if(room.match&&room.match.phase!=='FINISHED'){
      room.match.phase='FINISHED';room.match.winner=3-player.seat;room.match.pending=null;
      room.match.log.push('Jogador '+player.seat+' abandonou a partida');
    }
    room.players[player.seat-1]=null;
    for(const l of [...room.listeners]) if(l.seat===player.seat){
      room.listeners.delete(l);l(null,true);
    }
    if(room.players.every(p=>!p)) {rooms.delete(id);persist();return {left:true};}
  } else if(['PASS'].includes(action)) {
    throw error('Este comando ainda não é suportado pelo motor online.',501);
  } else {
    throw error('Ação não reconhecida');
  }
  // V97.13: relógio oficial reinicia apenas quando um turno realmente muda.
  // A fase SETUP não consome tempo; expiração é aviso, nunca executa cartas ou passa a vez.
  if(room.match?.phase==='ACTIVE' &&
      (previousPhase!=='ACTIVE'||room.match.turn!==previousTurn||!room.turnStartedAt)) room.turnStartedAt=Date.now();
  if(room.match?.phase!=='ACTIVE')room.turnStartedAt=null;
  room.revision++;room.lastTouch=Date.now();
  if(requestId!==null){
    player.requests.set(requestId,{action,revision:originalRevision,payload:storedAction});
    while(player.requests.size>REQUEST_CACHE_LIMIT)player.requests.delete(player.requests.keys().next().value);
  }
  persist();
  send(room);
  return {seat:player.seat,state:snapshot(room,player.seat)};
  }catch(e){
    room.revision=preCommand.revision;room.lastTouch=preCommand.lastTouch;room.mapId=preCommand.mapId;
    room.turnSeconds=preCommand.turnSeconds;room.turnStartedAt=preCommand.turnStartedAt;
    room.match=preCommand.match?matchEngine.restoreMatch(preCommand.match):null;
    room.players=preCommand.players;
    if(!rooms.has(id))rooms.set(id,room);
    throw e;
  }
}
function subscribe(id,secret,listener) {
  const {room,player}=roomWithToken(id,secret);
  player.connections++;
  listener.seat=player.seat;
  room.listeners.add(listener);
  send(room);
  let closed=false;
  return () => {
    if(closed)return;closed=true;
    room.listeners.delete(listener);
    player.connections=Math.max(0,player.connections-1);
    if(rooms.has(id))send(room);
  };
}
module.exports={HEROES,create,join,getState,getRequestStatus,command,subscribe,prune,snapshot,roomWithToken,recovery,persistencePath:store.FILE};
