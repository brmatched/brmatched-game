/* BRMATCHED V22 — efeitos de apresentação e ajuda. Nenhuma regra é alterada. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);

let previousMatch = null;
let discardCounts = null;
let priorFocus = null;
let lastTurnKey = '';
let lastChoiceKey = '';
let lastChoiceAt = 0;
function effectPulseElement(el, className, duration = 980) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  window.setTimeout(() => el.classList.remove(className), duration);
}
function toast(text, cls = 'brm-toast-turn', duration = 1500) {
  if (!allowed() || !text) return;
  const bubble = document.createElement('div');
  bubble.className = `brm-feedback-toast ${cls}`;
  bubble.textContent = String(text).replace(/\s+/g,' ').trim();
  document.body.appendChild(bubble);
  window.setTimeout(() => bubble.remove(), duration + 140);
}
function showValueTag(nodeId, before, after) {
  if (!allowed() || !Number.isInteger(nodeId) || before === after) return;
  const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
  const bounds = rect(cell);
  if (!bounds) return;
  const tag = document.createElement('span');
  tag.className = `brm-feedback-value ${(after||0) >= (before||0) ? 'up' : 'down'}`;
  tag.textContent = `${before}→${after}`;
  tag.style.left = `${bounds.left + bounds.width / 2}px`;
  tag.style.top = `${bounds.top + bounds.height / 2}px`;
  document.body.appendChild(tag);
  window.setTimeout(() => tag.remove(), 1050);
}

  function allowed() {
    return !!$('arena-screen')?.classList.contains('active') &&
      !document.body.classList.contains('graphics-no-motion') &&
      !document.body.classList.contains('graphics-low') &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function rect(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width && r.height ? r : null;
  }
  function fly(fromId, toId, backPath, kind) {
    if (!allowed()) return;
    const from = rect($(fromId));
    const to = rect($(toId));
    if (!from || !to || document.hidden || typeof Element.prototype.animate !== 'function') return;
    const token = document.createElement('div');
    token.className = 'brm-flying-card ' + kind;
    // Apenas o verso conhecido do baralho — nunca revelar cartas da IA.
    if (typeof backPath === 'string' && backPath) token.style.backgroundImage = `url(${JSON.stringify(backPath)})`;
    document.body.appendChild(token);
    const sx = from.left + from.width / 2 - 28;
    const sy = from.top + from.height / 2 - 39;
    const ex = to.left + to.width / 2 - 28;
    const ey = to.top + to.height / 2 - 39;
    token.style.left = sx + 'px';
    token.style.top = sy + 'px';
    const anim = token.animate([
      { transform: 'translate(0,0) scale(.86) rotate(-8deg)', opacity: .8 },
      { transform: `translate(${(ex-sx)*.52}px,${(ey-sy)*.52-42}px) scale(1.05) rotate(4deg)`, opacity: 1, offset:.55 },
      { transform: `translate(${ex-sx}px,${ey-sy}px) scale(.7) rotate(0deg)`, opacity: 0 }
    ], { duration: 440, easing:'ease-in-out' });
    anim.addEventListener('finish', () => token.remove(), {once:true});
    anim.addEventListener('cancel', () => token.remove(), {once:true});
  }
  // Pilhas de cada jogador são fixas desde V90 (não seguem o turno ativo).
  // As animações da mão só ocorrem quando a mão está realmente visível
  // para o jogador que é dono da carta; isso protege o modo local e a IA.
  function playerSlot(fighter, p1, p2) {
    if (fighter === p1) return 1;
    if (fighter === p2) return 2;
    return 0;
  }
  function handVisibleFor(fighter, p1, p2) {
    const slot = playerSlot(fighter, p1, p2);
    if (!slot) return false;
    if (typeof currentGameMode !== 'undefined' && currentGameMode === 'solo') return slot === 1;
    if (typeof currentGameMode !== 'undefined' && currentGameMode === 'multi') {
      if (typeof localHandPendingPlayer !== 'undefined' && localHandPendingPlayer) return false;
      return typeof localHandViewer === 'function' && localHandViewer() === slot;
    }
    // Nunca presumir que a mão está visível em modos não identificados.
    return false;
  }
  function draw(fighter) {
    if (!fighter || !allowed()) return;
    const p1 = typeof fighter1 !== 'undefined' ? fighter1 : null;
    const p2 = typeof fighter2 !== 'undefined' ? fighter2 : null;
    const slot = playerSlot(fighter, p1, p2);
    if (!slot || !handVisibleFor(fighter, p1, p2)) return;
    fly(`visual-draw-pile-p${slot}`, 'cards-hand-rack', fighter.cardBack, 'brm-card-draw');
  }
  function syncDiscard(p1,p2,displayed) {
    if (!p1 || !p2) return;
    if (!previousMatch || previousMatch[0] !== p1 || previousMatch[1] !== p2) {
      previousMatch = [p1,p2];
      discardCounts = [p1.discard.length,p2.discard.length];
      return;
    }
    const next = [p1.discard.length,p2.discard.length];
    if (discardCounts) {
      for (const [index, fighter] of [p1,p2].entries()) {
        if (next[index] <= discardCounts[index]) continue;
        // O descarte do oponente é atualizado na pilha real, mas não
        // fingimos que sua carta veio do leque visível de outro jogador.
        if (displayed !== fighter || !handVisibleFor(fighter,p1,p2)) continue;
        fly('cards-hand-rack', `visual-discard-slot-p${index + 1}`,
          fighter.cardBack, 'brm-card-discard');
      }
    }
    discardCounts = next;
  }
  // Apenas um fantasma gráfico: as posições e as regras seguem no engine.js.
  // Não move ou modifica os elementos reais do tabuleiro.
  function moveUnit(unit, fromId, toId, kind = 'walk') {
    if (!allowed() || document.hidden || !unit || fromId === toId ||
        !Number.isInteger(fromId) || !Number.isInteger(toId) ||
        typeof Element.prototype.animate !== 'function') return;
    const origin = rect(document.querySelector(`#board-nodes-container .board-cell[data-id="${fromId}"]`));
    const dest = rect(document.querySelector(`#board-nodes-container .board-cell[data-id="${toId}"]`));
    if (!origin || !dest) return;
    const size = Math.min(origin.width, origin.height, 72) * .80;
    const ox = origin.left + origin.width / 2;
    const oy = origin.top + origin.height / 2;
    const tx = dest.left + dest.width / 2;
    const ty = dest.top + dest.height / 2;
    const isTeleport = kind === 'teleport';
    const ghost = document.createElement('div');
    ghost.className = `brm-move-ghost ${isTeleport ? 'brm-teleport-ghost' : ''}`;
    ghost.style.width = `${size}px`;
    ghost.style.height = `${size}px`;
    ghost.style.left = `${ox - size / 2}px`;
    ghost.style.top = `${oy - size / 2}px`;
    if (unit.iconImg) ghost.style.backgroundImage = `url(${JSON.stringify(unit.iconImg)})`;
    else ghost.textContent = unit.iconFallback || '●';
    document.body.appendChild(ghost);
    const dx = tx - ox, dy = ty - oy;
    // A animação deve seguir o caminho real do tabuleiro, não cruzar um
    // inimigo em linha reta quando o personagem está contornando-o.
    let route = null;
    if (!isTeleport && typeof getLegalMovementRoutes === 'function' &&
        typeof getFighterAt === 'function' && typeof BOARD_NODES !== 'undefined') {
      const originPiece = getFighterAt(fromId);
      if (originPiece && originPiece.obj === unit) {
        const routes = getLegalMovementRoutes(unit, BOARD_NODES.length, originPiece.player);
        route = routes.get(toId) || null;
      }
    }
    let walkFrames = [
      { transform:'translate(0,0) scale(.97)', opacity:.72 },
      { transform:`translate(${dx*.50}px,${dy*.50 - 12}px) scale(1.05)`, opacity:.80, offset:.5 },
      { transform:`translate(${dx}px,${dy}px) scale(.97)`, opacity:0 }
    ];
    if (route && route.length > 2) {
      const centers = route.map(id => {
        const bounds = rect(document.querySelector(`#board-nodes-container .board-cell[data-id="${id}"]`));
        return bounds ? [bounds.left+bounds.width/2-ox, bounds.top+bounds.height/2-oy] : null;
      });
      if (centers.every(Boolean)) walkFrames = centers.map(([x,y],i) => ({
        transform:`translate(${x}px,${y}px) scale(.97)`,
        opacity:i===centers.length-1?0:.85,
        offset:i/(centers.length-1)
      }));
    }
    const animation = ghost.animate(isTeleport ? [
      { transform:'translate(0,0) scale(.95)', opacity:.65 },
      { transform:'translate(0,0) scale(.4)', opacity:0, offset:.42 },
      { transform:`translate(${dx}px,${dy}px) scale(.4)`, opacity:0, offset:.55 },
      { transform:`translate(${dx}px,${dy}px) scale(1.1)`, opacity:.82 }
    ] : walkFrames, { duration: isTeleport ? 480 : Math.min(850, 310 + (route?.length || 2)*80), easing:'ease-out' });
    const cleanup = () => ghost.remove();
    animation.addEventListener('finish',cleanup,{once:true});
    animation.addEventListener('cancel',cleanup,{once:true});
    // Salvaguarda para abas suspensas e animações interrompidas pelo navegador.
    window.setTimeout(cleanup, 1400);
    // O destaque de destino é decorativo e não captura cliques.
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${toId}"]`);
    if (cell) {
      cell.classList.remove('brm-move-arrival');
      void cell.offsetWidth;
      cell.classList.add('brm-move-arrival');
      window.setTimeout(()=>cell.classList.remove('brm-move-arrival'), 540);
    }
  }
  // Efeitos presos à posição de cada casa, sem modificar peões ou coordenadas.
  // Os valores de dano já foram calculados pelo engine.js.
  const battleFxTimers = new WeakMap();
  function pulse(nodeId, kind, tag = '') {
    if (!allowed() || nodeId == null || nodeId < 0) return;
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
    if (!cell) return;
    const oldTimer = battleFxTimers.get(cell);
    if (oldTimer) window.clearTimeout(oldTimer);
    cell.classList.remove('brm-hit','brm-block','brm-power','brm-attack-ready');
    void cell.offsetWidth;
    const cl = kind === 'hit' ? 'brm-hit' :
      kind === 'power' ? 'brm-power' :
      kind === 'windup' ? 'brm-attack-ready' : 'brm-block';
    cell.classList.add(cl);
    const timeout = window.setTimeout(() => cell.classList.remove(cl), 780);
    battleFxTimers.set(cell, timeout);
    if (tag) showBattleTag(cell, tag, kind);
  }
  function showBattleTag(cell, tag, kind) {
    const bounds = rect(cell);
    if (!bounds) return;
    const marker = document.createElement('span');
    marker.className = `brm-combat-tag brm-combat-tag-${kind}`;
    marker.textContent = tag;
    marker.setAttribute('aria-hidden', 'true');
    marker.style.left = `${bounds.left + bounds.width / 2}px`;
    marker.style.top = `${bounds.top + bounds.height / 2}px`;
    document.body.appendChild(marker);
    const cleanup = () => marker.remove();
    if (!marker.animate) { window.setTimeout(cleanup, 720); return; }
    const animation = marker.animate([
      { opacity: 0, transform: 'translate(-50%,-50%) scale(.65)' },
      { opacity: 1, transform: 'translate(-50%,-90%) scale(1.2)', offset: .25 },
      { opacity: 0, transform: 'translate(-50%,-160%) scale(1)' }
    ], { duration: 700, easing: 'ease-out' });
    animation.addEventListener('finish', cleanup, { once: true });
    animation.addEventListener('cancel', cleanup, { once: true });
  }
  // V96.4 + Beta 3.0 + Beta 4.0 + Beta 5.0: golpes e defesas exclusivos de TODOS os 16 heróis e seus ajudantes.
  // O resultado já foi decidido em engine.js; nenhum efeito altera HP, cartas ou posições.
  const HERO_STRIKES = Object.freeze({
    arthur:          { label:'⚔',  defLabel:'🛡',  css:'arthur',          proj:'gold',    slash:false, name:'Golpe de Excalibur' },
    alice:           { label:'✦',  defLabel:'◈',  css:'alice',           proj:'magic',   slash:false, name:'Golpe de Alice' },
    medusa:          { label:'◉',  defLabel:'🐍', css:'medusa',          proj:'arrow',   slash:false, name:'Olhar da Medusa' },
    sinbad:          { label:'≈',  defLabel:'⚓', css:'sinbad',          proj:'wave',    slash:false, name:'Golpe de Sinbad' },
    robinhood:       { label:'🏹', defLabel:'🍃', css:'robinhood',       proj:'arrow',   slash:false, name:'Flecha de Robin Hood' },
    bigfoot:         { label:'🐾', defLabel:'🪨', css:'bigfoot',         proj:'wild',    slash:true,  name:'Fúria do Pé Grande' },
    sherlock:        { label:'🔎', defLabel:'◎',  css:'sherlock',        proj:'deduce',  slash:false, name:'Golpe Dedutivo de Holmes' },
    dracula:         { label:'🦇', defLabel:'🩸', css:'dracula',         proj:'crimson', slash:true,  name:'Investida Carmesim de Drácula' },
    invisible:       { label:'🌫️', defLabel:'💨', css:'invisible',       proj:'mist',    slash:false, name:'Ataque Espectral do Homem Invisível' },
    jekyll:          { label:'⚗️', defLabel:'🧪', css:'jekyll',          proj:'flask',   slash:false, name:'Alquimia de Jekyll' },
    hyde:            { label:'☣',  defLabel:'☣',  css:'hyde',            proj:'hyde',    slash:true,  name:'Fúria Brutal de Sr. Hyde' },
    beowulf:         { label:'🪓', defLabel:'🛡️', css:'beowulf',         proj:'fire',    slash:true,  name:'Machado Flamejante de Beowulf' },
    littlered:       { label:'🗡️', defLabel:'🧺', css:'littlered',       proj:'crimson', slash:true,  name:'Golpe Rubro da Chapeuzinho' },
    aquiles:         { label:'⚔️', defLabel:'🛡️', css:'aquiles',         proj:'spear',   slash:true,  name:'Lança Solar de Aquiles' },
    maria_sangrenta: { label:'🪞', defLabel:'🪞', css:'maria_sangrenta', proj:'shard',   slash:true,  name:'Estilhaços de Bloody Mary' },
    sun_wukong:      { label:'🐒', defLabel:'☁️', css:'sun_wukong',      proj:'staff',   slash:false, name:'Bastão Ruyi de Sun Wukong' },
    yennenga:        { label:'🏹', defLabel:'🛡️', css:'yennenga',        proj:'spear',   slash:false, name:'Lança Real de Yennenga' },
    houdini:         { label:'🎩', defLabel:'🃏', css:'houdini',         proj:'cards',   slash:false, name:'Ilusão de Houdini' },
    genio:           { label:'🧞', defLabel:'✨', css:'genio',           proj:'genie',   slash:false, name:'Poder Cósmico d\'O Gênio' }
  });
  function resolveHeroTheme(owner, piece) {
    const id = owner?.id || '';
    if (id === 'jekyll' && owner?.form === 'HYDE') return 'hyde';
    return HERO_STRIKES[id] ? id : '';
  }
  function resolveProjectileKind(state, atkTheme) {
    const unitName = String(state?.tempAttacker?.obj?.name || '').toLowerCase();
    if (unitName.includes('watson')) return 'bullet';
    if (unitName.includes('merlin')) return 'magic';
    if (unitName.includes('caçador') || unitName.includes('cacador')) return 'arrow';
    if (unitName.includes('arqueir')) return 'arrow';
    if (unitName.includes('pátroclo') || unitName.includes('patroclo')) return 'spear';
    if (unitName.includes('clone')) return 'staff';
    if (unitName.includes('wiglaf')) return 'gold';
    if (unitName.includes('bess')) return 'cards';
    return HERO_STRIKES[atkTheme]?.proj || 'gold';
  }
  function spawnClawSlash(pt, theme) {
    const slash = document.createElement('div');
    slash.className = `brm3-claw-slash brm3-claw-${theme}`;
    slash.setAttribute('aria-hidden', 'true');
    slash.style.left = `${pt.x}px`;
    slash.style.top = `${pt.y}px`;
    slash.innerHTML = '<span></span><span></span><span></span>';
    document.body.appendChild(slash);
    const done = () => slash.remove();
    slash.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 780);
  }
  function spawnDefenseShield(pt, defTheme) {
    const spec = HERO_STRIKES[defTheme] || HERO_STRIKES.arthur;
    const shield = document.createElement('div');
    shield.className = `brm3-defense-shield brm3-def-${spec.css}`;
    shield.setAttribute('aria-hidden', 'true');
    shield.style.left = `${pt.x}px`;
    shield.style.top = `${pt.y}px`;
    const icon = document.createElement('span');
    icon.className = 'brm3-def-glyph';
    icon.textContent = spec.defLabel || '🛡';
    shield.appendChild(icon);
    document.body.appendChild(shield);
    const done = () => shield.remove();
    shield.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 920);
  }
  function combatTrajectory(state, isHit) {
    if (!allowed() || document.hidden || !state) return false;
    const from = cellCenter(state.tempAttacker?.obj?.pos);
    const to = cellCenter(state.tempTarget?.obj?.pos);
    if (!from || !to) return false;
    const atkTheme = resolveHeroTheme(state.owner, state.tempAttacker);
    if (!atkTheme) return false;
    const kind = resolveProjectileKind(state, atkTheme);
    const dx = to.x - from.x, dy = to.y - from.y;
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    const proj = document.createElement('div');
    proj.className = `brm3-proj brm3-proj-${kind} brm-strike-${HERO_STRIKES[atkTheme].css}`;
    proj.setAttribute('aria-hidden', 'true');
    proj.style.left = `${from.x}px`;
    proj.style.top = `${from.y}px`;
    document.body.appendChild(proj);
    const done = () => proj.remove();
    if (proj.animate) {
      const anim = proj.animate([
        { transform: `translate(-50%,-50%) rotate(${angle}deg) scale(.65)`, opacity: 0.25 },
        { transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55}px)) rotate(${angle}deg) scale(1.15)`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${angle}deg) scale(${isHit ? 1.35 : 0.7})`, opacity: 0 }
      ], { duration: kind === 'bullet' ? 280 : 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      anim.addEventListener('finish', done, { once: true });
      anim.addEventListener('cancel', done, { once: true });
    }
    window.setTimeout(done, 520);
    if (isHit && HERO_STRIKES[atkTheme]?.slash) {
      window.setTimeout(() => spawnClawSlash(to, atkTheme), 110);
    }
    if (!isHit && state.defCardUsed) {
      const defTheme = resolveHeroTheme(state.enemyOwner, state.tempTarget);
      if (defTheme) window.setTimeout(() => spawnDefenseShield(to, defTheme), 100);
    }
    return true;
  }
  function combatHeroCue(state, stage) {
    if (!allowed() || document.hidden || !state) return false;
    if (stage !== 'ready' && stage !== 'impact' && stage !== 'defended') return false;
    const isDefStage = stage === 'defended';
    const actorOwner = isDefStage ? state.enemyOwner : state.owner;
    const actorPiece = isDefStage ? state.tempTarget : state.tempAttacker;
    const theme = resolveHeroTheme(actorOwner, actorPiece);
    const spec = HERO_STRIKES[theme];
    if (!spec) return false;
    const nodeId = stage === 'ready' ? state.tempAttacker?.obj?.pos : state.tempTarget?.obj?.pos;
    if (!Number.isInteger(nodeId)) return false;
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
    const bounds = rect(cell);
    if (!bounds) return false;
    const unitName = String(actorPiece?.obj?.name || '').toLowerCase();
    const fx = document.createElement('div');
    const extraForm = theme === 'hyde' ? ' brm-strike-hyde' : '';
    fx.className = `brm-strike-fx brm-strike-${spec.css} brm-strike-${stage}${extraForm}`;
    fx.setAttribute('aria-hidden', 'true');
    fx.dataset.hero = actorOwner?.id || theme;
    fx.dataset.stage = stage;
    if (actorOwner?.id === 'alice' && actorOwner.size === 'BIG') fx.classList.add('brm-strike-big');
    fx.style.left = `${bounds.left + bounds.width / 2}px`;
    fx.style.top = `${bounds.top + bounds.height / 2}px`;
    const glyph = document.createElement('span');
    glyph.className = 'brm-strike-glyph';
    glyph.textContent = isDefStage
      ? (spec.defLabel || '🛡')
      : (unitName.includes('watson') ? '💥' : spec.label);
    fx.appendChild(glyph);
    document.body.appendChild(fx);
    const done = () => fx.remove();
    fx.addEventListener('animationend', e => { if (e.target === fx) done(); }, { once:true });
    window.setTimeout(done, 1000);
    return true;
  }
  function combatStart(state) {
    // Ataque declarado: destaca somente o atacante, não antecipa o resultado.
    pulse(state?.tempAttacker?.obj?.pos, 'windup');
    combatHeroCue(state, 'ready');
  }
  function combatResult(state) {
    if (!state) return;
    const nodeId = state.tempTarget?.obj?.pos;
    if (state.netDamage > 0) {
      pulse(nodeId, 'hit', '⚔');
      combatTrajectory(state, true);
      combatHeroCue(state, 'impact');
    } else if (state.defCardUsed) {
      pulse(nodeId, 'block', '🛡');
      combatTrajectory(state, false);
      combatHeroCue(state, 'defended');
    }
    // Ataque de valor zero sem carta defensiva: nenhum bloqueio visual.
  }
  function power(state) {
    if (!state) return;
    pulse(state.tempAttacker?.obj?.pos, 'power');
  }
  function openHelp() {
    // V49: toda a ajuda passa pelo mesmo tutorial completo; mantém a partida intacta.
    if (window.BRMatchedTutorial?.open) { window.BRMatchedTutorial.open('combat'); return; }
    const dialog = $('combat-help-modal');
    if (!dialog) return;
    priorFocus = document.activeElement;
    dialog.classList.add('active');
    dialog.querySelector('.btn-close-modal')?.focus();
  }
  function closeHelp() {
    $('combat-help-modal')?.classList.remove('active');
    priorFocus?.focus?.();
  }
  document.addEventListener('keydown', evt => {
    if (evt.key === 'Escape' && $('combat-help-modal')?.classList.contains('active')) {
      evt.stopPropagation();
      closeHelp();
    }
  }, true);
  // Efeitos específicos dos heróis: puramente visuais, não alteram regras.
  // Cada efeito é disparado apenas pela confirmação do evento no motor.
  const HERO_FX = Object.freeze({
    alice:     { cls: 'brm-hero-alice',     icon: '✦',  description: 'Mudança de tamanho da Alice' },
    arthur:    { cls: 'brm-hero-arthur',    icon: '⚔',  description: 'Habilidade de Rei Arthur' },
    medusa:    { cls: 'brm-hero-medusa',    icon: '◉',  description: 'Habilidade da Medusa' },
    sinbad:    { cls: 'brm-hero-sinbad',    icon: '≈',  description: 'Viagem de Sinbad' },
    robinhood: { cls: 'brm-hero-robinhood', icon: '🏹', description: 'Habilidade de Robin Hood' },
    bigfoot:   { cls: 'brm-hero-bigfoot',   icon: '🐾', description: 'Habilidade do Pé Grande' },
    sherlock:  { cls: 'brm-hero-sherlock',  icon: '🔎', description: 'Dedução de Sherlock Holmes' },
    dracula:   { cls: 'brm-hero-dracula',   icon: '🦇', description: 'Poder Sombrio de Drácula' },
    invisible: { cls: 'brm-hero-invisible', icon: '🌫️', description: 'Névoa do Homem Invisível' },
    jekyll:    { cls: 'brm-hero-jekyll',    icon: '⚗️', description: 'Alquimia de Jekyll & Hyde' },
    beowulf:         { cls: 'brm-hero-beowulf',         icon: '🔥', description: 'Fúria de Beowulf' },
    littlered:       { cls: 'brm-hero-littlered',       icon: '🧺', description: 'Cesta da Chapeuzinho Vermelho' },
    aquiles:         { cls: 'brm-hero-aquiles',         icon: '⚡', description: 'Fúria de Aquiles' },
    maria_sangrenta: { cls: 'brm-hero-maria_sangrenta', icon: '🪞', description: 'Espelho Sombrio de Bloody Mary' },
    sun_wukong:      { cls: 'brm-hero-sun_wukong',      icon: '☁️', description: 'Clones do Rei Macaco' },
    yennenga:        { cls: 'brm-hero-yennenga',        icon: '🏹', description: 'Guarda Real de Yennenga' }
  });
  function heroAbility(hero, nodeId, abilityKind = '') {
    if (!allowed() || !Number.isInteger(nodeId)) return false;
    const style = HERO_FX[hero];
    if (!style) return false;
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
    if (!cell) return false;
    const r = rect(cell);
    if (!r) return false;
    const marker = document.createElement('div');
    marker.className = 'brm-hero-fx ' + style.cls;
    marker.setAttribute('aria-hidden', 'true');
    // Mantém o tipo conhecido da habilidade para um efeito visual específico.
    marker.dataset.ability = abilityKind;
    marker.style.left = (r.left + r.width / 2) + 'px';
    marker.style.top = (r.top + r.height / 2) + 'px';
    const symbol = document.createElement('span');
    symbol.className = 'brm-hero-fx-symbol';
    symbol.textContent = style.icon;
    marker.appendChild(symbol);
    document.body.appendChild(marker);
    const cleanup = () => marker.remove();
    marker.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 1050);
    return true;
  }

  function turnChange(playerNum, modeLabel = 'TURNO') {
    if (!allowed() || !playerNum) return false;
    const key = `${modeLabel}:${playerNum}`;
    if (lastTurnKey === key) return false;
    lastTurnKey = key;
    effectPulseElement(document.getElementById(`hero-side-p${playerNum}`), 'brm-turn-flash', 950);
    toast(modeLabel === 'PREPARAÇÃO' ? `Preparação · Jogador ${playerNum}` : `Vez do Jogador ${playerNum}`, 'brm-toast-turn');
    return true;
  }
  function choicePrompt(text = 'Escolha obrigatória', nodeIds = []) {
    if (!allowed()) return false;
    const promptKey = String(text).replace(/\s+/g,' ').trim();
    const now = Date.now();
    if (promptKey !== lastChoiceKey || now - lastChoiceAt > 2800) { toast(promptKey.slice(0,120), 'brm-toast-choice', 1650); lastChoiceKey = promptKey; lastChoiceAt = now; }
    (Array.isArray(nodeIds) ? nodeIds : []).forEach(id => {
      const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${id}"]`);
      if (cell) effectPulseElement(cell, 'brm-choice-outline', 1200);
    });
    return true;
  }
  function cancel(nodeId, text = 'Efeito cancelado') {
    if (Number.isInteger(nodeId)) {
      pulse(nodeId, 'block', '✖');
      const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
      if (cell) effectPulseElement(cell, 'brm-cancel-flash', 960);
    }
    toast(text, 'brm-toast-cancel', 1600);
    return true;
  }
  function heal(nodeId, amount = 0) {
    if (!Number.isInteger(nodeId) || !Number.isFinite(amount) || amount <= 0) return false;
    pulse(nodeId, 'power', `+${amount}`);
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
    if (cell) effectPulseElement(cell, 'brm-heal-flash', 980);
    toast(amount ? `Cura +${amount}` : 'Cura aplicada', 'brm-toast-heal', 1350);
    return true;
  }
  function forcedDiscard(fighter, p1, p2) {
    if (!fighter || !allowed()) return false;
    const slot = playerSlot(fighter, p1, p2);
    if (!slot || !handVisibleFor(fighter, p1, p2)) return false;
    // sincroniza contagem para não repetir o voo quando atualizar a HUD
    if (previousMatch?.[0] === p1 && previousMatch?.[1] === p2 && discardCounts) discardCounts[slot-1] = fighter.discard.length;
    fly('cards-hand-rack', `visual-discard-slot-p${slot}`, fighter.cardBack, 'brm-card-discard');
    toast(`Descarte obrigatório: ${fighter.name}`, 'brm-toast-choice', 1200);
    return true;
  }
  function exhaust(slot, nodeIds = []) {
    if (!allowed()) return false;
    const deck = document.getElementById(`visual-draw-pile-p${slot}`) || document.getElementById(`online-deck-p${slot}`);
    effectPulseElement(deck, 'brm-exhaust-flash', 1050);
    (Array.isArray(nodeIds) ? nodeIds : []).forEach(id => {
      const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${id}"]`);
      if (cell) effectPulseElement(cell, 'brm-exhaust-flash', 1050);
    });
    toast('Exaustão do baralho', 'brm-toast-exhaust', 1700);
    return true;
  }
  function combatValue(nodeId, before, after) {
    showValueTag(nodeId, before, after);
    return true;
  }
  function reinforce(nodeId, amount = 0) {
    pulse(nodeId, 'power', amount ? `+${amount}` : '+');
    return true;
  }
  function simultaneousKO(nodeIds = []) {
    if (!allowed()) return false;
    (Array.isArray(nodeIds) ? nodeIds : []).forEach(id => {
      const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${id}"]`);
      if (cell) effectPulseElement(cell, 'brm-ko-flash', 1200);
      pulse(id, 'hit', '☠');
    });
    toast('Eliminação simultânea', 'brm-toast-ko', 1650);
    return true;
  }
  function cellCenter(nodeId) {
    if (!Number.isInteger(nodeId) || nodeId < 0) return null;
    const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
    const b = rect(cell);
    return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2, cell } : null;
  }
  // Beta 3.0 — Efeitos exclusivos dos novos heróis e mapas (puramente visuais).
  function bloodDrain(fromNodeId, toNodeId) {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId), to = cellCenter(toNodeId);
    if (!from || !to) return false;
    const dx = to.x - from.x, dy = to.y - from.y;
    for (let i = 0; i < 4; i++) {
      const orb = document.createElement('div');
      orb.className = 'brm3-fx-blood-orb';
      orb.setAttribute('aria-hidden', 'true');
      orb.style.left = `${from.x}px`;
      orb.style.top = `${from.y}px`;
      document.body.appendChild(orb);
      const spread = (i - 1.5) * 14;
      const done = () => orb.remove();
      if (orb.animate) {
        const anim = orb.animate([
          { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
          { transform: `translate(calc(-50% + ${dx * 0.45 + spread}px), calc(-50% + ${dy * 0.45 - 16}px)) scale(1.15)`, opacity: 0.95, offset: 0.45 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.65)`, opacity: 0 }
        ], { duration: 540 + i * 70, delay: i * 45, easing: 'ease-in-out' });
        anim.addEventListener('finish', done, { once: true });
        anim.addEventListener('cancel', done, { once: true });
      }
      window.setTimeout(done, 950);
    }
    effectPulseElement(to.cell, 'brm3-cell-blood', 850);
    return true;
  }
  function fogDrift(fromNodeId, toNodeId) {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId), to = cellCenter(toNodeId);
    if (!from || !to) return false;
    const dx = to.x - from.x, dy = to.y - from.y;
    const cloud = document.createElement('div');
    cloud.className = 'brm3-fx-fog-drift';
    cloud.setAttribute('aria-hidden', 'true');
    cloud.style.left = `${from.x}px`;
    cloud.style.top = `${from.y}px`;
    document.body.appendChild(cloud);
    const done = () => cloud.remove();
    if (cloud.animate) {
      const anim = cloud.animate([
        { transform: 'translate(-50%,-50%) scale(.85)', opacity: 0.78 },
        { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 10}px)) scale(1.22)`, opacity: 0.62, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.05)`, opacity: 0 }
      ], { duration: 640, easing: 'ease-out' });
      anim.addEventListener('finish', done, { once: true });
      anim.addEventListener('cancel', done, { once: true });
    }
    window.setTimeout(done, 800);
    effectPulseElement(to.cell, 'brm3-cell-fog-arrive', 900);
    return true;
  }
  function vanishFX(nodeId, appearing = false) {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (!c) return false;
    const ring = document.createElement('div');
    ring.className = `brm3-fx-vanish ${appearing ? 'appearing' : 'vanishing'}`;
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = `${c.x}px`;
    ring.style.top = `${c.y}px`;
    document.body.appendChild(ring);
    const done = () => ring.remove();
    ring.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 950);
    toast(appearing ? '🌫️ Homem Invisível reapareceu!' : '🌫️ Homem Invisível desapareceu na bruma!', 'brm-toast-choice', 1450);
    return true;
  }
  function transformFX(nodeId, form = 'JEKYLL') {
    if (!allowed() || document.hidden) return false;
    const isHyde = form === 'HYDE';
    const c = cellCenter(nodeId);
    if (c) {
      const burst = document.createElement('div');
      burst.className = `brm3-fx-transform ${isHyde ? 'to-hyde' : 'to-jekyll'}`;
      burst.setAttribute('aria-hidden', 'true');
      burst.style.left = `${c.x}px`;
      burst.style.top = `${c.y}px`;
      burst.innerHTML = `<span>${isHyde ? '☣' : '⚗'}</span>`;
      document.body.appendChild(burst);
      const done = () => burst.remove();
      burst.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1050);
      effectPulseElement(c.cell, isHyde ? 'brm3-cell-hyde' : 'brm3-cell-jekyll', 960);
    }
    toast(isHyde ? '🧪 Transformação: SR. HYDE!' : '⚗️ Transformação: DR. JEKYLL', isHyde ? 'brm-toast-cancel' : 'brm-toast-heal', 1500);
    return true;
  }
  function deduceFX(nodeId, label = 'ELEMENTAR!', kind = 'gold') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (c) {
      const lens = document.createElement('div');
      lens.className = `brm3-fx-deduce brm3-fx-deduce-${kind}`;
      lens.setAttribute('aria-hidden', 'true');
      lens.style.left = `${c.x}px`;
      lens.style.top = `${c.y}px`;
      lens.innerHTML = `<span class="brm3-deduce-icon">🔎</span><span class="brm3-deduce-tag">${String(label)}</span>`;
      document.body.appendChild(lens);
      const done = () => lens.remove();
      lens.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1200);
    }
    toast(`🔎 ${label}`, 'brm-toast-turn', 1500);
    return true;
  }
  function secretPassage(fromNodeId, toNodeId) {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId), to = cellCenter(toNodeId);
    if (!from || !to) return false;
    [from, to].forEach(pt => {
      const portal = document.createElement('div');
      portal.className = 'brm3-fx-portal';
      portal.setAttribute('aria-hidden', 'true');
      portal.style.left = `${pt.x}px`;
      portal.style.top = `${pt.y}px`;
      document.body.appendChild(portal);
      const done = () => portal.remove();
      portal.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 950);
    });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'brm3-fx-portal-beam');
    svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
    line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
    svg.appendChild(line);
    document.body.appendChild(svg);
    window.setTimeout(() => svg.remove(), 820);
    toast('🚪 Passagem Secreta atravessada!', 'brm-toast-turn', 1200);
    return true;
  }
  function areaBurst(nodeId, kind = 'toxic') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (!c) return false;
    const wave = document.createElement('div');
    wave.className = `brm3-fx-area brm3-fx-area-${kind}`;
    wave.setAttribute('aria-hidden', 'true');
    wave.style.left = `${c.x}px`;
    wave.style.top = `${c.y}px`;
    document.body.appendChild(wave);
    const done = () => wave.remove();
    wave.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 980);
    return true;
  }
  function rageFX(nodeId, delta = 1, total = 1) {
    if (!allowed() || document.hidden) return false;
    if (Number.isInteger(nodeId) && nodeId >= 0) {
      areaBurst(nodeId, delta > 0 ? 'crimson' : 'gold');
    }
    toast(delta > 0 ? `🔥 Beowulf +${delta} Fúria (${total}/3)` : `🔥 Beowulf gastou ${Math.abs(delta)} Fúria (${total}/3)`, 'brm-toast-turn', 1350);
    return true;
  }
  function basketFX(nodeId, iconKey = 'curinga') {
    if (!allowed() || document.hidden) return false;
    const labels = { lobo: '🐺 Lobo', flor: '🌸 Flor', laminas: '⚔️ Lâminas', curinga: '✨ Coringa' };
    if (Number.isInteger(nodeId) && nodeId >= 0) {
      heroAbility('littlered', nodeId, iconKey);
    }
    toast(`🧺 Cesta ativada: ${labels[iconKey] || iconKey}!`, 'brm-toast-turn', 1350);
    return true;
  }
  function doorFX(door, closed = true) {
    if (!allowed() || document.hidden) return false;
    // Calcula a posição exata da porta no tabuleiro usando o ponto médio das casas ligadas
    const edge = Array.isArray(door?.edges) && door.edges.length ? door.edges[0] : null;
    if (edge && edge.length >= 2) {
      const a = cellCenter(edge[0]);
      const b = cellCenter(edge[1]);
      if (a && b) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const burst = document.createElement('div');
        burst.className = `brm5-fx-door-burst ${closed ? 'closed' : 'open'}`;
        burst.setAttribute('aria-hidden', 'true');
        burst.style.left = `${mx}px`;
        burst.style.top = `${my}px`;
        burst.innerHTML = `<span>${closed ? '🔒' : '🔓'}</span>`;
        document.body.appendChild(burst);
        const done = () => burst.remove();
        burst.addEventListener('animationend', done, { once: true });
        window.setTimeout(done, 920);
      }
    }
    toast(closed ? `🚪 ${door?.label || 'Porta'} FECHADA!` : `🚪 ${door?.label || 'Porta'} ABERTA!`, 'brm-toast-turn', 1200);
    return true;
  }

  function highGroundFX(fromNodeId, toNodeId) {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId);
    const to = cellCenter(toNodeId);
    const pt = from && to ? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } : (from || to);
    if (pt) {
      const badge = document.createElement('div');
      badge.className = 'brm5-fx-highground';
      badge.setAttribute('aria-hidden', 'true');
      badge.style.left = `${pt.x}px`;
      badge.style.top = `${pt.y}px`;
      badge.textContent = '⛰️ +1 TERRENO ELEVADO!';
      document.body.appendChild(badge);
      const done = () => badge.remove();
      badge.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1150);
    }
    if (from?.cell) effectPulseElement(from.cell, 'brm5-cell-achilles-fury', 900);
    return true;
  }

  function bonusAttackFX(nodeId, cardTitle = '') {
    if (!allowed() || document.hidden) return false;
    if (Number.isInteger(nodeId) && nodeId >= 0) pulse(nodeId, 'power', '⚡');
    const banner = document.createElement('div');
    banner.className = 'brm5-fx-bonus-attack';
    banner.setAttribute('aria-hidden', 'true');
    const sub = cardTitle ? ` · ${String(cardTitle)}` : '';
    banner.textContent = `⚡ ATAQUE BÔNUS!${sub}`;
    document.body.appendChild(banner);
    const done = () => banner.remove();
    banner.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 1280);
    return true;
  }

  function goldenReflectFX(fromNodeId, toNodeId, dmg = 0) {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId);
    const to = cellCenter(toNodeId);
    if (from && to) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'brm5-fx-reflect-beam');
      svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
      svg.appendChild(line);
      document.body.appendChild(svg);
      window.setTimeout(() => svg.remove(), 820);
      areaBurst(toNodeId, 'gold');
      effectPulseElement(from.cell, 'brm5-cell-wukong-clone', 850);
    }
    if (dmg > 0) toast(`🛡️ Cota de Malha Dourada refletiu ${dmg} de dano!`, 'brm-toast-turn', 1500);
    return true;
  }

  function helmSwapFX(nodeA, nodeB) {
    if (!allowed() || document.hidden) return false;
    const a = cellCenter(nodeA);
    const b = cellCenter(nodeB);
    if (a && b) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'brm5-fx-helm-beam');
      svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
      svg.appendChild(line);
      document.body.appendChild(svg);
      window.setTimeout(() => svg.remove(), 840);
      [a, b].forEach(pt => {
        const ring = document.createElement('div');
        ring.className = 'brm5-fx-helm-ring';
        ring.setAttribute('aria-hidden', 'true');
        ring.style.left = `${pt.x}px`;
        ring.style.top = `${pt.y}px`;
        ring.innerHTML = '<span>🛡️</span>';
        document.body.appendChild(ring);
        const done = () => ring.remove();
        ring.addEventListener('animationend', done, { once: true });
        window.setTimeout(done, 920);
      });
    }
    toast('🛡️ Sob o Elmo de Aquiles: Aquiles trocou de lugar com Pátroclo!', 'brm-toast-turn', 1500);
    return true;
  }

  // Beta 5.0 — Efeitos exclusivos de Aquiles, Bloody Mary, Sun Wukong e Yennenga (somente visuais).
  function achillesFuryFX(nodeId, message = '⚡ FÚRIA DE AQUILES DESPERTADA! (+2 ATK)') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (c) {
      const burst = document.createElement('div');
      burst.className = 'brm5-fx-achilles-fury';
      burst.setAttribute('aria-hidden', 'true');
      burst.style.left = `${c.x}px`;
      burst.style.top = `${c.y}px`;
      burst.innerHTML = '<span>⚡</span>';
      document.body.appendChild(burst);
      const done = () => burst.remove();
      burst.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1150);
      areaBurst(nodeId, 'gold');
      effectPulseElement(c.cell, 'brm5-cell-achilles-fury', 1100);
    }
    if (message) toast(message, 'brm-toast-cancel', 1750);
    return true;
  }

  function mirrorShatterFX(nodeId, message = '') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (c) {
      const ring = document.createElement('div');
      ring.className = 'brm5-fx-mirror-ring';
      ring.setAttribute('aria-hidden', 'true');
      ring.style.left = `${c.x}px`;
      ring.style.top = `${c.y}px`;
      ring.innerHTML = '<span>🪞</span>';
      document.body.appendChild(ring);
      const doneRing = () => ring.remove();
      ring.addEventListener('animationend', doneRing, { once: true });
      window.setTimeout(doneRing, 1050);

      for (let i = 0; i < 6; i++) {
        const shard = document.createElement('div');
        shard.className = 'brm5-fx-mirror-shard';
        shard.setAttribute('aria-hidden', 'true');
        shard.style.left = `${c.x}px`;
        shard.style.top = `${c.y}px`;
        document.body.appendChild(shard);
        const angle = (Math.PI * 2 * i) / 6 + (i % 2 ? 0.22 : -0.18);
        const dist = 58 + (i % 3) * 18;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist;
        const rot = Math.round((angle * 180) / Math.PI) + 45;
        const done = () => shard.remove();
        if (shard.animate) {
          const anim = shard.animate([
            { transform: `translate(-50%,-50%) rotate(${rot}deg) scale(.4)`, opacity: 0.95 },
            { transform: `translate(calc(-50% + ${dx * 0.65}px), calc(-50% + ${dy * 0.65}px)) rotate(${rot + 65}deg) scale(1.15)`, opacity: 1, offset: 0.45 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot + 140}deg) scale(.55)`, opacity: 0 }
          ], { duration: 640 + i * 35, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
          anim.addEventListener('finish', done, { once: true });
          anim.addEventListener('cancel', done, { once: true });
        }
        window.setTimeout(done, 950);
      }
      effectPulseElement(c.cell, 'brm5-cell-mirror', 950);
    }
    if (message) toast(message, 'brm-toast-choice', 1650);
    return true;
  }

  function wukongCloneFX(fromNodeId, toNodeId, message = '☁️ Sun Wukong invocou um Clone!') {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId);
    const to = cellCenter(toNodeId);
    if (from && to) {
      const dx = to.x - from.x, dy = to.y - from.y;
      for (let i = 0; i < 5; i++) {
        const spark = document.createElement('div');
        spark.className = 'brm5-fx-wukong-spark';
        spark.setAttribute('aria-hidden', 'true');
        spark.style.left = `${from.x}px`;
        spark.style.top = `${from.y}px`;
        document.body.appendChild(spark);
        const spread = (i - 2) * 14;
        const done = () => spark.remove();
        if (spark.animate) {
          const anim = spark.animate([
            { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0.2 },
            { transform: `translate(calc(-50% + ${dx * 0.5 + spread}px), calc(-50% + ${dy * 0.5 - 24}px)) scale(1.25)`, opacity: 1, offset: 0.5 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.5)`, opacity: 0 }
          ], { duration: 480 + i * 45, delay: i * 30, easing: 'ease-out' });
          anim.addEventListener('finish', done, { once: true });
          anim.addEventListener('cancel', done, { once: true });
        }
        window.setTimeout(done, 850);
      }
    }
    if (to) {
      const cloud = document.createElement('div');
      cloud.className = 'brm5-fx-wukong-cloud';
      cloud.setAttribute('aria-hidden', 'true');
      cloud.style.left = `${to.x}px`;
      cloud.style.top = `${to.y}px`;
      cloud.innerHTML = '<span>☁️</span>';
      document.body.appendChild(cloud);
      const done = () => cloud.remove();
      cloud.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 980);
      effectPulseElement(to.cell, 'brm5-cell-wukong-clone', 920);
    }
    if (message) toast(message, 'brm-toast-turn', 1450);
    return true;
  }

  function yennengaVolleyFX(fromNodeId, toNodeId, message = '🏹 Chuva de Flechas de Yennenga!') {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId);
    const to = cellCenter(toNodeId);
    if (from && to) {
      const dx = to.x - from.x, dy = to.y - from.y;
      const angle = Math.atan2(dy, dx) * (180 / Math.PI);
      for (let i = 0; i < 4; i++) {
        const arrow = document.createElement('div');
        arrow.className = 'brm3-proj brm3-proj-arrow brm-strike-yennenga';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.style.left = `${from.x + (i - 1.5) * 9}px`;
        arrow.style.top = `${from.y + (i - 1.5) * 6}px`;
        document.body.appendChild(arrow);
        const done = () => arrow.remove();
        if (arrow.animate) {
          const anim = arrow.animate([
            { transform: `translate(-50%,-50%) rotate(${angle}deg) scale(.6)`, opacity: 0.2 },
            { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 22}px)) rotate(${angle}deg) scale(1.15)`, opacity: 1, offset: 0.48 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${angle}deg) scale(1.25)`, opacity: 0 }
          ], { duration: 360, delay: i * 65, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
          anim.addEventListener('finish', done, { once: true });
          anim.addEventListener('cancel', done, { once: true });
        }
        window.setTimeout(done, 720);
      }
      window.setTimeout(() => areaBurst(toNodeId, 'gold'), 220);
    }
    if (message) toast(message, 'brm-toast-turn', 1450);
    return true;
  }

  function yennengaShieldFX(fromNodeId, toNodeId, absorbed = 1) {
    if (!allowed() || document.hidden) return false;
    const from = cellCenter(fromNodeId);
    const to = cellCenter(toNodeId);
    if (from && to) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'brm5-fx-shield-beam');
      svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
      svg.appendChild(line);
      document.body.appendChild(svg);
      window.setTimeout(() => svg.remove(), 760);
      effectPulseElement(to.cell, 'brm5-cell-yennenga-shield', 850);
    }
    if (absorbed > 0) toast(`🛡️ Arqueira absorveu ${absorbed} de dano por Yennenga!`, 'brm-toast-heal', 1350);
    return true;
  }

  // Beta 6.0 — Efeitos exclusivos de Houdini & Bess e O Gênio (somente visuais).
  function houdiniEscapeFX(fromNodeId, toNodeId, message = '') {
    if (!allowed() || document.hidden) return false;
    const from = Number.isInteger(fromNodeId) && fromNodeId >= 0 ? cellCenter(fromNodeId) : null;
    const to = Number.isInteger(toNodeId) && toNodeId >= 0 ? cellCenter(toNodeId) : null;
    const spawnSmoke = (pt, glyph) => {
      const smoke = document.createElement('div');
      smoke.className = 'brm6-fx-houdini-smoke';
      smoke.setAttribute('aria-hidden', 'true');
      smoke.style.left = `${pt.x}px`;
      smoke.style.top = `${pt.y}px`;
      smoke.innerHTML = `<span>${glyph}</span>`;
      document.body.appendChild(smoke);
      const done = () => smoke.remove();
      smoke.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1050);
    };
    const spawnCardBurst = (pt, count = 6) => {
      const suits = ['♠', '♥', '♦', '♣', '★', '✦'];
      for (let i = 0; i < count; i++) {
        const card = document.createElement('div');
        card.className = 'brm6-fx-houdini-card';
        card.setAttribute('aria-hidden', 'true');
        card.textContent = suits[i % suits.length];
        card.style.left = `${pt.x}px`;
        card.style.top = `${pt.y}px`;
        document.body.appendChild(card);
        const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
        const dist = 54 + (i % 2) * 18;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - 10;
        const rot = (i % 2 ? 1 : -1) * (160 + i * 25);
        const done = () => card.remove();
        if (card.animate) {
          const anim = card.animate([
            { transform: 'translate(-50%,-50%) scale(.4) rotate(0deg)', opacity: 0.95 },
            { transform: `translate(calc(-50% + ${dx * 0.65}px), calc(-50% + ${dy * 0.65}px)) scale(1.12) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.48 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.55) rotate(${rot}deg)`, opacity: 0 }
          ], { duration: 680 + i * 35, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
          anim.addEventListener('finish', done, { once: true });
          anim.addEventListener('cancel', done, { once: true });
        }
        window.setTimeout(done, 1000);
      }
    };
    if (from) {
      spawnSmoke(from, '💨');
      spawnCardBurst(from, 5);
    }
    if (to) {
      window.setTimeout(() => {
        spawnSmoke(to, '🎩');
        spawnCardBurst(to, 6);
        effectPulseElement(to.cell, 'brm6-cell-houdini', 980);
      }, from && to !== from ? 130 : 0);
    }
    if (from && to && fromNodeId !== toNodeId) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'brm6-fx-houdini-arc');
      svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
      svg.appendChild(line);
      document.body.appendChild(svg);
      window.setTimeout(() => svg.remove(), 820);
    }
    if (message) toast(message, 'brm-toast-turn', 1550);
    return true;
  }

  function houdiniReviveFX(nodeId, message = '🎩 PARTE DO ESPETÁCULO! Retornou com 4 PV!') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (c) {
      const burst = document.createElement('div');
      burst.className = 'brm6-fx-houdini-revive';
      burst.setAttribute('aria-hidden', 'true');
      burst.style.left = `${c.x}px`;
      burst.style.top = `${c.y}px`;
      burst.innerHTML = '<span>🎩</span>';
      document.body.appendChild(burst);
      const done = () => burst.remove();
      burst.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1200);
      houdiniEscapeFX(-1, nodeId, '');
      areaBurst(nodeId, 'gold');
      effectPulseElement(c.cell, 'brm6-cell-houdini', 1200);
    }
    if (message) toast(message, 'brm-toast-heal', 1800);
    return true;
  }

  function houdiniBoostFX(nodeId, message = '') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (c) {
      const suits = ['♠', '♦', '♥', '♣', '★'];
      for (let i = 0; i < 5; i++) {
        const card = document.createElement('div');
        card.className = 'brm6-fx-houdini-card';
        card.setAttribute('aria-hidden', 'true');
        card.textContent = suits[i % suits.length];
        card.style.left = `${c.x}px`;
        card.style.top = `${c.y}px`;
        document.body.appendChild(card);
        const angle = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / 4;
        const dist = 48 + (i % 2) * 14;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - 14;
        const done = () => card.remove();
        if (card.animate) {
          const anim = card.animate([
            { transform: 'translate(-50%,-50%) scale(.45) rotate(0deg)', opacity: 0.95 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.08) rotate(${(i - 2) * 55}deg)`, opacity: 0 }
          ], { duration: 600 + i * 35, easing: 'ease-out' });
          anim.addEventListener('finish', done, { once: true });
          anim.addEventListener('cancel', done, { once: true });
        }
        window.setTimeout(done, 900);
      }
      effectPulseElement(c.cell, 'brm6-cell-houdini', 780);
    }
    if (message) toast(message, 'brm-toast-turn', 1350);
    return true;
  }

  function genioWishFX(nodeId, message = '✨ PODER D\'O GÊNIO!') {
    if (!allowed() || document.hidden) return false;
    const c = cellCenter(nodeId);
    if (c) {
      const vortex = document.createElement('div');
      vortex.className = 'brm6-fx-genio-vortex';
      vortex.setAttribute('aria-hidden', 'true');
      vortex.style.left = `${c.x}px`;
      vortex.style.top = `${c.y}px`;
      vortex.innerHTML = '<span>🪔</span>';
      document.body.appendChild(vortex);
      const done = () => vortex.remove();
      vortex.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1200);

      for (let i = 0; i < 7; i++) {
        const spark = document.createElement('div');
        spark.className = 'brm6-fx-genio-spark';
        spark.setAttribute('aria-hidden', 'true');
        spark.style.left = `${c.x}px`;
        spark.style.top = `${c.y}px`;
        document.body.appendChild(spark);
        const a0 = (Math.PI * 2 * i) / 7;
        const a1 = a0 + 1.15;
        const r1 = 36 + (i % 3) * 10;
        const r2 = 66 + (i % 2) * 16;
        const doneS = () => spark.remove();
        if (spark.animate) {
          const anim = spark.animate([
            { transform: 'translate(-50%,-50%) scale(.35)', opacity: 0.25 },
            { transform: `translate(calc(-50% + ${Math.cos(a0) * r1}px), calc(-50% + ${Math.sin(a0) * r1 - 12}px)) scale(1.25)`, opacity: 1, offset: 0.45 },
            { transform: `translate(calc(-50% + ${Math.cos(a1) * r2}px), calc(-50% + ${Math.sin(a1) * r2 - 28}px)) scale(.45)`, opacity: 0 }
          ], { duration: 760 + i * 40, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
          anim.addEventListener('finish', doneS, { once: true });
          anim.addEventListener('cancel', doneS, { once: true });
        }
        window.setTimeout(doneS, 1100);
      }
      effectPulseElement(c.cell, 'brm6-cell-genio', 1100);
    }
    if (message) toast(message, 'brm-toast-choice', 1650);
    return true;
  }

  function genioFreedFX(fromNodeId, toNodeId, message = '🧞 EU ESTOU LIVRE!') {
    if (!allowed() || document.hidden) return false;
    const from = Number.isInteger(fromNodeId) && fromNodeId >= 0 ? cellCenter(fromNodeId) : null;
    const to = Number.isInteger(toNodeId) && toNodeId >= 0 ? cellCenter(toNodeId) : null;
    if (from && to && fromNodeId !== toNodeId) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'brm6-fx-genio-beam');
      svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.x); line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x); line.setAttribute('y2', to.y);
      svg.appendChild(line);
      document.body.appendChild(svg);
      window.setTimeout(() => svg.remove(), 860);
    }
    if (to) {
      const wave = document.createElement('div');
      wave.className = 'brm6-fx-genio-wave';
      wave.setAttribute('aria-hidden', 'true');
      wave.style.left = `${to.x}px`;
      wave.style.top = `${to.y}px`;
      document.body.appendChild(wave);
      const done = () => wave.remove();
      wave.addEventListener('animationend', done, { once: true });
      window.setTimeout(done, 1050);
      genioWishFX(toNodeId, '');
    }
    if (message) toast(message, 'brm-toast-turn', 1650);
    return true;
  }

  window.BRMatchedFX = { draw, syncDiscard, combatStart, combatResult, power, moveUnit, heroAbility, openHelp, closeHelp, turnChange, choicePrompt, cancel, heal, forcedDiscard, exhaust, combatValue, reinforce, simultaneousKO, bloodDrain, fogDrift, vanishFX, transformFX, deduceFX, secretPassage, areaBurst, rageFX, basketFX, doorFX, highGroundFX, bonusAttackFX, goldenReflectFX, helmSwapFX, achillesFuryFX, mirrorShatterFX, wukongCloneFX, yennengaVolleyFX, yennengaShieldFX, houdiniEscapeFX, houdiniReviveFX, houdiniBoostFX, genioWishFX, genioFreedFX };
})();
