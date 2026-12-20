'use strict';
// ============================================================================
// BRMATCHED BETA 6.0 — PONTE DE EXECUÇÃO LIVE (HOUDINI × O GÊNIO & MINA DO REI SALOMÃO)
// Suporta 100% das 25 novas cartas, Passivas (Artista da Fuga / Poder Infinito),
// Efeitos de Reforço do Houdini, Três Desejos do Gênio, IA, 1v1 Local e Online 24h.
// ============================================================================

const BRM6_HERO_IDS = new Set(['houdini', 'genio']);

function brm6InitFighter(fighter) {
  if (!fighter) return;
  fighter.genioWishesVal4 = false;
  fighter.houdiniBoostedManeuver = false;
}

function brm6OnTurnStartAuto(nextFighter) {
  [typeof fighter1 !== 'undefined' ? fighter1 : null, typeof fighter2 !== 'undefined' ? fighter2 : null].forEach(f => {
    if (!f) return;
    f.genioWishesVal4 = false;
    f.houdiniBoostedManeuver = false;
  });
  if (nextFighter) {
    nextFighter.genioWishesVal4 = false;
    nextFighter.houdiniBoostedManeuver = false;
  }
}

function brm6CleanCardFlags(card) {
  if (!card) return;
  delete card._b6SmokeResolved;
  delete card._b6OnlineSmokeSwap;
  delete card._b6SleightResolved;
  delete card._b6LampResolved;
  delete card._b6IllusionOppResolved;
  delete card._b6BoostResolved;
  delete card._b6CombatBoostVal;
  delete card._b6BoostEffectsQueue;
  delete card._b6RevealBoostCards;
}

function brm6PopCardFromDiscard(pile, card) {
  if (!Array.isArray(pile) || !card) return null;
  let idx = pile.lastIndexOf(card);
  if (idx < 0 && typeof brmFindCardIndexInPile === 'function') {
    idx = brmFindCardIndexInPile(pile, card);
  }
  if (idx < 0) {
    for (let i = pile.length - 1; i >= 0; i--) {
      if (pile[i] && pile[i].name === card.name) { idx = i; break; }
    }
  }
  return idx >= 0 ? pile.splice(idx, 1)[0] : null;
}

function brm6OwnerPlayer(owner) {
  return owner === fighter1 ? 1 : 2;
}

function brm6EnemyOf(owner) {
  return owner === fighter1 ? fighter2 : fighter1;
}

function brm6IsAiController(playerNum) {
  return currentGameMode === 'solo' && playerNum === 2;
}

function brm6GetAllAliveUnits() {
  const list = [];
  [fighter1, fighter2].forEach(f => {
    if (!f) return;
    if (f.hp > 0 && f.pos >= 0) list.push(f);
    (f.sidekicks || []).forEach(sk => {
      if (sk && sk.hp > 0 && sk.pos >= 0) list.push(sk);
    });
  });
  return list;
}

function brm6GetAliveEnemiesOf(owner) {
  const enemy = brm6EnemyOf(owner);
  if (!enemy) return [];
  const list = [];
  if (enemy.hp > 0 && enemy.pos >= 0) list.push(enemy);
  (enemy.sidekicks || []).forEach(sk => {
    if (sk && sk.hp > 0 && sk.pos >= 0) list.push(sk);
  });
  return list;
}

// ----------------------------------------------------------------------------
// PROTEÇÃO: "E A BELA BESS!" (descate causado por efeito de oponente -> compra 1)
// ----------------------------------------------------------------------------
function brm6OnCardDiscardedByOpponent(victim, discardedCard, sourceLabel = '') {
  if (!victim || !discardedCard) return;
  if (victim.id === 'houdini' && discardedCard.name === 'And the Beautiful Bess!') {
    const pTag = victim === fighter1 ? 'p1' : 'p2';
    addBattleLog(`🎭 E A BELA BESS! Descartada por efeito de oponente${sourceLabel ? ` (${sourceLabel})` : ''}: ${victim.name} compra 1 carta!`, pTag);
    if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
    window.BRMatchedFX?.houdiniBoostFX?.(victim.pos, '🎭 E a Bela Bess! +1 carta');
    drawCard(victim);
  }
}

// ----------------------------------------------------------------------------
// PROTEÇÃO: "UM MÁGICO NUNCA REVELA SEUS SEGREDOS" (cancela efeito de olhar a mão)
// ----------------------------------------------------------------------------
function brm6CheckRevealHandCancel(viewerPlayer, targetOwner, sourceLabel, onProceed, onCanceled = null) {
  if (!targetOwner || targetOwner.id !== 'houdini' || !Array.isArray(targetOwner.hand)) {
    if (typeof onProceed === 'function') onProceed();
    return false;
  }
  const secretIdx = targetOwner.hand.findIndex(c => c && c.name === 'A Magician Never Reveals His Secrets');
  if (secretIdx < 0) {
    if (typeof onProceed === 'function') onProceed();
    return false;
  }
  const targetPlayer = brm6OwnerPlayer(targetOwner);
  // No Online, se o Houdini está no outro PC (mão oculta), não conseguimos ver se ele tem a carta localmente
  if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && targetPlayer !== onlineMySeat) {
    if (typeof onProceed === 'function') onProceed();
    return false;
  }

  const opts = [
    { label: '🎩 Revelar [Um Mágico Nunca Revela Seus Segredos] e CANCELAR o efeito!', cancel: true, score: 100 },
    { label: 'Manter a carta escondida (deixar o oponente olhar a mão)', cancel: false, score: 0 }
  ];
  v59Choose(opts, targetPlayer, `🎩 Segredo do Mágico — cancelar [${sourceLabel}]?`, pick => {
    if (pick?.cancel) {
      const pTag = targetPlayer === 1 ? 'p1' : 'p2';
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
      spawnFloatingText(targetOwner.pos, 'SEGREDO!', '#f5c542');
      addBattleLog(`🎩 UM MÁGICO NUNCA REVELA SEUS SEGREDOS! ${targetOwner.name} revelou a carta e CANCELOU [${sourceLabel}]!`, pTag);
      setBannerLog(`🎩 ${targetOwner.name} revelou Um Mágico Nunca Revela Seus Segredos e cancelou ${sourceLabel}!`, pTag, true);
      updateArenaUI();
      if (typeof onCanceled === 'function') onCanceled();
      return;
    }
    if (typeof onProceed === 'function') onProceed();
  });
  return true;
}

// Helper: olhar a mão do oponente e escolher 1 carta para ele descartar (usado por Preparar o Palco e Faço Sultões de Menos)
function brm6LookAndDiscardOpponent(actorOwner, actorPlayer, sourceLabel, done) {
  const victim = brm6EnemyOf(actorOwner);
  if (!victim || !victim.hand || !victim.hand.length) {
    addBattleLog(`👁️ ${sourceLabel}: ${victim?.name || 'oponente'} não tem cartas na mão.`, actorPlayer === 1 ? 'p1' : 'p2');
    done();
    return;
  }
  brm6CheckRevealHandCancel(actorPlayer, victim, sourceLabel, () => {
    const finishDiscard = (pickedIdx, cardsPool) => {
      if (currentGameMode === 'online' && victim.hand.some(c => c && c.hidden)) {
        const pickedCard = Array.isArray(cardsPool) ? cardsPool[pickedIdx] : null;
        if (pickedCard && Number.isInteger(pickedIdx) && pickedIdx >= 0 && pickedIdx < victim.hand.length) {
          victim.hand.splice(pickedIdx, 1);
          victim.discard.push(pickedCard);
          brmOnlineQueueOpponentOp({ type: 'discardIndex', index: pickedIdx, alreadyInDiscard: true, cardName: pickedCard.name });
          brm6OnCardDiscardedByOpponent(victim, pickedCard, sourceLabel);
          addBattleLog(`👁️ ${sourceLabel}: ${actorOwner.name} escolheu [${pickedCard.titlePt || pickedCard.name}] para ${victim.name} descartar!`, actorPlayer === 1 ? 'p1' : 'p2');
        } else {
          const rem = brmDiscardRandomFromVictim(victim);
          if (rem) brm6OnCardDiscardedByOpponent(victim, rem, sourceLabel);
          addBattleLog(`👁️ ${sourceLabel}: ${victim.name} descartou 1 carta!`, actorPlayer === 1 ? 'p1' : 'p2');
        }
        window.BRMatchedFX?.forcedDiscard?.(victim, fighter1, fighter2);
        updateArenaUI();
        done();
        return;
      }
      if (Number.isInteger(pickedIdx) && victim.hand[pickedIdx]) {
        const dropped = victim.hand.splice(pickedIdx, 1)[0];
        victim.discard.push(dropped);
        window.BRMatchedFX?.forcedDiscard?.(victim, fighter1, fighter2);
        addBattleLog(`👁️ ${sourceLabel}: ${actorOwner.name} olhou a mão de ${victim.name} e fez descartar [${dropped.titlePt || dropped.name}]!`, actorPlayer === 1 ? 'p1' : 'p2');
        brm6OnCardDiscardedByOpponent(victim, dropped, sourceLabel);
      }
      updateArenaUI();
      done();
    };

    const presentChoices = (cardsList) => {
      if (!Array.isArray(cardsList) || !cardsList.length) { done(); return; }
      const opts = cardsList.map((c, idx) => ({
        label: `Descartar ${c.titlePt || c.name} (${c.type} ${c.val || 0} / Reforço ${c.boost || 0})`,
        idx,
        card: c,
        cardOwnerId: victim.id,
        revealBadge: `👁️ MÃO REVELADA DE ${String(victim.name || 'OPONENTE').toUpperCase()}`,
        score: (Number(c.val) || 0) * 10 + (c.isFeint ? 18 : 0) + (c.type === 'ESQUEMA' ? 20 : 0) + (Number(c.boost) || 0) * 3 - (c.name === 'And the Beautiful Bess!' ? 25 : 0)
      }));
      v59Choose(opts, actorPlayer, `👁️ ${sourceLabel} — escolha 1 carta da mão de ${victim.name} para descartar`, pick => {
        finishDiscard(pick ? pick.idx : 0, cardsList);
      }, true);
    };

    if (currentGameMode === 'online' && victim.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
      window.BRMatchedOnline.peekOpponentHand(sourceLabel).then(realHand => {
        if (Array.isArray(realHand) && realHand.length) presentChoices(realHand);
        else finishDiscard(-1, []);
      }).catch(() => finishDiscard(-1, []));
      return;
    }
    presentChoices(victim.hand);
  }, done);
}

