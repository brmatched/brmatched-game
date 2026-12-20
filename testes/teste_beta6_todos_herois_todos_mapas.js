'use strict';
// ============================================================================
// BRMATCHED BETA 6.0 — TESTE EXAUSTIVO: HOUDINI & O GÊNIO × TODOS OS 16 HERÓIS
// ANTERIORES + DUELO ENTRE SI × TODOS OS 9 MAPAS (OFFLINE + INTERAÇÕES + ONLINE)
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'multiplayer-server', 'server.js');

const EXISTING_16_HEROES = [
  'medusa', 'arthur', 'alice', 'sinbad', 'bigfoot', 'robinhood',
  'sherlock', 'dracula', 'invisible', 'jekyll',
  'beowulf', 'littlered',
  'aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga'
];

const NEW_2_HEROES = ['houdini', 'genio'];
const ALL_18_HEROES = [...EXISTING_16_HEROES, ...NEW_2_HEROES];

const ALL_9_ARENAS = [
  'marmoreal',
  'sarpedon',
  'floresta_sherwood',
  'yukon',
  'soho',
  'mansao_baskerville',
  'heorot',
  'jardins_suspensos',
  'mina_rei_salomao'
];

const failures = [];
let passed = 0;

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}\n     ↳ ${err.stack ? err.stack.split('\n').slice(0, 4).join('\n       ') : err.message}`);
    failures.push({ name, error: err.message });
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}\n     ↳ ${err.stack ? err.stack.split('\n').slice(0, 4).join('\n       ') : err.message}`);
    failures.push({ name, error: err.message });
  }
}

// ============================================================================
// HARNESS COMPLETO DE CLIENTE (DOM + ENGINE + BRIDGE B5 + BRIDGE B6 + FX + ONLINE)
// ============================================================================
function createClientContext(opts = {}) {
  const byId = new Map();
  const storage = new Map();
  const timers = [];
  const intervals = [];

  function makeEl(tag, id) {
    const classes = new Set();
    const children = [];
    const attrs = new Map();
    const el = {
      tagName: (tag || 'DIV').toUpperCase(),
      id: id || '',
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      dataset: {},
      children,
      hidden: false,
      value: '',
      disabled: false,
      offsetWidth: 100,
      offsetHeight: 40,
      _innerText: '',
      _textContent: '',
      _innerHTML: '',
      get innerText() { return this._innerText; },
      set innerText(v) { this._innerText = String(v); this._textContent = String(v); },
      get textContent() { return this._textContent; },
      set textContent(v) { this._textContent = String(v); this._innerText = String(v); },
      get innerHTML() { return this._innerHTML; },
      set innerHTML(v) { this._innerHTML = String(v); children.length = 0; },
      classList: {
        add(...c) { c.forEach(x => classes.add(x)); },
        remove(...c) { c.forEach(x => classes.delete(x)); },
        contains(x) { return classes.has(x); },
        toggle(x, f) {
          if (f === undefined) {
            if (classes.has(x)) classes.delete(x);
            else classes.add(x);
          } else if (f) classes.add(x);
          else classes.delete(x);
        }
      },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => classes.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) || ''; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) {
        if (c) {
          c.parentNode = el;
          children.push(c);
          if (c.id) byId.set(c.id, c);
        }
        return c;
      },
      insertBefore(n, ref) {
        if (!n) return n;
        n.parentNode = el;
        const i = children.indexOf(ref);
        if (i >= 0) children.splice(i, 0, n);
        else children.push(n);
        if (n.id) byId.set(n.id, n);
        return n;
      },
      replaceChild(n, o) {
        const i = children.indexOf(o);
        if (n) n.parentNode = el;
        if (i >= 0) children[i] = n;
        else children.push(n);
        return o;
      },
      removeChild(o) {
        const i = children.indexOf(o);
        if (i >= 0) children.splice(i, 1);
        return o;
      },
      append(...cs) { cs.forEach(c => this.appendChild(c)); },
      prepend(...cs) { cs.reverse().forEach(c => { if (c) { c.parentNode = el; children.unshift(c); } }); },
      replaceChildren(...cs) { children.length = 0; cs.forEach(c => this.appendChild(c)); },
      addEventListener() {},
      removeEventListener() {},
      click() { if (typeof this.onclick === 'function') this.onclick(); },
      getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800, right: 1200, bottom: 800 }; },
      querySelector(sel) {
        if (sel === 'button') return children.find(c => c.tagName === 'BUTTON') || null;
        if (sel === '.b5-hud-badges') return children.find(c => String(c.className).includes('b5-hud-badges')) || null;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'button') return children.filter(c => c.tagName === 'BUTTON');
        return [];
      },
      closest() { return null; },
      animate() { return { onfinish: null, finished: Promise.resolve(), cancel() {}, addEventListener() {}, removeEventListener() {} }; },
      remove() {
        if (this.parentNode && Array.isArray(this.parentNode.children)) {
          const idx = this.parentNode.children.indexOf(this);
          if (idx >= 0) this.parentNode.children.splice(idx, 1);
        }
      }
    };
    if (id) byId.set(id, el);
    return el;
  }

  const document = {
    body: makeEl('body', 'body'),
    head: makeEl('head', 'head'),
    documentElement: makeEl('html', 'html'),
    getElementById(id) { if (!byId.has(id)) makeEl('div', id); return byId.get(id); },
    createElement(tag) { return makeEl(tag); },
    createElementNS(ns, tag) { return makeEl(tag); },
    createDocumentFragment() { return makeEl('fragment'); },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) return byId.get(sel.slice(1)) || null;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {}
  };

  const ctx = {
    window: {},
    document,
    console: {
      log() {},
      info() {},
      warn(...a) { if (opts.verbose) console.warn('[CTX WARN]', ...a); },
      error(...a) { ctx.__errors.push(a.map(String).join(' ')); }
    },
    __errors: [],
    alert(msg) { ctx.__errors.push('ALERT: ' + msg); },
    confirm() { return true; },
    fetch: globalThis.fetch,
    URL,
    location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1', href: 'http://127.0.0.1/' },
    EventSource: function () { return { addEventListener() {}, close() {} }; },
    performance: { now: () => Date.now() },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame(fn) { timers.push({ fn, id: timers.length + 1, cancelled: false }); return timers.length; },
    setTimeout(fn) {
      const rec = { fn, id: timers.length + 1, cancelled: false };
      timers.push(rec);
      return rec.id;
    },
    clearTimeout(id) {
      const rec = timers.find(t => t.id === id);
      if (rec) rec.cancelled = true;
    },
    setInterval(fn) { intervals.push(fn); return intervals.length; },
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
    navigator: { userAgent: 'node-test' },
    localStorage: {
      getItem: (k) => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: {
      getItem: () => null,
      setItem() {},
      removeItem() {}
    },
    Audio: function () { return { play: () => Promise.resolve(), pause: () => {} }; },
    Image: function () { return {}; },
    Element: { prototype: { animate: () => ({ onfinish: null, finished: Promise.resolve(), cancel() {}, addEventListener() {}, removeEventListener() {} }) } },
    HTMLElement: function () {},
    getComputedStyle: () => ({ getPropertyValue: () => '' })
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);

  // Carrega a cadeia real do Beta 6.0 (incluindo bridge Beta 6 + SFX + FX + Online)
  const scripts = [
    'dados.js',
    'beta5/regras_beta5.js',
    'beta5/ia_beta5.js',
    'beta5/online_sync_beta5.js',
    'beta5/online_client_beta5.js',
    'beta5/ui_hud_beta5.js',
    'beta5/modais_beta5.js',
    'auditoria_cartas_v98.js',
    'audio_catalogo_v96_12.js',
    'engine.js',
    'beta5/audio_beta5_sfx.js',
    'beta5/engine_beta5_bridge.js',
    'beta6/audio_beta6_sfx.js',
    'beta6/engine_beta6_bridge.js',
    'efeitos.js',
    'partidas.js'
  ];
  if (opts.includeOnline) scripts.push('online_multiplayer.js');

  for (const rel of scripts) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }

  ctx.__flushTimers = (max = 80) => {
    let guard = 0;
    while (timers.length && guard++ < max) {
      const rec = timers.shift();
      if (!rec || rec.cancelled) continue;
      rec.fn();
    }
  };
  ctx.__clearAllTimers = () => { timers.length = 0; };
  return ctx;
}

