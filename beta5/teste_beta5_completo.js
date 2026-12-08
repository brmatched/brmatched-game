'use strict';
// ============================================================================
// BRMATCHED — SUÍTE COMPLETA DE TESTES BETA 5.0 (STAGING ISOLADO)
// Execução: node beta5/teste_beta5_completo.js
// Cobre: 49/49 cartas únicas, Ataques Bônus, Terreno Elevado, IA Solo,
// 1v1 Local, Online 24h (getControllingSeat + Timeout + Mask + Save/Resume)
// e HUD/SVG/Calibração — sem tocar no Beta 4.0 nem no site!
// ============================================================================
const assert = require('node:assert/strict');
const { BETA5_HEROES_DATA, BETA5_ARENAS_DATA } = require('./dados_beta5.js');
const R = require('./regras_beta5.js');
const AI = require('./ia_beta5.js');
const ON = require('./online_sync_beta5.js');
const UI = require('./ui_hud_beta5.js');

const jardins = BETA5_ARENAS_DATA.jardins_suspensos;
const heroById = Object.fromEntries(BETA5_HEROES_DATA.map((h) => [h.id, h]));
const getCard = (heroId, name) => {
  const c = heroById[heroId].cards.find((x) => x.name === name);
  assert.ok(c, `Carta não encontrada: ${heroId}:${name}`);
  return { ...c };
};

const mkPlayer = (heroId, extra = {}) => ({
  ...R.brm5CreateHeroRuntimeState(heroId),
  actionsLeft: 2,
  hand: [
    { name: 'Dummy1', val: 2, boost: 1 },
    { name: 'Dummy2', val: 3, boost: 2 },
    { name: 'Dummy3', val: 4, boost: 3 }
  ],
  deck: [
    { name: 'Deck1', val: 2, boost: 1 },
    { name: 'Deck2', val: 3, boost: 2 },
    { name: 'Deck3', val: 4, boost: 3 }
  ],
  discard: [],
  sidekicks: [],
  ...extra
});

let passed = 0;
function test(label, fn) {
  fn();
  passed += 1;
  console.log(`  [OK] ${label}`);
}

console.log('\n====================================================================');
console.log('  BRMATCHED BETA 5.0 — SUÍTE COMPLETA DE TESTES (STAGING ISOLADO)');
console.log('====================================================================\n');

// ----------------------------------------------------------------------------
// BLOCO 1: AUDITORIA 49/49 CARTAS ÚNICAS
// ----------------------------------------------------------------------------
console.log('1) Auditoria das 49 cartas únicas & 120 cópias:');
test('Todas as 49 cartas únicas dos 4 baralhos estão registradas no motor', () => {
  const allKeys = [];
  for (const h of BETA5_HEROES_DATA) {
    for (const c of h.cards) allKeys.push(`${h.id}:${c.name}`);
  }
  assert.equal(allKeys.length, 49);
  assert.deepEqual(new Set(allKeys), new Set(R.BETA5_SUPPORTED_CARD_KEYS));
});

// ----------------------------------------------------------------------------
// BLOCO 2: TODAS AS 12 CARTAS DE AQUILES & PÁTROCLO
// ----------------------------------------------------------------------------
console.log('\n2) Aquiles & Pátroclo (12 cartas + passiva):');
test('Aquiles: Brothers in Arms (+1 ação se Pátroclo vivo) e Battle Frenzy (2 dano em ambos)', () => {
  const p1 = mkPlayer('aquiles');
  const p2 = mkPlayer('maria_sangrenta');
  const ach = { id: 'ach', hp: 18, maxHp: 18, pos: 0, isSidekick: false };
  const pat = { id: 'pat', hp: 6, maxHp: 6, pos: 2, isSidekick: true };
  const opp = { id: 'opp', hp: 16, maxHp: 16, pos: 3, isSidekick: false };

  const r1 = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: ach,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Brothers in Arms'),
    defenseCard: null,
    attackerAllies: [ach, pat],
    defenderAllies: [opp]
  });
  assert.equal(r1.combatDamageToDefender, 4);
  assert.equal(p1.actionsLeft, 3);

  const r2 = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: pat,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Battle Frenzy'),
    defenseCard: { name: 'Block', val: 3, type: 'DEFESA' },
    attackerAllies: [ach, pat],
    defenderAllies: [opp]
  });
  assert.equal(r2.combatDamageToDefender, 0);
  assert.equal(pat.hp, 4); // tomou 2 de Battle Frenzy
  assert.equal(opp.hp, 10); // 16 - 4 - 2
});

test('Aquiles: Test for Weakness -> Ataque Bônus Relentless Assault (3 ATK) e cancelamento por Finta', () => {
  const p1 = mkPlayer('aquiles');
  const p2 = mkPlayer('maria_sangrenta');
  const ach = { id: 'ach', hp: 18, pos: 0, isSidekick: false };
  const opp = { id: 'opp', hp: 16, pos: 1, isSidekick: false };

  const r1 = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: ach,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Test for Weakness'),
    defenseCard: null,
    attackerAllies: [ach],
    defenderAllies: [opp]
  });
  assert.equal(r1.bonusAttack.name, 'Relentless Assault');
  assert.equal(r1.bonusAttack.val, 3);
  assert.equal(p1.pendingBonusAttacks.length, 1);

  // Com Finta do defensor, ataque bônus é cancelado!
  const p1b = mkPlayer('aquiles');
  const r2 = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1b,
    defenderPlayer: p2,
    attackerFighter: ach,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Test for Weakness'),
    defenseCard: getCard('maria_sangrenta', 'Feint'),
    attackerAllies: [ach],
    defenderAllies: [opp]
  });
  assert.equal(r2.bonusAttack, null);
  assert.equal(p1b.pendingBonusAttacks.length, 0);
});

