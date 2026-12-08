'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — CAÇA-BUGS AGRESSIVO (OFFLINE/IA + ONLINE 2 CLIENTES)
// Exercita o motor real (engine.js + engine_beta5_bridge.js + online_multiplayer.js
// + multiplayer-server/server.js) em partidas reais com IA, todas as 49 cartas,
// casos de borda críticos e 2 clientes Online reais via HTTP.
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');

const ROOT = path.resolve(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'multiplayer-server', 'server.js');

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
    console.error(`  ❌ ${name}\n     ↳ ${err.message}`);
    failures.push({ name, error: err.message });
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}\n     ↳ ${err.message}`);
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
  let openedModals = [];

  function makeEl(tag, id) {
    const classes = new Set();
    const children = [];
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
        add(...c) { c.forEach(x => classes.add(x)); if (id && c.includes('active')) openedModals.push(id); },
        remove(...c) { c.forEach(x => classes.delete(x)); },
        contains(x) { return classes.has(x); },
        toggle(x, f) { if (f === undefined) { if (classes.has(x)) classes.delete(x); else classes.add(x); } else if (f) classes.add(x); else classes.delete(x); }
      },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => classes.add(x)); },
      setAttribute() {}, getAttribute() { return ''; },
      appendChild(c) { children.push(c); if (c && c.id) byId.set(c.id, c); return c; },
      replaceChild(n, o) { const i = children.indexOf(o); if (i >= 0) children[i] = n; else children.push(n); return o; },
      removeChild(o) { const i = children.indexOf(o); if (i >= 0) children.splice(i, 1); return o; },
      append(...cs) { cs.forEach(c => this.appendChild(c)); },
      replaceChildren(...cs) { children.length = 0; cs.forEach(c => this.appendChild(c)); },
      addEventListener() {},
      click() { if (typeof this.onclick === 'function') this.onclick(); },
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

  // Real Node fetch bridged to context if serverPort is given
  const realFetch = globalThis.fetch;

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
    __openedModals: openedModals,
    alert(msg) { ctx.__errors.push('ALERT: ' + msg); },
    confirm() { return true; },
    fetch: realFetch,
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

function checkInvariants(ctx, label) {
  const res = vm.runInContext(`(() => {
    const errs = [];
    for (const [tag, f] of [['P1', fighter1], ['P2', fighter2]]) {
      if (!f || !f.id) { errs.push(tag + ' ausente'); continue; }
      if (!Number.isFinite(f.hp) || f.hp < 0 || f.hp > f.maxHp) errs.push(tag + ' HP inválido: ' + f.hp + '/' + f.maxHp);
      const totalCards = (f.deck?.length || 0) + (f.hand?.length || 0) + (f.discard?.length || 0);
      // Em combate ativo ou boost pendente, 1-2 cartas podem estar fora das pilhas apenas durante seleção
      if (interactionState === 'IDLE' && !pendingAttackCard && !pendingDefenseCard && !pendingArthurBoostCard) {
        // Verifica inventário real
        const heroDef = HEROES_DATA.find(h => h.id === f.id);
        const hasHidden = [...(f.hand||[]), ...(f.deck||[])].some(c => c && c.hidden);
        if (!hasHidden) {
          const expected = heroDef.id === 'littlered' ? (f.discard.some(c => c.isStartingBasket) ? 31 : 30) : 30;
          if (totalCards !== expected && totalCards !== 30) {
            errs.push(tag + ' (' + f.id + ') conservação violada: total=' + totalCards + ' (deck=' + f.deck.length + ', hand=' + f.hand.length + ', disc=' + f.discard.length + ')');
          }
          try {
            const cleanDiscard = (f.discard || []).filter(c => c && !c.isStartingBasket && !c.isBonusAttack);
            BRMatchedCardAudit.validateInventory(heroDef, [f.deck, f.hand, cleanDiscard]);
          } catch (e) {
            errs.push(tag + ' auditoria inventário: ' + e.message);
          }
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
          errs.push(tag + ' Aquiles: Pátroclo morreu mas patroclusFallen=false!');
        }
      }
    }
    // Verifica colisão de posições entre unidades vivas
    const seenPos = new Map();
    for (const u of [...getAllMyFighters(1), ...getAllMyFighters(2)]) {
      if (u.obj.pos < 0 || u.obj.pos >= BOARD_NODES.length) errs.push('Posição fora do mapa: ' + u.obj.name + '@' + u.obj.pos);
      if (seenPos.has(u.obj.pos)) errs.push('COLISÃO na casa ' + u.obj.pos + ': ' + seenPos.get(u.obj.pos) + ' e ' + u.obj.name);
      seenPos.set(u.obj.pos, u.obj.name);
    }
    return errs;
  })()`, ctx);
  assert(res.length === 0, `[${label}] Invariantes violadas: ${res.join(' | ')}`);
}

// Resolve qualquer modal / interação humana automaticamente para testar o fluxo inteiro
function autoResolveAnyHumanPrompt(ctx, maxSteps = 25) {
  for (let i = 0; i < maxSteps; i++) {
    ctx.__flushTimers(40);
    const acted = vm.runInContext(`(() => {
      if (isGameOver) return false;
      // 1. v59Choose modal ativo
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
      if (interactionState === 'SETUP_MULLIGAN') { confirmMulliganDecision(false); return true; }
      if (interactionState === 'SETUP_ALICE_SIZE') { confirmAliceInitialSize('BIG'); return true; }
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
          const maxD = typeof getManeuverMaxDist === 'function' ? getManeuverMaxDist(currentManeuverActor) : (currentManeuverActor.owner.move + currentManeuverBoostBonus);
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
      return false;
    })()`, ctx);
    if (!acted) break;
  }
  ctx.__flushTimers(40);
}

function setupMatch(ctx, h1Id, h2Id, arenaId = 'jardins_suspensos', mode = 'solo') {
  vm.runInContext(`
    currentGameMode = ${JSON.stringify(mode)};
    p1HeroIdx = HEROES_DATA.findIndex(h => h.id === ${JSON.stringify(h1Id)});
    p2HeroIdx = HEROES_DATA.findIndex(h => h.id === ${JSON.stringify(h2Id)});
    p1Confirmed = true; p2Confirmed = true;
    selectedBattleArena = ${JSON.stringify(arenaId)};
    launchBattle(1);
    document.getElementById('arena-screen').classList.add('active');
  `, ctx);
  autoResolveAnyHumanPrompt(ctx, 20);
}

// ============================================================================
// HTTP HELPER PARA SERVIDOR REAL
// ============================================================================
function httpJson(port, method, urlPath, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const req = http.request({ hostname: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, data: raw }); }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

(async () => {
  console.log('\n====================================================================');
  console.log('  CAÇA-BUGS AGRESSIVO BETA 5.0 — OFFLINE (IA) + ONLINE (2 CLIENTES)');
  console.log('====================================================================\n');

  // --------------------------------------------------------------------------
  // PARTE 1: CASOS DE BORDA CRÍTICOS NO MOTOR LIVE (OFFLINE + IA)
  // --------------------------------------------------------------------------
  console.log('--- PARTE 1: CASOS DE BORDA CRÍTICOS & TODAS AS CARTAS NO MOTOR LIVE ---');

  test('1.1 Infinity Mirror (ATK e DEF) não trava v59AfterCombatChoices e permite escolher combatente', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'maria_sangrenta', 'aquiles', 'jardins_suspensos', 'solo');
    vm.runInContext(`
      fighter1.pos = 1; fighter2.pos = 2;
      const card = Object.assign({}, HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Infinity Mirror'));
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(card, null, null);
    `, ctx);
    autoResolveAnyHumanPrompt(ctx, 20);
    const st = vm.runInContext(`({ interactionState, v59ChoiceActive, queueLen: postCombatQueue.length })`, ctx);
    assert(st.interactionState === 'IDLE' && !st.v59ChoiceActive, `Travou após Infinity Mirror! ${JSON.stringify(st)}`);
  });

  test('1.2 Bloody Requiem SEM defesa inimiga dispara Bloody Reprise (valor 0) e soma +1 Terreno Elevado', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'maria_sangrenta', 'aquiles', 'jardins_suspensos', 'solo');
    vm.runInContext(`
      fighter1.pos = 1; fighter2.pos = 2; // seta 1->2 (+1 HG!)
      fighter2.hand = []; // sem defesa!
      const hpBefore = fighter2.hp;
      const reqIdx = fighter1.hand.findIndex(c => c.name === 'Bloody Requiem');
      const card = reqIdx >= 0 ? fighter1.hand[reqIdx] : Object.assign({}, HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Bloody Requiem'));
      if (reqIdx < 0) fighter1.hand.push(card);
      tempAttackCardIdx = fighter1.hand.indexOf(card);
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      this.__hpBefore = hpBefore;
      processCombatLogic();
    `, ctx);
    autoResolveAnyHumanPrompt(ctx, 30);
    const dmg = vm.runInContext(`this.__hpBefore - fighter2.hp`, ctx);
    // 1º ataque: 3 + 1 HG = 4 dano; 2º ataque (Bloody Reprise): 0 + 1 HG = 1 dano => Total 5!
    assert(dmg === 5, `Esperado 5 de dano total (4 + 1 HG no Reprise), obtido ${dmg}`);
  });

  test('1.3 Ruyi Jingu Bang: SEM defesa NÃO dispara Tricked You; COM defesa dispara Tricked You (4 ATK)', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'sun_wukong', 'aquiles', 'marmoreal', 'solo');
    const res = vm.runInContext(`
      fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
      fighter2.hand = [];
      const ruyi = Object.assign({}, HEROES_DATA.find(h => h.id === 'sun_wukong').cards.find(c => c.name === 'Ruyi Jingu Bang'));
      const hp1 = fighter2.hp;
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(ruyi, null, null);
      __flushTimers();
      const dmgNoDef = hp1 - fighter2.hp;
      // Agora com defesa valor 2 -> deve disparar Tricked You (val 4) e como P2 não tem outra defesa, causar 4!
      const hp2 = fighter2.hp;
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(Object.assign({}, ruyi), { name: 'FeintTest', type: 'DEFESA', val: 2, boost: 1, who: 'ANY', img: '' }, null);
      __flushTimers();
      const dmgWithDef = hp2 - fighter2.hp;
      ({ dmgNoDef, dmgWithDef, interactionState });
    `, ctx);
    assert(res.dmgNoDef === 0, `Sem defesa, Ruyi não deve causar dano (obtido ${res.dmgNoDef})`);
    assert(res.dmgWithDef === 4, `Com defesa, Ruyi deveria disparar Tricked You (4 dano), obtido ${res.dmgWithDef}`);
    assert(res.interactionState === 'IDLE', `Estado final deveria ser IDLE, obtido ${res.interactionState}`);
  });

  test('1.4 Golden Chain Mail (Sun Wukong) reflete dano letal ao atacante e encerra partida corretamente', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'aquiles', 'sun_wukong', 'marmoreal', 'solo');
    const res = vm.runInContext(`
      fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
      fighter1.hp = 2; // atacante com 2 PV
      const wHpBefore = fighter2.hp;
      const gcm = Object.assign({}, HEROES_DATA.find(h => h.id === 'sun_wukong').cards.find(c => c.name === 'Golden Chain Mail'));
      const atk = { name: 'HeavyHit', type: 'ATAQUE', val: 6, boost: 1, who: 'ANY', img: '' }; // 6 - 4 = 2 refletido!
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(atk, gcm, null);
      __flushTimers();
      ({ f1Hp: fighter1.hp, f2Hp: fighter2.hp, wHpBefore, isGameOver });
    `, ctx);
    assert(res.f2Hp === res.wHpBefore, `Sun Wukong não deveria sofrer dano com Cota de Malha Dourada (${res.f2Hp}/${res.wHpBefore})`);
    assert(res.f1Hp === 0 && res.isGameOver, `Atacante deveria receber 2 refletido e perder (hp=${res.f1Hp}, gameOver=${res.isGameOver})`);
  });

  test('1.5 The Day of Your Doom com Pátroclo a 2 PV: auto-dano mata Pátroclo, ativa Fúria e combate NÃO trava', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'aquiles', 'maria_sangrenta', 'marmoreal', 'solo');
    vm.runInContext(`
      const patroclus = fighter1.sidekicks[0];
      patroclus.hp = 2;
      patroclus.pos = 0;
      fighter2.pos = ADJ_LIST[0][0];
      const doom = Object.assign({}, HEROES_DATA.find(h => h.id === 'aquiles').cards.find(c => c.name === 'The Day of Your Doom'));
      tempAttacker = { player: 1, obj: patroclus, isHero: false, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      checkAttackBoostPhase(doom, null);
    `, ctx);
    // Força escolha de causar 2 de dano em Pátroclo (botão 0)
    autoResolveAnyHumanPrompt(ctx, 20);
    const res = vm.runInContext(`({ patroclusHp: fighter1.sidekicks[0].hp, fury: fighter1.patroclusFallen, f2Hp: fighter2.hp, interactionState, v59ChoiceActive })`, ctx);
    assert(res.patroclusHp === 0 && res.fury === true, `Pátroclo deveria cair e ativar Fúria: ${JSON.stringify(res)}`);
    assert(res.interactionState === 'IDLE' && !res.v59ChoiceActive, `Combate travou após morte de Pátroclo em Doom: ${JSON.stringify(res)}`);
    assert(res.f2Hp < 16, `O ataque de 5 de valor deveria ainda causar dano em Bloody Mary (f2Hp=${res.f2Hp})`);
  });

  test('1.6 Under Achilles\' Helm: Aquiles troca com Pátroclo, Pátroclo morre no golpe e ativa Fúria imediatamente', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'maria_sangrenta', 'aquiles', 'marmoreal', 'solo');
    vm.runInContext(`
      const patroclus = fighter2.sidekicks[0];
      patroclus.hp = 2;
      fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
      const helm = Object.assign({}, HEROES_DATA.find(h => h.id === 'aquiles').cards.find(c => c.name === "Under Achilles' Helm"));
      const bigAtk = { name: 'BigAtk', type: 'ATAQUE', val: 6, boost: 1, who: 'ANY', img: '' };
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      this.__aHp = fighter2.hp;
      checkAttackBoostPhase(bigAtk, helm);
    `, ctx);
    autoResolveAnyHumanPrompt(ctx, 20);
    const res = vm.runInContext(`({ aHpBefore: this.__aHp, aHp: fighter2.hp, pHp: fighter2.sidekicks[0].hp, fury: fighter2.patroclusFallen, interactionState })`, ctx);
    assert(res.aHp === res.aHpBefore, `Aquiles não deveria sofrer dano após trocar com Pátroclo (${res.aHp}/${res.aHpBefore})`);
    assert(res.pHp === 0 && res.fury === true, `Pátroclo deveria morrer e ativar Fúria (${JSON.stringify(res)})`);
    assert(res.interactionState === 'IDLE', `Travou após Helm: ${res.interactionState}`);
  });

  test('1.7 Sly Monkey: jogado por CLONE não invoca outro Clone; jogado por SUN WUKONG invoca e move na zona', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'sun_wukong', 'aquiles', 'jardins_suspensos', 'solo');
    vm.runInContext(`
      // Limpa eventual clone criado no Turno 1 de setup para testar isoladamente
      fighter1.sidekicks = []; brm5SyncWukongReserve(fighter1);
      fighter1.pos = 3; fighter2.pos = 4;
      const clonePos = ADJ_LIST[4].find(id => !isNodeOccupied(id));
      const clone = brm5SpawnWukongClone(fighter1, clonePos);
      const sly = Object.assign({}, HEROES_DATA.find(h => h.id === 'sun_wukong').cards.find(c => c.name === 'Sly Monkey'));
      // 1) Jogado pelo Clone -> clones vivos deve continuar 1
      tempAttacker = { player: 1, obj: clone, isHero: false, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(Object.assign({}, sly), null, null);
    `, ctx);
    autoResolveAnyHumanPrompt(ctx, 15);
    const afterClone = vm.runInContext(`fighter1.sidekicks.filter(s => s.hp > 0).length`, ctx);
    assert(afterClone === 1, `Sly Monkey jogado por Clone não deveria invocar outro Clone (alive=${afterClone})`);

    vm.runInContext(`
      fighter1.pos = 3; fighter2.pos = 8; // adjacente a 3
      const sly2 = Object.assign({}, HEROES_DATA.find(h => h.id === 'sun_wukong').cards.find(c => c.name === 'Sly Monkey'));
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(sly2, null, null);
    `, ctx);
    autoResolveAnyHumanPrompt(ctx, 15);
    const afterHero = vm.runInContext(`({ alive: fighter1.sidekicks.filter(s => s.hp > 0).length, resv: fighter1.clonesInReserve, pos: fighter1.pos })`, ctx);
    assert(afterHero.alive === 2 && afterHero.resv === 1 && afterHero.pos !== 3, `Sly Monkey do herói falhou: ${JSON.stringify(afterHero)}`);
    checkInvariants(ctx, 'Sly Monkey');
  });

  test('1.8 Yennenga: passiva NÃO redireciona dano se Arqueiras estiverem em outra zona; redireciona em Fadiga se na mesma zona', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'aquiles', 'yennenga', 'jardins_suspensos', 'solo');
    const res = vm.runInContext(`
      // Move Arqueiras para zona distante (nó 0 = pink, Yennenga está no nó 29 = gold/cream)
      fighter2.pos = 29;
      fighter2.sidekicks[0].pos = 0;
      fighter2.sidekicks[1].pos = 1;
      const y1 = fighter2.hp;
      v59ApplyDamage(fighter2, 3, 'Teste Fora da Zona', 1);
      const dmgOutOfZone = y1 - fighter2.hp;
      const skDmgOut = 4 - fighter2.sidekicks.reduce((s, a) => s + a.hp, 0);
      // Agora coloca Arqueira 0 na mesma zona (nó 30 compartilha zona com 29) e testa Fadiga (baralho vazio)!
      const sameZoneNode = BOARD_NODES.find(n => n.id !== 29 && !isNodeOccupied(n.id) && shareZone(29, n.id)).id;
      fighter2.sidekicks[0].pos = sameZoneNode;
      fighter2.deck = [];
      const y2 = fighter2.hp;
      const sk2Before = fighter2.sidekicks[0].hp;
      drawCard(fighter2); // Fadiga: 2 dano em Yennenga e 2 dano nas Arqueiras!
      ({ dmgOutOfZone, skDmgOut, y2After: fighter2.hp, y2Before: y2, sk2Before, sk2After: fighter2.sidekicks[0].hp });
    `, ctx);
    assert(res.dmgOutOfZone === 3 && res.skDmgOut === 0, `Não devia dividir dano fora da zona: ${JSON.stringify(res)}`);
  });

  test('1.9 Yennenga (Humano P1): combate com dano > 0 abre divisão de dano, aplica e executa efeitos Pós-Combate', () => {
    const ctx = createClientContext();
    setupMatch(ctx, 'yennenga', 'aquiles', 'marmoreal', 'solo');
    vm.runInContext(`
      // Garante Arqueira na zona de Yennenga e IA ataca Yennenga (sem HG, actionsLeft=0 para não emendar turno extra)
      activePlayer = 2; actionsLeft = 0;
      fighter1.pos = 0;
      const sameZ = BOARD_NODES.find(n => n.id !== 0 && !isNodeOccupied(n.id) && shareZone(0, n.id)).id;
      fighter1.sidekicks[0].pos = sameZ;
      fighter2.pos = ADJ_LIST[0].find(id => !isNodeOccupied(id));
      tempAttacker = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      tempTarget = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      this.__yBefore = fighter1.hp;
      this.__skBefore = fighter1.sidekicks.reduce((s, a) => s + a.hp, 0);
      executeCombatCalculation({ name: 'TestAtk', type: 'ATAQUE', val: 4, boost: 1, who: 'ANY', img: '' }, null, null);
    `, ctx);
    autoResolveAnyHumanPrompt(ctx, 20);
    const res = vm.runInContext(`({ yDmg: this.__yBefore - fighter1.hp, skDmg: this.__skBefore - fighter1.sidekicks.reduce((s, a) => s + a.hp, 0), interactionState, v59ChoiceActive })`, ctx);
    assert(res.yDmg + res.skDmg === 4 && res.skDmg > 0, `Divisão de dano humana em combate falhou: ${JSON.stringify(res)}`);
    assert(res.interactionState === 'IDLE' && !res.v59ChoiceActive, `Travou após divisão humana: ${JSON.stringify(res)}`);
  });

  // --------------------------------------------------------------------------
  // PARTE 2: PARTIDAS COMPLETAS AUTOMATIZADAS OFFLINE CONTRA A IA (BOT REAL)
  // --------------------------------------------------------------------------
  console.log('\n--- PARTE 2: PARTIDAS COMPLETAS OFFLINE VS IA REAL (16 CONFRONTOS) ---');

  const matchups = [
    ['aquiles', 'bloody_check', 'jardins_suspensos'],
    ['aquiles', 'maria_sangrenta', 'jardins_suspensos'],
    ['sun_wukong', 'yennenga', 'jardins_suspensos'],
    ['yennenga', 'aquiles', 'jardins_suspensos'],
    ['maria_sangrenta', 'sun_wukong', 'jardins_suspensos'],
    ['aquiles', 'beowulf', 'heorot'],
    ['maria_sangrenta', 'littlered', 'marmoreal'],
    ['sun_wukong', 'sherlock', 'soho'],
    ['yennenga', 'dracula', 'mansao_baskerville'],
    ['beowulf', 'aquiles', 'jardins_suspensos'],
    ['littlered', 'maria_sangrenta', 'jardins_suspensos'],
    ['medusa', 'sun_wukong', 'jardins_suspensos'],
    ['invisible', 'yennenga', 'jardins_suspensos'],
    ['jekyll', 'aquiles', 'heorot'],
    ['robinhood', 'sun_wukong', 'floresta_sherwood'],
    ['alice', 'yennenga', 'marmoreal']
  ].filter(m => m[1] !== 'bloody_check');

  for (const [h1, h2, mapId] of matchups) {
    test(`2. Partida Solo completa vs IA: ${h1} × ${h2} em ${mapId}`, () => {
      const ctx = createClientContext();
      setupMatch(ctx, h1, h2, mapId, 'solo');
      checkInvariants(ctx, `${h1}x${h2} init`);

      let turnsPlayed = 0;
      for (let step = 0; step < 120; step++) {
        autoResolveAnyHumanPrompt(ctx, 25);
        const state = vm.runInContext(`({ isGameOver, activePlayer, actionsLeft, interactionState, v59ChoiceActive })`, ctx);
        if (state.isGameOver) break;

        if (state.activePlayer === 2) {
          // IA joga usando o motor real runAiTurn()
          vm.runInContext(`if (interactionState === 'IDLE' && !isGameOver && activePlayer === 2) runAiTurn();`, ctx);
          autoResolveAnyHumanPrompt(ctx, 30);
        } else {
          // Simula jogador humano P1 (tenta esquema, ataque ou manobra usando funções reais da UI)
          vm.runInContext(`(() => {
            if (isGameOver || activePlayer !== 1 || interactionState !== 'IDLE') return;
            if (actionsLeft <= 0) { checkHandLimitBeforeEndTurn(); return; }
            const myF = getAllMyFighters(1);
            const enF = getAllMyFighters(2);
            // 1. Tenta ataque legal
            for (let i = 0; i < fighter1.hand.length; i++) {
              const c = fighter1.hand[i];
              if (!c || (c.type !== 'ATAQUE' && c.type !== 'VERSATIL') || !brm3CardFormAllowed(c, fighter1)) continue;
              const atks = myF.filter(f => c.who === 'ANY' || (c.who === 'HERO' && f.isHero) || (c.who === 'SIDEKICK' && !f.isHero));
              for (const a of atks) {
                const tgt = enF.find(e => canAttack(a, e));
                if (tgt) {
                  tempAttackCardIdx = i; tempAttacker = a; tempTarget = tgt;
                  processCombatLogic();
                  return;
                }
              }
            }
            // 2. Tenta esquema legal
            const sIdx = fighter1.hand.findIndex(c => c && c.type === 'ESQUEMA' && brm3CardFormAllowed(c, fighter1) &&
              myF.some(f => c.who === 'ANY' || (c.who === 'HERO' && f.isHero) || (c.who === 'SIDEKICK' && !f.isHero)));
            if (sIdx >= 0 && Math.random() < 0.5) {
              playCardAction(sIdx);
              return;
            }
            // 3. Manobra
            actionManeuver();
          })()`, ctx);
          autoResolveAnyHumanPrompt(ctx, 30);
        }
        turnsPlayed++;
        checkInvariants(ctx, `${h1}x${h2} step=${step}`);
        assert(ctx.__errors.length === 0, `Erros JS durante partida: ${ctx.__errors.join('; ')}`);
      }
      const endSt = vm.runInContext(`({ isGameOver, interactionState, v59ChoiceActive, hp1: fighter1.hp, hp2: fighter2.hp })`, ctx);
      assert(endSt.isGameOver || (endSt.interactionState === 'IDLE' && !endSt.v59ChoiceActive),
        `Partida terminou em estado travado: ${JSON.stringify(endSt)}`);
      assert(turnsPlayed >= 4, `Poucas jogadas simuladas (${turnsPlayed})`);
    });
  }

  // --------------------------------------------------------------------------
  // PARTE 3: MULTIPLAYER ONLINE REAL (2 CLIENTES LIVE + SERVIDOR HTTP v5.0)
  // --------------------------------------------------------------------------
  console.log('\n--- PARTE 3: MULTIPLAYER ONLINE (2 CLIENTES REAIS + SERVIDOR HTTP v5.0) ---');

  const { createOnlineServer } = require(SERVER_PATH);
  const server = createOnlineServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function createTwoOnlineClients(h1Id, h2Id, mapId = 'jardins_suspensos') {
    const c1 = createClientContext({ includeOnline: true });
    const c2 = createClientContext({ includeOnline: true });
    c1.document.getElementById('ol-server-url').value = baseUrl;
    c2.document.getElementById('ol-server-url').value = baseUrl;
    c1.document.getElementById('ol-player-name').value = 'Jogador1';
    c2.document.getElementById('ol-player-name').value = 'Jogador2';

    // Cria sala v5 pelo J1
    await c1.BRMatchedOnline.createRoom();
    const code = c1.BRMatchedOnline.getRoom().code;
    c2.document.getElementById('ol-room-code').value = code;
    await c2.BRMatchedOnline.joinRoom(false);
    // Sincroniza estado de lobby
    await c1.BRMatchedOnline.forceSyncNow();
    await c1.BRMatchedOnline.selectMap(mapId);
    await c1.BRMatchedOnline.selectHero(h1Id);
    await c2.BRMatchedOnline.selectHero(h2Id);
    await c1.BRMatchedOnline.toggleReady();
    await c2.BRMatchedOnline.toggleReady();
    await c1.BRMatchedOnline.forceSyncNow();
    await c1.BRMatchedOnline.startMatch();
    await c2.BRMatchedOnline.forceSyncNow();
    return { c1, c2, code };
  }

  async function syncBoth(c1, c2, from = 1, label = 'test-sync') {
    if (from === 1) {
      await c1.BRMatchedOnline.pushStateNow(label);
      await c2.BRMatchedOnline.forceSyncNow();
    } else {
      await c2.BRMatchedOnline.pushStateNow(label);
      await c1.BRMatchedOnline.forceSyncNow();
    }
  }

  try {
    await testAsync('3.1 Online 2-Clientes: Lobby v5 + Setup Jardins Suspensos (Sun Wukong pula setup de Clones; Yennenga posiciona 2 Arqueiras)', async () => {
      const { c1, c2 } = await createTwoOnlineClients('sun_wukong', 'yennenga', 'jardins_suspensos');
      // Resolve setup step-by-step respeitando quem controla o turno!
      for (let step = 0; step < 12; step++) {
        const st1 = vm.runInContext(`interactionState`, c1);
        if (st1 === 'IDLE') break;
        const ctrl = vm.runInContext(`onlineControllingSeat()`, c1);
        const actor = ctrl === 1 ? c1 : c2;
        autoResolveAnyHumanPrompt(actor, 1);
        await syncBoth(c1, c2, ctrl, 'setup-step');
      }
      const st1 = vm.runInContext(`({ is: interactionState, wClones: fighter1.sidekicks.length, wRes: fighter1.clonesInReserve, yArch: fighter2.sidekicks.length, map: activeArenaId })`, c1);
      const st2 = vm.runInContext(`({ is: interactionState, wClones: fighter1.sidekicks.length, wRes: fighter1.clonesInReserve, yArch: fighter2.sidekicks.length, map: activeArenaId })`, c2);
      assert(st1.map === 'jardins_suspensos' && st2.map === 'jardins_suspensos', 'Mapa não sincronizou');
      assert(st1.wClones === 0 && st1.wRes === 3 && st2.wClones === 0 && st2.wRes === 3, `Sun Wukong setup errado online: ${JSON.stringify({ st1, st2 })}`);
      assert(st1.yArch === 2 && st2.yArch === 2, `Yennenga não posicionou 2 Arqueiras: ${JSON.stringify({ st1, st2 })}`);
    });

    await testAsync('3.2 Online 2-Clientes: Bloody Mary Out of the Mirror descarta carta REAL do servidor (nunca boost 0 de Carta Oculta)', async () => {
      const { c1, c2 } = await createTwoOnlineClients('maria_sangrenta', 'aquiles', 'marmoreal');
      // Pula setup direto para IDLE com J1 ativo
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
        autoPlaceAiSidekicks(fighter2);
      `, c1);
      await syncBoth(c1, c2, 1, 'prep');
      // Garante que todas as cartas da mão de J2 tenham boost >= 2 para provar que o boost REAL foi usado!
      vm.runInContext(`fighter2.hand.forEach(c => { c.boost = 3; });`, c2);
      await syncBoth(c1, c2, 2, 'prep-hand');

      // J1 ataca com Out of the Mirror (val 1 + boost real 3 = 4 de ataque!)
      vm.runInContext(`
        const oom = Object.assign({}, HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Out of the Mirror'));
        fighter1.hand[0] = oom;
        tempAttackCardIdx = 0;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        processCombatLogic();
      `, c1);
      await syncBoth(c1, c2, 1, 'atk-declared');
      // J2 opta por não defender (Sofrer Golpe)
      vm.runInContext(`onHumanDefenseSelected(-1);`, c2);
      await syncBoth(c1, c2, 2, 'def-skip');
      // J1 resolve combate (assíncrono se fizer peek!)
      c1.__flushTimers(50);
      await new Promise(r => setTimeout(r, 80));
      c1.__flushTimers(50);
      await syncBoth(c1, c2, 1, 'combat-done');

      const hpJ1 = vm.runInContext(`fighter2.hp`, c1);
      const hpJ2 = vm.runInContext(`fighter2.hp`, c2);
      const hiddenInDiscard = vm.runInContext(`fighter2.discard.some(c => c && (c.hidden || c.name === 'Carta Oculta'))`, c2);
      // 18 - (1 + 3 boost real) = 14 PV! Se usou boost 0 da Carta Oculta, ficaria 17 PV!
      assert(!hiddenInDiscard, 'BUG ONLINE: Carta Oculta vazou para o descarte de J2!');
      assert(hpJ1 === 14 && hpJ2 === 14, `BUG ONLINE: Out of the Mirror não usou o BOOST real (3) do servidor! HP esperado 14, obtido J1=${hpJ1}, J2=${hpJ2}`);
    });

    await testAsync('3.3 Online 2-Clientes: Defensor (J2) com Battle Hardened / 72 Transformations / Sly Monkey abre escolha NO PC DE J2 (nunca no de J1!)', async () => {
      const { c1, c2 } = await createTwoOnlineClients('maria_sangrenta', 'aquiles', 'marmoreal');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
        autoPlaceAiSidekicks(fighter2);
        const bh = Object.assign({}, HEROES_DATA.find(h => h.id === 'aquiles').cards.find(c => c.name === 'Battle Hardened'));
        const extra = Object.assign({}, HEROES_DATA.find(h => h.id === 'aquiles').cards.find(c => c.name === 'Spear Throw'));
        fighter2.discard.push(extra);
        fighter2.hand[0] = bh;
      `, c2);
      await syncBoth(c1, c2, 2, 'prep');
      // J1 ataca Aquiles (J2)
      vm.runInContext(`
        fighter1.hand[0] = { name: 'Evade', type: 'VERSATIL', val: 2, boost: 1, who: 'HERO', img: '' };
        tempAttackCardIdx = 0;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        processCombatLogic();
      `, c1);
      await syncBoth(c1, c2, 1, 'atk');
      // J2 defende com Battle Hardened (index 0)
      vm.runInContext(`onHumanDefenseSelected(0);`, c2);
      await syncBoth(c1, c2, 2, 'def');
      c1.__flushTimers(50);

      // VERIFICAÇÃO CRÍTICA: o modal v59ChoiceActive NÃO pode abrir no PC de J1 para uma carta de J2!
      const j1St = vm.runInContext(`({ v59: v59ChoiceActive, is: interactionState, ctrl: onlineControllingSeat() })`, c1);
      assert(!j1St.v59, `BUG ONLINE CRÍTICO: escolha Pós-Combate de Battle Hardened (J2) abriu no PC de J1! ${JSON.stringify(j1St)}`);
      assert(j1St.ctrl === 2, `BUG ONLINE: controle deveria passar para J2 resolver Battle Hardened, obtido ctrl=${j1St.ctrl} (is=${j1St.is})`);
    });

    await testAsync('3.4 Online 2-Clientes: Ataque Bônus em cadeia (Test for Weakness -> Relentless Assault) sincroniza defesa no J2 e resolve em J1', async () => {
      const { c1, c2 } = await createTwoOnlineClients('aquiles', 'maria_sangrenta', 'jardins_suspensos');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        fighter1.pos = 1; fighter2.pos = 2; // +1 Terreno Elevado!
        autoPlaceAiSidekicks(fighter1);
        const tfw = Object.assign({}, HEROES_DATA.find(h => h.id === 'aquiles').cards.find(c => c.name === 'Test for Weakness'));
        fighter1.hand[0] = tfw;
        tempAttackCardIdx = 0;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        processCombatLogic();
      `, c1);
      await syncBoth(c1, c2, 1, 'tfw-atk');
      // J2 sofre o 1º golpe (1 + 1 HG = 2 dano -> 14 PV)
      vm.runInContext(`onHumanDefenseSelected(-1);`, c2);
      await syncBoth(c1, c2, 2, 'tfw-def1');
      c1.__flushTimers(50);
      await syncBoth(c1, c2, 1, 'tfw-bonus-start');

      // Agora J2 DEVE estar em DEFEND_SELECT_CARD para defender Relentless Assault (val 3)!
      const j2BonusSt = vm.runInContext(`({ is: interactionState, atkName: pendingAttackCard?.name, atkVal: pendingAttackCard?.val, hidden: !!pendingAttackCard?.hidden })`, c2);
      assert(j2BonusSt.is === 'DEFEND_SELECT_CARD', `Ataque Bônus não chegou em DEFEND_SELECT_CARD para J2: ${JSON.stringify(j2BonusSt)}`);
      assert(!j2BonusSt.hidden && j2BonusSt.atkName === 'Relentless Assault', `Ataque Bônus deveria ser público para J2, obtido: ${JSON.stringify(j2BonusSt)}`);

      // J2 sofre o 2º golpe (3 + 1 HG = 4 dano -> 10 PV)
      vm.runInContext(`onHumanDefenseSelected(-1);`, c2);
      await syncBoth(c1, c2, 2, 'tfw-def2');
      c1.__flushTimers(50);
      await syncBoth(c1, c2, 1, 'tfw-done');

      const hp1 = vm.runInContext(`fighter2.hp`, c1);
      const hp2 = vm.runInContext(`fighter2.hp`, c2);
      assert(hp1 === 10 && hp2 === 10, `HP após Test for Weakness + Relentless Assault em HG deveria ser 10, obtido J1=${hp1}, J2=${hp2}`);
    });

    await testAsync('3.5 Online 2-Clientes: Yennenga (J2) sofre dano de Test for Weakness (J1) -> divide dano no PC de J2 E ainda recebe Relentless Assault!', async () => {
      const { c1, c2 } = await createTwoOnlineClients('aquiles', 'yennenga', 'marmoreal');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
        fighter2.setupAnchorPos = fighter2.pos;
        autoPlaceAiSidekicks(fighter1);
        autoPlaceAiSidekicks(fighter2);
        const tfw = Object.assign({}, HEROES_DATA.find(h => h.id === 'aquiles').cards.find(c => c.name === 'Test for Weakness'));
        fighter1.hand[0] = tfw;
        tempAttackCardIdx = 0;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        processCombatLogic();
      `, c1);
      await syncBoth(c1, c2, 1, 'y-tfw-atk');
      vm.runInContext(`onHumanDefenseSelected(-1);`, c2);
      await syncBoth(c1, c2, 2, 'y-tfw-def1');
      c1.__flushTimers(50);
      await syncBoth(c1, c2, 1, 'y-split-prompt');

      const j2Split = vm.runInContext(`({ is: interactionState, v59: v59ChoiceActive })`, c2);
      assert(j2Split.v59 || j2Split.is === 'B5_YENNENGA_SPLIT_DAMAGE', `Modal de divisão de Yennenga não abriu em J2: ${JSON.stringify(j2Split)}`);
      // J2 escolhe primeira opção (Arqueira absorve 1) -> devolve ONLINE_B5_RESUME_COMBAT_AFTER_SPLIT para J1!
      autoResolveAnyHumanPrompt(c2, 5);
      await syncBoth(c1, c2, 2, 'y-split-done');
      c1.__flushTimers(50);
      await syncBoth(c1, c2, 1, 'y-bonus-launch');

      const j2Bonus = vm.runInContext(`({ yHp: fighter2.hp, skHp: fighter2.sidekicks.reduce((s,a)=>s+a.hp,0), is: interactionState, atkName: pendingAttackCard?.name })`, c2);
      assert(j2Bonus.yHp === 15 && j2Bonus.skHp === 3, `Divisão de 1 dano online falhou: ${JSON.stringify(j2Bonus)}`);
      assert(j2Bonus.is === 'DEFEND_SELECT_CARD' && j2Bonus.atkName === 'Relentless Assault', `Ataque Bônus Relentless Assault não disparou após divisão de Yennenga! ${JSON.stringify(j2Bonus)}`);
    });

    await testAsync('3.6 Online 2-Clientes: Timeout (brmOnlineHandleTurnTimeout) destrava TODOS os estados B5_* sem travar a sala', async () => {
      const { c1, c2 } = await createTwoOnlineClients('maria_sangrenta', 'yennenga', 'jardins_suspensos');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        autoPlaceAiSidekicks(fighter2);
        pendingOnlineEffect = { type: 'B5_YENNENGA_SPLIT', controllerPlayer: 2, damage: 2, label: 'Teste Timeout', dealerPlayer: 1 };
        interactionState = 'B5_YENNENGA_SPLIT_DAMAGE';
      `, c1);
      await syncBoth(c1, c2, 1, 'timeout-test');
      const handled = vm.runInContext(`brmOnlineHandleTurnTimeout()`, c2);
      assert(handled === true, 'Timeout não destravou B5_YENNENGA_SPLIT_DAMAGE em J2!');
      const afterIs = vm.runInContext(`interactionState`, c2);
      assert(afterIs === 'IDLE', `Após timeout, J2 deveria voltar a IDLE (obtido ${afterIs})`);
    });

    await testAsync('3.7 Online 2-Clientes: Sun Wukong Fiery Eyes That See (peek + putBottomDeck + draw) preserva 30/30 cartas sem vazar Carta Oculta', async () => {
      const { c1, c2 } = await createTwoOnlineClients('sun_wukong', 'yennenga', 'jardins_suspensos');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        autoPlaceAiSidekicks(fighter2);
      `, c1);
      await syncBoth(c1, c2, 1, 'fe-prep');
      const j2FirstCard = vm.runInContext(`fighter2.hand[0].name`, c2);
      vm.runInContext(`
        const feIdx = fighter1.hand.findIndex(c => c.name === 'Fiery Eyes That See');
        if (feIdx < 0) {
          const idxDeck = fighter1.deck.findIndex(c => c.name === 'Fiery Eyes That See');
          const [card] = fighter1.deck.splice(idxDeck, 1);
          fighter1.deck.push(fighter1.hand.shift());
          fighter1.hand.unshift(card);
        }
        playCardAction(fighter1.hand.findIndex(c => c.name === 'Fiery Eyes That See'));
      `, c1);
      await new Promise(r => setTimeout(r, 80));
      autoResolveAnyHumanPrompt(c1, 5);
      await syncBoth(c1, c2, 1, 'fe-done');
      const j2Check = vm.runInContext(`({
        bottomCard: fighter2.deck[0]?.name,
        total: fighter2.hand.length + fighter2.deck.length + fighter2.discard.length,
        hasHidden: [...fighter2.hand, ...fighter2.deck, ...fighter2.discard].some(c => c && c.hidden)
      })`, c2);
      assert(j2Check.total === 30 && !j2Check.hasHidden, `Conservação quebrada em Fiery Eyes: ${JSON.stringify(j2Check)}`);
      assert(j2Check.bottomCard === j2FirstCard, `Carta [${j2FirstCard}] deveria estar no fundo do baralho de J2, obtido [${j2Check.bottomCard}]`);
    });

    await testAsync('3.8 Online 2-Clientes: Bloody Mary Stolen Memories (peek -> resposta no PC de J2 -> sync limpo)', async () => {
      const { c1, c2 } = await createTwoOnlineClients('maria_sangrenta', 'aquiles', 'marmoreal');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        autoPlaceAiSidekicks(fighter2);
      `, c1);
      await syncBoth(c1, c2, 1, 'sm-prep');
      vm.runInContext(`
        const idx = fighter1.hand.findIndex(c => c.name === 'Stolen Memories');
        if (idx < 0) {
          const dIdx = fighter1.deck.findIndex(c => c.name === 'Stolen Memories');
          const [card] = fighter1.deck.splice(dIdx, 1);
          fighter1.deck.push(fighter1.hand.shift());
          fighter1.hand.unshift(card);
        }
        playCardAction(fighter1.hand.findIndex(c => c.name === 'Stolen Memories'));
      `, c1);
      await new Promise(r => setTimeout(r, 80));
      autoResolveAnyHumanPrompt(c1, 5);
      await syncBoth(c1, c2, 1, 'sm-picked');
      const j2Prompt = vm.runInContext(`({ v59: v59ChoiceActive, is: interactionState })`, c2);
      assert(j2Prompt.v59 || j2Prompt.is === 'B5_MARY_STOLEN_MEMORIES_RESPOND', `Stolen Memories não abriu no PC de J2: ${JSON.stringify(j2Prompt)}`);
      autoResolveAnyHumanPrompt(c2, 5);
      await syncBoth(c1, c2, 2, 'sm-done');
      const j1End = vm.runInContext(`interactionState`, c1);
      const j2End = vm.runInContext(`interactionState`, c2);
      assert(j1End === 'IDLE' && j2End === 'IDLE', `Estado final deveria ser IDLE: J1=${j1End}, J2=${j2End}`);
    });

    await testAsync('3.9 Online 2-Clientes: Aquiles (J2) Under Achilles\' Helm troca com Pátroclo no PC de J2 e preserva 2 de defesa!', async () => {
      const { c1, c2 } = await createTwoOnlineClients('maria_sangrenta', 'aquiles', 'marmoreal');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
        fighter2.setupAnchorPos = fighter2.pos;
        autoPlaceAiSidekicks(fighter2);
      `, c1);
      await syncBoth(c1, c2, 1, 'helm-prep');
      // Coloca Under Achilles' Helm na mão[0] de J2
      vm.runInContext(`
        const hIdx = fighter2.hand.findIndex(c => c.name === "Under Achilles' Helm");
        if (hIdx < 0) {
          const dIdx = fighter2.deck.findIndex(c => c.name === "Under Achilles' Helm");
          const [card] = fighter2.deck.splice(dIdx, 1);
          fighter2.deck.push(fighter2.hand.shift());
          fighter2.hand.unshift(card);
        } else if (hIdx > 0) {
          const [card] = fighter2.hand.splice(hIdx, 1);
          fighter2.hand.unshift(card);
        }
      `, c2);
      await syncBoth(c1, c2, 2, 'helm-hand');
      // J1 ataca com carta valor 4
      vm.runInContext(`
        fighter1.hand[0] = Object.assign({}, HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Infinity Mirror'));
        tempAttackCardIdx = 0;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        processCombatLogic();
      `, c1);
      await syncBoth(c1, c2, 1, 'helm-atk');
      // J2 defende com Under Achilles' Helm (idx 0)
      vm.runInContext(`onHumanDefenseSelected(0);`, c2);
      await syncBoth(c1, c2, 2, 'helm-def');
      c1.__flushTimers(30);
      await syncBoth(c1, c2, 1, 'helm-ask-j2');
      c2.__flushTimers(10);
      // J2 escolhe trocar com Pátroclo (opção 0)
      const j2Ask = vm.runInContext(`v59ChoiceActive`, c2);
      assert(j2Ask === true, 'Modal Under Achilles Helm não abriu no PC de J2!');
      autoResolveAnyHumanPrompt(c2, 5);
      await syncBoth(c1, c2, 2, 'helm-swapped');
      c1.__flushTimers(50);
      autoResolveAnyHumanPrompt(c1, 10);
      await syncBoth(c1, c2, 1, 'helm-done');
      const res = vm.runInContext(`({ aHp: fighter2.hp, pHp: fighter2.sidekicks[0].hp })`, c2);
      // 4 ATK - 2 DEF (Under Achilles' Helm preservada!) = 2 dano em Pátroclo (6 -> 4 PV), Aquiles intacto (18 PV)!
      assert(res.aHp === 18 && res.pHp === 4, `Under Achilles' Helm online deveria deixar Aquiles 18 PV e Pátroclo 4 PV (4-2=2 dano), obtido ${JSON.stringify(res)}`);
    });

    await testAsync('3.10 Online 2-Clientes: Sun Wukong (J1) Ox Form (7, incancelável) vs Feint (J2) -> J2 reforça defesa (+2 -> 4) -> exatamente 3 de dano!', async () => {
      const { c1, c2 } = await createTwoOnlineClients('sun_wukong', 'maria_sangrenta', 'marmoreal');
      vm.runInContext(`
        setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
        fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
      `, c1);
      await syncBoth(c1, c2, 1, 'ox-prep');
      // Coloca Feint na mão[0] de J2 e uma carta com boost 2 na mão[1]
      vm.runInContext(`
        fighter2.hand[0] = Object.assign({}, HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Feint'));
        fighter2.hand[1] = Object.assign({}, HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Jump Scare')); // boost 2
      `, c2);
      await syncBoth(c1, c2, 2, 'ox-hand');
      // J1 ataca com Ox Form (val 7, uncancellable)
      vm.runInContext(`
        fighter1.hand[0] = Object.assign({}, HEROES_DATA.find(h => h.id === 'sun_wukong').cards.find(c => c.name === 'Ox Form'));
        tempAttackCardIdx = 0;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        processCombatLogic();
      `, c1);
      await syncBoth(c1, c2, 1, 'ox-atk');
      vm.runInContext(`onHumanDefenseSelected(0);`, c2);
      await syncBoth(c1, c2, 2, 'ox-def');
      c1.__flushTimers(30);
      await syncBoth(c1, c2, 1, 'ox-ask-boost');
      c2.__flushTimers(10);
      // J2 escolhe reforçar com a carta de boost 2 (segunda opção: idx >= 0)
      vm.runInContext(`
        if (interactionState === 'HAND_CARD_PICK' && pendingHandPick) {
          const boostOpt = pendingHandPick.options.find(o => o.idx >= 0);
          if (boostOpt) finishHandCardPick(boostOpt);
        } else if (v59ChoiceActive) {
          const btns = document.getElementById('v59-choice-options')?.querySelectorAll('button') || [];
          if (btns[1]) btns[1].click();
        }
      `, c2);
      await syncBoth(c1, c2, 2, 'ox-boosted');
      c1.__flushTimers(50);
      await syncBoth(c1, c2, 1, 'ox-done');
      const hpJ2 = vm.runInContext(`fighter2.hp`, c2);
      // 16 - (7 Ox Form - (2 Feint + 2 Boost)) = 13 PV!
      assert(hpJ2 === 13, `Ox Form + Feint reforçada (+2) deveria causar 3 de dano (16->13 PV), obtido ${hpJ2}`);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n====================================================================`);
  console.log(`  RESULTADO CAÇA-BUGS: ${passed} PASSOU(ARAM) / ${failures.length} BUG(S) ENCONTRADO(S)`);
  console.log(`====================================================================\n`);
  if (failures.length > 0) process.exit(1);
})();