// ============================================================================
// VALIDADOR DE INVARIANTES PARA TODOS OS 18 HERÓIS E TODOS OS 9 MAPAS
// ============================================================================
function checkInvariants(ctx, label) {
  const res = vm.runInContext(`(() => {
    const errs = [];
    for (const [tag, f] of [['P1', fighter1], ['P2', fighter2]]) {
      if (!f || !f.id) { errs.push(tag + ' ausente'); continue; }
      if (!Number.isFinite(f.hp) || f.hp < 0 || f.hp > f.maxHp) {
        errs.push(tag + ' (' + f.id + ') HP inválido: ' + f.hp + '/' + f.maxHp);
      }
      for (const s of (f.sidekicks || [])) {
        if (!Number.isFinite(s.hp) || s.hp < 0 || s.hp > (s.maxHp || 99)) {
          errs.push(tag + ' sidekick ' + s.name + ' HP inválido: ' + s.hp + '/' + s.maxHp);
        }
      }
      // Conservação de cartas (quando não há combate/boost/escolha pendente)
      if (interactionState === 'IDLE' && !pendingAttackCard && !pendingDefenseCard && !pendingArthurBoostCard && !v59ChoiceActive && !isSelectingBoostCard) {
        const heroDef = HEROES_DATA.find(h => h.id === f.id);
        const hasHidden = [...(f.hand || []), ...(f.deck || [])].some(c => c && c.hidden);
        if (!hasHidden) {
          const cleanDiscard = (f.discard || []).filter(c => c && !c.isStartingBasket && !c.isBonusAttack);
          const totalCards = (f.deck?.length || 0) + (f.hand?.length || 0) + cleanDiscard.length;
          if (totalCards !== 30) {
            errs.push(tag + ' (' + f.id + ') conservação violada: total=' + totalCards +
              ' (deck=' + f.deck.length + ', hand=' + f.hand.length + ', cleanDisc=' + cleanDiscard.length + ')');
          } else {
            try {
              BRMatchedCardAudit.validateInventory(heroDef, [f.deck, f.hand, cleanDiscard]);
            } catch (e) {
              errs.push(tag + ' (' + f.id + ') auditoria inventário: ' + e.message);
            }
          }
        }
      }
      // Regras específicas de heróis
      if (f.id === 'alice' && f.size !== 'BIG' && f.size !== 'SMALL') {
        errs.push(tag + ' Alice tamanho inválido: ' + f.size);
      }
      if (f.id === 'jekyll' && f.form !== 'JEKYLL' && f.form !== 'HYDE') {
        errs.push(tag + ' Jekyll forma inválida: ' + f.form);
      }
      if (f.id === 'beowulf') {
        const rage = Number(f.rage ?? -1);
        if (!Number.isFinite(rage) || rage < 0 || rage > 3) {
          errs.push(tag + ' Beowulf Fúria fora de 0..3: ' + f.rage);
        }
      }
      if (f.id === 'invisible' && interactionState === 'IDLE') {
        const fogs = Array.isArray(f.fogNodes) ? f.fogNodes : [];
        if (fogs.length !== 3) {
          errs.push(tag + ' Homem Invisível névoas != 3: ' + fogs.length);
        }
      }
      if (f.id === 'sun_wukong') {
        const aliveClones = (f.sidekicks || []).filter(s => s && s.hp > 0 && s.pos >= 0).length;
        const resv = Number(f.clonesInReserve ?? -1);
        if (aliveClones + resv !== 3) {
          errs.push(tag + ' Sun Wukong clones invariante quebrada: alive=' + aliveClones + ' reserve=' + resv);
        }
      }
      if (f.id === 'aquiles') {
        const patroclusAlive = (f.sidekicks || []).some(s => s && s.hp > 0 && s.pos >= 0);
        if (!patroclusAlive && !f.patroclusFallen && (f.sidekicks || []).length > 0) {
          errs.push(tag + ' Aquiles: Pátroclo caiu mas patroclusFallen=false');
        }
      }
      if (f.id === 'houdini' && interactionState === 'IDLE' && !isSelectingBoostCard && f.houdiniBoostedManeuver) {
        errs.push(tag + ' Houdini: houdiniBoostedManeuver ficou preso como true em IDLE');
      }
    }
    // Verifica colisão e posições dentro do mapa
    const seenPos = new Map();
    for (const u of [...getAllMyFighters(1), ...getAllMyFighters(2)]) {
      if (u.obj.pos < 0 || u.obj.pos >= BOARD_NODES.length) {
        errs.push('Posição fora do mapa (' + activeArenaId + '): ' + u.obj.name + '@' + u.obj.pos);
      }
      if (seenPos.has(u.obj.pos)) {
        errs.push('COLISÃO na casa ' + u.obj.pos + ' (' + activeArenaId + '): ' + seenPos.get(u.obj.pos) + ' e ' + u.obj.name);
      }
      seenPos.set(u.obj.pos, u.obj.name);
    }
    return errs;
  })()`, ctx);
  assert(res.length === 0, `[${label}] Invariantes violadas: ${res.join(' | ')}`);
}