test("Aquiles: The Day of Your Doom, Under Achilles' Helm, Achilles' Heel, Battle Hardened, Wily, Hermes, Skirmish, Feint, Spear Throw", () => {
  const p1 = mkPlayer('aquiles', { discard: [{ name: 'Spear Throw', type: 'ESQUEMA', val: 0, boost: 1 }] });
  const p2 = mkPlayer('yennenga');
  const ach = { id: 'ach', hp: 18, pos: 0, isSidekick: false };
  const pat = { id: 'pat', hp: 2, pos: 6, isSidekick: true };
  const opp = { id: 'opp', hp: 15, pos: 13, isSidekick: false };

  // Spear Throw (Esquema: 2 dano na zona de Aquiles -> nó 0 e nó 13 compartilham 'pink')
  const sp = R.brm5ResolveScheme(getCard('aquiles', 'Spear Throw'), {
    playerState: p1,
    heroFighter: ach,
    targetFighter: opp,
    arena: jardins
  });
  assert.equal(sp.resolved, true);
  assert.equal(opp.hp, 13);

  // Under Achilles' Helm troca Aquiles por Pátroclo; se Pátroclo morrer no golpe, dispara Fúria de Aquiles!
  const helm = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p2,
    defenderPlayer: p1,
    attackerFighter: opp,
    defenderFighter: ach,
    attackCard: { name: 'Heavy', val: 5, type: 'ATAQUE' },
    defenseCard: getCard('aquiles', "Under Achilles' Helm"),
    attackerAllies: [opp],
    defenderAllies: [ach, pat],
    choices: { useAchillesHelmSwap: true },
    rng: () => 0
  });
  assert.equal(helm.finalDefenderId, 'pat');
  assert.equal(pat.hp, 0);
  assert.equal(p1.patroclusFallen, true); // Pátroclo caiu -> +2 ATK e +1 compra ao vencer!

  // Agora Aquiles ataca com Battle Hardened (val 2 + 2 fúria = 4) contra Finta (val 2):
  // Finta cancela Battle Hardened, MAS NÃO cancela a passiva de Aquiles (+2) nem Terreno Elevado (+1)!
  ach.pos = 15; // nó alto com seta [15 -> 16]
  opp.pos = 16;
  const handBefore = p1.hand.length;
  const furyTest = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: ach,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Battle Hardened'),
    defenseCard: getCard('aquiles', 'Feint'),
    attackerAllies: [ach],
    defenderAllies: [opp],
    choices: { atkBattleHardenedIndex: 0 }
  });
  assert.equal(furyTest.atkVal, 5); // 2 base + 2 Fúria + 1 Terreno Elevado
  assert.equal(furyTest.highGroundBonus, 1);
  assert.equal(furyTest.achillesBonus, 2);
  assert.equal(furyTest.atkCanceled, true); // Battle Hardened cancelado por Finta
  assert.equal(p1.hand.length, handBefore + 1); // Comprou 1 pela vitória com Fúria!

  // Achilles' Heel perdendo combate dá +1 ação ao atacante
  const pDef = mkPlayer('aquiles');
  const pAtk = mkPlayer('yennenga');
  R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pAtk,
    defenderPlayer: pDef,
    attackerFighter: opp,
    defenderFighter: ach,
    attackCard: { name: 'Big', val: 6, type: 'ATAQUE' },
    defenseCard: getCard('aquiles', "Achilles' Heel"),
    attackerAllies: [opp],
    defenderAllies: [ach]
  });
  assert.equal(pAtk.actionsLeft, 3);

  // Wily Fighting, Blessed by Hermes e Skirmish (sem Finta)
  const wily = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pDef,
    defenderPlayer: pAtk,
    attackerFighter: ach,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Wily Fighting'),
    defenseCard: getCard('aquiles', 'Blessed by Hermes'),
    attackerAllies: [ach],
    defenderAllies: [opp]
  });
  assert.ok(wily.afterEffects.atk.includes('WILY_FIGHTING:1_HITS'));
  assert.ok(wily.afterEffects.def.includes('BLESSED_BY_HERMES:MOVE_ALL_3_THROUGH'));

  // Battle Hardened sem Finta recupera do descarte
  const pBh = mkPlayer('aquiles', { discard: [{ name: 'Skirmish', val: 4 }] });
  const bh = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pBh,
    defenderPlayer: pAtk,
    attackerFighter: ach,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'Battle Hardened'),
    defenseCard: getCard('aquiles', 'Skirmish'),
    attackerAllies: [ach],
    defenderAllies: [opp],
    choices: { atkBattleHardenedIndex: 0 }
  });
  assert.ok(bh.afterEffects.atk.includes('BATTLE_HARDENED:Skirmish'));
  assert.ok(bh.afterEffects.def.includes('SKIRMISH:MOVE_2'));

  // The Day of Your Doom com 2 dano em Pátroclo -> valor 5
  const pat2 = { id: 'pat2', hp: 6, pos: 0, isSidekick: true };
  const doom = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pDef,
    defenderPlayer: pAtk,
    attackerFighter: pat2,
    defenderFighter: opp,
    attackCard: getCard('aquiles', 'The Day of Your Doom'),
    defenseCard: null,
    attackerAllies: [ach, pat2],
    defenderAllies: [opp],
    choices: { useDoomSelfDamage: true }
  });
  assert.equal(doom.atkVal, 5);
  assert.equal(pat2.hp, 4);
});

