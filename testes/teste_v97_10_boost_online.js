'use strict';
const assert=require('node:assert/strict');
const {makeMatch,command,view}=require('../server/match');
let total=0;
for(const arena of ['marmoreal','sarpedon']){
  for(const hero of ['medusa','sinbad','arthur','alice']){
    const opponent=hero==='medusa'?'arthur':'medusa';
    const m=makeMatch({hero},{hero:opponent},arena);
    while(m.phase==='SETUP'){
      const seat=m.players.findIndex(p=>p.units.length-1<(require('../server/match').HERO[p.hero].sidekick?.count||0))+1;
      if(seat===0)break;
      const owner=m.players[seat-1]; const origin=owner.units[0].pos;
      const target=Array.from({length:m.nodeCount},(_,i)=>i).find(i=>m.setupArea(origin,i)&&!m.players.some(p=>p.units.some(u=>u.pos===i)));
      assert.notEqual(target,undefined,`no setup square ${arena}/${hero}`);
      command(m,seat,'PLACE_SIDEKICK',{to:target});
    }
    assert.equal(m.phase,'ACTIVE');
    command(m,1,'MANEUVER');
    const before=view(m,1).yourMovement.allowance;
    const player=m.players[0];
    const boostCard=player.hand.find(c=>Number(c.boost)>0);
    assert(boostCard,`no boost in hand ${arena}/${hero}`);
    const originalHand=player.hand.length,originalDiscard=player.discard.length;
    command(m,1,'BOOST',{cardId:boostCard.uid});
    assert.equal(view(m,1).yourMovement.allowance,before+boostCard.boost);
    assert.equal(view(m,1).yourMovement.boosted,true);
    assert.equal(player.hand.length,originalHand-1);
    assert.equal(player.discard.length,originalDiscard+1);
    assert.equal(m.actions,1);
    assert.throws(()=>command(m,1,'BOOST',{cardId:player.hand[0]?.uid}),/já foi reforçada/);
    command(m,1,'END_MOVE');
    assert.throws(()=>command(m,1,'BOOST',{cardId:player.hand[0]?.uid}),/Inicie uma manobra/);
    total+=8;
  }
}
console.log(`V97.10: ${total} verificações de BOOST de manobra Online aprovadas.`);
