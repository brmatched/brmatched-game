'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','style.css'),'utf8');
const checks=[
 ['ação de movimento por arrasto',/function initCombatTokenDragging\(\)/],
 ['inicialização do gesto após criar o tabuleiro',/initCombatTokenDragging\(\);/],
 ['rejeita editor do mapa',/if \(isMapEditorActive \|\| isGameOver \|\| localHandLocked\(\)\) return null/],
 ['não permite o bot do modo solo ser movido',/currentGameMode === 'solo' && activePlayer === 2/],
 ['reutiliza motor existente e suas regras',/onCellClicked\(id\)/],
 ['validação de destino por conjunto',/d\.allowed\.has\(id\)/],
 ['soltar inválido cancela o movimento',/Movimento cancelado/],
 ['não altera comportamento de clique curto',/if \(!wasDragging\) return/],
 ['gerencia cancelamento do gesto',/addEventListener\('pointercancel', clearCombatDrag\)/],
 ['suporte a ponteiro',/addEventListener\('pointerdown'/],
 ['efeito de peça na mão',/\.combat-drag-ghost/],
 ['feedback do destino',/\.board-cell\.drag-hover-valid/],
 ['touch gestural',/touch-action: none/]
];
for(const [name,reg] of checks){assert.match(name.includes('efeito')||name.includes('feedback')||name.includes('touch')?css:src,reg,name);}
console.log('Arrastar marcadores: '+checks.length+' requisitos estáticos aprovados.');