// ----------------------------------------------------------------------------
// BLOCO 3: TODAS AS 13 CARTAS DE MARIA SANGRENTA
// ----------------------------------------------------------------------------
console.log('\n3) Maria Sangrenta (13 cartas + 3ª ação):');
test('Maria Sangrenta: Closer Than She Appears, Stolen Memories, Speak Three Times, Out of the Mirror, Ghostly Touch, Jump Scare', () => {
  const p1 = mkPlayer('maria_sangrenta'); // começa com 3 cartas na mão!
  const p2 = mkPlayer('aquiles');
  const mary = { id: 'mary', hp: 12, maxHp: 16, pos: 0, isSidekick: false };
  const opp = { id: 'opp', hp: 18, maxHp: 18, pos: 1, isSidekick: false };

  // Início do turno com exatamente 3 cartas -> +1 ação (total 3)
  const ts = R.brm5OnBloodyMaryTurnStart(p1, mary.pos);
  assert.equal(ts.triggered, true);
  assert.equal(p1.actionsLeft, 3);

  // Ação 1: Closer Than She Appears (move 1, compra 1, +1 ação)
  R.brm5RegisterActionTaken(p1);
  const closer = R.brm5ResolveScheme(getCard('maria_sangrenta', 'Closer Than She Appears'), {
    playerState: p1,
    heroFighter: mary,
    arena: jardins,
    choices: { moveTo: 6 }
  });
  assert.equal(closer.movedTo, 6);
  assert.equal(closer.drawn, 1);

  // Ação 2: Stolen Memories (oponente recusa descartar carta com boost 3 -> toma 3 dano)
  R.brm5RegisterActionTaken(p1);
  const stolen = R.brm5ResolveScheme(getCard('maria_sangrenta', 'Stolen Memories'), {
    playerState: p1,
    opponentState: p2,
    opponentHero: opp,
    choices: { chosenCardIndex: 2, opponentDiscards: false }
  });
  assert.equal(stolen.damageDealt, 3);
  assert.equal(opp.hp, 15);

  // Ação 3: Speak Three Times (valor 7), Out of the Mirror (compra 1 na 3ª ação), Ghostly Touch (cura 3 na 3ª ação)
  R.brm5RegisterActionTaken(p1);
  assert.equal(R.brm5IsThirdAction(p1), true);

  const s3 = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Speak Three Times'),
    defenseCard: null,
    attackerAllies: [mary],
    defenderAllies: [opp]
  });
  assert.equal(s3.atkVal, 7);

  const handBeforeOom = p1.hand.length;
  const oom = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Out of the Mirror'),
    defenseCard: null,
    attackerAllies: [mary],
    defenderAllies: [opp],
    rng: () => 0 // descarta Dummy1 (boost 1) -> 1 + 1 = 2
  });
  assert.equal(oom.atkVal, 2);
  assert.equal(p1.hand.length, handBeforeOom + 1);

  const gt = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Ghostly Touch'),
    defenseCard: null,
    attackerAllies: [mary],
    defenderAllies: [opp],
    choices: { boostGhostlyTouch: true, ghostlyBoostIndex: 0 }
  });
  assert.ok(gt.atkVal >= 2);
  assert.equal(mary.hp, 15); // 12 + 3

  // Jump Scare (turnStartPos=0 [green], currentPos=32 [dark_blue] -> sem zona comum -> valor 6)
  mary.pos = 32;
  const js = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Jump Scare'),
    defenseCard: null,
    attackerAllies: [mary],
    defenderAllies: [opp]
  });
  assert.equal(js.atkVal, 6);
});

test('Maria Sangrenta: Bloody Requiem -> Bloody Reprise, Mirror Image, Infinity Mirror, Broken Glass, Trick of the Light, Evade, Feint', () => {
  const p1 = mkPlayer('maria_sangrenta');
  const p2 = mkPlayer('aquiles');
  const mary = { id: 'mary', hp: 16, pos: 0, isSidekick: false };
  const opp = { id: 'opp', hp: 18, pos: 1, isSidekick: false };

  // Bloody Requiem contra defesa valor 4 -> Bloody Reprise valor 4!
  const req = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Bloody Requiem'),
    defenseCard: getCard('aquiles', 'Skirmish'),
    attackerAllies: [mary],
    defenderAllies: [opp]
  });
  assert.equal(req.bonusAttack.name, 'Bloody Reprise');
  assert.equal(req.bonusAttack.val, 4);

  // Mirror Image copia valor 6 do ataque oponente
  const mir = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p2,
    defenderPlayer: p1,
    attackerFighter: opp,
    defenderFighter: mary,
    attackCard: { name: 'Excalibur', val: 6, type: 'ATAQUE' },
    defenseCard: getCard('maria_sangrenta', 'Mirror Image'),
    attackerAllies: [opp],
    defenderAllies: [mary]
  });
  assert.equal(mir.defVal, 6);
  assert.equal(mir.combatDamageToDefender, 0);

  // Broken Glass (+1 -> 4) empata com defesa 4 -> compra 1 e causa 2 dano!
  const oppBefore = opp.hp;
  const handBefore = p1.hand.length;
  const bg = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Broken Glass'),
    defenseCard: getCard('maria_sangrenta', 'Infinity Mirror'),
    attackerAllies: [mary],
    defenderAllies: [opp],
    choices: { atkBrokenGlassDelta: 1 }
  });
  assert.equal(bg.atkVal, 4);
  assert.equal(opp.hp, oppBefore - 2);
  assert.equal(p1.hand.length, handBefore + 1);
  assert.ok(bg.afterEffects.def.includes('INFINITY_MIRROR:MOVE_4'));

  // Trick of the Light + Evade
  const handEvadeBefore = p2.hand.length;
  const tol = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Trick of the Light'),
    defenseCard: getCard('maria_sangrenta', 'Evade'),
    attackerAllies: [mary],
    defenderAllies: [opp],
    occupiedNodes: new Set([0, 1]),
    choices: { atkTrickOfLightPos: 2 } // nó 2 é adjacente ao nó 1 e está vazio!
  });
  assert.equal(mary.pos, 2);
  assert.equal(p2.hand.length, handEvadeBefore + 1);
  assert.ok(tol.afterEffects.def.includes('EVADE:DRAW_1'));
});

