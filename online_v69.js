/* V69: interface separada do jogo local; o servidor é a única fonte de verdade. */
(()=>{'use strict';const $=id=>document.getElementById(id);
let s=null,revision=0,source=null,last=null,busy=false,recovering=false;
let streamHealthy=false, recoveryTimer=null,pendingReceipt=null;
// V97.11/12: somente snapshots autoritativos; latência RTT medida por HTTP.
let networkReady=false, latencyMs=null, latencyTimer=null, pingInFlight=false;
const LATENCY_INTERVAL_MS=12000;
// V97.13: contagem exibida a partir de timestamps do servidor.
// Não executa automaticamente END_TURN, preservando escolhas de cartas pendentes.
let serverTimeOffset=0, turnClock=null, turnClockInterval=null;
function formatClock(seconds){const n=Math.max(0,Math.ceil(seconds));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function updateTurnClock(){
 const panel=$('online-turn-clock'),label=$('online-turn-time');if(!panel||!label)return;
 const clock=turnClock;
 if(!clock||!clock.seconds||!clock.startedAt){panel.hidden=true;return;}
 panel.hidden=false;
 const remaining=(clock.startedAt+clock.seconds*1000-(Date.now()+serverTimeOffset))/1000;
 label.textContent=remaining<=0?'TEMPO ESGOTADO':formatClock(remaining);
 panel.dataset.expired=String(remaining<=0);
}
function applyTurnClock(state){
 turnClock=state?.turnClock||null;
 if(Number.isFinite(turnClock?.serverNow))serverTimeOffset=turnClock.serverNow-Date.now();
 updateTurnClock();
 if(!turnClockInterval)turnClockInterval=setInterval(()=>{if(!document.hidden)updateTurnClock();},1000);
}

function latencyView(){
 const el=$('online-latency');if(!el)return;
 el.textContent=latencyMs===null?'Ping: —':`Ping: ${latencyMs} ms`;
 el.dataset.quality=latencyMs===null?'unknown':latencyMs<120?'good':latencyMs<300?'medium':'slow';
}
async function measureLatency(){
 if(pingInFlight || !s || !networkReady || document.hidden)return;
 pingInFlight=true;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),6000);
 const start=performance.now();
 try{
  const response=await fetch('/api/health',{cache:'no-store',signal:controller.signal});
  if(!response.ok)throw Error('Ping HTTP indisponível');
  const result=await response.json();
  if(!result.ok)throw Error('Servidor indisponível');
  latencyMs=Math.max(0,Math.round(performance.now()-start));
 }catch{latencyMs=null;}
 finally{clearTimeout(timeout);pingInFlight=false;latencyView();}
}
function beginLatency(){if(!latencyTimer)latencyTimer=setInterval(measureLatency,LATENCY_INTERVAL_MS);measureLatency();}
function disableUnsafeActions(){
 for(const id of ['ready','start','hero','online-map','turn-clock-config','maneuver','maneuver-boost','move','end-move','attack','scheme','defend','no-defense','attack-boost','skip-boost','discard','end-turn','place','set-alice-size','decision-submit']){
  const control=$(id);if(control && !networkReady)control.disabled=true;
 }
}

// Não criar uma nova ação quando ainda não sabemos se a anterior foi aplicada.
async function reconcilePending(){
 if(!s||!pendingReceipt)return false;
 const requestId=pendingReceipt;
 try{
  const receipt=await api('/api/rooms/'+s.roomId+'/requests/'+encodeURIComponent(requestId));
  if(receipt.state)show(receipt.state);
  if(receipt.accepted){
   storePending(null);
   status('Jogada anterior confirmada pelo servidor. Estado sincronizado; pode continuar.');
  }else{
   // Ainda não há recibo. Ação não será reenviada automaticamente,
   // evitando jogar de surpresa após o usuário perder conexão.
   storePending(null);
   status('Jogada anterior não confirmada. Estado atualizado: confira o tabuleiro antes de tentar novamente.');
  }
  return true;
 }catch(e){
  connection('retrying','Conferindo jogada pendente…');
  status('Conexão instável: verificando se sua última jogada foi aplicada. Não envie outra ação.');
  return false;
 }
}
// V81: preserve controles, zoom e seleção entre eventos SSE.
let boardReady=false,boardCells=[],renderedHandKey=null,renderedHandSeat=null,currentMapId=null,lastRenderedMatchRevision=-1,lastRenderedPublicLogKey=null,activeUnitByNode=new Map();
let lastStatusKind=null;
function connection(kind,message){
 networkReady=(kind==='connected'||kind==='http');
 if(!networkReady){latencyMs=null;latencyView();}
 if(lastStatusKind!==kind)window.BRMatchedExtraFX?.connection(kind);
 lastStatusKind=kind;
 const el=$('connection-state');
 if(el){el.dataset.state=kind;el.textContent=message;}
 disableUnsafeActions();
}
function resetArenaCache(){boardReady=false;boardCells=[];currentMapId=null;renderedHandKey=null;renderedHandSeat=null;lastRenderedMatchRevision=-1;lastRenderedPublicLogKey=null;activeUnitByNode=new Map();
 const zoom=$('online-card-zoom');if(zoom)zoom.hidden=true;
 window.BRMatchedOnlineFX?.reset();
}

const SESSION_KEY='brmatched.v69.session';
const PENDING_KEY='brmatched.online.pending-command';
function storePending(id){
 pendingReceipt=id||null;
 if(id&&s)sessionStorage.setItem(PENDING_KEY,JSON.stringify({roomId:s.roomId,seat:s.seat,requestId:id}));
 else sessionStorage.removeItem(PENDING_KEY);
}
function recoverSavedPending(){
 try{const saved=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
 if(saved?.roomId===s?.roomId&&saved.seat===s.seat&&/^[a-zA-Z0-9_-]{8,80}$/.test(saved.requestId))pendingReceipt=saved.requestId;
 else storePending(null);
 }catch{storePending(null);}
}

function requestId(){return 'r'+(globalThis.crypto?.randomUUID?.().replaceAll('-','')||String(Date.now())+Math.random().toString(36).slice(2));}
const nick={medusa:'Medusa',reiarthur:'Rei Arthur',arthur:'Rei Arthur',alice:'Alice',sinbad:'Sinbad'};
const portraits={
 medusa:'HABILIDADES/medusa_habilidade.png',
 arthur:'HABILIDADES/arthur_habilidade.png',
 reiarthur:'HABILIDADES/arthur_habilidade.png',
 alice:'HABILIDADES/alice_habilidade.png',
 sinbad:'HABILIDADES/sinbad_habilidade.png'
};
const tokenImgs={medusa:'LAYOUT/ICONES DOS HEROIS/medusa.png',arthur:'LAYOUT/ICONES DOS HEROIS/arthur.png',
 alice:'LAYOUT/ICONES DOS HEROIS/alice.png',sinbad:'LAYOUT/ICONES DOS HEROIS/sinbad.png',
 'Harpias':'LAYOUT/ICONES DOS HEROIS/harpias.png','Merlin':'LAYOUT/ICONES DOS HEROIS/merlin.png',
 'Coelho Raivoso':'LAYOUT/ICONES DOS HEROIS/jaguadarte.png','Marujo':'LAYOUT/ICONES DOS HEROIS/marujo.png'};
function imgPath(path){return path?String(path).split('/').map(encodeURIComponent).join('/'):'';}
function safeImage(el,path){const next=imgPath(path);if(el.getAttribute('src')===next)return;el.onerror=()=>{el.style.visibility='hidden';};el.style.visibility='visible';el.src=next;}
function status(x){$('status').textContent=x;}
async function api(path,method='GET',body){const h={'Accept':'application/json'};if(body)h['Content-Type']='application/json';if(s)h.Authorization='Bearer '+s.token;const resp=await fetch(path,{method,headers:h,body:body?JSON.stringify(body):undefined,cache:'no-store'});const obj=await resp.json();if(!resp.ok)throw Error(obj.error||'Falha da rede');return obj;}
async function invoke(fn){
 if(busy)return;
 if(pendingReceipt){await reconcilePending();if(pendingReceipt)return;}
 busy=true;
 try{await fn();}catch(e){
  if(!pendingReceipt)status('⚠ '+e.message);
  if(s){try{const r=await api('/api/rooms/'+s.roomId);show(r.state);}catch{}}
 }finally{busy=false;}
}
async function action(a,p={}){
 if(!s)return;
 if(!networkReady)throw Error('Conexão não confirmada: aguarde a recuperação do estado antes de jogar.');
 const packet={revision,action:a,payload:p,requestId:requestId()};
 // Uma tentativa automática com o mesmo ID é segura: o servidor impede
 // execução duplicada. Se perder conexão, sincronize antes de jogar.
 let r;
 try{r=await api('/api/rooms/'+s.roomId+'/command','POST',packet);}
 catch(e){
  if(e instanceof TypeError){
   // Repetição com o MESMO requestId: servidor aplica no máximo uma vez.
   try{r=await api('/api/rooms/'+s.roomId+'/command','POST',packet);}
   catch(inner){
    storePending(packet.requestId);
    await reconcilePending();
    if(pendingReceipt)throw Error('Não foi possível confirmar a jogada; aguardando reconexão.');
    return;
   }
  }else{
   // Conflito 409 e erros de validação não são perda de resposta.
   // Atualize o snapshot, sem repetir uma ação rejeitada.
   await recover();throw e;
  }
 }
 if(r.state)show(r.state);
}
function show(state){if(!s||state.roomId!==s.roomId||state.revision<revision)return;revision=state.revision;last=state;$('entry').hidden=true;$('lobby').hidden=false;$('room').textContent=s.roomId;$('seat').textContent=s.seat;
applyTurnClock(state);$('turn-clock-config').value=String(state.turnClock?.seconds||0);$('turn-clock-config').disabled=s.seat!==1||!!state.match||state.players.some(p=>p?.ready);
$('online-map').value=state.mapId||'marmoreal';$('online-map').disabled=s.seat!==1||!!state.match||state.players.some(p=>p?.ready);
$('players').textContent=state.players.map((p,i)=>'Jogador '+(i+1)+': '+(p?(nick[p.hero]||'Sem herói')+(p.ready?' · Pronto':' · Aguardando')+(p.connected?' · ● Conectado':' · ○ Reconectando / ausente'):'Vaga livre')).join('\n');
const mine=state.players[s.seat-1];$('hero').value=mine?.hero||'';$('hero').disabled=!!mine?.ready||!!state.match;$('ready').disabled=!mine?.hero||!!state.match;$('ready').textContent=mine?.ready?'Cancelar pronto':'Confirmar pronto';$('start').hidden=!state.bothReady||!!state.match;
const matchWasHidden=$('match').hidden;$('match').hidden=!state.match;if(state.match){
  // V97.14: recibos HTTP/SSE podem repetir a MESMA revisão.
  // Não refazer dezenas de nós SVG, cartas ou FX se nada mudou no jogo.
  if(lastRenderedMatchRevision!==state.revision || matchWasHidden){
   drawMatch(state.match);window.BRMatchedOnlineFX?.update(state,s.seat);
   if(matchWasHidden)window.BRMatchedExtraFX?.onlineStart();
   window.BRMatchedAudio?.onlineState(state,s.seat);
   lastRenderedMatchRevision=state.revision;
  }
 } status(state.match?.choice?.waiting?'Aguardando o outro jogador decidir um efeito especial…':state.message);if(streamHealthy)connection('connected','Eventos em tempo real conectados');disableUnsafeActions();}
function svg(tag,attrs,text=''){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);n.textContent=text;return n;}
function drawMatch(m){
const map=m.board; if(!map||!Array.isArray(map.nodes)||!Array.isArray(map.edges))throw Error('Geometria do servidor ausente');
const points=map.nodes.map(n=>[n.x,n.y]),edges=map.edges;
if(currentMapId!==map.id){resetArenaCache();currentMapId=map.id;const board=$('board');board.style.backgroundImage=map.id==='sarpedon'?"url('LAYOUT/MAPAS/SARPEDON.png')":"url('LAYOUT/MAPAS/MARMOREAL.png')";board.setAttribute('aria-label','Mapa '+map.name+' com '+points.length+' casas');$('destination').max=String(points.length-1);$('online-map-title').textContent='Mapa '+map.name+' — estado oficial do servidor';}
$('phase').textContent=m.phase;
for(const pp of m.players){
  const image=$('ability-p'+pp.seat),info=$('hero-info-p'+pp.seat);
  safeImage(image,portraits[pp.hero]);
  const hero=pp.units[0];
  info.textContent=`${nick[pp.hero]||pp.hero} — ${hero?.hp??0}/${hero?.maxHp??0} PV · ${pp.handCount} cartas na mão`;
  if(pp.hero==='alice')info.textContent+=pp.size==='BIG'?' · GIGANTE':' · PEQUENA';
}
$('turn-label').textContent=m.phase==='SETUP'?'Colocação: Jogador '+m.setup?.seat+' · '+m.setup?.name+' '+m.setup?.index:m.phase==='FINISHED'?'Vencedor: '+m.winner:'Turno: jogador '+m.turn+' · ações: '+m.actions+(m.pending?.stage==='PRE_BOOST'?' · Arthur escolhe reforço secreto':m.pending?.stage==='BOOST'?' · cartas reveladas: aguardando reforço':m.pending?' · aguardando defesa':'');
const own=m.players[s.seat-1],enemy=m.players[2-s.seat],all=m.players.flatMap(p=>p.units.map(u=>({...u,seat:p.seat})));
// V97.16: índice por posição construído apenas uma vez por revisão,
// evitando buscar cada miniatura entre todos os combatentes.
activeUnitByNode=new Map(all.filter(u=>u.hp>0&&u.pos>=0).map(u=>[u.pos,u]));
const board=$('board');
if(!boardReady){
 board.replaceChildren();boardCells=[];
 for(const [a,b] of edges){const [x1,y1]=points[a],[x2,y2]=points[b];board.appendChild(svg('line',{x1,y1,x2,y2}));}
 points.forEach(([cx,cy],i)=>{
  const cell=svg('g',{'class':'online-board-cell','data-node':i,'tabindex':'0','role':'button','aria-label':'Casa '+i});
  const circle=svg('circle',{cx,cy,r:16});
  const token=svg('image',{x:cx-17,y:cy-17,width:34,height:34,class:'token-art'});
  token.style.display='none';
  const label=svg('text',{x:cx,y:cy+24,class:'node-label'},String(i));
  cell.append(circle,token,label);
  cell.addEventListener('click',()=>pickCell(i));
  cell.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickCell(i);}});
  board.appendChild(cell);boardCells.push({cell,circle,token});
 });
 boardReady=true;
}
function pickCell(i){
 $('destination').value=i;
 const active=activeUnitByNode.get(i);
 if(active){
  const field=active.seat===s.seat?'my-unit':'enemy-unit';
  const sel=$(field);
  if(Array.from(sel.options).some(o=>o.value===active.id))sel.value=active.id;
 }
 const tip=$('selected-cell');if(tip)tip.textContent='Casa '+i+(active?' · '+active.name+' (J'+active.seat+')':' · livre');
 for(const [n,entry] of boardCells.entries())entry.circle.classList.toggle('selected-destination',n===i);
}
const selected=Number($('destination').value);
boardCells.forEach(({cell,circle,token},i)=>{
 const unit=activeUnitByNode.get(i);
 circle.setAttribute('r',unit?'21':'16');
 circle.setAttribute('class',unit?(unit.seat===s.seat?'my-unit':'occupied'):'');
 circle.classList.toggle('selected-destination',selected===i);
 cell.setAttribute('aria-label',`Casa ${i}${unit?' · '+unit.name+', '+unit.hp+' pontos de vida, jogador '+unit.seat:' · livre'}`);
 const img=unit?tokenImgs[unit.hero?m.players[unit.seat-1].hero:unit.name]:null;
 if(img){const url=imgPath(img);if(token.getAttribute('href')!==url)token.setAttribute('href',url);token.style.display='';}
 else{token.removeAttribute('href');token.style.display='none';}
});
$('units').textContent=m.players.map(p=>'J'+p.seat+' '+nick[p.hero]+': '+p.units.map(u=>u.name+' ('+u.hp+' PV, casa '+u.pos+')').join(', ')).join('  |  ');
function setOpts(sel,items){
 // Preserva o menu aberto/foco durante eventos SSE sem alteração dos valores.
 const key=JSON.stringify(items);
 if(sel.dataset.optionsKey===key)return;
 const previous=sel.value;sel.replaceChildren();sel.dataset.optionsKey=key;
 for(const [id,label] of items){const opt=document.createElement('option');opt.value=id;opt.textContent=label;sel.appendChild(opt);}
 if(items.some(([id])=>id===previous))sel.value=previous;
}
setOpts($('my-unit'),own.units.filter(u=>u.hp>0).map(u=>[u.id,u.name+' na casa '+u.pos]));setOpts($('enemy-unit'),enemy.units.filter(u=>u.hp>0).map(u=>[u.id,u.name+' na casa '+u.pos]));setOpts($('card'),[['','Sem defesa / sem carta'],...m.hand.map(c=>[c.id,c.name+' | '+c.type+' '+c.val])]);
const hand=$('hand');
// Um evento SSE de outro jogador não deve destruir foco, scroll e hover da sua mão.
const handKey=m.hand.map(c=>c.id+':'+c.name+':'+c.val).join('|');
if(renderedHandKey!==handKey||renderedHandSeat!==s.seat){
 renderedHandKey=handKey;renderedHandSeat=s.seat;
 const oldFocus=document.activeElement?.classList?.contains('art-hand-card')?document.activeElement.dataset.cardId:null;
 hand.replaceChildren();
 for(const c of m.hand){
  const b=document.createElement('button');b.type='button';b.className='art-hand-card';b.dataset.cardId=c.id;
  b.title=c.name+' · '+c.type+' '+c.val;
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String($('card').value===c.id));
  const pic=document.createElement('img');pic.alt=c.name;pic.loading='lazy';pic.decoding='async';pic.src=imgPath(c.img);
  pic.onerror=()=>{pic.hidden=true;b.classList.add('missing-art');};
  b.appendChild(pic);
  const label=document.createElement('span');label.textContent=c.name+' · '+c.val;b.appendChild(label);
  if($('card').value===c.id)b.classList.add('selected');
  b.addEventListener('click',()=>{
   $('card').value=c.id;
   for(const item of hand.children){const selected=item===b;item.classList.toggle('selected',selected);item.setAttribute('aria-pressed',String(selected));}
  });
  const zoom=$('online-card-zoom');
  function showZoom(){zoom.replaceChildren();const image=document.createElement('img');image.src=imgPath(c.img);image.alt=c.name;image.onerror=()=>{zoom.replaceChildren();const fallback=document.createElement('p');fallback.textContent=c.name+' · '+c.type+' '+c.val;zoom.appendChild(fallback);};zoom.appendChild(image);zoom.hidden=false;zoom.setAttribute('aria-label',c.name+' ampliada');}
  b.addEventListener('pointerenter',showZoom);b.addEventListener('focus',showZoom);
  b.addEventListener('pointerleave',()=>{zoom.hidden=true;});b.addEventListener('blur',()=>{zoom.hidden=true;});
  hand.appendChild(b);
 }
 if(oldFocus){const replacement=Array.from(hand.children).find(b=>b.dataset.cardId===oldFocus);if(replacement)replacement.focus({preventScroll:true});}
} else {
 for(const b of hand.children){const selected=b.dataset.cardId===$('card').value;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));}
}
const log=$('log');
const publicLogKey=JSON.stringify(m.publicLog);
if(lastRenderedPublicLogKey!==publicLogKey){
 lastRenderedPublicLogKey=publicLogKey;
 const wasAtBottom=log.scrollTop+log.clientHeight>=log.scrollHeight-12;
 const previousScroll=log.scrollTop;
 log.replaceChildren();
 for(const line of m.publicLog){const li=document.createElement('li');li.textContent=line;log.appendChild(li);}
 if(wasAtBottom)log.scrollTop=log.scrollHeight;else log.scrollTop=previousScroll;
}
const decision=m.choice;
const decisionPanel=$('decision-panel'),decisionSelect=$('decision-option');
decisionPanel.hidden=!decision || !!decision.waiting;
if(decision&&!decision.waiting){
  $('decision-heading').textContent='Efeito especial: '+decision.kind;
  $('decision-prompt').textContent=decision.prompt + (decision.kind==='INSPECT_ACK' ? '\n' + (decision.inspectedCards||[]).map(c=>c.name+' · '+c.type).join(' | ') : '');
  const previous=decisionSelect.value;
  const optionKey=decision.options.map(o=>o.id+':'+o.label).join('|');
  if(decisionSelect.dataset.optionKey!==optionKey){decisionSelect.dataset.optionKey=optionKey;decisionSelect.replaceChildren();}
  if(decisionSelect.options.length!==decision.options.length)decisionSelect.replaceChildren();
  for(const option of decision.options){
    if(Array.from(decisionSelect.options).some(o=>o.value===option.id))continue;
    const el=document.createElement('option');el.value=option.id;el.textContent=option.label;decisionSelect.appendChild(el);
  }
  if(decision.options.some(o=>o.id===previous))decisionSelect.value=previous;
}
const setup=m.phase==='SETUP',pending=m.pending;
const ownMovement=m.yourMovement||{active:false,allowance:null,boosted:false,moved:[]};
const canAct=m.phase==='ACTIVE'&&m.turn===s.seat&&!pending&&!decision;
const canStartAction=canAct&&!ownMovement.active&&m.actions>0;
const canMove=canAct&&ownMovement.active;
const canEndTurn=canAct&&!ownMovement.active&&m.actions===0&&own.handCount<=7;
const canDiscard=canAct&&own.handCount>7;
const movementLabel=$('movement-state');
if(movementLabel)movementLabel.textContent=m.phase==='FINISHED'?'Partida encerrada.':ownMovement.active
 ?'Manobra aberta: alcance de '+ownMovement.allowance+' casa(s). Mova os combatentes desejados e pressione Encerrar movimento.'
 :canAct&&m.actions===0&&own.handCount>7?'Descarte até ficar com 7 cartas antes de encerrar o turno.'
 :canAct&&m.actions===0?'Suas ações acabaram: encerre o turno.':'';