// ----------------------------------------------------------------------------
// HOUDINI — EFEITOS DE REFORÇO (DISPARAM NA MANOBRA E NO COMBATE!)
// ----------------------------------------------------------------------------
function brm6TriggerBoostEffect(owner, boostCard, ownerPlayer, contextLabel, done) {
  const finish = () => { if (typeof done === 'function') done(); };
  if (!owner || owner.id !== 'houdini' || !boostCard || !boostCard.boostEffect) {
    finish();
    return false;
  }
  const pTag = ownerPlayer === 1 ? 'p1' : 'p2';
  const fx = boostCard.boostEffect;

  if (fx === 'HEAL_HOUDINI_2') {
    if (owner.hp > 0) {
      const before = owner.hp;
      owner.hp = Math.min(owner.maxHp, owner.hp + 2);
      const rec = owner.hp - before;
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
      window.BRMatchedFX?.houdiniBoostFX?.(owner.pos);
      if (rec > 0) {
        spawnFloatingText(owner.pos, `+${rec} PV`, '#2ed573');
        triggerCellAnimation(owner.pos, 'heal-anim');
        playSoundEffect('healing.mp3');
        window.BRMatchedFX?.heal?.(owner.pos, rec);
      }
      addBattleLog(`🎩 Efeito de Reforço [${boostCard.titlePt || boostCard.name}]: Houdini recuperou ${rec} PV (${owner.hp}/${owner.maxHp}).`, pTag);
      updateArenaUI();
    }
    finish();
    return true;
  }

  if (fx === 'GAIN_ACTION_ON_TURN') {
    if (ownerPlayer === activePlayer) {
      actionsLeft += 1;
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
      window.BRMatchedFX?.houdiniBoostFX?.(owner.pos, '🎭 Reforço: +1 AÇÃO!');
      spawnFloatingText(owner.pos, '+1 AÇÃO!', '#f5c542');
      addBattleLog(`🎭 Efeito de Reforço [${boostCard.titlePt || boostCard.name}]: é o seu turno — ${owner.name} ganhou +1 ação (restantes: ${actionsLeft})!`, pTag);
      updateArenaUI();
    } else {
      addBattleLog(`🎭 Efeito de Reforço [${boostCard.titlePt || boostCard.name}]: fora do seu turno (sem ação extra).`, pTag);
    }
    finish();
    return true;
  }

  if (fx === 'DRAW_1') {
    if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
    window.BRMatchedFX?.houdiniBoostFX?.(owner.pos);
    drawCard(owner);
    addBattleLog(`🎩 Efeito de Reforço [${boostCard.titlePt || boostCard.name}]: ${owner.name} comprou 1 carta.`, pTag);
    updateArenaUI();
    finish();
    return true;
  }

  if (fx === 'DEAL_2_ANY') {
    const targets = brm6GetAllAliveUnits();
    if (!targets.length) { finish(); return true; }
    const enemy = brm6EnemyOf(owner);
    const opts = targets.map(t => {
      const isEnemy = t === enemy || (enemy?.sidekicks || []).includes(t);
      const isHero = t === fighter1 || t === fighter2;
      let score = isEnemy ? (isHero ? 90 : 55) : -100;
      if (isEnemy && t.hp <= 2) score += 60;
      return {
        label: `💥 ${t.name} (${t.hp} PV) — causar 2 de dano`,
        target: t,
        pos: t.pos,
        score
      };
    });
    v59Choose(opts, ownerPlayer, `🎩 Reforço [${boostCard.titlePt || boostCard.name}]: causar 2 de dano a qualquer lutador`, pick => {
      if (pick?.target && pick.target.hp > 0) {
        if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
        window.BRMatchedFX?.houdiniBoostFX?.(pick.target.pos);
        v59ApplyDamage(pick.target, 2, `Reforço: ${boostCard.titlePt || boostCard.name}`, ownerPlayer);
      }
      finish();
    });
    return true;
  }

  if (fx === 'LOOK_DISCARD_OPP') {
    if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
    window.BRMatchedFX?.houdiniBoostFX?.(owner.pos);
    brm6LookAndDiscardOpponent(owner, ownerPlayer, `Reforço: ${boostCard.titlePt || boostCard.name}`, finish);
    return true;
  }

  finish();
  return false;
}

// ----------------------------------------------------------------------------
// HOUDINI — PASSIVA NA MANOBRA COM REFORÇO ("ARTISTA DA FUGA")
// ----------------------------------------------------------------------------
function brm6OnManeuverBoost(owner, boostCard, ownerPlayer) {
  if (!owner || owner.id !== 'houdini') return false;
  owner.houdiniBoostedManeuver = true;
  const pTag = ownerPlayer === 1 ? 'p1' : 'p2';
  if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
  spawnFloatingText(owner.pos, 'ARTISTA DA FUGA!', '#f5c542');
  addBattleLog(`🎩 ARTISTA DA FUGA! Ao reforçar a manobra, Houdini pode ser colocado em QUALQUER espaço vazio do tabuleiro!`, pTag);
  brm6TriggerBoostEffect(owner, boostCard, ownerPlayer, 'maneuver', () => {
    if (!isGameOver && interactionState === 'MANEUVER_QUEUE') {
      const bessMax = getManeuverMaxDist({ obj: owner, owner, isHero: false });
      setBannerLog(`🎩 ARTISTA DA FUGA ATIVO! Clique em Houdini para colocá-lo em QUALQUER espaço vazio (ou mova Bess em até ${bessMax}).`, pTag, true);
      updateArenaUI();
    }
  });
  return true;
}

function brm6GetHoudiniManeuverTeleportNodes(actorEntry) {
  if (!actorEntry || !actorEntry.isHero || actorEntry.obj?.id !== 'houdini') return null;
  if (!actorEntry.obj.houdiniBoostedManeuver) return null;
  return BOARD_NODES.filter(n => !isNodeOccupied(n.id)).map(n => n.id);
}

// ----------------------------------------------------------------------------
// O GÊNIO — PASSIVA DE INÍCIO DE TURNO ("PODER INFINITO")
// ----------------------------------------------------------------------------
function brm6HasTurnStartAbility(nextFighter) {
  if (!nextFighter || nextFighter.id !== 'genio' || nextFighter.hp <= 0 || nextFighter.pos < 0) return false;
  return Array.isArray(nextFighter.hand) && nextFighter.hand.length > 0;
}

function brm6RunTurnStartAbility(nextFighter, finishedFighter, activeP, finish) {
  if (!brm6HasTurnStartAbility(nextFighter)) return false;
  const hand = nextFighter.hand || [];
  const pTag = activeP === 1 ? 'p1' : 'p2';
  const enemyAlive = brm6GetAliveEnemiesOf(nextFighter);
  const canAttackNow = enemyAlive.some(e => canAttack({ obj: nextFighter, isHero: true, player: activeP }, { obj: e, isHero: e === finishedFighter, player: activeP === 1 ? 2 : 1 }));

  const opts = [
    ...hand.map((c, idx) => {
      // IA valoriza descartar cartas fracas quando tem >= 4 cartas na mão ou pode atacar/combinar
      let score = 0;
      if (hand.length >= 5 || (hand.length >= 3 && canAttackNow)) {
        score = 35 - (Number(c.val) || 0) * 6 - (c.name === 'Three Wishes' ? 30 : 0) - (c.isFeint ? 15 : 0);
      } else {
        score = -10;
      }
      return {
        label: `🧞 Descartar [${c.titlePt || c.name}] (${c.type} ${c.val || 0}) → +1 ação`,
        idx,
        handPickOwner: nextFighter,
        score
      };
    }),
    { label: 'Não usar Poder Infinito neste turno', idx: -1, stop: true, score: 12 }
  ];

  v59Choose(opts, activeP, '🧞 PODER INFINITO: descartar 1 carta para ganhar +1 ação? (opcional)', pick => {
    if (pick && Number.isInteger(pick.idx) && pick.idx >= 0 && nextFighter.hand[pick.idx]) {
      const dropped = nextFighter.hand.splice(pick.idx, 1)[0];
      nextFighter.discard.push(dropped);
      actionsLeft += 1;
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('genio_wish');
      window.BRMatchedFX?.genioWishFX?.(nextFighter.pos, '🧞 PODER INFINITO! +1 AÇÃO');
      spawnFloatingText(nextFighter.pos, '+1 AÇÃO!', '#a855f7');
      addBattleLog(`🧞 PODER INFINITO! ${nextFighter.name} descartou [${dropped.titlePt || dropped.name}] e ganhou +1 ação (total: ${actionsLeft} ações)!`, pTag);
      updateArenaUI();
    }
    finish();
  }, true);
  return true;
}

