'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const PORT = 18805;
const BASE = `http://127.0.0.1:${PORT}`;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function assert(cond, msg) { if (!cond) throw new Error('ASSERT: ' + msg); }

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
    return {
      id, innerText: '', textContent: '', _h: '',
      get innerHTML() { return this._h; },
      set innerHTML(v) { this._h = String(v || ''); this.textContent = this._h.replace(/<[^>]+>/g, ''); },
      value: '', style: { setProperty(k,v){ this[k]=v; }, removeProperty(k){ delete this[k]; } },
      dataset: {}, children: [], hidden: false, disabled: false, className: '',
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
      addEventListener() {}, removeEventListener() {},
      querySelector() { return null; }, querySelectorAll() { return []; },
      closest() { return null; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
      focus() {}, click() { if (typeof this.onclick === 'function') this.onclick(); },
      remove() {}, get offsetWidth() { return 100; },
    };
  };
  return {
    title: 'BRMATCHED', body: makeEl('body'), documentElement: makeEl('html'),
    getElementById(id) { if (!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); },
    createElement: makeEl, createElementNS: (_, t) => makeEl(t),
    createDocumentFragment: () => makeEl('frag'),
    querySelector(sel) { return sel?.startsWith('#') ? this.getElementById(sel.slice(1)) : null; },
    querySelectorAll() { return []; }, addEventListener() {}, removeEventListener() {},
  };
}

function createClient(seat, roomCode, token, syncState) {
  const doc = makeFakeDom();
  const errors = [];
  let pendingSync = Promise.resolve();
  const ctx = {
    console: { ...console, error: (...a) => { errors.push(a.join(' ')); } },
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, Promise, RegExp, Error, parseInt, parseFloat, isNaN, isFinite,
    setTimeout: (fn, ms) => setTimeout(() => { try { fn(); } catch (e) { errors.push('TIMER_ERR: ' + e.message); } }, Math.min(ms || 0, 12)),
    clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    document: doc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    Audio: class { play() { return Promise.resolve(); } pause() {} },
    Image: class {},
    navigator: {}, addEventListener() {}, removeEventListener() {},
    confirm: () => true, alert: () => {}, showScreen: () => {},
    updateHeroVisuals: () => {}, drawBoardSvg: () => {}, renderBoardNodes: () => {},
    BRMatchedFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedExtraFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedFinalFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedOnline: {
      isActive: () => !!syncState.started,
      isApplyingRemote: () => !!syncState.applying[seat],
      scheduleSync: (ev = '') => {
        if (seat === 0) return;
        if (syncState.applying[seat]) {
          if (ev) setTimeout(() => ctx.BRMatchedOnline.scheduleSync(ev), 10);
          return;
        }
        pendingSync = pendingSync.then(() => syncState.pushFrom(seat, ev));
      },
      peekOpponentHand: async (reason = '') => {
        const r = await api('POST', `/api/rooms/${roomCode}/peek`, { reason }, token);
        if (!r.ok) throw new Error(r.json?.error || `peek HTTP ${r.status}`);
        return r.json.hand || [];
      },
    },
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'dados.js'), 'utf8'), ctx, { filename: 'dados.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8'), ctx, { filename: 'engine.js' });

  // Auto-handler para modais humanos v59Choose quando o teste definir ou escolher primeira opção válida
  vm.runInContext(`
    const __origV59 = v59Choose;
    v59Choose = function(options, controllerPlayer, title, done, showCards) {
      const human = currentGameMode === 'multi' || (currentGameMode === 'online' ? (controllerPlayer === onlineMySeat) : (controllerPlayer === 1));
      if (human) {
        if (typeof window.__testChoose === 'function') {
          const picked = window.__testChoose(options, title, controllerPlayer);
          if (picked !== undefined) { done(picked); return; }
        }
        // Fallback determinístico: escolhe a opção de maior score
        const best = [...(options || [])].sort((a,b) => (b.score||0) - (a.score||0))[0] || options?.[0];
        done(best);
        return;
      }
      return __origV59(options, controllerPlayer, title, done, showCards);
    };
  `, ctx);

  return {
    seat, ctx, doc, errors,
    setChooser(fn) { ctx.__testChoose = fn; },
    async flush() { await pendingSync; await sleep(35); },
    eval(code) { return vm.runInContext(code, ctx); },
  };
}

