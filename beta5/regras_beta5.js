'use strict';
// ============================================================================
// BRMATCHED — MOTOR DE REGRAS BETA 5.0 (STAGING ISOLADO — 49/49 CARTAS ÚNICAS)
// Implementa passivas, todas as 49 cartas únicas, Ataques Bônus em cadeia e
// Terreno Elevado (+1) sem alterar nenhum arquivo do Beta 4.0 ou do site.
// ============================================================================

// ----------------------------------------------------------------------------
// 0. UTILITÁRIOS DE TABULEIRO & ZONAS
// ----------------------------------------------------------------------------
function brm5GetNode(arena, nodeId) {
  if (!arena || !Array.isArray(arena.nodes)) return null;
  return arena.nodes.find((n) => n.id === nodeId) || null;
}

function brm5GetNodeZones(arena, nodeId) {
  const node = brm5GetNode(arena, nodeId);
  return node && Array.isArray(node.zones) ? node.zones : [];
}

function brm5ShareZone(arena, nodeA, nodeB) {
  const zA = brm5GetNodeZones(arena, nodeA);
  const zB = brm5GetNodeZones(arena, nodeB);
  return zA.some((z) => zB.includes(z));
}

function brm5IsAdjacent(arena, nodeA, nodeB) {
  if (!arena || !Array.isArray(arena.edges)) return false;
  return arena.edges.some(([a, b]) => (a === nodeA && b === nodeB) || (a === nodeB && b === nodeA));
}

function brm5GetAdjacentNodes(arena, nodeId) {
  if (!arena || !Array.isArray(arena.edges)) return [];
  const adj = [];
  for (const [a, b] of arena.edges) {
    if (a === nodeId) adj.push(b);
    else if (b === nodeId) adj.push(a);
  }
  return adj;
}

function brm5GetDistance(arena, fromId, toId) {
  if (fromId === toId) return 0;
  if (!arena || !Array.isArray(arena.edges)) return Infinity;
  const visited = new Set([fromId]);
  const queue = [[fromId, 0]];
  while (queue.length) {
    const [cur, dist] = queue.shift();
    for (const nxt of brm5GetAdjacentNodes(arena, cur)) {
      if (nxt === toId) return dist + 1;
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push([nxt, dist + 1]);
      }
    }
  }
  return Infinity;
}

function brm5DrawCards(playerState, count = 1) {
  if (!playerState || !Array.isArray(playerState.deck) || !Array.isArray(playerState.hand)) {
    return { drawn: [], fatigueDamage: 0 };
  }
  const drawn = [];
  let fatigueDamage = 0;
  for (let i = 0; i < count; i++) {
    if (playerState.deck.length > 0) {
      const card = playerState.deck.pop();
      playerState.hand.push(card);
      drawn.push(card);
    } else {
      fatigueDamage += 2;
    }
  }
  return { drawn, fatigueDamage };
}

function brm5DiscardRandom(playerState, count = 1, rng = Math.random) {
  if (!playerState || !Array.isArray(playerState.hand) || !Array.isArray(playerState.discard)) {
    return [];
  }
  const discarded = [];
  const qty = Math.min(count, playerState.hand.length);
  for (let i = 0; i < qty; i++) {
    const idx = Math.floor(rng() * playerState.hand.length);
    const [card] = playerState.hand.splice(idx, 1);
    if (card) {
      playerState.discard.push(card);
      discarded.push(card);
    }
  }
  return discarded;
}

function brm5DiscardAtIndex(playerState, index) {
  if (!playerState || !Array.isArray(playerState.hand) || !Array.isArray(playerState.discard)) {
    return null;
  }
  if (index < 0 || index >= playerState.hand.length) return null;
  const [card] = playerState.hand.splice(index, 1);
  playerState.discard.push(card);
  return card;
}

function brm5HealFighter(fighter, amount) {
  if (!fighter || fighter.hp <= 0) return 0;
  const maxHp = fighter.maxHp || fighter.hp;
  const before = fighter.hp;
  fighter.hp = Math.min(maxHp, fighter.hp + Math.max(0, amount));
  return fighter.hp - before;
}

// ----------------------------------------------------------------------------
// 1. ARENA: TERRENO ELEVADO (+1 ATK — JARDINS SUSPENSOS DA BABILÔNIA)
// Regra oficial: apenas na direção da seta [alto, baixo], incancelável por Finta.
// ----------------------------------------------------------------------------
function brm5GetHighGroundBonus(arena, attackerPos, defenderPos) {
  if (!arena || !Array.isArray(arena.highGroundEdges)) return 0;
  const hasArrow = arena.highGroundEdges.some(
    ([fromId, toId]) => fromId === attackerPos && toId === defenderPos
  );
  return hasArrow ? 1 : 0;
}

// ----------------------------------------------------------------------------
// 2. ESTADO DE RUNTIME POR JOGADOR (Save/Resume & Online Sync)
// ----------------------------------------------------------------------------
function brm5CreateHeroRuntimeState(heroId) {
  return {
    heroId,
    // Aquiles
    patroclusFallen: false,
    // Maria Sangrenta
    actionsTakenThisTurn: 0,
    turnStartPos: null,
    // Sun Wukong
    clonesInReserve: heroId === 'sun_wukong' ? 3 : 0,
    // Fila de Ataques Bônus pendentes pós-combate
    pendingBonusAttacks: []
  };
}

// ----------------------------------------------------------------------------
// 3. PASSIVAS & MECÂNICAS EXCLUSIVAS DOS 4 HERÓIS
// ----------------------------------------------------------------------------

// === AQUILES & PÁTROCLO ===
function brm5OnPatroclusDefeated(playerState, rng = Math.random) {
  if (!playerState || playerState.heroId !== 'aquiles' || playerState.patroclusFallen) {
    return { triggered: false, discarded: [] };
  }
  playerState.patroclusFallen = true;
  const discarded = brm5DiscardRandom(playerState, 2, rng);
  return { triggered: true, discarded };
}

function brm5GetAchillesAttackBonus(playerState, attackerFighter) {
  if (!playerState || playerState.heroId !== 'aquiles') return 0;
  if (!playerState.patroclusFallen) return 0;
  if (!attackerFighter || attackerFighter.isSidekick) return 0;
  return 2;
}

function brm5OnAchillesCombatWin(playerState, fighter) {
  if (!playerState || playerState.heroId !== 'aquiles') return { draw: 0 };
  if (!playerState.patroclusFallen) return { draw: 0 };
  if (!fighter || fighter.isSidekick) return { draw: 0 };
  return { draw: 1 };
}

function brm5ResolveUnderAchillesHelm(achilles, patroclus) {
  if (!achilles || !patroclus || patroclus.hp <= 0) {
    return { swapped: false, newDefender: achilles };
  }
  const tmpPos = achilles.pos;
  achilles.pos = patroclus.pos;
  patroclus.pos = tmpPos;
  return { swapped: true, newDefender: patroclus };
}

function brm5ResolveTheDayOfYourDoom(patroclus, useSelfDamage) {
  if (!useSelfDamage || !patroclus || patroclus.hp <= 0) {
    return { attackValue: 3, selfDamage: 0, patroclusDefeated: false };
  }
  patroclus.hp = Math.max(0, patroclus.hp - 2);
  return { attackValue: 5, selfDamage: 2, patroclusDefeated: patroclus.hp <= 0 };
}

function brm5ResolveBattleHardened(playerState, discardIndex) {
  if (!playerState || !Array.isArray(playerState.discard) || !Array.isArray(playerState.hand)) {
    return null;
  }
  if (discardIndex < 0 || discardIndex >= playerState.discard.length) return null;
  const [card] = playerState.discard.splice(discardIndex, 1);
  playerState.hand.push(card);
  return card;
}

