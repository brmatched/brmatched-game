'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const requiredFiles = [
  'index.html', 'dados.js', 'engine.js', 'style.css', 'brm_ui_theme_v4.css',
  'graficos.js', 'online_multiplayer.js', 'online_multiplayer.css', 'partidas.js',
  'beta5/regras_beta5.js', 'beta5/ia_beta5.js', 'beta5/online_sync_beta5.js',
  'beta5/online_client_beta5.js', 'beta5/ui_hud_beta5.js', 'beta5/ui_hud_beta5.css',
  'beta5/modais_beta5.js', 'beta5/engine_beta5_bridge.js',
  'multiplayer-server/server.js', 'electron/main.cjs', 'electron/preload.cjs'
];
const requiredFolders = ['BARALHOS', 'LAYOUT', 'LAYOUT/HABILIDADES', 'LAYOUT/MARCADORES', 'SONS', 'MAPAS_BETA', 'beta5'];

const missingFiles = requiredFiles.filter(f => !fs.existsSync(path.join(root, f)));
const missingFolders = requiredFolders.filter(f => !fs.existsSync(path.join(root, f)));

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'dados.js'), 'utf8'), ctx);
const heroes = vm.runInContext('HEROES_DATA', ctx);
const arenas = vm.runInContext('ARENAS_DATA', ctx);
const habs = vm.runInContext('HABILIDADES_ARTS', ctx);

const assets = new Set();
for (const p of Object.values(habs)) assets.add(p);
for (const h of heroes) {
  for (const p of [h.iconImg, h.cardBack, h.abilityCard, h.sidekick?.iconImg]) if (p) assets.add(p);
  for (const c of h.cards) if (c.img) assets.add(c.img);
}
for (const a of Object.values(arenas)) {
  if (a.image) assets.add(a.image);
  if (a.bgImage) assets.add(a.bgImage);
  if (a.handArenaImage) assets.add(a.handArenaImage);
}
// 5 marcadores de vida da Beta 5.0 (sem marcador para Clones nem Arqueiras)
for (const m of [
  'LAYOUT/MARCADORES/aquiles_marcador.png',
  'LAYOUT/MARCADORES/patroclo_marcador.png',
  'LAYOUT/MARCADORES/bloodymary_marcador.png',
  'LAYOUT/MARCADORES/sunwukong_marcador.png',
  'LAYOUT/MARCADORES/yennenga_marcador.png'
]) assets.add(m);

const missingAssets = [...assets].filter(p => !fs.existsSync(path.join(root, p)));

const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const refs = [...indexHtml.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(m => m[1]);
const missingRefs = refs.filter(r => !/^https?:/i.test(r) && !fs.existsSync(path.join(root, r)));

const totalCopies = heroes.reduce((s, h) => s + h.cards.reduce((a, c) => a + c.count, 0), 0);

console.log('\nBRMATCHED 5.0.0 — CHECAGEM DE INTEGRAÇÃO BETA 5.0');
console.log(`Arquivos obrigatórios: ${missingFiles.length ? 'FALTA ' + missingFiles.join(', ') : 'OK (' + requiredFiles.length + '/' + requiredFiles.length + ')'}`);
console.log(`Pastas obrigatórias: ${missingFolders.length ? 'FALTA ' + missingFolders.join(', ') : 'OK'}`);
console.log(`Heróis: ${heroes.length} | Cartas totais: ${totalCopies} | Arenas: ${Object.keys(arenas).length}`);
console.log(`Artes cadastradas: ${assets.size - missingAssets.length}/${assets.size}`);
console.log(`Scripts/estilos referenciados ausentes: ${missingRefs.length ? missingRefs.join(', ') : 'nenhum'}`);

if (heroes.length !== 16 || Object.keys(arenas).length !== 8 || totalCopies !== 480) {
  console.error('❌ Contagem inesperada de heróis/arenas/cartas!');
  process.exit(1);
}
if (missingFiles.length || missingFolders.length || missingAssets.length || missingRefs.length) {
  if (missingAssets.length) console.log('Artes ausentes:', missingAssets.slice(0, 15).join(' | '));
  process.exit(1);
}
console.log('\n✅ LIBERADO: todos os recursos da Beta 5.0 (16 heróis, 8 arenas, 480 cartas) encontrados.');