// ----------------------------------------------------------------------------
// BLOCO 4: TODAS AS 12 CARTAS DE SUN WUKONG & 3 CLONES
// ----------------------------------------------------------------------------
console.log('\n4) Sun Wukong & 3 Clones (12 cartas + invocação):');
test('Sun Wukong: Ox Form (incancelável + opp boost), Tortoise Form (opp boost), Taunting Laughter, Infinite Strikes, Ruyi Jingu Bang', () => {
  const p1 = mkPlayer('sun_wukong');
  const p2 = mkPlayer('aquiles');
  const wk = { id: 'wk', hp: 15, maxHp: 17, pos: 16, isSidekick: false };
  const c1 = { id: 'clone_1', hp: 1, pos: 15, isSidekick: true };
  const opp = { id: 'opp', hp: 18, pos: 17, isSidekick: false };

  // Ox Form (val 7, incancelável!) contra Finta (val 2) -> Finta NÃO cancela Ox Form!
  // E defensor escolhe reforçar com Dummy3 (boost 3 -> def 2+3 = 5)
  const ox = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: wk,
    defenderFighter: opp,
    attackCard: getCard('sun_wukong', 'Ox Form'),
    defenseCard: getCard('aquiles', 'Feint'),
    attackerAllies: [wk, c1],
    defenderAllies: [opp],
    choices: { defenderBoostForOx: true, defenderOxBoostIndex: 2 }
  });
  assert.equal(ox.atkCanceled, false);
  assert.equal(ox.defVal, 5);
  assert.equal(ox.highGroundBonus, 1); // [16 -> 17] é seta de Terreno Elevado!
  assert.equal(ox.atkVal, 8); // 7 + 1 Terreno Elevado
  assert.equal(ox.combatDamageToDefender, 3);

  // Tortoise Form permite o atacante reforçar
  const tort = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p2,
    defenderPlayer: p1,
    attackerFighter: opp,
    defenderFighter: wk,
    attackCard: { name: 'Strike', val: 4, type: 'ATAQUE' },
    defenseCard: getCard('sun_wukong', 'Tortoise Form'),
    attackerAllies: [opp],
    defenderAllies: [wk, c1],
    choices: { attackerBoostForTortoise: true, attackerTortoiseBoostIndex: 1 } // Dummy2 boost 2 -> atk 6
  });
  assert.equal(tort.atkVal, 6);
  assert.equal(tort.defVal, 5);
  assert.equal(tort.combatDamageToDefender, 1);

  // Taunting Laughter sem descarte ignora defesa 5
  const taunt = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: wk,
    defenderFighter: opp,
    attackCard: getCard('sun_wukong', 'Taunting Laughter'),
    defenseCard: { name: 'Wall', val: 5, type: 'DEFESA' },
    attackerAllies: [wk],
    defenderAllies: [opp],
    choices: { defenderDiscardsForTaunt: false }
  });
  assert.equal(taunt.defVal, 0);
  assert.equal(taunt.combatDamageToDefender, 4); // 3 + 1 Terreno Elevado

  // Infinite Strikes (+1 por clone adjacente + 1 ação após combate)
  c1.pos = 18; // adjacente a 17!
  const inf = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: wk,
    defenderFighter: opp,
    attackCard: getCard('sun_wukong', 'Infinite Strikes'),
    defenseCard: null,
    attackerAllies: [wk, c1],
    defenderAllies: [opp]
  });
  assert.equal(inf.atkVal, 4); // 2 base + 1 clone adjacente + 1 Terreno Elevado
  assert.equal(p1.actionsLeft, 3);

  // Ruyi Jingu Bang dispara Tricked You (4 ATK) somente se oponente jogou defesa
  const ruyi = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: wk,
    defenderFighter: opp,
    attackCard: getCard('sun_wukong', 'Ruyi Jingu Bang'),
    defenseCard: { name: 'Def', val: 2, type: 'DEFESA' },
    attackerAllies: [wk],
    defenderAllies: [opp]
  });
  assert.equal(ruyi.bonusAttack.name, 'Tricked You');
  assert.equal(ruyi.bonusAttack.val, 4);
});

