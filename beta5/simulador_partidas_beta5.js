'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — SIMULADOR DE PARTIDAS COMPLETAS BOT × BOT (STRESS TEST)
// Execução: node beta5/simulador_partidas_beta5.js
// Roda 36 partidas completas (6 confrontos × 6 jogos alternando quem inicia)
// em Jardins Suspensos validando invariantes rigorosas a cada ação!
// ============================================================================
const assert = require('node:assert/strict');
const { BETA5_HEROES_DATA, BETA5_ARENAS_DATA } = require('./dados_beta5.js');
const R = require('./regras_beta5.js');
const AI = require('./ia_beta5.js');

const arena = BETA5_ARENAS_DATA.jardins_suspensos;
const heroById = Object.fromEntries(BETA5_HEROES_DATA.map((h) => [h.id, h]));

// Gerador pseudo-aleatório determinístico (Mulberry32) para reprodutibilidade 100%
function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function expandDeck(heroDef, rng) {
  const deck = [];
  for (const c of heroDef.cards) {
    for (let i = 0; i < c.count; i++) deck.push({ ...c });
  }
  return shuffle(deck, rng);
}

function canFighterPlayCard(fighter, card) {
  if (!fighter || fighter.hp <= 0 || !card) return false;
  if (card.who === 'ANY') return true;
  if (card.who === 'HERO') return !fighter.isSidekick;
  if (card.who === 'SIDEKICK') return Boolean(fighter.isSidekick);
  return false;
}

function canAttackTarget(attacker, target) {
  if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return false;
  if (attacker.range >= 2) {
    return R.brm5ShareZone(arena, attacker.pos, target.pos) || R.brm5IsAdjacent(arena, attacker.pos, target.pos);
  }
  return R.brm5IsAdjacent(arena, attacker.pos, target.pos);
}

function getOccupiedSet(p1, p2) {
  const s = new Set();
  for (const p of [p1, p2]) {
    if (p.hero.hp > 0) s.add(p.hero.pos);
    for (const sk of p.sidekicks) {
      if (sk && sk.hp > 0) s.add(sk.pos);
    }
  }
  return s;
}

function createSimPlayer(heroId, startNode, rng) {
  const def = heroById[heroId];
  const state = {
    ...R.brm5CreateHeroRuntimeState(heroId),
    def,
    actionsLeft: 2,
    deck: expandDeck(def, rng),
    hand: [],
    discard: [],
    hero: {
      id: `${heroId}_hero`,
      name: def.name,
      isSidekick: false,
      hp: def.hp,
      maxHp: def.hp,
      move: def.move,
      range: def.range,
      pos: startNode
    },
    sidekicks: []
  };

  // Posiciona ajudantes iniciais na mesma zona (exceto Sun Wukong que começa com 0 Clones no mapa!)
  if (def.sidekick && !def.sidekick.startsOffBoard) {
    const zoneNodes = arena.nodes
      .map((n) => n.id)
      .filter((id) => id !== startNode && R.brm5ShareZone(arena, startNode, id));
    for (let i = 0; i < def.sidekick.count; i++) {
      state.sidekicks.push({
        id: `${heroId}_sk_${i + 1}`,
        name: `${def.sidekick.name} ${i + 1}`,
        isSidekick: true,
        hp: def.sidekick.hp,
        maxHp: def.sidekick.hp,
        move: def.move,
        range: def.sidekick.range,
        pos: zoneNodes[i]
      });
    }
  }

  // Compra 5 cartas iniciais
  R.brm5DrawCards(state, 5);
  return state;
}

function allAllies(p) {
  return [p.hero, ...p.sidekicks];
}

function assertInvariants(p1, p2, label) {
  for (const p of [p1, p2]) {
    const totalCards = p.hand.length + p.deck.length + p.discard.length;
    assert.equal(totalCards, 30, `[${label}] Conservação quebrada para ${p.heroId}: ${totalCards} !== 30`);
    assert.ok(p.hero.hp >= 0 && p.hero.hp <= p.hero.maxHp, `[${label}] HP inválido para ${p.heroId}: ${p.hero.hp}`);
    if (p.heroId === 'sun_wukong') {
      const aliveClones = p.sidekicks.filter((s) => s && s.hp > 0).length;
      assert.equal(
        aliveClones + p.clonesInReserve,
        3,
        `[${label}] Reserva de Clones quebrada: vivos=${aliveClones} + reserva=${p.clonesInReserve}`
      );
    }
  }
  // Sem sobreposição de lutadores vivos no mesmo nó
  const used = new Set();
  for (const p of [p1, p2]) {
    for (const f of allAllies(p)) {
      if (f && f.hp > 0) {
        assert.ok(!used.has(f.pos), `[${label}] Colisão de espaço no nó ${f.pos} (${f.id})`);
        used.add(f.pos);
      }
    }
  }
}