// === MARIA SANGRENTA ===
function brm5OnBloodyMaryTurnStart(playerState, currentPos = null) {
  if (!playerState || playerState.heroId !== 'maria_sangrenta') {
    return { triggered: false, bonusActions: 0 };
  }
  playerState.actionsTakenThisTurn = 0;
  if (currentPos != null) playerState.turnStartPos = currentPos;
  const handCount = Array.isArray(playerState.hand) ? playerState.hand.length : 0;
  if (handCount === 3) {
    playerState.actionsLeft = (playerState.actionsLeft || 2) + 1;
    return { triggered: true, bonusActions: 1 };
  }
  return { triggered: false, bonusActions: 0 };
}

function brm5RegisterActionTaken(playerState) {
  if (!playerState) return 0;
  playerState.actionsTakenThisTurn = (playerState.actionsTakenThisTurn || 0) + 1;
  return playerState.actionsTakenThisTurn;
}

function brm5IsThirdAction(playerState) {
  return Boolean(playerState && playerState.actionsTakenThisTurn === 3);
}

function brm5EvalBloodyMaryCardValue(card, ctx = {}) {
  if (!card) return 0;
  if (card.name === 'Speak Three Times') return ctx.isThirdAction ? 7 : 3;
  if (card.name === 'Jump Scare') {
    const shared =
      ctx.arena && ctx.turnStartPos != null && ctx.currentPos != null
        ? brm5ShareZone(ctx.arena, ctx.turnStartPos, ctx.currentPos)
        : true;
    return shared ? 3 : 6;
  }
  if (card.name === 'Mirror Image') return Number(ctx.opponentPrintedVal || 0);
  if (card.name === 'Broken Glass') {
    const delta = ctx.brokenGlassDelta === 1 || ctx.brokenGlassDelta === -1 ? ctx.brokenGlassDelta : 0;
    return Math.max(0, 3 + delta);
  }
  return Number(card.val || 0);
}

function brm5ResolveBrokenGlassAfterCombat(finalMyVal, finalOppVal) {
  if (finalMyVal === finalOppVal) {
    return { triggered: true, draw: 1, damageToOpponent: 2 };
  }
  return { triggered: false, draw: 0, damageToOpponent: 0 };
}

// === SUN WUKONG & 3 CLONES ===
function brm5SyncWukongCloneReserve(playerState) {
  if (!playerState || playerState.heroId !== 'sun_wukong') return { returned: 0, clonesInReserve: 0 };
  const list = Array.isArray(playerState.sidekicks) ? playerState.sidekicks : [];
  const alive = list.filter((s) => s && s.hp > 0);
  const returned = list.length - alive.length;
  playerState.sidekicks = alive;
  playerState.clonesInReserve = Math.max(0, Math.min(3, 3 - alive.length));
  return { returned, clonesInReserve: playerState.clonesInReserve };
}

function brm5AllocateCloneToken(playerState, pos) {
  brm5SyncWukongCloneReserve(playerState);
  if ((playerState.clonesInReserve || 0) <= 0) return null;
  playerState.cloneSpawnSeq = (playerState.cloneSpawnSeq || 0) + 1;
  playerState.clonesInReserve -= 1;
  const clone = {
    id: `clone_${playerState.cloneSpawnSeq}`,
    name: `Clone ${playerState.cloneSpawnSeq}`,
    isSidekick: true,
    hp: 1,
    maxHp: 1,
    range: 1,
    pos
  };
  if (Array.isArray(playerState.sidekicks)) {
    playerState.sidekicks.push(clone);
  }
  return clone;
}

function brm5GetValidCloneSummonSpaces(arena, wukongPos, occupiedNodes) {
  const occupied = occupiedNodes instanceof Set ? occupiedNodes : new Set(occupiedNodes || []);
  return brm5GetAdjacentNodes(arena, wukongPos).filter((id) => !occupied.has(id));
}

function brm5CanSummonCloneAtTurnStart(playerState, wukongFighter, arena, occupiedNodes) {
  if (!playerState || playerState.heroId !== 'sun_wukong') return false;
  brm5SyncWukongCloneReserve(playerState);
  if (!wukongFighter || wukongFighter.hp <= 1) return false;
  if ((playerState.clonesInReserve || 0) <= 0) return false;
  return brm5GetValidCloneSummonSpaces(arena, wukongFighter.pos, occupiedNodes).length > 0;
}

function brm5SummonCloneAtTurnStart(playerState, wukongFighter, targetNodeId, arena, occupiedNodes) {
  if (!playerState || playerState.heroId !== 'sun_wukong') {
    return { summoned: false, reason: 'not_wukong' };
  }
  brm5SyncWukongCloneReserve(playerState);
  if ((playerState.clonesInReserve || 0) <= 0) {
    return { summoned: false, reason: 'no_clones_left' };
  }
  const validSpaces = brm5GetValidCloneSummonSpaces(arena, wukongFighter.pos, occupiedNodes);
  if (!validSpaces.includes(targetNodeId)) {
    return { summoned: false, reason: 'invalid_space' };
  }
  wukongFighter.hp = Math.max(0, wukongFighter.hp - 1);
  const clone = brm5AllocateCloneToken(playerState, targetNodeId);
  return { summoned: true, clone, wukongHpAfter: wukongFighter.hp };
}

function brm5ResolveSlyMonkey(playerState, wukongFighter, newWukongPos, arena, occupiedNodes) {
  if (!playerState || playerState.heroId !== 'sun_wukong' || !wukongFighter || wukongFighter.isSidekick) {
    return { triggered: false, reason: 'not_wukong_hero' };
  }
  brm5SyncWukongCloneReserve(playerState);
  const occupied = occupiedNodes instanceof Set ? new Set(occupiedNodes) : new Set(occupiedNodes || []);
  const oldPos = wukongFighter.pos;
  if (newWukongPos === oldPos || occupied.has(newWukongPos) || !brm5ShareZone(arena, oldPos, newWukongPos)) {
    return { triggered: false, reason: 'invalid_relocation_space' };
  }
  wukongFighter.pos = newWukongPos;
  const clone = (playerState.clonesInReserve || 0) > 0 ? brm5AllocateCloneToken(playerState, oldPos) : null;
  return { triggered: true, clone, wukongNewPos: newWukongPos };
}

function brm5GetInfiniteStrikesValue(attackerId, defenderPos, friendlyFighters, arena) {
  const othersAdjacent = (friendlyFighters || []).filter(
    (f) => f && f.hp > 0 && f.id !== attackerId && brm5IsAdjacent(arena, f.pos, defenderPos)
  );
  return 2 + othersAdjacent.length;
}

function brm5ResolvePhoenixFormHeal(wukongFighter, sidekicks) {
  const aliveClones = (sidekicks || []).filter((s) => s && s.hp > 0).length;
  const healed = brm5HealFighter(wukongFighter, aliveClones);
  return { aliveClones, healed, hpAfter: wukongFighter.hp };
}

function brm5Get72TransformationsTargets(discardPile) {
  return (discardPile || [])
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => card && ['ox', 'tortoise', 'phoenix'].includes(card.wukongForm));
}

function brm5Resolve72Transformations(playerState, discardIndex) {
  if (!playerState || !Array.isArray(playerState.discard) || !Array.isArray(playerState.hand)) {
    return null;
  }
  const card = playerState.discard[discardIndex];
  if (!card || !['ox', 'tortoise', 'phoenix'].includes(card.wukongForm)) return null;
  playerState.discard.splice(discardIndex, 1);
  playerState.hand.push(card);
  return card;
}

function brm5ResolveGoldenChainMail(combatDamageWouldTake) {
  const dmg = Math.max(0, Number(combatDamageWouldTake || 0));
  return { damageToDefender: 0, reflectedDamageToAttacker: dmg };
}

