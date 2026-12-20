'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — PONTE DE EXECUÇÃO LIVE (MOTOR, IA, 1v1 LOCAL E ONLINE)
// Conecta os 4 heróis do Volume 2 (Aquiles, Bloody Mary, Sun Wukong, Yennenga),
// Terreno Elevado (+1) nos Jardins Suspensos e Ataques Bônus em cadeia ao engine.js.
// ============================================================================

const BRM5_HERO_IDS = new Set(['aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga']);
let brm5PendingBonusAttack = null;

function brm5GetArenaObj() {
  return (typeof ARENAS_DATA !== 'undefined' && typeof activeArenaId !== 'undefined')
    ? (ARENAS_DATA[activeArenaId] || null)
    : null;
}

function brm5GetLiveHighGroundBonus(attackerPos, defenderPos) {
  const arena = brm5GetArenaObj();
  if (!arena || !Array.isArray(arena.highGroundEdges)) return 0;
  return arena.highGroundEdges.some(([fromId, toId]) => fromId === attackerPos && toId === defenderPos) ? 1 : 0;
}

function brm5InitFighter(fighter) {
  if (!fighter) return;
  fighter.patroclusFallen = false;
  fighter.actionsTakenThisTurn = 0;
  fighter.clonesInReserve = fighter.id === 'sun_wukong' ? 3 : 0;
  fighter.b5CloneSeq = 0;
}

function brm5RecordActionTaken(fighter) {
  if (!fighter) return;
  fighter.actionsTakenThisTurn = Number(fighter.actionsTakenThisTurn || 0) + 1;
}

function brm5IsThirdAction(fighter) {
  return Boolean(fighter && fighter.id === 'maria_sangrenta' && Number(fighter.actionsTakenThisTurn || 0) === 3);
}

function brm5SyncWukongReserve(fighter) {
  if (!fighter || fighter.id !== 'sun_wukong') return;
  const alive = (fighter.sidekicks || []).filter(s => s && s.hp > 0 && s.pos >= 0).length;
  fighter.clonesInReserve = Math.max(0, Math.min(3, 3 - alive));
}

function brm5SpawnWukongClone(fighter, pos) {
  if (!fighter || fighter.id !== 'sun_wukong' || !Number.isInteger(pos) || pos < 0) return null;
  brm5SyncWukongReserve(fighter);
  if (fighter.clonesInReserve <= 0 || isNodeOccupied(pos)) return null;
  fighter.b5CloneSeq = Number(fighter.b5CloneSeq || 0) + 1;
  const clone = {
    name: 'Clone',
    maxHp: 1,
    hp: 1,
    range: 1,
    pos,
    startTurnPos: pos,
    isHero: false,
    iconImg: fighter.sidekick?.iconImg || 'LAYOUT/ICONES DOS HEROIS/sun wukong clone.png',
    iconFallback: '🐵',
    owner: fighter
  };
  fighter.sidekicks = Array.isArray(fighter.sidekicks) ? fighter.sidekicks.filter(s => s && s.hp > 0 && s.pos >= 0) : [];
  fighter.sidekicks.push(clone);
  brm5SyncWukongReserve(fighter);
  if (typeof playBeta5Sfx === 'function') playBeta5Sfx('wukong_clone');
  window.BRMatchedFX?.wukongCloneFX?.(fighter.pos, pos);
  return clone;
}

function brm5GetEligibleYennengaArchers(yennenga) {
  if (!yennenga || yennenga.id !== 'yennenga' || yennenga.hp <= 0 || yennenga.pos < 0) return [];
  return (yennenga.sidekicks || []).filter(sk => sk && sk.hp > 0 && sk.pos >= 0 && shareZone(yennenga.pos, sk.pos));
}

function brm5CleanCardFlags(card) {
  if (!card) return;
  delete card._brmPreChoiceRevealed;
  delete card._b5HelmResolved;
  delete card._b5SwappedToPatroclus;
  delete card._b5SurpriseVolleyResolved;
  delete card._b5TauntingResolved;
  delete card._b5TauntingIgnoredDef;
  delete card._b5ShieldResolved;
  delete card._b5ShieldReviveArcher;
  delete card._b5DoomResolved;
  delete card._b5DoomBuffed;
  delete card._b5OxBoostResolved;
  delete card._b5TortoiseBoostResolved;
  delete card._b5OppBoostVal;
  delete card._b5BrokenGlassResolved;
  delete card._b5BrokenGlassDelta;
  delete card._b5BrokenGlassFinalVal;
  delete card._b5OnlineChoiceResult;
}

function brm5OnSidekickKilled(sk) {
  if (!sk) return;
  const owner = sk.owner || (fighter1?.sidekicks?.includes(sk) ? fighter1 : (fighter2?.sidekicks?.includes(sk) ? fighter2 : null));
  if (!owner) return;
  const pTag = owner === fighter1 ? 'p1' : 'p2';
  if (owner.id === 'aquiles' && !owner.patroclusFallen) {
    owner.patroclusFallen = true;
    let dropped = [];
    for (let i = 0; i < 2 && owner.hand.length > 0; i++) {
      const c = brmDiscardRandomFromVictim(owner);
      if (c) dropped.push(c.titlePt || c.name);
    }
    if (dropped.length) window.BRMatchedFX?.forcedDiscard?.(owner, fighter1, fighter2);
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('aquiles_fury');
    window.BRMatchedFX?.achillesFuryFX?.(owner.pos);
    addBattleLog(`🔥 FÚRIA DE AQUILES! Pátroclo caiu: Aquiles descartou ${dropped.length} carta(s) aleatória(s) e agora ganha +2 em TODOS os ataques e compra 1 carta ao vencer combates!`, pTag);
  }
  if (owner.id === 'sun_wukong') {
    brm5SyncWukongReserve(owner);
  }
}

// ----------------------------------------------------------------------------
// YENNENGA — DIVISÃO DE DANO COM ARQUEIRAS NA ZONA
// ----------------------------------------------------------------------------
function brm5BuildYennengaSplitOptions(yennenga, damage, archers) {
  const opts = [];
  const cap = Math.min(damage, archers.reduce((s, a) => s + a.hp, 0));
  if (archers.length === 1) {
    const a0 = archers[0];
    for (let d0 = Math.min(damage, a0.hp); d0 >= 0; d0--) {
      const rem = damage - d0;
      const label = d0 === 0
        ? `Yennenga sofre todo o dano (${damage})`
        : `🏹 Arqueira absorve ${d0} (${a0.hp}→${a0.hp - d0} PV) • Yennenga sofre ${rem}`;
      opts.push({ label, alloc: [d0], yennengaDmg: rem, score: d0 * 14 - (d0 >= a0.hp ? 4 : 0) });
    }
  } else {
    const a0 = archers[0], a1 = archers[1];
    for (let d0 = Math.min(damage, a0.hp); d0 >= 0; d0--) {
      for (let d1 = Math.min(damage - d0, a1.hp); d1 >= 0; d1--) {
        const totalAbs = d0 + d1;
        const rem = damage - totalAbs;
        const label = totalAbs === 0
          ? `Yennenga sofre todo o dano (${damage})`
          : `🏹 Arqueiras absorvem ${totalAbs} (${d0}+${d1}) • Yennenga sofre ${rem}`;
        let score = totalAbs * 15 - (d0 >= a0.hp ? 5 : 0) - (d1 >= a1.hp ? 5 : 0);
        if (yennenga.hp - rem <= 0) score -= 500;
        opts.push({ label, alloc: [d0, d1], yennengaDmg: rem, score });
      }
    }
  }
  return opts;
}

function brm5ApplySplitAllocation(yennenga, archers, alloc, yennengaDmg, label, dealerPlayer) {
  const yPlayer = yennenga === fighter1 ? 1 : 2;
  const pTag = yPlayer === 1 ? 'p1' : 'p2';
  let totalToArchers = 0;
  let firstAbsorbedPos = -1;
  archers.forEach((a, i) => {
    const dmg = Math.max(0, Math.min(a.hp, Number(alloc[i]) || 0));
    if (dmg > 0) {
      totalToArchers += dmg;
      const pos = a.pos;
      if (firstAbsorbedPos < 0 && Number.isInteger(pos) && pos >= 0) firstAbsorbedPos = pos;
      a.hp = Math.max(0, a.hp - dmg);
      if (a.hp === 0) killSidekick(a);
      if (Number.isInteger(pos) && pos >= 0) {
        spawnFloatingText(pos, `-${dmg}`, '#f59e0b');
        triggerCellAnimation(pos, 'damage-anim');
      }
      if (dealerPlayer && dealerPlayer !== yPlayer && typeof brmRecordDamageDealt === 'function') {
        brmRecordDamageDealt(dealerPlayer, dmg);
      }
    }
  });
  const rem = Math.max(0, Math.min(yennenga.hp, Number(yennengaDmg) || 0));
  if (rem > 0) {
    yennenga.hp = Math.max(0, yennenga.hp - rem);
    if (Number.isInteger(yennenga.pos) && yennenga.pos >= 0) {
      spawnFloatingText(yennenga.pos, `-${rem}`, '#ef4444');
      triggerCellAnimation(yennenga.pos, 'damage-anim');
    }
    if (dealerPlayer && dealerPlayer !== yPlayer && typeof brmRecordDamageDealt === 'function') {
      brmRecordDamageDealt(dealerPlayer, rem);
    }
  }
  if (totalToArchers > 0) {
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('yennenga_shield');
    if (firstAbsorbedPos >= 0) window.BRMatchedFX?.yennengaShieldFX?.(yennenga.pos, firstAbsorbedPos, totalToArchers);
  }
  addBattleLog(`🏹 Passiva de Yennenga [${label}]: Arqueiras absorveram ${totalToArchers} dano; Yennenga sofreu ${rem} (${yennenga.hp} PV).`, pTag);
  checkGameWinner();
  updateArenaUI();
  return rem;
}

function brm5InterceptYennengaDamage(target, damage, label, dealerPlayer, onDone = null, combatState = null) {
  if (!target || !target.isHero || target.id !== 'yennenga' || damage <= 0 || target.hp <= 0) return false;
  const archers = brm5GetEligibleYennengaArchers(target);
  if (!archers.length) return false;
  const yPlayer = target === fighter1 ? 1 : 2;
  const isAi = (currentGameMode === 'solo' && yPlayer === 2);

  if (isAi) {
    const aiApi = globalThis.BRM5_IA;
    const arena = brm5GetArenaObj();
    const alloc = [];
    if (aiApi?.brm5BotAllocateYennengaDamage && arena) {
      const res = aiApi.brm5BotAllocateYennengaDamage(
        target,
        archers.map((a, idx) => ({ id: String(idx), hp: a.hp, pos: a.pos })),
        damage,
        arena
      );
      archers.forEach((_, idx) => alloc.push(Number(res?.[String(idx)] || 0)));
    } else {
      let left = damage;
      archers.forEach(a => {
        const take = Math.min(left, Math.max(0, a.hp));
        alloc.push(take);
        left -= take;
      });
    }
    const absorbed = alloc.reduce((s, v) => s + v, 0);
    brm5ApplySplitAllocation(target, archers, alloc, Math.max(0, damage - absorbed), label, dealerPlayer);
    if (typeof onDone === 'function') onDone(Math.max(0, damage - absorbed));
    return true;
  }

  // Modo Online: se quem sofre dano é o oponente, delega a escolha para o PC dele!
  if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && yPlayer !== onlineMySeat) {
    let savedCombat = null;
    if (combatState) {
      pendingAttackCard = combatState.card ? Object.assign({}, combatState.card) : null;
      pendingDefenseCard = combatState.defCardUsed ? Object.assign({}, combatState.defCardUsed) : null;
      savedCombat = {
        atkPower: combatState.atkPower,
        defPower: combatState.defPower,
        netDamage: combatState.netDamage,
        atkFeinted: !!combatState.atkFeinted,
        defFeinted: !!combatState.defFeinted,
        attackerWonCombat: !!combatState.attackerWonCombat,
        defenderWonCombat: !!combatState.defenderWonCombat,
        boostApplied: Number(combatState.boostApplied || 0)
      };
    }
    pendingOnlineEffect = {
      type: 'B5_YENNENGA_SPLIT',
      controllerPlayer: yPlayer,
      damage,
      label: String(label || 'Dano'),
      dealerPlayer: dealerPlayer || (yPlayer === 1 ? 2 : 1),
      savedCombat
    };
    interactionState = 'B5_YENNENGA_SPLIT_DAMAGE';
    setBannerLog(`🏹 Passiva de Yennenga: aguardando ${target.name} dividir ${damage} de dano com Arqueiras (Online)...`, 'sys', true);
    updateArenaUI();
    return true;
  }

  // Se já existe um modal aberto (raro em dano síncrono de efeito), aplica distribuição inteligente segura
  if (typeof v59ChoiceActive !== 'undefined' && v59ChoiceActive && !onDone) {
    const opts = brm5BuildYennengaSplitOptions(target, damage, archers);
    opts.sort((a, b) => (b.score || 0) - (a.score || 0));
    const best = opts[0];
    brm5ApplySplitAllocation(target, archers, best.alloc, best.yennengaDmg, label, dealerPlayer);
    return true;
  }

  const opts = brm5BuildYennengaSplitOptions(target, damage, archers);
  v59Choose(opts, yPlayer, `🏹 Passiva de Yennenga — dividir ${damage} de dano (${label})`, pick => {
    const chosen = pick || opts[opts.length - 1];
    const rem = brm5ApplySplitAllocation(target, archers, chosen.alloc, chosen.yennengaDmg, label, dealerPlayer);
    if (typeof onDone === 'function') onDone(rem);
  });
  return true;
}

// ----------------------------------------------------------------------------
// INÍCIO DE TURNO (BLOODY MARY & SUN WUKONG)
// ----------------------------------------------------------------------------
function brm5OnTurnStartAuto(nextFighter) {
  if (!nextFighter) return;
  nextFighter.actionsTakenThisTurn = 0;
  brm5PendingBonusAttack = null;
  if (nextFighter.id === 'sun_wukong') brm5SyncWukongReserve(nextFighter);
  if (nextFighter.id === 'maria_sangrenta' && (nextFighter.hand?.length || 0) === 3) {
    actionsLeft += 1;
    const pTag = nextFighter === fighter1 ? 'p1' : 'p2';
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('maria_third_action');
    window.BRMatchedFX?.mirrorShatterFX?.(nextFighter.pos, '🪞 BLOODY MARY: 3ª AÇÃO DESPERTADA!');
    addBattleLog(`🪞 Habilidade de Bloody Mary: iniciou o turno com exatamente 3 cartas na mão e ganhou +1 ação (total: ${actionsLeft} ações)!`, pTag);
  }
}