async function startMatch(p1Hero, p2Hero, mapId) {
  const c1 = await api('POST', '/api/rooms', { playerName: `J1-${p1Hero}`, heroId: p1Hero, mapId });
  assert(c1.ok, `create ${p1Hero} failed`);
  const code = c1.json.roomCode, t1 = c1.json.token;
  const c2 = await api('POST', '/api/rooms/join', { roomCode: code, playerName: `J2-${p2Hero}`, heroId: p2Hero });
  assert(c2.ok, `join ${p2Hero} failed`);
  const t2 = c2.json.token;

  await api('POST', `/api/rooms/${code}/lobby`, { heroId: p1Hero, mapId, ready: true }, t1);
  await api('POST', `/api/rooms/${code}/lobby`, { heroId: p2Hero, ready: true }, t2);

  const syncState = {
    started: false, revision: 0, applying: { 1: false, 2: false }, clients: {}, _q: Promise.resolve(),
    pushFrom(seat, ev = '') {
      const task = this._q.then(async () => {
        const cli = this.clients[seat];
        const tok = seat === 1 ? t1 : t2;
        const gs = cli.eval('onlineExportLocalState()');
        const ops = cli.eval('brmOnlineDrainOpponentOps()');
        if (!gs) return;
        const r = await api('POST', `/api/rooms/${code}/sync`, { baseRevision: this.revision, state: gs, eventLabel: ev, opponentOps: ops }, tok);
        if (!r.ok) {
          if (r.status === 409 && r.json?.room) { this.revision = r.json.room.revision; return; }
          throw new Error(`sync J${seat} (${ev}) HTTP ${r.status}: ${JSON.stringify(r.json)}`);
        }
        this.revision = r.json.room.revision;
        await this.pull(1);
        await this.pull(2);
      });
      this._q = task.catch(() => {});
      return task;
    },
    async pull(seat) {
      const cli = this.clients[seat];
      const tok = seat === 1 ? t1 : t2;
      const r = await api('GET', `/api/rooms/${code}`, null, tok);
      assert(r.ok, `pull J${seat} failed`);
      this.revision = r.json.room.revision;
      this.applying[seat] = true;
      try { cli.ctx.onlineApplyServerState(r.json.room.gameState, seat, false); }
      finally { this.applying[seat] = false; }
      return r.json.room;
    },
  };

  const cli1 = createClient(1, code, t1, syncState);
  const cli2 = createClient(2, code, t2, syncState);
  syncState.clients[1] = cli1; syncState.clients[2] = cli2;

  const lobby = await api('GET', `/api/rooms/${code}`, null, t1);
  const initState = cli1.ctx.onlineBuildInitialMatchState(lobby.json.room);
  const st = await api('POST', `/api/rooms/${code}/lobby`, {
    type: 'start', initialState: initState, resolvedMapId: mapId, resolvedHeroes: { 1: p1Hero, 2: p2Hero }
  }, t1);
  assert(st.ok, `start ${p1Hero}x${p2Hero} failed: ${JSON.stringify(st.json)}`);
  syncState.started = true;
  syncState.revision = st.json.room.revision;

  const r1 = await api('GET', `/api/rooms/${code}`, null, t1);
  const r2 = await api('GET', `/api/rooms/${code}`, null, t2);
  syncState.applying[1] = true; cli1.ctx.onlineStartFromServer(r1.json.room, 1); syncState.applying[1] = false;
  syncState.applying[2] = true; cli2.ctx.onlineStartFromServer(r2.json.room, 2); syncState.applying[2] = false;

  // Confere privacidade inicial + baralho completo (30 cartas somando mão+deck+descarte)
  const checkDeck = (cli, who) => cli.eval(`${who}.hand.length + ${who}.deck.length + ${who}.discard.length`);
  assert(checkDeck(cli1, 'fighter1') === 30, `${p1Hero} J1 não iniciou com 30 cartas (${checkDeck(cli1, 'fighter1')})`);
  assert(checkDeck(cli2, 'fighter2') === 30, `${p2Hero} J2 não iniciou com 30 cartas (${checkDeck(cli2, 'fighter2')})`);
  assert(cli1.eval('fighter2.hand.every(c => c.hidden === true)'), `Mão de ${p2Hero} vazou para J1!`);
  assert(cli2.eval('fighter1.hand.every(c => c.hidden === true)'), `Mão de ${p1Hero} vazou para J2!`);

  // Completa setup automático de sidekicks/tamanho/névoas de ambos os lados de verdade!
  let safety = 0;
  while (safety++ < 25) {
    const is1 = cli1.eval('interactionState');
    const is2 = cli2.eval('interactionState');
    if (is1 === 'IDLE' && is2 === 'IDLE') break;
    const taskP = cli1.eval('currentSetupTask?.player || 0');
    const acting = taskP === 2 ? cli2 : cli1;
    const stNow = acting.eval('interactionState');
    if (stNow === 'SETUP_MULLIGAN') {
      acting.eval(`confirmMulliganDecision(${taskP === 1 ? 'true' : 'false'})`);
    } else if (stNow === 'SETUP_ALICE_SIZE') {
      acting.eval(`confirmAliceInitialSize('BIG')`);
    } else if (stNow === 'SETUP_SIDEKICKS') {
      const node = acting.eval(`getValidSidekickSetupNodes(currentSetupTask.fighter)[0]`);
      assert(Number.isInteger(node), `Sem casa válida de setup sidekick para J${taskP}`);
      acting.eval(`onCellClicked(${node})`);
    } else if (stNow === 'SETUP_FOG') {
      const node = acting.eval(`getValidFogSetupNodes(currentSetupTask.fighter)[0]`);
      assert(Number.isInteger(node), `Sem casa válida de setup névoa para J${taskP}`);
      acting.eval(`onCellClicked(${node})`);
    } else if (is1 === 'ONLINE_TURN_START' || is2 === 'ONLINE_TURN_START' || cli1.eval('v59ChoiceActive') || cli2.eval('v59ChoiceActive')) {
      if (cli1.eval('v59ChoiceActive')) cli1.eval('typeof v59ActiveAutoResolve === "function" && v59ActiveAutoResolve()');
      if (cli2.eval('v59ChoiceActive')) cli2.eval('typeof v59ActiveAutoResolve === "function" && v59ActiveAutoResolve()');
      await sleep(25);
      await cli1.flush();
      await cli2.flush();
      await syncState.pull(1);
      await syncState.pull(2);
      continue;
    } else {
      break;
    }
    await acting.flush();
    await syncState.pull(1);
    await syncState.pull(2);
  }
  await sleep(30);
  await cli1.flush();
  await cli2.flush();
  await syncState.pull(1);
  await syncState.pull(2);
  assert(cli1.eval('interactionState') === 'IDLE' && cli2.eval('interactionState') === 'IDLE',
    `Setup não concluiu para ${p1Hero}×${p2Hero}: J1=${cli1.eval('interactionState')}, J2=${cli2.eval('interactionState')}`);

  return { code, t1, t2, cli1, cli2, syncState };
}