// ----------------------------------------------------------------------------
// ESTRATAGEMAS BETA 6.0 (HOUDINI & O GÊNIO)
// ----------------------------------------------------------------------------
function brm6ResolveScheme(owner, card, activeP) {
  if (!owner || !card) return false;
  const pTag = activeP === 1 ? 'p1' : 'p2';
  const finishScheme = () => {
    updateArenaUI();
    if (!isGameOver && actionsLeft <= 0) checkHandLimitBeforeEndTurn();
  };

  // 1) HOUDINI — Um Mágico Nunca Revela Seus Segredos
  if (card.name === 'A Magician Never Reveals His Secrets' && owner.id === 'houdini') {
    if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
    drawCard(owner);
    if (!isGameOver) drawCard(owner);
    actionsLeft += 1;
    spawnFloatingText(owner.pos, '+2 CARTAS • +1 AÇÃO', '#f5c542');
    addBattleLog(`🎩 [Um Mágico Nunca Revela Seus Segredos]: ${owner.name} comprou 2 cartas e ganhou +1 ação!`, pTag);
    finishScheme();
    return true;
  }

  // 2) BESS — Preparar o Palco (Compre 3 cartas. Em seguida, coloque 1 carta da mão no topo do baralho.)
  if (card.name === 'Set the Stage' && owner.id === 'houdini') {
    if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
    for (let i = 0; i < 3 && !isGameOver; i++) drawCard(owner);
    if (isGameOver || !owner.hand.length) { finishScheme(); return true; }
    const opts = owner.hand.map((c, idx) => ({
      label: `Colocar [${c.titlePt || c.name}] (${c.type} ${c.val || 0}) no topo do baralho`,
      idx,
      handPickOwner: owner,
      score: -(Number(c.val) || 0) * 5 - (c.boostEffect ? 12 : 0)
    }));
    v59Choose(opts, activeP, '🎭 Preparar o Palco: escolha 1 carta da mão para colocar no topo do baralho', pick => {
      if (pick && Number.isInteger(pick.idx) && owner.hand[pick.idx]) {
        const topCard = owner.hand.splice(pick.idx, 1)[0];
        owner.deck.push(topCard);
        addBattleLog(`🎭 [Preparar o Palco]: ${owner.name} comprou 3 cartas e colocou 1 carta de volta no topo do baralho.`, pTag);
      }
      finishScheme();
    }, true);
    return true;
  }

  // 3) O GÊNIO — Três Desejos (Ganhe 1 ação + escolha 1 de 3 efeitos!)
  if (card.name === 'Three Wishes' && owner.id === 'genio') {
    actionsLeft += 1;
    if (typeof playBeta6Sfx === 'function') playBeta6Sfx('genio_wish');
    const enemy = brm6EnemyOf(owner);
    const enemyAlive = brm6GetAliveEnemiesOf(owner);
    const canAtk = enemyAlive.some(e => canAttack({ obj: owner, isHero: true, player: activeP }, { obj: e, isHero: e === enemy, player: activeP === 1 ? 2 : 1 }));
    const lowCards = (owner.hand || []).filter(c => (c.type === 'ATAQUE' || c.type === 'VERSATIL') && (Number(c.val) || 0) <= 3).length;

    const opts = [
      {
        label: '🃏 Desejo 1: Compre 5 cartas',
        wish: 'DRAW_5',
        score: (owner.deck.length >= 5 && owner.hand.length <= 3) ? 90 : (owner.deck.length >= 5 ? 45 : -20)
      },
      {
        label: '⚡ Desejo 2: Pelo resto do turno, valores das suas cartas são 4 (inalteráveis)',
        wish: 'VAL_4',
        score: (canAtk && lowCards >= 1) ? 85 : 25
      },
      {
        label: `🔥 Desejo 3: ${enemy?.name || 'Oponente'} descarta 2 cartas`,
        wish: 'OPP_DISCARD_2',
        score: (enemy?.hand?.length >= 2) ? (enemy.hand.length <= 3 ? 95 : 65) : 5
      }
    ];
    v59Choose(opts, activeP, '🧞 TRÊS DESEJOS (+1 ação garantida): escolha o seu desejo!', pick => {
      const w = pick?.wish || 'DRAW_5';
      if (w === 'DRAW_5') {
        for (let i = 0; i < 5 && !isGameOver; i++) drawCard(owner);
        window.BRMatchedFX?.genioWishFX?.(owner.pos, '🧞 TRÊS DESEJOS: +5 CARTAS!');
        spawnFloatingText(owner.pos, '+5 CARTAS!', '#38bdf8');
        addBattleLog(`🧞 [Três Desejos]: ${owner.name} ganhou +1 ação e comprou 5 cartas!`, pTag);
        finishScheme();
      } else if (w === 'VAL_4') {
        owner.genioWishesVal4 = true;
        window.BRMatchedFX?.genioWishFX?.(owner.pos, '✨ TRÊS DESEJOS: TODAS AS CARTAS = 4!');
        spawnFloatingText(owner.pos, 'CARTAS = 4!', '#f5c542');
        addBattleLog(`🧞 [Três Desejos]: ${owner.name} ganhou +1 ação! Pelo resto deste turno, todas as suas cartas têm valor 4 e NÃO podem ser alteradas!`, pTag);
        finishScheme();
      } else {
        window.BRMatchedFX?.genioWishFX?.(owner.pos, '🔥 TRÊS DESEJOS: OPONENTE DESCARTA 2!');
        spawnFloatingText(enemy.pos, 'DESCARTE 2!', '#ef4444');
        addBattleLog(`🧞 [Três Desejos]: ${owner.name} ganhou +1 ação e forçou ${enemy.name} a descartar 2 cartas!`, pTag);
        const oppPlayer = activeP === 1 ? 2 : 1;
        v59ChooseDiscard(enemy, oppPlayer, 'Três Desejos (1/2)', () => {
          if (isGameOver || !enemy.hand.length) { finishScheme(); return; }
          v59ChooseDiscard(enemy, oppPlayer, 'Três Desejos (2/2)', () => {
            finishScheme();
          });
        });
      }
    });
    return true;
  }

  return false;
}

// ----------------------------------------------------------------------------
// PRÉ-COMBATE BETA 6.0 (INSTANTÂNEOS E REFORÇOS DURANTE O COMBATE)
// ----------------------------------------------------------------------------
function brm6ChooseBoostCard(owner, ownerPlayer, title, done, allowSkip = true) {
  const hand = owner?.hand || [];
  if (!hand.length) { done(null); return; }
  const opts = hand.map((c, idx) => {
    let score = (Number(c.boost) || 0) * 14;
    if (owner.id === 'houdini' && c.boostEffect) {
      if (c.boostEffect === 'DEAL_2_ANY') score += 32;
      else if (c.boostEffect === 'DRAW_1') score += 18;
      else if (c.boostEffect === 'HEAL_HOUDINI_2' && owner.hp < owner.maxHp) score += 22;
      else if (c.boostEffect === 'GAIN_ACTION_ON_TURN' && ownerPlayer === activePlayer) score += 26;
      else if (c.boostEffect === 'LOOK_DISCARD_OPP') score += 24;
    }
    score -= (Number(c.val) || 0) * 4;
    const fxHint = (owner.id === 'houdini' && c.boostDesc) ? ` • ${c.boostDesc}` : '';
    return {
      label: `⚡ +${c.boost || 0} [${c.titlePt || c.name}]${fxHint}`,
      idx,
      handPickOwner: owner,
      score
    };
  });
  if (allowSkip) opts.push({ label: 'Não reforçar', idx: -1, stop: true, score: 16 });
  v59Choose(opts, ownerPlayer, title, pick => {
    if (pick && Number.isInteger(pick.idx) && pick.idx >= 0 && owner.hand[pick.idx]) {
      const chosen = owner.hand.splice(pick.idx, 1)[0];
      owner.discard.push(chosen);
      done(chosen);
      return;
    }
    done(null);
  }, true);
}