function brm5HasTurnStartAbility(nextFighter) {
  if (!nextFighter || nextFighter.hp <= 0 || nextFighter.pos < 0) return false;
  if (nextFighter.id === 'sun_wukong') {
    brm5SyncWukongReserve(nextFighter);
    if (nextFighter.hp > 1 && nextFighter.clonesInReserve > 0) {
      return (ADJ_LIST[nextFighter.pos] || []).some(n => !isNodeOccupied(n));
    }
  }
  return false;
}

function brm5RunTurnStartAbility(nextFighter, finishedFighter, activeP, finish) {
  if (!nextFighter || nextFighter.id !== 'sun_wukong') return false;
  brm5SyncWukongReserve(nextFighter);
  const freeAdj = (ADJ_LIST[nextFighter.pos] || []).filter(n => !isNodeOccupied(n));
  if (nextFighter.hp <= 1 || nextFighter.clonesInReserve <= 0 || !freeAdj.length) return false;

  const aiApi = globalThis.BRM5_IA;
  const arena = brm5GetArenaObj();
  const occupied = new Set([...getAllMyFighters(1), ...getAllMyFighters(2)].map(f => f.obj.pos));
  let aiChoice = { shouldSummon: nextFighter.hp > 4, targetPos: freeAdj[0] };
  if (aiApi?.brm5BotChooseCloneSummon && arena) {
    aiChoice = aiApi.brm5BotChooseCloneSummon(
      { heroId: 'sun_wukong', sidekicks: nextFighter.sidekicks || [], clonesInReserve: nextFighter.clonesInReserve },
      nextFighter,
      finishedFighter?.pos ?? 0,
      arena,
      occupied
    );
  }

  const opts = freeAdj.map(pos => ({
    label: `🐒 Invocar Clone na Casa #${pos + 1} (-1 PV em Sun Wukong)`,
    pos,
    score: aiChoice.shouldSummon ? (pos === aiChoice.targetPos ? 60 : 25) : -20
  }));
  opts.push({
    label: `Não invocar Clone (manter ${nextFighter.hp} PV)`,
    pos: -1,
    score: aiChoice.shouldSummon ? -10 : 50
  });

  v59Choose(opts, activeP, `🐒 Sun Wukong (Início do Turno — ${nextFighter.clonesInReserve}/3 Clones na reserva): sofrer 1 de dano para invocar um Clone?`, pick => {
    if (pick && Number.isInteger(pick.pos) && pick.pos >= 0 && !isNodeOccupied(pick.pos) && nextFighter.hp > 1) {
      v59ApplyDamage(nextFighter, 1, 'Habilidade de Sun Wukong (Clone)', activeP);
      if (!isGameOver && nextFighter.hp > 0) {
        brm5SpawnWukongClone(nextFighter, pick.pos);
        addBattleLog(`🐒 Sun Wukong sofreu 1 de dano e invocou um Clone na Casa #${pick.pos + 1} (reserva: ${nextFighter.clonesInReserve}/3)!`, activeP === 1 ? 'p1' : 'p2');
        updateArenaUI();
      }
    }
    finish();
  });
  return true;
}

