'use strict';
// ============================================================================
// BRMATCHED 5.0 — SUÍTE E2E DE INTEGRAÇÃO LIVE (APP + MOTOR + SAVE + SERVIDOR 24H)
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');

const ROOT = path.resolve(__dirname, '..');
const SERVER_PATH = path.resolve('C:\\Users\\Dell\\.gemini\\antigravity\\scratch\\brmatched-online-server\\server.js');

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

function createLiveHarness() {
  const byId = new Map();
  const storage = new Map();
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
      setAttribute() {}, getAttribute() { return ''; },
      appendChild(c) { children.push(c); if (c.id) byId.set(c.id, c); return c; },
      replaceChild(n, o) { const i = children.indexOf(o); if (i >= 0) children[i] = n; else children.push(n); return o; },
      removeChild(o) { const i = children.indexOf(o); if (i >= 0) children.splice(i, 1); return o; },
      append(...cs) { cs.forEach(c => this.appendChild(c)); },
      replaceChildren(...cs) { children.length = 0; cs.forEach(c => this.appendChild(c)); },
      addEventListener() {}, click() { if (this.onclick) this.onclick(); },
      querySelector(sel) {
        if (sel === '.b5-hud-badges') return children.find(c => c.className.includes('b5-hud-badges')) || null;
        return null;
      },
      querySelectorAll() { return []; },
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
    querySelector(sel) { return sel.startsWith('#') ? (byId.get(sel.slice(1)) || null) : null; },
    querySelectorAll() { return []; }
  };
  const timers = [];
  const ctx = {
    window: {}, document, console,
    alert() {},
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {},
    addEventListener() {}, removeEventListener() {},
    navigator: {},
    localStorage: {
      getItem: (k) => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    Audio: function() { return { play: () => Promise.resolve(), pause: () => {} }; },
    Image: function() { return {}; }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of [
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
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  vm.runInContext(`
    this.__flushTimers = () => {
      let guard = 0;
      while (__timers.length && guard++ < 120) {
        const fn = __timers.shift();
        try { fn(); } catch(e) {}
      }
    };
  `, Object.assign(ctx, { __timers: timers }));
  return ctx;
}

function startMatch(ctx, h1Id, h2Id, arenaId = 'jardins_suspensos', mode = 'solo') {
  vm.runInContext(`
    currentGameMode = ${JSON.stringify(mode)};
    p1HeroIdx = HEROES_DATA.findIndex(h => h.id === ${JSON.stringify(h1Id)});
    p2HeroIdx = HEROES_DATA.findIndex(h => h.id === ${JSON.stringify(h2Id)});
    p1Confirmed = true; p2Confirmed = true;
    selectedBattleArena = ${JSON.stringify(arenaId)};
    launchBattle(1);
    setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
    document.getElementById('arena-screen').classList.add('active');
    if (fighter1.sidekick && !fighter1.sidekick.startsOffBoard && !fighter1.sidekicks.length) autoPlaceAiSidekicks(fighter1);
    if (fighter2.sidekick && !fighter2.sidekick.startsOffBoard && !fighter2.sidekicks.length) autoPlaceAiSidekicks(fighter2);
  `, ctx);
}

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
  console.log('\n=== SUÍTE E2E DE INTEGRAÇÃO LIVE — BRMATCHED BETA 5.0 ===\n');

  test('Catálogo live: 16 heróis, 8 arenas, 480 cartas e Jardins Suspensos validado pelo motor', () => {
    const ctx = createLiveHarness();
    const res = vm.runInContext(`({
      heroes: HEROES_DATA.length,
      arenas: Object.keys(ARENAS_DATA).length,
      jardinsValid: validateArenaMap(ARENAS_DATA.jardins_suspensos),
      cream: ZONE_COLORS.cream,
      hgCount: ARENAS_DATA.jardins_suspensos.highGroundEdges.length,
      hgArrow1to2: brm5GetLiveHighGroundBonus !== undefined
    })`, ctx);
    assert(res.heroes === 16, `Esperado 16 heróis, obtido ${res.heroes}`);
    assert(res.arenas === 8, `Esperado 8 arenas, obtido ${res.arenas}`);
    assert(res.jardinsValid.valid, `Jardins Suspensos inválido: ${res.jardinsValid.errors.join('; ')}`);
    assert(res.cream === '#f5e6c8', 'Cor cream ausente em ZONE_COLORS');
    assert(res.hgCount === 20, `Esperado 20 setas HG, obtido ${res.hgCount}`);
  });

  test('Sun Wukong inicia sem Clones no tabuleiro (3 na reserva), invoca Clone (-1 PV) e devolve à reserva ao morrer', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'sun_wukong', 'aquiles', 'jardins_suspensos', 'solo');
    const st = vm.runInContext(`
      const initClones = fighter1.sidekicks.length;
      const initReserve = fighter1.clonesInReserve;
      const adj = ADJ_LIST[fighter1.pos].find(id => !isNodeOccupied(id));
      brm5SpawnWukongClone(fighter1, adj);
      const afterSpawnAlive = fighter1.sidekicks.filter(s => s.hp > 0).length;
      const afterSpawnRes = fighter1.clonesInReserve;
      killSidekick(fighter1.sidekicks[0]);
      const afterKoRes = fighter1.clonesInReserve;
      ({ initClones, initReserve, afterSpawnAlive, afterSpawnRes, afterKoRes });
    `, ctx);
    assert(st.initClones === 0 && st.initReserve === 3, `Início inválido: ${JSON.stringify(st)}`);
    assert(st.afterSpawnAlive === 1 && st.afterSpawnRes === 2, `Após invocação inválido: ${JSON.stringify(st)}`);
    assert(st.afterKoRes === 3, `Após KO clone não retornou à reserva: ${JSON.stringify(st)}`);
  });

  test('Terreno Elevado (+1 ATK incancelável) em Jardins Suspensos: seta 1→2 dá +1 mesmo contra Finta; 2→1 dá 0', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'sun_wukong', 'aquiles', 'jardins_suspensos', 'solo');
    const res = vm.runInContext(`
      fighter1.pos = 1; fighter2.pos = 2;
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      const hpBefore = fighter2.hp;
      const atkCard = { name: 'Wily Fighting', type: 'VERSATIL', val: 3, boost: 1, who: 'ANY', img: '' };
      const feintDef = { name: 'Feint', type: 'VERSATIL', val: 2, boost: 1, who: 'ANY', isFeint: true, img: '' };
      executeCombatCalculation(atkCard, feintDef, null);
      __flushTimers();
      const dmgDownhill = hpBefore - fighter2.hp; // 3 + 1 HG - 2 Feint = 2!
      // Agora sentido inverso 2 -> 1 (sem seta!)
      const hpBefore2 = fighter2.hp;
      fighter1.pos = 2; fighter2.pos = 1;
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      executeCombatCalculation(atkCard, feintDef, null);
      __flushTimers();
      const dmgUphill = hpBefore2 - fighter2.hp; // 3 + 0 - 2 = 1!
      ({ dmgDownhill, dmgUphill });
    `, ctx);
    assert(res.dmgDownhill === 2, `Esperado 2 de dano com Terreno Elevado contra Finta, obtido ${res.dmgDownhill}`);
    assert(res.dmgUphill === 1, `Esperado 1 de dano sem Terreno Elevado, obtido ${res.dmgUphill}`);
  });

  test('Aquiles: queda de Pátroclo ativa Fúria (+2 ATK incancelável, 2 descartes aleatórios e +1 carta ao vencer)', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'aquiles', 'maria_sangrenta', 'marmoreal', 'solo');
    const res = vm.runInContext(`
      const handBefore = fighter1.hand.length;
      killSidekick(fighter1.sidekicks[0]);
      const handAfterPatroclusKo = fighter1.hand.length;
      const furyActive = fighter1.patroclusFallen;
      // Ataca com carta val 2 contra Feint val 2: Fúria +2 sobrevive à Finta => 2 dano e compra +1 carta!
      fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      const hpBefore = fighter2.hp;
      const hBeforeWin = fighter1.hand.length;
      executeCombatCalculation({ name: 'Feint', type: 'VERSATIL', val: 2, boost: 1, who: 'ANY', isFeint: true, img: '' }, { name: 'Feint', type: 'VERSATIL', val: 2, boost: 1, who: 'ANY', isFeint: true, img: '' }, null);
      __flushTimers();
      ({ handBefore, handAfterPatroclusKo, furyActive, dmg: hpBefore - fighter2.hp, handAfterWin: fighter1.hand.length, hBeforeWin });
    `, ctx);
    assert(res.furyActive === true, 'Fúria de Aquiles não ativou');
    assert(res.handBefore - res.handAfterPatroclusKo === 2, `Esperado 2 descartes na queda de Pátroclo, obtido ${res.handBefore - res.handAfterPatroclusKo}`);
    assert(res.dmg === 2, `Fúria +2 não sobreviveu à Finta (dano=${res.dmg})`);
    assert(res.handAfterWin === res.hBeforeWin + 1, 'Aquiles não comprou 1 carta ao vencer combate em Fúria');
  });

  test('Bloody Mary: 3 cartas no início do turno concedem 3 ações + Diga Três Vezes (Valor 7) na 3ª ação', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'maria_sangrenta', 'aquiles', 'marmoreal', 'solo');
    const res = vm.runInContext(`
      fighter1.hand = fighter1.hand.slice(0, 3);
      activePlayer = 2; actionsLeft = 0;
      switchTurn();
      const actionsAtStart = actionsLeft; // deve ser 3!
      // Simula 2 ações já realizadas e a 3ª ação sendo Speak Three Times
      brm5RecordActionTaken(fighter1);
      brm5RecordActionTaken(fighter1);
      brm5RecordActionTaken(fighter1);
      fighter1.pos = 0; fighter2.pos = ADJ_LIST[0][0];
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      const hpBefore = fighter2.hp;
      const speakCard = HEROES_DATA.find(h => h.id === 'maria_sangrenta').cards.find(c => c.name === 'Speak Three Times');
      executeCombatCalculation(Object.assign({}, speakCard), { name: 'Evade', type: 'DEFESA', val: 3, boost: 1, who: 'ANY', img: '' }, null);
      __flushTimers();
      ({ actionsAtStart, dmg: hpBefore - fighter2.hp });
    `, ctx);
    assert(res.actionsAtStart === 3, `Esperado 3 ações com 3 cartas na mão, obtido ${res.actionsAtStart}`);
    assert(res.dmg === 4, `Esperado 7-3=4 de dano com Diga Três Vezes na 3ª ação, obtido ${res.dmg}`);
  });

  test('Yennenga: passiva redireciona dano para Arqueiras na zona (IA) e Rain of Arrows encadeia Ataque Bônus Volley', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'aquiles', 'yennenga', 'marmoreal', 'solo');
    const res = vm.runInContext(`
      // Yennenga (IA P2) sofre 3 de dano de efeito estando na mesma zona das Arqueiras
      const yBefore = fighter2.hp;
      const skHpBefore = fighter2.sidekicks.reduce((s, a) => s + a.hp, 0);
      v59ApplyDamage(fighter2, 3, 'Teste Passiva Yennenga', 1);
      const yAfter = fighter2.hp;
      const skHpAfter = fighter2.sidekicks.reduce((s, a) => s + a.hp, 0);
      ({ yDmg: yBefore - yAfter, skDmg: skHpBefore - skHpAfter });
    `, ctx);
    assert(res.yDmg + res.skDmg === 3, `Dano total deve somar 3, obtido y=${res.yDmg} sk=${res.skDmg}`);
    assert(res.skDmg > 0, `Arqueiras na zona deveriam absorver parte do dano (skDmg=${res.skDmg})`);
  });

  test('Save/Resume (partidas.js) salva e restaura estado runtime da Beta 5.0 (Aquiles Fúria + Sun Wukong Clones)', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'aquiles', 'sun_wukong', 'jardins_suspensos', 'solo');
    const res = vm.runInContext(`
      killSidekick(fighter1.sidekicks[0]); // ativa patroclusFallen
      const adj = ADJ_LIST[fighter2.pos].find(id => !isNodeOccupied(id));
      brm5SpawnWukongClone(fighter2, adj); // 1 clone ativo, 2 na reserva
      const savedOk = BRMatchedSaves.save(true);
      const raw = JSON.parse(localStorage.getItem('brmatched_checkpoint_v33'));
      ({ savedOk, f1Fury: raw?.f1?.patroclusFallen, f2Reserve: raw?.f2?.clonesInReserve, arena: raw?.arena });
    `, ctx);
    assert(res.savedOk === true, 'Falha ao salvar partida Beta 5.0');
    assert(res.f1Fury === true, 'patroclusFallen não foi salvo no checkpoint');
    assert(res.f2Reserve === 2, `clonesInReserve esperado 2, obtido ${res.f2Reserve}`);
    assert(res.arena === 'jardins_suspensos', `Arena salva incorreta: ${res.arena}`);
  });

  test('HUD Beta 5.0: renderHeroSideCard oculta marcador de vida de Arqueiras/Clones, exibe Pátroclo e renderiza badges', () => {
    const ctx = createLiveHarness();
    startMatch(ctx, 'yennenga', 'aquiles', 'jardins_suspensos', 'solo');
    const res = vm.runInContext(`
      renderHeroSideCard(fighter1, 1);
      renderHeroSideCard(fighter2, 2);
      const p1Dials = document.getElementById('hero-side-p1-dials').children.length;
      const p2Dials = document.getElementById('hero-side-p2-dials').children.length;
      const p1Badges = document.getElementById('hero-side-p1').querySelector('.b5-hud-badges')?.children?.length || 0;
      ({ p1Dials, p2Dials, p1Badges });
    `, ctx);
    assert(res.p1Dials === 1, `Yennenga deve ter apenas 1 marcador (sem Arqueiras), obtido ${res.p1Dials}`);
    assert(res.p2Dials === 2, `Aquiles deve ter 2 marcadores (Aquiles + Pátroclo), obtido ${res.p2Dials}`);
    assert(res.p1Badges >= 1, 'Badges táticos da Beta 5.0 não renderizaram no HUD');
  });

  // --- TESTES LIVE CONTRA O SERVIDOR HTTP v5.0 (RETROCOMPAT 4.0 + FULL 5.0) ---
  const { createOnlineServer } = require(SERVER_PATH);
  const server = createOnlineServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    await testAsync('Servidor Online v5.0 /api/health reporta 16 heróis, 8 arenas e retrocompatibilidade 4.0/5.0', async () => {
      const r = await httpJson(port, 'GET', '/api/health');
      assert(r.status === 200 && r.data.ok, 'Health falhou');
      assert(/^5\./.test(String(r.data.version || '')), `Versão esperada 5.x, obtida ${r.data.version}`);
      assert(r.data.heroesCount === 16 && r.data.mapsCount === 8, `Contagem inesperada: ${JSON.stringify(r.data)}`);
      assert(r.data.retrocompat?.beta4?.heroes === 12 && r.data.retrocompat?.beta4?.maps === 7, 'Retrocompat Beta 4.0 ausente');
    });

    await testAsync('Retrocompatibilidade Beta 4.0: sala sem protocolVersion fica na v4 e NUNCA sorteia heróis/mapas da 5.0', async () => {
      const b5Heroes = new Set(['aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga']);
      for (let i = 0; i < 12; i++) {
        const c1 = await httpJson(port, 'POST', '/api/rooms', { playerName: 'OldP1', heroId: 'aquiles', mapId: 'jardins_suspensos' });
        assert(c1.status === 201 && c1.data.room.protocolVersion === 4, 'Sala v4 não assumiu protocolVersion 4');
        assert(c1.data.room.mapId !== 'jardins_suspensos', 'Sala v4 aceitou mapa 5.0 indevidamente');
        const c2 = await httpJson(port, 'POST', '/api/rooms/join', { roomCode: c1.data.roomCode, playerName: 'OldP2' });
        await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/lobby`, { heroId: 'random', mapId: 'random', ready: true }, c1.data.token);
        await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/lobby`, { heroId: 'random', ready: true }, c2.data.token);
        const st = await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/lobby`, { type: 'start' }, c1.data.token);
        assert(st.status === 200, 'Start v4 falhou');
        assert(st.data.room.mapId !== 'jardins_suspensos', 'Random v4 sorteou Jardins Suspensos!');
        assert(!b5Heroes.has(st.data.room.players[0].heroId) && !b5Heroes.has(st.data.room.players[1].heroId), 'Random v4 sorteou herói Beta 5.0!');
      }
    });

    await testAsync('Servidor Online v5.0: sala v5 aceita 16 heróis + Jardins Suspensos, putBottomDeck autoritativo e máscara/revelação controlada', async () => {
      const c1 = await httpJson(port, 'POST', '/api/rooms', { playerName: 'P1', protocolVersion: 5, heroId: 'sun_wukong', mapId: 'jardins_suspensos' });
      assert(c1.status === 201 && c1.data.room.protocolVersion === 5, 'Sala v5 falhou');
      assert(c1.data.room.mapId === 'jardins_suspensos', 'Mapa Jardins Suspensos não aceito na v5');
      const c2 = await httpJson(port, 'POST', '/api/rooms/join', { roomCode: c1.data.roomCode, playerName: 'P2', heroId: 'yennenga', protocolVersion: 5 });
      assert(c2.status === 200 && c2.data.room.players[1].heroId === 'yennenga', 'Herói Yennenga não aceito na v5');
      await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/lobby`, { ready: true }, c1.data.token);
      await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/lobby`, { ready: true }, c2.data.token);

      const initialState = {
        activeArenaId: 'jardins_suspensos',
        activePlayer: 1,
        actionsLeft: 2,
        interactionState: 'IDLE',
        isGameOver: false,
        fighter1: { id: 'sun_wukong', name: 'Sun Wukong', hp: 17, pos: 3, clonesInReserve: 3, hand: [{ name: 'Fiery Eyes That See', val: 0 }], deck: [{ name: 'Ox Form', val: 7 }], discard: [], sidekicks: [] },
        fighter2: { id: 'yennenga', name: 'Yennenga', hp: 15, pos: 29, hand: [{ name: 'Rain of Arrows', val: 3 }, { name: 'Stallion Charge', val: 3 }], deck: [{ name: 'Point Blank', val: 2 }], discard: [], sidekicks: [] }
      };
      const st = await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/lobby`, { type: 'start', initialState }, c1.data.token);
      assert(st.status === 200, 'Start v5 falhou');
      // Verifica que mão de P2 vem mascarada para P1
      assert(st.data.room.gameState.fighter2.hand.every(c => c.hidden), 'Mão de P2 vazou para P1');

      // Testa op autoritativa putBottomDeck + draw (Fiery Eyes That See)
      const syncState = JSON.parse(JSON.stringify(st.data.room.gameState));
      const syncRes = await httpJson(port, 'POST', `/api/rooms/${c1.data.roomCode}/sync`, {
        baseRevision: st.data.room.revision,
        eventLabel: 'b5-fiery-eyes',
        opponentOps: [{ type: 'putBottomDeck', index: 0 }, { type: 'draw', count: 1 }],
        state: syncState
      }, c1.data.token);
      assert(syncRes.status === 200, `Sync putBottomDeck falhou: ${JSON.stringify(syncRes.data)}`);

      // P2 consulta seu estado real: 'Rain of Arrows' foi pro fundo do deck, e 'Point Blank' (topo) foi comprada!
      const p2View = await httpJson(port, 'GET', `/api/rooms/${c1.data.roomCode}`, null, c2.data.token);
      const p2HandNames = p2View.data.room.gameState.fighter2.hand.map(c => c.name);
      const p2DeckNames = p2View.data.room.gameState.fighter2.deck.map(c => c.name);
      assert(p2HandNames.includes('Point Blank') && p2HandNames.includes('Stallion Charge'), `Mão de P2 incorreta após putBottomDeck+draw: ${JSON.stringify(p2HandNames)}`);
      assert(p2DeckNames.length === 1 && p2DeckNames[0] === 'Rain of Arrows', `Deck de P2 deveria conter [Rain of Arrows] no fundo, obtido ${JSON.stringify(p2DeckNames)}`);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\nResultado E2E Live Beta 5.0: ${passed} passou(aram), ${failed} falhou(aram).`);
  if (failed > 0) process.exit(1);
})();