function brm6CheckPreCombatChoices(card, defCardUsed, owner, defender, atkCanceledPre, defCanceledPre, resume) {
  const atkP = tempAttacker?.player || activePlayer;
  const defP = tempTarget?.player || (atkP === 1 ? 2 : 1);
  const isOnline = (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined');

  const delegateToDefenderOnline = (fxObj, bannerMsg) => {
    if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
    pendingAttackCard = card;
    pendingDefenseCard = defCardUsed;
    pendingOnlineEffect = Object.assign({
      controllerPlayer: defP,
      attackCardPreview: card ? {
        name: card.name,
        titlePt: card.titlePt || card.name,
        val: Number(card.val || 0),
        img: card.img || ''
      } : null
    }, fxObj);
    interactionState = 'ONLINE_DEFENDER_COMBAT_CHOICE';
    setBannerLog(bannerMsg, 'sys', true);
    updateArenaUI();
    return true;
  };

  const revealFirst = (label, next) => {
    if (typeof brmShowPreCombatReveal === 'function') brmShowPreCombatReveal(card, defCardUsed, label);
    next();
  };

  // --- 1. INSTANTÂNEO (DEFENSOR): Fumaça e Espelhos (Houdini/Bess trocam de espaço e de lutador no combate) ---
  if (defCardUsed?.name === 'Smoke and Mirrors' && defender?.id === 'houdini' && !defCanceledPre && !defCardUsed._b6SmokeResolved) {
    const bess = (defender.sidekicks || []).find(s => s && s.hp > 0 && s.pos >= 0);
    if (bess && defender.hp > 0 && defender.pos >= 0) {
      const otherIsHero = !tempTarget.isHero;
      const otherObj = otherIsHero ? defender : bess;
      const applySmokeSwap = (doSwap) => {
        defCardUsed._b6SmokeResolved = true;
        if (doSwap) {
          const pA = defender.pos;
          const pB = bess.pos;
          defender.pos = pB;
          bess.pos = pA;
          tempTarget = { obj: otherObj, isHero: otherIsHero, player: defP, owner: defender };
          if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
          window.BRMatchedFX?.houdiniEscapeFX?.(pA, pB, '🎩 Fumaça e Espelhos: troca!');
          spawnFloatingText(otherObj.pos, 'TROCA!', '#f5c542');
          addBattleLog(`🎩 [Fumaça e Espelhos]: Houdini e Bess trocaram de espaço! ${otherObj.name} assumiu a defesa.`, defP === 1 ? 'p1' : 'p2');
          updateArenaUI();
        }
        resume();
      };
      if (defCardUsed._b6OnlineSmokeSwap !== undefined) {
        const doSwap = !!defCardUsed._b6OnlineSmokeSwap;
        delete defCardUsed._b6OnlineSmokeSwap;
        applySmokeSwap(doSwap);
        return true;
      }
      if (isOnline && defP !== onlineMySeat) {
        return delegateToDefenderOnline(
          { type: 'B6_SMOKE_DEF', currentDefName: tempTarget.obj.name, otherName: otherObj.name, currentDefHp: tempTarget.obj.hp },
          `🎩 Fumaça e Espelhos: aguardando ${defender.name} decidir se troca Houdini ↔ Bess (Online)...`
        );
      }
      defCardUsed._b6SmokeResolved = true;
      const opts = [
        { label: `🎩 Trocar Houdini ↔ Bess (${otherObj.name} assume a defesa!)`, swap: true, score: tempTarget.obj.hp <= 5 ? 45 : 15 },
        { label: `Manter ${tempTarget.obj.name} na defesa`, swap: false, score: 20 }
      ];
      revealFirst('Fumaça e Espelhos (INSTANTÂNEO)', () => {
        v59Choose(opts, defP, '🎩 Fumaça e Espelhos: trocar Houdini e Bess?', pick => {
          applySmokeSwap(!!pick?.swap);
        });
      });
      return true;
    }
  }

  // --- 2. INSTANTÂNEO (DEFENSOR): De Volta à Lâmpada (O Gênio recupera 4 PV) ---
  if (defCardUsed?.name === 'Back in the Lamp' && defender?.id === 'genio' && !defCanceledPre && !defCardUsed._b6LampResolved) {
    defCardUsed._b6LampResolved = true;
    if (defender.hp > 0) {
      const before = defender.hp;
      defender.hp = Math.min(defender.maxHp, defender.hp + 4);
      const rec = defender.hp - before;
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('genio_lamp');
      window.BRMatchedFX?.genioWishFX?.(defender.pos, `🪔 De Volta à Lâmpada! +${rec} PV`);
      if (rec > 0) {
        spawnFloatingText(defender.pos, `+${rec} PV`, '#2ed573');
        triggerCellAnimation(defender.pos, 'heal-anim');
        playSoundEffect('healing.mp3');
        window.BRMatchedFX?.heal?.(defender.pos, rec);
      }
      addBattleLog(`🧞 [De Volta à Lâmpada]: O Gênio recuperou ${rec} PV (${defender.hp}/${defender.maxHp})!`, defP === 1 ? 'p1' : 'p2');
      updateArenaUI();
    }
  }

  // --- 3. INSTANTÂNEO (ATACANTE): Fumaça e Espelhos ---
  if (card?.name === 'Smoke and Mirrors' && owner?.id === 'houdini' && !atkCanceledPre && !card._b6SmokeResolved) {
    const bess = (owner.sidekicks || []).find(s => s && s.hp > 0 && s.pos >= 0);
    if (bess && owner.hp > 0 && owner.pos >= 0) {
      card._b6SmokeResolved = true;
      const otherIsHero = !tempAttacker.isHero;
      const otherObj = otherIsHero ? owner : bess;
      const opts = [
        { label: `🎩 Trocar Houdini ↔ Bess (${otherObj.name} assume o ataque!)`, swap: true, score: 25 },
        { label: `Manter ${tempAttacker.obj.name} no ataque`, swap: false, score: 20 }
      ];
      revealFirst('Fumaça e Espelhos (INSTANTÂNEO)', () => {
        v59Choose(opts, atkP, '🎩 Fumaça e Espelhos: trocar Houdini e Bess?', pick => {
          if (pick?.swap) {
            const pA = owner.pos;
            const pB = bess.pos;
            owner.pos = pB;
            bess.pos = pA;
            tempAttacker = { obj: otherObj, isHero: otherIsHero, player: atkP, owner };
            if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
            window.BRMatchedFX?.houdiniEscapeFX?.(pA, pB, '🎩 Fumaça e Espelhos: troca!');
            spawnFloatingText(otherObj.pos, 'TROCA!', '#f5c542');
            addBattleLog(`🎩 [Fumaça e Espelhos]: Houdini e Bess trocaram de espaço! ${otherObj.name} assumiu o ataque.`, atkP === 1 ? 'p1' : 'p2');
            updateArenaUI();
          }
          resume();
        });
      });
      return true;
    }
  }

  // --- 4. INSTANTÂNEO (ATACANTE): Prestidigitação (trocar carta de ataque pela mão) ---
  if (card?.name === 'Sleight of Hand' && owner?.id === 'houdini' && !atkCanceledPre && !card._b6SleightResolved) {
    card._b6SleightResolved = true;
    const eligible = (owner.hand || [])
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => c && c.name !== 'Sleight of Hand' && (c.type === 'ATAQUE' || c.type === 'VERSATIL') &&
        (c.who === 'ANY' || (c.who === 'HERO' && tempAttacker?.isHero) || (c.who === 'SIDEKICK' && !tempAttacker?.isHero)));
    if (eligible.length > 0) {
      const opts = [
        ...eligible.map(({ c, idx }) => ({
          label: `🃏 Trocar por [${c.titlePt || c.name}] (${c.type} ${c.val})`,
          idx,
          handPickOwner: owner,
          score: (Number(c.val) || 0) * 15 + (c.name === 'The Big Reveal' ? 18 : 0)
        })),
        { label: 'Manter Prestidigitação (Ataque 1)', idx: -1, stop: true, score: 5 }
      ];
      revealFirst('Prestidigitação (INSTANTÂNEO)', () => {
        v59Choose(opts, atkP, '🎩 Prestidigitação: retornar à mão e jogar outra carta?', pick => {
          if (pick && Number.isInteger(pick.idx) && pick.idx >= 0 && owner.hand[pick.idx]) {
            const newCard = owner.hand.splice(pick.idx, 1)[0];
            // Remove Prestidigitação do descarte (compatível com objetos desserializados no Online) e devolve à mão
            const returnedSleight = brm6PopCardFromDiscard(owner.discard, card) || card;
            brm6CleanCardFlags(returnedSleight);
            owner.hand.push(returnedSleight);
            owner.discard.push(newCard);
            pendingAttackCard = newCard;
            if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
            const fxPos = tempAttacker?.obj?.pos ?? owner.pos;
            if (Number.isInteger(fxPos) && fxPos >= 0) spawnFloatingText(fxPos, 'PRESTIDIGITAÇÃO!', '#f5c542');
            addBattleLog(`🎩 [Prestidigitação]: ${owner.name} devolveu Prestidigitação à mão e jogou [${newCard.titlePt || newCard.name}]!`, atkP === 1 ? 'p1' : 'p2');
            updateArenaUI();
            checkAttackBoostPhase(newCard, defCardUsed);
            return;
          }
          resume();
        }, true);
      });
      return true;
    }
  }

  // --- 5. IMEDIATAMENTE (ATACANTE): Uma Ilusão do Meu Próprio Desenho — oponente pode REFORÇAR a carta dele ---
  if (card?.name === 'An Illusion of My Own Design' && owner?.id === 'houdini' && !atkCanceledPre && !card._b6IllusionOppResolved) {
    if (defCardUsed && defender?.hand?.length > 0) {
      if (isOnline && defP !== onlineMySeat) {
        return delegateToDefenderOnline(
          { type: 'B6_ILLUSION_DEF_BOOST', defCardTitle: defCardUsed.titlePt || defCardUsed.name },
          `⚡ Uma Ilusão: aguardando ${defender.name} decidir se reforça a defesa (Online)...`
        );
      }
      card._b6IllusionOppResolved = true;
      revealFirst('Uma Ilusão do Meu Próprio Desenho (IMEDIATAMENTE)', () => {
        brm6ChooseBoostCard(defender, defP, `⚡ Uma Ilusão: ${defender.name} pode REFORÇAR [${defCardUsed.titlePt || defCardUsed.name}]`, chosen => {
          if (chosen) {
            const bVal = Number(chosen.boost) || 0;
            defCardUsed._b6CombatBoostVal = Number(defCardUsed._b6CombatBoostVal || 0) + bVal;
            addBattleLog(`⚡ [Uma Ilusão]: ${defender.name} reforçou a defesa com [${chosen.titlePt || chosen.name}] (+${bVal})!`, defP === 1 ? 'p1' : 'p2');
            brm6TriggerBoostEffect(defender, chosen, defP, 'combat', resume);
            return;
          }
          resume();
        });
      });
      return true;
    }
    card._b6IllusionOppResolved = true;
  }

  // --- 6. DURANTE O COMBATE (DEFENSOR): A Grande Fuga (pode REFORÇAR) ---
  if (defCardUsed?.name === 'Grand Escape' && defender?.id === 'houdini' && !defCanceledPre && !defCardUsed._b6BoostResolved) {
    if (defender.hand.length > 0) {
      if (isOnline && defP !== onlineMySeat) {
        return delegateToDefenderOnline(
          { type: 'B6_GRAND_ESCAPE_DEF_BOOST' },
          `🎩 A Grande Fuga: aguardando ${defender.name} decidir se reforça a defesa (Online)...`
        );
      }
      defCardUsed._b6BoostResolved = true;
      revealFirst('A Grande Fuga (DURANTE O COMBATE)', () => {
        brm6ChooseBoostCard(defender, defP, '🎩 A Grande Fuga: descartar 1 carta para REFORÇAR esta defesa?', chosen => {
          if (chosen) {
            const bVal = Number(chosen.boost) || 0;
            defCardUsed._b6CombatBoostVal = Number(defCardUsed._b6CombatBoostVal || 0) + bVal;
            addBattleLog(`🎩 [A Grande Fuga]: ${defender.name} reforçou com [${chosen.titlePt || chosen.name}] (+${bVal})!`, defP === 1 ? 'p1' : 'p2');
            brm6TriggerBoostEffect(defender, chosen, defP, 'combat', resume);
            return;
          }
          resume();
        });
      });
      return true;
    }
    defCardUsed._b6BoostResolved = true;
  }

  // --- 7. DURANTE O COMBATE (ATACANTE): Floreio / Uma Ilusão do Meu Próprio Desenho (pode REFORÇAR 1x) ---
  if ((card?.name === 'Flourish' || card?.name === 'An Illusion of My Own Design') && owner?.id === 'houdini' && !atkCanceledPre && !card._b6BoostResolved) {
    card._b6BoostResolved = true;
    if (owner.hand.length > 0) {
      revealFirst(`${card.titlePt || card.name} (DURANTE O COMBATE)`, () => {
        brm6ChooseBoostCard(owner, atkP, `🎩 ${card.titlePt || card.name}: descartar 1 carta para REFORÇAR este ataque?`, chosen => {
          if (chosen) {
            const bVal = Number(chosen.boost) || 0;
            card._b6CombatBoostVal = Number(card._b6CombatBoostVal || 0) + bVal;
            addBattleLog(`🎩 [${card.titlePt || card.name}]: ${owner.name} reforçou com [${chosen.titlePt || chosen.name}] (+${bVal})!`, atkP === 1 ? 'p1' : 'p2');
            brm6TriggerBoostEffect(owner, chosen, atkP, 'combat', resume);
            return;
          }
          resume();
        });
      });
      return true;
    }
  }

  // --- 8. DURANTE O COMBATE (ATACANTE): A Grande Revelação (pode REFORÇAR até 2 VEZES!) ---
  if (card?.name === 'The Big Reveal' && owner?.id === 'houdini' && !atkCanceledPre && !card._b6BoostResolved) {
    card._b6BoostResolved = true;
    card._b6RevealBoostCards = [];
    if (owner.hand.length > 0) {
      revealFirst('A Grande Revelação (DURANTE O COMBATE)', () => {
        brm6ChooseBoostCard(owner, atkP, '🎩 A Grande Revelação (1º Reforço de até 2): escolher carta?', chosen1 => {
          if (!chosen1) { resume(); return; }
          const b1 = Number(chosen1.boost) || 0;
          card._b6CombatBoostVal = Number(card._b6CombatBoostVal || 0) + b1;
          card._b6RevealBoostCards.push(chosen1);
          addBattleLog(`🎩 [A Grande Revelação — 1º Reforço]: +${b1} com [${chosen1.titlePt || chosen1.name}]!`, atkP === 1 ? 'p1' : 'p2');
          brm6TriggerBoostEffect(owner, chosen1, atkP, 'combat', () => {
            if (isGameOver || !owner.hand.length) { resume(); return; }
            brm6ChooseBoostCard(owner, atkP, '🎩 A Grande Revelação (2º Reforço opcional): escolher 2ª carta?', chosen2 => {
              if (!chosen2) { resume(); return; }
              const b2 = Number(chosen2.boost) || 0;
              card._b6CombatBoostVal = Number(card._b6CombatBoostVal || 0) + b2;
              card._b6RevealBoostCards.push(chosen2);
              addBattleLog(`🎩 [A Grande Revelação — 2º Reforço]: +${b2} com [${chosen2.titlePt || chosen2.name}]!`, atkP === 1 ? 'p1' : 'p2');
              brm6TriggerBoostEffect(owner, chosen2, atkP, 'combat', resume);
            });
          });
        });
      });
      return true;
    }
  }

  return false;
}

