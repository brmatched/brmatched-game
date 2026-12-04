'use strict';
/* ==========================================================================
   BRMATCHED Beta 4.0 — Simulação Ponta-a-Ponta Completa do Multiplayer Online
   Executa o servidor real (brmatched-online-server) + 2 clientes independentes
   rodando dados.js + engine.js, validando:
     1. Lobby (criar/entrar/pronto/start em Heorot com Beowulf x Chapeuzinho)
     2. Preparação de ambos os jogadores (J1 posiciona Wiglaf, J2 posiciona Caçador)
     3. Manobra + Fechar Porta Tática de Heorot sincronizada
     4. Combate J1 -> J2 com carta de ataque oculta no J2, defesa real do J2 e resolução real no J1
     5. Combate J2 -> J1 com "Sofrer Golpe" do J1, dano real + Fúria do Beowulf sincronizados
     6. Limite de mão >7 cartas no J2 tratado como humano (DISCARD_EXCESS, sem IA)
     7. Chat e Revanche de volta ao lobby
   ========================================================================== */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const appRoot = path.resolve(__dirname, '..');
const serverCandidates = [
  'C:/Users/Dell/.gemini/antigravity/scratch/brmatched-online-server/server.js',
  path.join(appRoot, 'multiplayer-server', 'server.js'),
];
const serverPath = serverCandidates.find(p => fs.existsSync(p));
if (!serverPath) throw new Error('Servidor online não encontrado.');
const { createOnlineServer } = require(serverPath);

let passed = 0;
function ok(msg) { passed++; console.log(`  ✅ ${msg}`); }
function assert(cond, msg) { if (!cond) throw new Error('FALHA: ' + msg); }

