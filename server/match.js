 'use strict';
/* V69: núcleo de validação centralizado. Não executa efeitos especiais ainda.
   Ações não implementadas são rejeitadas, nunca resolvidas pelo cliente. */
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {randomInt}=require('node:crypto');
const effects=require('./effects_v70');
const choices=require('./choices_v71');
const db=fs.readFileSync(path.join(__dirname,'..','dados.js'),'utf8');
const sandbox=Object.create(null);
vm.runInNewContext(db+'\nthis.RULES={HEROES_DATA,BOARD_NODES,BOARD_EDGES,P1_START_NODE,P2_START_NODE,ARENAS_DATA};', sandbox,{timeout:1000});
const RULES=sandbox.RULES;
const MAPS=Object.freeze(Object.fromEntries(Object.entries(RULES.ARENAS_DATA).map(([id,map])=>[id,{
 id,name:map.name,image:map.image,nodes:map.nodes,edges:map.edges,startNodes:map.startNodes
}])));
function arenaOf(id){const map=MAPS[id];if(!map)err('Mapa não suportado',422);return map;}
// V97.15: pré-indexa as conexões de cada arena UMA vez por processo.
// As consultas de movimentação preservam integralmente as regras e zonas existentes.
const GRAPH=Object.freeze(Object.fromEntries(Object.entries(MAPS).map(([id,map])=>{
 const neighbors=Array.from({length:map.nodes.length},()=>[]);
 for(const [a,b] of map.edges){neighbors[a].push(b);neighbors[b].push(a);}
 return [id,Object.freeze(neighbors.map(row=>Object.freeze(row)))];
})));
function graphPathLen(neighbors,from,to,blocks){
 if(from===to)return 0;
 const queue=[[from,0]],seen=new Set([from]);
 for(let head=0;head<queue.length;head++){
  const [at,dist]=queue[head];
  for(const next of neighbors[at]||[]){
   if(seen.has(next)||blocks.has(next))continue;
   if(next===to)return dist+1;
   seen.add(next);queue.push([next,dist+1]);
  }
 }
 return Infinity;
}
function isConnectedZone(nodes, edges, a, b){
 if(a===b || !nodes[a] || !nodes[b])return false;
 const common=nodes[a].zones.filter(color=>nodes[b].zones.includes(color));
 return common.some(color=>{
  const queue=[a],seen=new Set([a]);
  while(queue.length){
   const from=queue.shift();
   for(const [x,y] of edges){
    const next=x===from?y:y===from?x:-1;
    if(next<0||seen.has(next)||!nodes[next].zones.includes(color))continue;
    if(next===b)return true;
    seen.add(next);queue.push(next);
   }
  }
  return false;
 });
}
function attachGeometry(match){
 const map=arenaOf(match.mapId||'marmoreal');
 const neighbors=GRAPH[map.id];
 const adjacent=(a,b)=>!!neighbors[a]&&neighbors[a].includes(b);
 const zone=(a,b)=>!!map.nodes[a]&&!!map.nodes[b]&&map.nodes[a].zones.some(z=>map.nodes[b].zones.includes(z));
 const setupArea=(a,b)=>isConnectedZone(map.nodes,map.edges,a,b);
 const pathLen=(from,to,blocks)=>graphPathLen(neighbors,from,to,blocks);
 Object.defineProperties(match,{adjacent:{value:adjacent,configurable:true},zone:{value:zone,configurable:true},setupArea:{value:setupArea,configurable:true},pathLen:{value:pathLen,configurable:true},nodeCount:{value:map.nodes.length,configurable:true}});
 return match;
}