// ----------------------------------------------------------------------------
// HANDLER NO PC DO DEFENSOR PARA ESCOLHAS ONLINE BETA 6.0
// ----------------------------------------------------------------------------
function brm6HandleOnlineDefenderChoice(fx, myFighter, onlineSeat, sendBackToResolve) {
  if (!fx || !fx.type || !String(fx.type).startsWith('B6_')) return false;
  const finishSend = (tag) => {
    if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
    if (isGameOver) {
      brmOnlineActiveDefenderChoiceKey = '';
      pendingOnlineEffect = null;
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        if (typeof window.BRMatchedOnline.pushStateNow === 'function') window.BRMatchedOnline.pushStateNow(tag + '-ko');
        else window.BRMatchedOnline.scheduleSync(tag + '-ko');
      }
      return;
    }
    sendBackToResolve(tag);
  };
  const runAfterOnlineReveal = (label, openFn) => {
    const atkPreview = fx.attackCardPreview || pendingAttackCard;
    if (atkPreview && typeof brmRevealCardsBeforeCombatChoice === 'function') {
      brmRevealCardsBeforeCombatChoice(atkPreview, pendingDefenseCard, label, openFn);
    } else {
      openFn();
    }
    return true;
  };

  if (fx.type === 'B6_SMOKE_DEF' && pendingDefenseCard) {
    return runAfterOnlineReveal('Fumaça e Espelhos (INSTANTÂNEO)', () => {
      v59Choose([
        { label: `🎩 Trocar Houdini ↔ Bess (${fx.otherName || 'Outro'} assume a defesa!)`, swap: true, score: (Number(fx.currentDefHp) || 10) <= 5 ? 45 : 15 },
        { label: `Manter ${fx.currentDefName || 'atual'} na defesa`, swap: false, score: 20 }
      ], onlineSeat, '🎩 Fumaça e Espelhos: trocar Houdini e Bess?', pick => {
        pendingDefenseCard._b6OnlineSmokeSwap = !!pick?.swap;
        finishSend('b6-smoke-def-chosen');
      });
    });
  }

  if (fx.type === 'B6_ILLUSION_DEF_BOOST' && pendingAttackCard && pendingDefenseCard) {
    return runAfterOnlineReveal('Uma Ilusão do Meu Próprio Desenho (IMEDIATAMENTE)', () => {
      brm6ChooseBoostCard(myFighter, onlineSeat, `⚡ Uma Ilusão: ${myFighter.name} pode REFORÇAR [${fx.defCardTitle || pendingDefenseCard.titlePt || pendingDefenseCard.name}]`, chosen => {
        pendingAttackCard._b6IllusionOppResolved = true;
        if (chosen) {
          const bVal = Number(chosen.boost) || 0;
          pendingDefenseCard._b6CombatBoostVal = Number(pendingDefenseCard._b6CombatBoostVal || 0) + bVal;
          addBattleLog(`⚡ [Uma Ilusão]: ${myFighter.name} reforçou a defesa com [${chosen.titlePt || chosen.name}] (+${bVal})!`, onlineSeat === 1 ? 'p1' : 'p2');
          brm6TriggerBoostEffect(myFighter, chosen, onlineSeat, 'combat', () => finishSend('b6-illusion-boost-chosen'));
          return;
        }
        finishSend('b6-illusion-boost-skipped');
      });
    });
  }

  if (fx.type === 'B6_GRAND_ESCAPE_DEF_BOOST' && pendingDefenseCard) {
    return runAfterOnlineReveal('A Grande Fuga (DURANTE O COMBATE)', () => {
      brm6ChooseBoostCard(myFighter, onlineSeat, '🎩 A Grande Fuga: descartar 1 carta para REFORÇAR esta defesa?', chosen => {
        pendingDefenseCard._b6BoostResolved = true;
        if (chosen) {
          const bVal = Number(chosen.boost) || 0;
          pendingDefenseCard._b6CombatBoostVal = Number(pendingDefenseCard._b6CombatBoostVal || 0) + bVal;
          addBattleLog(`🎩 [A Grande Fuga]: ${myFighter.name} reforçou com [${chosen.titlePt || chosen.name}] (+${bVal})!`, onlineSeat === 1 ? 'p1' : 'p2');
          brm6TriggerBoostEffect(myFighter, chosen, onlineSeat, 'combat', () => finishSend('b6-grand-escape-boost-chosen'));
          return;
        }
        finishSend('b6-grand-escape-boost-skipped');
      });
    });
  }

  return false;
}