// ----------------------------------------------------------------------------
// ESCOLHAS PRÉ-COMBATE / IMEDIATAMENTE & DURANTE O COMBATE (checkAttackBoostPhase)
// ----------------------------------------------------------------------------
function brm5CheckPreCombatChoices(card, defCardUsed, owner, defender, atkCanceledPre, defCanceledPre, resume) {
  const atkPlayer = activePlayer;
  const defPlayer = activePlayer === 1 ? 2 : 1;
  const isOnline = (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined');

  const delegateToDefenderOnline = (fxObj, bannerMsg) => {
    if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
    pendingAttackCard = card;
    pendingDefenseCard = defCardUsed;
    pendingOnlineEffect = Object.assign({
      controllerPlayer: defPlayer,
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

  const withHumanReveal = (controllerPlayer, revealLabel, openChoiceFn) => {
    const isHuman = !(currentGameMode === 'solo' && controllerPlayer === 2) && !(isOnline && controllerPlayer !== onlineMySeat);
    if (isHuman && typeof brmRevealCardsBeforeCombatChoice === 'function') {
      brmRevealCardsBeforeCombatChoice(card, defCardUsed, revealLabel, openChoiceFn);
    } else {
      openChoiceFn();
    }
    return true;
  };

  // 1. UNDER ACHILLES' HELM (DEF, Aquiles, INSTANTÂNEO — defensor antes do atacante)
  if (defCardUsed?.name === "Under Achilles' Helm" && defender.id === 'aquiles' && !defCanceledPre && !defCardUsed._b5HelmResolved && tempTarget.isHero) {
    const patroclus = (defender.sidekicks || []).find(s => s && s.hp > 0 && s.pos >= 0);
    if (patroclus) {
      if (defCardUsed._b5OnlineChoiceResult !== undefined) {
        const swap = !!defCardUsed._b5OnlineChoiceResult;
        delete defCardUsed._b5OnlineChoiceResult;
        defCardUsed._b5HelmResolved = true;
        if (swap) {
          const pA = defender.pos, pP = patroclus.pos;
          defender.pos = pP; patroclus.pos = pA;
          defCardUsed._b5SwappedToPatroclus = true;
          window.BRMatchedFX?.helmSwapFX?.(pA, pP);
          tempTarget = { player: defPlayer, obj: patroclus, isHero: false, owner: defender };
          addBattleLog(`🛡️ Sob o Elmo de Aquiles: Aquiles trocou de espaço com Pátroclo (#${pA + 1} ↔ #${pP + 1})! Pátroclo agora defende!`, defPlayer === 1 ? 'p1' : 'p2');
          updateArenaUI();
        }
        resume();
        return true;
      }
      if (isOnline && defPlayer !== onlineMySeat) {
        return delegateToDefenderOnline(
          { type: 'B5_ACHILLES_HELM', attackVal: Number(card?.val || 0), patroclusHp: patroclus.hp, achillesHp: defender.hp },
          `🛡️ Sob o Elmo de Aquiles: aguardando ${defender.name} decidir se troca com Pátroclo (Online)...`
        );
      }
      const aiSwap = globalThis.BRM5_IA?.brm5BotShouldSwapPatroclus
        ? globalThis.BRM5_IA.brm5BotShouldSwapPatroclus(defender, patroclus, Number(card?.val || 0), (defender.hand || []).length)
        : (Number(card?.val || 0) >= 4);
      return withHumanReveal(defPlayer, 'Sob o Elmo de Aquiles (INSTANTÂNEO)', () => {
        v59Choose([
          { label: `🛡️ Trocar de espaço com Pátroclo (Pátroclo ${patroclus.hp} PV vira o defensor)`, swap: true, score: aiSwap ? 30 : 0 },
          { label: `Manter Aquiles (${defender.hp} PV) defendendo`, swap: false, score: aiSwap ? 0 : 30 }
        ], defPlayer, 'Sob o Elmo de Aquiles (INSTANTÂNEO): trocar com Pátroclo?', pick => {
          defCardUsed._b5HelmResolved = true;
          if (pick?.swap && patroclus.hp > 0) {
            const pA = defender.pos, pP = patroclus.pos;
            defender.pos = pP; patroclus.pos = pA;
            defCardUsed._b5SwappedToPatroclus = true;
            window.BRMatchedFX?.moveUnit?.(defender, pA, pP, 'teleport');
            window.BRMatchedFX?.moveUnit?.(patroclus, pP, pA, 'teleport');
            window.BRMatchedFX?.helmSwapFX?.(pA, pP);
            tempTarget = { player: defPlayer, obj: patroclus, isHero: false, owner: defender };
            addBattleLog(`🛡️ Sob o Elmo de Aquiles: Aquiles trocou de espaço com Pátroclo (#${pA + 1} ↔ #${pP + 1})! Pátroclo agora defende!`, defPlayer === 1 ? 'p1' : 'p2');
            updateArenaUI();
          }
          resume();
        });
      });
    }
    defCardUsed._b5HelmResolved = true;
  }

  // 2. SHIELD FORMATION (DEF, Yennenga, INSTANTÂNEO — atacante pode descartar 1 ou Yennenga revive 1 Arqueira)
  if (defCardUsed?.name === 'Shield Formation' && defender.id === 'yennenga' && !defCanceledPre && !defCardUsed._b5ShieldResolved) {
    const fallenArcher = (defender.sidekicks || []).find(s => s && (s.hp <= 0 || s.pos < 0));
    const zoneSpaces = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id) && shareZone(defender.pos, id));
    if (fallenArcher && zoneSpaces.length) {
      const doRevive = () => {
        if (isOnline && defPlayer !== onlineMySeat) {
          return delegateToDefenderOnline(
            { type: 'B5_SHIELD_REVIVE', zoneSpaces },
            `🏹 Escudo Protetor: aguardando Yennenga posicionar Arqueira revivida (Online)...`
          );
        }
        const opts = zoneSpaces.map(id => ({ label: `🏹 Reviver Arqueira na Casa #${id + 1}`, pos: id, score: calcDistance(id, tempAttacker.obj.pos) }));
        v59Choose(opts, defPlayer, 'Escudo Protetor: escolha o espaço na zona de Yennenga para reviver a Arqueira', pick => {
          const dest = Number.isInteger(pick?.pos) ? pick.pos : zoneSpaces[0];
          fallenArcher.hp = fallenArcher.maxHp || 2;
          fallenArcher.pos = dest;
          fallenArcher.startTurnPos = dest;
          addBattleLog(`🏹 Escudo Protetor: Yennenga reviveu uma Arqueira na Casa #${dest + 1}!`, defPlayer === 1 ? 'p1' : 'p2');
          updateArenaUI();
          resume();
        });
      };
      if (defCardUsed._b5OnlineChoiceResult !== undefined) {
        const dest = Number(defCardUsed._b5OnlineChoiceResult);
        delete defCardUsed._b5OnlineChoiceResult;
        defCardUsed._b5ShieldResolved = true;
        if (Number.isInteger(dest) && !isNodeOccupied(dest)) {
          fallenArcher.hp = fallenArcher.maxHp || 2;
          fallenArcher.pos = dest;
          fallenArcher.startTurnPos = dest;
          addBattleLog(`🏹 Escudo Protetor: Yennenga reviveu uma Arqueira na Casa #${dest + 1}!`, defPlayer === 1 ? 'p1' : 'p2');
          updateArenaUI();
        }
        resume();
        return true;
      }
      if (!owner.hand.length) {
        defCardUsed._b5ShieldResolved = true;
        doRevive();
        return true;
      }
      return withHumanReveal(atkPlayer, 'Escudo Protetor (INSTANTÂNEO)', () => {
        v59Choose([
          { label: 'Descartar 1 carta para impedir Yennenga de reviver Arqueira', discard: true, score: owner.hand.length >= 4 ? 20 : 2 },
          { label: 'Não descartar (Yennenga revive 1 Arqueira na zona)', discard: false, score: owner.hand.length >= 4 ? 8 : 20 }
        ], atkPlayer, 'Escudo Protetor (INSTANTÂNEO): descartar 1 carta?', choice => {
          defCardUsed._b5ShieldResolved = true;
          if (choice?.discard && owner.hand.length) {
            v59ChooseDiscard(owner, atkPlayer, 'Escudo Protetor', () => resume());
          } else {
            doRevive();
          }
        });
      });
    }
    defCardUsed._b5ShieldResolved = true;
  }

  // 3. SURPRISE VOLLEY (ATK, Yennenga, INSTANTÂNEO — revive 1 Arqueira na zona do alvo e troca atacante OU +1 ação)
  if (card?.name === 'Surprise Volley' && owner.id === 'yennenga' && !atkCanceledPre && !card._b5SurpriseVolleyResolved) {
    const fallenArcher = (owner.sidekicks || []).find(s => s && (s.hp <= 0 || s.pos < 0));
    const zoneSpaces = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id) && shareZone(tempTarget.obj.pos, id));
    if (fallenArcher && zoneSpaces.length) {
      const liveArchers = (owner.sidekicks || []).filter(s => s && s.hp > 0 && s.pos >= 0).length;
      const aiPrefersRevive = liveArchers === 0 || (Number(owner.hp || 0) <= 10 && Number(tempTarget?.obj?.hp || 10) > 4);
      return withHumanReveal(atkPlayer, 'Voleio Surpresa (INSTANTÂNEO)', () => {
        v59Choose([
          { label: '🏹 Reviver 1 Arqueira derrotada na zona do oponente (ela vira a atacante)', revive: true, score: aiPrefersRevive ? 28 : 16 },
          { label: '⚡ Não reviver — Ganhar +1 ação neste turno', revive: false, score: aiPrefersRevive ? 16 : 28 }
        ], atkPlayer, 'Voleio Surpresa (INSTANTÂNEO): escolha qual efeito ativar', decision => {
          if (decision?.revive) {
            const spaceOpts = [
              ...zoneSpaces.map(id => ({ label: `🏹 Reviver Arqueira na Casa #${id + 1} (ela vira a atacante)`, pos: id, score: 24 + calcDistance(id, tempTarget.obj.pos) })),
              { label: '⚡ Mudar de ideia — Ganhar +1 ação neste turno', pos: -1, score: 1 }
            ];
            v59Choose(spaceOpts, atkPlayer, 'Voleio Surpresa: escolha a casa na zona do oponente para reviver a Arqueira', pick => {
              card._b5SurpriseVolleyResolved = true;
              if (pick && Number.isInteger(pick.pos) && pick.pos >= 0 && !isNodeOccupied(pick.pos)) {
                fallenArcher.hp = fallenArcher.maxHp || 2;
                fallenArcher.pos = pick.pos;
                fallenArcher.startTurnPos = pick.pos;
                tempAttacker = { player: atkPlayer, obj: fallenArcher, isHero: false, owner };
                addBattleLog(`🏹 Voleio Surpresa: Arqueira revivida na Casa #${pick.pos + 1} assume o ataque!`, atkPlayer === 1 ? 'p1' : 'p2');
                updateArenaUI();
              } else {
                actionsLeft += 1;
                addBattleLog(`🏹 Voleio Surpresa: Yennenga ganhou +1 ação!`, atkPlayer === 1 ? 'p1' : 'p2');
              }
              resume();
            });
          } else {
            card._b5SurpriseVolleyResolved = true;
            actionsLeft += 1;
            addBattleLog(`🏹 Voleio Surpresa: Yennenga ganhou +1 ação!`, atkPlayer === 1 ? 'p1' : 'p2');
            resume();
          }
        });
      });
    }
    card._b5SurpriseVolleyResolved = true;
    actionsLeft += 1;
    addBattleLog(`🏹 Voleio Surpresa: nenhuma Arqueira derrotada disponível — Yennenga ganhou +1 ação!`, atkPlayer === 1 ? 'p1' : 'p2');
  }

  // 4. TAUNTING LAUGHTER (ATK, Sun Wukong, INSTANTÂNEO — defensor descarta 1 ou ignora valor da defesa)
  if (card?.name === 'Taunting Laughter' && owner.id === 'sun_wukong' && !atkCanceledPre && !card._b5TauntingResolved && defCardUsed) {
    if (card._b5OnlineChoiceResult !== undefined) {
      const res = card._b5OnlineChoiceResult;
      delete card._b5OnlineChoiceResult;
      card._b5TauntingResolved = true;
      if (!res?.discarded) card._b5TauntingIgnoredDef = true;
      resume();
      return true;
    }
    if (!defender.hand.length) {
      card._b5TauntingResolved = true;
      card._b5TauntingIgnoredDef = true;
    } else if (isOnline && defPlayer !== onlineMySeat) {
      return delegateToDefenderOnline(
        { type: 'B5_TAUNTING_LAUGHTER', defVal: Number(defCardUsed.val || 0) },
        `🐒 Risos Zombeteiros: aguardando ${defender.name} decidir se descarta 1 carta (Online)...`
      );
    } else {
      const aiDiscard = globalThis.BRM5_IA?.brm5BotShouldDiscardForTauntingLaughter
        ? globalThis.BRM5_IA.brm5BotShouldDiscardForTauntingLaughter(defender.hand, Number(defCardUsed.val || 0), tempTarget.obj.hp, Number(card.val || 3))
        : (Number(defCardUsed.val || 0) >= 3);
      return withHumanReveal(defPlayer, 'Risos Zombeteiros (INSTANTÂNEO)', () => {
        v59Choose([
          { label: `Descartar 1 carta para manter defesa (${defCardUsed.val})`, discard: true, score: aiDiscard ? 28 : 4 },
          { label: `Não descartar (valor de [${defCardUsed.titlePt || defCardUsed.name}] será ignorado)`, discard: false, score: aiDiscard ? 4 : 28 }
        ], defPlayer, 'Risos Zombeteiros (INSTANTÂNEO): descartar 1 carta?', choice => {
          card._b5TauntingResolved = true;
          if (choice?.discard && defender.hand.length) {
            v59ChooseDiscard(defender, defPlayer, 'Risos Zombeteiros', () => resume());
          } else {
            card._b5TauntingIgnoredDef = true;
            resume();
          }
        });
      });
    }
  }

  // 5. THE DAY OF YOUR DOOM (ATK, Aquiles/Pátroclo, DURANTE O COMBATE — 2 dano em Pátroclo para valor 5)
  if (card?.name === 'The Day of Your Doom' && owner.id === 'aquiles' && !atkCanceledPre && !card._b5DoomResolved && !tempAttacker.isHero && tempAttacker.obj.hp > 0) {
    const aiDoom = globalThis.BRM5_IA?.brm5BotShouldUseDoomSelfDamage
      ? globalThis.BRM5_IA.brm5BotShouldUseDoomSelfDamage(tempAttacker.obj, Number(tempTarget?.obj?.hp || 10), (owner.hand || []).length)
      : (tempAttacker.obj.hp > 2);
    return withHumanReveal(atkPlayer, 'O Dia da Sua Ruína (DURANTE O COMBATE)', () => {
      v59Choose([
        { label: `⚔️ Causar 2 de dano em Pátroclo (${tempAttacker.obj.hp}→${Math.max(0, tempAttacker.obj.hp - 2)} PV) para valor 5`, buff: true, score: aiDoom ? 30 : 4 },
        { label: 'Não causar dano (manter valor 3)', buff: false, score: aiDoom ? 4 : 30 }
      ], atkPlayer, 'O Dia da Sua Ruína (DURANTE O COMBATE): causar 2 de dano em Pátroclo?', pick => {
        card._b5DoomResolved = true;
        if (pick?.buff) {
          card._b5DoomBuffed = true;
          v59ApplyDamage(tempAttacker.obj, 2, 'O Dia da Sua Ruína', atkPlayer);
        }
        if (checkGameWinner()) return;
        resume();
      });
    });
  }

  // 6. OX FORM (ATK, Sun Wukong, UNCANCELLABLE — defensor pode REFORÇAR sua defesa)
  if (card?.name === 'Ox Form' && owner.id === 'sun_wukong' && defCardUsed && !card._b5OxBoostResolved) {
    if (card._b5OnlineChoiceResult !== undefined) {
      const bVal = Number(card._b5OnlineChoiceResult) || 0;
      delete card._b5OnlineChoiceResult;
      card._b5OxBoostResolved = true;
      if (bVal > 0) defCardUsed._b5OppBoostVal = bVal;
      resume();
      return true;
    }
    if (!defender.hand.length) {
      card._b5OxBoostResolved = true;
    } else if (isOnline && defPlayer !== onlineMySeat) {
      return delegateToDefenderOnline(
        { type: 'B5_OX_FORM_BOOST', atkVal: Number(card.val || 7), defVal: Number(defCardUsed.val || 0) },
        `🐂 Forma de Boi: aguardando ${defender.name} decidir se REFORÇA a defesa (Online)...`
      );
    } else {
      const opts = [
        { label: 'Não reforçar defesa', idx: -1, score: Number(defCardUsed.val || 0) >= 7 ? 30 : 6 },
        ...defender.hand.map((c, idx) => ({
          label: `Reforçar defesa com [${c.titlePt || c.name}] (+${c.boost || 0})`,
          idx,
          handPickOwner: defender,
          score: ((c.boost || 0) * 10) - ((c.val || 0) * 2)
        }))
      ];
      return withHumanReveal(defPlayer, 'Forma de Boi (DURANTE O COMBATE)', () => {
        v59Choose(opts, defPlayer, 'Forma de Boi (DURANTE O COMBATE): você pode REFORÇAR sua defesa', pick => {
          card._b5OxBoostResolved = true;
          if (pick && Number.isInteger(pick.idx) && pick.idx >= 0 && defender.hand[pick.idx]) {
            const boostC = defender.hand.splice(pick.idx, 1)[0];
            defender.discard.push(boostC);
            defCardUsed._b5OppBoostVal = Number(boostC.boost) || 0;
            addBattleLog(`🐂 Forma de Boi: ${defender.name} reforçou a defesa com [${boostC.titlePt || boostC.name}] (+${defCardUsed._b5OppBoostVal})!`, defPlayer === 1 ? 'p1' : 'p2');
          }
          resume();
        }, true);
      });
    }
  }

  // 7. TORTOISE FORM (DEF, Sun Wukong, DURANTE O COMBATE — atacante pode REFORÇAR o ataque)
  if (defCardUsed?.name === 'Tortoise Form' && defender.id === 'sun_wukong' && !defCanceledPre && !defCardUsed._b5TortoiseBoostResolved && owner.hand.length) {
    const opts = [
      { label: 'Não reforçar ataque', idx: -1, score: 8 },
      ...owner.hand.map((c, idx) => ({
        label: `Reforçar ataque com [${c.titlePt || c.name}] (+${c.boost || 0})`,
        idx,
        handPickOwner: owner,
        score: ((c.boost || 0) * 10) - ((c.val || 0) * 2)
      }))
    ];
    return withHumanReveal(atkPlayer, 'Forma de Tartaruga (DURANTE O COMBATE)', () => {
      v59Choose(opts, atkPlayer, 'Forma de Tartaruga (DURANTE O COMBATE): você pode REFORÇAR seu ataque', pick => {
        defCardUsed._b5TortoiseBoostResolved = true;
        if (pick && Number.isInteger(pick.idx) && pick.idx >= 0 && owner.hand[pick.idx]) {
          const boostC = owner.hand.splice(pick.idx, 1)[0];
          owner.discard.push(boostC);
          card._b5OppBoostVal = Number(boostC.boost) || 0;
          addBattleLog(`🐢 Forma de Tartaruga: ${owner.name} reforçou o ataque com [${boostC.titlePt || boostC.name}] (+${card._b5OppBoostVal})!`, atkPlayer === 1 ? 'p1' : 'p2');
        }
        resume();
      }, true);
    });
  }

  // 8. BROKEN GLASS (VERSATIL, Bloody Mary, DEF ou ATK — escolher -1, 0 ou +1)
  if (defCardUsed?.name === 'Broken Glass' && defender.id === 'maria_sangrenta' && !defCanceledPre && !defCardUsed._b5BrokenGlassResolved) {
    if (defCardUsed._b5OnlineChoiceResult !== undefined) {
      defCardUsed._b5BrokenGlassDelta = Number(defCardUsed._b5OnlineChoiceResult) || 0;
      delete defCardUsed._b5OnlineChoiceResult;
      defCardUsed._b5BrokenGlassResolved = true;
      resume();
      return true;
    }
    if (isOnline && defPlayer !== onlineMySeat) {
      return delegateToDefenderOnline(
        { type: 'B5_BROKEN_GLASS_DEF', oppVal: Number(card?.val || 0) },
        `🪞 Vidro Estilhaçado: aguardando Bloody Mary ajustar valor (-1 / 0 / +1) (Online)...`
      );
    }
    const oppV = Number(card?.val || 0);
    const oppTitle = card?.titlePt || card?.name || 'Ataque';
    const aiDelta = globalThis.BRM5_IA?.brm5BotChooseBrokenGlassDelta
      ? globalThis.BRM5_IA.brm5BotChooseBrokenGlassDelta(3, oppV)
      : (oppV === 4 ? 1 : (oppV === 2 ? -1 : 0));
    return withHumanReveal(defPlayer, `Vidro Estilhaçado — ajustar valor contra [${oppTitle}]`, () => {
      v59Choose([
        { label: 'Diminuir em -1 (Valor 2)', delta: -1, score: aiDelta === -1 ? 30 : 4 },
        { label: 'Manter 0 (Valor 3)', delta: 0, score: aiDelta === 0 ? 30 : 4 },
        { label: 'Aumentar em +1 (Valor 4)', delta: 1, score: aiDelta === 1 ? 30 : 4 }
      ], defPlayer, `Vidro Estilhaçado (contra [${oppTitle}] · valor ${oppV}): ajustar valor?`, pick => {
        defCardUsed._b5BrokenGlassDelta = Number(pick?.delta || 0);
        defCardUsed._b5BrokenGlassResolved = true;
        resume();
      });
    });
  }
  if (card?.name === 'Broken Glass' && owner.id === 'maria_sangrenta' && !atkCanceledPre && !card._b5BrokenGlassResolved) {
    const oppV = defCardUsed ? Number(defCardUsed.val || 0) : 0;
    const oppTitle = defCardUsed ? (defCardUsed.titlePt || defCardUsed.name || 'Defesa') : 'Sem defesa';
    const aiDelta = globalThis.BRM5_IA?.brm5BotChooseBrokenGlassDelta
      ? globalThis.BRM5_IA.brm5BotChooseBrokenGlassDelta(3, oppV)
      : (oppV === 4 ? 1 : (oppV === 2 ? -1 : 1));
    return withHumanReveal(atkPlayer, `Vidro Estilhaçado — ajustar valor contra [${oppTitle}]`, () => {
      v59Choose([
        { label: 'Diminuir em -1 (Valor 2)', delta: -1, score: aiDelta === -1 ? 30 : 4 },
        { label: 'Manter 0 (Valor 3)', delta: 0, score: aiDelta === 0 ? 30 : 4 },
        { label: 'Aumentar em +1 (Valor 4)', delta: 1, score: aiDelta === 1 ? 30 : 4 }
      ], atkPlayer, `Vidro Estilhaçado (contra [${oppTitle}] · valor ${oppV}): ajustar valor?`, pick => {
        card._b5BrokenGlassDelta = Number(pick?.delta || 0);
        card._b5BrokenGlassResolved = true;
        resume();
      });
    });
  }

  if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
  return false;
}