test('Sun Wukong: Golden Chain Mail, Bewilderment, Sly Monkey, 72 Transformations, Wily Fighting, Fiery Eyes That See, Phoenix Form', () => {
  const p1 = mkPlayer('sun_wukong', { discard: [getCard('sun_wukong', 'Phoenix Form')] });
  const p2 = mkPlayer('yennenga');
  const wk = { id: 'wk', hp: 10, maxHp: 17, pos: 15, isSidekick: false }; // zona orange
  const opp = { id: 'opp', hp: 15, maxHp: 15, pos: 16, isSidekick: false };

  // Golden Chain Mail reflete dano de combate para o atacante!
  const mail = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p2,
    defenderPlayer: p1,
    attackerFighter: opp,
    defenderFighter: wk,
    attackCard: { name: 'Big', val: 7, type: 'ATAQUE' },
    defenseCard: getCard('sun_wukong', 'Golden Chain Mail'),
    attackerAllies: [opp],
    defenderAllies: [wk]
  });
  assert.equal(mail.combatDamageToDefender, 0);
  assert.equal(mail.combatDamageToAttacker, 3);
  assert.equal(opp.hp, 12);

  // Bewilderment evita todo dano e teleporta para qualquer espaço livre
  const bew = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p2,
    defenderPlayer: p1,
    attackerFighter: opp,
    defenderFighter: wk,
    attackCard: { name: 'Huge', val: 8, type: 'ATAQUE' },
    defenseCard: getCard('sun_wukong', 'Bewilderment'),
    attackerAllies: [opp],
    defenderAllies: [wk],
    occupiedNodes: new Set([15, 16]),
    choices: { defBewildermentPos: 17 }
  });
  assert.equal(bew.combatDamageToDefender, 0);
  assert.equal(wk.pos, 17);

  // Sly Monkey invoca Clone no espaço de Wukong e realoca Wukong na zona ('orange')
  const sly = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: wk,
    defenderFighter: opp,
    attackCard: getCard('sun_wukong', 'Sly Monkey'),
    defenseCard: null,
    attackerAllies: [wk],
    defenderAllies: [opp],
    occupiedNodes: new Set([16, 17]),
    choices: { atkSlyMonkeyPos: 15 } // 15 compartilha 'orange' com 17!
  });
  assert.equal(wk.pos, 15);
  assert.equal(p1.sidekicks.length, 1);
  assert.equal(p1.sidekicks[0].pos, 17);
  assert.ok(sly.afterEffects.atk[0].startsWith('SLY_MONKEY:CLONE_AT_17'));

  // Phoenix Form cura 1 PV por Clone vivo (clone em 17 ainda está vivo!)
  const ph = R.brm5ResolveScheme(getCard('sun_wukong', 'Phoenix Form'), {
    playerState: p1,
    heroFighter: wk,
    sidekicks: p1.sidekicks
  });
  assert.equal(ph.aliveClones, 1);
  assert.equal(ph.healed, 1);

  // 72 Transformations recupera Phoenix Form do descarte; Wily Fighting do defensor em 16 acerta Wukong (15) e o Clone (17) = 2 acertos!
  const t72 = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: wk,
    defenderFighter: opp,
    attackCard: getCard('sun_wukong', '72 Transformations'),
    defenseCard: getCard('sun_wukong', 'Wily Fighting'),
    attackerAllies: [wk, ...p1.sidekicks],
    defenderAllies: [opp],
    choices: { atk72TransIndex: 0 }
  });
  assert.ok(t72.afterEffects.atk.includes('72_TRANSFORMATIONS:Phoenix Form'));
  assert.ok(t72.afterEffects.def.includes('WILY_FIGHTING:2_HITS'));
  assert.equal(p1.sidekicks.length, 0); // Clone de 1 PV caiu para Wily Fighting e voltou à reserva!
  assert.equal(p1.clonesInReserve, 3); // Reserva restaurada para 3/3!

  // Fiery Eyes That See coloca carta escolhida da mão oponente no fundo do baralho (índice 0) e ambos compram 1
  const fiery = R.brm5ResolveScheme(getCard('sun_wukong', 'Fiery Eyes That See'), {
    playerState: p1,
    opponentState: p2,
    choices: { chosenCardIndex: 1 } // Dummy2
  });
  assert.equal(fiery.putBottomCard, 'Dummy2');
  assert.equal(p2.deck[0].name, 'Dummy2');
  assert.equal(fiery.myDrawn, 1);
  assert.equal(fiery.oppDrawn, 1);
});

// ----------------------------------------------------------------------------
// BLOCO 5: TODAS AS 12 CARTAS DE YENNENGA & 2 ARQUEIRAS
// ----------------------------------------------------------------------------
console.log('\n5) Yennenga & 2 Arqueiras (12 cartas + divisão de dano):');
test('Yennenga: Rain of Arrows, Surprise Volley, Shield Formation, Pin the Prey, Stallion Charge, Jaws, Point Blank, Divide, Momentous, Skirmish, Master, One With the Land', () => {
  const p1 = mkPlayer('yennenga');
  const p2 = mkPlayer('aquiles');
  const yen = { id: 'yen', hp: 13, maxHp: 15, pos: 0, isSidekick: false }; // pink
  const a1 = { id: 'a1', hp: 2, maxHp: 2, pos: 6, isSidekick: true }; // pink
  const a2 = { id: 'a2', hp: 0, maxHp: 2, pos: -1, isSidekick: true }; // derrotada
  const opp = { id: 'opp', hp: 18, maxHp: 18, pos: 2, isSidekick: false }; // light_gray, green (2 zonas!)

  // Rain of Arrows -> Volley 3 ATK
  const rain = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: yen,
    defenderFighter: opp,
    attackCard: getCard('yennenga', 'Rain of Arrows'),
    defenseCard: null,
    attackerAllies: [yen, a1, a2],
    defenderAllies: [opp]
  });
  assert.equal(rain.bonusAttack.name, 'Volley');
  assert.equal(rain.bonusAttack.val, 3);

  // Surprise Volley revive Arqueira a2 na zona do alvo (nó 3 compartilha 'blue' com nó 2) e ela vira atacante!
  const sv = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: yen,
    defenderFighter: opp,
    attackCard: getCard('yennenga', 'Surprise Volley'),
    defenseCard: null,
    attackerAllies: [yen, a1, a2],
    defenderAllies: [opp],
    occupiedNodes: new Set([0, 1, 2]),
    choices: { surpriseVolleyRevivePos: 3 }
  });
  assert.equal(sv.finalAttackerId, 'a2');
  assert.equal(a2.hp, 2);
  assert.equal(a2.pos, 3);

  // Shield Formation + Divisão de dano para Arqueira na mesma zona!
  a2.hp = 0; // simula derrotada novamente
  const sh = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p2,
    defenderPlayer: p1,
    attackerFighter: opp,
    defenderFighter: yen,
    attackCard: { name: 'Big', val: 6, type: 'ATAQUE' },
    defenseCard: getCard('yennenga', 'Shield Formation'),
    attackerAllies: [opp],
    defenderAllies: [yen, a1, a2],
    occupiedNodes: new Set([0, 6, 2]),
    choices: {
      attackerDiscardsForShield: false,
      shieldRevivePos: 13, // compartilha 'pink' com Yennenga (0)
      yennengaDamageAllocation: { a1: 2 } // absorve 2 dos 3 de dano na Arqueira a1!
    }
  });
  assert.equal(a2.hp, 2); // reviveu em 13!
  assert.equal(a1.hp, 0); // absorveu 2 de dano!
  assert.equal(yen.hp, 12); // só tomou 1 de dano!
  assert.ok(sh.log.includes('YENNENGA_REDIRECTED:2'));

  // Pin the Prey (move oponente até 4 e faz descartar 1)
  const oppHandBefore = p2.hand.length;
  R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: a2,
    defenderFighter: opp,
    attackCard: getCard('yennenga', 'Pin the Prey'),
    defenseCard: null,
    attackerAllies: [yen, a1, a2],
    defenderAllies: [opp],
    choices: { atkPinThePreyPos: 1, atkPinThePreyDiscardIndex: 0 }
  });
  assert.equal(opp.pos, 1);
  assert.equal(p2.hand.length, oppHandBefore - 1);

  // Jaws of the Beast (opp em nó 1 tem 2 zonas -> 3 + 2 = 5) & Point Blank & Stallion Charge
  yen.pos = 0; // adjacente a 1!
  const jaws = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: yen,
    defenderFighter: opp,
    attackCard: getCard('yennenga', 'Jaws of the Beast'),
    defenseCard: getCard('yennenga', 'Point Blank'),
    attackerAllies: [yen, a2],
    defenderAllies: [opp]
  });
  assert.equal(jaws.atkVal, 5);
  assert.ok(jaws.afterEffects.def.includes('POINT_BLANK:2_DMG'));

  // Stallion Charge atravessa inimigo em 1 e termina em 2 -> causa 1 dano
  const oppHpBeforeStallion = opp.hp;
  R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: yen,
    defenderFighter: opp,
    attackCard: getCard('yennenga', 'Stallion Charge'),
    defenseCard: getCard('yennenga', 'Momentous Shift'),
    attackerAllies: [yen],
    defenderAllies: [opp],
    choices: { atkStallionPath: [1, 2], defMovedThisTurn: true }
  });
  assert.equal(yen.pos, 2);
  assert.equal(opp.hp, oppHpBeforeStallion - 1);

  // Divide and Conquer (a2 fora da zona de Yennenga -> valor 4)
  a2.pos = 31; // dark_green vs Yennenga em 2 (light_gray, green)
  const div = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: p1,
    defenderPlayer: p2,
    attackerFighter: a2,
    defenderFighter: opp,
    attackCard: getCard('yennenga', 'Divide and Conquer'),
    defenseCard: getCard('yennenga', 'Skirmish'),
    attackerAllies: [yen, a2],
    defenderAllies: [opp]
  });
  assert.equal(div.atkVal, 4);

  // Master of the Hunt (+2 ações) e One With the Land (move até 2, cura 1 cada, compra 1)
  const mh = R.brm5ResolveScheme(getCard('yennenga', 'Master of the Hunt'), { playerState: p1 });
  assert.equal(mh.actionsGained, 2);

  yen.hp = 10;
  a2.hp = 1;
  const owl = R.brm5ResolveScheme(getCard('yennenga', 'One With the Land'), {
    playerState: p1,
    heroFighter: yen,
    sidekicks: [a2],
    arena: jardins,
    choices: { allyMoves: { yen: 3, a2: 25 } }
  });
  assert.equal(owl.totalHealed, 2);
  assert.equal(yen.hp, 11);
  assert.equal(a2.hp, 2);
  assert.equal(owl.drawn, 1);
});

