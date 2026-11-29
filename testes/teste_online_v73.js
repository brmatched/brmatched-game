'use strict';
const assert=require('node:assert/strict');
const {HERO,makeMatch,command,view,recordTurnStart,adjacent,zone}=require('../server/match');
const fx=require('../server/effects_v70');
const make=(id,name)=>({...HERO[id].cards.find(c=>c.name===name),uid:id+':'+name});
function game(a,b){const m=makeMatch({hero:a},{hero:b});m.phase='ACTIVE';m.players[0].units[0].pos=0;m.players[1].units[0].pos=1;recordTurnStart(m);return m;}
function fight(m,ac,dc=null,targetId='hero'){m.players[0].hand=[ac];m.players[1].hand=dc?[dc]:[];command(m,1,'ATTACK',{unitId:'hero',targetId,cardId:ac.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});command(m,2,'DEFEND',{cardId:dc?.uid||null});}
function t(label,run){run();console.log('OK V73:',label);}
t('Manxome Foe: atacante descarta carta do topo e soma reforço',()=>{
 const m=game('alice','arthur'),p=m.players[0];const boost=make('alice','Snicker-Snack');p.deck=[boost];
 fight(m,make('alice','Manxome Foe'));
 assert.equal(p.deck.length,0);assert.equal(p.discard.some(c=>c.name==='Snicker-Snack'),true);
 assert.equal(m.players[1].units[0].hp,9); // 18 - (3 + boost 4 + 2 Alice gigante)
});
t('Finta impede Manxome Foe e protege topo do baralho',()=>{
 const m=game('alice','arthur'),p=m.players[0];p.deck=[make('alice','Snicker-Snack')];
 fight(m,make('alice','Manxome Foe'),make('arthur','Feint'));
 assert.equal(p.deck.length,1);assert.equal(p.discard.some(c=>c.name==='Snicker-Snack'),false);
});
t('Bewilderment evita todo dano e concede teleporte ao defensor',()=>{
 const m=game('arthur','arthur');const defender=m.players[1];defender.units.push({id:'sidekick-1',name:'Merlin',hero:false,pos:1,hp:7,maxHp:7,range:2});defender.units[0].pos=4;
 fight(m,make('arthur','Excalibur!'),make('arthur','Bewilderment'),'sidekick-1');
 assert.equal(defender.units[1].hp,7);assert.equal(m.pendingChoice.kind,'TELEPORT');
 assert.throws(()=>command(m,1,'MAKE_CHOICE',{optionId:'2'}),/outro jogador/);
 command(m,2,'MAKE_CHOICE',{optionId:'3'});assert.equal(defender.units[1].pos,3);
});
t('Skirmish atacante escolhe lutador e destino após vencer',()=>{
 const m=game('alice','arthur');fight(m,make('alice','Skirmish'));
 assert.equal(m.pendingChoice.kind,'SELECT_MOVER');assert.equal(m.pendingChoice.seat,1);
 command(m,1,'MAKE_CHOICE',{optionId:'2:hero'});assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
 assert.throws(()=>command(m,2,'MAKE_CHOICE',{optionId:'3'}),/outro jogador/);
 command(m,1,'MAKE_CHOICE',{optionId:'3'});assert.equal(m.players[1].units[0].pos,3);
});
t('Skirmish defensor escolhe lutador após vencer na defesa',()=>{
 const m=game('alice','arthur');fight(m,make('alice','Regroup'),make('arthur','Skirmish'));
 assert.equal(m.pendingChoice.kind,'SELECT_MOVER');assert.equal(m.pendingChoice.seat,2);
 command(m,2,'MAKE_CHOICE',{optionId:'2:hero'});assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
});
t('Leap Away exige vitória da defesa e permite escolher combatente',()=>{
 const m=game('arthur','sinbad');fight(m,make('arthur','Regroup'),make('sinbad','Leap Away'));
 assert.equal(m.pendingChoice.kind,'SELECT_MOVER');assert.equal(m.pendingChoice.seat,2);
 command(m,2,'MAKE_CHOICE',{optionId:'1:hero'});assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
});
t('Restless Spirits: escolha na zona, dano em área e compra após eliminação',()=>{
 const m=game('arthur','medusa'),p=m.players[0],foe=m.players[1];
 p.units.push({id:'sidekick-1',name:'Merlin',hero:false,pos:5,hp:7,maxHp:7,range:2});
 const c=make('arthur','Restless Spirits');p.hand=[c];foe.units[0].hp=2;const top=p.deck.length;
 const target=[...Array(m.nodeCount).keys()].find(n=>zone(5,n)&&(n===foe.units[0].pos||adjacent(n,foe.units[0].pos)));
 assert(Number.isInteger(target));
 command(m,1,'SCHEME',{unitId:'sidekick-1',cardId:c.uid});
 assert.equal(m.pendingChoice.kind,'RESTLESS_NODE');assert.equal(view(m,2).choice.waiting,true);
 command(m,1,'MAKE_CHOICE',{optionId:String(target)});
 assert.equal(m.pendingChoice.kind,'RESTLESS_ADJACENT');
 const other=m.pendingChoice.options.find(o=>o.pos===foe.units[0].pos) || m.pendingChoice.options[0];
 command(m,1,'MAKE_CHOICE',{optionId:other.id});
 assert.equal(foe.units[0].hp,0);assert.equal(p.deck.length,top,'não comprar após derrotar herói e encerrar partida');
});
t('Viagem: inspeção mostra apenas ao atacante, sem modificar a mão',()=>{
 const m=game('sinbad','arthur'),seen=make('arthur','Excalibur!');
 const c=make('sinbad','Voyage to the Valley of the Giant Snakes');
 m.players[0].hand=[c];m.players[1].hand=[seen];
 command(m,1,'ATTACK',{unitId:'hero',targetId:'hero',cardId:c.uid});if(m.pending?.stage==='PRE_BOOST') command(m,1,'ATTACK_BOOST',{cardId:null});
 command(m,2,'DEFEND',{cardId:null});
 assert.equal(m.pendingChoice.kind,'INSPECT_ACK');
 assert(view(m,1).choice.inspectedCards.some(x=>x.name==='Excalibur!'));
 assert.equal(view(m,2).choice.waiting,true);
 assert.equal(view(m,2).choice.inspectedCards,undefined);
 command(m,1,'MAKE_CHOICE',{optionId:'OK'});
 assert.equal(m.players[1].hand.length,1);
});
t('Mad as a Hatter move Alice and companion, and toggle size',()=>{
 const m=game('alice','arthur');const a=m.players[0];a.units.push({id:'sidekick-1',name:'Coelho Raivoso',hero:false,pos:5,hp:8,maxHp:8,range:1});
 fight(m,make('alice','Mad as a Hatter'));
 assert.equal(a.size,'SMALL');assert.equal(m.pendingChoice.kind,'MOVE_EFFECT');
 const sequence=[];while(m.pendingChoice){sequence.push(m.pendingChoice.meta.unitId);const pos=a.units.find(u=>u.id===m.pendingChoice.meta.unitId).pos;command(m,1,'MAKE_CHOICE',{optionId:String(pos)});}
 assert.deepEqual(sequence,['hero','sidekick-1']);
});
t('Voyage Home recupera Viagens anteriores, não a carta jogada',()=>{
 const m=game('sinbad','arthur'),a=m.players[0];const old=make('sinbad','Voyage to the Island That Was a Whale');a.discard.push(old);
 fight(m,make('sinbad','Voyage Home'));
 assert(a.hand.some(c=>c.uid===old.uid));assert(!a.hand.some(c=>c.name==='Voyage Home'));
 assert(a.discard.some(c=>c.name==='Voyage Home'));
});