// Handler no PC do defensor para escolhas Online da Beta 5.0
function brm5HandleOnlineDefenderChoice(fx, myFighter, onlineSeat, sendBackToResolve) {
  if (!fx || !fx.type || !String(fx.type).startsWith('B5_')) return false;
  const finishSend = (tag) => {
    if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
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
  if (fx.type === 'B5_ACHILLES_HELM' && pendingDefenseCard) {
    return runAfterOnlineReveal('Sob o Elmo de Aquiles (INSTANTÂNEO)', () => {
      v59Choose([
        { label: `🛡️ Trocar de espaço com Pátroclo (${fx.patroclusHp} PV vira o defensor)`, swap: true, score: 20 },
        { label: `Manter Aquiles (${fx.achillesHp} PV) defendendo`, swap: false, score: 10 }
      ], onlineSeat, 'Sob o Elmo de Aquiles (INSTANTÂNEO): trocar com Pátroclo?', pick => {
        pendingDefenseCard._b5OnlineChoiceResult = !!pick?.swap;
        finishSend('b5-helm-chosen');
      });
    });
  }
  if (fx.type === 'B5_SHIELD_REVIVE' && pendingDefenseCard) {
    const spaces = Array.isArray(fx.zoneSpaces) ? fx.zoneSpaces : [];
    v59Choose(spaces.map(id => ({ label: `🏹 Reviver Arqueira na Casa #${id + 1}`, pos: id, score: 10 })),
      onlineSeat, 'Escudo Protetor: escolha o espaço na zona de Yennenga para reviver a Arqueira', pick => {
        pendingDefenseCard._b5OnlineChoiceResult = Number.isInteger(pick?.pos) ? pick.pos : spaces[0];
        finishSend('b5-shield-revive-chosen');
      });
    return true;
  }
  if (fx.type === 'B5_TAUNTING_LAUGHTER' && pendingAttackCard) {
    return runAfterOnlineReveal('Risos Zombeteiros (INSTANTÂNEO)', () => {
      v59Choose([
        { label: `Descartar 1 carta para manter defesa (${fx.defVal})`, discard: true, score: 15 },
        { label: 'Não descartar (valor da defesa será ignorado)', discard: false, score: 10 }
      ], onlineSeat, 'Risos Zombeteiros (INSTANTÂNEO): descartar 1 carta?', choice => {
        if (choice?.discard && myFighter.hand.length) {
          v59ChooseDiscard(myFighter, onlineSeat, 'Risos Zombeteiros', () => {
            pendingAttackCard._b5OnlineChoiceResult = { discarded: true };
            finishSend('b5-taunt-discarded');
          });
        } else {
          pendingAttackCard._b5OnlineChoiceResult = { discarded: false };
          finishSend('b5-taunt-ignored');
        }
      });
    });
  }
  if (fx.type === 'B5_OX_FORM_BOOST' && pendingAttackCard) {
    const opts = [
      { label: 'Não reforçar defesa', idx: -1, score: 6 },
      ...myFighter.hand.map((c, idx) => ({
        label: `Reforçar defesa com [${c.titlePt || c.name}] (+${c.boost || 0})`,
        idx,
        handPickOwner: myFighter,
        score: (c.boost || 0) * 10
      }))
    ];
    return runAfterOnlineReveal('Forma de Boi (DURANTE O COMBATE)', () => {
      v59Choose(opts, onlineSeat, 'Forma de Boi (DURANTE O COMBATE): REFORÇAR sua defesa?', pick => {
        let bVal = 0;
        if (pick && Number.isInteger(pick.idx) && pick.idx >= 0 && myFighter.hand[pick.idx]) {
          const boostC = myFighter.hand.splice(pick.idx, 1)[0];
          myFighter.discard.push(boostC);
          bVal = Number(boostC.boost) || 0;
        }
        pendingAttackCard._b5OnlineChoiceResult = bVal;
        finishSend('b5-ox-boost-chosen');
      }, true);
    });
  }
  if (fx.type === 'B5_BROKEN_GLASS_DEF' && pendingDefenseCard) {
    const oppTitle = fx.attackCardPreview?.titlePt || fx.attackCardPreview?.name || 'Ataque';
    return runAfterOnlineReveal(`Vidro Estilhaçado — contra [${oppTitle}]`, () => {
      v59Choose([
        { label: 'Diminuir em -1 (Valor 2)', delta: -1, score: 10 },
        { label: 'Manter 0 (Valor 3)', delta: 0, score: 10 },
        { label: 'Aumentar em +1 (Valor 4)', delta: 1, score: 10 }
      ], onlineSeat, `Vidro Estilhaçado (contra [${oppTitle}] · valor ${fx.oppVal}): ajustar valor?`, pick => {
        pendingDefenseCard._b5OnlineChoiceResult = Number(pick?.delta || 0);
        finishSend('b5-glass-chosen');
      });
    });
  }
  return false;
}

// ----------------------------------------------------------------------------
// CÁLCULO DURANTE O COMBATE (executeCombatCalculation)
// ----------------------------------------------------------------------------
function brm5ApplyCombatCalculation(ctx) {
  const { owner, enemyOwner, card, defCardUsed, atkFeinted, defFeinted, visualLogs, atkEffectNotes, defEffectNotes } = ctx;

  // 1. Efeitos DURANTE O COMBATE do defensor (antes do atacante)
  if (defCardUsed && !defFeinted) {
    if (defCardUsed.name === 'Mirror Image' && enemyOwner.id === 'maria_sangrenta') {
      ctx.defPower = Number(card?.val || 0);
      defEffectNotes.push(`copiou valor impresso do ataque (${ctx.defPower})`);
      visualLogs.push(`Imagem no Espelho: Defesa passou a ${ctx.defPower}!`);
    }
    if (defCardUsed.name === 'Jump Scare' && enemyOwner.id === 'maria_sangrenta' && !shareZone(tempTarget.obj.pos, tempTarget.obj.startTurnPos)) {
      ctx.defPower = 6;
      defEffectNotes.push('em zona diferente do início do turno: valor 6');
      visualLogs.push('Defesa: Susto Repentino (Valor 6)!');
    }
    if (defCardUsed.name === 'Broken Glass' && enemyOwner.id === 'maria_sangrenta') {
      const d = Number(defCardUsed._b5BrokenGlassDelta || 0);
      ctx.defPower = Math.max(0, ctx.defPower + d);
      defCardUsed._b5BrokenGlassFinalVal = ctx.defPower;
      if (d !== 0) {
        defEffectNotes.push(`ajustou valor em ${d > 0 ? '+' + d : d} (→ ${ctx.defPower})`);
        visualLogs.push(`Defesa: Vidro Estilhaçado (${d > 0 ? '+' + d : d} → ${ctx.defPower})!`);
      }
    }
    if (defCardUsed.name === 'Jaws of the Beast' && enemyOwner.id === 'yennenga') {
      const oppZones = (BOARD_NODES[tempAttacker.obj.pos]?.zones || []).length;
      ctx.defPower += oppZones;
      defEffectNotes.push(`+${oppZones} por zona(s) do atacante`);
      visualLogs.push(`Defesa: Passos da Besta (+${oppZones})!`);
    }
    if (defCardUsed.name === 'Divide and Conquer' && enemyOwner.id === 'yennenga' && !shareZone(tempTarget.obj.pos, enemyOwner.pos)) {
      ctx.defPower = 4;
      defEffectNotes.push('Arqueira fora da zona de Yennenga: valor 4');
      visualLogs.push('Defesa: Dividir e Conquistar (Valor 4)!');
    }
    if (defCardUsed.name === 'Golden Chain Mail' && enemyOwner.id === 'sun_wukong') {
      ctx.b5ReflectDamageToAttacker = true;
      defEffectNotes.push('reflete dano de combate ao atacante');
    }
    if (defCardUsed._b5OppBoostVal > 0) {
      ctx.defPower += defCardUsed._b5OppBoostVal;
      defEffectNotes.push(`reforçou defesa em +${defCardUsed._b5OppBoostVal}`);
      visualLogs.push(`Defesa reforçada (+${defCardUsed._b5OppBoostVal})!`);
    }
  }

  // 2. Efeitos DURANTE O COMBATE do atacante
  if (card && !atkFeinted) {
    if (card.name === 'The Day of Your Doom' && owner.id === 'aquiles' && card._b5DoomBuffed) {
      ctx.atkPower = 5;
      atkEffectNotes.push('Pátroclo sofreu 2 de dano: ataque passou a 5');
      visualLogs.push('O Dia da Sua Ruína: Valor 5!');
    }
    if (card.name === 'Speak Three Times' && owner.id === 'maria_sangrenta' && brm5IsThirdAction(owner)) {
      ctx.atkPower = 7;
      atkEffectNotes.push('3ª ação do turno: ataque passou a 7');
      visualLogs.push('Diga Três Vezes (3ª Ação): Valor 7!');
    }
    if (card.name === 'Out of the Mirror' && owner.id === 'maria_sangrenta' && enemyOwner.hand.length > 0) {
      let disc = null;
      if (card._onlineRandomDiscardResolved && card._onlineRandomDiscardResolved.card) {
        const resolved = card._onlineRandomDiscardResolved;
        delete card._onlineRandomDiscardResolved;
        disc = Object.assign({}, resolved.card);
        delete disc.hidden;
        if (enemyOwner.hand[resolved.index]) enemyOwner.hand.splice(resolved.index, 1);
        else if (enemyOwner.hand.length) enemyOwner.hand.pop();
        enemyOwner.discard.push(disc);
        brmOnlineQueueOpponentOp({ type: 'discardIndex', index: resolved.index, alreadyInDiscard: true, cardName: disc.name });
      } else {
        disc = brmDiscardRandomFromVictim(enemyOwner);
      }
      const bVal = Number(disc?.boost) || 0;
      ctx.atkPower += bVal;
      window.BRMatchedFX?.forcedDiscard?.(enemyOwner, fighter1, fighter2);
      atkEffectNotes.push(`descartou [${disc?.titlePt || disc?.name || 'carta'}] (+${bVal})`);
      visualLogs.push(`Fora do Espelho: +${bVal} REFORÇO!`);
    }
    if (card.name === 'Jump Scare' && owner.id === 'maria_sangrenta' && !shareZone(tempAttacker.obj.pos, tempAttacker.obj.startTurnPos)) {
      ctx.atkPower = 6;
      atkEffectNotes.push('em zona diferente do início do turno: valor 6');
      visualLogs.push('Ataque: Susto Repentino (Valor 6)!');
    }
    if (card.name === 'Broken Glass' && owner.id === 'maria_sangrenta') {
      const d = Number(card._b5BrokenGlassDelta || 0);
      ctx.atkPower = Math.max(0, ctx.atkPower + d);
      card._b5BrokenGlassFinalVal = ctx.atkPower;
      if (d !== 0) {
        atkEffectNotes.push(`ajustou valor em ${d > 0 ? '+' + d : d} (→ ${ctx.atkPower})`);
        visualLogs.push(`Ataque: Vidro Estilhaçado (${d > 0 ? '+' + d : d} → ${ctx.atkPower})!`);
      }
    }
    if (card.name === 'Infinite Strikes' && owner.id === 'sun_wukong') {
      const alliesAdj = getAllMyFighters(activePlayer).filter(f =>
        f.obj !== tempAttacker.obj && f.obj.hp > 0 && f.obj.pos >= 0 && calcDistance(f.obj.pos, tempTarget.obj.pos) === 1
      ).length;
      if (alliesAdj > 0) {
        ctx.atkPower += alliesAdj;
        atkEffectNotes.push(`+${alliesAdj} por aliado(s) adjacente(s) ao alvo`);
        visualLogs.push(`Golpes Infinitos: +${alliesAdj} por Clones/aliados!`);
      }
    }
    if (card.name === 'Jaws of the Beast' && owner.id === 'yennenga') {
      const oppZones = (BOARD_NODES[tempTarget.obj.pos]?.zones || []).length;
      ctx.atkPower += oppZones;
      atkEffectNotes.push(`+${oppZones} por zona(s) do alvo`);
      visualLogs.push(`Ataque: Passos da Besta (+${oppZones})!`);
    }
    if (card.name === 'Divide and Conquer' && owner.id === 'yennenga' && !shareZone(tempAttacker.obj.pos, owner.pos)) {
      ctx.atkPower = 4;
      atkEffectNotes.push('Arqueira fora da zona de Yennenga: valor 4');
      visualLogs.push('Ataque: Dividir e Conquistar (Valor 4)!');
    }
    if (card._b5OppBoostVal > 0) {
      ctx.atkPower += card._b5OppBoostVal;
      atkEffectNotes.push(`reforçou ataque em +${card._b5OppBoostVal}`);
      visualLogs.push(`Ataque reforçado (+${card._b5OppBoostVal})!`);
    }
    if (card.name === 'Taunting Laughter' && owner.id === 'sun_wukong' && card._b5TauntingIgnoredDef && defCardUsed) {
      ctx.defPower = 0;
      atkEffectNotes.push('oponente não descartou: valor da defesa ignorado (0)');
      visualLogs.push('Risos Zombeteiros: Defesa ignorada!');
    }
  }

  // 3. BÔNUS INCANCELÁVEIS DE PASSIVA E TERRENO ELEVADO (valem mesmo se Fintado e em Ataques Bônus!)
  if (owner.id === 'aquiles' && owner.patroclusFallen && tempAttacker.isHero) {
    ctx.atkPower += 2;
    visualLogs.push('🔥 Fúria de Aquiles: +2 ATK!');
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('aquiles_attack');
  }
  if (owner.id === 'maria_sangrenta' && brm5IsThirdAction(owner) && typeof playBeta5Sfx === 'function') {
    playBeta5Sfx('maria_mirror_shatter');
  }
  const hgBonus = (tempAttacker?.obj && tempTarget?.obj)
    ? brm5GetLiveHighGroundBonus(tempAttacker.obj.pos, tempTarget.obj.pos)
    : 0;
  if (hgBonus > 0) {
    ctx.atkPower += hgBonus;
    visualLogs.push('⛰️ Terreno Elevado: +1 ATK!');
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('high_ground_bonus');
    window.BRMatchedFX?.highGroundFX?.(tempAttacker.obj.pos, tempTarget.obj.pos);
  }
}

// ----------------------------------------------------------------------------
// PÓS-COMBATE (finalizeCombatPhaseTwo) + ATAQUES BÔNUS EM CADEIA
// ----------------------------------------------------------------------------
function brm5FindPathThroughEnemies(fromPos, toPos, maxDist, myPlayerNum) {
  if (fromPos === toPos) return [fromPos];
  const queue = [[fromPos]];
  const visited = new Set([fromPos]);
  while (queue.length) {
    const path = queue.shift();
    if (path.length - 1 >= maxDist) continue;
    const cur = path[path.length - 1];
    for (const nxt of (ADJ_LIST[cur] || [])) {
      if (visited.has(nxt)) continue;
      if (nxt === toPos) {
        if (!isNodeOccupied(toPos)) return [...path, nxt];
        continue;
      }
      // Pode atravessar qualquer espaço (inclusive inimigos ou aliados)
      visited.add(nxt);
      queue.push([...path, nxt]);
    }
  }
  return null;
}

function brm5AfterCombatCard(card, state, cardOwner, player, isAttacking, choices) {
  if (!card || !cardOwner || !BRM5_HERO_IDS.has(cardOwner.id)) return;
  const markFx = (txt) => { if (typeof brmMarkCardEffect === 'function') brmMarkCardEffect(state, isAttacking ? 'atk' : 'def', txt); };
  const myUnitRef = isAttacking ? state.tempAttacker : state.tempTarget;
  const enemyRef = isAttacking ? state.tempTarget : state.tempAttacker;
  const enemy = enemyRef?.obj;
  const enemyOwner = isAttacking ? state.enemyOwner : state.owner;
  const win = isAttacking ? state.attackerWonCombat : state.defenderWonCombat;
  const pTag = player === 1 ? 'p1' : 'p2';

  // --- AQUILES ---
  if (cardOwner.id === 'aquiles') {
    if (card.name === 'Brothers in Arms') {
      const patroclusAlive = (cardOwner.sidekicks || []).some(s => s && s.hp > 0 && s.pos >= 0);
      if (patroclusAlive) {
        actionsLeft += 1;
        if (typeof spawnFloatingText === 'function' && myUnitRef?.obj?.pos >= 0) spawnFloatingText(myUnitRef.obj.pos, '+1 AÇÃO!', '#facc15');
        markFx('Pátroclo vivo: ganhou +1 ação');
        addBattleLog(`⚔️ Irmãos de Armas: Pátroclo está vivo — ${cardOwner.name} ganhou +1 ação!`, pTag);
      }
    }
    if (card.name === 'Battle Frenzy') {
      markFx('causou 2 de dano em ambos os lutadores');
      if (enemy && enemy.hp > 0) v59ApplyDamage(enemy, 2, 'Frenesi de Batalha', player);
      if (myUnitRef?.obj && myUnitRef.obj.hp > 0) v59ApplyDamage(myUnitRef.obj, 2, 'Frenesi de Batalha', player);
    }
    if (card.name === "Achilles' Heel" && !isAttacking && !win) {
      actionsLeft += 1;
      markFx('perdeu combate: oponente ganhou +1 ação');
      addBattleLog(`🦶 Calcanhar de Aquiles: Aquiles perdeu o combate — ${enemyOwner.name} ganhou +1 ação!`, pTag);
    }
    if (card.name === 'Blessed by Hermes') {
      const units = getAllMyFighters(player);
      units.forEach(u => postCombatQueue.push({ unit: u, dist: 3, ignoreEnemies: true, controllerPlayer: player }));
      if (units.length) markFx(`move ${units.length} lutador(es) até 3 espaços (atravessando inimigos)`);
    }
    if (card.name === 'Battle Hardened') {
      const pool = (cardOwner.discard || []).filter(c => c && c !== card);
      if (pool.length) {
        markFx('recupera 1 carta do descarte para a mão');
        choices.push(done => {
          if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
            pendingOnlineEffect = { type: 'B5_AFTER_COMBAT', subtype: 'BATTLE_HARDENED', controllerPlayer: player, cardName: card.name };
            interactionState = 'ONLINE_B5_AFTER_COMBAT';
            setBannerLog(`🛡️ Batalha Endurecida: aguardando ${cardOwner.name} recuperar 1 carta do descarte (Online)...`, 'sys', true);
            updateArenaUI();
            return;
          }
          const opts = pool.map((c, i) => ({
            label: `Recuperar [${c.titlePt || c.name}] (val ${c.val || 0} / boost ${c.boost || 0})`,
            card: c,
            score: (c.val || 0) * 4 + (c.isFeint ? 12 : 0) + (c.bonusAttack ? 14 : 0)
          }));
          v59Choose(opts, player, 'Batalha Endurecida: escolha 1 carta do descarte para retornar à mão', pick => {
            if (pick?.card) {
              const idx = brmFindCardIndexInPile(cardOwner.discard, pick.card);
              if (idx >= 0) {
                cardOwner.hand.push(cardOwner.discard.splice(idx, 1)[0]);
                addBattleLog(`🛡️ Batalha Endurecida: ${cardOwner.name} recuperou [${pick.card.titlePt || pick.card.name}] para a mão!`, pTag);
                updateArenaUI();
              }
            }
            done();
          });
        });
      }
    }
    if (card.name === 'Wily Fighting' && myUnitRef?.obj?.hp > 0 && myUnitRef.obj.pos >= 0) {
      const adjEnemies = getAllMyFighters(player === 1 ? 2 : 1).filter(e => calcDistance(myUnitRef.obj.pos, e.obj.pos) === 1);
      adjEnemies.forEach(e => v59ApplyDamage(e.obj, 1, 'Combate Astuto', player));
      if (adjEnemies.length) markFx(`causou 1 de dano a ${adjEnemies.length} inimigo(s) adjacente(s)`);
    }
    if (card.name === 'Test for Weakness' && isAttacking) {
      brm5PendingBonusAttack = {
        attacker: state.tempAttacker,
        target: state.tempTarget,
        card: {
          name: 'Relentless Assault',
          titlePt: 'Investida Implacável',
          type: 'ATAQUE',
          val: 3,
          boost: 0,
          who: 'ANY',
          img: card.img,
          isBonusAttack: true,
          brm5key: 'aquiles'
        }
      };
      markFx('enfileirou Ataque Bônus: Investida Implacável (Valor 3)');
    }
  }

  // --- BLOODY MARY ---
  if (cardOwner.id === 'maria_sangrenta') {
    if (card.name === 'Bloody Requiem' && isAttacking) {
      const copiedVal = state.defCardUsed ? (Number(state.defCardUsed.val) || 0) : 0;
      brm5PendingBonusAttack = {
        attacker: state.tempAttacker,
        target: state.tempTarget,
        card: {
          name: 'Bloody Reprise',
          titlePt: 'Reprise Sangrenta',
          type: 'ATAQUE',
          val: copiedVal,
          boost: 0,
          who: 'HERO',
          img: card.img,
          isBonusAttack: true,
          brm5key: 'maria_sangrenta'
        }
      };
      markFx(`enfileirou Ataque Bônus: Reprise Sangrenta (Valor ${copiedVal})`);
    }
    if (card.name === 'Out of the Mirror' && isAttacking && brm5IsThirdAction(cardOwner)) {
      drawCard(cardOwner);
      markFx('3ª ação: comprou 1 carta');
    }
    if (card.name === 'Ghostly Touch' && isAttacking && brm5IsThirdAction(cardOwner) && cardOwner.hp > 0) {
      const rec = Math.max(0, Math.min(cardOwner.maxHp, cardOwner.hp + 3) - cardOwner.hp);
      cardOwner.hp += rec;
      if (rec > 0) {
        spawnFloatingText(cardOwner.pos, `+${rec}`, '#2ed573');
        triggerCellAnimation(cardOwner.pos, 'heal-anim');
        playSoundEffect('healing.mp3');
      }
      markFx(`3ª ação: recuperou ${rec} PV`);
    }
    if (card.name === 'Infinity Mirror') {
      markFx('move um dos combatentes até 4 espaços');
      if (!state._b5PendingMoverChoice) {
        state._b5PendingMoverChoice = { player, unitA: state.tempAttacker, unitB: state.tempTarget, dist: 4, label: 'Espelho Infinito' };
      }
    }
    if (card.name === 'Broken Glass') {
      const myVal = isAttacking ? state.atkPower : state.defPower;
      const oppVal = isAttacking ? state.defPower : state.atkPower;
      const oppCardPlayed = isAttacking ? !!state.defCardUsed : true;
      if (oppCardPlayed && myVal === oppVal) {
        drawCard(cardOwner);
        if (enemy && enemy.hp > 0) {
          v59ApplyDamage(enemy, 2, 'Vidro Estilhaçado', player);
          window.BRMatchedFX?.mirrorShatterFX?.(enemy.pos, '🪞 Vidro Estilhaçado! (+2 dano)');
        }
        markFx(`valores empatados (${myVal}): comprou 1 carta e causou 2 de dano`);
      }
    }
    if (card.name === 'Trick of the Light' && cardOwner.hp > 0 && enemy && enemy.hp > 0 && enemy.pos >= 0) {
      const adjEmpty = (ADJ_LIST[enemy.pos] || []).filter(id => !isNodeOccupied(id));
      if (adjEmpty.length) {
        markFx('pode se posicionar adjacente ao lutador oposto');
        choices.push(done => {
          if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
            pendingOnlineEffect = { type: 'B5_AFTER_COMBAT', subtype: 'TRICK_OF_THE_LIGHT', controllerPlayer: player, enemyPos: enemy.pos };
            interactionState = 'ONLINE_B5_AFTER_COMBAT';
            setBannerLog(`🪞 Truque da Luz: aguardando Bloody Mary decidir teleporte (Online)...`, 'sys', true);
            updateArenaUI();
            return;
          }
          const opts = [
            ...adjEmpty.map(id => ({ label: `🪞 Posicionar Bloody Mary na Casa #${id + 1}`, pos: id, score: 18 })),
            { label: 'Permanecer onde está', pos: -1, score: 6 }
          ];
          v59Choose(opts, player, 'Truque da Luz: colocar Bloody Mary adjacente ao oponente?', pick => {
            if (pick && Number.isInteger(pick.pos) && pick.pos >= 0 && !isNodeOccupied(pick.pos)) {
              const from = cardOwner.pos;
              cardOwner.pos = pick.pos;
              window.BRMatchedFX?.moveUnit?.(cardOwner, from, pick.pos, 'teleport');
              addBattleLog(`🪞 Truque da Luz: Bloody Mary teleportou para a Casa #${pick.pos + 1}!`, pTag);
              updateArenaUI();
            }
            done();
          });
        });
      }
    }
  }

  // --- SUN WUKONG ---
  if (cardOwner.id === 'sun_wukong') {
    if (card.name === 'Infinite Strikes' && isAttacking) {
      actionsLeft += 1;
      if (typeof spawnFloatingText === 'function' && myUnitRef?.obj?.pos >= 0) spawnFloatingText(myUnitRef.obj.pos, '+1 AÇÃO!', '#facc15');
      markFx('ganhou +1 ação');
      addBattleLog(`🐒 Golpes Infinitos: Sun Wukong ganhou +1 ação!`, pTag);
    }
    if (card.name === 'Ruyi Jingu Bang' && isAttacking && state.defCardUsed) {
      brm5PendingBonusAttack = {
        attacker: state.tempAttacker,
        target: state.tempTarget,
        card: {
          name: 'Tricked You',
          titlePt: 'Você Foi Enganado',
          type: 'ATAQUE',
          val: 4,
          boost: 0,
          who: 'ANY',
          img: card.img,
          isBonusAttack: true,
          brm5key: 'sun_wukong'
        }
      };
      markFx('oponente defendeu: enfileirou Ataque Bônus Você Foi Enganado (Valor 4)');
    }
    if (card.name === 'Wily Fighting' && myUnitRef?.obj?.hp > 0 && myUnitRef.obj.pos >= 0) {
      const adjEnemies = getAllMyFighters(player === 1 ? 2 : 1).filter(e => calcDistance(myUnitRef.obj.pos, e.obj.pos) === 1);
      adjEnemies.forEach(e => v59ApplyDamage(e.obj, 1, 'Luta Astuta', player));
      if (adjEnemies.length) markFx(`causou 1 de dano a ${adjEnemies.length} inimigo(s) adjacente(s)`);
    }
    if (card.name === 'Sly Monkey' && myUnitRef?.isHero && cardOwner.hp > 0 && cardOwner.pos >= 0) {
      brm5SyncWukongReserve(cardOwner);
      const oldPos = cardOwner.pos;
      const zoneSpaces = BOARD_NODES.map(n => n.id).filter(id => id !== oldPos && !isNodeOccupied(id) && shareZone(oldPos, id));
      if (cardOwner.clonesInReserve > 0 && zoneSpaces.length) {
        markFx('invoca Clone no lugar e move Sun Wukong na zona');
        choices.push(done => {
          if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
            pendingOnlineEffect = { type: 'B5_AFTER_COMBAT', subtype: 'SLY_MONKEY', controllerPlayer: player };
            interactionState = 'ONLINE_B5_AFTER_COMBAT';
            setBannerLog(`🐒 Macaco Astuto: aguardando Sun Wukong escolher espaço na zona (Online)...`, 'sys', true);
            updateArenaUI();
            return;
          }
          const opts = zoneSpaces.map(id => ({
            label: `🐒 Mover Sun Wukong para Casa #${id + 1} (Clone fica na Casa #${oldPos + 1})`,
            pos: id,
            score: calcDistance(id, enemy?.pos ?? oldPos) * 4
          }));
          v59Choose(opts, player, 'Macaco Astuto: escolha o novo espaço de Sun Wukong na zona dele', pick => {
            const dest = Number.isInteger(pick?.pos) ? pick.pos : zoneSpaces[0];
            if (!isNodeOccupied(dest)) {
              cardOwner.pos = dest;
              window.BRMatchedFX?.moveUnit?.(cardOwner, oldPos, dest, 'teleport');
              brm5SpawnWukongClone(cardOwner, oldPos);
              addBattleLog(`🐒 Macaco Astuto: Sun Wukong saltou para a Casa #${dest + 1} deixando um Clone na Casa #${oldPos + 1}!`, pTag);
              updateArenaUI();
            }
            done();
          });
        });
      }
    }
    if (card.name === '72 Transformations') {
      const forms = (cardOwner.discard || []).filter(c => c && ['Ox Form', 'Tortoise Form', 'Phoenix Form'].includes(c.name));
      if (forms.length) {
        markFx('recupera uma Forma do descarte');
        choices.push(done => {
          if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
            pendingOnlineEffect = { type: 'B5_AFTER_COMBAT', subtype: '72_TRANSFORMATIONS', controllerPlayer: player };
            interactionState = 'ONLINE_B5_AFTER_COMBAT';
            setBannerLog(`🐒 72 Transformações: aguardando Sun Wukong escolher uma Forma do descarte (Online)...`, 'sys', true);
            updateArenaUI();
            return;
          }
          const opts = forms.map(c => ({
            label: `🐒 Recuperar [${c.titlePt || c.name}]`,
            card: c,
            score: c.name === 'Ox Form' ? 30 : (c.name === 'Tortoise Form' ? 24 : 20)
          }));
          v59Choose(opts, player, '72 Transformações: escolha uma Forma para retornar à mão', pick => {
            if (pick?.card) {
              const idx = brmFindCardIndexInPile(cardOwner.discard, pick.card);
              if (idx >= 0) {
                cardOwner.hand.push(cardOwner.discard.splice(idx, 1)[0]);
                addBattleLog(`🐒 72 Transformações: Sun Wukong recuperou [${pick.card.titlePt || pick.card.name}] para a mão!`, pTag);
                updateArenaUI();
              }
            }
            done();
          });
        });
      }
    }
  }

  // --- YENNENGA ---
  if (cardOwner.id === 'yennenga') {
    if (card.name === 'Rain of Arrows' && isAttacking) {
      brm5PendingBonusAttack = {
        attacker: state.tempAttacker,
        target: state.tempTarget,
        card: {
          name: 'Volley',
          titlePt: 'Projétil',
          type: 'ATAQUE',
          val: 3,
          boost: 0,
          who: 'HERO',
          img: card.img,
          isBonusAttack: true,
          brm5key: 'yennenga'
        }
      };
      markFx('enfileirou Ataque Bônus: Projétil (Valor 3)');
      window.BRMatchedFX?.yennengaVolleyFX?.(state.tempAttacker?.obj?.pos, state.tempTarget?.obj?.pos);
    }
    if (card.name === 'Point Blank' && cardOwner.hp > 0 && enemy && enemy.hp > 0 && calcDistance(cardOwner.pos, enemy.pos) === 1) {
      v59ApplyDamage(enemy, 2, 'Ponto Certo', player);
      markFx('adjacente a Yennenga: causou 2 de dano');
    }
    if (card.name === 'Pin the Prey') {
      if (enemy && enemy.hp > 0 && enemy.pos >= 0) {
        postCombatQueue.push({ unit: enemyRef, dist: 4, controllerPlayer: player });
      }
      if (enemyOwner.hand.length > 0) {
        markFx('move alvo até 4 espaços e oponente descarta 1 carta');
        choices.push(done => {
          const oppP = player === 1 ? 2 : 1;
          if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && oppP !== onlineMySeat) {
            pendingOnlineEffect = { type: 'CHOOSE_DISCARD', controllerPlayer: oppP, source: 'Prende a Presa' };
            interactionState = 'ONLINE_CHOOSE_DISCARD';
            setBannerLog(`🏹 Prende a Presa: aguardando ${enemyOwner.name} descartar 1 carta (Online)...`, 'sys', true);
            updateArenaUI();
            return;
          }
          v59ChooseDiscard(enemyOwner, oppP, 'Prende a Presa', done);
        });
      }
    }
    if (card.name === 'Stallion Charge' && cardOwner.hp > 0 && cardOwner.pos >= 0) {
      const startPos = cardOwner.pos;
      const oppUnits = getAllMyFighters(player === 1 ? 2 : 1);
      const validDests = getValidMoves(cardOwner, 5, player, true);
      if (validDests.length) {
        markFx('move Yennenga até 5 espaços atravessando inimigos (1 dano por inimigo)');
        choices.push(done => {
          if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
            pendingOnlineEffect = { type: 'B5_AFTER_COMBAT', subtype: 'STALLION_CHARGE', controllerPlayer: player };
            interactionState = 'ONLINE_B5_AFTER_COMBAT';
            setBannerLog(`🐎 Carga do Garanhão: aguardando Yennenga escolher o destino (Online)...`, 'sys', true);
            updateArenaUI();
            return;
          }
          const opts = validDests.map(dest => {
            const path = brm5FindPathThroughEnemies(startPos, dest, 5, player) || [startPos, dest];
            const crossed = oppUnits.filter(e => path.slice(1, -1).includes(e.obj.pos));
            return {
              label: `🐎 Galopar até Casa #${dest + 1}${crossed.length ? ` (atravessa ${crossed.map(x => x.obj.name).join(', ')} → ${crossed.length} dano)` : ''}`,
              pos: dest,
              crossed,
              score: crossed.length * 35 + calcDistance(dest, enemyOwner.pos) * 3
            };
          });
          opts.push({ label: 'Permanecer no lugar', pos: -1, crossed: [], score: 1 });
          v59Choose(opts, player, 'Carga do Garanhão: escolha o destino (até 5 espaços)', pick => {
            if (pick && Number.isInteger(pick.pos) && pick.pos >= 0 && !isNodeOccupied(pick.pos)) {
              cardOwner.pos = pick.pos;
              window.BRMatchedFX?.moveUnit?.(cardOwner, startPos, pick.pos, 'walk');
              const hitNames = [];
              (pick.crossed || []).forEach(e => {
                if (e.obj.hp > 0) {
                  v59ApplyDamage(e.obj, 1, 'Carga do Garanhão', player);
                  hitNames.push(e.obj.name);
                }
              });
              addBattleLog(`🐎 Carga do Garanhão: Yennenga moveu para Casa #${pick.pos + 1}${hitNames.length ? ` e causou 1 de dano em ${hitNames.join(', ')}` : ''}!`, pTag);
              updateArenaUI();
            }
            done();
          });
        });
      }
    }
  }
}

