(function (root) {
'use strict';
// ============================================================================
// BRMATCHED — INTELIGÊNCIA ARTIFICIAL (MODO SOLO) & PRIVACIDADE 1v1 LOCAL
// Módulo UMD Beta 5.0 — ensina bots a jogar COM e CONTRA os 4 heróis do
// Volume 2 + Terreno Elevado (+1) e controla telas privadas do 1v1 Local.
// ============================================================================

const R = (typeof require === 'function') ? require('./regras_beta5.js') : (root.BRM5_REGRAS || {});

// ----------------------------------------------------------------------------
// 1. AVALIAÇÃO POSICIONAL DE TERRENO ELEVADO (+1 ATK)
// ----------------------------------------------------------------------------
function brm5BotScorePositionHighGround(arena, myPos, enemyPositions = []) {
  if (!arena || !Array.isArray(arena.highGroundEdges) || !arena.highGroundEdges.length) return 0;
  let score = 0;
  // Bônus se a posição tem setas de vantagem (controle estratégico)
  const outgoingArrows = arena.highGroundEdges.filter(([fromId]) => fromId === myPos);
  score += outgoingArrows.length * 1.5;

  for (const enemyPos of enemyPositions) {
    if (R.brm5GetHighGroundBonus(arena, myPos, enemyPos) === 1) {
      score += 6; // Posição excelente: ataca o inimigo com +1 incancelável
    }
    if (R.brm5GetHighGroundBonus(arena, enemyPos, myPos) === 1) {
      score -= 5; // Posição perigosa: inimigo teria +1 contra nós
    }
  }
  return score;
}

// ----------------------------------------------------------------------------
// 2. SUN WUKONG — DECISÃO DE INVOCAR CLONE NO INÍCIO DO TURNO (-1 PV)
// ----------------------------------------------------------------------------
function brm5BotChooseCloneSummon(playerState, wukongFighter, enemyHeroPos, arena, occupiedNodes) {
  if (!R.brm5CanSummonCloneAtTurnStart(playerState, wukongFighter, arena, occupiedNodes)) {
    return { shouldSummon: false, targetPos: null };
  }
  // Não sacrificar vida se Wukong estiver muito baixo (<= 4 PV) e já tiver clones vivos
  const aliveClones = (playerState.sidekicks || []).filter((s) => s && s.hp > 0).length;
  if (wukongFighter.hp <= 4 && aliveClones >= 1) {
    return { shouldSummon: false, targetPos: null };
  }
  if (wukongFighter.hp <= 2) {
    return { shouldSummon: false, targetPos: null };
  }

  const validSpaces = R.brm5GetValidCloneSummonSpaces(arena, wukongFighter.pos, occupiedNodes);
  if (!validSpaces.length) return { shouldSummon: false, targetPos: null };

  // Escolhe o espaço adjacente que deixa o Clone mais perto do herói inimigo (ou em Terreno Elevado!)
  let bestSpace = validSpaces[0];
  let bestScore = -Infinity;
  for (const sp of validSpaces) {
    const dist = R.brm5GetDistance(arena, sp, enemyHeroPos);
    const hg = brm5BotScorePositionHighGround(arena, sp, [enemyHeroPos]);
    const score = -dist * 4 + hg;
    if (score > bestScore) {
      bestScore = score;
      bestSpace = sp;
    }
  }
  return { shouldSummon: true, targetPos: bestSpace };
}

// ----------------------------------------------------------------------------
// 3. MARIA SANGRENTA — GESTÃO DE MÃO (EXATAMENTE 3 CARTAS) & 3ª AÇÃO
// ----------------------------------------------------------------------------
function brm5BotScoreBloodyMaryEndHand(handCountAfterTurn) {
  if (handCountAfterTurn === 3) return 12; // Gatilho exato para +1 ação no próximo turno!
  if (handCountAfterTurn === 2 || handCountAfterTurn === 4) return 3;
  return 0;
}

function brm5BotScoreBloodyMaryCardPlay(card, playerState, arena, currentPos) {
  if (!card) return 0;
  const nextActionNum = (playerState.actionsTakenThisTurn || 0) + 1;
  const isThird = nextActionNum === 3;
  let bonus = 0;

  if (card.name === 'Speak Three Times') {
    bonus += isThird ? 18 : -6; // Segura para a 3ª ação!
  } else if (card.name === 'Ghostly Touch') {
    bonus += isThird ? 14 : 0;
  } else if (card.name === 'Out of the Mirror') {
    bonus += isThird ? 8 : 2;
  } else if (card.name === 'Jump Scare') {
    const val = R.brm5EvalBloodyMaryCardValue(card, {
      arena,
      turnStartPos: playerState.turnStartPos,
      currentPos
    });
    bonus += val === 6 ? 12 : -2;
  } else if (card.name === 'Closer Than She Appears') {
    // Excelente para acelerar até a 3ª ação
    bonus += nextActionNum === 2 ? 10 : 5;
  }
  return bonus;
}

function brm5BotChooseBrokenGlassDelta(knownOpponentVal) {
  // Base de Broken Glass é 3; delta pode ser -1 (2), 0 (3) ou +1 (4)
  if (knownOpponentVal === 2) return -1;
  if (knownOpponentVal === 3) return 0;
  if (knownOpponentVal === 4) return 1;
  // Se não dá pra empatar, maximiza valor (+1 -> 4)
  return 1;
}

// ----------------------------------------------------------------------------
// 4. YENNENGA — DIVISÃO INTELIGENTE DE DANO PARA ARQUEIRAS NA MESMA ZONA
// ----------------------------------------------------------------------------
function brm5BotAllocateYennengaDamage(yennengaFighter, archers, incomingDamage, arena) {
  const total = Math.max(0, Number(incomingDamage || 0));
  if (total === 0) return {};
  const eligible = R.brm5GetEligibleYennengaArchers(yennengaFighter, archers, arena);
  if (!eligible.length) return {};

  // Ordena arqueiras: prioriza absorver em quem tem 2 PV (sobra 1 PV viva) se dano = 1,
  // ou sacrificar a arqueira já ferida (1 PV) se o dano for grande ou letal para Yennenga.
  const sorted = [...eligible].sort((a, b) => {
    if (total === 1) return b.hp - a.hp; // deixa viva com 1 PV
    return a.hp - b.hp; // usa ferida primeiro quando dano >= 2
  });

  const allocation = {};
  let remaining = total;
  const lethalRisk = yennengaFighter.hp - total <= 4;

  for (const archer of sorted) {
    if (remaining <= 0) break;
    // Se não é risco letal e temos 1 dano, absorve 1 deixando a arqueira viva;
    // se dano >= 2 ou risco letal, absorve o máximo possível para proteger Yennenga!
    const maxCanTake = archer.hp;
    let take = 0;
    if (lethalRisk || remaining >= 2) {
      take = Math.min(remaining, maxCanTake);
    } else if (archer.hp >= 2) {
      take = 1;
    }
    if (take > 0) {
      allocation[archer.id] = take;
      remaining -= take;
    }
  }
  return allocation;
}

// ----------------------------------------------------------------------------
// 5. AQUILES — DECISÃO DE TROCA COM PÁTROCLO (UNDER ACHILLES' HELM) & DOOM
// ----------------------------------------------------------------------------
function brm5BotShouldSwapPatroclus(achilles, patroclus, estimatedIncomingDamage, handCount) {
  if (!achilles || !patroclus || patroclus.hp <= 0) return false;
  // Se o ataque mataria Aquiles, sempre troca!
  if (estimatedIncomingDamage >= achilles.hp) return true;
  // Se o ataque mataria Pátroclo E temos poucas cartas (<= 2), evita perder mão toda,
  // a menos que Aquiles esteja com <= 6 PV
  if (estimatedIncomingDamage >= patroclus.hp) {
    return achilles.hp <= 6 || handCount >= 4;
  }
  // Se Pátroclo sobrevive confortavelmente ao golpe, troca para poupar PV de Aquiles!
  return estimatedIncomingDamage >= 3;
}

function brm5BotShouldUseDoomSelfDamage(patroclus, targetHp, achillesHandCount) {
  if (!patroclus || patroclus.hp <= 0) return false;
  // Se Pátroclo sobrevive aos 2 de dano, quase sempre compensa subir de 3 -> 5!
  if (patroclus.hp > 2) return true;
  // Se vai matar Pátroclo, só faz se finalizar o inimigo ou se tivermos boa mão (>= 4 cartas)
  return targetHp <= 5 || achillesHandCount >= 4;
}

// ----------------------------------------------------------------------------
// 6. CONTRA-JOGO (JOGAR CONTRA OS 4 HERÓIS DO VOLUME 2)
// ----------------------------------------------------------------------------
function brm5BotChooseOpponentBoostForForm(hand, currentDefVal, incomingAtkVal) {
  if (!Array.isArray(hand) || !hand.length) return { shouldBoost: false, cardIndex: -1 };
  const deficit = incomingAtkVal - currentDefVal;
  if (deficit <= 1) return { shouldBoost: false, cardIndex: -1 };
  // Procura carta com boost alto mas valor baixo de combate para descartar
  let bestIdx = -1;
  let bestScore = -Infinity;
  hand.forEach((c, idx) => {
    const boost = Number(c.boost || 0);
    if (boost < 2) return;
    const saved = Math.min(deficit, boost);
    const keepCost = Number(c.val || 0) * 0.6;
    const sc = saved * 2 - keepCost;
    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = idx;
    }
  });
  return bestIdx >= 0 && bestScore > 1 ? { shouldBoost: true, cardIndex: bestIdx } : { shouldBoost: false, cardIndex: -1 };
}

function brm5BotShouldDiscardForTauntingLaughter(hand, myDefensePrintedVal) {
  if (!Array.isArray(hand) || !hand.length) return { shouldDiscard: false, cardIndex: -1 };
  // Só compensa descartar 1 carta se a defesa bloqueia >= 3 de dano!
  if (myDefensePrintedVal < 3) return { shouldDiscard: false, cardIndex: -1 };
  let worstIdx = 0;
  let worstVal = Infinity;
  hand.forEach((c, i) => {
    const score = Number(c.val || 0) + Number(c.boost || 0) * 0.5;
    if (score < worstVal) {
      worstVal = score;
      worstIdx = i;
    }
  });
  return { shouldDiscard: true, cardIndex: worstIdx };
}

// ----------------------------------------------------------------------------
// 6.5. HEURÍSTICAS TÁTICAS AVANÇADAS (MARIA 3 CARTAS, YENNENGA KITE/STALLION/REVIVE, WUKONG SLY)
// ----------------------------------------------------------------------------

/**
 * Avalia se a Maria Sangrenta deve preferir uma ação que reduza/mantenha a mão
 * em 3 cartas ao fim do turno para ativar +1 ação no próximo turno.
 */
function brm5BotGetBloodyMaryActionPreference(handCount, actionsRemainingAfterThis) {
  if (actionsRemainingAfterThis === 0) {
    // Última ação do turno:
    // - Se temos 4 cartas, jogar 1 carta (ataque/esquema) deixa EXATAMENTE 3!
    // - Se temos 2 cartas, manobrar (compra 1) deixa EXATAMENTE 3!
    // - Se temos 3 cartas, evitar manobrar à toa (prefere ataque com carta que compra 1 ou manter 3).
    if (handCount === 4) return { preferPlayCard: true, preferManeuver: false, bonus: 14 };
    if (handCount === 2) return { preferPlayCard: false, preferManeuver: true, bonus: 14 };
    if (handCount === 3) return { preferPlayCard: false, preferManeuver: false, bonus: 6 };
  }
  return { preferPlayCard: false, preferManeuver: false, bonus: 0 };
}

/**
 * Escolhe o melhor espaço livre na mesma zona para reviver uma Arqueira derrotada
 * (Surprise Volley na zona do alvo, ou Shield Formation na zona de Yennenga).
 */
function brm5BotChooseReviveArcherSpace(referencePos, enemyPos, occupiedNodes, arena) {
  const occupied = occupiedNodes instanceof Set ? occupiedNodes : new Set(occupiedNodes || []);
  const candidates = arena.nodes
    .map((n) => n.id)
    .filter((id) => !occupied.has(id) && R.brm5ShareZone(arena, referencePos, id));
  if (!candidates.length) return null;

  let best = candidates[0];
  let bestScore = -Infinity;
  for (const sp of candidates) {
    const dist = R.brm5GetDistance(arena, sp, enemyPos);
    const sameZoneEnemy = R.brm5ShareZone(arena, sp, enemyPos) ? 6 : 0;
    const hg = brm5BotScorePositionHighGround(arena, sp, [enemyPos]);
    // Arqueira é ranged: quer estar na zona do alvo sem ficar colada se puder evitar!
    const safeRangeBonus = dist === 2 ? 4 : dist >= 3 ? 2 : -1;
    const sc = sameZoneEnemy + safeRangeBonus + hg;
    if (sc > bestScore) {
      bestScore = sc;
      best = sp;
    }
  }
  return best;
}

/**
 * Escolhe o melhor caminho de até 5 espaços para Stallion Charge (Yennenga):
 * atravessa inimigos (1 dano cada) e termina em espaço livre seguro / zona vantajosa.
 */
function brm5BotChooseBestStallionPath(yennengaPos, opposingFighters, occupiedNodes, arena) {
  const occupied = occupiedNodes instanceof Set ? new Set(occupiedNodes) : new Set(occupiedNodes || []);
  occupied.delete(yennengaPos);
  const enemyPosSet = new Set((opposingFighters || []).filter((f) => f && f.hp > 0).map((f) => f.pos));
  const enemyPositions = [...enemyPosSet];

  // BFS limitada a profundidade 5 rastreando caminhos
  const queue = [{ node: yennengaPos, path: [], hits: new Set() }];
  const bestByState = new Map();
  let bestPath = null;
  let bestScore = -Infinity;

  while (queue.length) {
    const cur = queue.shift();
    if (cur.path.length > 0 && !occupied.has(cur.node)) {
      const minDist = enemyPositions.length
        ? Math.min(...enemyPositions.map((ep) => R.brm5GetDistance(arena, cur.node, ep)))
        : 2;
      const canShoot = enemyPositions.some((ep) => R.brm5ShareZone(arena, cur.node, ep)) ? 4 : 0;
      const hg = brm5BotScorePositionHighGround(arena, cur.node, enemyPositions);
      const kiteBonus = minDist === 2 ? 4 : minDist >= 3 ? 2 : -3;
      const sc = cur.hits.size * 12 + canShoot + kiteBonus + hg;
      if (sc > bestScore) {
        bestScore = sc;
        bestPath = cur.path;
      }
    }
    if (cur.path.length >= 5) continue;

    for (const nxt of R.brm5GetAdjacentNodes(arena, cur.node)) {
      if (cur.path.includes(nxt)) continue; // evita ciclos inúteis
      const nextHits = new Set(cur.hits);
      if (enemyPosSet.has(nxt)) nextHits.add(nxt);
      const key = `${nxt}:${cur.path.length + 1}:${nextHits.size}`;
      if (bestByState.has(key)) continue;
      bestByState.set(key, true);
      queue.push({ node: nxt, path: [...cur.path, nxt], hits: nextHits });
    }
  }
  return bestPath;
}

/**
 * Pontua posição de kiting para lutadores à distância (Yennenga & Arqueiras):
 * busca compartilhar zona com o alvo mantendo distância >= 2 de inimigos melee!
 */
function brm5BotScoreRangedKitePosition(arena, pos, enemyHeroPos, enemyIsMelee = true) {
  const dist = R.brm5GetDistance(arena, pos, enemyHeroPos);
  const inZone = R.brm5ShareZone(arena, pos, enemyHeroPos);
  const hg = brm5BotScorePositionHighGround(arena, pos, [enemyHeroPos]);
  let score = hg;
  if (inZone) {
    score += 10;
    if (enemyIsMelee) {
      if (dist >= 2 && dist <= 3) score += 6; // ponto doce: ataca à distância fora de alcance melee!
      else if (dist === 1) score -= 4; // evita colar à toa em Aquiles/Wukong/Maria
    }
  } else {
    score -= dist * 3;
  }
  return score;
}

/**
 * Escolhe o melhor espaço na zona de Sun Wukong para realocação após Sly Monkey.
 */
function brm5BotChooseSlyMonkeySpace(wukongPos, enemyHeroPos, occupiedNodes, arena) {
  const occupied = occupiedNodes instanceof Set ? occupiedNodes : new Set(occupiedNodes || []);
  const candidates = arena.nodes
    .map((n) => n.id)
    .filter((id) => id !== wukongPos && !occupied.has(id) && R.brm5ShareZone(arena, wukongPos, id));
  if (!candidates.length) return null;

  let best = candidates[0];
  let bestScore = -Infinity;
  for (const sp of candidates) {
    const dist = R.brm5GetDistance(arena, sp, enemyHeroPos);
    const hg = brm5BotScorePositionHighGround(arena, sp, [enemyHeroPos]);
    // Prefere manter pressão (dist 1-2) ou pegar Terreno Elevado
    const sc = -Math.abs(dist - 2) * 3 + hg;
    if (sc > bestScore) {
      bestScore = sc;
      best = sp;
    }
  }
  return best;
}

/**
 * Escolhe a melhor carta de DEFESA/VERSÁTIL da mão para responder a um ataque.
 * Leva em conta valor impresso + efeitos defensivos exclusivos dos 4 heróis do Vol. 2.
 */
function brm5BotChooseBestDefenseCard(defenderPlayer, defenderFighter, hand, incomingEstimatedVal, attackerCard = null) {
  if (!Array.isArray(hand) || !hand.length || !defenderFighter || defenderFighter.hp <= 0) {
    return -1;
  }
  const canPlay = (c) =>
    (c.type === 'DEFESA' || c.type === 'VERSATIL') &&
    (c.who === 'ANY' || (c.who === 'HERO' && !defenderFighter.isSidekick) || (c.who === 'SIDEKICK' && defenderFighter.isSidekick));

  let bestIdx = -1;
  let bestScore = -Infinity;
  const estAtk = Number(incomingEstimatedVal || 3);

  hand.forEach((c, idx) => {
    if (!canPlay(c)) return;
    let sc = Number(c.val || 0) * 3;

    // Efeitos defensivos de alto valor tático
    if (c.name === 'Golden Chain Mail') {
      // Brilha contra ataques médios/pesados (reflete o dano excedente!)
      sc = 12 + Math.max(0, estAtk - 4) * 5;
    } else if (c.name === 'Bewilderment') {
      // Evita TODO o dano -> excelente contra ataques 4+ ou letais
      sc = estAtk >= 4 || estAtk >= defenderFighter.hp ? 19 : 7;
    } else if (c.name === 'Mirror Image') {
      // Copia valor impresso do atacante -> zera dano de ataques pesados!
      sc = estAtk >= 4 ? 17 : 8;
    } else if (c.name === 'Broken Glass') {
      // Pode ajustar ±1 para empatar (2, 3 ou 4) e dar 2 de dano + 1 carta!
      sc = estAtk >= 2 && estAtk <= 4 ? 16 : 9;
    } else if (c.name === 'Shield Formation') {
      const hasDeadArcher = (defenderPlayer.sidekicks || []).some((a) => a && a.hp <= 0);
      sc += hasDeadArcher ? 8 : 2;
    } else if (c.name === "Under Achilles' Helm") {
      const patroclusAlive = (defenderPlayer.sidekicks || []).some((s) => s && s.hp > 0);
      sc += patroclusAlive && estAtk >= 4 ? 9 : 1;
    } else if (c.name === 'Evade') {
      sc += 4; // compra 1 carta
    } else if (c.name === 'Feint') {
      sc += attackerCard?.bonusAttack || attackerCard?.name === 'Taunting Laughter' ? 11 : 4;
    } else if (c.name === 'Tortoise Form') {
      sc = 13; // defesa 5 forte mesmo se oponente reforçar
    }

    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

/**
 * Escolhe o melhor ESQUEMA da mão no momento certo (ex.: Closer Than She Appears
 * para alcançar 3ª ação da Maria Sangrenta, Phoenix Form quando Wukong tem Clones,
 * Master of the Hunt da Yennenga, etc.).
 */
function brm5BotChooseBestScheme(player, heroFighter, sidekicks, opponentHero, arena) {
  if (!player || !Array.isArray(player.hand)) return -1;
  let bestIdx = -1;
  let bestScore = 0;

  player.hand.forEach((c, idx) => {
    if (c.type !== 'ESQUEMA') return;
    let sc = 0;

    if (c.name === 'Closer Than She Appears') {
      // Move 1 + compra 1 + ganha 1 ação -> excelente na 1ª ou 2ª ação para ativar 3ª ação!
      const nextAct = (player.actionsTakenThisTurn || 0) + 1;
      sc = nextAct <= 2 ? 18 : 12;
    } else if (c.name === 'Stolen Memories') {
      sc = 11;
    } else if (c.name === 'Phoenix Form') {
      const aliveClones = (sidekicks || []).filter((s) => s && s.hp > 0).length;
      const missingHp = (heroFighter.maxHp || 17) - heroFighter.hp;
      sc = aliveClones >= 1 && missingHp >= 2 ? 10 + Math.min(aliveClones, missingHp) * 4 : -5;
    } else if (c.name === 'Fiery Eyes That See') {
      sc = 9;
    } else if (c.name === 'Master of the Hunt') {
      sc = 17; // +2 ações é fortíssimo para Yennenga!
    } else if (c.name === 'One With the Land') {
      const missingTotal = [heroFighter, ...(sidekicks || [])]
        .filter((f) => f && f.hp > 0)
        .reduce((acc, f) => acc + Math.max(0, (f.maxHp || f.hp) - f.hp), 0);
      sc = missingTotal >= 2 ? 15 : 8;
    } else if (c.name === 'Spear Throw') {
      sc = opponentHero && R.brm5ShareZone(arena, heroFighter.pos, opponentHero.pos) ? 14 : -10;
    }

    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

/**
 * Decide se a Maria Sangrenta deve reforçar Ghostly Touch com uma carta da mão.
 */
function brm5BotShouldBoostGhostlyTouch(hand, isThirdAction, targetHp) {
  if (!Array.isArray(hand) || hand.length < 2) return { shouldBoost: false, cardIndex: -1 };
  let bestIdx = -1;
  let bestBoost = 0;
  hand.forEach((c, idx) => {
    const b = Number(c.boost || 0);
    if (b >= 3 && b > bestBoost) {
      bestBoost = b;
      bestIdx = idx;
    }
  });
  if (bestIdx >= 0 && (isThirdAction || targetHp <= 1 + bestBoost || hand.length >= 4)) {
    return { shouldBoost: true, cardIndex: bestIdx };
  }
  return { shouldBoost: false, cardIndex: -1 };
}

// ----------------------------------------------------------------------------
// 7. PRIVACIDADE NO MODO 1v1 LOCAL (HANDOFF ENTRE JOGADOR 1 E JOGADOR 2)
// ----------------------------------------------------------------------------
const BETA5_PRIVATE_CHOICE_STATES = new Set([
  'B5_BONUS_ATTACK_DEFENSE',
  'B5_WUKONG_OPP_BOOST',
  'B5_WUKONG_TAUNT_CHOICE',
  'B5_YENNENGA_SHIELD_CHOICE',
  'B5_MARY_STOLEN_MEMORIES_PICK',
  'B5_MARY_STOLEN_MEMORIES_RESPOND',
  'B5_WUKONG_FIERY_EYES_PICK',
  'B5_ACHILLES_BATTLE_HARDENED',
  'B5_WUKONG_72_TRANS'
]);

function brm5RequiresLocalHandoff(interactionState, actingSeat, currentVisibleSeat) {
  if (!BETA5_PRIVATE_CHOICE_STATES.has(interactionState)) return false;
  return actingSeat !== currentVisibleSeat;
}

const api = {
  brm5BotScorePositionHighGround,
  brm5BotChooseCloneSummon,
  brm5BotScoreBloodyMaryEndHand,
  brm5BotScoreBloodyMaryCardPlay,
  brm5BotChooseBrokenGlassDelta,
  brm5BotAllocateYennengaDamage,
  brm5BotShouldSwapPatroclus,
  brm5BotShouldUseDoomSelfDamage,
  brm5BotChooseOpponentBoostForForm,
  brm5BotShouldDiscardForTauntingLaughter,
  brm5BotGetBloodyMaryActionPreference,
  brm5BotChooseReviveArcherSpace,
  brm5BotChooseBestStallionPath,
  brm5BotScoreRangedKitePosition,
  brm5BotChooseSlyMonkeySpace,
  brm5BotChooseBestDefenseCard,
  brm5BotChooseBestScheme,
  brm5BotShouldBoostGhostlyTouch,
  BETA5_PRIVATE_CHOICE_STATES,
  brm5RequiresLocalHandoff
};
root.BRM5_IA = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