// === YENNENGA & 2 ARQUEIRAS ===
function brm5GetEligibleYennengaArchers(yennengaFighter, archers, arena) {
  if (!yennengaFighter || !arena) return [];
  return (archers || []).filter(
    (a) => a && a.hp > 0 && brm5ShareZone(arena, yennengaFighter.pos, a.pos)
  );
}

function brm5DistributeYennengaDamage(yennengaFighter, archers, incomingDamage, allocation, arena) {
  const total = Math.max(0, Number(incomingDamage || 0));
  const eligible = brm5GetEligibleYennengaArchers(yennengaFighter, archers, arena);
  const eligibleMap = new Map(eligible.map((a) => [a.id, a]));

  let redirectedTotal = 0;
  const appliedPerArcher = {};

  for (const [archerId, rawAmt] of Object.entries(allocation || {})) {
    const archer = eligibleMap.get(archerId);
    if (!archer) {
      return { valid: false, reason: `archer_not_in_zone_or_dead:${archerId}` };
    }
    const amt = Math.max(0, Math.floor(Number(rawAmt || 0)));
    if (amt > archer.hp) {
      return { valid: false, reason: `exceeds_archer_hp:${archerId}` };
    }
    redirectedTotal += amt;
    appliedPerArcher[archerId] = amt;
  }

  if (redirectedTotal > total) {
    return { valid: false, reason: 'exceeds_incoming_damage' };
  }

  const remainingForYennenga = total - redirectedTotal;
  for (const [archerId, amt] of Object.entries(appliedPerArcher)) {
    const archer = eligibleMap.get(archerId);
    archer.hp = Math.max(0, archer.hp - amt);
  }
  yennengaFighter.hp = Math.max(0, yennengaFighter.hp - remainingForYennenga);

  return {
    valid: true,
    damageToYennenga: remainingForYennenga,
    redirectedTotal,
    appliedPerArcher,
    yennengaHpAfter: yennengaFighter.hp
  };
}

function brm5ReviveArcherInZone(archers, referencePos, targetPos, arena, occupiedNodes) {
  const deadArcher = (archers || []).find((a) => a && a.hp <= 0);
  if (!deadArcher) return { revived: false, reason: 'no_defeated_archer' };
  const occupied = occupiedNodes instanceof Set ? occupiedNodes : new Set(occupiedNodes || []);
  if (occupied.has(targetPos) || !brm5ShareZone(arena, referencePos, targetPos)) {
    return { revived: false, reason: 'invalid_space' };
  }
  deadArcher.hp = deadArcher.maxHp || 2;
  deadArcher.pos = targetPos;
  return { revived: true, archer: deadArcher };
}

function brm5EvalYennengaCardValue(card, ctx = {}) {
  if (!card) return 0;
  if (card.name === 'Jaws of the Beast') {
    const oppZones = ctx.arena && ctx.defenderPos != null ? brm5GetNodeZones(ctx.arena, ctx.defenderPos) : [];
    return 3 + oppZones.length;
  }
  if (card.name === 'Divide and Conquer') {
    const inYennengaZone =
      ctx.arena && ctx.fighterPos != null && ctx.yennengaPos != null
        ? brm5ShareZone(ctx.arena, ctx.fighterPos, ctx.yennengaPos)
        : true;
    return inYennengaZone ? 2 : 4;
  }
  if (card.name === 'Momentous Shift') {
    return ctx.movedFromTurnStartSpace ? 5 : 3;
  }
  return Number(card.val || 0);
}

function brm5CountStallionChargeHits(pathNodeIds, opposingFighters) {
  const pathSet = new Set(pathNodeIds || []);
  const seenIds = new Set();
  const hits = [];
  for (const f of opposingFighters || []) {
    if (!f || f.hp <= 0 || seenIds.has(f.id)) continue;
    if (pathSet.has(f.pos)) {
      seenIds.add(f.id);
      hits.push(f);
    }
  }
  return hits;
}

/**
 * Valida e resolve Stallion Charge (Yennenga):
 * - Até 5 espaços adjacentes passo a passo a partir da posição atual;
 * - Pode atravessar inimigos, mas NÃO pode terminar em espaço ocupado;
 * - Causa no máximo 1 de dano a cada lutador oponente distinto atravessado.
 */
function brm5ValidateAndResolveStallionCharge({
  yennengaFighter,
  pathNodeIds,
  opposingFighters = [],
  allOccupiedNodes = new Set(),
  arena,
  opponentPlayer = null,
  opponentAllies = [],
  allocationForOpponentYennenga = null,
  onDamageCallback = null,
  rng = Math.random
}) {
  if (!yennengaFighter || !Array.isArray(pathNodeIds) || pathNodeIds.length === 0 || pathNodeIds.length > 5) {
    return { valid: false, reason: 'invalid_path_length', hits: [] };
  }
  let cur = yennengaFighter.pos;
  for (const step of pathNodeIds) {
    if (!brm5IsAdjacent(arena, cur, step)) {
      return { valid: false, reason: `non_adjacent_step:${cur}->${step}`, hits: [] };
    }
    cur = step;
  }
  const dest = pathNodeIds[pathNodeIds.length - 1];
  const occupied = allOccupiedNodes instanceof Set ? new Set(allOccupiedNodes) : new Set(allOccupiedNodes || []);
  occupied.delete(yennengaFighter.pos); // Yennenga pode voltar ao espaço onde começou se quiser
  if (occupied.has(dest)) {
    return { valid: false, reason: `destination_occupied:${dest}`, hits: [] };
  }

  // Inimigos atravessados (excluindo destino, pois está vazio, e deduplicados por ID!)
  const hits = brm5CountStallionChargeHits(pathNodeIds, opposingFighters);
  yennengaFighter.pos = dest;

  for (const target of hits) {
    brm5ApplyDamageToFighter({
      targetPlayer: opponentPlayer,
      targetFighter: target,
      targetAllies: opponentAllies,
      damage: 1,
      arena,
      allocation: !target.isSidekick ? allocationForOpponentYennenga : null,
      onDamageCallback,
      rng
    });
  }

  return { valid: true, finalPos: dest, hitsCount: hits.length, hitIds: hits.map((h) => h.id) };
}

/**
 * Aplica dano unificado (combate, efeito, esquema, dano refletido ou fadiga):
 * - Permite Yennenga redirecionar dano para Arqueiras na mesma zona em QUALQUER fonte de dano;
 * - Dispara queda de Pátroclo automaticamente quando Pátroclo chega a 0 PV;
 * - Devolve Clones de Sun Wukong à reserva automaticamente quando um Clone chega a 0 PV;
 * - Notifica hooks externos (ex.: ganho de Fúria do Beowulf!).
 */
function brm5ApplyDamageToFighter({
  targetPlayer = null,
  targetFighter,
  targetAllies = [],
  damage = 0,
  arena = null,
  allocation = null,
  source = 'effect',
  onDamageCallback = null,
  rng = Math.random
}) {
  const amt = Math.max(0, Number(damage || 0));
  if (!targetFighter || amt === 0) {
    return { appliedToTarget: 0, redirectedTotal: 0, patroclusTriggered: false, clonesReturned: 0 };
  }

  let appliedToTarget = amt;
  let redirectedTotal = 0;

  if (targetPlayer?.heroId === 'yennenga' && !targetFighter.isSidekick && allocation && arena) {
    const archers = targetAllies.filter((f) => f && f.isSidekick);
    const split = brm5DistributeYennengaDamage(targetFighter, archers, amt, allocation, arena);
    if (split.valid) {
      appliedToTarget = split.damageToYennenga;
      redirectedTotal = split.redirectedTotal;
    } else {
      targetFighter.hp = Math.max(0, targetFighter.hp - amt);
    }
  } else {
    targetFighter.hp = Math.max(0, targetFighter.hp - amt);
  }

  let patroclusTriggered = false;
  if (targetPlayer?.heroId === 'aquiles' && targetFighter.isSidekick && targetFighter.hp <= 0) {
    const res = brm5OnPatroclusDefeated(targetPlayer, rng);
    patroclusTriggered = res.triggered;
  }

  let clonesReturned = 0;
  if (targetPlayer?.heroId === 'sun_wukong' && targetFighter.isSidekick && targetFighter.hp <= 0) {
    const sync = brm5SyncWukongCloneReserve(targetPlayer);
    clonesReturned = sync.returned;
  }

  if (typeof onDamageCallback === 'function' && appliedToTarget > 0) {
    onDamageCallback({ targetPlayer, targetFighter, damage: appliedToTarget, source });
  }

  return { appliedToTarget, redirectedTotal, patroclusTriggered, clonesReturned };
}