function brm5OnCombatFinishedWinCheck(state) {
  if (!state) return;
  if (state.owner?.id === 'aquiles' && state.owner.patroclusFallen && state.tempAttacker?.isHero && state.attackerWonCombat && state.owner.hp > 0) {
    drawCard(state.owner);
    addBattleLog(`🔥 Fúria de Aquiles: venceu o combate atacando e comprou 1 carta!`, state.owner === fighter1 ? 'p1' : 'p2');
  }
}

function brm5TryLaunchBonusAttack() {
  if (!brm5PendingBonusAttack || isGameOver) return false;
  const bonus = brm5PendingBonusAttack;
  brm5PendingBonusAttack = null;
  if (!bonus.attacker?.obj || !bonus.target?.obj) return false;
  if (bonus.attacker.obj.hp <= 0 || bonus.attacker.obj.pos < 0 || bonus.target.obj.hp <= 0 || bonus.target.obj.pos < 0) {
    return false;
  }

  tempAttacker = bonus.attacker;
  tempTarget = bonus.target;
  pendingAttackCard = Object.assign({}, bonus.card);
  pendingDefenseCard = null;
  pendingArthurBoostCard = null;
  const enemyOwner = activePlayer === 1 ? fighter2 : fighter1;
  const atkOwner = activePlayer === 1 ? fighter1 : fighter2;
  if (typeof playBeta5Sfx === 'function') {
    if (atkOwner?.id === 'yennenga') playBeta5Sfx('yennenga_arrows');
    else if (atkOwner?.id === 'maria_sangrenta') playBeta5Sfx('maria_mirror_shatter');
    else if (atkOwner?.id === 'sun_wukong') playBeta5Sfx('wukong_staff');
    else if (atkOwner?.id === 'aquiles') playBeta5Sfx('aquiles_attack');
  }
  addBattleLog(`⚡ ATAQUE BÔNUS! ${tempAttacker.obj.name} dispara [${pendingAttackCard.titlePt || pendingAttackCard.name}] (Valor ${pendingAttackCard.val}) contra ${tempTarget.obj.name}!`, activePlayer === 1 ? 'p1' : 'p2');
  window.BRMatchedFX?.bonusAttackFX?.(tempAttacker.obj.pos, pendingAttackCard.titlePt || pendingAttackCard.name);

  const validDefCards = enemyOwner.hand.filter(c => isCardValidForDefense(c, tempTarget));
  const isHumanDefender = (tempTarget.player === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online');
  const canPromptDefense = currentGameMode === 'online' ? (enemyOwner.hand.length > 0) : (validDefCards.length > 0);
  if (isHumanDefender && canPromptDefense) {
    interactionState = 'DEFEND_SELECT_CARD';
    playSoundEffect('target.mp3', 560, 'sine', 0.16);
    setBannerLog(`⚡ ATAQUE BÔNUS [${pendingAttackCard.titlePt || pendingAttackCard.name} — Valor ${pendingAttackCard.val}]! ${tempTarget.obj.name}: escolha uma DEFESA ou clique em "Sofrer Golpe".`, 'sys', true);
    updateArenaUI();
    return true;
  }
  let defCardUsed = null;
  if (!isHumanDefender && validDefCards.length > 0) {
    defCardUsed = chooseSmartAiDefense(enemyOwner, tempAttacker, tempTarget);
    if (defCardUsed) enemyOwner.discard.push(defCardUsed);
  }
  checkAttackBoostPhase(pendingAttackCard, defCardUsed);
  return true;
}

// ----------------------------------------------------------------------------
// TODOS OS 7 ESQUEMAS DA BETA 5.0 (brm5ResolveScheme)
// ----------------------------------------------------------------------------
function brm5ResolveScheme(owner, card, player) {
  if (!owner || !card || !BRM5_HERO_IDS.has(owner.id)) return false;
  const foe = player === 1 ? fighter2 : fighter1;
  const oppPlayer = player === 1 ? 2 : 1;
  const pTag = player === 1 ? 'p1' : 'p2';

  // 1. AQUILES — Spear Throw
  if (owner.id === 'aquiles' && card.name === 'Spear Throw') {
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('aquiles_attack');
    const targets = getAllMyFighters(oppPlayer).filter(e => shareZone(owner.pos, e.obj.pos));
    if (!targets.length) {
      addBattleLog(`🗡️ Arremesso de Lança: nenhum inimigo na zona de Aquiles.`, pTag);
      brmRobinResumeScheme();
      return true;
    }
    const opts = targets.map(e => ({
      label: `🗡️ Causar 2 de dano em ${e.obj.name} (${e.obj.hp} PV)`,
      target: e.obj,
      score: (e.isHero ? 30 : 15) + (e.obj.hp <= 2 ? 40 : 0)
    }));
    v59Choose(opts, player, 'Arremesso de Lança: escolha o alvo na zona de Aquiles', pick => {
      if (pick?.target) v59ApplyDamage(pick.target, 2, 'Arremesso de Lança', player);
      brmRobinResumeScheme();
    });
    return true;
  }

  // 2. BLOODY MARY — Closer Than She Appears
  if (owner.id === 'maria_sangrenta' && card.name === 'Closer Than She Appears') {
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('maria_third_action');
    drawCard(owner);
    actionsLeft += 1;
    addBattleLog(`🪞 Mais Perto do Que Parece: Bloody Mary comprou 1 carta, ganhou +1 ação e pode mover até 1 espaço!`, pTag);
    if (owner.hp > 0 && owner.pos >= 0) {
      postCombatQueue.push({ unit: { player, obj: owner, isHero: true, owner }, dist: 1, controllerPlayer: player });
      processNextPostCombatMove();
    } else {
      brmRobinResumeScheme();
    }
    return true;
  }

  // 3. BLOODY MARY — Stolen Memories
  if (owner.id === 'maria_sangrenta' && card.name === 'Stolen Memories') {
    if (!foe.hand.length) {
      addBattleLog(`🪞 Memórias Roubadas: ${foe.name} não possui cartas na mão.`, pTag);
      brmRobinResumeScheme();
      return true;
    }
    const runPickFromHand = (sourceHand, isOnlinePeek = false) => {
      const opts = sourceHand.map((c, idx) => ({
        label: `Escolher [${c.titlePt || c.name}] (REFORÇO ${c.boost || 0})`,
        idx,
        card: c,
        revealBadge: `👁️ MÃO REVELADA DE ${foe.name.toUpperCase()}`,
        score: (c.boost || 0) * 12 + (c.val || 0) * 3
      }));
      v59Choose(opts, player, `Memórias Roubadas: escolha 1 carta da mão de ${foe.name}`, pick => {
        const chosenIdx = Number.isInteger(pick?.idx) ? pick.idx : 0;
        const chosenCard = sourceHand[chosenIdx] || sourceHand[0];
        if (!chosenCard) { brmRobinResumeScheme(); return; }
        const boostDmg = Number(chosenCard.boost || 0);
        if (currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && oppPlayer !== onlineMySeat) {
          pendingOnlineEffect = {
            type: 'B5_STOLEN_MEMORIES_RESPOND',
            controllerPlayer: oppPlayer,
            cardIndex: chosenIdx,
            cardName: chosenCard.titlePt || chosenCard.name,
            boostDmg,
            dealerPlayer: player
          };
          interactionState = 'B5_MARY_STOLEN_MEMORIES_RESPOND';
          setBannerLog(`🪞 Memórias Roubadas: aguardando ${foe.name} decidir descartar [${chosenCard.titlePt || chosenCard.name}] ou sofrer ${boostDmg} de dano (Online)...`, 'sys', true);
          updateArenaUI();
          return;
        }
        v59Choose([
          { label: `Descartar [${chosenCard.titlePt || chosenCard.name}]`, discard: true, score: boostDmg >= 3 ? 28 : 8 },
          { label: `Manter carta (${foe.name} sofre ${boostDmg} de dano)`, discard: false, score: boostDmg <= 1 ? 26 : 10 }
        ], oppPlayer, `Memórias Roubadas: descartar [${chosenCard.titlePt || chosenCard.name}] ou sofrer ${boostDmg} de dano?`, resp => {
          if (resp?.discard && foe.hand[chosenIdx]) {
            const rem = foe.hand.splice(chosenIdx, 1)[0];
            foe.discard.push(rem);
            addBattleLog(`🪞 Memórias Roubadas: ${foe.name} optou por descartar [${rem.titlePt || rem.name}].`, oppPlayer === 1 ? 'p1' : 'p2');
            if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(foe, rem, 'Memórias Roubadas');
          } else {
            v59ApplyDamage(foe, boostDmg, 'Memórias Roubadas', player);
          }
          brmRobinResumeScheme();
        });
      }, true);
    };
    const startStolenMemories = () => {
      if (currentGameMode === 'online' && foe.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
        window.BRMatchedOnline.peekOpponentHand('Memórias Roubadas').then(realHand => {
          if (Array.isArray(realHand) && realHand.length) runPickFromHand(realHand, true);
          else brmRobinResumeScheme();
        }).catch(() => brmRobinResumeScheme());
        return;
      }
      runPickFromHand(foe.hand, false);
    };
    if (typeof brm6CheckRevealHandCancel === 'function') {
      brm6CheckRevealHandCancel(player, foe, 'Memórias Roubadas', startStolenMemories, () => brmRobinResumeScheme());
      return true;
    }
    startStolenMemories();
    return true;
  }

  // 4. SUN WUKONG — Fiery Eyes That See
  if (owner.id === 'sun_wukong' && card.name === 'Fiery Eyes That See') {
    const runPickBottom = (sourceHand, isOnlinePeek = false) => {
      if (!sourceHand.length) {
        drawCard(owner);
        drawCard(foe);
        if (isOnlinePeek) brmOnlineQueueOpponentOp({ type: 'draw', count: 1 });
        brmRobinResumeScheme();
        return;
      }
      const opts = sourceHand.map((c, idx) => ({
        label: `Enviar [${c.titlePt || c.name}] (val ${c.val || 0}) ao fundo do baralho`,
        idx,
        card: c,
        revealBadge: `👁️ MÃO REVELADA DE ${foe.name.toUpperCase()}`,
        score: (c.val || 0) * 6 + (c.isFeint ? 18 : 0) + (c.type === 'DEFESA' ? 8 : 0)
      }));
      v59Choose(opts, player, `Olhos Ardentes Que Veem: escolha 1 carta de ${foe.name} para ir ao fundo do baralho`, pick => {
        const idx = Number.isInteger(pick?.idx) ? pick.idx : 0;
        const chosen = sourceHand[idx] || sourceHand[0];
        if (isOnlinePeek) {
          if (foe.hand[idx]) foe.hand.splice(idx, 1);
          brmOnlineQueueOpponentOp({ type: 'putBottomDeck', index: idx });
          brmOnlineQueueOpponentOp({ type: 'draw', count: 1 });
          drawCard(owner);
        } else {
          if (foe.hand[idx]) {
            const [moved] = foe.hand.splice(idx, 1);
            foe.deck.unshift(moved); // fundo do baralho (drawCard faz deck.pop())
          }
          drawCard(owner);
          drawCard(foe);
        }
        addBattleLog(`🐒 Olhos Ardentes Que Veem: [${chosen?.titlePt || chosen?.name || 'carta'}] foi para o fundo do baralho de ${foe.name}. Ambos compraram 1 carta!`, pTag);
        brmRobinResumeScheme();
        if (isOnlinePeek && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('b5-fiery-eyes');
        }
      }, true);
    };
    const startFieryEyes = () => {
      if (currentGameMode === 'online' && foe.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
        window.BRMatchedOnline.peekOpponentHand('Olhos Ardentes Que Veem').then(realHand => {
          runPickBottom(Array.isArray(realHand) ? realHand : [], true);
        }).catch(() => brmRobinResumeScheme());
        return;
      }
      runPickBottom(foe.hand, false);
    };
    if (typeof brm6CheckRevealHandCancel === 'function') {
      brm6CheckRevealHandCancel(player, foe, 'Olhos Ardentes Que Veem', startFieryEyes, () => brmRobinResumeScheme());
      return true;
    }
    startFieryEyes();
    return true;
  }

  // 5. SUN WUKONG — Phoenix Form
  if (owner.id === 'sun_wukong' && card.name === 'Phoenix Form') {
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('wukong_clone');
    const aliveClones = (owner.sidekicks || []).filter(s => s && s.hp > 0 && s.pos >= 0).length;
    const healAmt = Math.max(0, Math.min(owner.maxHp, owner.hp + aliveClones) - owner.hp);
    owner.hp += healAmt;
    if (healAmt > 0) {
      spawnFloatingText(owner.pos, `+${healAmt}`, '#2ed573');
      triggerCellAnimation(owner.pos, 'heal-anim');
      playSoundEffect('healing.mp3');
    }
    addBattleLog(`🔥 Forma de Fênix: Sun Wukong recuperou ${healAmt} PV (${aliveClones} Clone(s) no tabuleiro)!`, pTag);
    brmRobinResumeScheme();
    return true;
  }

  // 6. YENNENGA — Master of the Hunt
  if (owner.id === 'yennenga' && card.name === 'Master of the Hunt') {
    if (typeof playBeta5Sfx === 'function') playBeta5Sfx('yennenga_arrows');
    actionsLeft += 2;
    addBattleLog(`🏹 Mestra da Caça: Yennenga ganhou +2 ações!`, pTag);
    brmRobinResumeScheme();
    return true;
  }

  // 7. YENNENGA — One With the Land
  if (owner.id === 'yennenga' && card.name === 'One With the Land') {
    const units = getAllMyFighters(player);
    units.forEach(u => {
      const maxH = u.obj.maxHp || (u.isHero ? owner.maxHp : 2);
      if (u.obj.hp < maxH) {
        u.obj.hp += 1;
        spawnFloatingText(u.obj.pos, '+1', '#2ed573');
        triggerCellAnimation(u.obj.pos, 'heal-anim');
      }
      postCombatQueue.push({ unit: u, dist: 2, controllerPlayer: player });
    });
    drawCard(owner);
    addBattleLog(`🌿 Um Com a Terra: cada lutador de Yennenga recuperou +1 PV, comprou 1 carta e pode mover até 2 espaços!`, pTag);
    if (postCombatQueue.length) processNextPostCombatMove();
    else brmRobinResumeScheme();
    return true;
  }

  return false;
}

// ----------------------------------------------------------------------------
// HANDLERS DE ESTADOS ONLINE BETA 5.0 (onlineApplyServerState)
// ----------------------------------------------------------------------------
function brm5HandleOnlineStateEffect(mySeat) {
  if (interactionState === 'ONLINE_B5_RESUME_COMBAT_AFTER_SPLIT' && activePlayer === mySeat && pendingOnlineEffect?.savedCombat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const owner = activePlayer === 1 ? fighter1 : fighter2;
    const enemyOwner = activePlayer === 1 ? fighter2 : fighter1;
    const card = pendingAttackCard;
    const defCardUsed = pendingDefenseCard;
    pendingAttackCard = null;
    pendingDefenseCard = null;
    if (card && tempAttacker && tempTarget && !isGameOver) {
      const resumedState = Object.assign({
        owner, enemyOwner, card, defCardUsed, tempAttacker, tempTarget,
        visualLogs: [], atkEffectNotes: [], defEffectNotes: [], atkMissReason: '', defMissReason: '',
        _b5YennengaDamageHandled: true,
        _b5YennengaActualDmg: Number(fx.yennengaActualDmg || 0)
      }, fx.savedCombat);
      finalizeCombatPhaseTwo(resumedState);
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('b5-combat-resumed-after-split');
      }
    }
    return true;
  }
  if (!pendingOnlineEffect || pendingOnlineEffect.controllerPlayer !== mySeat) return false;
  if (interactionState === 'B5_YENNENGA_SPLIT_DAMAGE' && pendingOnlineEffect.type === 'B5_YENNENGA_SPLIT') {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = mySeat === 1 ? fighter1 : fighter2;
    const archers = brm5GetEligibleYennengaArchers(myFighter);
    const finishSplit = (remDmg) => {
      if (fx.savedCombat && !isGameOver) {
        pendingOnlineEffect = { type: 'B5_RESUME_AFTER_SPLIT', controllerPlayer: activePlayer, savedCombat: fx.savedCombat, yennengaActualDmg: remDmg };
        interactionState = 'ONLINE_B5_RESUME_COMBAT_AFTER_SPLIT';
        updateArenaUI();
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          if (typeof window.BRMatchedOnline.pushStateNow === 'function') window.BRMatchedOnline.pushStateNow('b5-yennenga-split-done');
          else window.BRMatchedOnline.scheduleSync('b5-yennenga-split-done');
        }
        return;
      }
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync('b5-yennenga-split-done');
    };
    if (!archers.length) {
      v59ApplyDamage(myFighter, fx.damage, fx.label, fx.dealerPlayer);
      finishSplit(fx.damage);
      return true;
    }
    const opts = brm5BuildYennengaSplitOptions(myFighter, fx.damage, archers);
    v59Choose(opts, mySeat, `🏹 Passiva de Yennenga — dividir ${fx.damage} de dano (${fx.label})`, pick => {
      const chosen = pick || opts[opts.length - 1];
      const rem = brm5ApplySplitAllocation(myFighter, archers, chosen.alloc, chosen.yennengaDmg, fx.label, fx.dealerPlayer);
      finishSplit(rem);
    });
    return true;
  }
  if (interactionState === 'B5_MARY_STOLEN_MEMORIES_RESPOND' && pendingOnlineEffect.type === 'B5_STOLEN_MEMORIES_RESPOND') {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = mySeat === 1 ? fighter1 : fighter2;
    const idx = Number(fx.cardIndex);
    const hasCard = Number.isInteger(idx) && myFighter.hand[idx];
    const opts = [];
    if (hasCard) opts.push({ label: `Descartar [${fx.cardName}]`, discard: true, score: (fx.boostDmg || 0) >= 3 ? 25 : 8 });
    opts.push({ label: `Manter carta (${myFighter.name} sofre ${fx.boostDmg || 0} de dano)`, discard: false, score: 12 });
    v59Choose(opts, mySeat, `Memórias Roubadas: descartar [${fx.cardName}] ou sofrer ${fx.boostDmg || 0} de dano?`, resp => {
      if (resp?.discard && myFighter.hand[idx]) {
        const rem = myFighter.hand.splice(idx, 1)[0];
        myFighter.discard.push(rem);
        addBattleLog(`🪞 Memórias Roubadas: ${myFighter.name} descartou [${rem.titlePt || rem.name}].`, mySeat === 1 ? 'p1' : 'p2');
        if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(myFighter, rem, 'Memórias Roubadas');
      } else {
        v59ApplyDamage(myFighter, fx.boostDmg || 0, 'Memórias Roubadas', fx.dealerPlayer);
      }
      brmRobinResumeScheme();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync('b5-stolen-memories-done');
    });
    return true;
  }
  if (interactionState === 'ONLINE_B5_AFTER_COMBAT' && pendingOnlineEffect.type === 'B5_AFTER_COMBAT') {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = mySeat === 1 ? fighter1 : fighter2;
    const pTag = mySeat === 1 ? 'p1' : 'p2';
    const finish = (ev) => {
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync(ev);
    };
    if (fx.subtype === 'BATTLE_HARDENED') {
      const pool = (myFighter.discard || []).filter(c => c && c.name !== fx.cardName);
      if (!pool.length) { finish('b5-battle-hardened-empty'); return true; }
      const opts = pool.map(c => ({ label: `Recuperar [${c.titlePt || c.name}]`, card: c, score: (c.val || 0) * 4 }));
      v59Choose(opts, mySeat, 'Batalha Endurecida: escolha 1 carta do descarte para retornar à mão', pick => {
        if (pick?.card) {
          const idx = brmFindCardIndexInPile(myFighter.discard, pick.card);
          if (idx >= 0) {
            myFighter.hand.push(myFighter.discard.splice(idx, 1)[0]);
            addBattleLog(`🛡️ Batalha Endurecida: ${myFighter.name} recuperou [${pick.card.titlePt || pick.card.name}] para a mão!`, pTag);
          }
        }
        finish('b5-battle-hardened-done');
      });
      return true;
    }
    if (fx.subtype === '72_TRANSFORMATIONS') {
      const forms = (myFighter.discard || []).filter(c => c && ['Ox Form', 'Tortoise Form', 'Phoenix Form'].includes(c.name));
      if (!forms.length) { finish('b5-72-empty'); return true; }
      const opts = forms.map(c => ({ label: `🐒 Recuperar [${c.titlePt || c.name}]`, card: c, score: 20 }));
      v59Choose(opts, mySeat, '72 Transformações: escolha uma Forma para retornar à mão', pick => {
        if (pick?.card) {
          const idx = brmFindCardIndexInPile(myFighter.discard, pick.card);
          if (idx >= 0) {
            myFighter.hand.push(myFighter.discard.splice(idx, 1)[0]);
            addBattleLog(`🐒 72 Transformações: Sun Wukong recuperou [${pick.card.titlePt || pick.card.name}]!`, pTag);
          }
        }
        finish('b5-72-done');
      });
      return true;
    }
    if (fx.subtype === 'SLY_MONKEY') {
      brm5SyncWukongReserve(myFighter);
      const oldPos = myFighter.pos;
      const zoneSpaces = BOARD_NODES.map(n => n.id).filter(id => id !== oldPos && !isNodeOccupied(id) && shareZone(oldPos, id));
      if (myFighter.clonesInReserve <= 0 || !zoneSpaces.length) { finish('b5-sly-skip'); return true; }
      const opts = zoneSpaces.map(id => ({ label: `🐒 Mover Sun Wukong para Casa #${id + 1}`, pos: id, score: 10 }));
      v59Choose(opts, mySeat, 'Macaco Astuto: escolha o novo espaço de Sun Wukong na zona dele', pick => {
        const dest = Number.isInteger(pick?.pos) ? pick.pos : zoneSpaces[0];
        if (!isNodeOccupied(dest)) {
          myFighter.pos = dest;
          brm5SpawnWukongClone(myFighter, oldPos);
          addBattleLog(`🐒 Macaco Astuto: Sun Wukong saltou para a Casa #${dest + 1} deixando um Clone na Casa #${oldPos + 1}!`, pTag);
        }
        finish('b5-sly-done');
      });
      return true;
    }
    if (fx.subtype === 'TRICK_OF_THE_LIGHT') {
      const adjEmpty = (ADJ_LIST[fx.enemyPos] || []).filter(id => !isNodeOccupied(id));
      if (!adjEmpty.length) { finish('b5-trick-skip'); return true; }
      const opts = [...adjEmpty.map(id => ({ label: `🪞 Posicionar Bloody Mary na Casa #${id + 1}`, pos: id, score: 15 })), { label: 'Permanecer onde está', pos: -1, score: 5 }];
      v59Choose(opts, mySeat, 'Truque da Luz: colocar Bloody Mary adjacente ao oponente?', pick => {
        if (pick && Number.isInteger(pick.pos) && pick.pos >= 0 && !isNodeOccupied(pick.pos)) {
          myFighter.pos = pick.pos;
          addBattleLog(`🪞 Truque da Luz: Bloody Mary teleportou para a Casa #${pick.pos + 1}!`, pTag);
        }
        finish('b5-trick-done');
      });
      return true;
    }
    if (fx.subtype === 'STALLION_CHARGE') {
      const startPos = myFighter.pos;
      const oppUnits = getAllMyFighters(mySeat === 1 ? 2 : 1);
      const validDests = getValidMoves(myFighter, 5, mySeat, true);
      if (!validDests.length) { finish('b5-stallion-skip'); return true; }
      const opts = validDests.map(dest => {
        const path = brm5FindPathThroughEnemies(startPos, dest, 5, mySeat) || [startPos, dest];
        const crossed = oppUnits.filter(e => path.slice(1, -1).includes(e.obj.pos));
        return { label: `🐎 Galopar até Casa #${dest + 1}`, pos: dest, crossed, score: crossed.length * 30 };
      });
      opts.push({ label: 'Permanecer no lugar', pos: -1, crossed: [], score: 1 });
      v59Choose(opts, mySeat, 'Carga do Garanhão: escolha o destino (até 5 espaços)', pick => {
        if (pick && Number.isInteger(pick.pos) && pick.pos >= 0 && !isNodeOccupied(pick.pos)) {
          myFighter.pos = pick.pos;
          (pick.crossed || []).forEach(e => { if (e.obj.hp > 0) v59ApplyDamage(e.obj, 1, 'Carga do Garanhão', mySeat); });
        }
        finish('b5-stallion-done');
      });
      return true;
    }
  }
  return false;
}