const canDefend=m.phase==='ACTIVE'&&!decision&&pending?.defender===s.seat&&pending?.stage==='DEFEND';const canBoost=m.phase==='ACTIVE'&&!decision&&pending?.boostSeat===s.seat&&(pending?.stage==='BOOST'||pending?.stage==='PRE_BOOST');
$('place').disabled=!!decision||!setup||m.setup?.seat!==s.seat;$('set-alice-size').disabled=!setup||own.hero!=='alice';$('alice-size').value=own.size||'BIG';$('maneuver').disabled=!canStartAction;const canManeuverBoost=canMove&&!ownMovement.boosted&&ownMovement.moved.length===0&&m.hand.length>0;$('maneuver-boost').disabled=!canManeuverBoost;$('move').disabled=!canMove||ownMovement.moved.includes($('my-unit').value);$('end-move').disabled=!canMove;$('attack').disabled=!canStartAction;$('scheme').disabled=!canStartAction;$('end-turn').disabled=!canEndTurn;$('discard').disabled=!canDiscard;$('defend').disabled=!canDefend;$('no-defense').disabled=!canDefend;$('attack-boost').disabled=!canBoost;$('skip-boost').disabled=!canBoost;$('revealed-cards').textContent=pending?.stage==='PRE_BOOST'?'Rei Arthur: escolha uma carta para reforçar em segredo, ou pule. O defensor ainda não viu o ataque.':pending?.stage==='BOOST'?'Ataque revelado: '+pending.revealedAttack?.name+' ('+pending.revealedAttack?.val+') · Defesa: '+(pending.revealedDefense?.name||'sem carta'):'';
}
async function recover(){
 if(!s||recovering)return;
 recovering=true;
 try{
  const r=await api('/api/rooms/'+s.roomId);
  show(r.state);
  if(pendingReceipt){await reconcilePending();return;}
  if(streamHealthy){status('Estado da partida recuperado do servidor.');connection('connected','Conectado novamente');}
  else {status('Estado consultado por HTTP; eventos em tempo real em reconexão.');connection('http','Conectado via HTTP · aguardando eventos');}
  beginLatency();
 }catch(e){
  if(/Sala ou credencial inválida|Sala não encontrada|404|403/.test(e.message)){
    sessionStorage.removeItem(SESSION_KEY);s=null;revision=0;last=null;storePending(null);
    if(source){source.close();source=null;}
    $('entry').hidden=false;$('lobby').hidden=true;$('match').hidden=true;
    resetArenaCache();streamHealthy=false;connection('offline','Sessão encerrada');status('Sessão expirada. Crie uma nova sala ou entre novamente.');
  }else {connection('offline','Conexão indisponível');status('Sem comunicação com o servidor. Aguardando reconexão…');}
 }finally{recovering=false;}
}
function stream(){
 if(source)source.close();
 streamHealthy=false;
 source=new EventSource('/api/rooms/'+s.roomId+'/events?token='+encodeURIComponent(s.token));
 const channel=source;
 channel.addEventListener('open',()=>{
  if(source!==channel)return;
  streamHealthy=true;connection('connected','Eventos em tempo real conectados');beginLatency();recover();
 });
 channel.addEventListener('state',e=>{
  if(source!==channel)return;
  try{
   const incoming=JSON.parse(e.data);
   // V97.11: uma revisão pulada exige novo snapshot autenticado.
   if(last && incoming.revision>revision+1){
    connection('retrying','Sincronizando atualizações perdidas…');
    recover();return;
   }
   show(incoming);
  }catch{}
 });
 channel.onerror=()=>{
  if(source!==channel)return;
  streamHealthy=false;connection('retrying','Reconectando eventos…');
  status('Eventos desconectados. A partida será sincronizada por HTTP enquanto a conexão volta.');
 };
 channel.addEventListener('expired',()=>{
  if(source!==channel)return;
  channel.close();source=null;streamHealthy=false;
  sessionStorage.removeItem(SESSION_KEY);s=null;revision=0;last=null;storePending(null);
  $('entry').hidden=false;$('lobby').hidden=true;$('match').hidden=true;
  resetArenaCache();connection('offline','Sala expirada');
  status('Sala expirada. Crie ou entre em outra sala.');
 });
 // Fallback: se o EventSource estiver indisponível, recuperar revisões
 // pela API, sem mudar a autoria das jogadas nem expor cartas adversárias.
 if(!recoveryTimer)recoveryTimer=setInterval(()=>{
  if(s&&!recovering&&!busy&&(!streamHealthy||pendingReceipt))recover();
 },4000);
}