// ----------------------------------------------------------------------------
// BLOCO 6: IA TÁTICA SOLO & PRIVACIDADE 1v1 LOCAL
// ----------------------------------------------------------------------------
console.log('\n6) IA Tática Solo & 1v1 Local:');
test('IA: Terreno Elevado, Invocação de Clone, Maria Sangrenta 3 cartas/Broken Glass, Yennenga alocação, Aquiles troca, Contra-jogo e Handoff 1v1', () => {
  // Terreno elevado favorece nó 15 contra inimigo em 16
  assert.ok(AI.brm5BotScorePositionHighGround(jardins, 15, [16]) > AI.brm5BotScorePositionHighGround(jardins, 16, [15]));

  // Wukong bot invoca Clone mais perto do inimigo
  const sw = mkPlayer('sun_wukong');
  const wk = { id: 'wk', hp: 17, pos: 16 };
  const summon = AI.brm5BotChooseCloneSummon(sw, wk, 18, jardins, new Set([16]));
  assert.equal(summon.shouldSummon, true);
  assert.equal(summon.targetPos, 17); // adjacente a 16 e mais perto de 18!

  // Maria Sangrenta bot prioriza terminar com 3 cartas e guarda Speak Three Times para 3ª ação
  assert.ok(AI.brm5BotScoreBloodyMaryEndHand(3) > AI.brm5BotScoreBloodyMaryEndHand(4));
  const bm = mkPlayer('maria_sangrenta', { actionsTakenThisTurn: 2 });
  assert.ok(AI.brm5BotScoreBloodyMaryCardPlay(getCard('maria_sangrenta', 'Speak Three Times'), bm, jardins, 0) > 10);
  assert.equal(AI.brm5BotChooseBrokenGlassDelta(4), 1);
  assert.equal(AI.brm5BotChooseBrokenGlassDelta(2), -1);

  // Yennenga bot aloca dano para proteger a heroína respeitando PV
  const alloc = AI.brm5BotAllocateYennengaDamage(
    { id: 'yen', hp: 5, pos: 0 },
    [{ id: 'a1', hp: 2, pos: 6 }, { id: 'a2', hp: 2, pos: 32 }],
    3,
    jardins
  );
  assert.deepEqual(alloc, { a1: 2 });

  // Aquiles bot decide troca com Pátroclo
  assert.equal(AI.brm5BotShouldSwapPatroclus({ hp: 4 }, { hp: 6 }, 5, 4), true);
  assert.equal(AI.brm5BotShouldUseDoomSelfDamage({ hp: 6 }, 10, 4), true);

  // Contra-jogo (Ox Form boost e Taunting Laughter)
  const boostChoice = AI.brm5BotChooseOpponentBoostForForm([{ val: 1, boost: 4 }], 2, 7);
  assert.equal(boostChoice.shouldBoost, true);
  assert.equal(AI.brm5BotShouldDiscardForTauntingLaughter([{ val: 2, boost: 1 }], 4).shouldDiscard, true);

  // Privacidade 1v1 Local exige handoff quando o dono da escolha difere da tela visível
  assert.equal(AI.brm5RequiresLocalHandoff('B5_BONUS_ATTACK_DEFENSE', 2, 1), true);
  assert.equal(AI.brm5RequiresLocalHandoff('B5_BONUS_ATTACK_DEFENSE', 2, 2), false);
});