function brm5HandleOnlineTimeout(mySeat) {
  if (!pendingOnlineEffect || pendingOnlineEffect.controllerPlayer !== mySeat) return false;
  if (interactionState === 'B5_YENNENGA_SPLIT_DAMAGE') {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = mySeat === 1 ? fighter1 : fighter2;
    if (myFighter && fx.damage > 0) {
      myFighter.hp = Math.max(0, myFighter.hp - fx.damage);
      addBattleLog(`⏱️ Timeout em Yennenga: sofreu ${fx.damage} de dano diretamente.`, mySeat === 1 ? 'p1' : 'p2');
      checkGameWinner();
    }
    brmOnlineResumeAfterEffect();
    if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync('b5-timeout');
    return true;
  }
  if (interactionState === 'B5_MARY_STOLEN_MEMORIES_RESPOND') {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = mySeat === 1 ? fighter1 : fighter2;
    if (myFighter && fx.boostDmg > 0) v59ApplyDamage(myFighter, fx.boostDmg, 'Memórias Roubadas (Timeout)', fx.dealerPlayer);
    brmRobinResumeScheme();
    if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync('b5-timeout');
    return true;
  }
  if (interactionState === 'ONLINE_B5_AFTER_COMBAT') {
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    brmOnlineResumeAfterEffect();
    if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync('b5-timeout');
    return true;
  }
  return false;
}

