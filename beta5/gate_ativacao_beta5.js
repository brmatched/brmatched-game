'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — VERIFICADOR GO / NO-GO DE ATIVAÇÃO (STAGING)
// Checa automaticamente se 100% dos critérios estão cumpridos antes de ativar
// a Beta 5.0 no jogo e (só por último!) anunciar no site.
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const {
  BETA5_HEROES_DATA,
  BETA5_MARCADORES_ARTS,
  BETA5_ARENAS_DATA
} = require('./dados_beta5.js');
const UI = require('./ui_hud_beta5.js');

function brm5EvaluateActivationGate(appRoot = path.resolve(__dirname, '..')) {
  const requiredArts = new Set();
  for (const h of BETA5_HEROES_DATA) {
    for (const p of [h.iconImg, h.cardBack, h.abilityCard, h.sidekick?.iconImg]) {
      if (p) requiredArts.add(p);
    }
    for (const c of h.cards) {
      if (c.img) requiredArts.add(c.img);
    }
  }
  for (const p of Object.values(BETA5_MARCADORES_ARTS)) requiredArts.add(p);

  const jardins = BETA5_ARENAS_DATA.jardins_suspensos;
  for (const p of [jardins.image, jardins.bgImage, jardins.handArenaImage]) {
    if (p) requiredArts.add(p);
  }

  const missingArts = [...requiredArts].filter((rel) => !fs.existsSync(path.join(appRoot, rel)));
  const cal = UI.brm5ValidateArenaCalibration(jardins);

  const checks = {
    decksComplete: BETA5_HEROES_DATA.length === 4 && BETA5_HEROES_DATA.every((h) => h.cards.reduce((a, c) => a + c.count, 0) === 30),
    arenaGraphConnected: cal.ok,
    arenaCalibratedOnFinalArt: Boolean(jardins.calibrated && jardins.ready),
    allArtsPresent: missingArts.length === 0
  };

  const readyToActivateInGame = Object.values(checks).every(Boolean);

  return {
    readyToActivateInGame,
    readyToPublishOnSite: false, // Só vira true após ativação no jogo + testes no Render + aprovação final do criador!
    artsFound: requiredArts.size - missingArts.length,
    artsTotal: requiredArts.size,
    missingArtsCount: missingArts.length,
    checks
  };
}

if (require.main === module) {
  const rep = brm5EvaluateActivationGate();
  console.log('\n====================================================================');
  console.log('  BRMATCHED BETA 5.0 — CHECKLIST GO / NO-GO DE ATIVAÇÃO');
  console.log('====================================================================');
  console.log(`  • 4 Baralhos (120 cartas / 49 únicas): ${rep.checks.decksComplete ? 'OK' : 'PENDENTE'}`);
  console.log(`  • Grafo de Jardins Suspensos conexo:   ${rep.checks.arenaGraphConnected ? 'OK' : 'PENDENTE'}`);
  console.log(`  • Artes prontas nas pastas:            ${rep.artsFound}/${rep.artsTotal} (${rep.checks.allArtsPresent ? 'OK' : 'AGUARDANDO ARTES'})`);
  console.log(`  • Calibração sobre a arte final:       ${rep.checks.arenaCalibratedOnFinalArt ? 'OK' : 'AGUARDANDO ARTE DO MAPA'}`);
  console.log(`  ------------------------------------------------------------------`);
  console.log(`  • Status Jogo: ${rep.readyToActivateInGame ? 'LIBERADO PARA ATIVAR' : 'EM STAGING (aguardando artes & calibração)'}`);
  console.log(`  • Status Site: BLOQUEADO ATÉ APROVAÇÃO FINAL (Beta 4.0 intacto)`);
  console.log('====================================================================\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { brm5EvaluateActivationGate };
}
