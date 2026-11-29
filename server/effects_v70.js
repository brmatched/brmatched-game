'use strict';
/* V70 — subconjunto de efeitos autoritativos, sem decisões pendentes.
   Rejeitamos explicitamente as cartas que exigem escolhas complexas. */
const META=new Set(['name','type','val','who','count','boost','img','desc','uid']);
const SUPPORTED=new Set(['isFeint','isRegroup','isRegroupNew','draw','isAidChosen',
  'randomDiscardOpponent','damageOpposingFighter','bonusVsHero','bonusDmg','isGrail','isMomentous','toggleSize','isVoyage','heal','canBoostAtk',
  'isLookingGlass','isSnickerSnack','searchExcalibur','isProphecyNew',
  'isWingedFrenzy','reviveHarpia','isManxomeFoe','isSkirmish','isMadAsAHatter','isBewildermentNew','isLeapAwaySinbad','pushOther','inspectHand','isRestlessSpirits']);
function flags(card){return Object.keys(card||{}).filter(k=>!META.has(k));}
const CHOICE_FLAGS=new Set(['discardOpponent','directDmg','adjDmgAfter','pushSelf']);
const CHOICE_NAMES=new Set(['Hiss and Slither','Clutching Claws','A Momentary Glance','Dash','Divine Intervention','Swift Strike',
 'The Other Side of the Mushroom','Jaws That Bite','Eat Me',"I'm Late, I'm Late",
 'Voyage to the City of the Man-Eating Apes','Voyage to the Creature With Eyes Like Coals of Fire',
 'Voyage to the Cannibals With the Root of Madness','Toil and Danger',
 'The Hounds of Mighty Zeus','Command the Storms','The Lady of the Lake','Prophecy','Looking Glass','Snicker-Snack',
 'Winged Frenzy','Manxome Foe','Skirmish','Mad as a Hatter','Bewilderment','Leap Away','Restless Spirits','Voyage to the Valley of the Giant Snakes']);