// ----------------------------------------------------------------------------
// 4. ATAQUES BÔNUS EM CADEIA (COMPARTILHADO PELOS 4 HERÓIS)
// ----------------------------------------------------------------------------
function brm5GetBonusAttackSpec(card, combatCtx = {}) {
  if (!card || !card.bonusAttack) return null;
  const spec = card.bonusAttack;
  if (spec.requiresOpponentDefense && !combatCtx.opponentPlayedDefense) {
    return null;
  }
  if (spec.copyOpponentPrintedVal) {
    // FAQ Oficial: Bloody Reprise acontece MESMO se o oponente não jogou defesa (com valor 0;
    // se Maria estiver em Terreno Elevado +1, esse ataque bônus vale 1!).
    const val = combatCtx.opponentPlayedDefense ? Number(combatCtx.opponentPrintedVal || 0) : 0;
    return {
      name: spec.name,
      titlePt: spec.titlePt,
      type: 'ATAQUE',
      val,
      boost: 0,
      isBonusAttack: true,
      sourceCardName: card.name
    };
  }
  return {
    name: spec.name,
    titlePt: spec.titlePt,
    type: 'ATAQUE',
    val: Number(spec.val || 0),
    boost: 0,
    isBonusAttack: true,
    sourceCardName: card.name
  };
}

function brm5EnqueueBonusAttack(queue, bonusSpec, attackerFighterId, defenderFighterId) {
  if (!bonusSpec) return queue || [];
  const next = Array.isArray(queue) ? [...queue] : [];
  next.push({
    ...bonusSpec,
    attackerFighterId,
    defenderFighterId
  });
  return next;
}

/**
 * Resolve o próximo Ataque Bônus da fila do atacante, reavaliando as posições
 * atuais (Terreno Elevado +1) e passivas permanentes (Fúria de Aquiles +2).
 */
function brm5ResolveBonusAttack(ctx) {
  const { attackerPlayer, bonusSpec = null } = ctx;
  let spec = bonusSpec;
  if (!spec && attackerPlayer && Array.isArray(attackerPlayer.pendingBonusAttacks) && attackerPlayer.pendingBonusAttacks.length > 0) {
    spec = attackerPlayer.pendingBonusAttacks.shift();
  }
  if (!spec) return null;
  if (!ctx.attackerFighter || ctx.attackerFighter.hp <= 0 || !ctx.defenderFighter || ctx.defenderFighter.hp <= 0) {
    return null;
  }
  return brm5ResolveCombat({
    ...ctx,
    attackCard: spec
  });
}

// ----------------------------------------------------------------------------
// 5. RESOLUTOR UNIFICADO DE ESQUEMAS (TODAS AS 7 CARTAS DE ESQUEMA DO VOL. 2)
// ----------------------------------------------------------------------------
function brm5ResolveScheme(card, ctx) {
  if (!card || card.type !== 'ESQUEMA') return { resolved: false, reason: 'not_scheme' };
  const {
    playerState,
    heroFighter,
    sidekicks = [],
    opponentState,
    opponentHero,
    opponentAllies = [],
    targetFighter,
    arena,
    choices = {},
    onDamageCallback = null,
    rng = Math.random
  } = ctx;

  switch (card.name) {
    case 'Spear Throw': {
      // Aquiles: Cause 2 de dano a um lutador oponente na zona de Aquiles.
      if (!targetFighter || targetFighter.hp <= 0) return { resolved: false, reason: 'no_target' };
      if (!brm5ShareZone(arena, heroFighter.pos, targetFighter.pos)) {
        return { resolved: false, reason: 'target_not_in_zone' };
      }
      const dmgRes = brm5ApplyDamageToFighter({
        targetPlayer: opponentState,
        targetFighter,
        targetAllies: opponentAllies,
        damage: 2,
        arena,
        allocation: choices.yennengaDamageAllocation || null,
        source: 'scheme:Spear Throw',
        onDamageCallback,
        rng
      });
      return {
        resolved: true,
        card: card.name,
        damageDealt: 2,
        appliedToTarget: dmgRes.appliedToTarget,
        redirectedTotal: dmgRes.redirectedTotal,
        targetHpAfter: targetFighter.hp
      };
    }

    case 'Closer Than She Appears': {
      // Maria Sangrenta: Mova Maria até 1 espaço. Compre 1 carta. Ganhe 1 ação.
      let movedTo = heroFighter.pos;
      if (choices.moveTo != null && choices.moveTo !== heroFighter.pos) {
        if (brm5IsAdjacent(arena, heroFighter.pos, choices.moveTo)) {
          heroFighter.pos = choices.moveTo;
          movedTo = choices.moveTo;
        }
      }
      const drawRes = brm5DrawCards(playerState, 1);
      playerState.actionsLeft = (playerState.actionsLeft || 0) + 1;
      return { resolved: true, card: card.name, movedTo, drawn: drawRes.drawn.length, fatigueDamage: drawRes.fatigueDamage, actionsGained: 1 };
    }

    case 'Stolen Memories': {
      // Maria Sangrenta: Olhe mão oponente, escolha 1 carta. Oponente descarta ou herói dele sofre dano = BOOST dela.
      const idx = Number.isInteger(choices.chosenCardIndex) ? choices.chosenCardIndex : 0;
      const chosen = opponentState?.hand?.[idx];
      if (!chosen) return { resolved: true, card: card.name, opponentHandEmpty: true, damageDealt: 0 };
      if (choices.opponentDiscards) {
        brm5DiscardAtIndex(opponentState, idx);
        return { resolved: true, card: card.name, opponentDiscarded: chosen.name, discardedCard: chosen, damageDealt: 0 };
      }
      const dmg = Number(chosen.boost || 0);
      const dmgRes = brm5ApplyDamageToFighter({
        targetPlayer: opponentState,
        targetFighter: opponentHero,
        targetAllies: opponentAllies,
        damage: dmg,
        arena,
        allocation: choices.yennengaDamageAllocation || null,
        source: 'scheme:Stolen Memories',
        onDamageCallback,
        rng
      });
      return {
        resolved: true,
        card: card.name,
        opponentDiscarded: null,
        damageDealt: dmg,
        appliedToTarget: dmgRes.appliedToTarget,
        redirectedTotal: dmgRes.redirectedTotal,
        opponentHpAfter: opponentHero.hp
      };
    }

    case 'Fiery Eyes That See': {
      // Sun Wukong: Olhe mão oponente, escolha 1 carta -> fundo do baralho dele. Cada jogador compra 1 carta.
      const idx = Number.isInteger(choices.chosenCardIndex) ? choices.chosenCardIndex : 0;
      let movedCard = null;
      if (opponentState?.hand?.[idx]) {
        [movedCard] = opponentState.hand.splice(idx, 1);
        // Fundo do baralho = índice 0 (pois deck.pop() compra do topo!)
        opponentState.deck.unshift(movedCard);
      }
      const myDraw = brm5DrawCards(playerState, 1);
      const oppDraw = brm5DrawCards(opponentState, 1);
      return {
        resolved: true,
        card: card.name,
        putBottomCard: movedCard ? movedCard.name : null,
        myDrawn: myDraw.drawn.length,
        oppDrawn: oppDraw.drawn.length
      };
    }

    case 'Phoenix Form': {
      // Sun Wukong: Recupera 1 PV para cada Clone vivo no tabuleiro.
      const res = brm5ResolvePhoenixFormHeal(heroFighter, sidekicks);
      return { resolved: true, card: card.name, ...res };
    }

    case 'Master of the Hunt': {
      // Yennenga: Ganhe 2 ações.
      playerState.actionsLeft = (playerState.actionsLeft || 0) + 2;
      return { resolved: true, card: card.name, actionsGained: 2, actionsLeft: playerState.actionsLeft };
    }

    case 'One With the Land': {
      // Yennenga: Mova cada lutador aliado até 2 espaços. Cada um recupera 1 PV. Compre 1 carta.
      const allies = [heroFighter, ...sidekicks].filter((f) => f && f.hp > 0);
      const moveMap = choices.allyMoves || {};
      let totalHealed = 0;
      for (const ally of allies) {
        if (moveMap[ally.id] != null && brm5GetDistance(arena, ally.pos, moveMap[ally.id]) <= 2) {
          ally.pos = moveMap[ally.id];
        }
        totalHealed += brm5HealFighter(ally, 1);
      }
      const drawRes = brm5DrawCards(playerState, 1);
      return { resolved: true, card: card.name, totalHealed, drawn: drawRes.drawn.length };
    }

    default:
      return { resolved: false, reason: `unknown_scheme:${card.name}` };
  }
}