function moveFighterToward(fighter, targetPos, maxSteps, occupied, enemyIsMelee = true) {
  if (!fighter || fighter.hp <= 0 || maxSteps <= 0) return;
  occupied.delete(fighter.pos);
  // BFS de espaços alcançáveis dentro de maxSteps (sem parar em espaço ocupado)
  const distMap = new Map([[fighter.pos, 0]]);
  const q = [fighter.pos];
  while (q.length) {
    const cur = q.shift();
    const d = distMap.get(cur);
    if (d >= maxSteps) continue;
    for (const nxt of R.brm5GetAdjacentNodes(arena, cur)) {
      if (!distMap.has(nxt) && !occupied.has(nxt)) {
        distMap.set(nxt, d + 1);
        q.push(nxt);
      }
    }
  }
  let bestPos = fighter.pos;
  let bestScore = -Infinity;
  for (const pos of distMap.keys()) {
    let sc = 0;
    if (fighter.range >= 2) {
      sc = AI.brm5BotScoreRangedKitePosition(arena, pos, targetPos, enemyIsMelee);
    } else {
      const distToTarget = R.brm5GetDistance(arena, pos, targetPos);
      const hgScore = AI.brm5BotScorePositionHighGround(arena, pos, [targetPos]);
      sc = -distToTarget * 4 + hgScore;
    }
    if (sc > bestScore) {
      bestScore = sc;
      bestPos = pos;
    }
  }
  fighter.pos = bestPos;
  occupied.add(fighter.pos);
}

function drawWithFatigue(player, count, metrics) {
  const res = R.brm5DrawCards(player, count);
  if (res.fatigueDamage > 0 && player.hero.hp > 0) {
    const alloc =
      player.heroId === 'yennenga'
        ? AI.brm5BotAllocateYennengaDamage(player.hero, player.sidekicks, res.fatigueDamage, arena)
        : null;
    const dmgRes = R.brm5ApplyDamageToFighter({
      targetPlayer: player,
      targetFighter: player.hero,
      targetAllies: allAllies(player),
      damage: res.fatigueDamage,
      arena,
      allocation: alloc,
      source: 'fatigue'
    });
    metrics.fatigueTriggers += 1;
    if (dmgRes.redirectedTotal > 0) metrics.yennengaRedirectedDamage += dmgRes.redirectedTotal;
  }
}