// ----------------------------------------------------------------------------
// BLOCO 7: MULTIPLAYER ONLINE 24H, TIMEOUT AUTO-RESOLVE & SAVE/RESUME
// ----------------------------------------------------------------------------
console.log('\n7) Multiplayer Online 24h, Timeout Auto-Resolve & Save/Resume:');
test('Online: getControllingSeat e brm5AutoResolveTimeout cobrem todos os 16 estados sem travar', () => {
  const states = Object.keys(ON.BETA5_ONLINE_STATES);
  assert.equal(states.length, 16);

  for (const stName of states) {
    const mockState = {
      activePlayer: 1,
      b5ChoiceOwnerSeat: 2,
      b5PendingDamage: 3,
      interactionState: stName,
      fighter1: { hp: 15, hand: [{ name: 'A' }], deck: [{ name: 'D' }] },
      fighter2: { hp: 15, hand: [{ name: 'B' }], deck: [{ name: 'E' }] }
    };
    const seat = ON.brm5GetControllingSeat(mockState);
    assert.ok(seat === 1 || seat === 2, `Assento inválido em ${stName}`);
    const resolved = ON.brm5AutoResolveTimeout(mockState);
    assert.equal(resolved.handled, true, `Timeout não tratado em ${stName}`);
    assert.notEqual(mockState.interactionState, stName, `Estado ${stName} não avançou após timeout!`);
  }
});

test('Online: putBottomDeck, mascaramento de mão por assento e Save/Resume round-trip', () => {
  const hand = [{ name: 'C1' }, { name: 'C2' }];
  const deck = [{ name: 'Topo' }];
  const opRes = ON.brm5ApplyServerOpponentOp(hand, deck, { type: 'putBottomDeck', index: 1 });
  assert.equal(opRes.applied, true);
  assert.equal(deck[0].name, 'C2');
  assert.equal(deck[deck.length - 1].name, 'Topo');

  // Mascaramento em Stolen Memories: ativo (seat 1) vê mão do seat 2; espectador (0) e seat 2 não vazam baralhos!
  const full = {
    activePlayer: 1,
    interactionState: 'B5_MARY_STOLEN_MEMORIES_PICK',
    fighter1: { hand: [{ name: 'M1' }], deck: [{ name: 'MD1' }] },
    fighter2: { hand: [{ name: 'O1' }], deck: [{ name: 'OD1' }] }
  };
  const viewP1 = ON.brm5MaskStateForSeat(full, 1);
  assert.equal(viewP1.fighter2.hand[0].name, 'O1'); // revelação legítima
  assert.equal(viewP1.fighter2.deck[0].hidden, true);
  const viewSpec = ON.brm5MaskStateForSeat(full, 0);
  assert.equal(viewSpec.fighter1.hand[0].hidden, true);
  assert.equal(viewSpec.fighter2.hand[0].hidden, true);

  // Save/Resume round-trip
  const orig = {
    heroId: 'aquiles',
    patroclusFallen: true,
    actionsTakenThisTurn: 2,
    turnStartPos: 15,
    clonesInReserve: 0,
    pendingBonusAttacks: [{ name: 'Relentless Assault', val: 3 }]
  };
  const serialized = ON.brm5SerializePlayerState(orig);
  const hydrated = ON.brm5HydratePlayerState(serialized);
  assert.deepEqual(hydrated, orig);
});

// ----------------------------------------------------------------------------
// BLOCO 8: HUD, BADGES, SVG DE TERRENO ELEVADO & CALIBRAÇÃO DE GRAFO
// ----------------------------------------------------------------------------
console.log('\n8) HUD, Badges, SVG de Terreno Elevado & Validação de Calibração:');
test('UI: Badges dos 4 heróis, SVG com 10 setas direcionais e grafo 100% conexo de Jardins Suspensos', () => {
  const achBadges = UI.brm5GetHeroHudBadges(
    { heroId: 'aquiles', patroclusFallen: true },
    { pos: 15 },
    [],
    jardins
  );
  assert.ok(achBadges.some((b) => b.id === 'achilles_fury'));
  assert.ok(achBadges.some((b) => b.id === 'high_ground_ready'));

  const maryBadges = UI.brm5GetHeroHudBadges(
    { heroId: 'maria_sangrenta', hand: [1, 2, 3], actionsTakenThisTurn: 3 },
    { pos: 0 },
    [],
    jardins
  );
  assert.ok(maryBadges.some((b) => b.id === 'mary_hand_3'));
  assert.ok(maryBadges.some((b) => b.id === 'mary_action_counter'));

  const svg = UI.brm5BuildHighGroundSvg(jardins);
  assert.ok(svg.includes('b5-high-ground-overlay'));
  assert.equal((svg.match(/class="b5-high-ground-arrow"/g) || []).length, jardins.highGroundEdges.length);

  const cal = UI.brm5ValidateArenaCalibration(jardins);
  assert.equal(cal.ok, true, `Erros de calibração: ${cal.errors.join(', ')}`);
  assert.equal(cal.nodeCount, 33);
});

