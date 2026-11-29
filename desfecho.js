/* BRMATCHED — V38: efeitos de eliminação e resultado.
 * Módulo visual isolado: não escreve vida, turnos, cartas ou posições.
 */
(() => {
  'use strict';
  const active = new Set();
  const timers = new Set();
  const $ = id => document.getElementById(id);
  function motionAllowed() {
    return !!$('arena-screen')?.classList.contains('active') &&
      !document.body.classList.contains('graphics-no-motion') &&
      !document.body.classList.contains('graphics-low') &&
      !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  }
  function clean(el) { if (el?.parentNode) el.remove(); active.delete(el); }
  function atNode(nodeId, className, label, duration = 750) {
    if (!motionAllowed() || !Number.isInteger(nodeId) || nodeId < 0) return;
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
    if (!cell) return;
    const r = cell.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const el = document.createElement('div');
    el.className = `brm-finale-spark ${className}`;
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.top = `${r.top + r.height / 2}px`;
    el.innerHTML = `<span class="brm-finale-ring"></span><span class="brm-finale-glyph">${label}</span>`;
    document.body.appendChild(el); active.add(el);
    const timer = window.setTimeout(() => { clean(el); timers.delete(timer); }, duration);
    timers.add(timer);
  }
  function eliminate(nodeId) { atNode(nodeId,'brm-elimination','✦',850); }
  function heroFallen(nodeIds, outcome) {
    if (!Array.isArray(nodeIds)) return;
    for (const id of new Set(nodeIds)) atNode(id, outcome === 'victory' ? 'brm-hero-victory' : 'brm-hero-defeat','✦',1150);
  }
  function showResult(isVictory, title) {
    const overlay = $('game-over-overlay');
    if (!overlay) return;
    overlay.classList.remove('brm-final-victory','brm-final-defeat','brm-final-draw','brm-final-enter');
    const draw = /EMPATE/i.test(String(title || ''));
    overlay.classList.add(draw ? 'brm-final-draw' : isVictory ? 'brm-final-victory' : 'brm-final-defeat');
    // Reinicia transição ao jogar novamente; os botões continuam visíveis.
    void overlay.offsetWidth;
    if (motionAllowed()) overlay.classList.add('brm-final-enter');
  }
  function reset() {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    for (const el of Array.from(active)) clean(el);
    $('game-over-overlay')?.classList.remove('brm-final-enter','brm-final-victory','brm-final-defeat','brm-final-draw');
  }
  window.BRMatchedFinalFX = { eliminate, heroFallen, showResult, reset };
})();