// ----------------------------------------------------------------------------
// CÁLCULO DE COMBATE BETA 6.0 (REFORÇOS, TRUQUE DE SALÃO, TRÊS DESEJOS = 4)
// Ordem oficial Unmatched DURANTE O COMBATE: Defensor resolve ANTES do Atacante.
// ----------------------------------------------------------------------------
function brm6ApplyCombatCalculation(ctx) {
  if (!ctx) return;
  const { owner, enemyOwner, card, defCardUsed, atkFeinted, defFeinted, visualLogs, atkEffectNotes, defEffectNotes } = ctx;

  // 1) DURANTE O COMBATE DO DEFENSOR (resolve primeiro):
  if (defCardUsed && !defFeinted) {
    if (Number(defCardUsed._b6CombatBoostVal) > 0) {
      const b = Number(defCardUsed._b6CombatBoostVal);
      ctx.defPower += b;
      defEffectNotes.push(`Reforço de combate +${b}`);
      visualLogs.push(`${defCardUsed.titlePt || defCardUsed.name}: defesa reforçada em +${b}!`);
    }
    if (defCardUsed.name === 'This Is No Parlor Trick' && enemyOwner?.id === 'genio' && card && !owner?.genioWishesVal4) {
      const boostVal = Number(card.boost) || 0;
      ctx.atkPower = boostVal;
      defEffectNotes.push(`ataque do oponente = Reforço (${boostVal})`);
      visualLogs.push(`Isso Não É Truque de Salão: valor do ataque ajustado para o Reforço (${boostVal})!`);
    }
  }

  // 2) DURANTE O COMBATE DO ATACANTE (resolve depois do defensor):
  if (card && !atkFeinted) {
    if (Number(card._b6CombatBoostVal) > 0) {
      const b = Number(card._b6CombatBoostVal);
      ctx.atkPower += b;
      atkEffectNotes.push(`Reforço de combate +${b}`);
      visualLogs.push(`${card.titlePt || card.name}: reforçado em +${b}!`);
    }
    if (card.name === 'This Is No Parlor Trick' && owner?.id === 'genio' && defCardUsed && !enemyOwner?.genioWishesVal4) {
      const boostVal = Number(defCardUsed.boost) || 0;
      ctx.defPower = boostVal;
      atkEffectNotes.push(`defesa do oponente = Reforço (${boostVal})`);
      visualLogs.push(`Isso Não É Truque de Salão: valor da defesa ajustado para o Reforço (${boostVal})!`);
    }
  }

  // 3) O Gênio — Três Desejos (modo 2): valores das suas cartas são 4 e NÃO podem ser alterados neste turno!
  if (owner?.id === 'genio' && owner.genioWishesVal4 && card) {
    ctx.atkPower = 4;
    atkEffectNotes.push('Três Desejos: valor travado em 4');
    visualLogs.push('🧞 Três Desejos: valor da carta d\'O Gênio travado em 4 (inalterável)!');
  }
  if (enemyOwner?.id === 'genio' && enemyOwner.genioWishesVal4 && defCardUsed) {
    ctx.defPower = 4;
    defEffectNotes.push('Três Desejos: valor travado em 4');
    visualLogs.push('🧞 Três Desejos: valor da carta d\'O Gênio travado em 4 (inalterável)!');
  }
}

// ----------------------------------------------------------------------------
// HOUDINI — "PARTE DO ESPETÁCULO" (INTERCEPTA DERROTA -> VIDA = 4 + TELEPORTE)
// ----------------------------------------------------------------------------
function brm6InterceptAllPartOfTheShow(state) {
  if (!state || !state.defCardUsed || state.defCardUsed.name !== 'All Part of the Show') return false;
  if (!state.tempTarget?.obj || state.tempTarget.obj.hp > 0) return false;
  // "Os efeitos desta carta não podem ser cancelados. Este efeito acontece mesmo se Houdini foi derrotado."
  const u = state.tempTarget.obj;
  const restoredHp = Math.min(Number(u.maxHp || 4), 4);
  u.hp = restoredHp;
  // Se era Bess (ajudante) e killSidekick removeu a pos ou marcou morta, garante que ela permaneça viva em campo
  if (!state.tempTarget.isHero && state.enemyOwner) {
    if (!state.enemyOwner.sidekicks.includes(u)) state.enemyOwner.sidekicks.push(u);
    if (u.pos < 0) {
      const fallback = BOARD_NODES.find(n => !isNodeOccupied(n.id));
      u.pos = fallback ? fallback.id : 0;
    }
  }
  state._b6PartOfShowRevived = true;
  const pTag = state.tempTarget.player === 1 ? 'p1' : 'p2';
  if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_revive');
  window.BRMatchedFX?.houdiniReviveFX?.(u.pos, `🎩 PARTE DO ESPETÁCULO! ${u.name} voltou com ${restoredHp} PV!`);
  spawnFloatingText(u.pos, 'PARTE DO ESPETÁCULO! 4 PV', '#f5c542');
  triggerCellAnimation(u.pos, 'heal-anim');
  addBattleLog(`🎩 PARTE DO ESPETÁCULO! ${u.name} evitou a derrota, definiu a vida para ${restoredHp} PV e vai reaparecer em qualquer espaço!`, pTag);
  updateArenaUI();
  return true;
}