// ============================================================================
// RESOLUÇÃO AUTOMÁTICA DE QUALQUER INTERAÇÃO HUMANA (TODAS AS GERAÇÕES + B6)
// ============================================================================
function autoResolveAnyHumanPrompt(ctx, maxSteps = 40, mulliganAccept = false, tryHoudiniBoost = false) {
  for (let i = 0; i < maxSteps; i++) {
    ctx.__flushTimers(50);
    const acted = vm.runInContext(`(() => {
      if (isGameOver) return false;
      if (v59ChoiceActive && typeof v59ActiveAutoResolve === 'function') {
        v59ActiveAutoResolve();
        return true;
      }
      const v59Modal = document.getElementById('v59-choice-modal');
      if (v59Modal && v59Modal.classList.contains('active')) {
        const btn = document.getElementById('v59-choice-options')?.querySelector('button');
        if (btn) { btn.click(); return true; }
      }
      if (interactionState === 'HAND_CARD_PICK' && pendingHandPick) {
        const opt = pendingHandPick.options?.[0];
        if (opt && typeof finishHandCardPick === 'function') { finishHandCardPick(opt); return true; }
      }
      if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) {
        const opt = pendingBoardPick.options?.[0];
        if (opt && typeof finishBoardDirectPick === 'function') { finishBoardDirectPick(opt); return true; }
      }
      if (interactionState === 'SETUP_MULLIGAN') {
        confirmMulliganDecision(${mulliganAccept ? 'true' : 'false'});
        return true;
      }
      if (interactionState === 'SETUP_ALICE_SIZE') {
        confirmAliceInitialSize('BIG');
        return true;
      }
      if (interactionState === 'SETUP_SIDEKICKS' && currentSetupTask) {
        const nodes = getValidSidekickSetupNodes(currentSetupTask.fighter);
        if (nodes.length) { onCellClicked(nodes[0]); return true; }
      }
      if (interactionState === 'SETUP_FOG' && currentSetupTask) {
        const nodes = getValidFogSetupNodes(currentSetupTask.fighter);
        if (nodes.length) { onCellClicked(nodes[0]); return true; }
      }
      if (interactionState === 'DEFEND_SELECT_CARD') {
        const defOwner = tempTarget?.player === 1 ? fighter1 : fighter2;
        const validIdx = (defOwner?.hand || []).findIndex(c => isCardValidForDefense(c, tempTarget));
        onHumanDefenseSelected(validIdx >= 0 ? validIdx : -1);
        return true;
      }
      if (interactionState === 'ATTACK_BOOST_SELECT') { onHumanAttackBoostSelected(-1); return true; }
      if (interactionState === 'ARTHUR_PRE_BOOST_SELECT') { skipArthurPreBoost(); return true; }
      if (interactionState === 'POST_COMBAT_MOVE') { skipCurrentFighterMove(); return true; }
      if (interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice?.candidates?.length) {
        onCellClicked(pendingCombatMoveChoice.candidates[0].obj.pos);
        return true;
      }
      if (interactionState === 'DIVINE_INTERVENTION_TELEPORT') {
        const arthurNode = fighter1.id === 'arthur' ? fighter1 : fighter2;
        const free = BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id) && shareZone(arthurNode.pos, id))
          ?? BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id));
        if (Number.isInteger(free)) { onCellClicked(free); return true; }
      }
      if (interactionState === 'LOOKING_GLASS_TELEPORT') {
        if (pendingBewildermentChoice) { skipCurrentFighterMove(); return true; }
        const free = BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id));
        if (Number.isInteger(free)) { onCellClicked(free); return true; }
      }
      if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection?.unit) {
        onCellClicked(pendingBigfootZoneSelection.unit.pos);
        return true;
      }
      if (interactionState === 'WINGED_FRENZY_REVIVE' && pendingWingedFrenzyRevive?.owner) {
        const f = pendingWingedFrenzyRevive.owner;
        const free = BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id) && shareZone(f.pos, id))
          ?? BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id));
        if (Number.isInteger(free)) { onCellClicked(free); return true; }
      }
      if (interactionState === 'DISCARD_EXCESS') {
        manualDiscardCard(0);
        return true;
      }
      if (interactionState === 'MANEUVER_QUEUE') {
        const curOwner = activePlayer === 1 ? fighter1 : fighter2;
        // Exercita Artista da Fuga (reforço na manobra) para Houdini humano quando solicitado
        if (${tryHoudiniBoost ? 'true' : 'false'} && curOwner && curOwner.id === 'houdini' &&
            currentManeuverBoostBonus === 0 && !isSelectingBoostCard && !curOwner.houdiniBoostedManeuver &&
            curOwner.hand && curOwner.hand.length >= 2 && typeof toggleBoostSelection === 'function') {
          const bIdx = curOwner.hand.findIndex(c => c && c.boostEffect);
          if (bIdx >= 0) {
            toggleBoostSelection();
            if (isSelectingBoostCard) {
              playCardAction(bIdx);
              return true;
            }
          }
        }
        if (isSelectingBoostCard) {
          if (curOwner && curOwner.hand && curOwner.hand.length > 0) {
            playCardAction(0);
          } else if (typeof toggleBoostSelection === 'function') {
            toggleBoostSelection();
          }
          return true;
        }
        if (currentManeuverActor) {
          const houdiniTp = (typeof brm6GetHoudiniManeuverTeleportNodes === 'function')
            ? brm6GetHoudiniManeuverTeleportNodes(currentManeuverActor)
            : null;
          if (Array.isArray(houdiniTp) && houdiniTp.length > 0) {
            // Escolhe um espaço livre (preferindo próximo ao inimigo)
            const en = activePlayer === 1 ? fighter2 : fighter1;
            const adjEn = (ADJ_LIST[en.pos] || []).find(id => houdiniTp.includes(id));
            onCellClicked(Number.isInteger(adjEn) ? adjEn : houdiniTp[0]);
            return true;
          }
          const maxD = typeof getManeuverMaxDist === 'function'
            ? getManeuverMaxDist(currentManeuverActor)
            : (currentManeuverActor.owner.move + currentManeuverBoostBonus);
          const moves = maxD > 0 ? getValidMoves(currentManeuverActor.obj, maxD, activePlayer, false) : [];
          if (moves.length && currentManeuverActorDoorSpent === 0) onCellClicked(moves[0]);
          else skipCurrentFighterMove();
        } else if (maneuverFightersQueue.length) {
          onCellClicked(maneuverFightersQueue[0].obj.pos);
        } else {
          skipCurrentFighterMove();
        }
        return true;
      }
      if (interactionState === 'RESTLESS_SPIRITS_SELECT') {
        const cur = activePlayer === 1 ? fighter1 : fighter2;
        const merlin = (cur.sidekicks || []).find(s => s.name === 'Merlin' && s.hp > 0 && s.pos >= 0);
        if (merlin) { onCellClicked(merlin.pos); return true; }
      }
      if (interactionState === 'RESTLESS_SPIRITS_ADJACENT' && restlessSpiritsPrimaryNode !== null) {
        const adj = (ADJ_LIST[restlessSpiritsPrimaryNode] || [])[0];
        if (Number.isInteger(adj)) { onCellClicked(adj); return true; }
      }
      const prophModal = document.getElementById('prophecy-modal');
      if (prophModal && prophModal.classList.contains('active')) {
        const kids = document.getElementById('prophecy-cards-container')?.children || [];
        if (kids.length > 0) {
          if (kids[0]) kids[0].click();
          if (prophModal.classList.contains('active') && kids[1]) kids[1].click();
          return true;
        }
      }
      const lgModal = document.getElementById('looking-glass-modal');
      if (lgModal && lgModal.classList.contains('active')) {
        toggleLookingGlassChoice('draw'); toggleLookingGlassChoice('heal'); confirmLookingGlassChoices(); return true;
      }
      const inspModal = document.getElementById('inspect-hand-modal');
      if (inspModal && inspModal.classList.contains('active')) { closeInspectHandModal(); return true; }
      const oppModal = document.getElementById('opponent-hand-modal');
      if (oppModal && oppModal.classList.contains('active')) {
        const first = document.getElementById('opponent-hand-grid')?.children?.[0];
        if (first) { first.click(); return true; }
      }
      const healModal = document.getElementById('medusa-start-modal');
      if (healModal && healModal.classList.contains('active') && typeof closeMedusaStartModal === 'function') {
        closeMedusaStartModal(); return true;
      }
      return false;
    })()`, ctx);
    if (!acted) break;
  }
  ctx.__flushTimers(50);
}