function simulateMatch(heroA, heroB, seed) {
  const rng = createRng(seed);
  const p1 = createSimPlayer(heroA, arena.startNodes[0], rng);
  const p2 = createSimPlayer(heroB, arena.startNodes[1], rng);
  const players = [p1, p2];

  const metrics = {
    turns: 0,
    combats: 0,
    bonusAttacks: 0,
    highGroundAttacks: 0,
    maryPassiveTriggers: 0,
    maryThirdActions: 0,
    wukongClonesSummoned: 0,
    yennengaRedirectedDamage: 0,
    achillesFuryActivated: 0,
    fatigueTriggers: 0
  };

  assertInvariants(p1, p2, `start:${heroA}v${heroB}`);

  let activeIdx = 0;
  const MAX_TURNS = 120;

  while (p1.hero.hp > 0 && p2.hero.hp > 0 && metrics.turns < MAX_TURNS) {
    metrics.turns += 1;
    const cur = players[activeIdx];
    const opp = players[1 - activeIdx];
    cur.actionsLeft = 2;
    cur.actionsTakenThisTurn = 0;
    cur.turnStartPos = cur.hero.pos;

    // Passiva de início de turno: Maria Sangrenta (exatamente 3 cartas -> +1 ação)
    if (cur.heroId === 'maria_sangrenta') {
      const bm = R.brm5OnBloodyMaryTurnStart(cur, cur.hero.pos);
      if (bm.triggered) metrics.maryPassiveTriggers += 1;
    }

    // Passiva de início de turno: Sun Wukong (-1 PV -> invoca Clone)
    if (cur.heroId === 'sun_wukong') {
      const occ = getOccupiedSet(p1, p2);
      const decision = AI.brm5BotChooseCloneSummon(cur, cur.hero, opp.hero.pos, arena, occ);
      if (decision.shouldSummon) {
        const res = R.brm5SummonCloneAtTurnStart(cur, cur.hero, decision.targetPos, arena, occ);
        if (res.summoned) metrics.wukongClonesSummoned += 1;
      }
    }

    let actionGuard = 0;
    while (cur.actionsLeft > 0 && p1.hero.hp > 0 && p2.hero.hp > 0 && actionGuard < 8) {
      actionGuard += 1;
      cur.actionsLeft -= 1;
      const actionNum = R.brm5RegisterActionTaken(cur);
      if (cur.heroId === 'maria_sangrenta' && actionNum === 3) metrics.maryThirdActions += 1;

      // 1) Tenta encontrar um ataque válido
      let bestAttack = null;
      const myFighters = allAllies(cur).filter((f) => f && f.hp > 0);
      const oppFighters = allAllies(opp).filter((f) => f && f.hp > 0);

      for (let ci = 0; ci < cur.hand.length; ci++) {
        const card = cur.hand[ci];
        if (card.type !== 'ATAQUE' && card.type !== 'VERSATIL') continue;
        for (const mf of myFighters) {
          if (!canFighterPlayCard(mf, card)) continue;
          for (const ofg of oppFighters) {
            if (!canAttackTarget(mf, ofg)) continue;
            let sc = Number(card.val || 0) * 3 + (ofg.isSidekick ? 0 : 4);
            sc += R.brm5GetHighGroundBonus(arena, mf.pos, ofg.pos) * 5;
            if (cur.heroId === 'maria_sangrenta') {
              sc += AI.brm5BotScoreBloodyMaryCardPlay(card, cur, arena, mf.pos);
            }
            if (!bestAttack || sc > bestAttack.sc) {
              bestAttack = { ci, card, mf, ofg, sc };
            }
          }
        }
      }

      // 2) Ou um esquema útil de alto valor (ex.: Closer Than She Appears, Master of the Hunt, Phoenix Form)
      const bestSchemeIdx = AI.brm5BotChooseBestScheme(cur, cur.hero, cur.sidekicks, opp.hero, arena);
      // Maria Sangrenta prioriza Closer Than She Appears ANTES de atacar para chegar à 3ª ação!
      const preferSchemeNow =
        bestSchemeIdx >= 0 &&
        (!bestAttack ||
          cur.hand[bestSchemeIdx].name === 'Closer Than She Appears' ||
          cur.hand[bestSchemeIdx].name === 'Master of the Hunt' ||
          (cur.hand[bestSchemeIdx].name === 'Phoenix Form' && cur.hero.hp <= 12));

      // Se Maria Sangrenta está na última ação com exatamente 2 cartas e sem ataque letal,
      // prefere Manobrar para comprar a 3ª carta e ativar +1 ação no turno seguinte!
      const maryPref =
        cur.heroId === 'maria_sangrenta'
          ? AI.brm5BotGetBloodyMaryActionPreference(cur.hand.length, cur.actionsLeft)
          : { preferPlayCard: false, preferManeuver: false, bonus: 0 };

      if (maryPref.preferManeuver && bestAttack && opp.hero.hp > 6) {
        bestAttack = null;
      }

      if (bestAttack && !preferSchemeNow) {
        // Joga carta de ataque (remove da mão -> descarte!)
        const [atkCard] = cur.hand.splice(bestAttack.ci, 1);
        cur.discard.push(atkCard);

        // Defensor escolhe defesa tática inteligente
        let defCard = null;
        const estIncoming = Number(atkCard.val || 0) + R.brm5GetAchillesAttackBonus(cur, bestAttack.mf);
        const defIdx = AI.brm5BotChooseBestDefenseCard(opp, bestAttack.ofg, opp.hand, estIncoming, atkCard);
        if (defIdx >= 0) {
          [defCard] = opp.hand.splice(defIdx, 1);
          opp.discard.push(defCard);
        }

        const occ = getOccupiedSet(p1, p2);
        const estDmg = Math.max(0, Number(atkCard.val || 0) + R.brm5GetAchillesAttackBonus(cur, bestAttack.mf) - (defCard ? defCard.val : 0));
        const defYennengaAlloc =
          opp.heroId === 'yennenga' && !bestAttack.ofg.isSidekick
            ? AI.brm5BotAllocateYennengaDamage(opp.hero, opp.sidekicks, estDmg + 3, arena)
            : null;
        const atkYennengaAlloc =
          cur.heroId === 'yennenga' && !bestAttack.mf.isSidekick
            ? AI.brm5BotAllocateYennengaDamage(cur.hero, cur.sidekicks, 4, arena)
            : null;

        const patWasAlive = opp.heroId === 'aquiles' && !opp.patroclusFallen;
        const patWasAliveAtk = cur.heroId === 'aquiles' && !cur.patroclusFallen;

        // Prepara escolhas inteligentes para cartas interativas
        const ghostlyBoost =
          cur.heroId === 'maria_sangrenta' && atkCard.name === 'Ghostly Touch'
            ? AI.brm5BotShouldBoostGhostlyTouch(cur.hand, R.brm5IsThirdAction(cur), bestAttack.ofg.hp)
            : { shouldBoost: false, cardIndex: -1 };
        const choices = {
          boostGhostlyTouch: ghostlyBoost.shouldBoost,
          ghostlyBoostIndex: Math.max(0, ghostlyBoost.cardIndex),
          yennengaDamageAllocation: defYennengaAlloc,
          attackerYennengaDamageAllocation: atkYennengaAlloc,
          useAchillesHelmSwap:
            opp.heroId === 'aquiles' &&
            !bestAttack.ofg.isSidekick &&
            AI.brm5BotShouldSwapPatroclus(opp.hero, opp.sidekicks[0], estDmg, opp.hand.length),
          useDoomSelfDamage:
            cur.heroId === 'aquiles' &&
            bestAttack.mf.isSidekick &&
            AI.brm5BotShouldUseDoomSelfDamage(bestAttack.mf, bestAttack.ofg.hp, cur.hand.length),
          atkBrokenGlassDelta: AI.brm5BotChooseBrokenGlassDelta(defCard ? defCard.val : 0),
          defBrokenGlassDelta: AI.brm5BotChooseBrokenGlassDelta(atkCard.val),
          defenderDiscardsForTaunt: defCard ? AI.brm5BotShouldDiscardForTauntingLaughter(opp.hand, defCard.val).shouldDiscard : false,
          defenderTauntDiscardIndex: defCard ? Math.max(0, AI.brm5BotShouldDiscardForTauntingLaughter(opp.hand, defCard.val).cardIndex) : 0,
          defenderBoostForOx: defCard ? AI.brm5BotChooseOpponentBoostForForm(opp.hand, defCard.val, 7).shouldBoost : false,
          defenderOxBoostIndex: defCard ? Math.max(0, AI.brm5BotChooseOpponentBoostForForm(opp.hand, defCard.val, 7).cardIndex) : 0,
          atkBattleHardenedIndex: cur.discard.length > 1 ? 0 : undefined,
          defBattleHardenedIndex: opp.discard.length > 1 ? 0 : undefined,
          atk72TransIndex: R.brm5Get72TransformationsTargets(cur.discard)[0]?.index,
          def72TransIndex: R.brm5Get72TransformationsTargets(opp.discard)[0]?.index,
          atkSlyMonkeyPos:
            cur.heroId === 'sun_wukong' && !bestAttack.mf.isSidekick
              ? AI.brm5BotChooseSlyMonkeySpace(bestAttack.mf.pos, opp.hero.pos, occ, arena)
              : null,
          defSlyMonkeyPos:
            opp.heroId === 'sun_wukong' && !bestAttack.ofg.isSidekick
              ? AI.brm5BotChooseSlyMonkeySpace(bestAttack.ofg.pos, cur.hero.pos, occ, arena)
              : null,
          surpriseVolleyRevivePos:
            cur.heroId === 'yennenga' && cur.sidekicks.some((a) => a.hp <= 0)
              ? AI.brm5BotChooseReviveArcherSpace(bestAttack.ofg.pos, bestAttack.ofg.pos, occ, arena)
              : null,
          shieldRevivePos:
            opp.heroId === 'yennenga' && opp.sidekicks.some((a) => a.hp <= 0)
              ? AI.brm5BotChooseReviveArcherSpace(opp.hero.pos, bestAttack.mf.pos, occ, arena)
              : null,
          atkStallionPath:
            cur.heroId === 'yennenga' && atkCard.name === 'Stallion Charge'
              ? AI.brm5BotChooseBestStallionPath(bestAttack.mf.pos, oppFighters, occ, arena)
              : null,
          defStallionPath:
            opp.heroId === 'yennenga' && defCard?.name === 'Stallion Charge'
              ? AI.brm5BotChooseBestStallionPath(bestAttack.ofg.pos, myFighters, occ, arena)
              : null
        };

        const cRes = R.brm5ResolveCombat({
          arena,
          attackerPlayer: cur,
          defenderPlayer: opp,
          attackerFighter: bestAttack.mf,
          defenderFighter: bestAttack.ofg,
          attackCard: atkCard,
          defenseCard: defCard,
          attackerAllies: allAllies(cur),
          defenderAllies: allAllies(opp),
          occupiedNodes: occ,
          choices,
          rng
        });

        metrics.combats += 1;
        if (cRes.highGroundBonus > 0) metrics.highGroundAttacks += 1;
        if (cRes.log.some((l) => l.startsWith('YENNENGA_REDIRECTED:'))) {
          const val = Number(cRes.log.find((l) => l.startsWith('YENNENGA_REDIRECTED:')).split(':')[1] || 0);
          metrics.yennengaRedirectedDamage += val;
        }
        if ((patWasAlive && opp.patroclusFallen) || (patWasAliveAtk && cur.patroclusFallen)) {
          metrics.achillesFuryActivated += 1;
        }

        // Resolve eventual Ataque Bônus em cadeia!
        while (cur.pendingBonusAttacks.length > 0 && p1.hero.hp > 0 && p2.hero.hp > 0) {
          const bSpec = cur.pendingBonusAttacks.shift();
          const bAttacker = allAllies(cur).find((f) => f && f.id === bSpec.attackerFighterId && f.hp > 0);
          const bDefender = allAllies(opp).find((f) => f && f.id === bSpec.defenderFighterId && f.hp > 0);
          if (!bAttacker || !bDefender) break;

          let bDefCard = null;
          const bDefIdx = opp.hand.findIndex(
            (dc) => (dc.type === 'DEFESA' || dc.type === 'VERSATIL') && canFighterPlayCard(bDefender, dc)
          );
          if (bDefIdx >= 0) {
            [bDefCard] = opp.hand.splice(bDefIdx, 1);
            opp.discard.push(bDefCard);
          }

          const bRes = R.brm5ResolveBonusAttack({
            arena,
            attackerPlayer: cur,
            defenderPlayer: opp,
            attackerFighter: bAttacker,
            defenderFighter: bDefender,
            bonusSpec: bSpec,
            defenseCard: bDefCard,
            attackerAllies: allAllies(cur),
            defenderAllies: allAllies(opp),
            occupiedNodes: getOccupiedSet(p1, p2),
            choices: {
              yennengaDamageAllocation:
                opp.heroId === 'yennenga' && !bDefender.isSidekick
                  ? AI.brm5BotAllocateYennengaDamage(opp.hero, opp.sidekicks, bSpec.val + 2, arena)
                  : null
            },
            rng
          });
          if (bRes) {
            metrics.bonusAttacks += 1;
            if (bRes.highGroundBonus > 0) metrics.highGroundAttacks += 1;
          }
        }
      } else if (bestSchemeIdx >= 0) {
        const [schemeCard] = cur.hand.splice(bestSchemeIdx, 1);
        cur.discard.push(schemeCard);
        const sRes = R.brm5ResolveScheme(schemeCard, {
          playerState: cur,
          heroFighter: cur.hero,
          sidekicks: cur.sidekicks,
          opponentState: opp,
          opponentHero: opp.hero,
          opponentAllies: allAllies(opp),
          targetFighter: opp.hero,
          arena,
          choices: {
            chosenCardIndex: opp.hand.length ? 0 : undefined,
            opponentDiscards: opp.hand.length > 2,
            yennengaDamageAllocation:
              opp.heroId === 'yennenga'
                ? AI.brm5BotAllocateYennengaDamage(opp.hero, opp.sidekicks, 3, arena)
                : null
          },
          rng
        });
        if (sRes.redirectedTotal > 0) metrics.yennengaRedirectedDamage += sRes.redirectedTotal;
      } else {
        // Manobra: compra 1 carta (com fadiga se baralho vazio) + move lutadores
        drawWithFatigue(cur, 1, metrics);
        if (p1.hero.hp <= 0 || p2.hero.hp <= 0) break;
        const occ = getOccupiedSet(p1, p2);
        for (const mf of allAllies(cur)) {
          if (mf && mf.hp > 0) {
            moveFighterToward(mf, opp.hero.pos, mf.move || cur.def.move, occ);
          }
        }
      }

      assertInvariants(p1, p2, `t${metrics.turns}:a${actionGuard}:${heroA}v${heroB}`);
    }

    // Limite de 7 cartas ao fim do turno
    while (cur.hand.length > 7) {
      R.brm5DiscardAtIndex(cur, 0);
    }
    assertInvariants(p1, p2, `endTurn${metrics.turns}:${heroA}v${heroB}`);
    activeIdx = 1 - activeIdx;
  }

  const winner =
    p1.hero.hp > 0 && p2.hero.hp <= 0
      ? heroA
      : p2.hero.hp > 0 && p1.hero.hp <= 0
      ? heroB
      : p1.hero.hp >= p2.hero.hp
      ? heroA
      : heroB;

  return { winner, p1Hp: p1.hero.hp, p2Hp: p2.hero.hp, metrics };
}

