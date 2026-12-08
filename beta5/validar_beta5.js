'use strict';
// ============================================================================
// BRMATCHED — VALIDADOR & TESTES UNITÁRIOS DA BETA 5.0 (STAGING ISOLADO)
// Execução: node beta5/validar_beta5.js
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const appRoot = path.resolve(__dirname, '..');
const {
  BETA5_VERSION_TARGET,
  BETA5_STATUS,
  BETA5_HABILIDADES_ARTS,
  BETA5_MARCADORES_ARTS,
  BETA5_HEROES_DATA,
  BETA5_ARENAS_DATA
} = require('./dados_beta5.js');
const R = require('./regras_beta5.js');

const VALID_TYPES = new Set(['ATAQUE', 'DEFESA', 'VERSATIL', 'ESQUEMA']);
const VALID_WHO = new Set(['HERO', 'SIDEKICK', 'ANY']);

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  [OK] ${name}`);
}

console.log(`\n====================================================================`);
console.log(`  BRMATCHED ${BETA5_VERSION_TARGET} — VALIDAÇÃO DE STAGING (${BETA5_STATUS})`);
console.log(`====================================================================\n`);

console.log('1) Integridade dos 4 Baralhos (120 cartas):');
test('Exatamente 4 heróis no Volume 2', () => {
  assert.equal(BETA5_HEROES_DATA.length, 4);
  assert.deepEqual(
    BETA5_HEROES_DATA.map((h) => h.id),
    ['aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga']
  );
});

for (const hero of BETA5_HEROES_DATA) {
  test(`Baralho de ${hero.name} tem exatamente 30 cartas válidas`, () => {
    const total = hero.cards.reduce((acc, c) => acc + c.count, 0);
    assert.equal(total, 30, `${hero.name} somou ${total} cartas (esperado 30)`);
    const names = new Set();
    for (const c of hero.cards) {
      assert.ok(c.name && c.titlePt, `Carta sem nome em ${hero.name}`);
      assert.ok(!names.has(c.name), `Carta duplicada em ${hero.name}: ${c.name}`);
      names.add(c.name);
      assert.ok(VALID_TYPES.has(c.type), `Tipo inválido ${c.type} em ${c.name}`);
      assert.ok(VALID_WHO.has(c.who), `Who inválido ${c.who} em ${c.name}`);
      assert.equal(typeof c.val, 'number');
      assert.equal(typeof c.boost, 'number');
      assert.ok(c.img && c.img.startsWith('BARALHOS/'), `Caminho de imagem inválido em ${c.name}`);
    }
  });
}

console.log('\n2) Integridade da Arena Jardins Suspensos & Terreno Elevado (+1):');
const jardins = BETA5_ARENAS_DATA.jardins_suspensos;

test('Jardins Suspensos possui 33 espaços e 8 zonas distintas', () => {
  assert.equal(jardins.nodes.length, 33);
  const zonas = new Set();
  for (const n of jardins.nodes) {
    for (const z of n.zones) zonas.add(z);
  }
  assert.equal(zonas.size, 8);
  assert.equal(jardins.startNodes.length, 2);
});

test('Todas as setas de Terreno Elevado conectam espaços adjacentes válidos', () => {
  assert.ok(jardins.highGroundEdges.length > 0);
  for (const [fromId, toId] of jardins.highGroundEdges) {
    assert.ok(R.brm5GetNode(jardins, fromId), `Nó origem inexistente: ${fromId}`);
    assert.ok(R.brm5GetNode(jardins, toId), `Nó destino inexistente: ${toId}`);
    assert.ok(
      R.brm5IsAdjacent(jardins, fromId, toId),
      `Seta [${fromId} -> ${toId}] não corresponde a uma aresta adjacente`
    );
  }
});

test('Terreno Elevado concede +1 apenas na direção da seta (nunca ao contrário)', () => {
  const [highNode, lowNode] = jardins.highGroundEdges[0];
  assert.equal(R.brm5GetHighGroundBonus(jardins, highNode, lowNode), 1);
  assert.equal(R.brm5GetHighGroundBonus(jardins, lowNode, highNode), 0);
  assert.equal(R.brm5GetHighGroundBonus(jardins, 0, 1), 0);
});

console.log('\n3) Testes das Regras Exclusivas dos 4 Heróis:');

test('Aquiles: queda de Pátroclo descarta 2 aleatórias, ativa +2 ATK e compra ao vencer', () => {
  const st = {
    ...R.brm5CreateHeroRuntimeState('aquiles'),
    hand: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    discard: []
  };
  const achilles = { isSidekick: false, hp: 18, pos: 5 };
  const patroclus = { isSidekick: true, hp: 6, pos: 6 };

  assert.equal(R.brm5GetAchillesAttackBonus(st, achilles), 0);
  const res = R.brm5OnPatroclusDefeated(st, () => 0);
  assert.equal(res.triggered, true);
  assert.equal(res.discarded.length, 2);
  assert.equal(st.hand.length, 1);
  assert.equal(st.discard.length, 2);
  assert.equal(R.brm5GetAchillesAttackBonus(st, achilles), 2);
  assert.equal(R.brm5GetAchillesAttackBonus(st, patroclus), 0);
  assert.equal(R.brm5OnAchillesCombatWin(st, achilles).draw, 1);
  // Não dispara duas vezes
  assert.equal(R.brm5OnPatroclusDefeated(st).triggered, false);
});

test("Aquiles: Under Achilles' Helm troca posição com Pátroclo e muda o defensor", () => {
  const achilles = { id: 'achilles', hp: 18, pos: 10 };
  const patroclus = { id: 'patroclus', hp: 6, pos: 14 };
  const res = R.brm5ResolveUnderAchillesHelm(achilles, patroclus);
  assert.equal(res.swapped, true);
  assert.equal(res.newDefender.id, 'patroclus');
  assert.equal(achilles.pos, 14);
  assert.equal(patroclus.pos, 10);
});

test('Aquiles: The Day of Your Doom e Test for Weakness (Relentless Assault)', () => {
  const patroclus = { hp: 4 };
  const doom = R.brm5ResolveTheDayOfYourDoom(patroclus, true);
  assert.equal(doom.attackValue, 5);
  assert.equal(patroclus.hp, 2);
  const testWeakness = BETA5_HEROES_DATA[0].cards.find((c) => c.name === 'Test for Weakness');
  const bonus = R.brm5GetBonusAttackSpec(testWeakness);
  assert.equal(bonus.name, 'Relentless Assault');
  assert.equal(bonus.val, 3);
});

test('Maria Sangrenta: exatamente 3 cartas no início do turno concede +1 ação', () => {
  const st3 = { ...R.brm5CreateHeroRuntimeState('maria_sangrenta'), hand: [1, 2, 3], actionsLeft: 2 };
  const res3 = R.brm5OnBloodyMaryTurnStart(st3);
  assert.equal(res3.triggered, true);
  assert.equal(st3.actionsLeft, 3);

  const st4 = { ...R.brm5CreateHeroRuntimeState('maria_sangrenta'), hand: [1, 2, 3, 4], actionsLeft: 2 };
  const res4 = R.brm5OnBloodyMaryTurnStart(st4);
  assert.equal(res4.triggered, false);
  assert.equal(st4.actionsLeft, 2);
});

test('Maria Sangrenta: Speak Three Times, Jump Scare, Mirror Image, Broken Glass e Bloody Requiem', () => {
  const bm = BETA5_HEROES_DATA[1];
  const speak3 = bm.cards.find((c) => c.name === 'Speak Three Times');
  assert.equal(R.brm5EvalBloodyMaryCardValue(speak3, { isThirdAction: false }), 3);
  assert.equal(R.brm5EvalBloodyMaryCardValue(speak3, { isThirdAction: true }), 7);

  const jumpScare = bm.cards.find((c) => c.name === 'Jump Scare');
  // Nó 0 (pink) e nó 32 (light_gray) não compartilham zonas -> valor 6
  assert.equal(
    R.brm5EvalBloodyMaryCardValue(jumpScare, { arena: jardins, turnStartPos: 0, currentPos: 32 }),
    6
  );
  // Nó 0 (pink) e nó 6 (pink) compartilham zona -> valor 3
  assert.equal(
    R.brm5EvalBloodyMaryCardValue(jumpScare, { arena: jardins, turnStartPos: 0, currentPos: 6 }),
    3
  );

  const mirror = bm.cards.find((c) => c.name === 'Mirror Image');
  assert.equal(R.brm5EvalBloodyMaryCardValue(mirror, { opponentPrintedVal: 5 }), 5);

  const broken = bm.cards.find((c) => c.name === 'Broken Glass');
  assert.equal(R.brm5EvalBloodyMaryCardValue(broken, { brokenGlassDelta: 1 }), 4);
  assert.equal(R.brm5ResolveBrokenGlassAfterCombat(4, 4).damageToOpponent, 2);
  assert.equal(R.brm5ResolveBrokenGlassAfterCombat(4, 3).triggered, false);

  const requiem = bm.cards.find((c) => c.name === 'Bloody Requiem');
  const reprise = R.brm5GetBonusAttackSpec(requiem, { opponentPlayedDefense: true, opponentPrintedVal: 4 });
  assert.equal(reprise.name, 'Bloody Reprise');
  assert.equal(reprise.val, 4);
});

test('Sun Wukong: começa com 3 Clones em reserva, sofre 1 dano para invocar em espaço adjacente vazio', () => {
  const st = { ...R.brm5CreateHeroRuntimeState('sun_wukong'), sidekicks: [] };
  const wukong = { id: 'wukong', hp: 17, maxHp: 17, pos: 16 };
  const occupied = new Set([16, 15]);
  assert.equal(st.clonesInReserve, 3);
  assert.equal(R.brm5CanSummonCloneAtTurnStart(st, wukong, jardins, occupied), true);

  // Espaço ocupado (15) deve falhar
  assert.equal(R.brm5SummonCloneAtTurnStart(st, wukong, 15, jardins, occupied).summoned, false);
  // Espaço adjacente vazio (17) deve invocar
  const res = R.brm5SummonCloneAtTurnStart(st, wukong, 17, jardins, occupied);
  assert.equal(res.summoned, true);
  assert.equal(wukong.hp, 16);
  assert.equal(st.clonesInReserve, 2);
  assert.equal(st.sidekicks.length, 1);
  assert.equal(st.sidekicks[0].pos, 17);
});

test('Sun Wukong: Infinite Strikes, Phoenix Form, Golden Chain Mail, 72 Transformations e Ruyi Jingu Bang', () => {
  const wukong = { id: 'wukong', hp: 12, maxHp: 17, pos: 16 };
  const c1 = { id: 'clone_1', hp: 1, pos: 15 };
  const c2 = { id: 'clone_2', hp: 1, pos: 23 };
  // Defensor na casa 16 tem c1 (15) e c2 (23) adjacentes -> 2 + 2 = 4 (com atacante wukong excluído)
  assert.equal(R.brm5GetInfiniteStrikesValue('wukong', 16, [wukong, c1, c2], jardins), 4);

  const heal = R.brm5ResolvePhoenixFormHeal(wukong, [c1, c2]);
  assert.equal(heal.healed, 2);
  assert.equal(wukong.hp, 14);

  const mail = R.brm5ResolveGoldenChainMail(3);
  assert.equal(mail.damageToDefender, 0);
  assert.equal(mail.reflectedDamageToAttacker, 3);

  const sw = BETA5_HEROES_DATA[2];
  const ruyi = sw.cards.find((c) => c.name === 'Ruyi Jingu Bang');
  assert.equal(R.brm5GetBonusAttackSpec(ruyi, { opponentPlayedDefense: false }), null);
  assert.equal(R.brm5GetBonusAttackSpec(ruyi, { opponentPlayedDefense: true }).val, 4);

  const ox = sw.cards.find((c) => c.name === 'Ox Form');
  const sly = sw.cards.find((c) => c.name === 'Sly Monkey');
  assert.equal(R.brm5Get72TransformationsTargets([sly, ox]).length, 1);
});

test('Yennenga: redireciona dano para Arqueiras na mesma zona respeitando limite de PV', () => {
  const yennenga = { id: 'yennenga', hp: 15, pos: 0 }; // zona pink
  const a1 = { id: 'arqueira_1', hp: 2, pos: 6 }; // zona pink (elegível)
  const a2 = { id: 'arqueira_2', hp: 2, pos: 32 }; // zona light_gray (fora da zona!)

  // Tentar redirecionar para a2 (outra zona) deve ser rejeitado
  const badZone = R.brm5DistributeYennengaDamage(yennenga, [a1, a2], 4, { arqueira_2: 1 }, jardins);
  assert.equal(badZone.valid, false);

  // Tentar atribuir 3 de dano a uma Arqueira com 2 PV deve ser rejeitado
  const badHp = R.brm5DistributeYennengaDamage(yennenga, [a1, a2], 4, { arqueira_1: 3 }, jardins);
  assert.equal(badHp.valid, false);

  // Atribuir 2 para a1 (derrota a1) e Yennenga toma os 2 restantes
  const ok = R.brm5DistributeYennengaDamage(yennenga, [a1, a2], 4, { arqueira_1: 2 }, jardins);
  assert.equal(ok.valid, true);
  assert.equal(ok.damageToYennenga, 2);
  assert.equal(a1.hp, 0);
  assert.equal(yennenga.hp, 13);
});

test('Yennenga: Jaws of the Beast, Divide and Conquer, Rain of Arrows e Stallion Charge', () => {
  const yen = BETA5_HEROES_DATA[3];
  const jaws = yen.cards.find((c) => c.name === 'Jaws of the Beast');
  // Nó 2 tem 2 zonas (green, blue) -> 3 + 2 = 5
  assert.equal(R.brm5EvalYennengaCardValue(jaws, { arena: jardins, defenderPos: 2 }), 5);

  const div = yen.cards.find((c) => c.name === 'Divide and Conquer');
  // Arqueira no nó 32 (light_gray) e Yennenga no nó 0 (pink) -> fora da zona = 4
  assert.equal(R.brm5EvalYennengaCardValue(div, { arena: jardins, fighterPos: 32, yennengaPos: 0 }), 4);
  // Na mesma zona (pink) -> 2
  assert.equal(R.brm5EvalYennengaCardValue(div, { arena: jardins, fighterPos: 6, yennengaPos: 0 }), 2);

  const rain = yen.cards.find((c) => c.name === 'Rain of Arrows');
  assert.equal(R.brm5GetBonusAttackSpec(rain).val, 3);

  const hits = R.brm5CountStallionChargeHits(
    [1, 2, 3, 4],
    [
      { id: 'e1', hp: 5, pos: 2 },
      { id: 'e2', hp: 5, pos: 4 },
      { id: 'e3', hp: 5, pos: 10 }
    ]
  );
  assert.equal(hits.length, 2);
});

console.log(`\n4) Progresso das Artes da Beta 5.0 (Checklist Automático):`);
const assetGroups = [];

for (const hero of BETA5_HEROES_DATA) {
  const list = [
    hero.iconImg,
    hero.cardBack,
    hero.abilityCard,
    hero.sidekick?.iconImg,
    ...hero.cards.map((c) => c.img)
  ].filter(Boolean);
  assetGroups.push({ label: `Herói: ${hero.name}`, files: [...new Set(list)] });
}

assetGroups.push({
  label: 'Marcadores de Vida (Beta 5.0)',
  files: Object.values(BETA5_MARCADORES_ARTS)
});

for (const arena of Object.values(BETA5_ARENAS_DATA)) {
  if (arena.isTemplateSlot) continue;
  const files = [arena.image, arena.bgImage, arena.handArenaImage].filter(Boolean);
  assetGroups.push({ label: `Arena: ${arena.name}`, files });
}

let totalAssets = 0;
let foundAssets = 0;
for (const g of assetGroups) {
  const present = g.files.filter((rel) => fs.existsSync(path.join(appRoot, rel)));
  totalAssets += g.files.length;
  foundAssets += present.length;
  const pct = g.files.length ? Math.round((present.length / g.files.length) * 100) : 0;
  console.log(`  - ${g.label}: ${present.length}/${g.files.length} artes prontas (${pct}%)`);
}

console.log(`\n--------------------------------------------------------------------`);
console.log(`  RESUMO BETA 5.0 STAGING:`);
console.log(`  • Testes de dados & regras: ${passed}/${passed} PASS`);
console.log(`  • Artes detectadas: ${foundAssets}/${totalAssets}`);
console.log(`  • Status no jogo ao vivo / site: ISOLADO (Beta 4.0 intacto)`);
console.log(`--------------------------------------------------------------------\n`);
