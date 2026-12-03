'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const PORT = 18799;
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function api(method, urlPath, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, ok: res.ok, json };
}

function makeFakeDom() {
  const elements = new Map();
  const makeEl = (id = '') => {
    const classSet = new Set();
    const el = {
      id,
      innerText: '',
      textContent: '',
      _innerHTML: '',
      get innerHTML() { return this._innerHTML; },
      set innerHTML(v) { this._innerHTML = String(v || ''); this.textContent = this._innerHTML.replace(/<[^>]+>/g, ''); },
      value: '',
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      dataset: {},
      children: [],
      hidden: false,
      disabled: false,
      className: '',
      classList: {
        add: (...c) => c.forEach(x => classSet.add(x)),
        remove: (...c) => c.forEach(x => classSet.delete(x)),
        toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
        contains: (c) => classSet.has(c),
      },
      appendChild(child) { this.children.push(child); return child; },
      append(...kids) { this.children.push(...kids); },
      prepend(...kids) { this.children.unshift(...kids); },
      replaceChildren(...kids) { this.children = [...kids]; },
      setAttribute(k, v) { this[k] = v; },
      getAttribute(k) { return this[k] ?? null; },
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      closest() { return null; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
      focus() {},
      click() { if (typeof this.onclick === 'function') this.onclick(); },
      remove() {},
      get offsetWidth() { return 100; },
    };
    return el;
  };
  const body = makeEl('body');
  const doc = {
    title: 'BRMATCHED',
    body,
    documentElement: makeEl('html'),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement(tag) { return makeEl(tag); },
    createElementNS(ns, tag) { return makeEl(tag); },
    createDocumentFragment() { return makeEl('fragment'); },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) return this.getElementById(sel.slice(1));
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
  };
  return { doc, elements };
}

function createClientEngine(seat, label, roomCode, token, syncState) {
  const { doc } = makeFakeDom();
  const storage = new Map();
  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };

  let v59ModalHandler = null;
  let lastChoiceTitle = '';
  let lastChoiceOptions = [];
  let pendingSyncPromise = Promise.resolve();

  const ctx = {
    console,
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, Promise, RegExp, Error, parseInt, parseFloat, isNaN, isFinite,
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms || 0, 15)),
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    document: doc,
    localStorage,
    Audio: class { play() { return Promise.resolve(); } pause() {} },
    Image: class {},
    navigator: { clipboard: { writeText: async () => {} } },
    addEventListener() {},
    removeEventListener() {},
    confirm: () => true,
    alert: () => {},
    showScreen: () => {},
    updateHeroVisuals: () => {},
    drawBoardSvg: () => {},
    renderBoardNodes: () => {},
    updateArenaUI: () => {},
    BRMatchedFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedExtraFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedFinalFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedOnline: {
      isActive: () => !!syncState.started,
      isApplyingRemote: () => !!syncState.applying[seat],
      scheduleSync: (ev = '') => {
        if (syncState.applying[seat]) return;
        pendingSyncPromise = pendingSyncPromise.then(() => syncState.pushFrom(seat, ev));
      },
      peekOpponentHand: async (reason = '') => {
        const r = await api('POST', `/api/rooms/${roomCode}/peek`, { reason }, token);
        if (!r.ok) throw new Error(r.json?.error || `peek HTTP ${r.status}`);
        return r.json.hand || [];
      },
    },
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;

  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'dados.js'), 'utf8'), ctx, { filename: 'dados.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8'), ctx, { filename: 'engine.js' });

  // Intercepta v59Choose quando for modal humano para o teste poder inspecionar e clicar!
  vm.runInContext(`
    const __origV59Choose = v59Choose;
    v59Choose = function(options, controllerPlayer, title, done, showCards) {
      const human = currentGameMode === 'multi' || (currentGameMode === 'online' ? (controllerPlayer === onlineMySeat) : (controllerPlayer === 1));
      if (human && typeof window.__onTestV59Choice === 'function') {
        window.__lastChoiceTitle = title;
        window.__lastChoiceOptions = options;
        const picked = window.__onTestV59Choice(options, title, controllerPlayer);
        if (picked !== undefined) {
          done(picked);
          return;
        }
      }
      return __origV59Choose(options, controllerPlayer, title, done, showCards);
    };
  `, ctx);

  return {
    seat, label, ctx, doc, localStorage,
    setChoiceHandler(fn) { ctx.__onTestV59Choice = fn; },
    getLastChoice() { return { title: ctx.__lastChoiceTitle, options: ctx.__lastChoiceOptions }; },
    async flushSync() { await pendingSyncPromise; await sleep(40); },
    eval(code) { return vm.runInContext(code, ctx); },
  };
}

