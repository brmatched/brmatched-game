'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — TESTE EXAUSTIVO DE TODOS OS 16 HERÓIS E 8 ARENAS
// Testa TODOS os heróis das versões anteriores (Beta 2.0, 3.0, 4.0) + Beta 5.0
// no motor real do Beta 5.0:
//   - FASE 1: Integridade + Render HUD/Tabuleiro dos 16 heróis (480 cartas)
//   - FASE 2: 32 partidas reais Solo vs IA (16 heróis como P1 + 16 como P2 Bot,
//             todas as 8 arenas, com Mulligan ON e OFF, validação de invariantes)
//   - FASE 3: 8 partidas reais Online 2-Clientes (HTTP + server.js v5.0)
//             cobrindo todos os 16 heróis distintos nas 8 arenas
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'multiplayer-server', 'server.js');

const ALL_16_HEROES = [
  'medusa', 'arthur', 'alice', 'sinbad', 'bigfoot', 'robinhood',
  'sherlock', 'dracula', 'invisible', 'jekyll',
  'beowulf', 'littlered',
  'aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga'
];

const ALL_8_ARENAS = [
  'marmoreal', 'sarpedon', 'floresta_sherwood', 'yukon',
  'soho', 'mansao_baskerville', 'heorot', 'jardins_suspensos'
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
    console.error(`  ❌ ${name}\n     ↳ ${err.stack ? err.stack.split('\n').slice(0, 3).join('\n       ') : err.message}`);
    failures.push({ name, error: err.message });
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}\n     ↳ ${err.stack ? err.stack.split('\n').slice(0, 3).join('\n       ') : err.message}`);
    failures.push({ name, error: err.message });
  }
}

// ============================================================================
// HARNESS DE CLIENTE COMPLETO (DOM + ENGINE + BRIDGE + ONLINE_MULTIPLAYER)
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
        toggle(x, f) { if (f === undefined) { if (classes.has(x)) classes.delete(x); else classes.add(x); } else if (f) classes.add(x); else classes.delete(x); }
      },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => classes.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) || ''; },
      appendChild(c) { children.push(c); if (c && c.id) byId.set(c.id, c); return c; },
      replaceChild(n, o) { const i = children.indexOf(o); if (i >= 0) children[i] = n; else children.push(n); return o; },
      removeChild(o) { const i = children.indexOf(o); if (i >= 0) children.splice(i, 1); return o; },
      append(...cs) { cs.forEach(c => this.appendChild(c)); },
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
      remove() {}
    };
    if (id) byId.set(id, el);
    return el;
  }

  const document = {
    body: makeEl('body', 'body'),
    documentElement: makeEl('html', 'html'),
    getElementById(id) { if (!byId.has(id)) makeEl('div', id); return byId.get(id); },
    createElement(tag) { return makeEl(tag); },
    createElementNS(ns, tag) { return makeEl(tag); },
    createDocumentFragment() { return makeEl('fragment'); },
    querySelector(sel) {
      if (sel.startsWith('#')) return byId.get(sel.slice(1)) || null;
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
    navigator: {},
    localStorage: {
      getItem: (k) => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    Audio: function () { return { play: () => Promise.resolve(), pause: () => {} }; },
    Image: function () { return {}; }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);

  const scripts = [
    'auditoria_cartas_v98.js',
    'dados.js',
    'beta5/regras_beta5.js',
    'beta5/ia_beta5.js',
    'beta5/online_sync_beta5.js',
    'beta5/online_client_beta5.js',
    'beta5/ui_hud_beta5.js',
    'beta5/modais_beta5.js',
    'engine.js',
    'beta5/engine_beta5_bridge.js',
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
// VALIDADOR DE INVARIANTES PARA TODOS OS 16 HERÓIS (BETA 2.0 -> BETA 5.0)
// ============================================================================
function checkInvariants(ctx, label) {
  const res = vm.runInContext(`(() => {
    const errs = [];
    for (const [tag, f] of [['P1', fighter1], ['P2', fighter2]]) {
      if (!f || !f.id) { errs.push(tag + ' ausente'); continue; }
      if (!Number.isFinite(f.hp) || f.hp < 0 || f.hp > f.maxHp) {
        errs.push(tag + ' (' + f.id + ') HP inválido: ' + f.hp + '/' + f.maxHp);
      }
      // Sidekicks HP válido
      for (const s of (f.sidekicks || [])) {
        if (!Number.isFinite(s.hp) || s.hp < 0 || s.hp > (s.maxHp || 99)) {
          errs.push(tag + ' sidekick ' + s.name + ' HP inválido: ' + s.hp + '/' + s.maxHp);
        }
      }
      // Conservação de cartas (quando não há combate/boost em trânsito)
      if (interactionState === 'IDLE' && !pendingAttackCard && !pendingDefenseCard && !pendingArthurBoostCard && !v59ChoiceActive) {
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
      // Regras específicas por herói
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
    }
    // Verifica colisão de posições entre unidades vivas
    const seenPos = new Map();
    for (const u of [...getAllMyFighters(1), ...getAllMyFighters(2)]) {
      if (u.obj.pos < 0 || u.obj.pos >= BOARD_NODES.length) {
        errs.push('Posição fora do mapa: ' + u.obj.name + '@' + u.obj.pos);
      }
      if (seenPos.has(u.obj.pos)) {
        errs.push('COLISÃO na casa ' + u.obj.pos + ': ' + seenPos.get(u.obj.pos) + ' e ' + u.obj.name);
      }
      seenPos.set(u.obj.pos, u.obj.name);
    }
    return errs;
  })()`, ctx);
  assert(res.length === 0, `[${label}] Invariantes violadas: ${res.join(' | ')}`);
}

// ============================================================================
// RESOLUÇÃO AUTOMÁTICA DE QUALQUER INTERAÇÃO HUMANA (TODAS AS GERAÇÕES)
// ============================================================================
function autoResolveAnyHumanPrompt(ctx, maxSteps = 30, mulliganAccept = false) {
  for (let i = 0; i < maxSteps; i++) {
    ctx.__flushTimers(40);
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
        if (currentManeuverActor) {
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
      // Modais clássicos (Alice / Sherlock / Drácula / Sinbad / Arthur Prophecy)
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
  ctx.__flushTimers(40);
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
  autoResolveAnyHumanPrompt(ctx, 25, mulliganAccept);
}

function playHumanAction(ctx, playerNum) {
  vm.runInContext(`(() => {
    const p = ${playerNum};
    if (isGameOver || activePlayer !== p || interactionState !== 'IDLE') return;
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
    // 2. Tenta esquema legal (se pré-condição recusar sem gastar ação, cai para Manobra)
    const schemeIdxs = [];
    for (let i = 0; i < f.hand.length; i++) {
      const c = f.hand[i];
      if (c && c.type === 'ESQUEMA' && brm3CardFormAllowed(c, f) &&
        myF.some(u => c.who === 'ANY' || (c.who === 'HERO' && u.isHero) || (c.who === 'SIDEKICK' && !u.isHero))) {
        schemeIdxs.push(i);
      }
    }
    if (schemeIdxs.length > 0 && Math.random() < 0.55) {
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

// ============================================================================
// EXECUÇÃO PRINCIPAL
// ============================================================================
(async () => {
  console.log('\n====================================================================');
  console.log('  BRMATCHED BETA 5.0 — TESTE COMPLETO DE TODOS OS 16 HERÓIS & 8 ARENAS');
  console.log('====================================================================\n');

  // --------------------------------------------------------------------------
  // FASE 1: INTEGRIDADE & RENDER HUD/TABULEIRO DE TODOS OS 16 HERÓIS
  // --------------------------------------------------------------------------
  console.log('--- FASE 1: INTEGRIDADE, INVENTÁRIO (480 CARTAS) E RENDER DOS 16 HERÓIS ---');
  for (let i = 0; i < ALL_16_HEROES.length; i++) {
    const heroId = ALL_16_HEROES[i];
    const arenaId = ALL_8_ARENAS[i % ALL_8_ARENAS.length];
    test(`1.${String(i + 1).padStart(2, '0')} Integridade + Render HUD/Arena: ${heroId} em ${arenaId}`, () => {
      const ctx = createClientContext();
      setupMatch(ctx, heroId, ALL_16_HEROES[(i + 5) % ALL_16_HEROES.length], arenaId, 'solo', false);
      vm.runInContext(`
        updateArenaUI(true);
        drawBoardSvg();
        renderHeroSideCard(1);
        renderHeroSideCard(2);
      `, ctx);
      checkInvariants(ctx, `phase1:${heroId}@${arenaId}`);
      assert(ctx.__errors.length === 0, `Erros JS no render/setup: ${ctx.__errors.join('; ')}`);
    });
  }

  // --------------------------------------------------------------------------
  // FASE 2A: 16 PARTIDAS COMPLETAS SOLO VS IA (TODOS OS 16 HERÓIS COMO P1)
  // --------------------------------------------------------------------------
  console.log('\n--- FASE 2A: 16 PARTIDAS SOLO VS IA (TODOS OS 16 HERÓIS COMO JOGADOR 1) ---');
  const matchupsP1 = [
    ['medusa', 'aquiles', 'marmoreal'],
    ['arthur', 'maria_sangrenta', 'sarpedon'],
    ['alice', 'sun_wukong', 'floresta_sherwood'],
    ['sinbad', 'yennenga', 'yukon'],
    ['bigfoot', 'aquiles', 'soho'],
    ['robinhood', 'yennenga', 'mansao_baskerville'],
    ['sherlock', 'maria_sangrenta', 'heorot'],
    ['dracula', 'sun_wukong', 'jardins_suspensos'],
    ['invisible', 'aquiles', 'marmoreal'],
    ['jekyll', 'maria_sangrenta', 'sarpedon'],
    ['beowulf', 'sun_wukong', 'heorot'],
    ['littlered', 'yennenga', 'jardins_suspensos'],
    ['aquiles', 'medusa', 'jardins_suspensos'],
    ['maria_sangrenta', 'sherlock', 'soho'],
    ['sun_wukong', 'dracula', 'mansao_baskerville'],
    ['yennenga', 'robinhood', 'floresta_sherwood']
  ];

  let totalTurns2A = 0;
  let finished2A = 0;
  for (let idx = 0; idx < matchupsP1.length; idx++) {
    const [h1, h2, mapId] = matchupsP1[idx];
    const useMulligan = idx % 2 === 1;
    test(`2A.${String(idx + 1).padStart(2, '0')} Solo P1=${h1} × Bot=${h2} em ${mapId} (mulligan=${useMulligan ? 'SIM' : 'NÃO'})`, () => {
      const ctx = createClientContext();
      setupMatch(ctx, h1, h2, mapId, 'solo', useMulligan);
      checkInvariants(ctx, `2A:${h1}x${h2} init`);

      let steps = 0;
      let stuckCount = 0;
      let lastSig = '';
      for (let step = 0; step < 150; step++) {
        autoResolveAnyHumanPrompt(ctx, 30, useMulligan);
        const st = vm.runInContext(`({ isGameOver, activePlayer, actionsLeft, interactionState, v59ChoiceActive, hp1: fighter1.hp, hp2: fighter2.hp, d1: fighter1.deck.length, d2: fighter2.deck.length })`, ctx);
        if (st.isGameOver) { finished2A++; break; }

        const sig = `${st.activePlayer}|${st.actionsLeft}|${st.interactionState}|${st.hp1}|${st.hp2}|${st.d1}|${st.d2}`;
        if (sig === lastSig) {
          stuckCount++;
          assert(stuckCount < 6, `DEADLOCK detectado em ${h1}×${h2} (${mapId}): ${JSON.stringify(st)}`);
        } else {
          stuckCount = 0;
          lastSig = sig;
        }

        if (st.activePlayer === 2) {
          vm.runInContext(`if (interactionState === 'IDLE' && !isGameOver && activePlayer === 2) runAiTurn();`, ctx);
          autoResolveAnyHumanPrompt(ctx, 35, useMulligan);
        } else {
          playHumanAction(ctx, 1);
          autoResolveAnyHumanPrompt(ctx, 35, useMulligan);
        }
        steps++;
        checkInvariants(ctx, `2A:${h1}x${h2} step=${step}`);
        assert(ctx.__errors.length === 0, `Erros JS: ${ctx.__errors.join('; ')}`);
      }
      totalTurns2A += steps;
      const endSt = vm.runInContext(`({ isGameOver, interactionState, v59ChoiceActive, hp1: fighter1.hp, hp2: fighter2.hp })`, ctx);
      assert(endSt.isGameOver || (endSt.interactionState === 'IDLE' && !endSt.v59ChoiceActive),
        `Estado final travado: ${JSON.stringify(endSt)}`);
      assert(steps >= 4, `Poucas jogadas executadas (${steps})`);
    });
  }

  // --------------------------------------------------------------------------
  // FASE 2B: 16 PARTIDAS COMPLETAS SOLO VS IA (TODOS OS 16 HERÓIS COMO BOT P2!)
  // --------------------------------------------------------------------------
  console.log('\n--- FASE 2B: 16 PARTIDAS SOLO VS IA (TODOS OS 16 HERÓIS COMO BOT P2) ---');
  const matchupsP2 = ALL_16_HEROES.map((botHero, i) => [
    ALL_16_HEROES[(i + 7) % ALL_16_HEROES.length],
    botHero,
    ALL_8_ARENAS[(i + 3) % ALL_8_ARENAS.length]
  ]);

  let totalTurns2B = 0;
  let finished2B = 0;
  for (let idx = 0; idx < matchupsP2.length; idx++) {
    const [h1, h2, mapId] = matchupsP2[idx];
    const useMulligan = idx % 2 === 0;
    test(`2B.${String(idx + 1).padStart(2, '0')} Solo P1=${h1} × Bot=${h2} em ${mapId} (mulligan=${useMulligan ? 'SIM' : 'NÃO'})`, () => {
      const ctx = createClientContext();
      setupMatch(ctx, h1, h2, mapId, 'solo', useMulligan);
      checkInvariants(ctx, `2B:${h1}x${h2} init`);

      let steps = 0;
      let stuckCount = 0;
      let lastSig = '';
      for (let step = 0; step < 150; step++) {
        autoResolveAnyHumanPrompt(ctx, 30, useMulligan);
        const st = vm.runInContext(`({ isGameOver, activePlayer, actionsLeft, interactionState, v59ChoiceActive, hp1: fighter1.hp, hp2: fighter2.hp, d1: fighter1.deck.length, d2: fighter2.deck.length })`, ctx);
        if (st.isGameOver) { finished2B++; break; }

        const sig = `${st.activePlayer}|${st.actionsLeft}|${st.interactionState}|${st.hp1}|${st.hp2}|${st.d1}|${st.d2}`;
        if (sig === lastSig) {
          stuckCount++;
          assert(stuckCount < 6, `DEADLOCK detectado em ${h1}×${h2} (${mapId}): ${JSON.stringify(st)}`);
        } else {
          stuckCount = 0;
          lastSig = sig;
        }

        if (st.activePlayer === 2) {
          vm.runInContext(`if (interactionState === 'IDLE' && !isGameOver && activePlayer === 2) runAiTurn();`, ctx);
          autoResolveAnyHumanPrompt(ctx, 35, useMulligan);
        } else {
          playHumanAction(ctx, 1);
          autoResolveAnyHumanPrompt(ctx, 35, useMulligan);
        }
        steps++;
        checkInvariants(ctx, `2B:${h1}x${h2} step=${step}`);
        assert(ctx.__errors.length === 0, `Erros JS: ${ctx.__errors.join('; ')}`);
      }
      totalTurns2B += steps;
      const endSt = vm.runInContext(`({ isGameOver, interactionState, v59ChoiceActive, hp1: fighter1.hp, hp2: fighter2.hp })`, ctx);
      assert(endSt.isGameOver || (endSt.interactionState === 'IDLE' && !endSt.v59ChoiceActive),
        `Estado final travado: ${JSON.stringify(endSt)}`);
      assert(steps >= 4, `Poucas jogadas executadas (${steps})`);
    });
  }

  // --------------------------------------------------------------------------
  // FASE 3: 8 PARTIDAS ONLINE 2-CLIENTES REAIS (TODOS OS 16 HERÓIS × 8 ARENAS)
  // --------------------------------------------------------------------------
  console.log('\n--- FASE 3: 8 PARTIDAS ONLINE REAIS (2 CLIENTES HTTP + SERVER v5.0 — TODOS 16 HERÓIS) ---');
  const { createOnlineServer } = require(SERVER_PATH);
  const server = createOnlineServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const onlinePairs = [
    ['medusa', 'aquiles', 'marmoreal'],
    ['arthur', 'maria_sangrenta', 'sarpedon'],
    ['alice', 'sun_wukong', 'floresta_sherwood'],
    ['sinbad', 'yennenga', 'yukon'],
    ['bigfoot', 'sherlock', 'soho'],
    ['robinhood', 'dracula', 'mansao_baskerville'],
    ['invisible', 'beowulf', 'heorot'],
    ['jekyll', 'littlered', 'jardins_suspensos']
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

  try {
    for (let idx = 0; idx < onlinePairs.length; idx++) {
      const [h1, h2, mapId] = onlinePairs[idx];
      await testAsync(`3.${idx + 1} Online 2-Clientes: ${h1} × ${h2} em ${mapId}`, async () => {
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

        // 1) Resolve Setup completo (e eventual habilidade de início do Turno 1, ex: Jekyll/Medusa)
        for (let step = 0; step < 30; step++) {
          c1.__flushTimers(30);
          c2.__flushTimers(30);
          const s1 = vm.runInContext(`({ is: interactionState, v59: v59ChoiceActive })`, c1);
          const s2 = vm.runInContext(`({ is: interactionState, v59: v59ChoiceActive })`, c2);
          if (s1.is === 'IDLE' && s2.is === 'IDLE' && !s1.v59 && !s2.v59) break;
          const ctrl = s1.v59 ? 1 : (s2.v59 ? 2 : vm.runInContext(`onlineControllingSeat()`, c1));
          const actor = ctrl === 1 ? c1 : c2;
          autoResolveAnyHumanPrompt(actor, 2, idx % 2 === 1);
          await syncBoth(c1, c2, ctrl, `setup-${step}`);
        }

        const afterSetup = vm.runInContext(`({ is1: interactionState, map: activeArenaId, f1: fighter1.id, f2: fighter2.id })`, c1);
        const afterSetup2 = vm.runInContext(`({ is2: interactionState, map: activeArenaId, f1: fighter1.id, f2: fighter2.id })`, c2);
        assert(afterSetup.is1 === 'IDLE' && afterSetup2.is2 === 'IDLE',
          `Setup online não concluiu: ${JSON.stringify({ afterSetup, afterSetup2 })}`);
        assert(afterSetup.map === mapId && afterSetup2.map === mapId, 'Mapa divergente online');

        // 2) Verifica privacidade de mão após setup
        const priv = vm.runInContext(`({ oppHiddenInC1: fighter2.hand.every(c => c && c.hidden) })`, c1);
        const priv2 = vm.runInContext(`({ oppHiddenInC2: fighter1.hand.every(c => c && c.hidden) })`, c2);
        assert(priv.oppHiddenInC1 && priv2.oppHiddenInC2, `Vazamento de privacidade de mão online: ${JSON.stringify({ priv, priv2 })}`);

        // 3) Joga 18 passos reais sincronizados entre J1 e J2
        for (let step = 0; step < 18; step++) {
          const over = vm.runInContext(`isGameOver`, c1);
          if (over) break;
          const ctrl = vm.runInContext(`onlineControllingSeat()`, c1);
          const actor = ctrl === 1 ? c1 : c2;
          const stActor = vm.runInContext(`({ is: interactionState, ap: activePlayer, act: actionsLeft, v59: v59ChoiceActive })`, actor);
          if (stActor.is === 'IDLE' && !stActor.v59 && stActor.ap === ctrl) {
            playHumanAction(actor, ctrl);
            actor.__flushTimers(30);
          } else {
            autoResolveAnyHumanPrompt(actor, 3, false);
          }
          await syncBoth(c1, c2, ctrl, `turn-${step}`);
          assert(c1.__errors.length === 0, `Erros JS em C1: ${c1.__errors.join('; ')}`);
          assert(c2.__errors.length === 0, `Erros JS em C2: ${c2.__errors.join('; ')}`);
        }

        // Checa consistência de HP entre C1 e C2
        const hpC1 = vm.runInContext(`({ h1: fighter1.hp, h2: fighter2.hp, p1: fighter1.pos, p2: fighter2.pos })`, c1);
        const hpC2 = vm.runInContext(`({ h1: fighter1.hp, h2: fighter2.hp, p1: fighter1.pos, p2: fighter2.pos })`, c2);
        assert(hpC1.h1 === hpC2.h1 && hpC1.h2 === hpC2.h2 && hpC1.p1 === hpC2.p1 && hpC1.p2 === hpC2.p2,
          `Dessincronia entre C1 e C2! C1=${JSON.stringify(hpC1)} C2=${JSON.stringify(hpC2)}`);

        await c1.BRMatchedOnline.leaveRoom();
        await c2.BRMatchedOnline.leaveRoom();
      });
    }
  } finally {
    server.close();
  }

  console.log('\n====================================================================');
  console.log(`  RESUMO 16 HERÓIS × 8 ARENAS: ${passed} PASSARAM · ${failures.length} FALHARAM`);
  console.log(`  Partidas Solo IA: 32 (2A: ${totalTurns2A} jogadas / ${finished2A} KOs · 2B: ${totalTurns2B} jogadas / ${finished2B} KOs)`);
  console.log(`  Partidas Online 2-Clientes: 8 (todos os 16 heróis nas 8 arenas)`);
  console.log('====================================================================');
  if (failures.length > 0) {
    console.error('\nFALHAS ENCONTRADAS:');
    for (const f of failures) console.error(` - ${f.name}: ${f.error}`);
    process.exit(1);
  }
})();
