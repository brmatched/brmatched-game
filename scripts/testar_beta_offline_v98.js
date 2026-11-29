'use strict';
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const cp=require('node:child_process');const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.match(html,/openHeroSelect\('solo'\)/);assert.match(html,/openHeroSelect\('multi'\)/);
assert.doesNotMatch(html,/onclick\s*=\s*"location\.href='online\.html'"/);
const pkg=require('../package.json');assert.match(pkg.version,/^98\.(?:0\.0-beta|[23]\.\d+-(?:exp|qa))\.\d+$/);
assert(pkg.build.files.includes('!online.html'));
for(const f of ['engine.js','dados.js','efeitos.js','partidas.js','electron/main.cjs']){
 const r=cp.spawnSync(process.execPath,['--check',path.join(root,f)],{encoding:'utf8'});
 assert.equal(r.status,0,f+': '+r.stderr);
}
require('./testar_regressoes_beta_v98.js');
require('./testar_limites_cartas_v98.js');
console.log('OK: dois modos offline, ocultação de Online, versão e sintaxe dos scripts essenciais.');