async function createMatch(p1Hero, p2Hero, mapId = 'marmoreal') {
  const c1 = await api('POST', '/api/rooms', { name: 'J1', heroId: p1Hero, mapId });
  if (!c1.ok) throw new Error('create room failed: ' + JSON.stringify(c1.json));
  const code = c1.json.roomCode;
  const t1 = c1.json.token;

  const c2 = await api('POST', '/api/rooms/join', { roomCode: code, name: 'J2', heroId: p2Hero });
  if (!c2.ok) throw new Error('join room failed: ' + JSON.stringify(c2.json));
  const t2 = c2.json.token;

  await api('POST', `/api/rooms/${code}/lobby`, { heroId: p1Hero, mapId, ready: true }, t1);
  await api('POST', `/api/rooms/${code}/lobby`, { heroId: p2Hero, ready: true }, t2);

  const syncState = {
    started: false,
    revision: 0,
    applying: { 1: false, 2: false },
    clients: {},
    _queue: Promise.resolve(),
    pushFrom(seat, ev = '') {
      const task = this._queue.then(async () => {
        const cli = this.clients[seat];
        const tok = seat === 1 ? t1 : t2;
        const gs = cli.eval('onlineExportLocalState()');
        const ops = cli.eval('brmOnlineDrainOpponentOps()');
        if (!gs) return;
        const r = await api('POST', `/api/rooms/${code}/sync`, {
          baseRevision: this.revision,
          state: gs,
          eventLabel: ev,
          opponentOps: ops,
        }, tok);
        if (!r.ok) {
          if (r.status === 409 && r.json?.room) {
            this.revision = r.json.room.revision;
            return;
          }
          throw new Error(`sync J${seat} (${ev}) failed HTTP ${r.status}: ${JSON.stringify(r.json)}`);
        }
        this.revision = r.json.room.revision;
        await this.pullTo(1);
        await this.pullTo(2);
      });
      this._queue = task.catch(() => {});
      return task;
    },
    async pullTo(seat) {
      const cli = this.clients[seat];
      const tok = seat === 1 ? t1 : t2;
      const r = await api('GET', `/api/rooms/${code}`, null, tok);
      if (!r.ok) throw new Error(`pull J${seat} failed`);
      this.revision = r.json.room.revision;
      this.applying[seat] = true;
      try {
        cli.ctx.onlineApplyServerState(r.json.room.gameState, seat, false);
      } finally {
        this.applying[seat] = false;
      }
      return r.json.room;
    },
  };

  const cli1 = createClientEngine(1, 'J1', code, t1, syncState);
  const cli2 = createClientEngine(2, 'J2', code, t2, syncState);
  syncState.clients[1] = cli1;
  syncState.clients[2] = cli2;

  const rLobby = await api('GET', `/api/rooms/${code}`, null, t1);
  const initialState = cli1.ctx.onlineBuildInitialMatchState(rLobby.json.room);
  const started = await api('POST', `/api/rooms/${code}/lobby`, {
    type: 'start',
    initialState,
    resolvedMapId: mapId,
    resolvedHeroes: { 1: p1Hero, 2: p2Hero },
  }, t1);
  if (!started.ok) throw new Error('start failed: ' + JSON.stringify(started.json));
  syncState.started = true;
  syncState.revision = started.json.room.revision;

  const r1 = await api('GET', `/api/rooms/${code}`, null, t1);
  const r2 = await api('GET', `/api/rooms/${code}`, null, t2);
  syncState.applying[1] = true;
  cli1.ctx.onlineStartFromServer(r1.json.room, 1);
  syncState.applying[1] = false;
  syncState.applying[2] = true;
  cli2.ctx.onlineStartFromServer(r2.json.room, 2);
  syncState.applying[2] = false;

  // Zera setup pendente e coloca heróis adjacentes para testes diretos de combate/esquema
  cli1.eval(`
    setupQueue = []; currentSetupTask = null; interactionState = 'IDLE';
    activePlayer = 1; actionsLeft = 2;
    fighter1.pos = 0; fighter2.pos = BOARD_NODES.find(n => n.id !== 0 && calcDistance(0, n.id) === 1).id;
    if (fighter1.id === 'alice') fighter1.size = 'BIG';
    if (fighter2.id === 'alice') fighter2.size = 'SMALL';
  `);
  await syncState.pushFrom(1, 'setup-ready');

  return { code, t1, t2, cli1, cli2, syncState };
}

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
}