// ----------------------------------------------------------------------------
// HEURÍSTICAS DE IA (MODO SOLO) PARA OS 4 HERÓIS + TERRENO ELEVADO
// ----------------------------------------------------------------------------
function brm5AiScoreScheme(ai, player, c, myFighters, enemyFighters) {
  if (!ai || !c || !BRM5_HERO_IDS.has(ai.id)) return 0;
  if (ai.id === 'aquiles' && c.name === 'Spear Throw') {
    const hits = enemyFighters.filter(e => shareZone(ai.pos, e.obj.pos));
    if (hits.length) return 54 + (hits.some(e => e.obj.hp <= 2) ? 35 : 0);
  }
  if (ai.id === 'maria_sangrenta') {
    if (c.name === 'Closer Than She Appears') return 58;
    if (c.name === 'Stolen Memories' && player.hand.length > 0) return 52;
  }
  if (ai.id === 'sun_wukong') {
    if (c.name === 'Phoenix Form') {
      const aliveClones = (ai.sidekicks || []).filter(s => s && s.hp > 0 && s.pos >= 0).length;
      if (aliveClones > 0 && ai.hp < ai.maxHp) return 36 + aliveClones * 16;
    }
    if (c.name === 'Fiery Eyes That See' && player.hand.length > 0) return 48;
  }
  if (ai.id === 'yennenga') {
    if (c.name === 'Master of the Hunt') return 64;
    if (c.name === 'One With the Land') return (ai.hp < ai.maxHp || ai.hand.length <= 4) ? 54 : 32;
  }
  return 0;
}

