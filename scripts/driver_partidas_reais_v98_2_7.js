(() => {
  const history=[];
  const state=()=>({mode:interactionState,active:activePlayer,actions:actionsLeft,hp1:fighter1?.hp,hp2:fighter2?.hp,gameOver:isGameOver,turn:brmBattleRound,hand1:fighter1?.hand?.length,hand2:fighter2?.hand?.length,deck1:fighter1?.deck?.length,deck2:fighter2?.deck?.length});
  function step(){
    const s=state();
    if(!fighter1||!fighter2||isGameOver)return;
    if(v59ChoiceActive){
      const opt=document.querySelector('#v59-choice-options .v59-choice-btn, #v59-choice-extras .v59-choice-btn');
      if(opt){opt.click();return;}
      const target=document.querySelector('#v59-choice-player-groups .v59-target-card');
      if(target){target.click();document.getElementById('v59-choice-confirm').click();return;}
    }
    if(interactionState==='SETUP_SIDEKICKS'){const valid=getValidSidekickSetupNodes(currentSetupTask.fighter);if(valid.length)onCellClicked(valid[0]);return;}
    if(interactionState==='SETUP_ALICE_SIZE'){confirmAliceInitialSize('BIG');return;}
    if(interactionState==='DEFEND_SELECT_CARD'){const enemy=(activePlayer===1?fighter2:fighter1);let best=-1,score=-1;enemy.hand.forEach((c,i)=>{if(isCardValidForDefense(c,tempTarget)&&(Number(c.val)||0)>score){best=i;score=Number(c.val)||0;}});onHumanDefenseSelected(best);return;}
    if(interactionState==='ARTHUR_PRE_BOOST_SELECT'||interactionState==='ATTACK_BOOST_SELECT'){onHumanAttackBoostSelected(-1);return;}
    if(interactionState==='MANEUVER_QUEUE'){
      if(!currentManeuverActor){const m=maneuverFightersQueue[0];if(m)selectManeuverActor(m.obj);else skipCurrentFighterMove();return;}
      const mover=currentManeuverActor, enemy=(activePlayer===1?fighter2:fighter1);
      const moves=getValidMoves(mover.obj,getManeuverMaxDist(mover),activePlayer);
      if(moves.length){moves.sort((a,b)=>calcDistance(a,enemy.pos)-calcDistance(b,enemy.pos)); if(calcDistance(moves[0],enemy.pos)<calcDistance(mover.obj.pos,enemy.pos)){onCellClicked(moves[0]);return;}}
      skipCurrentFighterMove();return;
    }
    if(interactionState==='POST_COMBAT_MOVE'||interactionState==='CHOOSE_COMBAT_MOVER'||interactionState==='LOOKING_GLASS_TELEPORT'){skipCurrentFighterMove();return;}
    if(interactionState==='DISCARD_EXCESS'){const me=(activePlayer===1?fighter1:fighter2);if(me.hand.length)manualDiscardCard(0);return;}
    if(interactionState==='RESTLESS_SPIRITS_SELECT'||interactionState==='RESTLESS_SPIRITS_ADJACENT')return;
    if(activePlayer!==1||interactionState!=='IDLE'||isProcessingTurn)return;
    if(actionsLeft<=0){checkHandLimitBeforeEndTurn();return;}
    const mine=getAllMyFighters(1), their=getAllMyFighters(2);
    let plan=null;
    for(let i=0;i<fighter1.hand.length;i++){
      const c=fighter1.hand[i];if(c.type!=='ATAQUE'&&c.type!=='VERSATIL')continue;
      for(const atk of mine){if(c.who!=='ANY'&&((c.who==='HERO')!==atk.isHero))continue;
      for(const tgt of their){if(canAttack(atk,tgt)){let score=(c.val||0)*4+(tgt.isHero?15:0)+(tgt.obj.hp<=(c.val||0)?30:0);if(!plan||score>plan.score)plan={i,atk,tgt,score};}}}
    }
    if(plan){tempAttackCardIdx=plan.i;tempAttacker=plan.atk;tempTarget=plan.tgt;processCombatLogic();return;}
    actionManeuver();
  }
  window.__BRMDriver={step,state,history};
})();