// ----------------------------------------------------------------------------
// PÓS-COMBATE BETA 6.0 (TODAS AS CARTAS DE HOUDINI E O GÊNIO)
// ----------------------------------------------------------------------------
function brm6AfterCombatCard(card, state, cardOwner, player, isAttacking, choices) {
  if (!card || !cardOwner || !BRM6_HERO_IDS.has(cardOwner.id)) return;
  const myUnit = isAttacking ? state.tempAttacker : state.tempTarget;
  const oppUnit = isAttacking ? state.tempTarget : state.tempAttacker;
  const enemyOwner = isAttacking ? state.enemyOwner : state.owner;
  const iWon = isAttacking ? state.attackerWonCombat : state.defenderWonCombat;
  const iLost = !iWon;
  const pTag = player === 1 ? 'p1' : 'p2';

  const pickEmptySpaceTeleport = (unitObj, label, afterPlace = null) => {
    choices.push(done => {
      if (!unitObj || unitObj.hp <= 0) { done(); return; }
      const empty = BOARD_NODES.filter(n => !isNodeOccupied(n.id) || n.id === unitObj.pos);
      if (!empty.length) { done(); return; }
      const enemies = brm6GetAliveEnemiesOf(cardOwner);
      const opts = empty.map(n => {
        const minDist = enemies.length ? Math.min(...enemies.map(e => calcDistance(n.id, e.pos))) : 3;
        const adjCount = enemies.filter(e => calcDistance(n.id, e.pos) === 1).length;
        // Para Eu Estou Livre, IA gosta de pousar adjacente a inimigos! Para fugas, gosta de manter distância segura.
        let score = label.includes('Livre')
          ? adjCount * 45 - minDist * 6
          : (unitObj.hp <= 5 ? minDist * 14 : -Math.abs(minDist - 2) * 8);
        return { label: `Colocar ${unitObj.name} na casa ${n.id + 1}`, pos: n.id, score };
      });
      v59Choose(opts, player, `${label}: escolha qualquer espaço vazio para ${unitObj.name}`, pick => {
        if (pick && Number.isInteger(pick.pos)) {
          const oldPos = unitObj.pos;
          unitObj.pos = pick.pos;
          if (typeof playBeta6Sfx === 'function') playBeta6Sfx(cardOwner.id === 'genio' ? 'genio_freed' : 'houdini_escape');
          if (cardOwner.id === 'genio') window.BRMatchedFX?.genioFreedFX?.(oldPos, unitObj.pos, `🧞 ${label}!`);
          else window.BRMatchedFX?.houdiniEscapeFX?.(oldPos, unitObj.pos, `🎩 ${label}!`);
          spawnFloatingText(unitObj.pos, 'TELEPORTE!', '#38bdf8');
          addBattleLog(`✨ [${label}]: ${unitObj.name} foi colocado na casa ${unitObj.pos + 1}.`, pTag);
          updateArenaUI();
          if (typeof afterPlace === 'function') afterPlace(unitObj);
        }
        done();
      });
    });
  };

  // === HOUDINI ===
  if (card.name === 'All Part of the Show' && state._b6PartOfShowRevived && !isAttacking) {
    pickEmptySpaceTeleport(myUnit.obj, 'Parte do Espetáculo');
  }

  if (card.name === 'Grand Escape' && iWon && myUnit.obj.hp > 0) {
    pickEmptySpaceTeleport(myUnit.obj, 'A Grande Fuga');
  }

  if (card.name === 'For My Next Trick') {
    choices.push(done => {
      const allies = getAllMyFighters(player).filter(f => f?.obj?.hp > 0 && f.obj.pos >= 0);
      const finishTrick = () => {
        if (!isGameOver) drawCard(cardOwner);
        actionsLeft += 1;
        spawnFloatingText(cardOwner.pos, '+1 CARTA • +1 AÇÃO', '#f5c542');
        addBattleLog(`🎩 [Para o Meu Próximo Truque]: ${cardOwner.name} comprou 1 carta e ganhou +1 ação!`, pTag);
        updateArenaUI();
        done();
      };
      if (!allies.length) { finishTrick(); return; }
      const moveOpts = [];
      allies.forEach(a => {
        const dests = getValidMoves(a.obj, 1, player, false);
        dests.forEach(d => moveOpts.push({ label: `Mover ${a.obj.name} → casa ${d + 1}`, unit: a.obj, pos: d, score: 20 }));
      });
      moveOpts.push({ label: 'Não mover lutadores', unit: null, pos: -1, score: 5 });
      v59Choose(moveOpts, player, '🎩 Para o Meu Próximo Truque: mover 1 lutador em até 1 espaço', pick => {
        if (pick?.unit && Number.isInteger(pick.pos) && pick.pos >= 0) {
          pick.unit.pos = pick.pos;
          addBattleLog(`🎩 [Para o Meu Próximo Truque]: ${pick.unit.name} moveu-se para a casa ${pick.pos + 1}.`, pTag);
        }
        finishTrick();
      });
    });
  }

  if (card.name === 'The Big Reveal' && Array.isArray(card._b6RevealBoostCards) && card._b6RevealBoostCards.length > 0) {
    const usedBoosts = [...card._b6RevealBoostCards];
    choices.push(done => {
      const opts = usedBoosts.map((bc, idx) => ({
        label: `🃏 Retornar [${bc.titlePt || bc.name}] à mão`,
        card: bc,
        cardOwnerId: cardOwner.id,
        revealBadge: '🎩 CARTAS USADAS NO REFORÇO',
        cardRef: bc,
        idx,
        score: (Number(bc.val) || 0) * 10 + (Number(bc.boost) || 0) * 8
      }));
      v59Choose(opts, player, '🎩 A Grande Revelação: escolha 1 carta usada no Reforço para retornar à mão', pick => {
        const chosen = pick?.cardRef || usedBoosts[0];
        if (chosen) {
          const recovered = brm6PopCardFromDiscard(cardOwner.discard, chosen);
          if (recovered) {
            cardOwner.hand.push(recovered);
          }
          if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_boost');
          addBattleLog(`🎩 [A Grande Revelação]: ${cardOwner.name} retornou [${chosen.titlePt || chosen.name}] para a mão!`, pTag);
          updateArenaUI();
        }
        done();
      });
    });
  }

  if (card.name === 'Vanishing Act') {
    choices.push(done => {
      const fighters = [];
      if (myUnit?.obj?.hp > 0 && myUnit.obj.pos >= 0) fighters.push({ label: `Mover ${myUnit.obj.name} (até 3 espaços)`, unit: myUnit, score: 25 });
      if (oppUnit?.obj?.hp > 0 && oppUnit.obj.pos >= 0) fighters.push({ label: `Mover ${oppUnit.obj.name} (até 3 espaços)`, unit: oppUnit, score: 20 });
      if (!fighters.length) { done(); return; }
      const chooseDest = (chosenUnit) => {
        const dests = getValidMoves(chosenUnit.obj, 3, chosenUnit.player, true);
        if (!dests.length) { done(); return; }
        const opts = [
          ...dests.map(d => ({ label: `Mover ${chosenUnit.obj.name} → casa ${d + 1}`, pos: d, score: 15 })),
          { label: 'Manter na casa atual', pos: -1, score: 0 }
        ];
        v59Choose(opts, player, `🎩 Ato de Desaparecimento: mover ${chosenUnit.obj.name} até 3 espaços (atravessa inimigos)`, pick => {
          if (pick && Number.isInteger(pick.pos) && pick.pos >= 0) {
            const oldPos = chosenUnit.obj.pos;
            chosenUnit.obj.pos = pick.pos;
            if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
            window.BRMatchedFX?.houdiniEscapeFX?.(oldPos, pick.pos, '🎩 Ato de Desaparecimento!');
            addBattleLog(`🎩 [Ato de Desaparecimento]: ${chosenUnit.obj.name} moveu-se para a casa ${pick.pos + 1}.`, pTag);
            updateArenaUI();
          }
          done();
        });
      };
      if (fighters.length === 1) { chooseDest(fighters[0].unit); return; }
      v59Choose(fighters, player, '🎩 Ato de Desaparecimento: qual lutador do combate mover?', pick => {
        chooseDest((pick || fighters[0]).unit);
      });
    });
  }

  // === O GÊNIO ===
  if (card.name === 'Careful What You Wish For' && iLost && myUnit.obj.hp > 0) {
    choices.push(done => {
      const adjEnemies = brm6GetAliveEnemiesOf(cardOwner).filter(e => calcDistance(myUnit.obj.pos, e.pos) === 1);
      if (!adjEnemies.length) { done(); return; }
      const opts = adjEnemies.map(e => ({ label: `💥 Causar 1 de dano em ${e.name} (${e.hp} PV)`, target: e, pos: e.pos, score: e.hp <= 1 ? 100 : 50 }));
      v59Choose(opts, player, '🧞 Cuidado Com o Que Deseja: escolha 1 oponente adjacente para causar 1 de dano', pick => {
        if (pick?.target) v59ApplyDamage(pick.target, 1, 'Cuidado Com o Que Deseja', player);
        done();
      });
    });
  }

  if (card.name === 'I Am Freed' && myUnit.obj.hp > 0) {
    pickEmptySpaceTeleport(myUnit.obj, 'Eu Estou Livre', (placedUnit) => {
      const adjAll = brm6GetAllAliveUnits().filter(u => u !== placedUnit && calcDistance(placedUnit.pos, u.pos) === 1);
      adjAll.forEach(u => {
        v59ApplyDamage(u, 1, 'Eu Estou Livre', player);
      });
      if (adjAll.length) {
        addBattleLog(`🧞 [Eu Estou Livre]: causou 1 de dano a ${adjAll.length} lutador(es) adjacente(s)!`, pTag);
      }
    });
  }

  if (card.name === 'I Grant You Death' && myUnit.obj.hp > 0) {
    choices.push(done => {
      const adjAll = brm6GetAllAliveUnits().filter(u => u !== myUnit.obj && calcDistance(myUnit.obj.pos, u.pos) === 1);
      if (!adjAll.length) { done(); return; }
      const enemy = brm6EnemyOf(cardOwner);
      const opts = [
        ...adjAll.map(u => {
          const isEnemy = u === enemy || (enemy?.sidekicks || []).includes(u);
          return { label: `💥 Causar 1 de dano em ${u.name} (${u.hp} PV)`, target: u, pos: u.pos, score: isEnemy ? (u.hp <= 1 ? 100 : 60) : -50 };
        }),
        { label: 'Não causar dano (opcional)', target: null, score: 0 }
      ];
      v59Choose(opts, player, '🧞 Eu Te Concedo... A Morte: causar 1 de dano a um lutador adjacente?', pick => {
        if (pick?.target) v59ApplyDamage(pick.target, 1, 'Eu Te Concedo... A Morte', player);
        done();
      });
    });
  }

  if (card.name === "I've Made Sultans Out of Less") {
    choices.push(done => {
      brm6LookAndDiscardOpponent(cardOwner, player, 'Faço Sultões de Menos', done);
    });
  }

  if (card.name === 'Imprisoned Wrath' && myUnit.obj.hp > 0) {
    choices.push(done => {
      const adjEnemies = brm6GetAliveEnemiesOf(cardOwner).filter(e => calcDistance(myUnit.obj.pos, e.pos) === 1);
      if (!adjEnemies.length || (cardOwner.hand?.length || 0) < 2) { done(); return; }
      const bestKill = adjEnemies.some(e => e.hp <= 2);
      const opts = [
        ...adjEnemies.map(e => ({ label: `🔥 Descartar 2 cartas → 2 de dano em ${e.name} (${e.hp} PV)`, target: e, pos: e.pos, score: bestKill ? 120 : (cardOwner.hand.length >= 5 ? 55 : 15) })),
        { label: 'Não descartar (opcional)', target: null, score: 25 }
      ];
      v59Choose(opts, player, '🧞 Ira Aprisionada: descartar 2 cartas para causar 2 de dano?', pick => {
        if (!pick?.target) { done(); return; }
        const targetObj = pick.target;
        v59ChooseDiscard(cardOwner, player, 'Ira Aprisionada (1/2)', () => {
          if (isGameOver || !cardOwner.hand.length) { done(); return; }
          v59ChooseDiscard(cardOwner, player, 'Ira Aprisionada (2/2)', () => {
            if (!isGameOver && targetObj.hp > 0) v59ApplyDamage(targetObj, 2, 'Ira Aprisionada', player);
            done();
          });
        });
      });
    });
  }

  if (card.name === "Prisoner's Torment" && !isAttacking) {
    const taken = Number(state.actualDamage || 0);
    if (taken > 0) {
      choices.push(done => {
        let drawn = 0;
        for (let i = 0; i < taken && !isGameOver; i++) {
          if (!drawCard(cardOwner)) break;
          drawn++;
        }
        if (drawn > 0) {
          addBattleLog(`🧞 [Tormento do Prisioneiro]: ${cardOwner.name} sofreu ${taken} de dano e comprou ${drawn} carta(s)!`, pTag);
          updateArenaUI();
        }
        done();
      });
    }
  }

  if (card.name === 'Wishing for More Wishes') {
    choices.push(done => {
      if (enemyOwner && !isGameOver) drawCard(enemyOwner);
      let drawn = 0;
      for (let i = 0; i < 3 && !isGameOver; i++) {
        if (!drawCard(cardOwner)) break;
        drawn++;
      }
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('genio_wish');
      addBattleLog(`🧞 [Desejando Mais Desejos]: ${enemyOwner?.name || 'Oponente'} comprou 1 carta; ${cardOwner.name} comprou ${drawn} carta(s)!`, pTag);
      updateArenaUI();
      done();
    });
  }

  if (card.name === 'Your Wish Is My Command' && iWon) {
    choices.push(done => {
      if ((cardOwner.hand?.length || 0) < 2) { done(); return; }
      const opts = [
        { label: '⚡ Descartar 2 cartas → Ganhar +1 ação', go: true, score: cardOwner.hand.length >= 4 ? 65 : 15 },
        { label: 'Não descartar (opcional)', go: false, score: 25 }
      ];
      v59Choose(opts, player, '🧞 O Seu Desejo É Uma Ordem: descartar 2 cartas para ganhar +1 ação?', pick => {
        if (!pick?.go) { done(); return; }
        v59ChooseDiscard(cardOwner, player, 'O Seu Desejo É Uma Ordem (1/2)', () => {
          if (isGameOver || !cardOwner.hand.length) { done(); return; }
          v59ChooseDiscard(cardOwner, player, 'O Seu Desejo É Uma Ordem (2/2)', () => {
            if (!isGameOver) {
              actionsLeft += 1;
              if (typeof playBeta6Sfx === 'function') playBeta6Sfx('genio_wish');
              spawnFloatingText(cardOwner.pos, '+1 AÇÃO!', '#f5c542');
              addBattleLog(`🧞 [O Seu Desejo É Uma Ordem]: ${cardOwner.name} descartou 2 cartas e ganhou +1 ação!`, pTag);
              updateArenaUI();
            }
            done();
          });
        });
      });
    });
  }
}