function brm5AiAttackBonus(ai, atk, tgt, c) {
  let bonus = 0;
  bonus += brm5GetLiveHighGroundBonus(atk.obj.pos, tgt.obj.pos);
  if (ai.id === 'aquiles' && ai.patroclusFallen && atk.isHero) bonus += 2;
  if (ai.id === 'maria_sangrenta') {
    if (c.name === 'Speak Three Times' && Number(ai.actionsTakenThisTurn || 0) === 2) bonus += 4;
    if (c.name === 'Jump Scare' && !shareZone(atk.obj.pos, atk.obj.startTurnPos)) bonus += 3;
    if (c.name === 'Out of the Mirror') bonus += 2;
  }
  if (ai.id === 'sun_wukong' && c.name === 'Infinite Strikes') {
    bonus += getAllMyFighters(atk.player).filter(f => f.obj !== atk.obj && calcDistance(f.obj.pos, tgt.obj.pos) === 1).length;
  }
  if (ai.id === 'yennenga') {
    if (c.name === 'Jaws of the Beast') bonus += (BOARD_NODES[tgt.obj.pos]?.zones || []).length;
    if (c.name === 'Divide and Conquer' && !shareZone(atk.obj.pos, ai.pos)) bonus += 2;
    if (c.name === 'Point Blank' && calcDistance(atk.obj.pos, tgt.obj.pos) === 1) bonus += 2;
  }
  return bonus;
}

// ----------------------------------------------------------------------------
// PREVIEW VISUAL DE BÔNUS ANTES DE ATACAR (+1 Terreno Elevado, +2 Fúria, 3ª Ação)
// ----------------------------------------------------------------------------
function brm5IsNextActionThird(fighter) {
  if (!fighter || fighter.id !== 'maria_sangrenta') return false;
  const taken = Number(fighter.actionsTakenThisTurn || 0);
  const left = typeof actionsLeft !== 'undefined' ? Number(actionsLeft || 0) : 0;
  return taken === 2 && left >= 1;
}

function brm5GetAttackPreviewBonuses(attackerUnit, targetUnit, card, ownerOverride = null) {
  const owner = ownerOverride || attackerUnit?.owner || (typeof activePlayer !== 'undefined' ? (activePlayer === 1 ? fighter1 : fighter2) : null);
  const items = [];
  if (!owner || !card) return { totalBonus: 0, baseVal: 0, effectiveVal: 0, hasHighGround: false, items };
  if (card.type !== 'ATAQUE' && card.type !== 'VERSATIL') {
    return { totalBonus: 0, baseVal: 0, effectiveVal: 0, hasHighGround: false, items };
  }

  let baseVal = Number(card.val || 0);
  let effectiveBase = baseVal;
  let totalBonus = 0;
  let hasHighGround = false;

  // 1. Terreno Elevado (+1 ATK incancelável em Jardins Suspensos)
  if (attackerUnit && targetUnit && attackerUnit.obj && targetUnit.obj) {
    if (brm5GetLiveHighGroundBonus(attackerUnit.obj.pos, targetUnit.obj.pos) > 0) {
      hasHighGround = true;
      totalBonus += 1;
      items.push({
        key: 'high_ground',
        shortLabel: '⛰️ +1',
        label: '⛰️ +1 Terreno Elevado (incancelável)',
        cls: 'b5-badge--high-ground'
      });
    }
  } else if (typeof getAllMyFighters === 'function' && typeof canAttack === 'function') {
    const pNum = owner === fighter1 ? 1 : 2;
    const oppNum = pNum === 1 ? 2 : 1;
    const candidates = attackerUnit
      ? [attackerUnit]
      : getAllMyFighters(pNum).filter(u => card.who === 'ANY' || (card.who === 'HERO' && u.isHero) || (card.who === 'SIDEKICK' && !u.isHero));
    const enemies = getAllMyFighters(oppNum);
    const anyHG = candidates.some(a => enemies.some(e => canAttack(a, e) && brm5GetLiveHighGroundBonus(a.obj.pos, e.obj.pos) > 0));
    if (anyHG) {
      hasHighGround = true;
      items.push({
        key: 'high_ground',
        shortLabel: '⛰️ +1',
        label: '⛰️ +1 Terreno Elevado disponível em alvo abaixo',
        cls: 'b5-badge--high-ground'
      });
    }
  }

  // 2. Fúria de Aquiles (+2 ATK incancelável)
  const isHeroEligible = attackerUnit ? !!attackerUnit.isHero : (card.who !== 'SIDEKICK');
  if (owner.id === 'aquiles' && owner.patroclusFallen && isHeroEligible) {
    totalBonus += 2;
    items.push({
      key: 'fury',
      shortLabel: '🔥 +2',
      label: '🔥 +2 Fúria de Aquiles (incancelável)',
      cls: 'b5-badge--fury'
    });
  }

  // 3. 3ª Ação da Bloody Mary (próxima ação é a 3ª!)
  if (brm5IsNextActionThird(owner)) {
    if (card.name === 'Speak Three Times') {
      effectiveBase = 7;
      items.push({
        key: 'third_action',
        shortLabel: '🪞 VAL 7',
        label: '🪞 3ª Ação: Diga Três Vezes vira Valor 7!',
        cls: 'b5-badge--third-action'
      });
    } else if (card.name === 'Ghostly Touch') {
      items.push({
        key: 'third_action',
        shortLabel: '🪞 +3 PV',
        label: '🪞 3ª Ação: Toque Espectral cura +3 PV!',
        cls: 'b5-badge--third-action'
      });
    } else if (card.name === 'Out of the Mirror') {
      items.push({
        key: 'third_action',
        shortLabel: '🪞 +1 CARTA',
        label: '🪞 3ª Ação: compra +1 carta após o combate!',
        cls: 'b5-badge--third-action'
      });
    } else {
      items.push({
        key: 'third_action',
        shortLabel: '🪞 3ª AÇÃO',
        label: '🪞 3ª Ação da Bloody Mary ativa!',
        cls: 'b5-badge--third-action'
      });
    }
  }

  // 4. Alice Gigante (+2 ATK)
  if (owner.id === 'alice' && owner.size === 'BIG' && isHeroEligible) {
    totalBonus += 2;
    items.push({
      key: 'alice_big',
      shortLabel: '🍄 +2',
      label: '🍄 +2 Alice Gigante',
      cls: 'b5-badge--clones'
    });
  }

  // 5. Ataque Bônus em cadeia
  if (card.isBonusAttack) {
    items.push({
      key: 'bonus_attack',
      shortLabel: '⚡ BÔNUS',
      label: '⚡ Ataque Bônus em cadeia',
      cls: 'b5-badge--fury'
    });
  }

  // 6. Beta 6.0 — O Gênio: Isso Não É Truque de Salão & Três Desejos (Valor 4 inalterável!)
  if (owner.id === 'genio' && card.name === 'This Is No Parlor Trick') {
    items.push({
      key: 'genio_parlor',
      shortLabel: '🧞 = REFORÇO',
      label: '🧞 Truque de Salão: defesa rival = valor de Reforço dela',
      cls: 'b5-badge--genio-wish'
    });
  }
  if (owner.id === 'genio' && owner.genioWishesVal4) {
    effectiveBase = 4;
    totalBonus = 0;
    items.unshift({
      key: 'genio_wish_val4',
      shortLabel: '✨ VAL 4',
      label: '✨ TRÊS DESEJOS: VALOR 4 INALTERÁVEL',
      cls: 'b5-badge--genio-wish'
    });
  }

  return {
    baseVal,
    totalBonus,
    effectiveVal: effectiveBase + totalBonus,
    hasHighGround,
    items
  };
}

function brm5BuildCardZoomBonusesHtml(card, ownerId) {
  if (!card) return '';
  if (typeof isGameOver !== 'undefined' && isGameOver) return '';
  if (typeof interactionState !== 'undefined' && interactionState !== 'IDLE' && interactionState !== 'ATTACK_SELECT_ATTACKER' && interactionState !== 'ATTACK_SELECT_TARGET') return '';
  const activeOwner = typeof activePlayer !== 'undefined' ? (activePlayer === 1 ? fighter1 : fighter2) : null;
  if (!activeOwner || (ownerId && activeOwner.id !== ownerId)) return '';
  if (typeof currentGameMode !== 'undefined' && currentGameMode === 'solo' && activePlayer === 2) return '';
  if (card.type !== 'ATAQUE' && card.type !== 'VERSATIL') {
    if (card.type === 'DEFESA' && activeOwner.id === 'genio' && activeOwner.genioWishesVal4) {
      return `<div class="b5-card-zoom-bonuses"><span class="b5-badge b5-badge--genio-wish">✨ TRÊS DESEJOS: VALOR 4 INALTERÁVEL</span></div>`;
    }
    return '';
  }
  const prev = brm5GetAttackPreviewBonuses(
    (typeof interactionState !== 'undefined' && interactionState === 'ATTACK_SELECT_TARGET') ? tempAttacker : null,
    null,
    card,
    activeOwner
  );
  if (!prev.items.length) return '';
  const badges = prev.items.map(it => `<span class="b5-badge ${it.cls}">${it.label}</span>`).join('');
  return `<div class="b5-card-zoom-bonuses">${badges}</div>`;
}

function brm5RenderAttackPreviewBar() {
  if (typeof document === 'undefined') return;
  let bar = document.getElementById('b5-attack-preview-bar');
  const arenaScreen = document.getElementById('arena-screen');
  if (!arenaScreen || !arenaScreen.classList.contains('active')) {
    if (bar) bar.hidden = true;
    return;
  }

  const isSelecting = typeof interactionState !== 'undefined' &&
    (interactionState === 'ATTACK_SELECT_ATTACKER' || interactionState === 'ATTACK_SELECT_TARGET' || interactionState === 'ARTHUR_PRE_BOOST_SELECT');
  const isHumanTurn = !(typeof currentGameMode !== 'undefined' && currentGameMode === 'solo' && activePlayer === 2);
  const waitingOnline = typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && activePlayer !== onlineMySeat;

  if (!isSelecting || !isHumanTurn || waitingOnline || isGameOver) {
    if (bar) bar.hidden = true;
    return;
  }

  const owner = activePlayer === 1 ? fighter1 : fighter2;
  const card = (owner && tempAttackCardIdx >= 0) ? owner.hand?.[tempAttackCardIdx] : pendingAttackCard;
  if (!owner || !card) {
    if (bar) bar.hidden = true;
    return;
  }

  const attackerUnit = interactionState === 'ATTACK_SELECT_ATTACKER' ? null : tempAttacker;
  const targetUnit = interactionState === 'ARTHUR_PRE_BOOST_SELECT' ? tempTarget : null;
  const prev = brm5GetAttackPreviewBonuses(attackerUnit, targetUnit, card, owner);

  if (!prev.items.length) {
    if (bar) bar.hidden = true;
    return;
  }

  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'b5-attack-preview-bar';
    bar.className = 'b5-attack-preview-bar';
    arenaScreen.appendChild(bar);
  }

  const cardLabel = card.titlePt || card.name || 'Ataque';
  const valTxt = prev.effectiveVal !== prev.baseVal
    ? `Valor ${prev.baseVal} → ${prev.effectiveVal}`
    : `Valor ${prev.baseVal}`;
  const pills = prev.items.map(it => `<span class="b5-badge ${it.cls}">${it.label}</span>`).join('');
  bar.innerHTML = `<span class="b5-attack-preview-title">⚔️ ${cardLabel} (${valTxt})</span>${pills}`;
  bar.hidden = false;
}

if (typeof globalThis !== 'undefined') {
  globalThis.brm5GetLiveHighGroundBonus = brm5GetLiveHighGroundBonus;
  globalThis.brm5InitFighter = brm5InitFighter;
  globalThis.brm5RecordActionTaken = brm5RecordActionTaken;
  globalThis.brm5IsThirdAction = brm5IsThirdAction;
  globalThis.brm5IsNextActionThird = brm5IsNextActionThird;
  globalThis.brm5GetAttackPreviewBonuses = brm5GetAttackPreviewBonuses;
  globalThis.brm5BuildCardZoomBonusesHtml = brm5BuildCardZoomBonusesHtml;
  globalThis.brm5RenderAttackPreviewBar = brm5RenderAttackPreviewBar;
  globalThis.brm5SyncWukongReserve = brm5SyncWukongReserve;
  globalThis.brm5CleanCardFlags = brm5CleanCardFlags;
  globalThis.brm5OnSidekickKilled = brm5OnSidekickKilled;
  globalThis.brm5InterceptYennengaDamage = brm5InterceptYennengaDamage;
  globalThis.brm5OnTurnStartAuto = brm5OnTurnStartAuto;
  globalThis.brm5HasTurnStartAbility = brm5HasTurnStartAbility;
  globalThis.brm5RunTurnStartAbility = brm5RunTurnStartAbility;
  globalThis.brm5CheckPreCombatChoices = brm5CheckPreCombatChoices;
  globalThis.brm5HandleOnlineDefenderChoice = brm5HandleOnlineDefenderChoice;
  globalThis.brm5ApplyCombatCalculation = brm5ApplyCombatCalculation;
  globalThis.brm5AfterCombatCard = brm5AfterCombatCard;
  globalThis.brm5OnCombatFinishedWinCheck = brm5OnCombatFinishedWinCheck;
  globalThis.brm5TryLaunchBonusAttack = brm5TryLaunchBonusAttack;
  globalThis.brm5ResolveScheme = brm5ResolveScheme;
  globalThis.brm5HandleOnlineStateEffect = brm5HandleOnlineStateEffect;
  globalThis.brm5HandleOnlineTimeout = brm5HandleOnlineTimeout;
  globalThis.brm5AiScoreScheme = brm5AiScoreScheme;
  globalThis.brm5AiAttackBonus = brm5AiAttackBonus;
}