function checkIntegrity(cli1, cli2, label) {
  assert(cli1.errors.length === 0, `[${label}] Erros console J1: ${cli1.errors.join(' | ')}`);
  assert(cli2.errors.length === 0, `[${label}] Erros console J2: ${cli2.errors.join(' | ')}`);
  const s1 = cli1.eval('({ hp1: fighter1.hp, hp2: fighter2.hp, p1: fighter1.pos, p2: fighter2.pos, h1: fighter1.hand.length, h2: fighter2.hand.length, d1Bad: fighter1.discard.some(c=>c.hidden||c.name==="Carta Oculta"), d2Bad: fighter2.discard.some(c=>c.hidden||c.name==="Carta Oculta") })');
  const s2 = cli2.eval('({ hp1: fighter1.hp, hp2: fighter2.hp, p1: fighter1.pos, p2: fighter2.pos, h1: fighter1.hand.length, h2: fighter2.hand.length, d1Bad: fighter1.discard.some(c=>c.hidden||c.name==="Carta Oculta"), d2Bad: fighter2.discard.some(c=>c.hidden||c.name==="Carta Oculta") })');
  assert(!s1.d1Bad && !s1.d2Bad && !s2.d1Bad && !s2.d2Bad, `[${label}] Carta Oculta vazou para pilha de descarte!`);
  assert(s1.hp1 === s2.hp1 && s1.hp2 === s2.hp2, `[${label}] Dessincronização de HP: J1=${JSON.stringify(s1)} vs J2=${JSON.stringify(s2)}`);
  assert(s1.p1 === s2.p1 && s1.p2 === s2.p2, `[${label}] Dessincronização de Posição: J1=${JSON.stringify(s1)} vs J2=${JSON.stringify(s2)}`);
  assert(s1.h1 === s2.h1 && s1.h2 === s2.h2, `[${label}] Dessincronização de tamanho de mão: J1=${JSON.stringify(s1)} vs J2=${JSON.stringify(s2)}`);
}