function setupMatch(ctx, h1Id, h2Id, arenaId, mode = 'solo', mulliganAccept = false) {
  vm.runInContext(`
    currentGameMode = ${JSON.stringify(mode)};
    p1HeroIdx = HEROES_DATA.findIndex(h => h.id === ${JSON.stringify(h1Id)});
    p2HeroIdx = HEROES_DATA.findIndex(h => h.id === ${JSON.stringify(h2Id)});
    p1Confirmed = true; p2Confirmed = true;
    selectedBattleArena = ${JSON.stringify(arenaId)};
    launchBattle(1);
    document.getElementById('arena-screen').classList.add('active');
  `, ctx);
  autoResolveAnyHumanPrompt(ctx, 30, mulliganAccept, false);
}

function playHumanAction(ctx, playerNum, stepNum = 0) {
  vm.runInContext(`(() => {
    const p = ${playerNum};
    if (isGameOver || isProcessingTurn || activePlayer !== p || interactionState !== 'IDLE') return;
    if (actionsLeft <= 0) { checkHandLimitBeforeEndTurn(); return; }
    const f = p === 1 ? fighter1 : fighter2;
    const myF = getAllMyFighters(p);
    const enF = getAllMyFighters(p === 1 ? 2 : 1);

    // 1. Tenta ataque legal
    for (let i = 0; i < f.hand.length; i++) {
      const c = f.hand[i];
      if (!c || (c.type !== 'ATAQUE' && c.type !== 'VERSATIL') || !brm3CardFormAllowed(c, f)) continue;
      const atks = myF.filter(u => c.who === 'ANY' || (c.who === 'HERO' && u.isHero) || (c.who === 'SIDEKICK' && !u.isHero));
      for (const a of atks) {
        const tgt = enF.find(e => canAttack(a, e));
        if (tgt) {
          tempAttackCardIdx = i; tempAttacker = a; tempTarget = tgt;
          processCombatLogic();
          return;
        }
      }
    }
    // 2. Tenta esquema legal (priorizando Três Desejos / esquemas do Beta 6)
    const schemeIdxs = [];
    for (let i = 0; i < f.hand.length; i++) {
      const c = f.hand[i];
      if (c && c.type === 'ESQUEMA' && brm3CardFormAllowed(c, f) &&
        myF.some(u => c.who === 'ANY' || (c.who === 'HERO' && u.isHero) || (c.who === 'SIDEKICK' && !u.isHero))) {
        schemeIdxs.push(i);
      }
    }
    if (schemeIdxs.length > 0 && ((${stepNum} % 2 === 0) || f.id === 'genio' || f.id === 'houdini')) {
      const beforeAct = actionsLeft;
      const beforeHand = f.hand.length;
      for (const sIdx of schemeIdxs) {
        playCardAction(sIdx);
        if (actionsLeft !== beforeAct || f.hand.length !== beforeHand || interactionState !== 'IDLE' || v59ChoiceActive) {
          return;
        }
      }
    }
    // 3. Manobra
    actionManeuver();
  })()`, ctx);
}

function runSoloMatch(h1, h2, mapId, label, opts = {}) {
  const useMulligan = !!opts.mulligan;
  const maxSteps = opts.maxSteps || 140;
  const ctx = createClientContext();
  setupMatch(ctx, h1, h2, mapId, 'solo', useMulligan);
  checkInvariants(ctx, `${label} init`);

  let steps = 0;
  let stuckCount = 0;
  let lastSig = '';
  let ko = false;

  for (let step = 0; step < maxSteps; step++) {
    const tryBoost = (h1 === 'houdini' && step % 5 === 2);
    autoResolveAnyHumanPrompt(ctx, 40, useMulligan, tryBoost);
    const st = vm.runInContext(`({
      isGameOver, activePlayer, actionsLeft, interactionState, v59ChoiceActive,
      hp1: fighter1.hp, hp2: fighter2.hp,
      p1: fighter1.pos, p2: fighter2.pos,
      d1: fighter1.deck.length, d2: fighter2.deck.length,
      h1: fighter1.hand.length, h2: fighter2.hand.length
    })`, ctx);
    if (st.isGameOver) { ko = true; break; }

    const sig = `${st.activePlayer}|${st.actionsLeft}|${st.interactionState}|${st.hp1}|${st.hp2}|${st.p1}|${st.p2}|${st.d1}|${st.d2}|${st.h1}|${st.h2}`;
    if (sig === lastSig) {
      stuckCount++;
      assert(stuckCount < 6, `DEADLOCK em ${h1}×${h2} (${mapId}) no passo ${step}: ${JSON.stringify(st)}`);
    } else {
      stuckCount = 0;
      lastSig = sig;
    }

    if (st.activePlayer === 2) {
      vm.runInContext(`if (interactionState === 'IDLE' && !isGameOver && activePlayer === 2) runAiTurn();`, ctx);
      autoResolveAnyHumanPrompt(ctx, 45, useMulligan, false);
    } else {
      playHumanAction(ctx, 1, step);
      autoResolveAnyHumanPrompt(ctx, 45, useMulligan, tryBoost);
    }
    steps++;
    checkInvariants(ctx, `${label} step=${step}`);
    assert(ctx.__errors.length === 0, `Erros JS em ${h1}×${h2} (${mapId}) step=${step}: ${ctx.__errors.join('; ')}`);
  }

  const endSt = vm.runInContext(`({ isGameOver, interactionState, v59ChoiceActive, hp1: fighter1.hp, hp2: fighter2.hp })`, ctx);
  assert(endSt.isGameOver || (endSt.interactionState === 'IDLE' && !endSt.v59ChoiceActive),
    `Estado final travado em ${h1}×${h2} (${mapId}): ${JSON.stringify(endSt)}`);
  assert(steps >= 4, `Poucas jogadas executadas (${steps})`);
  return { steps, ko, hp1: endSt.hp1, hp2: endSt.hp2 };
}