// ----------------------------------------------------------------------------
// 6. RESOLUTOR UNIFICADO DE COMBATE BETA 5.0 (COBRE TODAS AS 42 CARTAS DE COMBATE)
// Ordem oficial Unmatched:
//   1) INSTANTÂNEO (Defensor primeiro, depois Atacante; Finta cancela efeitos canceláveis)
//   2) DURANTE O COMBATE (Defensor primeiro, depois Atacante; + Bônus de Terreno Elevado e Aquiles)
//   3) DANO DE COMBATE (inclui Bewilderment, Golden Chain Mail, Divisão de Yennenga, Queda de Pátroclo)
//   4) APÓS O COMBATE (Defensor primeiro, depois Atacante + compra de Aquiles ao vencer)
//   5) ATAQUE BÔNUS EM CADEIA (se atacante e defensor ainda estiverem vivos)
// ----------------------------------------------------------------------------
function brm5ResolveCombat(ctx) {
  const {
    arena,
    attackerPlayer,
    defenderPlayer,
    attackCard,
    defenseCard = null,
    attackerAllies = [],
    defenderAllies = [],
    occupiedNodes = new Set(),
    choices = {},
    rng = Math.random
  } = ctx;

  let attacker = ctx.attackerFighter;
  let defender = ctx.defenderFighter;

  const log = [];
  let atkCanceled = false;
  let defCanceled = false;
  let ignoreDefValue = false;
  let preventAllCombatDamage = false;
  let reflectCombatDamage = false;

  // --- 1. INSTANTÂNEO (Defensor -> Atacante) ---
  const defIsFeint = Boolean(defenseCard && defenseCard.isFeint);
  const atkIsFeint = Boolean(attackCard && attackCard.isFeint);

  // Finta do defensor cancela efeitos do atacante (exceto cartas incanceláveis como Ox Form)
  if (defIsFeint && !attackCard?.uncancellable) {
    atkCanceled = true;
    log.push('DEF_FEINT_CANCELED_ATK');
  }
  // Finta do atacante cancela efeitos do defensor (se a própria Finta não foi cancelada)
  if (atkIsFeint && !atkCanceled && defenseCard && !defenseCard.uncancellable) {
    defCanceled = true;
    log.push('ATK_FEINT_CANCELED_DEF');
  }

  // Efeitos Instantâneos do Defensor
  if (defenseCard && !defCanceled) {
    if (defenseCard.name === "Under Achilles' Helm" && choices.useAchillesHelmSwap) {
      const patroclus = defenderAllies.find((f) => f && f.isSidekick && f.hp > 0);
      const swapRes = brm5ResolveUnderAchillesHelm(defender, patroclus);
      if (swapRes.swapped) {
        defender = swapRes.newDefender;
        log.push('UNDER_ACHILLES_HELM_SWAPPED');
      }
    } else if (defenseCard.name === 'Shield Formation') {
      if (choices.attackerDiscardsForShield && attackerPlayer.hand.length > 0) {
        brm5DiscardAtIndex(attackerPlayer, choices.attackerShieldDiscardIndex || 0);
        log.push('SHIELD_FORMATION_ATK_DISCARDED');
      } else if (choices.shieldRevivePos != null) {
        const archers = defenderAllies.filter((f) => f && f.isSidekick);
        const rev = brm5ReviveArcherInZone(archers, defender.pos, choices.shieldRevivePos, arena, occupiedNodes);
        if (rev.revived) log.push('SHIELD_FORMATION_ARCHER_REVIVED');
      }
    }
  }

  // Efeitos Instantâneos do Atacante
  if (attackCard && !atkCanceled) {
    if (attackCard.name === 'Taunting Laughter') {
      if (choices.defenderDiscardsForTaunt && defenderPlayer.hand.length > 0) {
        brm5DiscardAtIndex(defenderPlayer, choices.defenderTauntDiscardIndex || 0);
        log.push('TAUNTING_LAUGHTER_DEF_DISCARDED');
      } else {
        ignoreDefValue = true;
        log.push('TAUNTING_LAUGHTER_IGNORED_DEF_VAL');
      }
    } else if (attackCard.name === 'Surprise Volley') {
      const archers = attackerAllies.filter((f) => f && f.isSidekick);
      if (choices.surpriseVolleyRevivePos != null) {
        const rev = brm5ReviveArcherInZone(archers, defender.pos, choices.surpriseVolleyRevivePos, arena, occupiedNodes);
        if (rev.revived) {
          attacker = rev.archer;
          log.push('SURPRISE_VOLLEY_ARCHER_REVIVED');
        } else {
          attackerPlayer.actionsLeft = (attackerPlayer.actionsLeft || 0) + 1;
          log.push('SURPRISE_VOLLEY_GAINED_ACTION');
        }
      } else {
        attackerPlayer.actionsLeft = (attackerPlayer.actionsLeft || 0) + 1;
        log.push('SURPRISE_VOLLEY_GAINED_ACTION');
      }
    }
  }

  // --- 2. DURANTE O COMBATE (Cálculo de Valores) ---
  let atkVal = Number(attackCard?.val || 0);
  let defVal = defenseCard ? Number(defenseCard.val || 0) : 0;

  // Durante (Defensor)
  if (defenseCard && !defCanceled) {
    switch (defenseCard.name) {
      case 'Mirror Image':
        defVal = Number(attackCard?.val || 0);
        break;
      case 'Broken Glass':
        defVal = brm5EvalBloodyMaryCardValue(defenseCard, { brokenGlassDelta: choices.defBrokenGlassDelta });
        break;
      case 'Tortoise Form':
        // Oponente (atacante) pode reforçar o ataque dele!
        if (choices.attackerBoostForTortoise && attackerPlayer.hand.length > 0) {
          const boostCard = brm5DiscardAtIndex(attackerPlayer, choices.attackerTortoiseBoostIndex || 0);
          if (boostCard) {
            atkVal += Number(boostCard.boost || 0);
            log.push(`TORTOISE_OPP_BOOSTED:+${boostCard.boost}`);
          }
        }
        break;
      case 'Golden Chain Mail':
        reflectCombatDamage = true;
        break;
      case 'Bewilderment':
        preventAllCombatDamage = true;
        break;
      case 'Jaws of the Beast':
        defVal = brm5EvalYennengaCardValue(defenseCard, { arena, defenderPos: attacker.pos });
        break;
      case 'Divide and Conquer': {
        const yenHero = defenderAllies.find((f) => f && !f.isSidekick) || defender;
        defVal = brm5EvalYennengaCardValue(defenseCard, { arena, fighterPos: defender.pos, yennengaPos: yenHero.pos });
        break;
      }
      case 'Momentous Shift':
        defVal = brm5EvalYennengaCardValue(defenseCard, { movedFromTurnStartSpace: Boolean(choices.defMovedThisTurn) });
        break;
      default:
        break;
    }
  }

  // Durante (Atacante)
  if (attackCard && !atkCanceled) {
    switch (attackCard.name) {
      case 'The Day of Your Doom': {
        const doom = brm5ResolveTheDayOfYourDoom(attacker, Boolean(choices.useDoomSelfDamage));
        atkVal = doom.attackValue;
        if (doom.patroclusDefeated) {
          brm5OnPatroclusDefeated(attackerPlayer, rng);
          log.push('PATROCLUS_FELL_DURING_DOOM');
        }
        break;
      }
      case 'Speak Three Times':
        atkVal = brm5EvalBloodyMaryCardValue(attackCard, { isThirdAction: brm5IsThirdAction(attackerPlayer) });
        break;
      case 'Out of the Mirror': {
        const disc = brm5DiscardRandom(defenderPlayer, 1, rng);
        if (disc[0]) {
          atkVal += Number(disc[0].boost || 0);
          log.push(`OUT_OF_THE_MIRROR_BOOST:+${disc[0].boost}`);
        }
        break;
      }
      case 'Ghostly Touch':
        if (choices.boostGhostlyTouch && attackerPlayer.hand.length > 0) {
          const bCard = brm5DiscardAtIndex(attackerPlayer, choices.ghostlyBoostIndex || 0);
          if (bCard) {
            atkVal += Number(bCard.boost || 0);
            log.push(`GHOSTLY_TOUCH_BOOST:+${bCard.boost}`);
          }
        }
        break;
      case 'Jump Scare':
        atkVal = brm5EvalBloodyMaryCardValue(attackCard, {
          arena,
          turnStartPos: attackerPlayer.turnStartPos,
          currentPos: attacker.pos
        });
        break;
      case 'Broken Glass':
        atkVal = brm5EvalBloodyMaryCardValue(attackCard, { brokenGlassDelta: choices.atkBrokenGlassDelta });
        break;
      case 'Ox Form':
        // Oponente (defensor) pode reforçar a defesa dele se jogou uma carta!
        if (defenseCard && choices.defenderBoostForOx && defenderPlayer.hand.length > 0) {
          const bCard = brm5DiscardAtIndex(defenderPlayer, choices.defenderOxBoostIndex || 0);
          if (bCard) {
            defVal += Number(bCard.boost || 0);
            log.push(`OX_FORM_OPP_BOOSTED:+${bCard.boost}`);
          }
        }
        break;
      case 'Infinite Strikes':
        atkVal = brm5GetInfiniteStrikesValue(attacker.id, defender.pos, attackerAllies, arena);
        break;
      case 'Jaws of the Beast':
        atkVal = brm5EvalYennengaCardValue(attackCard, { arena, defenderPos: defender.pos });
        break;
      case 'Divide and Conquer': {
        const yenHero = attackerAllies.find((f) => f && !f.isSidekick) || attacker;
        atkVal = brm5EvalYennengaCardValue(attackCard, { arena, fighterPos: attacker.pos, yennengaPos: yenHero.pos });
        break;
      }
      case 'Momentous Shift':
        atkVal = brm5EvalYennengaCardValue(attackCard, { movedFromTurnStartSpace: Boolean(choices.atkMovedThisTurn) });
        break;
      default:
        break;
    }
  }

  // Bônus incanceláveis (Passiva de Aquiles +2 ATK e Terreno Elevado +1 ATK)
  const achillesBonus = brm5GetAchillesAttackBonus(attackerPlayer, attacker);
  const highGroundBonus = brm5GetHighGroundBonus(arena, attacker.pos, defender.pos);
  atkVal += achillesBonus + highGroundBonus;
  if (achillesBonus > 0) log.push(`ACHILLES_FURY:+${achillesBonus}`);
  if (highGroundBonus > 0) log.push(`HIGH_GROUND:+${highGroundBonus}`);

  const effectiveDefVal = ignoreDefValue ? 0 : defVal;

  // --- 3. RESOLUÇÃO DO DANO DE COMBATE ---
  let rawDamage = Math.max(0, atkVal - effectiveDefVal);
  if (preventAllCombatDamage) rawDamage = 0;

  let combatDamageToDefender = rawDamage;
  let combatDamageToAttacker = 0;

  if (reflectCombatDamage && rawDamage > 0) {
    const reflected = brm5ResolveGoldenChainMail(rawDamage);
    combatDamageToDefender = reflected.damageToDefender;
    combatDamageToAttacker = reflected.reflectedDamageToAttacker;
    log.push(`GOLDEN_CHAIN_MAIL_REFLECTED:${combatDamageToAttacker}`);
  }

  // Aplica dano ao defensor (passando pelo pipeline unificado: Yennenga, Pátroclo, Clones, callbacks)
  if (combatDamageToDefender > 0) {
    const defDmg = brm5ApplyDamageToFighter({
      targetPlayer: defenderPlayer,
      targetFighter: defender,
      targetAllies: defenderAllies,
      damage: combatDamageToDefender,
      arena,
      allocation: choices.yennengaDamageAllocation || null,
      source: 'combat',
      onDamageCallback: ctx.onDamageCallback || null,
      rng
    });
    if (defDmg.redirectedTotal > 0) log.push(`YENNENGA_REDIRECTED:${defDmg.redirectedTotal}`);
    if (defDmg.patroclusTriggered) log.push('PATROCLUS_FELL_IN_COMBAT');
    if (defDmg.clonesReturned > 0) log.push(`WUKONG_CLONES_RETURNED:${defDmg.clonesReturned}`);
  }

  if (combatDamageToAttacker > 0) {
    const atkDmg = brm5ApplyDamageToFighter({
      targetPlayer: attackerPlayer,
      targetFighter: attacker,
      targetAllies: attackerAllies,
      damage: combatDamageToAttacker,
      arena,
      allocation: choices.attackerYennengaDamageAllocation || null,
      source: 'combat_reflected',
      onDamageCallback: ctx.onDamageCallback || null,
      rng
    });
    if (atkDmg.redirectedTotal > 0) log.push(`ATK_YENNENGA_REDIRECTED:${atkDmg.redirectedTotal}`);
    if (atkDmg.patroclusTriggered) log.push('ATK_PATROCLUS_FELL_REFLECTED');
    if (atkDmg.clonesReturned > 0) log.push(`ATK_WUKONG_CLONES_RETURNED:${atkDmg.clonesReturned}`);
  }

  // Vitória no combate (regra oficial Unmatched: atacante vence se causou >= 1 de dano de combate; senão defensor vence)
  const attackerWon = combatDamageToDefender > 0;
  const defenderWon = !attackerWon;

  // --- 4. APÓS O COMBATE (Defensor -> Atacante) ---
  const afterEffects = { def: [], atk: [] };

  const runAfter = (side, card, isCanceled, myPlayer, oppPlayer, myFighter, oppFighter, myAllies, oppAllies, won, myVal, oppVal) => {
    if (!card || isCanceled) return;
    const bag = afterEffects[side];
    switch (card.name) {
      case 'Brothers in Arms': {
        const patroclusAlive = myAllies.some((f) => f && f.isSidekick && f.hp > 0);
        if (patroclusAlive) {
          myPlayer.actionsLeft = (myPlayer.actionsLeft || 0) + 1;
          bag.push('BROTHERS_IN_ARMS:+1_ACTION');
        }
        break;
      }
      case 'Battle Frenzy':
        brm5ApplyDamageToFighter({
          targetPlayer: myPlayer,
          targetFighter: myFighter,
          targetAllies: myAllies,
          damage: 2,
          arena,
          source: 'after:Battle Frenzy',
          onDamageCallback: ctx.onDamageCallback || null,
          rng
        });
        brm5ApplyDamageToFighter({
          targetPlayer: oppPlayer,
          targetFighter: oppFighter,
          targetAllies: oppAllies,
          damage: 2,
          arena,
          allocation: choices[`${side}AfterOppYennengaAllocation`] || null,
          source: 'after:Battle Frenzy',
          onDamageCallback: ctx.onDamageCallback || null,
          rng
        });
        bag.push('BATTLE_FRENZY:2_BOTH');
        break;
      case "Achilles' Heel":
        if (!won) {
          oppPlayer.actionsLeft = (oppPlayer.actionsLeft || 0) + 1;
          bag.push('ACHILLES_HEEL:OPP_+1_ACTION');
        }
        break;
      case 'Blessed by Hermes':
        bag.push('BLESSED_BY_HERMES:MOVE_ALL_3_THROUGH');
        break;
      case 'Battle Hardened': {
        const idx = choices[`${side}BattleHardenedIndex`];
        if (Number.isInteger(idx)) {
          const recovered = brm5ResolveBattleHardened(myPlayer, idx);
          if (recovered) bag.push(`BATTLE_HARDENED:${recovered.name}`);
        }
        break;
      }
      case 'Wily Fighting': {
        let hits = 0;
        for (const enemy of [...oppAllies]) {
          if (enemy && enemy.hp > 0 && brm5IsAdjacent(arena, myFighter.pos, enemy.pos)) {
            brm5ApplyDamageToFighter({
              targetPlayer: oppPlayer,
              targetFighter: enemy,
              targetAllies: oppAllies,
              damage: 1,
              arena,
              allocation: !enemy.isSidekick ? choices[`${side}WilyYennengaAllocation`] || null : null,
              source: 'after:Wily Fighting',
              onDamageCallback: ctx.onDamageCallback || null,
              rng
            });
            hits += 1;
          }
        }
        bag.push(`WILY_FIGHTING:${hits}_HITS`);
        break;
      }
      case 'Skirmish':
        if (won) bag.push('SKIRMISH:MOVE_2');
        break;
      case 'Out of the Mirror':
        if (brm5IsThirdAction(myPlayer)) {
          brm5DrawCards(myPlayer, 1);
          bag.push('OUT_OF_THE_MIRROR:DRAW_1');
        }
        break;
      case 'Ghostly Touch':
        if (brm5IsThirdAction(myPlayer)) {
          const healed = brm5HealFighter(myFighter, 3);
          bag.push(`GHOSTLY_TOUCH:HEAL_${healed}`);
        }
        break;
      case 'Infinity Mirror':
        bag.push('INFINITY_MIRROR:MOVE_4');
        break;
      case 'Broken Glass': {
        const bg = brm5ResolveBrokenGlassAfterCombat(myVal, oppVal);
        if (bg.triggered) {
          brm5DrawCards(myPlayer, 1);
          brm5ApplyDamageToFighter({
            targetPlayer: oppPlayer,
            targetFighter: oppFighter,
            targetAllies: oppAllies,
            damage: 2,
            arena,
            allocation: choices[`${side}BrokenGlassYennengaAllocation`] || null,
            source: 'after:Broken Glass',
            onDamageCallback: ctx.onDamageCallback || null,
            rng
          });
          bag.push('BROKEN_GLASS:DRAW_1_DMG_2');
        }
        break;
      }
      case 'Trick of the Light': {
        const dest = choices[`${side}TrickOfLightPos`];
        if (dest != null && brm5IsAdjacent(arena, oppFighter.pos, dest) && !occupiedNodes.has(dest)) {
          myFighter.pos = dest;
          bag.push(`TRICK_OF_THE_LIGHT:MOVED_${dest}`);
        }
        break;
      }
      case 'Evade':
        brm5DrawCards(myPlayer, 1);
        bag.push('EVADE:DRAW_1');
        break;
      case 'Infinite Strikes':
        myPlayer.actionsLeft = (myPlayer.actionsLeft || 0) + 1;
        bag.push('INFINITE_STRIKES:+1_ACTION');
        break;
      case 'Bewilderment': {
        const dest = choices[`${side}BewildermentPos`];
        if (dest != null && !occupiedNodes.has(dest)) {
          myFighter.pos = dest;
          bag.push(`BEWILDERMENT:TELEPORT_${dest}`);
        }
        break;
      }
      case 'Sly Monkey': {
        const dest = choices[`${side}SlyMonkeyPos`];
        if (dest != null) {
          const sly = brm5ResolveSlyMonkey(myPlayer, myFighter, dest, arena, occupiedNodes);
          if (sly.triggered) bag.push(`SLY_MONKEY:CLONE_AT_${sly.clone ? sly.clone.pos : 'NONE'}`);
        }
        break;
      }
      case '72 Transformations': {
        const idx = choices[`${side}72TransIndex`];
        if (Number.isInteger(idx)) {
          const formCard = brm5Resolve72Transformations(myPlayer, idx);
          if (formCard) bag.push(`72_TRANSFORMATIONS:${formCard.name}`);
        }
        break;
      }
      case 'Pin the Prey': {
        const moveDest = choices[`${side}PinThePreyPos`];
        if (moveDest != null && brm5GetDistance(arena, oppFighter.pos, moveDest) <= 4) {
          oppFighter.pos = moveDest;
        }
        if (oppPlayer.hand.length > 0) {
          brm5DiscardAtIndex(oppPlayer, choices[`${side}PinThePreyDiscardIndex`] || 0);
        }
        bag.push('PIN_THE_PREY:MOVED_AND_DISCARDED');
        break;
      }
      case 'Stallion Charge': {
        const path = choices[`${side}StallionPath`] || [];
        if (path.length > 0) {
          const scRes = brm5ValidateAndResolveStallionCharge({
            yennengaFighter: myFighter,
            pathNodeIds: path,
            opposingFighters: oppAllies,
            allOccupiedNodes: occupiedNodes,
            arena,
            opponentPlayer: oppPlayer,
            opponentAllies: oppAllies,
            allocationForOpponentYennenga: choices[`${side}StallionYennengaAllocation`] || null,
            onDamageCallback: ctx.onDamageCallback || null,
            rng
          });
          if (scRes.valid) {
            bag.push(`STALLION_CHARGE:${scRes.hitsCount}_HITS`);
          } else {
            bag.push(`STALLION_CHARGE_INVALID:${scRes.reason}`);
          }
        }
        break;
      }
      case 'Point Blank': {
        const yenHero = myAllies.find((f) => f && !f.isSidekick) || myFighter;
        if (brm5IsAdjacent(arena, yenHero.pos, oppFighter.pos)) {
          brm5ApplyDamageToFighter({
            targetPlayer: oppPlayer,
            targetFighter: oppFighter,
            targetAllies: oppAllies,
            damage: 2,
            arena,
            allocation: choices[`${side}PointBlankYennengaAllocation`] || null,
            source: 'after:Point Blank',
            onDamageCallback: ctx.onDamageCallback || null,
            rng
          });
          bag.push('POINT_BLANK:2_DMG');
        }
        break;
      }
      default:
        break;
    }
  };

  runAfter('def', defenseCard, defCanceled, defenderPlayer, attackerPlayer, defender, attacker, defenderAllies, attackerAllies, defenderWon, effectiveDefVal, atkVal);
  runAfter('atk', attackCard, atkCanceled, attackerPlayer, defenderPlayer, attacker, defender, attackerAllies, defenderAllies, attackerWon, atkVal, effectiveDefVal);

  // Passiva de Aquiles ao vencer combate (após queda de Pátroclo)
  if (attackerWon && brm5OnAchillesCombatWin(attackerPlayer, attacker).draw === 1) {
    brm5DrawCards(attackerPlayer, 1);
    log.push('ACHILLES_WIN_DRAW_1');
  }
  if (defenderWon && brm5OnAchillesCombatWin(defenderPlayer, defender).draw === 1) {
    brm5DrawCards(defenderPlayer, 1);
    log.push('ACHILLES_WIN_DRAW_1');
  }

  // --- 5. ATAQUE BÔNUS EM CADEIA ---
  let bonusAttack = null;
  if (!atkCanceled && attackCard?.bonusAttack && attacker.hp > 0 && defender.hp > 0) {
    bonusAttack = brm5GetBonusAttackSpec(attackCard, {
      opponentPlayedDefense: Boolean(defenseCard),
      opponentPrintedVal: defenseCard ? defenseCard.val : 0
    });
    if (bonusAttack) {
      attackerPlayer.pendingBonusAttacks = brm5EnqueueBonusAttack(
        attackerPlayer.pendingBonusAttacks,
        bonusAttack,
        attacker.id,
        defender.id
      );
      log.push(`BONUS_ATTACK_QUEUED:${bonusAttack.name}(${bonusAttack.val})`);
    }
  }

  return {
    atkVal,
    defVal: effectiveDefVal,
    achillesBonus,
    highGroundBonus,
    combatDamageToDefender,
    combatDamageToAttacker,
    attackerWon,
    defenderWon,
    finalAttackerId: attacker.id,
    finalDefenderId: defender.id,
    atkCanceled,
    defCanceled,
    bonusAttack,
    afterEffects,
    log
  };
}

