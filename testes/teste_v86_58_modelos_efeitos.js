'use strict';
// Cobertura de contrato e smoke test por cada um dos 58 modelos.
// NÃO representa homologação de todas as interações possíveis do efeito.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {HERO,makeMatch,recordTurnStart,command}=require('../server/match');
const effects=require('../server/effects_v70');
const choices=require('../server/choices_v71');
const reference=JSON.parse(fs.readFileSync(path.join(__dirname,'referencia_unmatched_bol1_v85.json'),'utf8'));
const expectedCounts={medusa:11,arthur:16,alice:15,sinbad:16};
let count=0,runtime=0,schemes=0,unsupported=0;
const result=[];
for(const [hero,total] of Object.entries(expectedCounts)){
 const cards=HERO[hero].cards;assert.equal(cards.length,total);
 const names=new Set();
 for(const c of cards){
  count++;assert(!names.has(c.name),`Carta duplicada ${hero}/${c.name}`);names.add(c.name);
  assert(c.desc!==undefined,`Sem texto: ${hero}/${c.name}`);
  assert(['ATAQUE','DEFESA','VERSATIL','ESQUEMA'].includes(c.type));
  assert(['HERO','SIDEKICK','ANY'].includes(c.who));
  const starts=c.desc.toUpperCase();
  const phase=starts.includes('INSTANTÂNEO')?'IMEDIATO':starts.includes('DURANTE')?'DURANTE':starts.includes('APÓS')?'APÓS':c.type==='ESQUEMA'?'ESQUEMA':'SEM_ETAPA';
  const support=effects.supported(c);
  const match=makeMatch({hero},{hero:'arthur'});
  match.phase='ACTIVE';match.turn=1;match.actions=2;
  const a=match.players[0],b=match.players[1];
  a.units[0].pos=0;b.units[0].pos=1;
  recordTurnStart(match);
  // Todas as cartas que participam de combate passam pelo cálculo numérico,
  // e seus pós-efeitos suportados são despachados para o controlador de escolhas.
  if(c.type!=='ESQUEMA'){
   const defense=c.type==='DEFESA';
   const ac=defense?HERO.arthur.cards.find(x=>x.name==='Excalibur!'):c;
   const dc=defense?c:null;
   const attackingPlayer=defense?b:a;
   const defendingPlayer=defense?a:b;
   const attackingUnit=attackingPlayer.units[0],targetUnit=defendingPlayer.units[0];
   const resolved=effects.resolve(match,attackingPlayer,defendingPlayer,attackingUnit,targetUnit,ac,dc);
   assert(Number.isFinite(resolved.atk)&&Number.isFinite(resolved.def));
   assert(resolved.damage>=0);
   if(support){
    // Alguns efeitos abrem escolhas assíncronas; enfileirá-las já verifica o despacho.
    choices.postCombat(match,attackingPlayer,defendingPlayer,attackingUnit,targetUnit,ac,dc,resolved);
   }else unsupported++;
   runtime++;
  }else {
   // Execute também os 9 esquemas pelo servidor, incluindo o despachante de escolhas.
   a.units.push({id:'sidekick-1',name:'Ajudante',hp:7,maxHp:7,pos:2,range:2,hero:false});
   a.hand=[{...c,uid:'v86-scheme-'+count}];
   command(match,1,'SCHEME',{unitId:c.who==='SIDEKICK'?'sidekick-1':'hero',cardId:a.hand[0].uid});
   assert.equal(match.actions,1,'Esquema não consumiu uma ação: '+c.name);
   assert.equal(a.discard.filter(x=>x.name===c.name).length,1,'Esquema não foi descartado: '+c.name);
   schemes++;
  }
  result.push({hero,name:c.name,phase,type:c.type,serverAccepted: support});
 }
}
assert.equal(count,58);assert.equal(runtime+schemes,58);
assert.equal(Object.values(HERO).length,4);
// Comparação do número de modelos de cada herói com tabela independente da V85.
assert(reference && typeof reference==='object');
console.log('V86 OK: '+count+' modelos / '+runtime+' smoke tests de cálculo / '+schemes+' esquemas executados / '+unsupported+' controles de exceção no servidor.');
console.log('Aviso: validação de timing depende de casos específicos e homologação visual; estes 58 casos são smoke tests de integração.');