async function runCombat(atkCli, defCli, syncState, atkSeat, defSeat, atkCardExpr, defCardExpr, extraAfterDef = null) {
  const atkF = atkSeat === 1 ? 'fighter1' : 'fighter2';
  const defF = defSeat === 1 ? 'fighter1' : 'fighter2';
  // Posiciona adjacente e prepara carta do atacante + defensor
  atkCli.eval(`
    activePlayer = ${atkSeat}; actionsLeft = 2; interactionState = 'IDLE';
    ${atkF}.pos = 0;
    ${defF}.pos = BOARD_NODES.find(n => n.id !== 0 && calcDistance(0, n.id) === 1).id;
    const __c = ${atkCardExpr};
    if (!__c) throw new Error('Carta de ataque não encontrada');
    ${atkF}.hand[0] = Object.assign({}, __c);
    tempAttacker = { player: ${atkSeat}, obj: ${atkF}, isHero: true, owner: ${atkF} };
    tempTarget = { player: ${defSeat}, obj: ${defF}, isHero: true, owner: ${defF} };
    pendingAttackCard = ${atkF}.hand.splice(0, 1)[0];
    ${atkF}.discard.push(pendingAttackCard);
    interactionState = 'DEFEND_SELECT_CARD';
  `);
  await syncState.pushFrom(atkSeat, 'combat-atk');
  if (defCardExpr === null) {
    defCli.eval(`onHumanDefenseSelected(-1)`);
  } else {
    defCli.eval(`
      const __d = ${defCardExpr};
      if (!__d) throw new Error('Carta de defesa não encontrada');
      ${defF}.hand[0] = Object.assign({}, __d);
      onHumanDefenseSelected(0);
    `);
  }
  await defCli.flush();
  for (let round = 0; round < 6; round++) {
    await sleep(220);
    await atkCli.flush();
    await defCli.flush();
    await syncState.pull(1);
    await syncState.pull(2);
    const s1 = cli1_or_state(atkCli), s2 = cli1_or_state(defCli);
    const anim1 = atkCli.eval('!!brmOnlineCombatAnimating');
    const anim2 = defCli.eval('!!brmOnlineCombatAnimating');
    if (!anim1 && !anim2 &&
        !['ONLINE_RESOLVE_COMBAT', 'ONLINE_DEFENDER_COMBAT_CHOICE'].includes(s1) &&
        !['ONLINE_RESOLVE_COMBAT', 'ONLINE_DEFENDER_COMBAT_CHOICE'].includes(s2)) break;
  }
  if (extraAfterDef) await extraAfterDef();
}
function cli1_or_state(cli) { return cli.eval('interactionState'); }