// ============================================================================
// EXECUÇÃO DO STRESS TEST (36 PARTIDAS = 6 CONFRONTOS × 6 PARTIDAS)
// ============================================================================
const ids = ['aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga'];
const wins = Object.fromEntries(ids.map((id) => [id, 0]));
const totals = {
  matches: 0,
  turns: 0,
  combats: 0,
  bonusAttacks: 0,
  highGroundAttacks: 0,
  maryPassiveTriggers: 0,
  maryThirdActions: 0,
  wukongClonesSummoned: 0,
  yennengaRedirectedDamage: 0,
  achillesFuryActivated: 0,
  fatigueTriggers: 0
};

console.log('\n====================================================================');
console.log('  BRMATCHED BETA 5.0 — STRESS TEST BOT × BOT (36 PARTIDAS COMPLETAS)');
console.log('====================================================================\n');

let seed = 50001;
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j < ids.length; j++) {
    let wA = 0;
    let wB = 0;
    for (let g = 0; g < 6; g++) {
      const a = g % 2 === 0 ? ids[i] : ids[j];
      const b = g % 2 === 0 ? ids[j] : ids[i];
      const res = simulateMatch(a, b, seed++);
      totals.matches += 1;
      for (const k of Object.keys(res.metrics)) totals[k] += res.metrics[k];
      wins[res.winner] += 1;
      if (res.winner === ids[i]) wA += 1;
      else wB += 1;
    }
    console.log(`  [OK] ${heroById[ids[i]].name} vs ${heroById[ids[j]].name}: ${wA}-${wB} (6/6 invariantes 30/30 OK)`);
  }
}

