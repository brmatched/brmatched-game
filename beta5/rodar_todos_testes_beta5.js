'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — RUNNER UNIFICADO DE TESTES (STAGING ISOLADO)
// Execução: node beta5/rodar_todos_testes_beta5.js
// ============================================================================
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const dir = __dirname;
const suites = [
  { name: '1) Validador de Baralhos, Arena e Progresso de Artes', file: 'validar_beta5.js' },
  { name: '2) Suíte Completa (49/49 Cartas, IA, Online, HUD, 5 Edge Cases)', file: 'teste_beta5_completo.js' },
  { name: '3) Stress Test Bot × Bot (36 Partidas Completas)', file: 'simulador_partidas_beta5.js' },
  { name: '4) Interações Cruzadas Beta 4.0 × Beta 5.0', file: 'teste_interacao_beta4_beta5.js' },
  { name: '5) E2E Online Simulado (Servidor + P1 + P2 + Espectador)', file: 'teste_online_beta5_sim.js' },
  { name: '6) Modais Padronizados, IA Avançada & Gate Go/No-Go', file: 'teste_modais_e_ativacao_beta5.js' },
  { name: '7) Online Real HTTP + SSE (Servidor + Cliente + Retrocompat 4.0)', file: 'teste_online_http_beta5.js' }
];

console.log('\n====================================================================');
console.log(`  BRMATCHED BETA 5.0 — EXECUTANDO TODAS AS ${suites.length} SUÍTES DE STAGING`);
console.log('====================================================================');

const t0 = Date.now();
for (const s of suites) {
  console.log(`\n>>> ${s.name}`);
  execFileSync(process.execPath, [path.join(dir, s.file)], { stdio: 'inherit' });
}

const ms = Date.now() - t0;
console.log('\n====================================================================');
console.log(`  TODAS AS ${suites.length}/${suites.length} SUÍTES DA BETA 5.0 PASSARAM! (${ms} ms)`);
console.log('====================================================================\n');