// ----------------------------------------------------------------------------
// BLOCO 9: OS 5 EDGE CASES OFICIAIS DO VOLUME 2
// ----------------------------------------------------------------------------
console.log('\n9) Edge Cases Oficiais (Volume 2):');
test('Edge Cases: Clones voltam à reserva, Bloody Reprise sem defesa + Terreno Elevado, Fúria no Ataque Bônus, Yennenga em Esquema/Fadiga, Stallion Charge seguro', () => {
  // 1) Sun Wukong: Clone morre e volta à reserva (pode ser re-invocado!)
  const pWk = mkPlayer('sun_wukong');
  const wk = { id: 'wk', hp: 17, maxHp: 17, pos: 16, isSidekick: false };
  const s1 = R.brm5SummonCloneAtTurnStart(pWk, wk, 15, jardins, new Set([16]));
  assert.equal(s1.summoned, true);
  assert.equal(pWk.clonesInReserve, 2);
  R.brm5ApplyDamageToFighter({ targetPlayer: pWk, targetFighter: s1.clone, damage: 1 });
  assert.equal(pWk.sidekicks.length, 0);
  assert.equal(pWk.clonesInReserve, 3);
  const s2 = R.brm5SummonCloneAtTurnStart(pWk, wk, 17, jardins, new Set([16]));
  assert.equal(s2.summoned, true);
  assert.equal(pWk.clonesInReserve, 2);

  // 2) Bloody Reprise SEM defesa oponente dispara com val 0 -> em Terreno Elevado [15 -> 16] causa 1 de dano!
  const pMary = mkPlayer('maria_sangrenta');
  const pOpp = mkPlayer('aquiles');
  const mary = { id: 'mary', hp: 16, pos: 15, isSidekick: false };
  const opp = { id: 'opp', hp: 18, pos: 16, isSidekick: false };
  const reqNoDef = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pMary,
    defenderPlayer: pOpp,
    attackerFighter: mary,
    defenderFighter: opp,
    attackCard: getCard('maria_sangrenta', 'Bloody Requiem'),
    defenseCard: null,
    attackerAllies: [mary],
    defenderAllies: [opp]
  });
  assert.equal(reqNoDef.bonusAttack.name, 'Bloody Reprise');
  assert.equal(reqNoDef.bonusAttack.val, 0);
  const repriseRes = R.brm5ResolveBonusAttack({
    arena: jardins,
    attackerPlayer: pMary,
    defenderPlayer: pOpp,
    attackerFighter: mary,
    defenderFighter: opp,
    defenseCard: null,
    attackerAllies: [mary],
    defenderAllies: [opp]
  });
  assert.equal(repriseRes.atkVal, 1); // 0 + 1 Terreno Elevado!
  assert.equal(repriseRes.combatDamageToDefender, 1);

  // 3) Fúria de Aquiles (+2) e Terreno Elevado (+1) somam no Ataque Bônus Relentless Assault (3 + 2 + 1 = 6)!
  const pAch = mkPlayer('aquiles', { patroclusFallen: true });
  const ach = { id: 'ach', hp: 18, pos: 15, isSidekick: false };
  const opp2 = { id: 'opp2', hp: 18, pos: 16, isSidekick: false };
  R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pAch,
    defenderPlayer: pOpp,
    attackerFighter: ach,
    defenderFighter: opp2,
    attackCard: getCard('aquiles', 'Test for Weakness'),
    defenseCard: null,
    attackerAllies: [ach],
    defenderAllies: [opp2]
  });
  const relRes = R.brm5ResolveBonusAttack({
    arena: jardins,
    attackerPlayer: pAch,
    defenderPlayer: pOpp,
    attackerFighter: ach,
    defenderFighter: opp2,
    defenseCard: null,
    attackerAllies: [ach],
    defenderAllies: [opp2]
  });
  assert.equal(relRes.atkVal, 6); // 3 Relentless + 2 Fúria + 1 Terreno Elevado!

  // 4) Yennenga redireciona dano de Esquema (Spear Throw) e Fadiga para Arqueiras na mesma zona!
  const pYen = mkPlayer('yennenga');
  const yen = { id: 'yen', hp: 15, maxHp: 15, pos: 0, isSidekick: false };
  const a1 = { id: 'a1', hp: 2, maxHp: 2, pos: 6, isSidekick: true };
  const sp = R.brm5ResolveScheme(getCard('aquiles', 'Spear Throw'), {
    playerState: pAch,
    heroFighter: { id: 'ach', hp: 18, pos: 13 }, // compartilha 'pink' com 0 e 6
    opponentState: pYen,
    opponentAllies: [yen, a1],
    targetFighter: yen,
    arena: jardins,
    choices: { yennengaDamageAllocation: { a1: 2 } }
  });
  assert.equal(sp.redirectedTotal, 2);
  assert.equal(yen.hp, 15);
  assert.equal(a1.hp, 0);

  // 5) Stallion Charge rejeita destino ocupado e NÃO duplica dano ao cruzar o mesmo inimigo 2×!
  const yen2 = { id: 'yen2', hp: 15, pos: 7, isSidekick: false };
  const enemy = { id: 'e1', hp: 10, pos: 8, isSidekick: false };
  const blocked = R.brm5ValidateAndResolveStallionCharge({
    yennengaFighter: yen2,
    pathNodeIds: [8], // termina em cima do inimigo em 8 -> INVÁLIDO!
    opposingFighters: [enemy],
    allOccupiedNodes: new Set([7, 8]),
    arena: jardins
  });
  assert.equal(blocked.valid, false);
  assert.equal(yen2.pos, 7);

  // Passa por 8, vai a 9, volta por 8 e termina em 14 (vazio): enemy só toma 1 dano!
  const loopPath = R.brm5ValidateAndResolveStallionCharge({
    yennengaFighter: yen2,
    pathNodeIds: [8, 9, 8, 7, 14],
    opposingFighters: [enemy],
    allOccupiedNodes: new Set([7, 8]),
    arena: jardins
  });
  assert.equal(loopPath.valid, true);
  assert.equal(loopPath.hitsCount, 1);
  assert.equal(enemy.hp, 9);
  assert.equal(yen2.pos, 14);
});

console.log('\n--------------------------------------------------------------------');
console.log(`  RESULTADO FINAL SUÍTE BETA 5.0: ${passed}/${passed} BLOCOS PASS (49/49 CARTAS)`);
console.log('--------------------------------------------------------------------\n');