// ----------------------------------------------------------------------------
// 7. REGISTRO EXPLÍCITO DAS 49 CARTAS ÚNICAS (AUDITORIA 100%)
// ----------------------------------------------------------------------------
const BETA5_SUPPORTED_CARD_KEYS = [
  // Aquiles (12)
  'aquiles:Brothers in Arms',
  'aquiles:Test for Weakness',
  'aquiles:The Day of Your Doom',
  'aquiles:Battle Frenzy',
  "aquiles:Achilles' Heel",
  "aquiles:Under Achilles' Helm",
  'aquiles:Blessed by Hermes',
  'aquiles:Battle Hardened',
  'aquiles:Wily Fighting',
  'aquiles:Skirmish',
  'aquiles:Feint',
  'aquiles:Spear Throw',
  // Maria Sangrenta (13)
  'maria_sangrenta:Bloody Requiem',
  'maria_sangrenta:Speak Three Times',
  'maria_sangrenta:Out of the Mirror',
  'maria_sangrenta:Ghostly Touch',
  'maria_sangrenta:Jump Scare',
  'maria_sangrenta:Mirror Image',
  'maria_sangrenta:Infinity Mirror',
  'maria_sangrenta:Broken Glass',
  'maria_sangrenta:Trick of the Light',
  'maria_sangrenta:Evade',
  'maria_sangrenta:Feint',
  'maria_sangrenta:Closer Than She Appears',
  'maria_sangrenta:Stolen Memories',
  // Sun Wukong (12)
  'sun_wukong:Ox Form',
  'sun_wukong:Taunting Laughter',
  'sun_wukong:Infinite Strikes',
  'sun_wukong:Ruyi Jingu Bang',
  'sun_wukong:Tortoise Form',
  'sun_wukong:Golden Chain Mail',
  'sun_wukong:Bewilderment',
  'sun_wukong:Sly Monkey',
  'sun_wukong:72 Transformations',
  'sun_wukong:Wily Fighting',
  'sun_wukong:Fiery Eyes That See',
  'sun_wukong:Phoenix Form',
  // Yennenga (12)
  'yennenga:Rain of Arrows',
  'yennenga:Surprise Volley',
  'yennenga:Pin the Prey',
  'yennenga:Shield Formation',
  'yennenga:Stallion Charge',
  'yennenga:Jaws of the Beast',
  'yennenga:Point Blank',
  'yennenga:Divide and Conquer',
  'yennenga:Momentous Shift',
  'yennenga:Skirmish',
  'yennenga:Master of the Hunt',
  'yennenga:One With the Land'
];