// ----------------------------------------------------------------------------
// IA BETA 6.0 (ESQUEMAS, ATAQUES & MANOBRA)
// ----------------------------------------------------------------------------
function brm6AiScoreScheme(ai, player, card, myFighters, enemyFighters) {
  if (!ai || !card) return 0;
  if (card.name === 'A Magician Never Reveals His Secrets') return 64;
  if (card.name === 'Set the Stage') return ai.deck.length >= 3 ? 58 : 15;
  if (card.name === 'Three Wishes') return 82;
  return 0;
}

function brm6AiAttackBonus(ai, atk, tgt, card) {
  if (!ai || !card) return 0;
  let bonus = 0;
  if (ai.id === 'genio' && ai.genioWishesVal4) {
    bonus += (4 - (Number(card.val) || 0));
  }
  if (ai.id === 'houdini' && (card.name === 'The Big Reveal' || card.name === 'Flourish') && ai.hand.length >= 3) {
    bonus += 1.8;
  }
  if (ai.id === 'houdini' && card.name === 'For My Next Trick') bonus += 1.2;
  if (ai.id === 'genio' && card.name === 'I Am Freed') bonus += 1.0;
  return bonus;
}

// IA de Houdini: avalia reforçar a manobra (Artista da Fuga) para teleportar para a melhor casa do tabuleiro
// e disparar efeitos de reforço (+2 dano, cura +2, +1 ação, compra 1 ou olhar+descartar).
function brm6AiTryHoudiniEscapeManeuver(mover, enemyFighters, ai, normalBestDest, normalBestScore, onDone) {
  if (!ai || ai.id !== 'houdini' || !mover?.isHero || ai.hp <= 0 || ai.pos < 0) return false;
  if (!Array.isArray(ai.hand) || ai.hand.length < 2) return false;
  if (Number(ai._b6AiManeuverBoostVal || 0) > 0) return false;

  const emptyNodes = BOARD_NODES.filter(n => !isNodeOccupied(n.id)).map(n => n.id);
  if (!emptyNodes.length) return false;

  let bestTpDest = mover.obj.pos;
  let bestTpScore = normalBestScore;
  for (const destId of emptyNodes) {
    const sc = (typeof aiScoreManeuverDestination === 'function')
      ? aiScoreManeuverDestination(mover, destId, enemyFighters, ai)
      : 0;
    if (sc > bestTpScore) {
      bestTpScore = sc;
      bestTpDest = destId;
    }
  }

  const liveEnemies = (enemyFighters || []).filter(e => e?.obj && e.obj.hp > 0 && e.obj.pos >= 0);
  const canKillWith2 = liveEnemies.some(e => e.obj.hp <= 2);
  const oppOwner = brm6EnemyOf(ai);
  const defCardsCount = ai.hand.filter(c => c && (c.type === 'DEFESA' || c.type === 'VERSATIL')).length;

  let bestCardIdx = -1;
  let bestCardGain = -Infinity;

  ai.hand.forEach((c, idx) => {
    if (!c) return;
    // Evita queimar a única defesa quando está com pouca vida
    if ((c.type === 'DEFESA' || c.type === 'VERSATIL') && defCardsCount <= 1 && ai.hp <= 7) return;
    if (c.name === 'All Part of the Show' && ai.hp <= 6) return;

    let fxVal = 0;
    if (c.boostEffect === 'DEAL_2_ANY') fxVal = canKillWith2 ? 85 : 42;
    else if (c.boostEffect === 'HEAL_HOUDINI_2') fxVal = (ai.hp <= ai.maxHp - 2) ? (ai.hp <= 8 ? 48 : 34) : 6;
    else if (c.boostEffect === 'GAIN_ACTION_ON_TURN') fxVal = 40;
    else if (c.boostEffect === 'LOOK_DISCARD_OPP') fxVal = (oppOwner?.hand?.length > 0) ? 32 : 4;
    else if (c.boostEffect === 'DRAW_1') fxVal = (ai.deck?.length > 0) ? 24 : 2;
    else fxVal = -18;

    // Custo de perder a carta da mão (cartas muito fortes ou mão curta pesam mais)
    const handCost = (ai.hand.length <= 3 ? 16 : (ai.hand.length >= 6 ? 2 : 8)) + (Number(c.val) || 0) * 3;
    const netGain = fxVal - handCost;
    if (netGain > bestCardGain) {
      bestCardGain = netGain;
      bestCardIdx = idx;
    }
  });

  const posGain = bestTpScore - normalBestScore;
  const totalGain = posGain + bestCardGain;
  if (bestCardIdx < 0 || totalGain < 20) return false;
  // Se nem mudou para uma casa melhor nem tem boostEffect vantajoso, não desperdiça carta
  const chosenCard = ai.hand[bestCardIdx];
  if (bestTpDest === mover.obj.pos && !chosenCard.boostEffect) return false;

  ai.hand.splice(bestCardIdx, 1);
  ai.discard.push(chosenCard);
  ai._b6AiManeuverBoostVal = Math.max(1, Number(chosenCard.boost) || 1);

  const oldPos = mover.obj.pos;
  if (bestTpDest !== oldPos) {
    mover.obj.pos = bestTpDest;
    window.BRMatchedFX?.moveUnit?.(mover.obj, oldPos, bestTpDest, 'teleport');
  }
  if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
  window.BRMatchedFX?.houdiniEscapeFX?.(oldPos, mover.obj.pos, '🎩 IA: Artista da Fuga!');
  spawnFloatingText(mover.obj.pos, 'ARTISTA DA FUGA!', '#f5c542');
  addBattleLog(
    `🎩 IA ARTISTA DA FUGA! Houdini reforçou a manobra com [${chosenCard.titlePt || chosenCard.name}] (+${chosenCard.boost || 0}) e teleportou-se para a casa #${mover.obj.pos + 1}!`,
    'p2'
  );
  updateArenaUI();

  brm6TriggerBoostEffect(ai, chosenCard, activePlayer, 'maneuver', () => {
    if (typeof onDone === 'function') onDone();
  });
  return true;
}

// ----------------------------------------------------------------------------
// HUD BADGES BETA 6.0 (PAINEL LATERAL DO HERÓI)
// ----------------------------------------------------------------------------
function brm6GetHeroHudBadges(fighter) {
  if (!fighter) return [];
  if (fighter.id === 'houdini') {
    const boostCards = (fighter.hand || []).filter(c => c && c.boostEffect).length;
    return [
      fighter.houdiniBoostedManeuver
        ? '🎩 ARTISTA DA FUGA: TELEPORTE ATIVO!'
        : `🎩 Reforço = Teleporte (${boostCards} carta(s) com efeito)`
    ];
  }
  if (fighter.id === 'genio') {
    if (fighter.genioWishesVal4) {
      return ['✨ TRÊS DESEJOS: TODAS AS CARTAS = 4!'];
    }
    return ['🧞 Poder Infinito (Início: -1 carta = +1 ação)'];
  }
  return [];
}

if (typeof globalThis !== 'undefined') {
  globalThis.BRM6_HERO_IDS = BRM6_HERO_IDS;
  globalThis.brm6InitFighter = brm6InitFighter;
  globalThis.brm6OnTurnStartAuto = brm6OnTurnStartAuto;
  globalThis.brm6CleanCardFlags = brm6CleanCardFlags;
  globalThis.brm6OnCardDiscardedByOpponent = brm6OnCardDiscardedByOpponent;
  globalThis.brm6CheckRevealHandCancel = brm6CheckRevealHandCancel;
  globalThis.brm6TriggerBoostEffect = brm6TriggerBoostEffect;
  globalThis.brm6OnManeuverBoost = brm6OnManeuverBoost;
  globalThis.brm6GetHoudiniManeuverTeleportNodes = brm6GetHoudiniManeuverTeleportNodes;
  globalThis.brm6HasTurnStartAbility = brm6HasTurnStartAbility;
  globalThis.brm6RunTurnStartAbility = brm6RunTurnStartAbility;
  globalThis.brm6ResolveScheme = brm6ResolveScheme;
  globalThis.brm6CheckPreCombatChoices = brm6CheckPreCombatChoices;
  globalThis.brm6HandleOnlineDefenderChoice = brm6HandleOnlineDefenderChoice;
  globalThis.brm6ApplyCombatCalculation = brm6ApplyCombatCalculation;
  globalThis.brm6InterceptAllPartOfTheShow = brm6InterceptAllPartOfTheShow;
  globalThis.brm6AfterCombatCard = brm6AfterCombatCard;
  globalThis.brm6AiScoreScheme = brm6AiScoreScheme;
  globalThis.brm6AiAttackBonus = brm6AiAttackBonus;
  globalThis.brm6AiTryHoudiniEscapeManeuver = brm6AiTryHoudiniEscapeManeuver;
  globalThis.brm6GetHeroHudBadges = brm6GetHeroHudBadges;
}
