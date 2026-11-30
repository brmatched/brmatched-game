'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const requiredFiles = [
  'index.html', 'dados.js', 'engine.js', 'style.css', 'brm_ui_theme_v4.css',
  'graficos.js', 'online_multiplayer.js', 'online_multiplayer.css',
  'electron/main.cjs', 'electron/preload.cjs'
];
const requiredFolders = ['BARALHOS', 'LAYOUT', 'LAYOUT/HABILIDADES', 'SONS', 'MAPAS_BETA'];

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
for (const a of Object.values(arenas)) if (a.image) assets.add(a.image);

const missingAssets = [...assets].filter(p => !fs.existsSync(path.join(root, p)));

const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const refs = [...indexHtml.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(m => m[1]);
const missingRefs = refs.filter(r => !/^https?:/i.test(r) && !fs.existsSync(path.join(root, r)));

console.log('\nBRMATCHED 4.0.0 — CHECAGEM DE INSTALADOR BETA 4.0');
console.log(`Arquivos obrigatórios: ${missingFiles.length ? 'FALTA ' + missingFiles.join(', ') : 'OK'}`);
console.log(`Pastas obrigatórias: ${missingFolders.length ? 'FALTA ' + missingFolders.join(', ') : 'OK (incl. LAYOUT/HABILIDADES)'}`);
console.log(`Heróis: ${heroes.length} | Arenas: ${Object.keys(arenas).length}`);
console.log(`Artes cadastradas: ${assets.size - missingAssets.length}/${assets.size}`);
console.log(`Scripts/estilos referenciados ausentes: ${missingRefs.length ? missingRefs.join(', ') : 'nenhum'}`);

if (missingFiles.length || missingFolders.length || missingAssets.length || missingRefs.length) {
  if (missingAssets.length) console.log('Artes ausentes:', missingAssets.slice(0, 10).join(' | '));
  process.exit(1);
}
console.log('\nLIBERADO: todos os recursos da Beta 4.0 encontrados.');