const BETA5_INTEGRATION_PLAN = {
  dadosJs: [
    'Mesclar BETA5_HABILIDADES_ARTS em HABILIDADES_ARTS',
    'Mesclar BETA5_HEROES_DATA em HEROES_DATA (12 -> 16 heróis)',
    'Mesclar arenas calibradas de BETA5_ARENAS_DATA em ARENAS_DATA'
  ],
  engineJs: [
    'Conectar brm5ResolveCombat / brm5ResolveScheme e a fila pendingBonusAttacks',
    'Aplicar brm5GetHighGroundBonus (pós-Finta, incancelável)',
    'Ligar hooks de início de turno (Maria Sangrenta 3 cartas, Sun Wukong Clone)',
    'Ligar interceptador de dano (Yennenga) e queda de Pátroclo (Aquiles)'
  ],
  graficosJs: [
    'Carregar beta5/ui_hud_beta5.css + renderizar brm5BuildHighGroundSvg(arena)',
    'Exibir brm5GetHeroHudBadges(playerState, arena) no HUD dos jogadores'
  ],
  onlineServer: [
    'Acoplar brm5GetControllingSeat, brm5AutoResolveTimeout e op putBottomDeck no server.js',
    'Usar brm5SerializePlayerState / brm5HydratePlayerState em online_multiplayer.js e partidas.js'
  ]
};

