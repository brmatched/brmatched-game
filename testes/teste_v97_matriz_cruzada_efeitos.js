'use strict';
const assert = require('node:assert/strict');
const {HERO,makeMatch,recordTurnStart}=require('../server/match');
const effects=require('../server/effects_v70');
const choices=require('../server/choices_v71');
const available = Object.entries(HERO).flatMap(([hero,h])=>h.cards.map(c=>({hero,c})));
const attacks=available.filter(x=>x.c.type==='ATAQUE'||x.c.type==='VERSATIL');
const defenses=available.filter(x=>x.c.type==='DEFESA'||x.c.type==='VERSATIL');
let tests=0,choicesResolved=0,withChoice=0,errors=[];
const setup=(ac,dc,mapId)=>{
 const m=makeMatch({hero:ac.hero},{hero:dc.hero},mapId);
 m.phase='ACTIVE';m.turn=1;
 for(let i=0;i<2;i++){
  const p=m.players[i],sk=HERO[p.hero].sidekick;
  p.units[0].pos=i===0?0:1;
  if(sk)p.units.push({id:'sidekick-1',name:sk.name,hp:sk.hp,maxHp:sk.hp,pos:i===0?2:3,range:sk.range,hero:false});
 }
 recordTurnStart(m);
 return m;
};
for(const policy of ['stay','move','last','first'])for(const mapId of ['marmoreal','sarpedon'])for(const a of attacks)for(const d of defenses){
 const label=`${policy} ${mapId} ${a.hero}/${a.c.name} × ${d.hero}/${d.c.name}`;
 try{
  const m=setup(a,d,mapId),aOwner=m.players[0],dOwner=m.players[1];
  const attackingUnit=aOwner.units[a.c.who==='SIDEKICK'?1:0];
  const defendingUnit=dOwner.units[d.c.who==='SIDEKICK'?1:0];
  assert(attackingUnit&&defendingUnit);
  const ac={...a.c,uid:'attacker-unique'},dc={...d.c,uid:'defender-unique'};
  // Cartas já estão no descarte no momento da resolução real.
  aOwner.discard.push(ac); dOwner.discard.push(dc);
  const result=effects.resolve(m,aOwner,dOwner,attackingUnit,defendingUnit,ac,dc);
  assert(Number.isFinite(result.atk)&&Number.isFinite(result.def)&&result.damage>=0);
  if(m.players.some(p=>p.units[0].hp<=0)){tests++;continue;}
  choices.postCombat(m,aOwner,dOwner,attackingUnit,defendingUnit,ac,dc,result);
  let n=0;
  if(m.pendingChoice)withChoice++;
  while(m.pendingChoice){
   if(++n>50)throw new Error('fila de decisões não terminou: '+m.pendingChoice.kind);
   const p=m.pendingChoice;
   const first=policy==='stay' ? (p.options.find(o=>o.id==='STAY')||p.options.find(o=>o.id==='SKIP')||p.options[0]) : policy==='last' ? p.options.at(-1) : policy==='move' ? (p.options.find(o=>o.id!=='STAY'&&o.id!=='SKIP'&&o.pos!==undefined&&o.pos!==p.meta?.pos)||p.options.at(-1)) : p.options[0];
   if(!first)throw new Error('escolha sem opções: '+p.kind);
   choices.apply(m,p.seat,first.id);choicesResolved++;
  }
  for(const p of m.players){
   for(const u of p.units){assert(u.hp>=0 && u.hp<=u.maxHp,`vida inválida ${u.name}`);assert(u.pos>=-1&&u.pos<m.nodeCount,`posição inválida ${u.name}`);}
  }
  const seen=new Set();for(const p of m.players)for(const u of p.units.filter(u=>u.hp>0&&u.pos>=0)){
   assert(!seen.has(u.pos),`sobreposição de combatentes na casa ${u.pos}`);seen.add(u.pos);
  }
  tests++;
 }catch(e){errors.push(`${label} => ${e.stack||e.message}`);}
}
if(errors.length){console.error('Falhas cruzadas:',errors.length);console.error(errors.slice(0,15).join('\n---\n'));process.exitCode=1;}
console.log(`V97 matriz cruzada: ${tests} pares aprovados, ${errors.length} erros, ${withChoice} sequências com escolha, ${choicesResolved} decisões; ${attacks.length} modelos atacantes × ${defenses.length} defensores × 2 mapas × 4 políticas de escolha.`);
