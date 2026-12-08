'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — TESTES DOS 6 MODAIS, IA DE DEFESA/ESQUEMAS & GATE GO/NO-GO
// Execução: node beta5/teste_modais_e_ativacao_beta5.js
// ============================================================================
const assert = require('node:assert/strict');
const M = require('./modais_beta5.js');
const AI = require('./ia_beta5.js');
const { brm5EvaluateActivationGate } = require('./gate_ativacao_beta5.js');
const { BETA5_HEROES_DATA, BETA5_ARENAS_DATA } = require('./dados_beta5.js');

const jardins = BETA5_ARENAS_DATA.jardins_suspensos;
const heroById = Object.fromEntries(BETA5_HEROES_DATA.map((h) => [h.id, h]));

let passed = 0;
function test(label, fn) {
  fn();
  passed += 1;
  console.log(`  [OK] ${label}`);
}

console.log('\n====================================================================');
console.log('  BRMATCHED BETA 5.0 — MODAIS, IA AVANÇADA & GATE GO / NO-GO');
console.log('====================================================================\n');

test('Modais: todos os 6 builders geram estrutura válida, role="dialog" e sanitizam HTML (XSS-safe)', () => {
  const m1 = M.brm5BuildWukongCloneModal({ wukongHp: 14, clonesInReserve: 2, validSpacesCount: 3 });
  assert.equal(m1.canConfirm, true);
  assert.ok(m1.html.includes('role="dialog"'));

  const m1Blocked = M.brm5BuildWukongCloneModal({ wukongHp: 1, clonesInReserve: 2, validSpacesCount: 3 });
  assert.equal(m1Blocked.canConfirm, false);
  assert.ok(m1Blocked.html.includes('disabled'));

  const m2 = M.brm5BuildYennengaSplitDamageModal({
    incomingDamage: 5,
    yennengaHp: 10,
    eligibleArchers: [{ id: 'a1', name: '<script>x</script>', hp: 2 }],
    sourceLabel: 'Olhar de Pedra'
  });
  assert.equal(m2.maxAbsorb, 2);
  assert.ok(!m2.html.includes('<script>')); // XSS bloqueado!

  const m3 = M.brm5BuildBrokenGlassModal({ opponentCurrentVal: 4 });
  assert.equal(m3.options.find((o) => o.delta === 1).matches, true);
  assert.ok(m3.html.includes('EMPATA!'));

  const m4 = M.brm5BuildAchillesHelmModal({ achillesHp: 9, patroclusHp: 6 });
  assert.equal(m4.actions.length, 2);

  const m5 = M.brm5BuildBonusAttackModal({
    bonusName: 'Relentless Assault',
    bonusTitlePt: 'Ataque Implacável',
    bonusVal: 3,
    highGroundBonus: 1,
    achillesBonus: 2,
    defenderName: 'Maria Sangrenta'
  });
  assert.equal(m5.totalPreview, 6);
  assert.ok(m5.html.includes('Terreno Elevado'));

  const m6 = M.brm5BuildOpponentChoiceModal({
    stateType: 'B5_WUKONG_TAUNT_CHOICE',
    cardTitlePt: 'Risada Provocadora',
    promptText: 'Descartar 1 carta ou ter o valor da defesa ignorado?',
    confirmLabel: 'DESCARTAR 1 CARTA',
    declineLabel: 'IGNORAR DEFESA'
  });
  assert.equal(m6.type, 'B5_WUKONG_TAUNT_CHOICE');
});

test('IA de Defesa e Esquemas: prioriza Golden Chain Mail contra ataques fortes, Mirror Image e Closer Than She Appears', () => {
  const wkCards = [
    heroById.sun_wukong.cards.find((c) => c.name === 'Sly Monkey'),
    heroById.sun_wukong.cards.find((c) => c.name === 'Golden Chain Mail')
  ];
  const defIdx = AI.brm5BotChooseBestDefenseCard({ heroId: 'sun_wukong', sidekicks: [] }, { hp: 15, isSidekick: false }, wkCards, 6);
  assert.equal(wkCards[defIdx].name, 'Golden Chain Mail');

  const bmCards = [
    heroById.maria_sangrenta.cards.find((c) => c.name === 'Evade'),
    heroById.maria_sangrenta.cards.find((c) => c.name === 'Mirror Image')
  ];
  const bmDef = AI.brm5BotChooseBestDefenseCard({ heroId: 'maria_sangrenta', sidekicks: [] }, { hp: 14, isSidekick: false }, bmCards, 6);
  assert.equal(bmCards[bmDef].name, 'Mirror Image');

  const bmScheme = AI.brm5BotChooseBestScheme(
    {
      heroId: 'maria_sangrenta',
      actionsTakenThisTurn: 1,
      hand: [
        heroById.maria_sangrenta.cards.find((c) => c.name === 'Stolen Memories'),
        heroById.maria_sangrenta.cards.find((c) => c.name === 'Closer Than She Appears')
      ]
    },
    { pos: 0, hp: 16, maxHp: 16 },
    [],
    { pos: 1 },
    jardins
  );
  assert.equal(bmScheme, 1); // Closer Than She Appears priorizado para chegar na 3ª ação!
});

test('Gate Go/No-Go: 72/72 artes + calibração OK liberam ativação no jogo, mantendo site bloqueado até aprovação', () => {
  const rep = brm5EvaluateActivationGate();
  assert.equal(rep.checks.decksComplete, true);
  assert.equal(rep.checks.arenaGraphConnected, true);
  assert.equal(rep.checks.allArtsPresent, true);
  assert.equal(rep.checks.arenaCalibratedOnFinalArt, true);
  assert.equal(rep.readyToActivateInGame, true);
  assert.equal(rep.readyToPublishOnSite, false);
  assert.equal(rep.artsTotal, 72);
  assert.equal(rep.artsFound, 72);
});

console.log('\n--------------------------------------------------------------------');
console.log(`  MODAIS, IA AVANÇADA & GATE GO/NO-GO: ${passed}/${passed} PASS`);
console.log('--------------------------------------------------------------------\n');