const _BRM5_REGRAS_API = {
  brm5GetNode,
  brm5GetNodeZones,
  brm5ShareZone,
  brm5IsAdjacent,
  brm5GetAdjacentNodes,
  brm5GetDistance,
  brm5DrawCards,
  brm5DiscardRandom,
  brm5DiscardAtIndex,
  brm5HealFighter,
  brm5GetHighGroundBonus,
  brm5CreateHeroRuntimeState,
  brm5OnPatroclusDefeated,
  brm5GetAchillesAttackBonus,
  brm5OnAchillesCombatWin,
  brm5ResolveUnderAchillesHelm,
  brm5ResolveTheDayOfYourDoom,
  brm5ResolveBattleHardened,
  brm5OnBloodyMaryTurnStart,
  brm5RegisterActionTaken,
  brm5IsThirdAction,
  brm5EvalBloodyMaryCardValue,
  brm5ResolveBrokenGlassAfterCombat,
  brm5SyncWukongCloneReserve,
  brm5AllocateCloneToken,
  brm5GetValidCloneSummonSpaces,
  brm5CanSummonCloneAtTurnStart,
  brm5SummonCloneAtTurnStart,
  brm5ResolveSlyMonkey,
  brm5GetInfiniteStrikesValue,
  brm5ResolvePhoenixFormHeal,
  brm5Get72TransformationsTargets,
  brm5Resolve72Transformations,
  brm5ResolveGoldenChainMail,
  brm5GetEligibleYennengaArchers,
  brm5DistributeYennengaDamage,
  brm5ReviveArcherInZone,
  brm5EvalYennengaCardValue,
  brm5CountStallionChargeHits,
  brm5ValidateAndResolveStallionCharge,
  brm5ApplyDamageToFighter,
  brm5GetBonusAttackSpec,
  brm5EnqueueBonusAttack,
  brm5ResolveBonusAttack,
  brm5ResolveScheme,
  brm5ResolveCombat,
  BETA5_SUPPORTED_CARD_KEYS,
  BETA5_INTEGRATION_PLAN
};
if (typeof globalThis !== 'undefined') globalThis.BRM5_REGRAS = _BRM5_REGRAS_API;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = _BRM5_REGRAS_API;
}