function supported(card){
 const fields=flags(card);
 return fields.every(k=>SUPPORTED.has(k)||(CHOICE_NAMES.has(card?.name)&&CHOICE_FLAGS.has(k)))
    &&(!card?.canBoostAtk||['Second Shot','Noble Sacrifice'].includes(card.name))
    &&(!card?.isLookingGlass||card.name==='Looking Glass')
    &&(!card?.isSnickerSnack||card.name==='Snicker-Snack')
    &&(!card?.isProphecyNew||card.name==='Prophecy')
    &&(!card?.searchExcalibur||card.name==='The Lady of the Lake')
    &&(!card?.isRestlessSpirits||card.name==='Restless Spirits')
    &&(!card?.isSkirmish||card.name==='Skirmish')
    &&(!card?.isManxomeFoe||card.name==='Manxome Foe')
    &&(!card?.isLeapAwaySinbad||card.name==='Leap Away')
    &&(!card?.isBewildermentNew||card.name==='Bewilderment')
    &&(!card?.inspectHand||card.name==='Voyage to the Valley of the Giant Snakes')
    &&(!card?.isMadAsAHatter||card.name==='Mad as a Hatter')
    &&(!card?.isWingedFrenzy||card.name==='Winged Frenzy')
    &&(!card?.reviveHarpia||card.name==='Winged Frenzy');
}
function toggleSize(p){if(p.hero==='alice')p.size=p.size==='BIG'?'SMALL':'BIG';}
function draw(m,p,count){
 for(let i=0;i<count;i++){
   if(p.deck.length){p.hand.push(p.deck.pop());continue;}
   for(const u of p.units){if(u.hp>0){u.hp=Math.max(0,u.hp-2);if(u.hp===0)u.pos=-1;}}
   m.log.push('Exaustão: 2 de dano aos combatentes de J'+p.seat);
 }
}
function resolve(m,attackPlayer,defPlayer,attacker,target,ac,dc,attackBoost=0,defenseBoost=0){
 const attackerFeint=Boolean(ac.isFeint),defenderFeint=Boolean(dc?.isFeint);
 const attackEffects=!defenderFeint,defenseEffects=!!dc&&!attackerFeint;
 const prevAttack=Number(ac.val)||0,prevDefense=Number(dc?.val)||0;
 // V78: primeiro determinar o VALOR da carta, depois somar os reforços.
 // Momentous Shift substitui o valor impresso por 5; não cancela reforços
 // de Arthur/Noble Sacrifice que foram escolhidos antes da resolução.
 const shiftedAttack=attackEffects&&ac.isMomentous&&Number.isInteger(m.turnStartPositions?.[attackPlayer.seat]?.[attacker.id])&&m.turnStartPositions[attackPlayer.seat][attacker.id]!==attacker.pos;
 const shiftedDefense=defenseEffects&&dc?.isMomentous&&Number.isInteger(m.turnStartPositions?.[defPlayer.seat]?.[target.id])&&m.turnStartPositions[defPlayer.seat][target.id]!==target.pos;
 let atk=(shiftedAttack?5:prevAttack)+(defenderFeint ? 0 : attackBoost);
 let def=(shiftedDefense?5:prevDefense)+defenseBoost;
 // V73: Manxome Foe descarta o topo e soma o BOOST apenas se não foi anulada por Finta.
 const foeBoost=(player,c,active)=>{
   if(!active||!c?.isManxomeFoe||!player.deck.length)return 0;
   const top=player.deck.pop();player.discard.push(top);
   m.log.push(`Manxome Foe (J${player.seat}): revelou ${top.name}, BOOST +${Number(top.boost)||0}`);
   return Number(top.boost)||0;
 };
 if(attackEffects)atk+=foeBoost(attackPlayer,ac,true);
 if(defenseEffects)def+=foeBoost(defPlayer,dc,true);
 // Instantâneos (Finta) cancelam os efeitos, nunca os valores impressos.
 // Durante: defesa antes do ataque. Momento de início da ação é autoritativo.
 if(attackEffects){
   // Reforço de Noble Sacrifice/Second Shot e passiva Arthur foi somado após determinar o valor base.
   if(ac.bonusVsHero&&target.hero)atk+=Number(ac.bonusVsHero);
   // O ataque de Viagem recebe +1 por outra Viagem já no descarte.
   // A carta atual já foi movida ao descarte no servidor, então é excluída.
   if(ac.isVoyage&&attackPlayer.hero==='sinbad')atk+=attackPlayer.discard.filter(c=>c.isVoyage&&c.uid!==ac.uid).length;
 }
 // Bônus exclusivo do próprio herói Alice, nunca do Coelho.
 if(attackPlayer.hero==='alice'&&attacker.hero&&attackPlayer.size==='BIG')atk+=2;
 if(defPlayer.hero==='alice'&&target.hero&&defPlayer.size==='SMALL')def+=1;
 // V79: o modo Local usa DANO FINAL para determinar o vencedor.
 // Bewilderment pode impedir o dano mesmo com ataque impresso superior.
 const damage=defenseEffects&&dc?.isBewildermentNew?0:Math.max(0,atk-def);
 const won=damage>0;
 target.hp=Math.max(0,target.hp-damage);if(!target.hp)target.pos=-1;
 m.log.push(`Combate: ${attacker.name} → ${target.name} (${damage} dano, ataque ${atk}, defesa ${def})`);
 // V79: o modo Local finaliza imediatamente quando um herói é derrotado
 // pelo dano do combate, antes de compras e curas APÓS. Evita exaustão
 // tardia que poderia transformar uma vitória já encerrada em empate.
 if(m.players.some(p=>p.units[0].hp<=0)) {
   return {damage,won,atk,def,canceledAttack:defenderFeint,canceledDefense:attackerFeint};
 }
 // Após combate: ordem do defensor e depois do atacante.
 if(defenseEffects&&dc){
   if(dc.isGrail&&target.hp>0&&target.hp<=4)target.hp=Math.min(target.maxHp,8);
   if(dc.isRegroup||dc.isRegroupNew)draw(m,defPlayer,won?1:2);
   if(dc.draw)draw(m,defPlayer,Number(dc.draw));
   if(dc.toggleSize)toggleSize(defPlayer);
   if(dc.heal&&target.hp>0)target.hp=Math.min(target.maxHp,target.hp+Number(dc.heal));
 }
 if(attackEffects){
   if(ac.name==='Voyage Home'&&attackPlayer.hero==='sinbad'){
     const recover=attackPlayer.discard.filter(c=>c.isVoyage&&c.uid!==ac.uid);
     attackPlayer.discard=attackPlayer.discard.filter(c=>!recover.includes(c));
     attackPlayer.hand.push(...recover);
     m.log.push(`Voyage Home: Sinbad recuperou ${recover.length} Viagens`);
   }
   if(ac.bonusDmg&&won&&target.hp>0){target.hp=Math.max(0,target.hp-Number(ac.bonusDmg));if(!target.hp)target.pos=-1;}
   if(ac.isRegroup||ac.isRegroupNew)draw(m,attackPlayer,won?2:1);
   if(ac.isAidChosen&&won)draw(m,attackPlayer,2);
   if(ac.draw)draw(m,attackPlayer,Number(ac.draw));
   if(ac.toggleSize)toggleSize(attackPlayer);
   if(ac.heal&&attacker.hp>0)attacker.hp=Math.min(attacker.maxHp,attacker.hp+Number(ac.heal));
 }
 return {damage,won,atk,def,canceledAttack:defenderFeint,canceledDefense:attackerFeint};
}
module.exports={flags,supported,resolve,draw,toggleSize};
