const fs=require('fs');const assert=require('assert');const path=require('path');
const root=path.join(__dirname,'..');
const eng=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const fx=fs.readFileSync(path.join(root,'efeitos.js'),'utf8');
const final=fs.readFileSync(path.join(root,'desfecho.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const checks={
 'Ataque iniciado apenas na revelação':eng.includes('BRMatchedFX?.combatStart(state)'),
 'Resultado de combate disparado uma vez':(eng.match(/BRMatchedFX\?\.combatResult\(state\)/g)||[]).length===1,
 'Habilidades conectadas':(eng.match(/BRMatchedFX\?\.heroAbility\(/g)||[]).length>=4,
 'Deslocamentos conectados':(eng.match(/BRMatchedFX\?\.moveUnit\(/g)||[]).length>=4,
 'Eliminação conectada':eng.includes('BRMatchedFinalFX?.eliminate('),
 'Vitória/derrota conectada':eng.includes('BRMatchedFinalFX?.heroFallen(')&&eng.includes('BRMatchedFinalFX?.showResult('),
 'Módulo de finalização carregado uma vez':(html.match(/src="desfecho\.js"/g)||[]).length===1,
 'Efeitos gerais disponíveis':fx.includes('moveUnit, heroAbility')&&fx.includes('combatStart, combatResult'),
 'Não muda HP, mãos ou posições pelo módulo visual':!/(\.hp\s*=|\.pos\s*=|\.hand\.push|\.deck\.pop)/.test(fx+final),
 'Configuração de redução de movimento':fx.includes('graphics-no-motion')&&final.includes('graphics-no-motion'),
 'Classes CSS unificadas': ['brm-hero-fx','brm-move-ghost','brm-finale-spark','brm-combat-tag'].every(k=>css.includes('.'+k)),
 'Cartas do bot não voam para mão humana':fx.includes("currentGameMode === 'solo'") && fx.includes('return slot === 1') && fx.includes('handVisibleFor(fighter'),
 'Revelação da mão local protegida':fx.includes('localHandPendingPlayer'),
};
Object.entries(checks).forEach(([name,ok])=>{assert(ok,name);console.log('OK',name)});
console.log(`TOTAL ${Object.keys(checks).length} verificações integradas aprovadas`);