// ============================================================================
// EXECUÇÃO PRINCIPAL
// ============================================================================
(async () => {
  console.log('\n============================================================================');
  console.log('  BRMATCHED BETA 6.0 — TESTE COMPLETO: HOUDINI & O GÊNIO × TODOS OS HERÓIS');
  console.log('  18 HERÓIS (16 ANTERIORES + 2 NOVOS) × TODOS OS 9 MAPAS (OFFLINE + ONLINE)');
  console.log('============================================================================\n');

  // --------------------------------------------------------------------------
  // FASE 1: SETUP, INVENTÁRIO E RENDER EM TODOS OS 9 MAPAS (HOUDINI & O GÊNIO)
  // --------------------------------------------------------------------------
  console.log('--- FASE 1: SETUP, INVENTÁRIO & RENDER DE HOUDINI E O GÊNIO EM TODOS OS 9 MAPAS ---');
  for (let i = 0; i < ALL_9_ARENAS.length; i++) {
    const mapId = ALL_9_ARENAS[i];
    const oppH = EXISTING_16_HEROES[i];
    const oppG = EXISTING_16_HEROES[(i + 7) % EXISTING_16_HEROES.length];

    test(`1A.${i + 1} Setup/Render HUD+Tabuleiro: houdini × ${oppH} em ${mapId}`, () => {
      const ctx = createClientContext();
      setupMatch(ctx, 'houdini', oppH, mapId, 'solo', false);
      vm.runInContext(`updateArenaUI(true); drawBoardSvg(); renderHeroSideCard(1); renderHeroSideCard(2);`, ctx);
      checkInvariants(ctx, `phase1:houdini@${mapId}`);
      assert(ctx.__errors.length === 0, `Erros JS: ${ctx.__errors.join('; ')}`);
    });

    test(`1B.${i + 1} Setup/Render HUD+Tabuleiro: genio × ${oppG} em ${mapId}`, () => {
      const ctx = createClientContext();
      setupMatch(ctx, 'genio', oppG, mapId, 'solo', false);
      vm.runInContext(`updateArenaUI(true); drawBoardSvg(); renderHeroSideCard(1); renderHeroSideCard(2);`, ctx);
      checkInvariants(ctx, `phase1:genio@${mapId}`);
      assert(ctx.__errors.length === 0, `Erros JS: ${ctx.__errors.join('; ')}`);
    });
  }

  // --------------------------------------------------------------------------
  // FASE 2: HOUDINI × TODOS OS 16 HERÓIS ANTERIORES + O GÊNIO (34 PARTIDAS OFFLINE)
  // --------------------------------------------------------------------------
  const houdiniOpponents = [...EXISTING_16_HEROES, 'genio'];
  let totalTurns = 0;
  let totalKOs = 0;

  console.log('\n--- FASE 2A: HOUDINI (P1) × TODOS OS 17 ADVERSÁRIOS EM TODOS OS 9 MAPAS ---');
  for (let i = 0; i < houdiniOpponents.length; i++) {
    const opp = houdiniOpponents[i];
    const mapId = ALL_9_ARENAS[i % ALL_9_ARENAS.length];
    test(`2A.${String(i + 1).padStart(2, '0')} Solo P1=houdini × Bot=${opp} em ${mapId}`, () => {
      const r = runSoloMatch('houdini', opp, mapId, `2A:houdini×${opp}@${mapId}`, { mulligan: i % 2 === 1 });
      totalTurns += r.steps;
      if (r.ko) totalKOs++;
    });
  }

  console.log('\n--- FASE 2B: TODOS OS 17 HERÓIS (P1) × HOUDINI (BOT P2) EM TODOS OS 9 MAPAS ---');
  for (let i = 0; i < houdiniOpponents.length; i++) {
    const opp = houdiniOpponents[i];
    const mapId = ALL_9_ARENAS[(i + 4) % ALL_9_ARENAS.length];
    test(`2B.${String(i + 1).padStart(2, '0')} Solo P1=${opp} × Bot=houdini em ${mapId}`, () => {
      const r = runSoloMatch(opp, 'houdini', mapId, `2B:${opp}×houdini@${mapId}`, { mulligan: i % 2 === 0 });
      totalTurns += r.steps;
      if (r.ko) totalKOs++;
    });
  }

  // --------------------------------------------------------------------------
  // FASE 3: O GÊNIO × TODOS OS 16 HERÓIS ANTERIORES + HOUDINI (34 PARTIDAS OFFLINE)
  // --------------------------------------------------------------------------
  const genioOpponents = [...EXISTING_16_HEROES, 'houdini'];

  console.log('\n--- FASE 3A: O GÊNIO (P1) × TODOS OS 17 ADVERSÁRIOS EM TODOS OS 9 MAPAS ---');
  for (let i = 0; i < genioOpponents.length; i++) {
    const opp = genioOpponents[i];
    const mapId = ALL_9_ARENAS[(i + 2) % ALL_9_ARENAS.length];
    test(`3A.${String(i + 1).padStart(2, '0')} Solo P1=genio × Bot=${opp} em ${mapId}`, () => {
      const r = runSoloMatch('genio', opp, mapId, `3A:genio×${opp}@${mapId}`, { mulligan: i % 2 === 1 });
      totalTurns += r.steps;
      if (r.ko) totalKOs++;
    });
  }

  console.log('\n--- FASE 3B: TODOS OS 17 HERÓIS (P1) × O GÊNIO (BOT P2) EM TODOS OS 9 MAPAS ---');
  for (let i = 0; i < genioOpponents.length; i++) {
    const opp = genioOpponents[i];
    const mapId = ALL_9_ARENAS[(i + 6) % ALL_9_ARENAS.length];
    test(`3B.${String(i + 1).padStart(2, '0')} Solo P1=${opp} × Bot=genio em ${mapId}`, () => {
      const r = runSoloMatch(opp, 'genio', mapId, `3B:${opp}×genio@${mapId}`, { mulligan: i % 2 === 0 });
      totalTurns += r.steps;
      if (r.ko) totalKOs++;
    });
  }

  // --------------------------------------------------------------------------
  // FASE 4: INTERAÇÕES CRUZADAS CRÍTICAS (HERÓIS ANTIGOS × NOVOS × TODOS OS MAPAS)
  // --------------------------------------------------------------------------
  console.log('\n--- FASE 4: INTERAÇÕES CRUZADAS CRÍTICAS (REGRAS ESPECIAIS × TODOS OS 9 MAPAS) ---');

  // 4.1 Artista da Fuga em TODOS os 9 mapas (incluindo portas de Heorot, névoa, terreno elevado, passagens secretas)
  test('4.1 Houdini Artista da Fuga libera todos os espaços vazios em TODOS os 9 mapas', () => {
    for (const mapId of ALL_9_ARENAS) {
      const ctx = createClientContext();
      setupMatch(ctx, 'houdini', 'invisible', mapId, 'solo', false);
      const res = vm.runInContext(`(() => {
        const boostCard = fighter1.deck.find(c => c.name === 'Flourish') || fighter1.hand[0];
        brm6OnManeuverBoost(fighter1, boostCard, 1);
        const nodes = brm6GetHoudiniManeuverTeleportNodes({ obj: fighter1, isHero: true });
        const expected = BOARD_NODES.filter(n => !isNodeOccupied(n.id)).length;
        return { len: nodes ? nodes.length : -1, expected, totalNodes: BOARD_NODES.length };
      })()`, ctx);
      assert(res.len === res.expected && res.len > 10,
        `Mapa ${mapId}: Artista da Fuga retornou ${res.len} espaços, esperado ${res.expected}`);
    }
  });

  // 4.2 Mina do Rei Salomão: Passagens Secretas conectam movimento e bloqueiam melee para heróis antigos e novos
  test('4.2 Mina do Rei Salomão: Passagens Secretas funcionam no movimento e bloqueiam melee para heróis antigos + novos', () => {
    const sampleHeroes = ['houdini', 'genio', 'medusa', 'invisible', 'sun_wukong', 'yennenga', 'dracula', 'beowulf'];
    for (const h of sampleHeroes) {
      const ctx = createClientContext();
      setupMatch(ctx, h, 'arthur', 'mina_rei_salomao', 'solo', false);
      const res = vm.runInContext(`(() => {
        // Coloca P1 no nó 0 (Passagem Secreta) e P2 no nó 25 (Passagem Secreta)
        const sp = ARENAS_DATA.mina_rei_salomao.secretPassages;
        // Limpa sidekicks que por acaso estejam em sp[0] ou sp[5]
        [...getAllMyFighters(1), ...getAllMyFighters(2)].forEach((u, idx) => {
          if (!u.isHero && (u.obj.pos === sp[0] || u.obj.pos === sp[5])) {
            const free = BOARD_NODES.map(n => n.id).find(id => !sp.includes(id) && !isNodeOccupied(id));
            if (Number.isInteger(free)) u.obj.pos = free;
          }
        });
        fighter1.pos = sp[0];
        fighter2.pos = sp[5];
        const moves1 = getValidMoves(fighter1, 1, 1, false);
        const meleeBlocked = !canAttack({ obj: fighter1, isHero: true, player: 1 }, { obj: fighter2, isHero: true, player: 2 });
        const canReachOtherPassage = sp.some(p => p !== sp[0] && p !== sp[5] && moves1.includes(p));
        return { meleeBlocked, canReachOtherPassage, range: fighter1.range, sameZone: shareZone(sp[0], sp[5]) };
      })()`, ctx);
      assert(res.canReachOtherPassage, `${h}: não conseguiu usar Passagem Secreta em 1 passo na Mina`);
      if (res.range <= 1 || !res.sameZone) {
        assert(res.meleeBlocked, `${h}: conseguiu atacar através da Passagem Secreta!`);
      }
    }
  });

  // 4.3 E a Bela Bess! descartada por efeitos de oponentes antigos (Medusa, Drácula, Sherlock, O Gênio)
  test('4.3 Houdini [E a Bela Bess!] compra 1 carta ao ser descartada por efeito de oponente (Medusa/Drácula/Gênio)', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'houdini', 'genio', 'mina_rei_salomao', 'solo', false);
    const res = vm.runInContext(`(() => {
      const card = fighter1.deck.find(c => c.name === 'And the Beautiful Bess!') || fighter1.hand.find(c => c.name === 'And the Beautiful Bess!');
      const before = fighter1.hand.length;
      brm6OnCardDiscardedByOpponent(fighter1, card, 'Três Desejos');
      const after1 = fighter1.hand.length;
      brm6OnCardDiscardedByOpponent(fighter1, card, 'Olhar de Pedra');
      const after2 = fighter1.hand.length;
      return { before, after1, after2 };
    })()`, ctx);
    assert(res.after1 === res.before + 1 && res.after2 === res.before + 2,
      `E a Bela Bess! não comprou carta: ${JSON.stringify(res)}`);
  });

  // 4.4 Parte do Espetáculo (uncancellable) salva Houdini mesmo contra Finta + dano letal de heróis antigos (ex: Aquiles/Medusa)
  test('4.4 Houdini [Parte do Espetáculo] é não-cancelável (resiste a Finta) e salva Houdini com 4 PV', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'aquiles', 'houdini', 'jardins_suspensos', 'solo', false);
    const res = vm.runInContext(`(() => {
      const partOfShow = [...fighter2.deck, ...fighter2.hand].find(c => c.name === 'All Part of the Show');
      fighter2.hp = 0;
      const saved = brm6InterceptAllPartOfTheShow({
        defCardUsed: partOfShow,
        tempTarget: { obj: fighter2, isHero: true, player: 2 },
        enemyOwner: fighter2
      });
      return { uncancellable: !!partOfShow.uncancellable, saved, hpAfter: fighter2.hp };
    })()`, ctx);
    assert(res.uncancellable && res.saved && res.hpAfter === 4,
      `Parte do Espetáculo falhou: ${JSON.stringify(res)}`);
  });

  // 4.5 Três Desejos (Valor 4 Inalterável) ignora Terreno Elevado (+1) em Jardins Suspensos e modificadores de valor
  test('4.5 O Gênio [Três Desejos = 4 inalterável] trava valor em 4 mesmo em Terreno Elevado (Jardins Suspensos)', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'genio', 'aquiles', 'jardins_suspensos', 'solo', false);
    const res = vm.runInContext(`(() => {
      fighter1.genioWishesVal4 = true;
      const card = [...fighter1.deck, ...fighter1.hand].find(c => c.name === 'This Is No Parlor Trick');
      const calcCtx = {
        owner: fighter1,
        enemyOwner: fighter2,
        card,
        defCardUsed: { name: 'Finta', val: 2, boost: 1, isFeint: false },
        atkFeinted: false,
        defFeinted: false,
        atkPower: 5, // ex.: simulando bônus de Terreno Elevado aplicado antes
        defPower: 2,
        visualLogs: [],
        atkEffectNotes: [],
        defEffectNotes: []
      };
      brm6ApplyCombatCalculation(calcCtx);
      return { atkPower: calcCtx.atkPower, defPower: calcCtx.defPower };
    })()`, ctx);
    assert(res.atkPower === 4, `Três Desejos não travou atkPower em 4 (ficou ${res.atkPower})`);
    assert(res.defPower === 1, `Isso Não É Truque de Salão não igualou defPower ao boost 1 (ficou ${res.defPower})`);
  });

  // 4.6 Um Mágico Nunca Revela Seus Segredos cancela olhar mão (Sherlock / Bloody Mary / Sun Wukong / Gênio)
  test('4.6 Houdini [Um Mágico Nunca Revela Seus Segredos] cancela olhar mão (Gênio, Sherlock, Bloody Mary, Sun Wukong)', () => {
    for (const [oppHero, mapId, label] of [
      ['genio', 'soho', 'Faço Sultões de Menos'],
      ['sherlock', 'mansao_baskerville', 'Eliminar o Impossível'],
      ['maria_sangrenta', 'heorot', 'Memórias Roubadas'],
      ['sun_wukong', 'jardins_suspensos', 'Olhos Ardentes Que Veem'],
      ['dracula', 'marmoreal', 'Cumpra Minhas Ordens'],
      ['alice', 'floresta_sherwood', 'Snicker-Snack']
    ]) {
      const ctx = createClientContext();
      setupMatch(ctx, oppHero, 'houdini', mapId, 'solo', false);
      const res = vm.runInContext(`(() => {
        if (!fighter2.hand.some(c => c.name === 'A Magician Never Reveals His Secrets')) {
          const idx = fighter2.deck.findIndex(c => c.name === 'A Magician Never Reveals His Secrets');
          if (idx >= 0) fighter2.hand.push(fighter2.deck.splice(idx, 1)[0]);
        }
        let proceeded = false;
        let canceled = false;
        brm6CheckRevealHandCancel(1, fighter2, ${JSON.stringify(label)}, () => { proceeded = true; }, () => { canceled = true; });
        return { proceeded, canceled };
      })()`, ctx);
      assert(res.canceled === true && res.proceeded === false,
        `${oppHero} (${label}) não foi cancelado por Segredos do Mágico: ${JSON.stringify(res)}`);
    }
  });

  // 4.7 O Gênio: genioWishesVal4 e houdiniBoostedManeuver resetam corretamente no início do turno
  test('4.7 O Gênio: genioWishesVal4 e houdiniBoostedManeuver resetam corretamente no início do turno', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'genio', 'houdini', 'heorot', 'solo', false);
    const res = vm.runInContext(`(() => {
      fighter1.genioWishesVal4 = true;
      fighter2.houdiniBoostedManeuver = true;
      brm6OnTurnStartAuto(fighter2);
      return { f1: fighter1.genioWishesVal4, f2: fighter2.houdiniBoostedManeuver };
    })()`, ctx);
    assert(res.f1 === false && res.f2 === false, `Flags não resetaram: ${JSON.stringify(res)}`);
  });

  // 4.8 Regressão real: Sherlock [Eliminar o Impossível] & Bloody Mary [Memórias Roubadas] & Sun Wukong [Olhos Ardentes] respeitam Segredos do Mágico
  test('4.8 Regressão cruzada: Eliminar o Impossível, Memórias Roubadas e Olhos Ardentes respeitam Segredos do Mágico', () => {
    for (const [heroId, schemeName, mapId] of [
      ['sherlock', 'Eliminate the Impossible', 'soho'],
      ['maria_sangrenta', 'Stolen Memories', 'jardins_suspensos'],
      ['sun_wukong', 'Fiery Eyes That See', 'mina_rei_salomao']
    ]) {
      const ctx = createClientContext();
      setupMatch(ctx, heroId, 'houdini', mapId, 'solo', false);
      const res = vm.runInContext(`(() => {
        // Garante que P1 tem o esquema na mão e Houdini (P2 Bot) tem Um Mágico Nunca Revela Seus Segredos
        let sIdx = fighter1.hand.findIndex(c => c.name === ${JSON.stringify(schemeName)});
        if (sIdx < 0) {
          const dIdx = fighter1.deck.findIndex(c => c.name === ${JSON.stringify(schemeName)});
          if (dIdx >= 0) { fighter1.hand.push(fighter1.deck.splice(dIdx, 1)[0]); sIdx = fighter1.hand.length - 1; }
        }
        if (!fighter2.hand.some(c => c.name === 'A Magician Never Reveals His Secrets')) {
          const idx = fighter2.deck.findIndex(c => c.name === 'A Magician Never Reveals His Secrets');
          if (idx >= 0) fighter2.hand.push(fighter2.deck.splice(idx, 1)[0]);
        }
        const h2HandBefore = fighter2.hand.length;
        const h2DiscBefore = fighter2.discard.length;
        playCardAction(sIdx);
        return {
          h2HandBefore,
          h2HandAfter: fighter2.hand.length,
          h2DiscBefore,
          h2DiscAfter: fighter2.discard.length,
          is: interactionState
        };
      })()`, ctx);
      assert(res.h2HandAfter === res.h2HandBefore && res.h2DiscAfter === res.h2DiscBefore,
        `${heroId} (${schemeName}) não foi cancelado por Segredos do Mágico: ${JSON.stringify(res)}`);
    }
  });

  // --------------------------------------------------------------------------
  // FASE 5: 18 PARTIDAS ONLINE REAIS (2 CLIENTES HTTP + SERVER v6.0.3)
  // COBRINDO HOUDINI & O GÊNIO × TODOS OS 16 HERÓIS ANTERIORES × TODOS OS 9 MAPAS
  // --------------------------------------------------------------------------
  console.log('\n--- FASE 5: 18 PARTIDAS ONLINE REAIS (HOUDINI & GÊNIO × TODOS OS 16 HERÓIS × TODOS OS 9 MAPAS) ---');
  const { createOnlineServer } = require(SERVER_PATH);

  const onlinePairs = [
    // 9 partidas com Houdini em TODOS os 9 mapas (contra 9 heróis anteriores)
    ['houdini', 'medusa', 'marmoreal'],
    ['arthur', 'houdini', 'sarpedon'],
    ['houdini', 'alice', 'floresta_sherwood'],
    ['sinbad', 'houdini', 'yukon'],
    ['houdini', 'bigfoot', 'soho'],
    ['robinhood', 'houdini', 'mansao_baskerville'],
    ['houdini', 'sherlock', 'heorot'],
    ['dracula', 'houdini', 'jardins_suspensos'],
    ['houdini', 'invisible', 'mina_rei_salomao'],
    // 9 partidas com O Gênio em TODOS os 9 mapas (contra os outros 7 heróis anteriores + Houdini + Aquiles)
    ['genio', 'jekyll', 'marmoreal'],
    ['beowulf', 'genio', 'sarpedon'],
    ['genio', 'littlered', 'floresta_sherwood'],
    ['aquiles', 'genio', 'yukon'],
    ['genio', 'maria_sangrenta', 'soho'],
    ['sun_wukong', 'genio', 'mansao_baskerville'],
    ['genio', 'yennenga', 'heorot'],
    ['houdini', 'genio', 'jardins_suspensos'],
    ['genio', 'houdini', 'mina_rei_salomao']
  ];

  async function syncBoth(c1, c2, from, label) {
    if (from === 1) {
      await c1.BRMatchedOnline.pushStateNow(label);
      await c2.BRMatchedOnline.forceSyncNow();
    } else {
      await c2.BRMatchedOnline.pushStateNow(label);
      await c1.BRMatchedOnline.forceSyncNow();
    }
  }

  let server = null;
  let baseUrl = '';
  async function restartTestServer() {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    delete require.cache[require.resolve(SERVER_PATH)];
    const { createOnlineServer: createFreshServer } = require(SERVER_PATH);
    server = createFreshServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }

  try {
    for (let idx = 0; idx < onlinePairs.length; idx++) {
      // Reinicia o servidor efêmero a cada 4 partidas para não atingir o rate limit anti-DDoS de 127.0.0.1 (360 syncs/min)
      if (idx % 4 === 0) await restartTestServer();
      const [h1, h2, mapId] = onlinePairs[idx];
      await testAsync(`5.${String(idx + 1).padStart(2, '0')} Online 2-Clientes: ${h1} × ${h2} em ${mapId}`, async () => {
        const c1 = createClientContext({ includeOnline: true });
        const c2 = createClientContext({ includeOnline: true });
        c1.document.getElementById('ol-server-url').value = baseUrl;
        c2.document.getElementById('ol-server-url').value = baseUrl;
        c1.document.getElementById('ol-player-name').value = 'HostP1';
        c2.document.getElementById('ol-player-name').value = 'GuestP2';

        await c1.BRMatchedOnline.createRoom();
        const code = c1.BRMatchedOnline.getRoom().code;
        c2.document.getElementById('ol-room-code').value = code;
        await c2.BRMatchedOnline.joinRoom(false);
        await c1.BRMatchedOnline.forceSyncNow();
        await c1.BRMatchedOnline.selectMap(mapId);
        await c1.BRMatchedOnline.selectHero(h1);
        await c2.BRMatchedOnline.selectHero(h2);
        await c1.BRMatchedOnline.toggleReady();
        await c2.BRMatchedOnline.toggleReady();
        await c1.BRMatchedOnline.forceSyncNow();
        await c1.BRMatchedOnline.startMatch();
        await c2.BRMatchedOnline.forceSyncNow();

        // 1) Resolve setup inicial completo
        for (let step = 0; step < 35; step++) {
          c1.__flushTimers(35);
          c2.__flushTimers(35);
          const s1 = vm.runInContext(`({ is: interactionState, v59: v59ChoiceActive })`, c1);
          const s2 = vm.runInContext(`({ is: interactionState, v59: v59ChoiceActive })`, c2);
          if (s1.is === 'IDLE' && s2.is === 'IDLE' && !s1.v59 && !s2.v59) break;
          const ctrl = s1.v59 ? 1 : (s2.v59 ? 2 : vm.runInContext(`onlineControllingSeat()`, c1));
          const actor = ctrl === 1 ? c1 : c2;
          autoResolveAnyHumanPrompt(actor, 2, idx % 2 === 1, false);
          await syncBoth(c1, c2, ctrl, `setup-${step}`);
        }

        const afterSetup = vm.runInContext(`({ is1: interactionState, map: activeArenaId, f1: fighter1.id, f2: fighter2.id })`, c1);
        const afterSetup2 = vm.runInContext(`({ is2: interactionState, map: activeArenaId, f1: fighter1.id, f2: fighter2.id })`, c2);
        assert(afterSetup.is1 === 'IDLE' && afterSetup2.is2 === 'IDLE',
          `Setup online não concluiu: ${JSON.stringify({ afterSetup, afterSetup2 })}`);
        assert(afterSetup.map === mapId && afterSetup2.map === mapId, 'Mapa divergente online');

        // 2) Privacidade de mão após setup
        const priv = vm.runInContext(`({ oppHiddenInC1: fighter2.hand.every(c => c && c.hidden) })`, c1);
        const priv2 = vm.runInContext(`({ oppHiddenInC2: fighter1.hand.every(c => c && c.hidden) })`, c2);
        assert(priv.oppHiddenInC1 && priv2.oppHiddenInC2, `Vazamento de privacidade de mão online`);

        // 3) Executa 24 passos sincronizados entre C1 e C2
        for (let step = 0; step < 24; step++) {
          const over = vm.runInContext(`isGameOver`, c1);
          if (over) break;
          const ctrl = vm.runInContext(`onlineControllingSeat()`, c1);
          const actor = ctrl === 1 ? c1 : c2;
          const stActor = vm.runInContext(`({ is: interactionState, ap: activePlayer, act: actionsLeft, v59: v59ChoiceActive })`, actor);
          if (stActor.is === 'IDLE' && !stActor.v59 && stActor.ap === ctrl) {
            playHumanAction(actor, ctrl, step);
            actor.__flushTimers(35);
          } else {
            autoResolveAnyHumanPrompt(actor, 3, false, step % 4 === 1);
          }
          await syncBoth(c1, c2, ctrl, `turn-${step}`);
          assert(c1.__errors.length === 0, `Erros JS em C1: ${c1.__errors.join('; ')}`);
          assert(c2.__errors.length === 0, `Erros JS em C2: ${c2.__errors.join('; ')}`);
        }

        // 4) Consistência final de estado entre C1 e C2
        const hpC1 = vm.runInContext(`({ h1: fighter1.hp, h2: fighter2.hp, p1: fighter1.pos, p2: fighter2.pos })`, c1);
        const hpC2 = vm.runInContext(`({ h1: fighter1.hp, h2: fighter2.hp, p1: fighter1.pos, p2: fighter2.pos })`, c2);
        assert(hpC1.h1 === hpC2.h1 && hpC1.h2 === hpC2.h2 && hpC1.p1 === hpC2.p1 && hpC1.p2 === hpC2.p2,
          `Dessincronia entre C1 e C2! C1=${JSON.stringify(hpC1)} C2=${JSON.stringify(hpC2)}`);

        await c1.BRMatchedOnline.leaveRoom();
        await c2.BRMatchedOnline.leaveRoom();
      });
    }
  } finally {
    if (server) server.close();
  }

  console.log('\n============================================================================');
  console.log(`  RESUMO BETA 6.0 (HOUDINI & O GÊNIO × TODOS OS HERÓIS × TODOS OS 9 MAPAS):`);
  console.log(`  Total: ${passed} PASSARAM · ${failures.length} FALHARAM`);
  console.log(`  Partidas Solo IA: 68 (${totalTurns} jogadas / ${totalKOs} KOs)`);
  console.log(`  Partidas Online 2-Clientes: 18 (todos os 18 heróis × todos os 9 mapas)`);
  console.log('============================================================================');
  if (failures.length > 0) {
    console.error('\nFALHAS ENCONTRADAS:');
    for (const f of failures) console.error(` - ${f.name}: ${f.error}`);
    process.exit(1);
  }
})();
