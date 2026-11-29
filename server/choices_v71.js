'use strict';
/* V71: decisões autoritativas. Apenas o jogador destinatário recebe as opções.
   A fila é serial e bloqueia comandos paralelos de partida. */
const {randomInt}=require('node:crypto');
const effects=require('./effects_v70');
function fail(message,status=422){const e=new Error(message);e.status=status;throw e;}
function alive(m){return m.players.flatMap(p=>p.units.filter(u=>u.hp>0&&u.pos>=0).map(u=>({seat:p.seat,u})))}
function adjacency(m,a,b){return m.adjacent(a,b);}
function item(seat,kind,prompt,options,meta={}){
 return {seat,kind,prompt,options,meta};
}
function enqueue(m,decision){m.choiceQueue??=[];m.choiceQueue.push(decision);}
function next(m){
 m.choiceQueue??=[];
 m.pendingChoice=m.choiceQueue.shift()||null;
 // V77: uma escolha pode ficar na fila enquanto efeitos anteriores compram,
 // descartam ou eliminam cartas/lutadores. Revalidar opções AO ABRIR.
 const pending=m.pendingChoice;
 if(pending?.kind==='DISCARD'||pending?.kind==='INSPECT_DISCARD'){
   const victimSeat=pending.kind==='INSPECT_DISCARD'?pending.meta.enemySeat:pending.seat;
   const victim=m.players[victimSeat-1];
   pending.options=victim.hand.map(c=>({id:c.uid,label:`${c.name} · ${c.type}`,cardId:c.uid}));
   if(!pending.options.length){m.pendingChoice=null;return next(m);}
 }
 if(pending?.kind==='DAMAGE'){
   pending.options=pending.options.filter(opt=>opt.id==='SKIP'||m.players[opt.targetSeat-1]?.units.some(u=>u.id===opt.unitId&&u.hp>0&&u.pos>=0));
   if(!pending.options.length){m.pendingChoice=null;return next(m);}
 }
 // Auditoria: seleções de quem mover também podem ficar obsoletas
 // após um efeito anterior eliminar um combatente.
 if(pending?.kind==='SELECT_MOVER'){
   pending.options=pending.options.filter(opt=>m.players[opt.unitSeat-1]?.units.some(u=>u.id===opt.unitId&&u.hp>0&&u.pos>=0));
   if(!pending.options.length){m.pendingChoice=null;return next(m);}
 }
 if(pending?.kind==='TELEPORT'){
   const u=m.players[pending.meta.seat-1]?.units.find(u=>u.id===pending.meta.unitId&&u.hp>0&&u.pos>=0);
   if(!u){m.pendingChoice=null;return next(m);}
   pending.options=[...Array(m.nodeCount).keys()].filter(pos=>(pending.meta.source==='Bewilderment'||pos!==u.pos)&&!alive(m).some(x=>x.u!==u&&x.u.pos===pos))
      .map(pos=>({id:String(pos),label:`Casa ${pos}`,pos}));
   if(pending.meta.source==='Bewilderment')pending.options.unshift({id:'STAY',label:'🛡️ Permanecer no lugar'});
 }
 if(m.pendingChoice?.kind==='REVIVE_HARPIA'){
   const mhero=m.players[m.pendingChoice.seat-1]?.units[0];
   const deceased=m.players[m.pendingChoice.seat-1]?.units.filter(u=>!u.hero&&u.hp<=0);
   m.pendingChoice.options=mhero?.hp>0&&deceased.length?
     [...Array(m.nodeCount).keys()].filter(pos=>m.zone(mhero.pos,pos)&&!alive(m).some(x=>x.u.pos===pos))
       .map(pos=>({id:String(pos),label:`Casa ${pos}`,pos})):[];
   if(!m.pendingChoice.options.length){m.pendingChoice=null;next(m);}
 }
 if(m.pendingChoice?.kind==='MOVE_EFFECT'){
   const z=m.pendingChoice,unit=m.players[z.meta.seat-1]?.units.find(u=>u.id===z.meta.unitId&&u.hp>0&&u.pos>=0);
   z.options=unit?walkOptions(m,unit,z.meta.max,z.meta.max>=m.nodeCount,z.meta.passOpponents):[];
   if(!z.options.length){m.pendingChoice=null;next(m);}
 }
}
function external(m,seat){
 const pending=m.pendingChoice;
 if(!pending)return null;
 // Opponent sees only a neutral status: never names or ids of private cards.
 if(pending.seat!==seat)return {waiting:true,seat:pending.seat,kind:pending.kind};
 return {waiting:false,seat:pending.seat,kind:pending.kind,prompt:pending.prompt,
   options:pending.options.map(({id,label})=>({id,label})),
   ...(pending.kind==='INSPECT_ACK'?{inspectedCards:pending.meta.inspectedCards}: {})};
}
function discard(m,actorSeat,affectedSeat,cardName){
 const opponent=m.players[affectedSeat-1];
 if(!opponent.hand.length)return;
 // O próprio jogador afetado decide qual carta sua será descartada.
 enqueue(m,item(affectedSeat,'DISCARD',`Descarte 1 carta (${cardName})`,
   opponent.hand.map(c=>({id:c.uid,label:`${c.name} · ${c.type}`,cardId:c.uid})),
   {affectedSeat,source:cardName}));
}
function damage(m,seat,source,points,allowed){
 const fighters=alive(m).filter(({seat:owner,u})=>allowed(owner,u));
 if(!fighters.length)return;
 enqueue(m,item(seat,'DAMAGE',`${source}: escolha quem receberá ${points} de dano`,
   fighters.map(({seat:owner,u})=>({id:`${owner}:${u.id}`,label:`J${owner}: ${u.name} (${u.hp} PV)`,targetSeat:owner,unitId:u.id})),
   {points,source}));
}
function walkOptions(m,unit,max,teleport=false,passOpponents=false){
 const participants=alive(m);
 const ownerSeat=participants.find(x=>x.u===unit)?.seat;
 const blocked=new Set(participants.filter(x=>x.u!==unit).map(x=>x.u.pos));
 const canCross=to=>passOpponents&&participants.some(x=>x.u!==unit&&x.u.pos===to&&x.seat!==ownerSeat);
 const opts=[{id:String(unit.pos),label:`Manter na casa ${unit.pos}`,pos:unit.pos}];
 const queue=[[unit.pos,0]],seen=new Set([unit.pos]);
 while(queue.length){
   const [at,d]=queue.shift();
   if(d>=max)continue;
   for(let to=0;to<m.nodeCount;to++){
     if((!teleport&&!m.adjacent(at,to))||seen.has(to))continue;
     if(blocked.has(to) && !canCross(to))continue;
     seen.add(to);queue.push([to,d+1]);
     if(!blocked.has(to))opts.push({id:String(to),label:`Mover para casa ${to} (${d+1} passos)`,pos:to});
   }
 }
 return opts;
}
function move(m,seat,source,unit,max,unitSeat=seat,passOpponents=false){
 if(!unit||unit.hp<=0||unit.pos<0)return;
 enqueue(m,item(seat,'MOVE_EFFECT',`${source}: mova ${unit.name} até ${max} casa(s)`,
   walkOptions(m,unit,max,max>=m.nodeCount,passOpponents),{seat:unitSeat,unitId:unit.id,source,max,passOpponents}));
}
function involvedMove(m,seat,source,attacker,target,attackerSeat,defenderSeat,max){
 const units=[{seat:attackerSeat,u:attacker},{seat:defenderSeat,u:target}].filter(x=>x.u.hp>0&&x.u.pos>=0);
 if(!units.length)return;
 enqueue(m,item(seat,'SELECT_MOVER',`${source}: escolha qual lutador mover`,
   units.map(x=>({id:`${x.seat}:${x.u.id}`,label:`J${x.seat}: ${x.u.name}`,unitSeat:x.seat,unitId:x.u.id})),
   {source,max}));
}
function turnStart(m){
 const p=m.players[m.turn-1];
 if(p.hero==='medusa'){
   const medusa=p.units[0];
   if(medusa?.hp>0 && medusa.pos>=0){
     damage(m,p.seat,'Habilidade da Medusa',1,(seat,u)=>seat!==p.seat&&m.zone(medusa.pos,u.pos));
     const medusaDecision=m.choiceQueue?.at(-1);
     if(medusaDecision?.kind==='DAMAGE'&&medusaDecision.meta.source==='Habilidade da Medusa'){
       medusaDecision.options.push({id:'SKIP',label:'Não usar a habilidade de Medusa'});
     }
     if(!m.pendingChoice)next(m);
   }
 }
}
function postCombat(m,atk,def,attacker,target,ac,dc,result){
 const atkOK=!result.canceledAttack;
 const defOK=!result.canceledDefense;
 // Defensor primeiro, depois atacante.
 if(dc&&defOK)enqueueCard(m,def.seat,atk.seat,target,attacker,dc,result,false,{attacker,defender:target,attackerSeat:atk.seat,defenderSeat:def.seat});
 if(ac&&atkOK)enqueueCard(m,atk.seat,def.seat,attacker,target,ac,result,true,{attacker,defender:target,attackerSeat:atk.seat,defenderSeat:def.seat});
 next(m);
}
function enqueueCard(m,seat,enemySeat,sourceUnit,targetUnit,card,result,isAttack,combat){
 const name=card.name;
 if(card.isSkirmish && (isAttack?result.won:!result.won))involvedMove(m,seat,name,combat.attacker,combat.defender,combat.attackerSeat,combat.defenderSeat,2);
 if(card.isLeapAwaySinbad && !isAttack && !result.won)involvedMove(m,seat,name,combat.attacker,combat.defender,combat.attackerSeat,combat.defenderSeat,4);
 if(card.isBewildermentNew && !isAttack && sourceUnit.hp>0)enqueue(m,item(seat,'TELEPORT',
   'Bewilderment: escolha uma casa livre ou permaneça no lugar',
   [{id:'STAY',label:'🛡️ Permanecer no lugar'},...[...Array(m.nodeCount).keys()].filter(to=>!alive(m).some(x=>x.u!==sourceUnit&&x.u.pos===to)).map(to=>({id:String(to),label:`Casa ${to}`,pos:to}))],
   {seat,unitId:sourceUnit.id,source:'Bewilderment',max:m.nodeCount}));
 if(card.inspectHand && isAttack){
   const victim=m.players[enemySeat-1];
   enqueue(m,item(seat,'INSPECT_ACK',`${name}: mão do adversário (somente você vê)`,
     [{id:'OK',label:'Concluir inspeção'}],
     {source:name,inspectedCards:victim.hand.map(c=>({name:c.name,type:c.type}))}));
 }
 if(card.isMadAsAHatter){
   for(const u of m.players[seat-1].units.filter(u=>u.hp>0&&u.pos>=0)){
     move(m,seat,name,u,2);
   }
 }
 if(card.isLookingGlass && !isAttack && sourceUnit.hp>0){
   enqueue(m,item(seat,'LOOKING_OPTION','Looking Glass: escolha a primeira de duas opções',
     [{id:'DRAW',label:'Comprar 2 cartas'},{id:'HEAL',label:'Curar 3 PV'},{id:'TELEPORT',label:'Reposicionar Alice'}],{seat,step:1,selected:[],unitId:sourceUnit.id}));
 }
 if(card.isSnickerSnack && isAttack && result.won){
   const victim=m.players[enemySeat-1];
   if(victim.hand.length)enqueue(m,item(seat,'INSPECT_DISCARD','Snicker-Snack: veja a mão e escolha uma carta adversária',
     victim.hand.map(c=>({id:c.uid,label:`${c.name} · ${c.type}`,cardId:c.uid})),
     {enemySeat,source:name}));
 }
 if(card.discardOpponent)discard(m,seat,enemySeat,name);
 if(card.randomDiscardOpponent){
   const victim=m.players[enemySeat-1];
   if(victim.hand.length){
     const [discarded]=victim.hand.splice(randomInt(victim.hand.length),1);
     victim.discard.push(discarded);
     m.log.push(`${name}: J${enemySeat} descartou aleatoriamente ${discarded.name}`);
   }
 }
 if(card.damageOpposingFighter && isAttack && targetUnit.hp>0){
   targetUnit.hp=Math.max(0,targetUnit.hp-Number(card.damageOpposingFighter));
   if(!targetUnit.hp)targetUnit.pos=-1;
   m.log.push(`${name}: ${targetUnit.name} recebeu ${card.damageOpposingFighter} dano adicional`);
 }
 if(card.adjDmgAfter && isAttack && sourceUnit.hp>0){
   damage(m,seat,name,Number(card.adjDmgAfter),(_owner,u)=>m.adjacent(sourceUnit.pos,u.pos));
 }
 if(card.directDmg&&isAttack){
   damage(m,seat,name,Number(card.directDmg),()=>true);
 }
 const singleMove={
   'Dash':3,
   'Swift Strike':4,
   'Divine Intervention':5,
   'Toil and Danger':3,
   'Voyage to the Cannibals With the Root of Madness':2,
   "I'm Late, I'm Late":5,
   'The Other Side of the Mushroom':3,
 };
 if(name==='The Hounds of Mighty Zeus'){
   const units=m.players[seat-1].units.filter(u=>!u.hero&&u.hp>0&&u.pos>=0);
   for(const u of units)move(m,seat,name,u,3);
 }
 if(card.pushSelf&&singleMove[name]){
   // Cartas que citam nominalmente um herói não deslocam o ajudante.
   const heroNames=new Set(['Divine Intervention','Toil and Danger','Voyage to the Cannibals With the Root of Madness']);
   const mover=heroNames.has(name)?m.players[seat-1].units[0]:sourceUnit;
   move(m,seat,name,mover,singleMove[name]);
 }
}
function scheme(m,seat,card,unit){
 if(card.name==='A Momentary Glance'){
   const medusa=m.players[seat-1].units[0];
   if(medusa.hp<=0||medusa.pos<0)fail('Medusa indisponível');
   damage(m,seat,card.name,2,(owner,u)=>m.zone(medusa.pos,u.pos));
 }else if(card.name==='Command the Storms'){
   for(const p of m.players)for(const fighter of p.units){
     if(fighter.hp>0&&fighter.pos>=0)move(m,seat,card.name,fighter,3,p.seat);
   }
 }else if(card.name==='Prophecy'){
   const owner=m.players[seat-1];
   const cards=[];
   for(let i=0;i<4&&owner.deck.length;i++)cards.push(owner.deck.pop());
   if(cards.length<2){
     owner.deck.push(...cards.reverse());m.log.push('Prophecy: menos de 2 cartas disponíveis; sem escolha');
   }else{
     enqueue(m,item(seat,'PROPHECY_KEEP','Profecia: escolha a primeira carta para sua mão',
       cards.map(c=>({id:c.uid,label:`${c.name} · ${c.type}`,cardId:c.uid})),
       {seat,cards,kept:[],step:1}));
   }
 }else if(card.name==='The Lady of the Lake'){
   const owner=m.players[seat-1];
   const candidates=[...owner.deck,...owner.discard].filter(c=>c.name==='Excalibur!');
   if(candidates.length){
     const chosen=candidates[0];const group=owner.deck.includes(chosen)?owner.deck:owner.discard;
     group.splice(group.indexOf(chosen),1);owner.hand.push(chosen);
     m.log.push('Rei Arthur recuperou Excalibur!');
   }
 }else if(card.name==='Restless Spirits'){
   const merlin=m.players[seat-1].units.find(u=>!u.hero&&u.hp>0&&u.pos>=0);
   if(!merlin)fail('Merlin precisa estar vivo',409);
   enqueue(m,item(seat,'RESTLESS_NODE','Restless Spirits: escolha uma casa na zona de Merlin',
     [...Array(m.nodeCount).keys()].filter(to=>m.zone(merlin.pos,to)).map(to=>({id:String(to),label:`Casa ${to}`,pos:to})),
     {source:'Restless Spirits',enemySeat:3-seat,merlinId:merlin.id}));
 }else if(card.name==='Winged Frenzy'){
   // A carta move somente os SEUS lutadores, não os do adversário.
   for(const fighter of m.players[seat-1].units){
     if(fighter.hp>0&&fighter.pos>=0)move(m,seat,card.name,fighter,3,seat,true);
   }
   enqueue(m,item(seat,'REVIVE_HARPIA','Winged Frenzy: escolha uma casa na zona da Medusa para retornar uma Harpia',
     [],{source:card.name}));
 }else if(card.name==='Eat Me'){
   move(m,seat,card.name,unit,3);
 }else fail('Esquema especial sem implementação',501);
 next(m);
}
function apply(m,seat,id){
 const p=m.pendingChoice;
 if(!p)fail('Nenhuma escolha pendente',409);
 if(p.seat!==seat)fail('Esta decisão pertence ao outro jogador',403);
 if(typeof id!=='string')fail('Opção inválida');
 const opt=p.options.find(o=>o.id===id);
 if(!opt)fail('Opção indisponível',422);
 if(p.kind==='SELECT_MOVER'){
   const mover=m.players[opt.unitSeat-1].units.find(u=>u.id===opt.unitId&&u.hp>0&&u.pos>=0);
   if(!mover)fail('Lutador indisponível',409);
   const options=walkOptions(m,mover,p.meta.max);
   m.choiceQueue.unshift(item(seat,'MOVE_EFFECT',`${p.meta.source}: mova ${mover.name} até ${p.meta.max} casas`,options,
     {seat:opt.unitSeat,unitId:mover.id,source:p.meta.source,max:p.meta.max}));
 }else if(p.kind==='RESTLESS_NODE'){
   const merlin=m.players[seat-1].units.find(u=>u.id===p.meta.merlinId&&u.hp>0&&u.pos>=0);
   if(!merlin||!m.zone(merlin.pos,opt.pos))fail('Casa fora da zona de Merlin',409);
   const options=[...Array(m.nodeCount).keys()].filter(pos=>m.adjacent(opt.pos,pos)).map(pos=>({id:String(pos),pos,label:`Casa adjacente ${pos}`}));
   if(!options.length)fail('Casa sem adjacentes',409);
   m.choiceQueue.unshift(item(seat,'RESTLESS_ADJACENT',`Restless Spirits: escolha UMA casa adjacente à casa ${opt.pos}`,options,
     {source:'Restless Spirits',primaryPos:opt.pos,enemySeat:p.meta.enemySeat,merlinId:p.meta.merlinId}));
 }else if(p.kind==='RESTLESS_ADJACENT'){
   if(!m.adjacent(p.meta.primaryPos,opt.pos))fail('Casa não é adjacente à primeira',409);
   const foe=m.players[p.meta.enemySeat-1];
   const victims=foe.units.filter(u=>u.hp>0&&u.pos>=0&&(u.pos===p.meta.primaryPos||u.pos===opt.pos));
   let defeated=false;
   for(const u of victims){u.hp=Math.max(0,u.hp-2);if(!u.hp){u.pos=-1;defeated=true;}}
   if(defeated && !m.players.some(p=>p.units.some(u=>u.hero&&u.hp<=0)))effects.draw(m,m.players[seat-1],1);
   m.log.push(`Restless Spirits: casas ${p.meta.primaryPos} e ${opt.pos}, ${victims.length} alvo(s), ${defeated?'eliminação':'sem eliminação'}`);
 }else if(p.kind==='INSPECT_ACK'){
   m.log.push(`J${seat} examinou a mão adversária (${p.meta.source})`);
 }else if(p.kind==='LOOKING_OPTION'){
   if(p.meta.selected.includes(id))fail('Escolha opções diferentes',422);
   const player=m.players[seat-1],alice=player.units.find(u=>u.id===p.meta.unitId);
   if(id==='DRAW')effects.draw(m,player,2);
   if(id==='HEAL'&&alice?.hp>0)alice.hp=Math.min(alice.maxHp,alice.hp+3);
   if(p.meta.step===1){
     const selected=[...p.meta.selected,id];
     m.choiceQueue.unshift(item(seat,'LOOKING_OPTION','Looking Glass: escolha a segunda opção',
       p.options.filter(o=>!selected.includes(o.id)),{...p.meta,step:2,selected}));
   }
   if(id==='TELEPORT'&&alice?.hp>0) {
     m.choiceQueue.unshift(item(seat,'TELEPORT','Looking Glass: escolha casa livre para Alice',
       [...Array(m.nodeCount).keys()].filter(to=>to!==alice.pos&&!alive(m).some(x=>x.u!==alice&&x.u.pos===to)).map(to=>({id:String(to),label:`Casa ${to}`,pos:to})),
       {seat,unitId:alice.id,source:'Looking Glass'}));
   }
 }else if(p.kind==='INSPECT_DISCARD'){
   const victim=m.players[p.meta.enemySeat-1],idx=victim.hand.findIndex(c=>c.uid===opt.cardId);
   if(idx<0)fail('Carta adversária indisponível',409);
   const [discarded]=victim.hand.splice(idx,1);victim.discard.push(discarded);
   m.log.push(`Snicker-Snack: J${seat} escolheu ${discarded.name} para descarte`);
 }else if(p.kind==='PROPHECY_KEEP'){
   const player=m.players[seat-1],selected=p.meta.cards.find(c=>c.uid===id);
   if(!selected||p.meta.kept.some(c=>c.uid===id))fail('Carta indisponível',409);
   player.hand.push(selected);
   const kept=[...p.meta.kept,selected];
   const remaining=p.meta.cards.filter(c=>!kept.includes(c));
   if(p.meta.step===1){
     m.choiceQueue.unshift(item(seat,'PROPHECY_KEEP','Profecia: escolha a segunda carta para sua mão',
       remaining.map(c=>({id:c.uid,label:`${c.name} · ${c.type}`,cardId:c.uid})),
       {...p.meta,step:2,kept}));
   }else if(remaining.length){
     m.choiceQueue.unshift(item(seat,'PROPHECY_ORDER','Profecia: escolha qual carta ficará no topo do baralho',
       remaining.map(c=>({id:c.uid,label:`${c.name} · ${c.type}`,cardId:c.uid})),
       {remaining,seat}));
   }
 }else if(p.kind==='PROPHECY_ORDER'){
   const owner=m.players[seat-1],top=p.meta.remaining.find(c=>c.uid===id);
   if(!top)fail('Carta indisponível',409);
   // O final do array corresponde ao topo no mecanismo de compra.
   owner.deck.push(...p.meta.remaining.filter(c=>c!==top),top);
   m.log.push('Profecia: duas cartas adquiridas e topo do baralho reorganizado');
 }else if(p.kind==='TELEPORT'){
   const u=m.players[seat-1].units.find(u=>u.id===p.meta.unitId&&u.hp>0);
   if(!u)fail('Lutador não está disponível',409);
   if(p.meta.source==='Bewilderment' && opt.id==='STAY'){
     m.log.push(`Bewilderment: ${u.name} permaneceu na casa ${u.pos}`);
   }else {
   if(p.meta.source==='Looking Glass'&&opt.pos===u.pos)fail('Looking Glass exige outra casa',409);
   if(alive(m).some(x=>x.u!==u&&x.u.pos===opt.pos))fail('Casa ocupada',409);
   if(!walkOptions(m,u,p.meta.max ?? m.nodeCount, (p.meta.max ?? m.nodeCount)>=m.nodeCount,p.meta.passOpponents).some(o=>o.pos===opt.pos))fail('Movimento deixou de ser válido',409);
   u.pos=opt.pos;m.log.push(`${p.meta.source}: ${u.name} foi para casa ${opt.pos}`);
   }
 }else if(p.kind==='DISCARD'){
   const owner=m.players[seat-1],i=owner.hand.findIndex(c=>c.uid===opt.cardId);
   if(i<0)fail('Carta não está mais na mão',409);
   const [card]=owner.hand.splice(i,1);
   owner.discard.push(card);
   m.log.push(`J${seat} descartou ${card.name} (${p.meta.source})`);
 }else if(p.kind==='DAMAGE'){
   if(opt.id==='SKIP'&&p.meta.source==='Habilidade da Medusa'){
     m.log.push('Medusa optou por não causar dano neste turno');
   }else{
     const owner=m.players[opt.targetSeat-1],u=owner.units.find(x=>x.id===opt.unitId&&x.hp>0&&x.pos>=0);
     if(!u)fail('Alvo não está mais disponível',409);
     u.hp=Math.max(0,u.hp-p.meta.points);
     if(u.hp===0)u.pos=-1;
     m.log.push(`${p.meta.source}: ${u.name} sofreu ${p.meta.points} dano`);
   }
 }else if(p.kind==='REVIVE_HARPIA'){
   const player=m.players[seat-1],medusa=player.units[0],dead=player.units.find(u=>!u.hero&&u.hp<=0);
   if(!dead||!medusa||medusa.hp<=0||!m.zone(medusa.pos,opt.pos)||alive(m).some(x=>x.u.pos===opt.pos))fail('Retorno da Harpia inválido',409);
   dead.hp=1;dead.pos=opt.pos;
   m.log.push(`Winged Frenzy: ${dead.name} retornou à casa ${opt.pos}`);
 }else if(p.kind==='MOVE_EFFECT'){
   const owner=m.players[p.meta.seat-1],u=owner.units.find(x=>x.id===p.meta.unitId&&x.hp>0&&x.pos>=0);
   if(!u)fail('Combatente não está mais disponível',409);
   // Revalidação contra ocupação no momento da decisão.
   if(alive(m).some(x=>x.u!==u&&x.u.pos===opt.pos))fail('Casa ocupada',409);
   if(!walkOptions(m,u,p.meta.max ?? m.nodeCount, (p.meta.max ?? m.nodeCount)>=m.nodeCount,p.meta.passOpponents).some(o=>o.pos===opt.pos))fail('Movimento deixou de ser válido',409);
   u.pos=opt.pos;
   m.log.push(`${u.name} → casa ${u.pos} (${p.meta.source})`);
 }else fail('Decisão desconhecida',500);
 next(m);
}
module.exports={enqueue,next,external,discard,damage,move,postCombat,scheme,apply,turnStart,walkOptions};