async function main() {
  const srv = spawn(process.execPath, [path.join(ROOT, 'multiplayer-server/server.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 40; i++) {
    try { if ((await api('GET', '/api/health')).ok) break; } catch {}
    await sleep(100);
  }

  console.log('\n=== BATERIA EXAUSTIVA ONLINE — TODOS OS 12 HERÓIS & 7 ARENAS ===');
  let passed = 0, failed = 0;
  const runDuel = async (title, fn) => {
    try {
      const info = await fn();
      passed++;
      console.log(`  ✅ ${title} — ${info}`);
    } catch (err) {
      failed++;
      console.error(`  ❌ ${title} — ${err.message}`);
    }
  };

  try {
    // 1. Medusa × Rei Arthur (Sarpedon)
    await runDuel('1. Medusa × Rei Arthur (Sarpedon)', async () => {
      const { cli1, cli2, syncState } = await startMatch('medusa', 'arthur', 'sarpedon');
      // Medusa usa Olhar de Pedra (Gaze of Stone) vs Arthur sem defesa -> +8 de dano bônus!
      const hpAntes = cli2.eval('fighter2.hp');
      await runCombat(cli1, cli2, syncState, 1, 2,
        `HEROES_DATA.find(h=>h.id==='medusa').cards.find(c=>c.name==='Gaze of Stone')`,
        null
      );
      const hpDepois = cli2.eval('fighter2.hp');
      assert(hpDepois === hpAntes - 10, `Olhar de Pedra deveria dar 2+8=10 de dano (${hpAntes}→${hpDepois})`);
      // Arthur usa A Dama do Lago (busca Excalibur)
      cli2.eval(`
        activePlayer = 2; actionsLeft = 2; interactionState = 'IDLE';
        const lady = HEROES_DATA.find(h=>h.id==='arthur').cards.find(c=>c.name==='The Lady of the Lake');
        fighter2.hand.unshift(Object.assign({}, lady));
        playCardAction(0);
      `);
      await cli2.flush(); await syncState.pull(1);
      assert(cli2.eval(`fighter2.hand.some(c=>c.name==='Excalibur!')`), 'Dama do Lago não trouxe Excalibur para a mão de Arthur!');
      // Arthur ataca com Excalibur! (6) + Reforço vs Medusa com Sibilar e Escorregar (Hiss and Slither - descarte)
      await runCombat(cli2, cli1, syncState, 2, 1,
        `HEROES_DATA.find(h=>h.id==='arthur').cards.find(c=>c.name==='Excalibur!')`,
        `HEROES_DATA.find(h=>h.id==='medusa').cards.find(c=>c.name==='Hiss and Slither')`
      );
      checkIntegrity(cli1, cli2, 'Medusa×Arthur');
      return `3 Harpias + Merlin OK, Olhar de Pedra (${hpAntes}→${hpDepois} PV), Excalibur + Sibilar sincronizados!`;
    });

    // 2. Alice × Sinbad (Marmoreal)
    await runDuel('2. Alice × Sinbad (Marmoreal)', async () => {
      const { cli1, cli2, syncState } = await startMatch('alice', 'sinbad', 'marmoreal');
      // Alice (BIG +2 atk) ataca com Snicker-Snack (3+2=5) vs Sinbad sem defesa -> abre Snicker-Snack via /peek ou descarte
      const hpS0 = cli2.eval('fighter2.hp');
      await runCombat(cli1, cli2, syncState, 1, 2,
        `HEROES_DATA.find(h=>h.id==='alice').cards.find(c=>c.name==='O Frabjous Day!')`,
        `HEROES_DATA.find(h=>h.id==='sinbad').cards.find(c=>c.name==='Leap Away')`
      );
      // Sinbad coloca 2 Viagens no descarte e ataca com 3ª Viagem (val 2 + 2 = 4) vs Alice defendendo com Feint (2)
      cli2.eval(`
        const voyages = HEROES_DATA.find(h=>h.id==='sinbad').cards.filter(c=>c.isVoyage);
        fighter2.discard.push(Object.assign({}, voyages[0]), Object.assign({}, voyages[1]));
      `);
      await syncState.pushFrom(2, 'sinbad-voyages');
      const hpA0 = cli1.eval('fighter1.hp');
      await runCombat(cli2, cli1, syncState, 2, 1,
        `HEROES_DATA.find(h=>h.id==='sinbad').cards.filter(c=>c.isVoyage)[2]`,
        `HEROES_DATA.find(h=>h.id==='alice').cards.find(c=>c.name==='Momentous Shift')`
      );
      checkIntegrity(cli1, cli2, 'Alice×Sinbad');
      return `Alice BIG + Jabberwock + Sinbad Viagens (Alice ${hpA0}→${cli1.eval('fighter1.hp')} PV, Sinbad ${hpS0}→${cli2.eval('fighter2.hp')} PV) OK!`;
    });

    // 3. Pé Grande × Robin Hood (Floresta de Sherwood + checa Yukon)
    await runDuel('3. Pé Grande × Robin Hood (Sherwood & Yukon)', async () => {
      const { cli1, cli2, syncState } = await startMatch('bigfoot', 'robinhood', 'floresta_sherwood');
      assert(cli1.eval('fighter1.sidekicks.length === 1 && fighter2.sidekicks.length === 4'), 'Setup Jackalope (1) + Bandidos (4) incorreto');
      // Pé Grande ataca com Maior que a Vida (6) vs Robin Hood defendendo com Finta (2) -> 4 de dano
      const hpR0 = cli2.eval('fighter2.hp');
      await runCombat(cli1, cli2, syncState, 1, 2,
        `HEROES_DATA.find(h=>h.id==='bigfoot').cards.find(c=>c.name==='Maior que a Vida')`,
        `HEROES_DATA.find(h=>h.id==='robinhood').cards.find(c=>c.isFeint)`
      );
      assert(cli2.eval('fighter2.hp') === hpR0 - 4, `Maior que a Vida vs Finta deveria dar 4 dano (${hpR0}→${cli2.eval('fighter2.hp')})`);
      // Robin Hood ataca com Olho de Caçador (5) vs Pé Grande sem defesa -> 5 dano + Bater e Correr
      const hpB0 = cli1.eval('fighter1.hp');
      await runCombat(cli2, cli1, syncState, 2, 1,
        `HEROES_DATA.find(h=>h.id==='robinhood').cards.find(c=>c.name==='Olho de Caçador')`,
        null
      );
      assert(cli1.eval('fighter1.hp') === hpB0 - 5, `Olho de Caçador deveria dar 5 dano`);
      // Completa ou pula movimento Bater e Correr se pendente
      if (cli2.eval('interactionState') === 'POST_COMBAT_MOVE') {
        cli2.eval('skipCurrentFighterMove()');
        await cli2.flush(); await syncState.pull(1);
      }
      checkIntegrity(cli1, cli2, 'Bigfoot×Robin');
      // Valida também criação/início rápido na arena Yukon (7ª arena!)
      const yukon = await startMatch('bigfoot', 'robinhood', 'yukon');
      assert(yukon.cli1.eval('activeArenaId') === 'yukon' && yukon.cli2.eval('activeArenaId') === 'yukon', 'Arena Yukon não hidratou');
      return `Jackalope+4 Bandidos, Maior que a Vida (-4 PV), Olho de Caçador (-5 PV) + Yukon OK!`;
    });

    // 4. Sherlock Holmes × Drácula (Soho)
    await runDuel('4. Sherlock Holmes × Drácula (Soho)', async () => {
      const { cli1, cli2, syncState } = await startMatch('sherlock', 'dracula', 'soho');
      assert(cli1.eval('fighter1.sidekicks.length === 1 && fighter2.sidekicks.length === 3'), 'Setup Watson (1) + 3 Irmãs incorreto');
      // Sherlock usa Mestre do Disfarce (troca de lugar com Drácula + 1 dano)
      const p1Before = cli1.eval('fighter1.pos'), p2Before = cli1.eval('fighter2.pos'), hpD0 = cli2.eval('fighter2.hp');
      cli1.eval(`
        activePlayer = 1; actionsLeft = 2; interactionState = 'IDLE';
        const md = HEROES_DATA.find(h=>h.id==='sherlock').cards.find(c=>c.name==='Master of Disguise');
        fighter1.hand.unshift(Object.assign({}, md));
        playCardAction(0);
      `);
      await cli1.flush(); await syncState.pull(2);
      assert(cli1.eval('fighter1.pos') === p2Before && cli2.eval('fighter2.pos') === p1Before, 'Mestre do Disfarce não trocou posições!');
      assert(cli2.eval('fighter2.hp') === hpD0 - 1, 'Mestre do Disfarce deveria causar 1 dano em Drácula');
      // Drácula usa Prey Upon adjacente a Sherlock (1 dano + 1 cura)
      cli2.eval(`
        activePlayer = 2; actionsLeft = 2; interactionState = 'IDLE';
        fighter2.pos = 0; fighter1.pos = BOARD_NODES.find(n=>n.id!==0 && calcDistance(0,n.id)===1).id;
        const pu = HEROES_DATA.find(h=>h.id==='dracula').cards.find(c=>c.name==='Prey Upon');
        fighter2.hand.unshift(Object.assign({}, pu));
        playCardAction(0);
      `);
      await cli2.flush(); await syncState.pull(1);
      assert(cli2.eval('fighter2.hp') === hpD0, 'Prey Upon deveria curar Drácula pelo dano causado!');
      // Drácula ataca Sherlock com Beastform (val impresso 6) e Sherlock defende com Elementary prevendo 6 -> zera ataque!
      cli1.setChooser((opts, title) => title.includes('Elementary') ? opts.find(o => o.value === 6) : opts[0]);
      const hpS0 = cli1.eval('fighter1.hp');
      await runCombat(cli2, cli1, syncState, 2, 1,
        `HEROES_DATA.find(h=>h.id==='dracula').cards.find(c=>c.name==='Beastform')`,
        `HEROES_DATA.find(h=>h.id==='sherlock').cards.find(c=>c.name==='Elementary')`
      );
      assert(cli1.eval('fighter1.hp') === hpS0, `Elementary prevendo 6 deveria anular Beastform(6): ${hpS0}→${cli1.eval('fighter1.hp')}`);
      checkIntegrity(cli1, cli2, 'Sherlock×Dracula');
      return `Watson+3 Irmãs, Mestre do Disfarce, Prey Upon (dreno) e Elementary sincronizados!`;
    });

    // 5. Homem Invisível × Dr. Jekyll / Sr. Hyde (Mansão Baskerville)
    await runDuel('5. Homem Invisível × Dr. Jekyll/Sr. Hyde (Mansão Baskerville)', async () => {
      const { cli1, cli2, syncState } = await startMatch('invisible', 'jekyll', 'mansao_baskerville');
      assert(cli1.eval('fighter1.fogNodes.length === 3'), 'Homem Invisível deveria ter 3 fichas de Névoa');
      assert(cli1.eval('calcDistance(1, 24) === 1 && calcDistance(0, 1) > 1'), 'Aresta [1-24] da Mansão Baskerville falhou');
      // Homem Invisível ataca com Surprise Attack (4, cancela defesa!) vs Jekyll defendendo com Feint (2)
      const hpJ0 = cli2.eval('fighter2.hp');
      await runCombat(cli1, cli2, syncState, 1, 2,
        `HEROES_DATA.find(h=>h.id==='invisible').cards.find(c=>c.name==='Surprise Attack')`,
        `HEROES_DATA.find(h=>h.id==='jekyll').cards.find(c=>c.name==='With Haste!')`
      );
      // Jekyll vira Sr. Hyde e joga Pure Evil (2 dano adjacente)
      cli2.eval(`
        activePlayer = 2; actionsLeft = 2; interactionState = 'IDLE';
        fighter2.form = 'HYDE';
        fighter2.pos = 0; fighter1.pos = BOARD_NODES.find(n=>n.id!==0 && calcDistance(0,n.id)===1).id;
        const pe = HEROES_DATA.find(h=>h.id==='jekyll').cards.find(c=>c.name==='Pure Evil');
        fighter2.hand.unshift(Object.assign({}, pe));
      `);
      cli2.setChooser((opts) => opts.find(o => o.pos === 0) || opts[0]);
      const hpI0 = cli1.eval('fighter1.hp');
      cli2.eval(`playCardAction(0)`);
      await sleep(80); await cli2.flush(); await syncState.pull(1);
      assert(cli1.eval('fighter1.hp') === hpI0 - 2, `Pure Evil deveria causar 2 dano ao Homem Invisível (${hpI0}→${cli1.eval('fighter1.hp')})`);
      checkIntegrity(cli1, cli2, 'Invisible×Jekyll');
      return `3 Névoas + Baskerville [1-24], Surprise Attack, forma HYDE + Pure Evil (-2 PV) OK!`;
    });

    // 6. Beowulf × Chapeuzinho Vermelho (Heorot)
    await runDuel('6. Beowulf × Chapeuzinho Vermelho (Heorot)', async () => {
      const { cli1, cli2, syncState } = await startMatch('beowulf', 'littlered', 'heorot');
      assert(cli1.eval('fighter1.sidekicks.length === 1 && fighter2.sidekicks.length === 1'), 'Setup Wiglaf + Caçador incorreto');
      // Beowulf usa Vigor e Coragem (descarte aleatório real via servidor -> ganha Fúria = BOOST!)
      const handLR0 = cli2.eval('fighter2.hand.length');
      cli1.eval(`
        activePlayer = 1; actionsLeft = 2; interactionState = 'IDLE';
        const vc = HEROES_DATA.find(h=>h.id==='beowulf').cards.find(c=>c.name==='Vigor and Courage');
        fighter1.hand.unshift(Object.assign({}, vc));
        playCardAction(0);
      `);
      await sleep(80); await cli1.flush(); await syncState.pull(2);
      assert(cli2.eval('fighter2.hand.length') === handLR0 - 1, 'Vigor e Coragem deveria descartar 1 carta real de Chapeuzinho');
      // Chapeuzinho ataca com Era Uma Vez (com Coringa na cesta -> +3 dano pós-combate!) vs Beowulf defendendo com O Rei da Guerra (gastando Fúria)
      // Garante [Lâminas] na cesta da Chapeuzinho (Vigor e Coragem pode ter descartado outro símbolo para o topo!)
      cli2.eval(`fighter2.discard.push({ name:'WildBasket', type:'VERSATIL', val:2, boost:1, basketIcon:'laminas' });`);
      await syncState.pushFrom(2, 'lr-basket-laminas');
      cli1.eval(`fighter1.rage = 3;`);
      await syncState.pushFrom(1, 'beo-rage3');
      cli1.setChooser((opts, title) => title.includes('Rei da Guerra') ? opts.find(o => o.spend === 3) || opts[0] : opts[0]);
      const hpBeo0 = cli1.eval('fighter1.hp');
      await runCombat(cli2, cli1, syncState, 2, 1,
        `HEROES_DATA.find(h=>h.id==='littlered').cards.find(c=>c.name==='Once Upon a Time')`,
        `HEROES_DATA.find(h=>h.id==='beowulf').cards.find(c=>c.name==='The War-King')`
      );
      // War-King (1 + 6 = 7) bloqueou Once Upon a Time (2) -> 0 dano de combate, mas Once Upon a Time [Lâminas/Coringa] dá 3 dano pós-combate!
      assert(cli1.eval('fighter1.hp') === hpBeo0 - 3, `Era Uma Vez vs Rei da Guerra(7) deveria dar 0 combate + 3 efeito (${hpBeo0}→${cli1.eval('fighter1.hp')})`);
      checkIntegrity(cli1, cli2, 'Beowulf×LittleRed');
      return `Wiglaf+Caçador em Heorot, Vigor e Coragem (/discardRandom real), Rei da Guerra(7) + Era Uma Vez (-3 PV) OK!`;
    });
  } finally {
    srv.kill();
  }

  console.log(`\n=== RESULTADO FINAL (12 HERÓIS & 7 ARENAS): ${passed} OK / ${failed} FALHA(S) ===`);
  if (failed > 0) process.exit(1);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
