'use strict';
// Preflight estático (não substitui verificação visual no Windows).
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const pkg=require(path.join(root,'package.json'));
for(const text of ['@media (max-width: 1480px)','@media (max-width: 1120px)','@media (max-height:760px)','@media (max-width: 1000px)', '#hero-select-screen .select-layout', '#v59-choice-modal .v59-choice-panel']){
 assert(css.includes(text),`Falta regra responsiva: ${text}`);
}
assert(html.includes('name="viewport"'),'Viewport não configurado');
assert(pkg.build.nsis?.oneClick===false,'Assistente de instalação ausente');
assert(pkg.scripts['gerar-instalador']?.includes('nsis'),'Comando de instalador ausente');
console.log(`V${pkg.version}: CSS responsivo, viewport e assistente Windows encontrados.`);
console.log('Validação visual AINDA NECESSÁRIA em: 1024x768, 1366x768, 1600x900, 1920x1080.');