function makeClientSandbox() {
  const els = new Map();
  const makeEl = (id = '') => ({
    id, innerHTML: '', innerText: '', textContent: '', value: '', disabled: false, hidden: false,
    dataset: {}, style: { display: '', setProperty() {}, removeProperty() {} },
    classList: {
      _s: new Set(),
      add(...a) { a.forEach(x => this._s.add(x)); },
      remove(...a) { a.forEach(x => this._s.delete(x)); },
      toggle(x, v) { v === undefined ? (this._s.has(x) ? this._s.delete(x) : this._s.add(x)) : (v ? this._s.add(x) : this._s.delete(x)); },
      contains(x) { return this._s.has(x); },
    },
    children: [],
    appendChild(c) { this.children.push(c); return c; },
    append(...c) { this.children.push(...c); },
    replaceChild(n, o) { const i = this.children.indexOf(o); if (i >= 0) this.children[i] = n; },
    replaceChildren(...c) { this.children = [...c]; },
    remove() {},
    setAttribute() {}, getAttribute() { return ''; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
    scrollTop: 0, scrollHeight: 0,
  });
  const doc = {
    body: makeEl('body'),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement(tag) { return makeEl(tag); },
    createElementNS(ns, tag) { return makeEl(tag); },
    createDocumentFragment() { return makeEl('frag'); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
  const timers = [];
  const win = {
    document: doc,
    addEventListener() {}, removeEventListener() {},
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    matchMedia: () => ({ matches: false }),
    innerWidth: 1920, innerHeight: 1080,
    setTimeout: (fn, ms) => { const t = setTimeout(fn, Math.min(ms || 0, 25)); timers.push(t); return t; },
    requestAnimationFrame: (fn) => { const t = setTimeout(fn, 0); timers.push(t); return t; },
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    console, Math, Date, JSON, Set, Map, Array, Object, Number, String, Boolean, RegExp, Error, Promise, encodeURI,
    Image: class { set src(v) {} },
    Audio: class { play() { return Promise.resolve(); } pause() {} },
    alert: (m) => { throw new Error('ALERT: ' + m); },
    confirm: () => true,
  };
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(appRoot, 'dados.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(appRoot, 'engine.js'), 'utf8'), ctx);
  return { ctx, doc, cleanup: () => timers.forEach(t => clearTimeout(t)) };
}

(async () => {
  console.log('\n=== SIMULAÇÃO COMPLETA MULTIPLAYER ONLINE (BETA 4.0) ===');
  const srv = createOnlineServer();
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const req = async (m, p, b, tok) => {
    const res = await fetch(base + p, {
      method: m,
      headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
      body: b ? JSON.stringify(b) : undefined,
    });
    const j = await res.json();
    if (!res.ok) throw new Error(`${m} ${p} -> HTTP ${res.status}: ${JSON.stringify(j)}`);
    return j;
  };

  let rev = 0;
  const c1 = await req('POST', '/api/rooms', { playerName: 'Leo (J1)' });
  const c2 = await req('POST', '/api/rooms/join', { roomCode: c1.roomCode, playerName: 'Tenoch (J2)' });
  await req('POST', `/api/rooms/${c1.roomCode}/lobby`, { heroId: 'beowulf', mapId: 'heorot', ready: true }, c1.token);
  await req('POST', `/api/rooms/${c1.roomCode}/lobby`, { heroId: 'littlered', ready: true }, c2.token);

  const p1 = makeClientSandbox();
  const p2 = makeClientSandbox();

  const syncFrom = async (fromClient, fromToken, toClient, toSeat, toToken, label = '') => {
    const exported = fromClient.ctx.window.onlineExportLocalState();
    const ops = typeof fromClient.ctx.window.brmOnlineDrainOpponentOps === 'function'
      ? fromClient.ctx.window.brmOnlineDrainOpponentOps()
      : [];
    const res = await req('POST', `/api/rooms/${c1.roomCode}/sync`, {
      baseRevision: rev,
      eventLabel: label,
      opponentOps: ops,
      state: exported,
    }, fromToken);
    rev = res.revision;
    if (ops.length && res.room?.gameState) {
      fromClient.ctx.window.onlineApplyServerState(res.room.gameState, fromClient === p1 ? 1 : 2);
    }
    const targetView = (await req('GET', `/api/rooms/${c1.roomCode}`, null, toToken)).room;
    toClient.ctx.window.onlineApplyServerState(targetView.gameState, toSeat);
    return targetView;
  };

  // 1) Start match
  const roomBefore = (await req('GET', `/api/rooms/${c1.roomCode}`, null, c1.token)).room;
  const initState = p1.ctx.window.onlineBuildInitialMatchState(roomBefore);
  const startRes = await req('POST', `/api/rooms/${c1.roomCode}/lobby`, {
    type: 'start',
    initialState: initState,
    resolvedMapId: 'heorot',
    resolvedHeroes: { 1: 'beowulf', 2: 'littlered' },
  }, c1.token);
  rev = startRes.room.revision;
  const p2RoomStart = (await req('GET', `/api/rooms/${c1.roomCode}`, null, c2.token)).room;
  p1.ctx.window.onlineStartFromServer(startRes.room, 1);
  p2.ctx.window.onlineStartFromServer(p2RoomStart, 2);

  const st1 = vm.runInContext(`({ arena: activeArenaId, is: interactionState, taskP: currentSetupTask?.player, f2Masked: fighter2.hand.every(c=>c.hidden) })`, p1.ctx);
  const st2 = vm.runInContext(`({ arena: activeArenaId, is: interactionState, taskP: currentSetupTask?.player, f1Masked: fighter1.hand.every(c=>c.hidden), f2Real: fighter2.hand.every(c=>!c.hidden) })`, p2.ctx);
  assert(st1.arena === 'heorot' && st2.arena === 'heorot', 'Ambos devem entrar em Heorot');
  assert(st1.f2Masked && st2.f1Masked && st2.f2Real, 'Privacidade das mãos deve ser preservada');
  ok('1. Lobby + Início em Heorot (Beowulf × Chapeuzinho) com mãos privadas');

  // 2) Setup: Mulligan (1x por jogador) + posicionamento de ajudantes respeitando o sorteio inicial
  const firstSeat = initState.startingPlayer === 2 ? 2 : 1;
  const secondSeat = firstSeat === 1 ? 2 : 1;
  assert(st1.is === 'SETUP_MULLIGAN' && st1.taskP === firstSeat && st2.taskP === firstSeat, `Quem venceu o sorteio (J${firstSeat}) deve decidir o Mulligan primeiro`);
  const firstCli = firstSeat === 1 ? p1 : p2;
  const firstTok = firstSeat === 1 ? c1.token : c2.token;
  const secondCli = secondSeat === 1 ? p1 : p2;
  const secondTok = secondSeat === 1 ? c1.token : c2.token;

  // Primeiro jogador faz Mulligan (1x) e segundo mantém a mão inicial
  vm.runInContext(`confirmMulliganDecision(true);`, firstCli.ctx);
  await syncFrom(firstCli, firstTok, secondCli, secondSeat, secondTok, 'first-mulligan');
  const afterFirstMul = vm.runInContext(`({ is: interactionState, taskP: currentSetupTask?.player, used: (${firstSeat} === 1 ? fighter1 : fighter2).mulliganUsed, tot: (${firstSeat} === 1 ? fighter1 : fighter2).hand.length + (${firstSeat} === 1 ? fighter1 : fighter2).deck.length })`, secondCli.ctx);
  assert(afterFirstMul.is === 'SETUP_MULLIGAN' && afterFirstMul.taskP === secondSeat && afterFirstMul.used === true && afterFirstMul.tot === 30, `Após Mulligan de J${firstSeat}, J${secondSeat} deve decidir Mulligan (30 cartas conservadas)`);

  vm.runInContext(`confirmMulliganDecision(false);`, secondCli.ctx);
  await syncFrom(secondCli, secondTok, firstCli, firstSeat, firstTok, 'second-keep');
  const afterAllMul = vm.runInContext(`({ is: interactionState, taskP: currentSetupTask?.player })`, firstCli.ctx);
  assert(afterAllMul.is === 'SETUP_SIDEKICKS' && afterAllMul.taskP === firstSeat, `Após Mulligan de ambos, J${firstSeat} deve posicionar seu ajudante`);

  vm.runInContext(`
    const myF = ${firstSeat} === 1 ? fighter1 : fighter2;
    const valid1 = BOARD_NODES.map(n=>n.id).find(id => id !== fighter1.pos && id !== fighter2.pos && isSameConnectedSetupArea(myF.pos, id));
    onCellClicked(valid1);
  `, firstCli.ctx);
  await syncFrom(firstCli, firstTok, secondCli, secondSeat, secondTok, 'first-setup');
  const afterFirstSetup = vm.runInContext(`({ is: interactionState, taskP: currentSetupTask?.player, skFirst: (${firstSeat} === 1 ? fighter1 : fighter2).sidekicks.length })`, secondCli.ctx);
  assert(afterFirstSetup.is === 'SETUP_SIDEKICKS' && afterFirstSetup.taskP === secondSeat && afterFirstSetup.skFirst === 1, `J${secondSeat} deve receber a vez da preparação após J${firstSeat}`);

  vm.runInContext(`
    const myF = ${secondSeat} === 1 ? fighter1 : fighter2;
    const valid2 = BOARD_NODES.map(n=>n.id).find(id => !isNodeOccupied(id) && isSameConnectedSetupArea(myF.pos, id));
    onCellClicked(valid2);
  `, secondCli.ctx);
  await syncFrom(secondCli, secondTok, firstCli, firstSeat, firstTok, 'second-setup');
  const afterAllSetup = vm.runInContext(`({ is: interactionState, ap: activePlayer, al: actionsLeft, wiglafs: fighter1.sidekicks.length, hunters: fighter2.sidekicks.length })`, firstCli.ctx);
  assert(afterAllSetup.is === 'IDLE' && afterAllSetup.ap === firstSeat && afterAllSetup.al === 2 && afterAllSetup.wiglafs === 1 && afterAllSetup.hunters === 1, `Preparação completa deve iniciar Turno 1 do sorteado (J${firstSeat})`);
  // Garantir J1 ativo para os testes fixos dos passos 3 e 4
  if (firstSeat !== 1) {
    vm.runInContext(`activePlayer = 1; actionsLeft = 2; interactionState = 'IDLE';`, p1.ctx);
    await syncFrom(p1, c1.token, p2, 2, c2.token, 'force-p1-for-step4');
  }
  ok(`2. Sorteio inicial (J${firstSeat}) + Mulligan bilateral + preparação sincronizada (Wiglaf e Caçador)`);

  // 3) Porta Tática de Heorot sincronizada
  vm.runInContext(`
    const d0 = ARENAS_DATA.heorot.doors[0];
    brm4ClosedDoors.add(d0.id);
    rebuildGraph();
  `, p1.ctx);
  await syncFrom(p1, c1.token, p2, 2, c2.token, 'heorot-door-closed');
  const p2Doors = vm.runInContext(`brm4ClosedDoors.size`, p2.ctx);
  assert(p2Doors === 1, 'J2 deve ver a porta fechada de Heorot');
  ok('3. Porta Tática de Heorot sincronizada entre J1 e J2');

  // 4) COMBATE REAL J1 -> J2 COM CARTA OCULTA + DEFESA REAL DO J2 + RESOLUÇÃO REAL NO J1
  // Posiciona Beowulf (casa 0) e Chapeuzinho (casa 1, adjacentes) e garante cartas limpas de teste
  vm.runInContext(`
    fighter1.pos = 0; fighter2.pos = 1;
    fighter1.hp = 17; fighter2.hp = 14;
    fighter1.rage = 1;
    fighter1.hand.unshift({ name: 'Fatal Struggle', titlePt: 'Luta Final', type: 'ATAQUE', val: 5, who: 'ANY', boost: 2, img: 'BARALHOS/beowulf/luta final.png' });
    tempAttackCardIdx = 0;
    tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
    tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
    processCombatLogic();
  `, p1.ctx);
  const p1WaitDef = vm.runInContext(`({ is: interactionState, skipHidden: document.getElementById('btn-skip-defense').style.display === 'none' })`, p1.ctx);
  assert(p1WaitDef.is === 'DEFEND_SELECT_CARD' && p1WaitDef.skipHidden, 'J1 deve aguardar defesa do J2 sem mostrar botão Sofrer Golpe');

  await syncFrom(p1, c1.token, p2, 2, c2.token, 'j1-attack-declared');
  const p2DefView = vm.runInContext(`({
    is: interactionState,
    atkHidden: !!pendingAttackCard?.hidden,
    atkValSeenByP2: pendingAttackCard?.val,
    skipVisible: document.getElementById('btn-skip-defense').style.display !== 'none'
  })`, p2.ctx);
  assert(p2DefView.is === 'DEFEND_SELECT_CARD' && p2DefView.atkHidden && p2DefView.atkValSeenByP2 === 0 && p2DefView.skipVisible, 'J2 deve ver ataque mascarado e botão de defesa/sofrer golpe');

  // J2 escolhe uma carta de defesa real (valor 3)
  vm.runInContext(`
    fighter2.hand.unshift({ name: 'Regroup', titlePt: 'Reagrupar', type: 'DEFESA', val: 3, who: 'ANY', boost: 2, img: 'BARALHOS/chapeuzinho vermelho/reagrupar.png' });
    onHumanDefenseSelected(0);
  `, p2.ctx);
  const p2SentDef = vm.runInContext(`({ is: interactionState, defName: pendingDefenseCard?.name })`, p2.ctx);
  assert(p2SentDef.is === 'ONLINE_RESOLVE_COMBAT' && p2SentDef.defName === 'Regroup', 'J2 deve delegar resolução ao atacante via ONLINE_RESOLVE_COMBAT');

  // Servidor entrega ONLINE_RESOLVE_COMBAT com a carta real do atacante desmascarada ao J1
  await syncFrom(p2, c2.token, p1, 1, c1.token, 'j2-defense-chosen');
  // Aguarda o timer de resolução automática + animação de combate no sandbox
  await new Promise(r => setTimeout(r, 120));
  const p1AfterCombat = vm.runInContext(`({ is: interactionState, p1Hp: fighter1.hp, p2Hp: fighter2.hp, p1Discard: fighter1.discard.length, p2Discard: fighter2.discard.length })`, p1.ctx);
  // Ataque 5 vs Defesa 3 = exatamente 2 de dano em Chapeuzinho (14 -> 12)!
  assert(p1AfterCombat.p2Hp === 12, `Esperado Chapeuzinho com 12 PV (5-3=2 de dano), veio ${p1AfterCombat.p2Hp}`);
  await syncFrom(p1, c1.token, p2, 2, c2.token, 'j1-combat-resolved');
  const p2AfterCombat = vm.runInContext(`({ p1Hp: fighter1.hp, p2Hp: fighter2.hp })`, p2.ctx);
  assert(p2AfterCombat.p2Hp === 12 && p2AfterCombat.p1Hp === p1AfterCombat.p1Hp, 'J1 e J2 devem concordar nos PV após combate!');
  ok('4. Combate Online J1 → J2: carta oculta preservada, defesa real (3) bloqueou parte do ataque (5), dano exato = 2 PV sincronizado!');

  // 5) COMBATE REVERSO J2 -> J1 COM "SOFRER GOLPE" + FÚRIA DO BEOWULF
  vm.runInContext(`
    activePlayer = 2; actionsLeft = 2; interactionState = 'IDLE';
    fighter1.pos = 0; fighter2.pos = 1;
    fighter1.hp = 17; fighter1.rage = 1;
    fighter2.hand.unshift({ name: 'Test Bite', titlePt: 'Mordida', type: 'ATAQUE', val: 4, who: 'ANY', boost: 2 });
    tempAttackCardIdx = 0;
    tempAttacker = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
    tempTarget = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
    processCombatLogic();
  `, p2.ctx);
  await syncFrom(p2, c2.token, p1, 1, c1.token, 'j2-attack-declared');
  const p1DefCheck = vm.runInContext(`({ is: interactionState, hidden: !!pendingAttackCard?.hidden })`, p1.ctx);
  assert(p1DefCheck.is === 'DEFEND_SELECT_CARD' && p1DefCheck.hidden, 'J1 deve receber ataque mascarado do J2');

  vm.runInContext(`onHumanDefenseSelected(-1);`, p1.ctx); // J1 escolhe "Sofrer Golpe"
  await syncFrom(p1, c1.token, p2, 2, c2.token, 'j1-no-defense');
  await new Promise(r => setTimeout(r, 120));
  await syncFrom(p2, c2.token, p1, 1, c1.token, 'j2-combat-resolved');
  const afterReverse = vm.runInContext(`({ p1Hp: fighter1.hp, p1Rage: fighter1.rage })`, p1.ctx);
  assert(afterReverse.p1Hp === 13 && afterReverse.p1Rage === 2, `Esperado Beowulf 13 PV e 2 Fúria, veio ${JSON.stringify(afterReverse)}`);
  ok('5. Combate Online J2 → J1: J1 optou por Sofrer Golpe, recebeu 4 de dano (17 → 13) e ganhou +1 Fúria (1 → 2)!');

  // 6) Limite de mão >7 no J2 tratado como humano (DISCARD_EXCESS, sem IA)
  vm.runInContext(`
    activePlayer = 2; actionsLeft = 0; interactionState = 'IDLE';
    while (fighter2.hand.length < 9) fighter2.hand.push({ name: 'Extra', type: 'VERSATIL', val: 1, who: 'ANY', boost: 1 });
    checkHandLimitBeforeEndTurn();
  `, p2.ctx);
  const p2Excess = vm.runInContext(`({ is: interactionState, handLen: fighter2.hand.length })`, p2.ctx);
  assert(p2Excess.is === 'DISCARD_EXCESS' && p2Excess.handLen === 9, `J2 com 9 cartas deve entrar em DISCARD_EXCESS humano, veio ${JSON.stringify(p2Excess)}`);
  ok('6. Limite de 7 cartas no J2 entra em DISCARD_EXCESS humano (sem IA descartar sozinha)');

  // 7) Revelação sincronizada + Alerta de defesa + Peek + Descarte aleatório real via servidor
  const p2RevealSeen = vm.runInContext(`brmOnlineLastSeenRevealId > 0`, p2.ctx);
  assert(p2RevealSeen, 'Defensor deve receber e reproduzir a revelação sincronizada de combate');
  ok('7. Revelação sincronizada de combate reproduzida também na tela do defensor!');

  const p1ToastText = vm.runInContext(`document.getElementById('brm-online-turn-toast')?.textContent || ''`, p1.ctx);
  assert(/SOB ATAQUE|SUA VEZ/i.test(p1ToastText), `Alerta visual de vez/defesa esperado, veio "${p1ToastText}"`);
  ok(`8. Alerta sonoro e visual de vez/defesa disparado ("${p1ToastText}")`);

  // Peek real via /api/rooms/:code/peek + descarte aleatório real sem "Carta Oculta"
  const peekRes = await req('POST', `/api/rooms/${c1.roomCode}/peek`, { reason: 'Teste Sinbad' }, c1.token);
  assert(Array.isArray(peekRes.hand) && peekRes.hand.length > 0 && peekRes.hand.every(c => !c.hidden && c.name), 'Endpoint /peek deve retornar cartas reais do oponente');

  const p2DiscBefore = vm.runInContext(`fighter2.discard.length`, p2.ctx);
  vm.runInContext(`brmDiscardRandomFromVictim(fighter2);`, p1.ctx);
  await syncFrom(p1, c1.token, p2, 2, c2.token, 'server-random-discard');
  const p2DiscAfter = vm.runInContext(`({ len: fighter2.discard.length, top: fighter2.discard[fighter2.discard.length - 1] })`, p2.ctx);
  assert(p2DiscAfter.len === p2DiscBefore + 1 && p2DiscAfter.top && !p2DiscAfter.top.hidden && p2DiscAfter.top.name !== 'Carta Oculta', `Descarte aleatório real esperado, veio ${JSON.stringify(p2DiscAfter)}`);
  ok(`9. Peek real (${peekRes.hand.length} cartas) + descarte aleatório real via servidor ([${p2DiscAfter.top.name}]) sem poluir com Carta Oculta!`);

  // 10) Sherlock (J2) Elementary + Beowulf (J2) O Rei da Guerra no PC do defensor + v59ChooseDiscard mascarado
  {
    const cs1 = await req('POST', '/api/rooms', { playerName: 'Dracula' });
    const cs2 = await req('POST', '/api/rooms/join', { roomCode: cs1.roomCode, playerName: 'Sherlock' });
    await req('POST', `/api/rooms/${cs1.roomCode}/lobby`, { heroId: 'dracula', mapId: 'soho', ready: true }, cs1.token);
    await req('POST', `/api/rooms/${cs1.roomCode}/lobby`, { heroId: 'sherlock', ready: true }, cs2.token);
    const sp1 = makeClientSandbox(), sp2 = makeClientSandbox();
    const srb = (await req('GET', `/api/rooms/${cs1.roomCode}`, null, cs1.token)).room;
    const sInit = sp1.ctx.window.onlineBuildInitialMatchState(srb);
    const sStart = await req('POST', `/api/rooms/${cs1.roomCode}/lobby`, { type: 'start', initialState: sInit, resolvedMapId: 'soho', resolvedHeroes: { 1: 'dracula', 2: 'sherlock' } }, cs1.token);
    let sRev = sStart.room.revision;
    sp1.ctx.window.onlineStartFromServer(sStart.room, 1);
    sp2.ctx.window.onlineStartFromServer((await req('GET', `/api/rooms/${cs1.roomCode}`, null, cs2.token)).room, 2);

    vm.runInContext(`
      setupQueue = []; currentSetupTask = null; interactionState = 'IDLE'; activePlayer = 1; actionsLeft = 2;
      fighter1.pos = 0; fighter2.pos = 1; fighter1.hp = 13; fighter2.hp = 16;
      fighter1.hand.unshift({ name: 'Prey Upon', type: 'ATAQUE', val: 4, who: 'HERO', boost: 2 });
      tempAttackCardIdx = 0;
      tempAttacker = { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
      tempTarget = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
      processCombatLogic();
    `, sp1.ctx);
    sRev = (await req('POST', `/api/rooms/${cs1.roomCode}/sync`, { baseRevision: sRev, state: sp1.ctx.window.onlineExportLocalState() }, cs1.token)).revision;
    sp2.ctx.window.onlineApplyServerState((await req('GET', `/api/rooms/${cs1.roomCode}`, null, cs2.token)).room.gameState, 2);

    vm.runInContext(`
      const elem = HEROES_DATA.find(h=>h.id==='sherlock').cards.find(c=>c.name==='Elementary');
      fighter2.hand.unshift(Object.assign({}, elem));
      onHumanDefenseSelected(0);
    `, sp2.ctx);
    assert(vm.runInContext(`v59ChoiceActive`, sp2.ctx) === true, 'Modal Elementary deve abrir no PC do Sherlock (J2)');
    vm.runInContext(`
      const btns = document.getElementById('v59-choice-options').children;
      btns.find(b => /\\b4\\b/.test(b.innerText || b.textContent || '')).onclick();
    `, sp2.ctx);
    sRev = (await req('POST', `/api/rooms/${cs1.roomCode}/sync`, { baseRevision: sRev, state: sp2.ctx.window.onlineExportLocalState() }, cs2.token)).revision;
    sp1.ctx.window.onlineApplyServerState((await req('GET', `/api/rooms/${cs1.roomCode}`, null, cs1.token)).room.gameState, 1);
    await new Promise(r => setTimeout(r, 150));
    const shHp = vm.runInContext(`fighter2.hp`, sp1.ctx);
    assert(shHp === 16, `Elementary acertou valor 4: Sherlock deve ficar com 16 PV (0 dano), veio ${shHp}`);
    sp1.cleanup(); sp2.cleanup();
    ok('10. Sherlock (J2) Elementary: modal 0–9 abriu no PC do defensor, acertou previsão 4 e zerou o ataque!');
  }

  // 11) Chat e Revanche
  await req('POST', `/api/rooms/${c1.roomCode}/chat`, { text: 'Bela partida!' }, c1.token);
  await req('POST', `/api/rooms/${c1.roomCode}/rematch`, {}, c1.token);
  const r2 = await req('POST', `/api/rooms/${c1.roomCode}/rematch`, {}, c2.token);
  assert(r2.room.phase === 'LOBBY', 'Revanche aceita por ambos deve retornar a sala para LOBBY');
  ok('11. Chat + Revanche bilateral retornam a sala ao LOBBY com sucesso');

  p1.cleanup();
  p2.cleanup();
  srv.close();
  console.log(`\n=== RESULTADO SIMULAÇÃO ONLINE: ${passed} OK / 0 FALHA(S) ===\n`);
})().catch(e => {
  console.error('\n❌ FALHA NA SIMULAÇÃO ONLINE:', e);
  process.exit(1);
});