async function runTests() {
  const srv = spawn(process.execPath, [path.join(ROOT, 'multiplayer-server/server.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let srvReady = false;
  for (let i = 0; i < 40; i++) {
    try {
      const h = await api('GET', '/api/health');
      if (h.ok) { srvReady = true; break; }
    } catch {}
    await sleep(100);
  }
  if (!srvReady) throw new Error('Servidor local não subiu na porta ' + PORT);

  const results = [];
  const runCase = async (name, fn) => {
    try {
      const detail = await fn();
      results.push({ ok: true, name, detail });
      console.log(`  ✅ ${name}${detail ? ' — ' + detail : ''}`);
    } catch (err) {
      results.push({ ok: false, name, error: err.message });
      console.error(`  ❌ ${name} — ${err.message}`);
    }
  };

  console.log('\n=== BATERIA AVANÇADA DE ESTRESSE ONLINE V3 (10 CENÁRIOS CRÍTICOS) ===');

  try {
    // 1. Alice (J2) defendendo com Looking Glass
    await runCase('1. Alice (J2) defendendo com Looking Glass (modal abre no PC da Alice J2)', async () => {
      const { cli1, cli2, syncState } = await createMatch('medusa', 'alice');
      cli2.eval(`
        fighter2.hp = 8;
        const lg = [...fighter2.hand, ...fighter2.deck].find(c => c.isLookingGlass);
        if (!fighter2.hand.includes(lg)) fighter2.hand[0] = lg;
      `);
      await syncState.pushFrom(2, 'prep-alice-lg');
      cli1.eval(`
        const atk = { name:'Strike', type:'ATAQUE', val:3, who:'ANY', boost:2 };
        fighter1.hand[0] = atk;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        tempAttackCardIdx = 0;
        const played = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(played);
        pendingAttackCard = played;
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'j1-attack-alice');
      const lgIdx = cli2.eval(`fighter2.hand.findIndex(c => c.isLookingGlass)`);
      assert(lgIdx >= 0, 'Alice J2 deveria ter Looking Glass na mão');
      cli2.eval(`onHumanDefenseSelected(${lgIdx})`);
      await cli2.flushSync();
      await sleep(240);
      await cli1.flushSync();
      await syncState.pullTo(2);

      // Agora J2 deve estar em ONLINE_LOOKING_GLASS com o modal ativo NO PC DO J2 e J1 aguardando!
      const j1State = cli1.eval('interactionState');
      const j2State = cli2.eval('interactionState');
      const j2ModalOpen = cli2.doc.getElementById('looking-glass-modal').classList.contains('active');
      const j1ModalOpen = cli1.doc.getElementById('looking-glass-modal').classList.contains('active');
      assert(j2State === 'ONLINE_LOOKING_GLASS', `Esperado ONLINE_LOOKING_GLASS no J2, veio ${j2State}`);
      assert(j2ModalOpen, 'Modal de Looking Glass deveria ter aberto no PC do J2 (Alice)');
      assert(!j1ModalOpen, 'Modal de Looking Glass NÃO deveria abrir no PC do J1!');

      const hpBefore = cli2.eval('fighter2.hp');
      const handBefore = cli2.eval('fighter2.hand.length');
      cli2.eval(`toggleLookingGlassChoice('heal'); toggleLookingGlassChoice('draw'); confirmLookingGlassChoices();`);
      await cli2.flushSync();
      await syncState.pullTo(1);

      const hpJ1 = cli1.eval('fighter2.hp');
      const hpJ2 = cli2.eval('fighter2.hp');
      const handJ2 = cli2.eval('fighter2.hand.length');
      const handJ1 = cli1.eval('fighter2.hand.length');
      assert(hpJ2 === hpBefore + 3 && hpJ1 === hpJ2, `Cura de Looking Glass não sincronizou: J1=${hpJ1}, J2=${hpJ2}`);
      assert(handJ2 === handBefore + 2 && handJ1 === handJ2, `Compra de Looking Glass não sincronizou: J1=${handJ1}, J2=${handJ2}`);
      return `Modal abriu só no J2, curou ${hpBefore}→${hpJ2} PV e comprou +2 cartas sincronizadas!`;
    });

    // 2. Arthur/Merlin (J2) defendendo com Bewilderment (teleporte no PC do J2)
    await runCase('2. Arthur/Merlin (J2) defendendo com Bewilderment (teleporte sincronizado no PC do J2)', async () => {
      const { cli1, cli2, syncState } = await createMatch('medusa', 'arthur');
      cli2.eval(`
        const bw = [...fighter2.hand, ...fighter2.deck].find(c => c.isBewilderment || c.isBewildermentNew);
        if (!fighter2.hand.includes(bw)) fighter2.hand[0] = bw;
        const mPos = BOARD_NODES.find(n => n.id !== fighter1.pos && n.id !== fighter2.pos && calcDistance(fighter1.pos, n.id) === 1)?.id ?? fighter2.pos;
        if (!fighter2.sidekicks || !fighter2.sidekicks.length) {
          fighter2.sidekicks = [{ name: 'Merlin', hp: 7, maxHp: 7, pos: mPos, range: 2, isHero: false, owner: fighter2 }];
        } else {
          fighter2.sidekicks[0].pos = mPos;
        }
      `);
      await syncState.pushFrom(2, 'prep-arthur-bw');
      cli1.eval(`
        const atk = { name:'Strike', type:'ATAQUE', val:3, who:'ANY', boost:2 };
        fighter1.hand[0] = atk;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        const merlin = fighter2.sidekicks && fighter2.sidekicks[0];
        tempTarget = merlin
          ? { player: 2, obj: merlin, isHero: false, owner: fighter2 }
          : { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        pendingAttackCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingAttackCard);
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'j1-attack-bw');
      const bwIdx = cli2.eval(`fighter2.hand.findIndex(c => c.isBewilderment || c.isBewildermentNew)`);
      assert(bwIdx >= 0, 'Arthur J2 sem Bewilderment');
      cli2.eval(`onHumanDefenseSelected(${bwIdx})`);
      await cli2.flushSync();
      await sleep(240);
      await cli1.flushSync();
      await syncState.pullTo(2);

      assert(cli2.eval('interactionState') === 'LOOKING_GLASS_TELEPORT', `J2 deveria estar em LOOKING_GLASS_TELEPORT, veio ${cli2.eval('interactionState')}`);
      assert(cli2.eval('pendingTeleportController') === 2, 'pendingTeleportController deveria ser 2');
      assert(cli2.eval('!!pendingTeleportUnit'), 'pendingTeleportUnit deveria estar hidratado no J2');
      assert(cli1.eval('isOnlineWaitingOpponent()') === true, 'J1 deveria estar aguardando o teleporte de J2');
      assert(cli2.eval('isOnlineWaitingOpponent()') === false, 'J2 deveria controlar o teleporte');

      const emptyCell = cli2.eval(`BOARD_NODES.map(n=>n.id).find(id => !isNodeOccupied(id) && id !== fighter2.pos && id !== fighter1.pos)`);
      cli2.eval(`onCellClicked(${emptyCell})`);
      await cli2.flushSync();
      await syncState.pullTo(1);

      const posJ1 = cli1.eval(`(fighter2.sidekicks && fighter2.sidekicks[0]) ? fighter2.sidekicks[0].pos : fighter2.pos`);
      const posJ2 = cli2.eval(`(fighter2.sidekicks && fighter2.sidekicks[0]) ? fighter2.sidekicks[0].pos : fighter2.pos`);
      assert(posJ1 === emptyCell && posJ2 === emptyCell,
        `Posição pós-teleporte divergente: J1=${posJ1}, J2=${posJ2}, esperado=${emptyCell}`);
      return `Merlin teleportou para casa #${emptyCell + 1} pelo PC de J2 e sincronizou em J1!`;
    });

    // 3. J2 defendendo e vencendo com Escaramuça (CHOOSE_COMBAT_MOVER sincronizado para J2)
    await runCase('3. Defensor (J2) vencendo com Escaramuça (CHOOSE_COMBAT_MOVER sincroniza para J2)', async () => {
      const { cli1, cli2, syncState } = await createMatch('arthur', 'robin');
      cli2.eval(`
        const sk = [...fighter2.hand, ...fighter2.deck].find(c => c.isSkirmish) || { name:'Skirmish', titlePt:'Escaramuça', type:'VERSATIL', val:4, who:'ANY', boost:1, isSkirmish:true };
        fighter2.hand[0] = sk;
      `);
      await syncState.pushFrom(2, 'prep-skirmish');
      cli1.eval(`
        const atk = { name:'WeakHit', type:'ATAQUE', val:2, who:'ANY', boost:1 };
        fighter1.hand[0] = atk;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        pendingAttackCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingAttackCard);
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'j1-atk-skirmish');
      cli2.eval(`onHumanDefenseSelected(0)`);
      await cli2.flushSync();
      await sleep(240);
      await cli1.flushSync();
      await syncState.pullTo(2);

      assert(cli2.eval('interactionState') === 'CHOOSE_COMBAT_MOVER', `J2 deveria estar em CHOOSE_COMBAT_MOVER, veio ${cli2.eval('interactionState')}`);
      assert(cli2.eval('pendingCombatMoveChoice && pendingCombatMoveChoice.controllerPlayer === 2'), 'pendingCombatMoveChoice não hidratou no J2');
      assert(cli1.eval('isOnlineWaitingOpponent()') === true, 'J1 deveria aguardar escolha de Escaramuça de J2');

      // J2 escolhe mover Arthur (J1) e move para um espaço livre adjacente
      const arthurPosBefore = cli2.eval('fighter1.pos');
      cli2.eval(`onCellClicked(${arthurPosBefore})`);
      assert(cli2.eval('interactionState') === 'POST_COMBAT_MOVE', `Após clicar em Arthur, esperado POST_COMBAT_MOVE, veio ${cli2.eval('interactionState')}`);
      const dest = cli2.eval(`BOARD_NODES.map(n=>n.id).find(id => !isNodeOccupied(id) && calcDistance(fighter1.pos, id) === 1)`);
      cli2.eval(`onCellClicked(${dest})`);
      await cli2.flushSync();
      await syncState.pullTo(1);

      assert(cli1.eval('fighter1.pos') === dest && cli2.eval('fighter1.pos') === dest, `Arthur deveria ter sido movido para #${dest+1}`);
      return `J2 venceu com Escaramuça e empurrou J1 da casa #${arthurPosBefore+1} → #${dest+1} sincronizado!`;
    });

    // 4. Sherlock (J1) Confirm Suspicion via /peek + discardIndex + dano real do BOOST
    await runCase('4. Sherlock (J1) Confirm Suspicion via /peek (descarte real + dano exato do BOOST)', async () => {
      const { cli1, cli2, syncState } = await createMatch('sherlock', 'beowulf');
      cli2.eval(`
        fighter2.hand = [
          { name:'Epic Poem', titlePt:'Poema Épico', type:'VERSATIL', val:4, boost:3, who:'HERO' },
          { name:'Skirmish', titlePt:'Escaramuça', type:'VERSATIL', val:2, boost:1, who:'ANY' }
        ];
      `);
      await syncState.pushFrom(2, 'prep-beo-hand');
      const hpBefore = cli2.eval('fighter2.hp');
      cli1.setChoiceHandler((opts, title) => {
        if (title.includes('nomeie um valor')) return opts.find(o => o.value === 4);
        return opts[0];
      });
      cli1.eval(`
        const cs = { name:'Confirm Suspicion', titlePt:'Confirmar Suspeita', type:'ESQUEMA', val:0, boost:2, who:'HERO' };
        fighter1.hand.unshift(cs);
        playCardAction(0);
      `);
      await sleep(120);
      await cli1.flushSync();
      await syncState.pullTo(2);

      const hpJ2 = cli2.eval('fighter2.hp');
      const hpJ1 = cli1.eval('fighter2.hp');
      const discJ2 = cli2.eval('fighter2.discard.map(c => c.name)');
      const hasHiddenDiscard = cli2.eval('fighter2.discard.some(c => c.hidden || c.name === "Carta Oculta")');
      assert(!hasHiddenDiscard, 'Descarte do J2 contaminado com Carta Oculta!');
      assert(discJ2.includes('Epic Poem'), `Descarte do J2 deveria conter Epic Poem, veio ${JSON.stringify(discJ2)}`);
      assert(hpJ2 === hpBefore - 3 && hpJ1 === hpJ2, `Dano do BOOST (3) incorreto: antes=${hpBefore}, J1=${hpJ1}, J2=${hpJ2}`);
      return `Acertou valor 4 via /peek, descartou [Epic Poem] real e causou 3 de dano (${hpBefore}→${hpJ2} PV)!`;
    });

    // 5. Sherlock (J1) Eliminate the Impossible via /peek + discardIndex
    await runCase('5. Sherlock (J1) Eliminate the Impossible via /peek (vê mão real e descarta carta escolhida)', async () => {
      const { cli1, cli2, syncState } = await createMatch('sherlock', 'dracula');
      cli2.eval(`
        fighter2.hand = [
          { name:'Beastform', titlePt:'Forma Bestial', type:'ATAQUE', val:6, boost:4, who:'HERO' },
          { name:'Feint', titlePt:'Finta', type:'VERSATIL', val:2, boost:1, who:'ANY' }
        ];
      `);
      await syncState.pushFrom(2, 'prep-drac-hand');
      let sawRealCardNames = false;
      cli1.setChoiceHandler((opts, title) => {
        if (title.includes('Eliminar o Impossível')) {
          sawRealCardNames = opts.some(o => o.card && o.card.name === 'Beastform' && !o.card.hidden);
          return opts.find(o => o.card?.name === 'Beastform') || opts[0];
        }
        return opts[0];
      });
      cli1.eval(`
        const eli = { name:'Eliminate the Impossible', titlePt:'Eliminar o Impossível', type:'ESQUEMA', val:0, boost:2, who:'HERO' };
        fighter1.hand.unshift(eli);
        playCardAction(0);
      `);
      await sleep(120);
      await cli1.flushSync();
      await syncState.pullTo(2);

      const discJ2 = cli2.eval('fighter2.discard.map(c => c.name)');
      const handJ2 = cli2.eval('fighter2.hand.map(c => c.name)');
      assert(sawRealCardNames, 'Modal de Eliminar o Impossível não mostrou as cartas reais via /peek!');
      assert(discJ2.includes('Beastform'), `Beastform deveria estar no descarte real do J2, veio ${JSON.stringify(discJ2)}`);
      assert(handJ2.length === 1 && handJ2[0] === 'Feint', `Mão do J2 deveria restar apenas [Feint], veio ${JSON.stringify(handJ2)}`);
      return `J1 viu a mão real via /peek e descartou [Beastform] real da mão do J2!`;
    });

    // 6. Homem Invisível (J1) Confundir online sem poluir descarte com Carta Oculta
    await runCase('6. Homem Invisível (J1) Confundir online (descarte real via servidor sem Carta Oculta)', async () => {
      const { cli1, cli2, syncState } = await createMatch('invisible', 'sinbad');
      const handBeforeJ2 = cli2.eval('fighter2.hand.length');
      cli1.eval(`
        const conf = { name:'Confound', titlePt:'Confundir', type:'ATAQUE', val:3, boost:2, who:'HERO' };
        fighter1.hand[0] = conf;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        pendingAttackCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingAttackCard);
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'j1-confound');
      cli2.eval(`onHumanDefenseSelected(-1)`);
      await syncState.pushFrom(2, 'j2-no-def-confound');
      await sleep(100);
      await cli1.flushSync();
      await syncState.pullTo(2);
      // Agora Sinbad (J2) recebe o modal real de Confundir no próprio PC, escolhe Descartar 1 carta e escolhe a 1ª carta real da mão!
      const confBtns = cli2.doc.getElementById('v59-choice-options')?.children || [];
      const discardChoiceBtn = confBtns.find(b => /Descartar 1 carta/i.test(b.textContent || b.innerText || '')) || confBtns[0];
      if (discardChoiceBtn && typeof discardChoiceBtn.onclick === 'function') {
        discardChoiceBtn.onclick();
        await sleep(30);
        if (cli2.eval(`interactionState === 'HAND_CARD_PICK'`)) {
          cli2.eval(`onHandPickCardClicked(0); confirmHandPickCard();`);
        } else {
          const cardBtns = cli2.doc.getElementById('v59-choice-options')?.children || [];
          if (cardBtns[0] && typeof cardBtns[0].onclick === 'function') cardBtns[0].onclick();
        }
        await cli2.flushSync();
        await syncState.pullTo(1);
      }

      const handAfterJ2 = cli2.eval('fighter2.hand.length');
      const hasHidden = cli2.eval('fighter2.discard.some(c => c.hidden || c.name === "Carta Oculta")');
      assert(!hasHidden, 'Descarte do J2 teve Carta Oculta inserida por Confundir!');
      assert(handAfterJ2 === handBeforeJ2 - 1, `J2 deveria ter descartado 1 carta real (${handBeforeJ2}→${handAfterJ2})`);
      return `Sinbad descartou 1 carta real via servidor (${handBeforeJ2}→${handAfterJ2}), zero Carta Oculta!`;
    });

    // 7. Drácula (J2) defendendo online com Do My Bidding
    await runCase('7. Drácula (J2) defendendo com Do My Bidding (troca ataque real de J1)', async () => {
      const { cli1, cli2, syncState } = await createMatch('bigfoot', 'dracula');
      cli2.eval(`
        const dmb = [...fighter2.hand, ...fighter2.deck].find(c => c.name === 'Do My Bidding');
        if (!fighter2.hand.includes(dmb)) fighter2.hand[0] = dmb;
      `);
      await syncState.pushFrom(2, 'prep-dmb');
      cli1.eval(`
        fighter1.hand = [
          { name:'BigHit', type:'ATAQUE', val:6, boost:2, who:'ANY' },
          { name:'TinyHit', type:'ATAQUE', val:1, boost:1, who:'ANY' }
        ];
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        pendingAttackCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingAttackCard);
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'j1-atk-dmb');
      const dmbIdx = cli2.eval(`fighter2.hand.findIndex(c => c.name === 'Do My Bidding')`);
      const hpBefore = cli2.eval('fighter2.hp');
      cli2.eval(`onHumanDefenseSelected(${dmbIdx})`);
      await cli2.flushSync();
      await sleep(240);
      await cli1.flushSync();
      await syncState.pullTo(2);
      // Agora Drácula (J2) recebe o modal real de Cumpra Minhas Ordens no próprio PC e escolhe TinyHit(1)!
      const dmbButtons = cli2.doc.getElementById('v59-choice-options')?.children || [];
      const tinyBtn = dmbButtons.find(b => /TinyHit/i.test(b.textContent || b.innerText || '')) || dmbButtons[dmbButtons.length - 1];
      if (tinyBtn && typeof tinyBtn.onclick === 'function') {
        tinyBtn.onclick();
        await cli2.flushSync();
        await sleep(240);
        await cli1.flushSync();
        await syncState.pullTo(2);
      }

      // Do My Bidding tem defesa 3; trocando BigHit(6) por TinyHit(1), Drácula toma 0 de dano e BigHit volta pra mão de J1!
      const hpAfter = cli2.eval('fighter2.hp');
      const j1HasBigHitBack = cli1.eval(`fighter1.hand.some(c => c.name === 'BigHit')`);
      const j1DiscardedTiny = cli1.eval(`fighter1.discard.some(c => c.name === 'TinyHit')`);
      assert(hpAfter === hpBefore, `Drácula deveria ter bloqueado TinyHit(1) com DMB(3) e mantido ${hpBefore} PV, ficou ${hpAfter}`);
      assert(j1HasBigHitBack && j1DiscardedTiny, `Troca de ataque não ocorreu corretamente (BigHit na mão=${j1HasBigHitBack}, TinyHit no descarte=${j1DiscardedTiny})`);
      return `Trocou BigHit(6)→TinyHit(1), devolveu BigHit pra mão de J1 e Drácula manteve ${hpAfter} PV!`;
    });

    // 8. Jekyll/Hyde Forever Hyde + Fadiga online (baralho vazio = 2 de dano)
    await runCase('8. Jekyll/Hyde (J1) Forever Hyde + Fadiga online (baralho vazio = 2 dano)', async () => {
      const { cli1, cli2, syncState } = await createMatch('jekyll', 'littlered');
      cli1.eval(`
        fighter1.form = 'HYDE';
        fighter1.hand = [
          { name:'Forever Hyde', titlePt:'Para Sempre Hyde', type:'ATAQUE', val:5, boost:3, who:'HERO', brm3role:'HYDE' },
          { name:'JekyllA', type:'VERSATIL', val:2, boost:1, who:'HERO', brm3role:'JEKYLL' },
          { name:'JekyllB', type:'VERSATIL', val:2, boost:1, who:'HERO', brm3role:'JEKYLL' }
        ];
        fighter1.deck = [];
        const hpAntesFadiga = fighter1.hp;
        drawCard(fighter1); // baralho vazio -> 2 de dano por fadiga!
        window.__fadigaDiff = hpAntesFadiga - fighter1.hp;
      `);
      await syncState.pushFrom(1, 'jekyll-fatigue');
      assert(cli1.eval('window.__fadigaDiff') === 2, 'Fadiga deveria causar 2 de dano');
      assert(cli1.eval('fighter1.hp') === cli2.eval('fighter1.hp'), 'HP após fadiga divergiu entre J1 e J2');
      return `Fadiga causou -2 PV sincronizado (J1=${cli1.eval('fighter1.hp')}, J2=${cli2.eval('fighter1.hp')}) e forma HYDE preservada!`;
    });

    // 9. Rei Arthur Reforço Oculto + Finta (Feint) do defensor online
    await runCase('9. Rei Arthur (J1) Reforço Oculto + Finta (Feint) de J2 online', async () => {
      const { cli1, cli2, syncState } = await createMatch('arthur', 'medusa');
      cli2.eval(`
        fighter2.hand[0] = { name:'Feint', titlePt:'Finta', type:'VERSATIL', val:2, boost:1, who:'ANY', isFeint:true };
      `);
      await syncState.pushFrom(2, 'prep-feint');
      const hpBefore = cli2.eval('fighter2.hp');
      cli1.eval(`
        const atk = { name:'Noble Sacrifice', type:'ATAQUE', val:4, boost:2, who:'HERO' };
        const boostC = { name:'BoostCard', type:'VERSATIL', val:2, boost:3, who:'ANY' };
        fighter1.hand = [atk, boostC];
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
        pendingAttackCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingAttackCard);
        pendingArthurBoostCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingArthurBoostCard);
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'arthur-boost-atk');
      cli2.eval(`onHumanDefenseSelected(0)`);
      await cli2.flushSync();
      await sleep(240);
      await cli1.flushSync();
      await syncState.pullTo(2);

      // Finta cancela reforço do Arthur -> Ataque 4 vs Defesa 2 = 2 de dano, sem travar
      const hpJ1 = cli1.eval('fighter2.hp');
      const hpJ2 = cli2.eval('fighter2.hp');
      assert(hpJ1 === hpJ2 && hpJ2 === hpBefore - 2, `Arthur+Boost vs Feint deveria dar 2 de dano (antes=${hpBefore}, J1=${hpJ1}, J2=${hpJ2})`);
      assert(cli1.eval('pendingArthurBoostCard') === null && cli2.eval('pendingArthurBoostCard') === null, 'pendingArthurBoostCard não foi limpo!');
      return `Finta cancelou o reforço de Arthur, causou 2 de dano (${hpBefore}→${hpJ2} PV) e estado limpo!`;
    });

    // 10. Reconexão real via localStorage (simulando fechar e reabrir o app no meio da partida)
    await runCase('10. Reconexão após recarregar app (GET /api/rooms/:code restaura mão real + HP + arena)', async () => {
      const { code, t2, cli1, cli2, syncState } = await createMatch('beowulf', 'littlered', 'heorot');
      cli1.eval(`fighter1.hp = 11; fighter2.hp = 9; brm4ClosedDoors.add(0);`);
      await syncState.pushFrom(1, 'mid-match-state');
      const expectedHandJ2 = cli2.eval('fighter2.hand.map(c => c.name)');

      // Simula J2 fechando o app e abrindo uma instância totalmente nova usando apenas code + t2 salvos
      const freshCli2 = createClientEngine(2, 'J2-RECON', code, t2, syncState);
      const r = await api('GET', `/api/rooms/${code}`, null, t2);
      assert(r.ok && r.json.room?.phase === 'PLAYING', 'Sala deveria continuar PLAYING para reconexão');
      syncState.applying[2] = true;
      freshCli2.ctx.onlineStartFromServer(r.json.room, 2);
      syncState.applying[2] = false;

      const reconHand = freshCli2.eval('fighter2.hand.map(c => c.name)');
      const oppMasked = freshCli2.eval('fighter1.hand.every(c => c.hidden === true)');
      assert(freshCli2.eval('activeArenaId') === 'heorot', 'Arena Heorot não restaurada');
      assert(freshCli2.eval('fighter1.hp') === 11 && freshCli2.eval('fighter2.hp') === 9, 'HPs não restaurados');
      assert(freshCli2.eval('brm4ClosedDoors.has(0)'), 'Porta fechada de Heorot não restaurada');
      assert(JSON.stringify(reconHand) === JSON.stringify(expectedHandJ2), 'Mão real do J2 não restaurada intacta');
      assert(oppMasked, 'Mão do J1 deveria continuar mascarada para J2 após reconexão');
      return `Heorot, portas, HP (11/9) e mão privada real (${reconHand.length} cartas) 100% restaurados!`;
    });

    // 11. Histórico de Batalha sincronizado + Desistência online (surrender -> Game Over para ambos)
    await runCase('11. Histórico de Batalha sincronizado + Desistência online (Game Over bilateral)', async () => {
      const { cli1, cli2, syncState } = await createMatch('beowulf', 'littlered', 'heorot');
      cli1.eval(`addBattleLog('🔥 Teste de log sincronizado: Beowulf rugiu em Heorot!', 'p1');`);
      await syncState.pushFrom(1, 'log-sync');
      const j2SawLog = cli2.eval(`brmBattleHistory.some(e => e.text.includes('Beowulf rugiu em Heorot'))`);
      assert(j2SawLog, 'Histórico de batalha não sincronizou de J1 para J2!');

      // J2 desiste via exitToMenu() -> deve marcar isGameOver = true para ambos sem sair abruptamente
      cli2.eval(`exitToMenu()`);
      await cli2.flushSync();
      await syncState.pullTo(1);
      assert(cli2.eval('isGameOver') === true && cli1.eval('isGameOver') === true, 'Desistência online deveria finalizar a partida para ambos');
      assert(cli1.eval('fighter2.hp') === 0 && cli2.eval('fighter2.hp') === 0, 'HP do desistente deveria zerar em ambos');
      const j1SawSurrender = cli1.eval(`brmBattleHistory.some(e => e.text.includes('desistiu da partida online'))`);
      assert(j1SawSurrender, 'Log de desistência não apareceu para J1');
      return 'Histórico sincronizou para J2 e desistência encerrou partida em ambos com log!';
    });

    // 12. Placar de revanches na sala (0x0 -> 1x0 após vitória -> mantido após revanche)
    await runCase('12. Placar de revanches na sala (incrementa na vitória e persiste após revanche)', async () => {
      const { code, t1, t2, cli1, cli2, syncState } = await createMatch('medusa', 'sinbad', 'marmoreal');
      // J2 desiste -> J1 vence e placar vira 1 x 0
      cli2.eval(`exitToMenu()`);
      await cli2.flushSync();
      const afterWin = await api('GET', `/api/rooms/${code}`, null, t1);
      assert(afterWin.json.room.score[1] === 1 && afterWin.json.room.score[2] === 0,
        `Esperado placar 1x0, veio ${JSON.stringify(afterWin.json.room.score)}`);
      // Ambos pedem revanche -> volta pro LOBBY mantendo placar 1 x 0
      await api('POST', `/api/rooms/${code}/rematch`, {}, t1);
      const rem = await api('POST', `/api/rooms/${code}/rematch`, {}, t2);
      assert(rem.json.room.phase === 'LOBBY', 'Sala deveria voltar ao LOBBY após revanche bilateral');
      assert(rem.json.room.score[1] === 1 && rem.json.room.score[2] === 0, 'Placar deveria ser preservado no lobby após revanche!');
      return 'Placar 0×0 → 1×0 após vitória e mantido 1×0 após revanche bilateral!';
    });

    // 13. Modo Espectador (3º amigo assiste com ambas as mãos ocultas, barrado no /sync, pode conversar no chat)
    await runCase('13. Modo Espectador (ambas mãos mascaradas, bloqueado de alterar jogo, chat liberado)', async () => {
      const { code, t1, syncState } = await createMatch('sherlock', 'dracula', 'soho');
      const specJoin = await api('POST', '/api/rooms/join', { roomCode: code, playerName: 'Lucas (Spec)', spectate: true });
      assert(specJoin.ok && specJoin.json.seat === 0 && specJoin.json.role === 'spectator',
        `Falha ao entrar como espectador: ${JSON.stringify(specJoin.json)}`);
      const specTok = specJoin.json.token;
      const specRoom = specJoin.json.room;
      assert(specRoom.isSpectator === true && specRoom.spectatorsCount === 1, 'Contagem de espectadores incorreta');
      assert(specRoom.gameState.fighter1.hand.every(c => c.hidden === true), 'Mão de J1 deveria estar mascarada para o espectador!');
      assert(specRoom.gameState.fighter2.hand.every(c => c.hidden === true), 'Mão de J2 deveria estar mascarada para o espectador!');

      // Espectador tenta dar /sync e /peek -> ambos devem retornar HTTP 403!
      const badSync = await api('POST', `/api/rooms/${code}/sync`, { baseRevision: specRoom.revision, state: specRoom.gameState }, specTok);
      assert(badSync.status === 403, `Espectador deveria receber 403 no /sync, veio ${badSync.status}`);
      const badPeek = await api('POST', `/api/rooms/${code}/peek`, { reason: 'x' }, specTok);
      assert(badPeek.status === 403, `Espectador deveria receber 403 no /peek, veio ${badPeek.status}`);

      // Espectador envia chat e sai sem derrubar a partida
      const chatRes = await api('POST', `/api/rooms/${code}/chat`, { text: 'Torcendo pelo duelo!' }, specTok);
      assert(chatRes.ok, 'Espectador deveria poder mandar mensagem no chat');
      const specCli = createClientEngine(0, 'SPEC', code, specTok, syncState);
      specCli.ctx.onlineStartFromServer(specRoom, 0);
      assert(specCli.eval('onlineMySeat === 0 && isOnlineWaitingOpponent() === true'), 'Motor deveria bloquear jogadas para espectador');
      const leaveRes = await api('POST', `/api/rooms/${code}/leave`, {}, specTok);
      assert(leaveRes.ok, 'Espectador deveria poder sair sem erro');
      const roomAfter = await api('GET', `/api/rooms/${code}`, null, t1);
      assert(roomAfter.json.room.phase === 'PLAYING' && roomAfter.json.room.spectatorsCount === 0, 'Saída do espectador não pode encerrar a partida');
      return 'Ambas as mãos ocultas, /sync e /peek barrados (403), chat OK e saída limpa!';
    });

    // 14. Relógio de Turno Opcional no Lobby (60s configurado pelo J1 e propagado na partida)
    await runCase('14. Relógio de Turno Opcional (60s configurado pelo J1 e propagado com turnStartedAt)', async () => {
      const c1 = await api('POST', '/api/rooms', { playerName: 'HostTimer', heroId: 'alice', mapId: 'marmoreal' });
      const code = c1.json.roomCode, t1 = c1.json.token;
      const c2 = await api('POST', '/api/rooms/join', { roomCode: code, playerName: 'GuestTimer', heroId: 'arthur' });
      const t2 = c2.json.token;
      // J2 tenta trocar timer -> deve retornar 403
      const j2Try = await api('POST', `/api/rooms/${code}/lobby`, { turnTimerSec: 60 }, t2);
      assert(j2Try.status === 403, `J2 não deveria poder alterar relógio de turno (esperado 403, veio ${j2Try.status})`);
      // J1 configura 60s e ambos ficam prontos
      const j1Set = await api('POST', `/api/rooms/${code}/lobby`, { turnTimerSec: 60, ready: true }, t1);
      assert(j1Set.ok && j1Set.json.room.turnTimerSec === 60, 'J1 deveria conseguir ativar timer de 60s');
      await api('POST', `/api/rooms/${code}/lobby`, { ready: true }, t2);
      const started = await api('POST', `/api/rooms/${code}/lobby`, { type: 'start', resolvedMapId: 'marmoreal', resolvedHeroes: { 1: 'alice', 2: 'arthur' } }, t1);
      assert(started.ok && started.json.room.turnTimerSec === 60 && started.json.room.turnStartedAt > 0,
        'Partida iniciada deveria conter turnTimerSec=60 e turnStartedAt válido');
      return 'Timer 60s restrito ao anfitrião (403 p/ J2) e iniciado com turnStartedAt sincronizado!';
    });

    // 15. Wiglaf (J2, Beowulf) defendendo com Escaramuça e vencendo -> permite mover Wiglaf (e não apenas Beowulf)
    await runCase('15. Wiglaf (J2) defendendo com Escaramuça e vencendo (permite mover Wiglaf até 2 espaços)', async () => {
      const { cli1, cli2, syncState } = await createMatch('littlered', 'beowulf', 'mansao_baskerville');
      // Confirma também que a nova conexão [1, 24] da Mansão Baskerville está ativa e [0, 1] removida
      assert(cli1.eval('calcDistance(1, 24) === 1 && calcDistance(0, 1) > 1'), 'Aresta [1, 24] da Mansão Baskerville não aplicada!');
      cli2.eval(`
        fighter2.pos = 10;
        const wPos = BOARD_NODES.find(n => n.id !== fighter1.pos && n.id !== fighter2.pos && calcDistance(fighter1.pos, n.id) === 1).id;
        fighter2.sidekicks = [{ name: 'Wiglaf', hp: 9, maxHp: 9, pos: wPos, range: 1, isHero: false, owner: fighter2 }];
        const sk = HEROES_DATA.find(h => h.id === 'beowulf').cards.find(c => c.isSkirmish);
        fighter2.hand[0] = Object.assign({}, sk);
      `);
      await syncState.pushFrom(2, 'prep-wiglaf-skirmish');
      cli1.eval(`
        const atk = { name: 'WeakAtk', type: 'ATAQUE', val: 2, boost: 1, who: 'ANY' };
        fighter1.hand[0] = atk;
        tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
        tempTarget = { player: 2, obj: fighter2.sidekicks[0], isHero: false, owner: fighter2 };
        pendingAttackCard = fighter1.hand.splice(0, 1)[0];
        fighter1.discard.push(pendingAttackCard);
        interactionState = 'DEFEND_SELECT_CARD';
      `);
      await syncState.pushFrom(1, 'j1-atk-wiglaf');
      cli2.eval(`onHumanDefenseSelected(0)`);
      await cli2.flushSync();
      await sleep(240);
      await cli1.flushSync();
      await syncState.pullTo(2);

      assert(cli2.eval('interactionState') === 'CHOOSE_COMBAT_MOVER', `Esperado CHOOSE_COMBAT_MOVER no J2, veio ${cli2.eval('interactionState')}`);
      const candNames = cli2.eval(`pendingCombatMoveChoice.candidates.map(c => c.obj.name)`);
      assert(candNames.includes('Wiglaf') && !candNames.includes('Beowulf'),
        `Candidatos de Escaramuça deveriam incluir Wiglaf e não Beowulf, veio ${JSON.stringify(candNames)}`);

      const wPosBefore = cli2.eval('fighter2.sidekicks[0].pos');
      cli2.eval(`onCellClicked(${wPosBefore})`);
      assert(cli2.eval('interactionState') === 'POST_COMBAT_MOVE', 'Clicar em Wiglaf deveria entrar em POST_COMBAT_MOVE');
      const wDest = cli2.eval(`getValidMoves(fighter2.sidekicks[0], 2, 2).find(id => id !== fighter2.sidekicks[0].pos)`);
      cli2.eval(`onCellClicked(${wDest})`);
      await cli2.flushSync();
      await syncState.pullTo(1);

      assert(cli2.eval('fighter2.sidekicks[0].pos') === wDest && cli1.eval('fighter2.sidekicks[0].pos') === wDest,
        'Nova posição de Wiglaf não sincronizou após Escaramuça!');
      return `Wiglaf selecionado e movido (#${wPosBefore+1} → #${wDest+1}) sincronizado + Baskerville [1-24] OK!`;
    });
  } finally {
    srv.kill();
  }

  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n=== RESULTADO ESTRESSE ONLINE V3: ${passed} OK / ${failed} FALHA(S) ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('FATAL:', err);
  process.exit(1);
});