assert.equal(totals.matches, 36);
assert.ok(totals.combats > 100, 'Poucos combates simulados');
assert.ok(totals.bonusAttacks > 0, 'Nenhum ataque bônus disparou no stress test');
assert.ok(totals.wukongClonesSummoned > 0, 'Sun Wukong não invocou Clones');
assert.ok(totals.yennengaRedirectedDamage > 0, 'Yennenga não redirecionou dano');

console.log('\n--------------------------------------------------------------------');
console.log(`  STRESS TEST CONCLUÍDO — 0 VIOLAÇÕES DE INVARIANTE!`);
console.log(`  • Partidas simuladas: ${totals.matches} | Turnos: ${totals.turns} | Combates: ${totals.combats}`);
console.log(`  • Ataques Bônus em cadeia: ${totals.bonusAttacks} | Ataques com Terreno Elevado (+1): ${totals.highGroundAttacks}`);
console.log(`  • Maria Sangrenta: passiva 3 cartas = ${totals.maryPassiveTriggers}× | 3ª ação = ${totals.maryThirdActions}×`);
console.log(`  • Sun Wukong: Clones invocados = ${totals.wukongClonesSummoned} (reserva 3/3 sempre íntegra)`);
console.log(`  • Yennenga: dano redirecionado às Arqueiras = ${totals.yennengaRedirectedDamage}`);
console.log(`  • Aquiles: Fúria de Aquiles ativada = ${totals.achillesFuryActivated}×`);
console.log(`  • Vitórias por herói: ${ids.map((id) => `${heroById[id].name}=${wins[id]}`).join(' | ')}`);
console.log('--------------------------------------------------------------------\n');
