'use strict';
const assert=require('node:assert/strict');
const {makeMatch,view,command,restoreMatch}=require('../server/match');
const choices=require('../server/choices_v71');
function m(a='alice',b='alice') {const x=makeMatch({hero:a},{hero:b});x.phase='ACTIVE';return x;}
function specimen(player,name='Regroup') {const c=player.hand[0];return {id:c.uid,name:c.name,who:c.who};}
{
 const x=m();
 const a=new Set([...x.players[0].hand,...x.players[0].deck].map(c=>c.uid));
 const b=new Set([...x.players[1].hand,...x.players[1].deck].map(c=>c.uid));
 assert.equal([...a].some(id=>b.has(id)),false,'Os baralhos dos mesmos heróis precisam de IDs únicos por jogador');
 const s1=view(x,1),s2=view(x,2);
 assert.deepEqual(s1.hand.map(c=>c.id),x.players[0].hand.map(c=>c.uid));
 assert.deepEqual(s2.hand.map(c=>c.id),x.players[1].hand.map(c=>c.uid));
 assert(!JSON.stringify(s1).includes(x.players[1].hand[0].uid));
 assert(!JSON.stringify(s2).includes(x.players[0].hand[0].uid));
 const reloaded=restoreMatch(JSON.parse(JSON.stringify(x)));
 assert.equal(reloaded.nodeCount,x.nodeCount);assert.equal(reloaded.adjacent(0,1),x.adjacent(0,1));
}
{
 const x=m(),p=x.players[1],initial=p.hand.map(c=>c.uid);
 // Uma decisão que era a segunda da fila precisa ver as cartas ATUAIS após comprar.
 choices.discard(x,1,2,'primeiro descarte');
 choices.discard(x,1,2,'segundo descarte');
 choices.next(x);
 assert.equal(x.pendingChoice.seat,2);
 assert.equal(view(x,1).choice.waiting,true);
 assert.equal(view(x,1).choice.options,undefined);
 command(x,2,'MAKE_CHOICE',{optionId:initial[0]});
 assert.equal(x.pendingChoice.kind,'DISCARD');
 assert(!x.pendingChoice.options.some(o=>o.id===initial[0]),'Carta já descartada não deve permanecer como opção');
 assert.throws(()=>command(x,1,'MAKE_CHOICE',{optionId:initial[1]}),/outro jogador/);
 p.hand.push(p.deck.pop());
 // Revalidação ao avançar: a mão ganhou uma nova carta depois da criação da escolha.
 choices.discard(x,1,2,'terceiro descarte');
 command(x,2,'MAKE_CHOICE',{optionId:initial[1]});
 assert(x.pendingChoice.options.some(o=>o.id===p.hand[p.hand.length-1].uid),'Cartas compradas devem aparecer na próxima decisão');
}
{
 const x=m(),p=x.players[1];
 p.hand=[p.hand[0]];
 choices.discard(x,1,2,'primeiro');choices.discard(x,1,2,'segundo');choices.next(x);
 command(x,2,'MAKE_CHOICE',{optionId:p.hand[0].uid});
 assert.equal(x.pendingChoice,null,'Escolha impossível deve ser pulada automaticamente');
}
{
 const x=m();
 choices.damage(x,1,'teste',2,()=>true);choices.damage(x,1,'teste',1,()=>true);choices.next(x);
 const hero=x.players[1].units[0];const option='2:hero';
 assert(x.pendingChoice.options.some(o=>o.id===option));
 command(x,1,'MAKE_CHOICE',{optionId:option});
 assert.equal(hero.hp,hero.maxHp-2);
 assert(x.pendingChoice.options.some(o=>o.id===option));
}
console.log('V77: IDs únicos com heróis iguais, fila revalidada, sigilo, descarte e restauração aprovados.');