document.addEventListener('visibilitychange',()=>{if(!document.hidden){recover();measureLatency();}});
window.addEventListener('online',()=>recover());
window.addEventListener('offline',()=>connection('offline','Sem conexão com a internet'));
function enter(r){resetArenaCache();storePending(null);streamHealthy=false;s={roomId:r.roomId,token:r.token,seat:r.seat};revision=r.state.revision;sessionStorage.setItem(SESSION_KEY,JSON.stringify(s));connection('http','Conectado via HTTP · iniciando eventos');show(r.state);stream();beginLatency();}
$('my-unit').addEventListener('change',()=>{if(last?.match)drawMatch(last.match);});
$('create').onclick=()=>invoke(async()=>enter(await api('/api/rooms','POST',{})));
$('join').onclick=()=>invoke(async()=>{const id=$('room-code').value.trim().toUpperCase();enter(await api('/api/rooms/join','POST',{roomId:id}));});
$('hero').onchange=()=>invoke(()=>action('SELECT_HERO',{hero:$('hero').value}));
$('online-map').onchange=()=>invoke(()=>action('SELECT_MAP',{mapId:$('online-map').value}));
$('turn-clock-config').onchange=()=>invoke(()=>action('SET_TURN_CLOCK',{seconds:Number($('turn-clock-config').value)}));
$('ready').onclick=()=>invoke(()=>action('SET_READY',{ready:!last.players[s.seat-1].ready}));
$('start').onclick=()=>invoke(()=>action('START_MATCH'));
$('refresh').onclick=()=>invoke(async()=>{const r=await api('/api/rooms/'+s.roomId);show(r.state);});
$('copy-room').onclick=async()=>{if(!s)return;try{await navigator.clipboard.writeText(s.roomId);status('Código da sala copiado: '+s.roomId);}catch{status('Código da sala: '+s.roomId+' — copie-o para convidar o outro jogador.');}};
const u=()=>$('my-unit').value,t=()=>Number($('destination').value),c=()=>$('card').value;
$('set-alice-size').onclick=()=>invoke(()=>action('SET_ALICE_SIZE',{size:$('alice-size').value}));
$('place').onclick=()=>invoke(()=>action('PLACE_SIDEKICK',{to:t()}));$('maneuver').onclick=()=>invoke(()=>action('MANEUVER'));$('maneuver-boost').onclick=()=>invoke(()=>action('BOOST',{cardId:c()}));
$('move').onclick=()=>invoke(()=>action('MOVE',{unitId:u(),to:t()}));$('end-move').onclick=()=>invoke(()=>action('END_MOVE'));
$('attack').onclick=()=>invoke(()=>action('ATTACK',{unitId:u(),targetId:$('enemy-unit').value,cardId:c()}));
$('scheme').onclick=()=>invoke(()=>action('SCHEME',{unitId:u(),cardId:c()}));
$('attack-boost').onclick=()=>invoke(()=>action('ATTACK_BOOST',{cardId:c()||null}));$('skip-boost').onclick=()=>invoke(()=>action('ATTACK_BOOST',{cardId:null}));
$('defend').onclick=()=>invoke(()=>action('DEFEND',{cardId:c()}));$('no-defense').onclick=()=>invoke(()=>action('DEFEND',{cardId:null}));
$('decision-submit').onclick=()=>invoke(()=>action('MAKE_CHOICE',{optionId:$('decision-option').value}));
$('discard').onclick=()=>invoke(()=>action('DISCARD_TO_LIMIT',{cardId:c()}));$('end-turn').onclick=()=>invoke(()=>action('END_TURN'));
try{const old=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');if(old?.roomId&&old.token){s=old;recoverSavedPending();invoke(async()=>{const r=await api('/api/rooms/'+s.roomId);revision=r.state.revision;connection('http','Sessão recuperada via HTTP');show(r.state);stream();beginLatency();if(pendingReceipt)await reconcilePending();});}else status('Crie uma sala ou entre com o código.');}catch{status('Crie uma sala ou entre com o código.');}
})();