const HERO=Object.fromEntries(RULES.HEROES_DATA.map(h=>[h.id,h]));
const edges=RULES.BOARD_EDGES.map(([a,b])=>[a,b]);
const adjacent=(a,b)=>edges.some(([x,y])=>(x===a&&y===b)||(x===b&&y===a));
const zone=(a,b)=>RULES.BOARD_NODES[a].zones.some(z=>RULES.BOARD_NODES[b].zones.includes(z));
// Verifica a componente contígua da zona de preparação do mapa padrão.
function connectedSetupArea(a,b){return isConnectedZone(RULES.BOARD_NODES,edges,a,b);}
function err(msg,status=422){const e=new Error(msg);e.status=status;throw e;}
function shuffle(items){for(let i=items.length-1;i>0;i--){const j=randomInt(i+1);[items[i],items[j]]=[items[j],items[i]];}return items;}
function deckFor(hero,seat){let n=0;return shuffle(hero.cards.flatMap(c=>Array.from({length:c.count},()=>({...c,uid:'p'+seat+'-'+hero.id+'-'+(++n)}))));}
const safeCard=c=>({id:c.uid,name:c.name,type:c.type,val:c.val,boost:c.boost,who:c.who,img:c.img,desc:c.desc});
function occupied(match,node){return match.players.some(p=>p.units.some(u=>u.hp>0&&u.pos===node));}
function makeMatch(p1,p2,mapId='marmoreal'){
 const map=arenaOf(mapId);
 const players=[p1,p2].map((p,i)=>{
   const hero=HERO[p.hero==='reiarthur'?'arthur':p.hero];if(!hero)err('Herói inválido');
   const deck=deckFor(hero,i+1);
   const pos=map.startNodes[i];
   return {seat:i+1,hero:hero.id,size:hero.id==='alice'?'BIG':null,hand:deck.splice(0,5),deck,discard:[],
      units:[{id:'hero',name:hero.name,hp:hero.hp,maxHp:hero.hp,pos,range:hero.range,hero:true}],
      moved:{},moveAllowance:null,maneuverBoostUsed:false};
 });
 const match={mapId,choiceQueue:[],pendingChoice:null,phase:'SETUP',turn:1,actions:2,players,pending:null,winner:null,log:['Partida preparada no servidor'],setupSeat:1,setupIndex:0,turnStartPositions:{}};
 // Geometria derivada dos dados do jogo; nunca fornecida pelo cliente.
 attachGeometry(match);
 // Ajudantes têm colocação controlada por escolha explícita de cada jogador.
 return match;
}
function restoreMatch(data){
 if(!data||!Array.isArray(data.players)||data.players.length!==2||
    !['SETUP','ACTIVE','FINISHED'].includes(data.phase))throw new Error('Partida persistida inválida');
 return attachGeometry(data);
}
function recordTurnStart(m){m.turnStartPositions=Object.fromEntries(m.players.map(p=>[p.seat,Object.fromEntries(p.units.map(u=>[u.id,u.pos]))]));}
function pendingSetup(m){
 for(let i=0;i<2;i++) {
   const p=m.players[i],h=HERO[p.hero],n=h.sidekick?.count||0;
   if(p.units.length-1<n)return {seat:i+1,name:h.sidekick.name,index:p.units.length,remaining:n-(p.units.length-1)};
 }
 return null;
}
function view(m,seat){
 const player=m.players[seat-1],other=m.players[2-seat],setup=pendingSetup(m);
 return {mapId:m.mapId||'marmoreal',board:arenaOf(m.mapId||'marmoreal'),phase:m.phase,turn:m.turn,actions:m.actions,setup,
    winner:m.winner,publicLog:m.log.slice(-12),choice:choices.external(m,seat),pending:m.pending?{attacker:m.pending.attacker,defender:m.pending.defender,attackerUnit:m.pending.attackerUnit,targetUnit:m.pending.targetUnit,stage:m.pending.stage||'DEFEND',
      ...(m.pending.stage==='PRE_BOOST'?{boostSeat:m.pending.attacker}:{}),
      ...(m.pending.stage==='BOOST'?{boostSeat:m.pending.boostSteps?.[0]?.seat,revealedAttack:safeCard(m.pending.card),revealedDefense:m.pending.defenseCard?safeCard(m.pending.defenseCard):null}:{})}:null,
    players:m.players.map(p=>({seat:p.seat,hero:p.hero,units:p.units.map(u=>({...u})),size:p.size,handCount:p.hand.length,deckCount:p.deck.length,discard:p.discard.map(safeCard)})),
    // V84: estado de movimento visível somente para o dono; sem expor mão ou baralho.
    yourMovement:{active:player.moveAllowance!==null,allowance:player.moveAllowance,boosted:!!player.maneuverBoostUsed,moved:Object.keys(player.moved||{}).filter(id=>player.moved[id])},
    yourSeat:seat,hand:player.hand.map(safeCard)};
}
function unit(p,id){return p.units.find(u=>u.id===id&&u.hp>0&&u.pos>=0)||err('Combatente indisponível');}
function card(p,id){return p.hand.find(c=>c.uid===id)||err('Carta não pertence à sua mão');}
function canUse(c,u,type){return (c.type===type||c.type==='VERSATIL')&&(c.who==='ANY'||(c.who==='HERO')===u.hero);}
function plain(c){return effects.supported(c);}
function takeCard(p,c){const index=p.hand.findIndex(x=>x.uid===c.uid);if(index<0)err('Carta já usada');p.hand.splice(index,1);p.discard.push(c);}
function draw(m,p){if(p.deck.length)return p.hand.push(p.deck.pop());for(const u of p.units){u.hp=Math.max(0,u.hp-2);if(!u.hp)u.pos=-1;}m.log.push('Exaustão: 2 de dano por combatente');}
function pathLen(from,to,blocks){const queue=[[from,0]],seen=new Set([from]);while(queue.length){const [at,d]=queue.shift();if(at===to)return d;for(const [a,b] of edges){const n=a===at?b:b===at?a:null;if(n!==null&&!seen.has(n)&&!blocks.has(n)){seen.add(n);queue.push([n,d+1]);}}}return Infinity;}
function checkWinner(m){const alive=m.players.map(p=>p.units[0].hp>0);if(!alive[0]||!alive[1]){m.phase='FINISHED';m.winner=alive[0]&&!alive[1]?1:alive[1]&&!alive[0]?2:0;m.log.push('Partida encerrada');m.pendingChoice=null;m.choiceQueue=[];}}
function finishCombat(m){
 const p=m.pending;if(!p)err('Não há combate em andamento',409);
 const atk=m.players[p.attacker-1],def=m.players[p.defender-1];
 const attacker=unit(atk,p.attackerUnit),target=unit(def,p.targetUnit);
 const resolved=effects.resolve(m,atk,def,attacker,target,p.card,p.defenseCard,p.attackBoost||0,p.defenseBoost||0);
 choices.postCombat(m,atk,def,attacker,target,p.card,p.defenseCard,resolved);
 m.pending=null;checkWinner(m);
}
function command(m,seat,action,payload={}){
 // Ações e decisões não podem ultrapassar uma escolha pendente.
 if(m.pendingChoice){
   if(action!=='MAKE_CHOICE')err('Aguardando escolha de efeito especial',409);
   choices.apply(m,seat,payload.optionId);
   checkWinner(m);
   return;
 }
 if(action==='MAKE_CHOICE')err('Nenhuma escolha pendente',409);
 if(!payload||typeof payload!=='object'||Array.isArray(payload))err('Dados de jogada inválidos');
 const actor=m.players[seat-1];
 if(m.phase==='FINISHED')err('Partida encerrada',409);
 if(m.phase==='SETUP'){
   if(action==='SET_ALICE_SIZE'){
     if(actor.hero!=='alice')err('Somente Alice possui seleção de tamanho',403);
     if(payload.size!=='BIG'&&payload.size!=='SMALL')err('Tamanho inválido');
     actor.size=payload.size;m.log.push('Alice de J'+seat+' escolheu '+(payload.size==='BIG'?'GIGANTE':'PEQUENA'));
     return;
   }
   if(action!=='PLACE_SIDEKICK')err('Finalize a colocação dos ajudantes antes do turno');
   const next=pendingSetup(m);if(!next||next.seat!==seat)err('Não é sua vez de posicionar ajudantes',403);
   const hero=unit(actor,'hero');const to=payload.to;
   // V97.8: o ajudante deve ficar na MESMA REGIÃO CONTÍNUA de cor do herói.
   // Casas adjacentes de outra cor e ilhas isoladas de mesma cor são inválidas.
   if(!Number.isInteger(to)||to<0||to>=m.nodeCount||occupied(m,to)||!m.setupArea(hero.pos,to))err('Casa de preparação inválida');
   const sk=HERO[actor.hero].sidekick;
   actor.units.push({id:'sidekick-'+next.index,name:sk.name,hp:sk.hp,maxHp:sk.hp,pos:to,range:sk.range,hero:false});
   m.log.push('Jogador '+seat+' posicionou '+sk.name);
   if(!pendingSetup(m)){m.phase='ACTIVE';recordTurnStart(m);m.log.push('Preparação concluída, turno do Jogador 1');choices.turnStart(m);}
   return;
 }
 if(m.pending){
   // Arthur anuncia ataque e escolhe o reforço às cegas, ANTES de o defensor escolher carta.
   // Sua carta não é revelada na interface nem no log até que a defesa seja comprometida.
   if(m.pending.stage==='PRE_BOOST'){
     if(action!=='ATTACK_BOOST')err('Aguardando reforço prévio de Rei Arthur',409);
     if(seat!==m.pending.attacker)err('Somente Rei Arthur pode escolher este reforço',403);
     if(payload.cardId!==null&&payload.cardId!==undefined){
       const boostCard=card(actor,payload.cardId);
       actor.hand.splice(actor.hand.findIndex(c=>c.uid===boostCard.uid),1);
       m.pending.preBoostCard=boostCard;
       m.pending.preBoostValue=Number(boostCard.boost)||0;
       m.log.push('Rei Arthur comprometeu uma carta de reforço virada para baixo');
     }else m.log.push('Rei Arthur atacou sem reforço de habilidade');
     m.pending.stage='DEFEND';return;
   }
   if(m.pending.stage==='BOOST'){
     if(action!=='ATTACK_BOOST')err('Aguardando reforço de combate',409);
     const step=m.pending.boostSteps?.[0];
     if(!step||seat!==step.seat)err('Somente o atacante ou defensor autorizado pode reforçar',403);
     let value=0;
     if(payload.cardId!==null&&payload.cardId!==undefined){
       const boostCard=card(actor,payload.cardId);
       value=Number(boostCard.boost)||0;
       takeCard(actor,boostCard);
       m.log.push(`J${seat} reforçou ${step.name} (+${value})`);
     }else m.log.push(`J${seat} não reforçou ${step.name}`);
     if(step.side==='DEF')m.pending.defenseBoost+=value;
     else m.pending.attackBoost+=value;
     m.pending.boostSteps.shift();
     if(m.pending.boostSteps.length)return;
     finishCombat(m);return;
   }
   if(action!=='DEFEND')err('Aguardando defesa',409);
   if(seat!==m.pending.defender)err('Somente o defensor pode responder',403);
   const def=unit(actor,m.pending.targetUnit);
   let dc=null;
   if(payload.cardId!==null&&payload.cardId!==undefined){dc=card(actor,payload.cardId);if(!canUse(dc,def,'DEFESA'))err('Carta não pode defender com este combatente');if(!plain(dc))err('Esta defesa requer escolhas ainda não implementadas no servidor',501);}
   const atk=m.players[m.pending.attacker-1],attack=unit(atk,m.pending.attackerUnit);
   const ac=m.pending.card;
   if(dc)takeCard(actor,dc);
   // O ataque só entra no descarte público depois de a defesa estar resolvida.
   // Revelá-lo antes permitiria que o defensor soubesse qual carta enfrentar.
   atk.discard.push(ac);
   // A carta de habilidade de Arthur ficou virada para baixo desde a declaração.
   // Agora pode ser revelada; Finta anula seu bônus, mas não devolve a carta à mão.
   if(m.pending.preBoostCard){
     atk.discard.push(m.pending.preBoostCard);
     m.log.push('Revelado reforço prévio de Arthur: '+m.pending.preBoostCard.name);
   }
   // Regra original: Noble Sacrifice é apenas ATAQUE de Rei Arthur.
   const steps=[];
   if(ac.name==='Noble Sacrifice'&&!dc?.isFeint&&atk.hand.length)
     steps.push({seat:m.pending.attacker,side:'ATK',name:'Noble Sacrifice'});
   if(ac.name==='Second Shot'&&!dc?.isFeint&&atk.hand.length)
     steps.push({seat:m.pending.attacker,side:'ATK',name:'Second Shot'});
   // O bônus da passiva foi escolhido antes da defesa; não pode ser escolhido aqui.
   m.pending.defenseCard=dc;m.pending.defenseBoost=0;
   m.pending.attackBoost=(!dc?.isFeint ? Number(m.pending.preBoostValue)||0 : 0);
   if(steps.length){m.pending.stage='BOOST';m.pending.boostSteps=steps;
     m.log.push('Cartas reveladas; aguardando decisão de reforço');return;}
   finishCombat(m);return;
 }
 if(seat!==m.turn)err('Não é seu turno',403);
 if(action==='MANEUVER'){
   if(m.actions<1)err('Sem ações restantes');if(actor.moveAllowance!==null)err('Encerre o movimento anterior');
   draw(m,actor);checkWinner(m);if(m.phase==='FINISHED')return;
   const h=HERO[actor.hero];const voyages=actor.discard.filter(c=>c.isVoyage).length;
   actor.moveAllowance=h.move+(actor.hero==='sinbad'?voyages:0);
   actor.moved={};actor.maneuverBoostUsed=false;m.actions--;m.log.push('Jogador '+seat+' fez uma manobra');return;
 }
 // BOOST DE MANOBRA: descarte uma carta da mão para aumentar o alcance
 // de TODOS os combatentes durante esta manobra, sem consumir ação adicional.
 if(action==='BOOST'){
   if(actor.moveAllowance===null)err('Inicie uma manobra antes de reforçar');
   if(actor.maneuverBoostUsed)err('Esta manobra já foi reforçada');
   if(Object.values(actor.moved||{}).some(Boolean))err('Reforce antes de movimentar o primeiro combatente');
   if(!payload.cardId||typeof payload.cardId!=='string')err('Selecione uma carta para reforçar');
   const boostCard=card(actor,payload.cardId);
   const value=Number(boostCard.boost);
   if(!Number.isFinite(value)||value<0)err('Reforço da carta inválido');
   takeCard(actor,boostCard);
   actor.moveAllowance+=value;
   actor.maneuverBoostUsed=true;
   m.log.push('Jogador '+seat+' reforçou a manobra (+'+value+' movimento)');
   return;
 }
 if(action==='MOVE'){
   if(actor.moveAllowance===null)err('Inicie uma manobra antes de mover');
   const u=unit(actor,payload.unitId),to=payload.to;
   if(actor.moved[u.id])err('Este combatente já foi movido nesta manobra');
   if(!Number.isInteger(to)||to<0||to>=m.nodeCount||occupied(m,to))err('Destino inválido ou ocupado');
   // A regra oficial permite atravessar aliados, mas nunca inimigos.
   const blocks=new Set(m.players.filter(p=>p.seat!==seat).flatMap(p=>p.units.filter(x=>x.hp>0&&x.pos>=0).map(x=>x.pos)));
   const d=m.pathLen(u.pos,to,blocks);
   if(!Number.isFinite(d)||d>actor.moveAllowance)err('Destino fora do alcance');
   u.pos=to;actor.moved[u.id]=true;m.log.push(u.name+' deslocou '+d+' espaço(s)');return;
 }
 if(action==='END_MOVE'){if(actor.moveAllowance===null)err('Não há manobra aberta');actor.moveAllowance=null;actor.moved={};return;}
 if(action==='ATTACK'){
   if(actor.moveAllowance!==null)err('Encerre a manobra antes de atacar');if(m.actions<1)err('Sem ações restantes');
   const u=unit(actor,payload.unitId),enemy=m.players[2-seat],target=unit(enemy,payload.targetId),ac=card(actor,payload.cardId);
   if(!canUse(ac,u,'ATAQUE'))err('Carta indisponível para o atacante');
   if(!plain(ac))err('Esta carta exige escolhas ainda não implementadas no servidor',501);
   if(!(u.range===2?m.zone(u.pos,target.pos):m.adjacent(u.pos,target.pos)))err('Alvo fora do alcance');
   actor.hand.splice(actor.hand.findIndex(c=>c.uid===ac.uid),1);
   m.pending={attacker:seat,defender:3-seat,attackerUnit:u.id,targetUnit:target.id,card:ac,
     stage:(actor.hero==='arthur'&&u.hero?'PRE_BOOST':'DEFEND')};
   m.actions--;m.log.push('Jogador '+seat+' declarou ataque; aguardando defesa');return;
 }
 if(action==='SCHEME'){
   if(actor.moveAllowance!==null)err('Encerre o movimento antes do esquema');
   if(m.actions<1)err('Sem ações restantes');
   const u=unit(actor,payload.unitId),c=card(actor,payload.cardId);
   if(c.type!=='ESQUEMA'||!(c.who==='ANY'||(c.who==='HERO')===u.hero))err('Carta de esquema indisponível para o combatente');
   // Somente esquemas inteiramente resolvíveis sem alvos/posicionamentos adicionais.
   const drink=c.name==='Drink Me'&&actor.hero==='alice'&&u.hero;
   const riches=c.name==='Riches Beyond Compare'&&actor.hero==='sinbad'&&u.hero;
   const choiceScheme=['A Momentary Glance','Eat Me','Command the Storms','Prophecy','The Lady of the Lake','Restless Spirits','Winged Frenzy'].includes(c.name) && plain(c);
   if(!drink&&!riches&&!choiceScheme)err('Este esquema ainda exige lógica especial do servidor',501);
   takeCard(actor,c);
   if(drink||riches)effects.draw(m,actor,drink?2:3);
   if(drink||c.name==='Eat Me')effects.toggleSize(actor);
   m.actions--;
   if(choiceScheme){choices.scheme(m,seat,c,u);m.log.push('J'+seat+' usou '+c.name+'; aguardando escolha');}
   else m.log.push(drink?'Alice usou Drink Me: comprou 2 cartas e mudou de tamanho':'Sinbad usou Riches Beyond Compare: comprou 3 cartas');
   checkWinner(m);return;
 }
 if(action==='END_TURN'){
   if(actor.moveAllowance!==null)err('Encerre a manobra');if(m.actions!==0)err('É necessário realizar as duas ações');
   if(actor.hand.length>7)err('Descarte até ficar com 7 cartas');
   m.turn=3-seat;m.actions=2;recordTurnStart(m);m.log.push('Turno do Jogador '+m.turn);choices.turnStart(m);return;
 }
 if(action==='DISCARD_TO_LIMIT'){
   if(actor.hand.length<=7)err('Mão já está no limite');
   const c=card(actor,payload.cardId);takeCard(actor,c);return;
 }
 if(['SKIP_ATTACK_BOOST'].includes(action))err('Efeitos avançados ainda não suportados pelo servidor',501);
 err('Comando não suportado',400);
}
module.exports={MAPS,connectedSetupArea,RULES,HERO,makeMatch,restoreMatch,view,command,plain,adjacent,zone,pathLen,recordTurnStart};
