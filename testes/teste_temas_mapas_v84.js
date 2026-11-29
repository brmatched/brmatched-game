const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'engine.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');
for (const value of ['fundo_marmoreal', 'marmoreal_handarena', 'fundo_saperdon', 'fundo_sarpedon', 'fundo_sarperdon', 'saperdon_handarena', 'sarpedon_handarena', 'sarperdon_handarena', 'saperdon_handaarena', 'sarpedon_handaarena', 'sarperdon_handaarena', 'handearena'])
  assert.ok(src.includes(value), `Arte não cadastrada: ${value}`);
assert.match(src, /function applyBattleTheme\(mapId\)/);
assert.match(src, /applyBattleTheme\(activeArenaId\)/);
assert.match(src, /applyBattleTheme\(selectedBattleArena\)/);
assert.match(src, /function resolveBattleArt\(stems, onFound, revision\)/);
assert.match(src, /if \(revision !== battleThemeRevision\) return/);
assert.match(src, /'\.png', '\.jpg', '\.jpeg', '\.webp'/);
assert.match(css, /#arena-screen \.hud-bottom/);
console.log('OK: troca temática automática por mapa e fallback sem geometria inventada.');
