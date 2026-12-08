(function (root) {
'use strict';
// ============================================================================
// BRMATCHED — RENDERIZADOR DE TERRENO ELEVADO, BADGES DE HUD & CALIBRAÇÃO (5.0)
// Módulo UMD compatível com Electron/Browser e Node.js.
// ============================================================================

const R = (typeof require === 'function') ? require('./regras_beta5.js') : (root.BRM5_REGRAS || {});

// ----------------------------------------------------------------------------
// 1. BADGES DE HUD PARA OS 4 HERÓIS DA BETA 5.0
// ----------------------------------------------------------------------------
function brm5GetHeroHudBadges(playerState, heroFighter, sidekicks = [], arena = null) {
  if (!playerState) return [];
  const badges = [];

  if (playerState.heroId === 'aquiles') {
    if (playerState.patroclusFallen) {
      badges.push({
        id: 'achilles_fury',
        variant: 'fury',
        text: '🔥 Fúria de Aquiles: +2 ATK • +1 carta ao vencer'
      });
    } else {
      const patroclus = sidekicks.find((s) => s && s.hp > 0);
      badges.push({
        id: 'patroclus_alive',
        variant: 'default',
        text: `🛡️ Pátroclo em combate (${patroclus ? patroclus.hp : 0} PV)`
      });
    }
  } else if (playerState.heroId === 'maria_sangrenta') {
    const handCount = Array.isArray(playerState.hand) ? playerState.hand.length : 0;
    const actionNum = Number(playerState.actionsTakenThisTurn || 0);
    badges.push({
      id: 'mary_hand_3',
      variant: handCount === 3 ? 'third-action' : 'default',
      text: handCount === 3 ? '🪞 Mão: 3 cartas (+1 ação no início!)' : `🪞 Mão: ${handCount} (meta: 3)`
    });
    if (actionNum >= 2) {
      badges.push({
        id: 'mary_action_counter',
        variant: actionNum === 3 ? 'third-action' : 'default',
        text: actionNum === 3 ? '⚡ 3ª AÇÃO ATIVA!' : `⚡ Ação ${actionNum} (próxima é a 3ª!)`
      });
    }
  } else if (playerState.heroId === 'sun_wukong') {
    const aliveClones = sidekicks.filter((s) => s && s.hp > 0).length;
    const reserve = Number(playerState.clonesInReserve || 0);
    badges.push({
      id: 'wukong_clones',
      variant: 'clones',
      text: `🐒 Clones: ${aliveClones} no mapa • ${reserve} na reserva`
    });
  } else if (playerState.heroId === 'yennenga') {
    const eligible = arena && heroFighter ? R.brm5GetEligibleYennengaArchers(heroFighter, sidekicks, arena) : [];
    const shieldHp = eligible.reduce((acc, a) => acc + a.hp, 0);
    badges.push({
      id: 'yennenga_archers',
      variant: eligible.length > 0 ? 'archers' : 'default',
      text: `🏹 Arqueiras na zona: ${eligible.length} (absorvem até ${shieldHp} dano)`
    });
  }

  // Badge adicional de Terreno Elevado se o herói estiver sobre um nó com saída elevada
  if (arena && heroFighter && Array.isArray(arena.highGroundEdges)) {
    const hasAdvantage = arena.highGroundEdges.some(([fromId]) => fromId === heroFighter.pos);
    if (hasAdvantage) {
      badges.push({
        id: 'high_ground_ready',
        variant: 'high-ground',
        text: '⛰️ Terreno Elevado (+1 ATK)'
      });
    }
  }

  return badges;
}

// ----------------------------------------------------------------------------
// 2. OVERLAY SVG DE SETAS DE TERRENO ELEVADO (VIEWBOX 900x520)
// ----------------------------------------------------------------------------
function brm5BuildHighGroundSvg(arena) {
  if (!arena || !Array.isArray(arena.highGroundEdges) || !arena.highGroundEdges.length) {
    return '';
  }
  const w = arena.width || 900;
  const h = arena.height || 520;
  const parts = [
    `<svg class="b5-high-ground-overlay" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">`,
    `<defs><marker id="b5-hg-head" markerWidth="8" markerHeight="8" refX="6" refY="3.5" orient="auto">`,
    `<polygon points="0 0, 7 3.5, 0 7" fill="#facc15" />`,
    `</marker></defs>`
  ];

  for (const [fromId, toId] of arena.highGroundEdges) {
    const a = R.brm5GetNode(arena, fromId);
    const b = R.brm5GetNode(arena, toId);
    if (!a || !b) continue;

    // Encurta a seta nas pontas para não cobrir o centro dos tokens
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const pad = 22;
    const x1 = +(a.x + (dx / dist) * pad).toFixed(1);
    const y1 = +(a.y + (dy / dist) * pad).toFixed(1);
    const x2 = +(b.x - (dx / dist) * pad).toFixed(1);
    const y2 = +(b.y - (dy / dist) * pad).toFixed(1);
    const mx = +((x1 + x2) / 2).toFixed(1);
    const my = +((y1 + y2) / 2).toFixed(1);

    parts.push(
      `<line class="b5-high-ground-arrow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#b5-hg-head)" />`,
      `<circle class="b5-high-ground-pill" cx="${mx}" cy="${my}" r="9" />`,
      `<text class="b5-high-ground-text" x="${mx}" y="${my}">+1</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

// ----------------------------------------------------------------------------
// 3. VALIDADOR DE CALIBRAÇÃO DE ARENA (PARA USAR QUANDO A ARTE FINAL CHEGAR)
// ----------------------------------------------------------------------------
function brm5ValidateArenaCalibration(arena) {
  const errors = [];
  if (!arena || !Array.isArray(arena.nodes) || !arena.nodes.length) {
    return { ok: false, errors: ['Arena sem nós definidos'] };
  }
  const w = arena.width || 900;
  const h = arena.height || 520;
  const ids = new Set();

  for (const n of arena.nodes) {
    if (ids.has(n.id)) errors.push(`ID duplicado: ${n.id}`);
    ids.add(n.id);
    if (n.x < 10 || n.x > w - 10 || n.y < 10 || n.y > h - 10) {
      errors.push(`Nó ${n.id} fora dos limites (${n.x}, ${n.y})`);
    }
    if (!Array.isArray(n.zones) || n.zones.length === 0) {
      errors.push(`Nó ${n.id} sem zonas`);
    }
  }

  for (const [a, b] of arena.edges || []) {
    if (!ids.has(a) || !ids.has(b)) errors.push(`Aresta inválida [${a}, ${b}]`);
  }

  for (const [a, b] of arena.highGroundEdges || []) {
    if (!R.brm5IsAdjacent(arena, a, b)) {
      errors.push(`Seta de Terreno Elevado [${a} -> ${b}] não é adjacente`);
    }
  }

  // Checa conectividade total do grafo (todos os espaços alcançáveis a partir do nó 0)
  const visited = new Set([arena.nodes[0].id]);
  const q = [arena.nodes[0].id];
  while (q.length) {
    const cur = q.shift();
    for (const nxt of R.brm5GetAdjacentNodes(arena, cur)) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        q.push(nxt);
      }
    }
  }
  if (visited.size !== arena.nodes.length) {
    errors.push(`Grafo desconexo: apenas ${visited.size}/${arena.nodes.length} nós alcançáveis`);
  }

  return { ok: errors.length === 0, nodeCount: arena.nodes.length, errors };
}

const api = {
  brm5GetHeroHudBadges,
  brm5BuildHighGroundSvg,
  brm5ValidateArenaCalibration
};
root.BRM5_UI_HUD = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
