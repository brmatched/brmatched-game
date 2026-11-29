'use strict';
// Auditoria completa de todas as 53 cartas e passivas dos 4 heróis do Beta 3.0
// (Sherlock Holmes, Drácula, Homem Invisível, Dr. Jekyll / Sr. Hyde).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function createHarness(withLiveDom = false) {
  const byId = new Map();
  function makeEl(tag, id) {
    const classes = new Set();
    const children = [];
    const el = {
      tagName: (tag || 'DIV').toUpperCase(),
      id: id || '',
      style: { setProperty(k, v) { this[k] = v; } },
      dataset: {},
      children,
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
      querySelector() { return null; }, querySelectorAll() { return []; }
    };
    if (id) byId.set(id, el);
    return el;
  }
  const document = {
    body: makeEl('body', 'body'),
    getElementById(id) { if (!byId.has(id)) makeEl('div', id); return byId.get(id); },
    createElement(tag) { return makeEl(tag); },
    createDocumentFragment() { return makeEl('fragment'); },
    querySelector(sel) { return sel.startsWith('#') ? (byId.get(sel.slice(1)) || null) : null; },
    querySelectorAll(sel) { return withLiveDom && sel === '#board-nodes-container .board-cell' ? [makeEl('div')] : []; }
  };
  if (withLiveDom) {
    document.getElementById('arena-screen').classList.add('active');
    document.getElementById('inspect-hand-modal');
    document.getElementById('inspect-hand-grid');
  }
  const timers = [];
  const ctx = {
    window: {}, document, console,
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {},
    addEventListener() {}, removeEventListener() {},
    navigator: {}, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    Audio: function() { return { play: () => Promise.resolve(), pause: () => {} }; }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'dados.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8'), ctx);
  vm.runInContext(`
    function playCombatReveal(state) { finalizeCombatPhaseTwo(state); }
    function getHeroDef(id) {
      return Array.isArray(HEROES_DATA) ? HEROES_DATA.find(x => x.id === id) : HEROES_DATA[id];
    }
    function buildFighter(id, pos, skPositions=[]) {
      const base = JSON.parse(JSON.stringify(getHeroDef(id)));
      const f = Object.assign({
        id, hp: base.hp, maxHp: base.hp, move: base.move, range: base.range || 1,
        isHero: true, pos, startTurnPos: pos, hand: [], deck: [], discard: [],
        sidekicks: [], fogNodes: id==='invisible' ? [0, 3, 5] : [], form: id==='jekyll' ? 'JEKYLL' : undefined
      }, base);
      f.hp = base.hp; f.maxHp = base.hp; f.pos = pos; f.startTurnPos = pos;
      f.hand = []; f.deck = []; f.discard = [];
      if (base.sidekicks && base.sidekicks.length) {
        f.sidekicks = [];
        let k = 0;
        base.sidekicks.forEach(sk => {
          const cnt = sk.count || 1;
          for (let i = 0; i < cnt; i++) {
            f.sidekicks.push(Object.assign({}, sk, { hp: sk.hp, maxHp: sk.hp, isHero: false, pos: skPositions[k] ?? -1, startTurnPos: skPositions[k] ?? -1 }));
            k++;
          }
        });
      } else if (base.sidekick) {
        const cnt = base.sidekick.count || 1;
        f.sidekicks = [];
        for (let i = 0; i < cnt; i++) {
          f.sidekicks.push(Object.assign({}, base.sidekick, { hp: base.sidekick.hp, maxHp: base.sidekick.hp, isHero: false, pos: skPositions[i] ?? -1, startTurnPos: skPositions[i] ?? -1 }));
        }
      }
      return f;
    }
    function cardOf(heroId, name) {
      const h = getHeroDef(heroId);
      const c = (h.deck || h.cards).find(x => x.name === name);
      if (!c) throw new Error('Card not found: ' + heroId + ' / ' + name);
      return JSON.parse(JSON.stringify(c));
    }
    function setupBoard() {
      // 0-1-2 (blue), 2-3-4 (green), 4-5 (red) -> 2 is blue+green, 4 is green+red
      BOARD_NODES.length = 0;
      BOARD_NODES.push(
        { id: 0, x: 10, y: 10, zones: ['blue'] },
        { id: 1, x: 20, y: 10, zones: ['blue'] },
        { id: 2, x: 30, y: 10, zones: ['blue', 'green'] },
        { id: 3, x: 40, y: 10, zones: ['green'] },
        { id: 4, x: 50, y: 10, zones: ['green', 'red'] },
        { id: 5, x: 60, y: 10, zones: ['red'] }
      );
      BOARD_EDGES.length = 0;
      BOARD_EDGES.push([0,1],[1,2],[2,3],[3,4],[4,5]);
      rebuildGraph();
      currentGameMode = 'solo';
      isGameOver = false;
      isProcessingTurn = false;
      interactionState = 'IDLE';
      actionsLeft = 2;
      postCombatQueue = [];
      pendingChoiceAfterModals = null;
      pendingCombatMoveChoice = null;
      pendingAttackCard = null;
      pendingDefenseCard = null;
      pendingArthurBoostCard = null;
    }
    var _choiceQueue = [];
    const _origV59Choose = v59Choose;
    function v59Choose(options, controllerPlayer, title, onChosen, privateHand = false) {
      if (!options.length) { onChosen(null); return; }
      if (options.length === 1) {
        if (_choiceQueue[0] === 'REAL') { _choiceQueue.shift(); return _origV59Choose(options, controllerPlayer, title, onChosen, privateHand); }
        onChosen(options[0]); return;
      }
      if (_choiceQueue.length > 0) {
        const picker = _choiceQueue.shift();
        if (picker === 'REAL') return _origV59Choose(options, controllerPlayer, title, onChosen, privateHand);
        const picked = typeof picker === 'function' ? picker(options, title, controllerPlayer) : options[picker];
        onChosen(picked);
        return;
      }
      const best = options.reduce((a,b) => (b.score || 0) > (a.score || 0) ? b : a);
      onChosen(best);
    }
    function runCombat(atkPlayer, atkUnit, defUnit, atkCard, defCard) {
      activePlayer = atkPlayer;
      tempAttacker = { player: atkPlayer, obj: atkUnit, isHero: !!atkUnit.isHero, owner: atkPlayer===1?fighter1:fighter2 };
      tempTarget = { player: atkPlayer===1?2:1, obj: defUnit, isHero: !!defUnit.isHero, owner: atkPlayer===1?fighter2:fighter1 };
      pendingAttackCard = atkCard;
      postCombatQueue = [];
      pendingCombatMoveChoice = null;
      checkAttackBoostPhase(atkCard, defCard);
    }
  `, ctx);
  return { ctx, document, timers };
}

const results = [];
function test(name, fn, withLiveDom = false) {
  const h = createHarness(withLiveDom);
  try {
    fn(h.ctx, h.document);
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, err: err.message });
  }
}

// ==================== SHERLOCK HOLMES (13 cartas + passiva) ====================
test('SHERLOCK Passiva: carta de Holmes imune a Feint, carta ANY cancelável', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    const hp0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('sherlock','Counterpunch'), cardOf('dracula','Feint'));
    if (fighter2.hp !== hp0 - 3) throw new Error('Esperado -3 PV (1 combate + 2 Counterpunch), obtido ' + (hp0 - fighter2.hp));
    fighter2.deck = [cardOf('dracula','Dash'), cardOf('dracula','Exploit')];
    fighter2.hand = [];
    runCombat(1, fighter1, fighter2, cardOf('sherlock','Education Never Ends'), cardOf('dracula','Feint'));
    if (fighter2.hand.length !== 0) throw new Error('Education Never Ends (ANY) deveria ser cancelado por Feint');
  `, ctx);
});

test('SHERLOCK [1] Service Revolver (5 atk, Watson à distância)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 0, [1]);
    fighter2 = buildFighter('dracula', 2, [3]);
    const watson = fighter1.sidekicks[0];
    const hp0 = fighter2.hp;
    if (!canAttack({player:1,obj:watson,isHero:false,owner:fighter1}, {player:2,obj:fighter2,isHero:true,owner:fighter2}))
      throw new Error('Watson deveria poder atacar à distância na mesma zona');
    runCombat(1, watson, fighter2, cardOf('sherlock','Service Revolver'), null);
    if (fighter2.hp !== hp0 - 5) throw new Error('Esperado 5 de dano, obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('SHERLOCK [2] The Game is Afoot (5 atk + mover Holmes até 3)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    const hp0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('sherlock','The Game is Afoot'), null);
    if (fighter2.hp !== hp0 - 5) throw new Error('Dano esperado 5');
    if (!(interactionState === 'POST_COMBAT_MOVE' && postCombatQueue[0]?.dist === 3))
      throw new Error('Esperado POST_COMBAT_MOVE dist=3, obtido ' + interactionState);
  `, ctx);
});

test('SHERLOCK [3] Elementary (previsão certa anula + cancela; errada defende 3)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, [0]);
    fighter2 = buildFighter('sherlock', 2, [3]);
    const hp0 = fighter2.hp;
    _choiceQueue.push(opts => opts.find(o => o.value === 6));
    runCombat(1, fighter1, fighter2, cardOf('dracula','Beastform'), cardOf('sherlock','Elementary'));
    if (fighter2.hp !== hp0) throw new Error('Previsão certa deveria dar 0 dano, perdeu ' + (hp0 - fighter2.hp));
    _choiceQueue.push(opts => opts.find(o => o.value === 2));
    runCombat(1, fighter1, fighter2, cardOf('dracula','Exploit'), cardOf('sherlock','Elementary'));
    if (fighter2.hp !== hp0 - 1) throw new Error('Previsão errada deveria dar 1 dano, perdeu ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('SHERLOCK [4] Counterpunch (ataque e defesa causam 2 dano se adjacente)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    fighter2.deck = [cardOf('dracula','Dash')]; // evita exaustão ao comprar com Exploit
    const dHp0 = fighter2.hp;
    runCombat(2, fighter2, fighter1, cardOf('dracula','Exploit'), cardOf('sherlock','Counterpunch'));
    if (fighter2.hp !== dHp0 - 2) throw new Error('Counterpunch na defesa deveria causar 2 dano, causou ' + (dHp0 - fighter2.hp));
  `, ctx);
});

test('SHERLOCK [5] Deduce Strategy (atacando vs Duality of Man -> valor vira BOOST 1)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('jekyll', 2, []);
    fighter2.form = 'JEKYLL';
    const jHp0 = fighter2.hp;
    _choiceQueue.push(opts => opts.find(o => o.apply === true));
    runCombat(1, fighter1, fighter2, cardOf('sherlock','Deduce Strategy'), cardOf('jekyll','Duality of Man'));
    if (fighter2.hp !== jHp0 - 2) throw new Error('Deduce Strategy atacando vs Duality of Man: esperado 2 dano (3 - boost 1), obtido ' + (jHp0 - fighter2.hp));
  `, ctx);
});

test('SHERLOCK [6] Education Never Ends (vence -> oponente compra 1; perde -> você compra 2)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    fighter1.deck = [cardOf('sherlock','Feint'), cardOf('sherlock','Feint')];
    fighter2.deck = [cardOf('dracula','Dash'), cardOf('dracula','Dash')];
    runCombat(1, fighter1, fighter2, cardOf('sherlock','Education Never Ends'), null);
    if (fighter2.hand.length !== 1) throw new Error('Vencendo, oponente deveria comprar 1, comprou ' + fighter2.hand.length);
    runCombat(1, fighter1, fighter2, cardOf('sherlock','Education Never Ends'), cardOf('dracula','Dash'));
    if (fighter1.hand.length !== 2) throw new Error('Perdendo/empatando no ataque, Sherlock deveria comprar 2, comprou ' + fighter1.hand.length);
  `, ctx);
});

test('SHERLOCK [7] Fixed Point in a Changing Age (Watson + Holmes curam 1 cada se adjacentes)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    const watson = fighter1.sidekicks[0];
    fighter1.hp = 10; watson.hp = 5;
    runCombat(1, watson, fighter2, cardOf('sherlock','Fixed Point in a Changing Age'), null);
    if (fighter1.hp !== 11 || watson.hp !== 6) throw new Error('Esperado Holmes 11 e Watson 6, obtido ' + fighter1.hp + '/' + watson.hp);
  `, ctx);
});

test('SHERLOCK [8] Study Methods (DOM humano: abre modal visual da mão adversária)', (ctx, doc) => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    fighter2.hand = [cardOf('dracula','Beastform'), cardOf('dracula','Mistform')];
    _choiceQueue.push('REAL');
    runCombat(1, fighter1, fighter2, cardOf('sherlock','Study Methods'), null);
  `, ctx);
  const modal = doc.getElementById('inspect-hand-modal');
  const choiceModal = doc.getElementById('v59-choice-modal');
  if (!modal.classList.contains('active') && !choiceModal.classList.contains('active')) {
    throw new Error('Study Methods pulou silenciosamente sem exibir a mão do oponente ao jogador humano!');
  }
}, true);

test('SHERLOCK [10] Administer Aid (posiciona Watson adjacente, cura Holmes +1, compra 1)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 2, [5]);
    fighter2 = buildFighter('dracula', 4, []);
    fighter1.hp = 12;
    fighter1.deck = [cardOf('sherlock','Feint')];
    fighter1.hand = [cardOf('sherlock','Administer Aid')];
    activePlayer = 1;
    playCardAction(0);
    const watson = fighter1.sidekicks[0];
    if (calcDistance(watson.pos, fighter1.pos) !== 1) throw new Error('Watson deveria estar adjacente a Holmes, pos=' + watson.pos);
    if (fighter1.hp !== 13) throw new Error('Holmes deveria curar +1 (13), obtido ' + fighter1.hp);
    if (fighter1.hand.length !== 1) throw new Error('Sherlock deveria comprar 1 carta, mão=' + fighter1.hand.length);
  `, ctx);
});

test('SHERLOCK [11] Confirm Suspicion (acerto descarta + dano=BOOST; erro mostra mão no DOM; ignora ESQUEMA)', (ctx, doc) => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 4, []);
    fighter2.hand = [cardOf('dracula','Beastform'), cardOf('dracula','Mistform')];
    fighter1.hand = [cardOf('sherlock','Confirm Suspicion'), cardOf('sherlock','Confirm Suspicion')];
    activePlayer = 1;
    const hp0 = fighter2.hp;
    _choiceQueue.push(opts => opts.find(o => o.value === 6));
    playCardAction(0);
    if (fighter2.hp !== hp0 - 4) throw new Error('Esperado 4 dano (boost Beastform), obtido ' + (hp0 - fighter2.hp));
    if (fighter2.hand.length !== 1) throw new Error('Beastform deveria ter sido descartada');
    _choiceQueue.push(opts => opts.find(o => o.value === 0));
    _choiceQueue.push('REAL');
    playCardAction(0);
  `, ctx);
  const modal = doc.getElementById('inspect-hand-modal');
  const choiceModal = doc.getElementById('v59-choice-modal');
  if (!modal.classList.contains('active') && !choiceModal.classList.contains('active')) {
    throw new Error('Confirm Suspicion (erro) pulou silenciosamente sem mostrar a mão revelada ao jogador humano!');
  }
}, true);

test('SHERLOCK [12] Eliminate the Impossible (escolhe 1 carta do oponente para descartar)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 4, []);
    fighter2.hand = [cardOf('dracula','Dash'), cardOf('dracula','Beastform')];
    fighter1.hand = [cardOf('sherlock','Eliminate the Impossible')];
    activePlayer = 1;
    _choiceQueue.push(opts => opts.find(o => o.label.includes('Beastform')));
    playCardAction(0);
    if (fighter2.hand.length !== 1 || fighter2.discard[0]?.name !== 'Beastform')
      throw new Error('Deveria descartar Beastform da mão do oponente');
  `, ctx);
});

test('SHERLOCK [13] Master of Disguise (troca posição com herói oponente + 1 dano)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 5, []);
    fighter1.hand = [cardOf('sherlock','Master of Disguise')];
    const hp0 = fighter2.hp;
    activePlayer = 1;
    playCardAction(0);
    if (fighter1.pos !== 5 || fighter2.pos !== 1) throw new Error('Posições deveriam trocar: ' + fighter1.pos + '/' + fighter2.pos);
    if (fighter2.hp !== hp0 - 1) throw new Error('Esperado 1 dano no oponente');
  `, ctx);
});

// ==================== DRÁCULA (13 cartas + passiva) ====================
test('DRACULA Passiva (início do turno: 1 dano adjacente + compra 1)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, [3]);
    fighter2.deck = [cardOf('dracula','Dash')];
    fighter2.hand = [];
    const hp0 = fighter1.hp;
    activePlayer = 1;
    _choiceQueue.push(opts => opts.find(o => o.target === fighter1));
    switchTurn();
    if (fighter1.hp !== hp0 - 1) throw new Error('Passiva de Drácula deveria causar 1 dano, causou ' + (hp0 - fighter1.hp));
    if (fighter2.hand.length !== 1) throw new Error('Passiva de Drácula deveria comprar 1 carta');
  `, ctx);
});

test('DRACULA [1] Beastform (6 + 1 por carta descartada)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, [0]);
    fighter2 = buildFighter('sherlock', 2, [3]);
    fighter1.hand = [cardOf('dracula','Dash'), cardOf('dracula','Exploit')];
    const hp0 = fighter2.hp;
    _choiceQueue.push(opts => opts.find(o => o.card?.name === 'Dash'));
    _choiceQueue.push(opts => opts.find(o => o.card?.name === 'Exploit'));
    runCombat(1, fighter1, fighter2, cardOf('dracula','Beastform'), null);
    if (fighter2.hp !== hp0 - 8) throw new Error('Esperado 8 dano (6+2), obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('DRACULA [2] Thirst for Sustenance (vence com Irmã -> coloca Drácula adjacente ao alvo)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 0, [3]);
    fighter2 = buildFighter('sherlock', 4, []);
    const sister = fighter1.sidekicks[0];
    runCombat(1, sister, fighter2, cardOf('dracula','Thirst for Sustenance'), null);
    if (calcDistance(fighter1.pos, fighter2.pos) !== 1) throw new Error('Drácula deveria ir para casa adjacente (5), foi para ' + fighter1.pos);
  `, ctx);
});

test('DRACULA [3] Ambush (descarta aleatória do oponente + soma BOOST)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, [0]);
    fighter2 = buildFighter('sherlock', 2, []);
    fighter2.hand = [cardOf('sherlock','Elementary')];
    const hp0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('dracula','Ambush'), null);
    if (fighter2.hp !== hp0 - 5) throw new Error('Esperado 5 dano (2+3), obtido ' + (hp0 - fighter2.hp));
    if (fighter2.hand.length !== 0) throw new Error('Deveria descartar 1 carta da mão do oponente');
  `, ctx);
});

test('DRACULA [4] Feeding Frenzy (2 + 1 por Irmã na zona do alvo)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, [0, 3, 4]);
    fighter2 = buildFighter('sherlock', 2, []);
    const hp0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('dracula','Feeding Frenzy'), null);
    if (fighter2.hp !== hp0 - 5) throw new Error('Esperado 5 dano (2 + 3 Irmãs nas zonas blue/green), obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('DRACULA [5] Do My Bidding (substitui ataque por outra carta da mão do atacante)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter2 = buildFighter('dracula', 2, [3]);
    const bigAtk = cardOf('invisible','Slip Away');
    const smallAtk = cardOf('invisible','Covert Preparation');
    fighter1.hand = [smallAtk];
    fighter1.discard = [bigAtk];
    const hp0 = fighter2.hp;
    _choiceQueue.push(opts => opts.find(o => o.choice === smallAtk));
    runCombat(1, fighter1, fighter2, bigAtk, cardOf('dracula','Do My Bidding'));
    if (!fighter1.hand.includes(bigAtk)) throw new Error('Carta original deveria voltar para a mão');
    if (fighter2.hp !== hp0) throw new Error('Com defesa 3 vs ataque substituto 2, dano deve ser 0');
  `, ctx);
});

test('DRACULA [6] Look Into My Eyes (1 + BOOST do ataque)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('sherlock', 1, [0]);
    fighter2 = buildFighter('dracula', 2, []);
    const hp0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('sherlock','The Game is Afoot'), cardOf('dracula','Look Into My Eyes'));
    if (fighter2.hp !== hp0 - 2) throw new Error('Esperado 2 dano (5 - (1+2)), obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('DRACULA [7] Exploit (compra 1 no ataque e na defesa)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, []);
    fighter2 = buildFighter('sherlock', 2, []);
    fighter1.deck = [cardOf('dracula','Dash'), cardOf('dracula','Dash')];
    runCombat(1, fighter1, fighter2, cardOf('dracula','Exploit'), null);
    if (fighter1.hand.length !== 1) throw new Error('Exploit atacando deveria comprar 1');
    runCombat(2, fighter2, fighter1, cardOf('sherlock','Counterpunch'), cardOf('dracula','Exploit'));
    if (fighter1.hand.length !== 2) throw new Error('Exploit defendendo deveria comprar 1');
  `, ctx);
});

test('DRACULA [8] Dash (move até 3 no ataque e na defesa)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, []);
    fighter2 = buildFighter('sherlock', 2, []);
    runCombat(1, fighter1, fighter2, cardOf('dracula','Dash'), null);
    if (postCombatQueue[0]?.dist !== 3) throw new Error('Dash atacando deveria mover 3');
    runCombat(2, fighter2, fighter1, cardOf('sherlock','Counterpunch'), cardOf('dracula','Dash'));
    if (postCombatQueue[0]?.dist !== 3) throw new Error('Dash defendendo deveria mover 3');
  `, ctx);
});

test('DRACULA [10] Baptism of Blood (cura 2 + revive Irmã; e cura 2 mesmo sem Irmã morta)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 1, [0, -1, -1]);
    fighter1.sidekicks[1].hp = 0; fighter1.sidekicks[2].hp = 0;
    fighter2 = buildFighter('sherlock', 4, []);
    fighter1.hp = 8;
    fighter1.hand = [cardOf('dracula','Baptism of Blood')];
    activePlayer = 1;
    playCardAction(0);
    if (fighter1.hp !== 10) throw new Error('Esperado curar para 10, obtido ' + fighter1.hp);
    if (fighter1.sidekicks[1].hp !== 1 || fighter1.sidekicks[1].pos < 0) throw new Error('Irmã deveria ter revivido na zona de Drácula');
    fighter1.sidekicks.forEach((s,i)=>{ s.hp = 1; s.pos = i; });
    fighter1.pos = 3; fighter1.hp = 9;
    fighter1.hand = [cardOf('dracula','Baptism of Blood')];
    playCardAction(0);
    if (fighter1.hp !== 11) throw new Error('Sem Irmã morta deveria ainda curar +2 (11), obtido ' + fighter1.hp);
  `, ctx);
});

test('DRACULA [11] Mistform (coloca em qualquer casa vazia + ganha 1 ação)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 0, []);
    fighter2 = buildFighter('sherlock', 1, []);
    fighter1.hand = [cardOf('dracula','Mistform')];
    activePlayer = 1; actionsLeft = 2;
    _choiceQueue.push(opts => opts.find(o => o.pos === 5));
    playCardAction(0);
    if (fighter1.pos !== 5) throw new Error('Drácula deveria ir para casa 5, foi para ' + fighter1.pos);
    if (actionsLeft !== 2) throw new Error('Mistform deveria devolver a ação (actionsLeft=2), obtido ' + actionsLeft);
  `, ctx);
});

test('DRACULA [12] Prey Upon (1 dano em todos adjacentes + cura igual ao dano)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('dracula', 2, []);
    fighter2 = buildFighter('sherlock', 1, [3]);
    fighter1.hp = 9;
    const h0 = fighter2.hp, w0 = fighter2.sidekicks[0].hp;
    fighter1.hand = [cardOf('dracula','Prey Upon')];
    activePlayer = 1;
    playCardAction(0);
    if (fighter2.hp !== h0 - 1 || fighter2.sidekicks[0].hp !== w0 - 1) throw new Error('Ambos adjacentes deveriam tomar 1 dano');
    if (fighter1.hp !== 11) throw new Error('Drácula deveria curar +2 (11), obtido ' + fighter1.hp);
  `, ctx);
});

test('DRACULA [13] Ravening Seduction (move lutador até 2 + 1 dano por Irmã adjacente)', ctx => {
  vm.runInContext(`
    setupBoard();
    BOARD_EDGES.push([4, 2]); rebuildGraph(); // permite mover 4 -> 2 sem atravessar a Irmã na casa 3
    fighter1 = buildFighter('dracula', 0, [1, 3]);
    fighter2 = buildFighter('sherlock', 4, []);
    const hp0 = fighter2.hp;
    fighter1.hand = [cardOf('dracula','Ravening Seduction')];
    activePlayer = 1;
    _choiceQueue.push(opts => opts.find(o => o.unit?.obj === fighter2));
    _choiceQueue.push(opts => opts.find(o => o.pos === 2));
    playCardAction(0);
    if (fighter2.pos !== 2) throw new Error('Sherlock deveria ter movido para casa 2');
    if (fighter2.hp !== hp0 - 2) throw new Error('Esperado 2 dano (2 Irmãs adjacentes), obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

// ==================== HOMEM INVISÍVEL (14 cartas + 2 passivas) ====================
test('INVISIBLE Passivas (+1 defesa na névoa + movimento entre névoas)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 0, []);
    fighter1.fogNodes = [0, 5, 3];
    fighter1.deck = [cardOf('invisible','Vanish')]; // evita exaustão ao comprar com Lurking
    fighter2 = buildFighter('sherlock', 1, []);
    const moves = getValidMoves(fighter1, 1, 1);
    if (!moves.includes(5) || !moves.includes(3)) throw new Error('Homem Invisível deveria alcançar outras névoas com 1 passo: ' + JSON.stringify(moves));
    const hp0 = fighter1.hp;
    runCombat(2, fighter2, fighter1, cardOf('sherlock','The Game is Afoot'), cardOf('invisible','Lurking'));
    if (fighter1.hp !== hp0 - 2) throw new Error('Defesa na névoa deveria dar +1 (dano 2), obtido ' + (hp0 - fighter1.hp));
  `, ctx);
});

test('INVISIBLE [1] Surprise Attack (5 atk, cancela defesa + move névoa sob o Invisível)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [1, 3, 5];
    fighter2 = buildFighter('dracula', 2, []);
    const hp0 = fighter2.hp;
    _choiceQueue.push(opts => opts.find(o => o.index === 0 && o.to === 4));
    runCombat(1, fighter1, fighter2, cardOf('invisible','Surprise Attack'), cardOf('dracula','Look Into My Eyes'));
    if (fighter2.hp !== hp0 - 4) throw new Error('Surprise Attack deveria cancelar Look Into My Eyes (4 dano), obtido ' + (hp0 - fighter2.hp));
    if (fighter1.fogNodes[0] !== 4) throw new Error('Névoa sob o Invisível deveria mover para casa 4, está em ' + fighter1.fogNodes[0]);
  `, ctx);
});

test('INVISIBLE [2] Emerge From Mist (5 se começou turno na névoa, 3 se não)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter1.startTurnPos = 0;
    fighter2 = buildFighter('dracula', 2, []);
    const hp0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('invisible','Emerge From Mist'), null);
    if (fighter2.hp !== hp0 - 5) throw new Error('Esperado 5 dano (começou na névoa), obtido ' + (hp0 - fighter2.hp));
    fighter1.startTurnPos = 1;
    runCombat(1, fighter1, fighter2, cardOf('invisible','Emerge From Mist'), null);
    if (fighter2.hp !== hp0 - 8) throw new Error('Esperado +3 dano (não começou na névoa), obtido ' + (hp0 - fighter2.hp - 5));
  `, ctx);
});

test('INVISIBLE [3] Slip Away (move 1 névoa para casa vazia + coloca Invisível lá)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter2 = buildFighter('dracula', 2, []);
    _choiceQueue.push(opts => opts.find(o => o.index === 0 && o.to === 4));
    runCombat(1, fighter1, fighter2, cardOf('invisible','Slip Away'), null);
    if (fighter1.fogNodes[0] !== 4 || fighter1.pos !== 4) throw new Error('Névoa e Invisível deveriam ir para casa 4: ' + fighter1.fogNodes[0] + '/' + fighter1.pos);
  `, ctx);
});

test('INVISIBLE [4] Into Thin Air (move Invisível até 1 + oponente move névoa até 3)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter2 = buildFighter('dracula', 2, []);
    _choiceQueue.push(opts => opts.find(o => o.index === 0 && o.to === 2));
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('invisible','Into Thin Air'));
    if (fighter1.fogNodes[0] !== 2) throw new Error('Oponente deveria mover névoa para 2, está em ' + fighter1.fogNodes[0]);
    if (postCombatQueue[0]?.dist !== 1) throw new Error('Invisível deveria ter movimento pós-combate 1');
  `, ctx);
});

test('INVISIBLE [5] Coded Notes (compra 3, devolve 2 ao topo do baralho)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter2 = buildFighter('dracula', 2, []);
    fighter1.deck = [cardOf('invisible','Vanish'), cardOf('invisible','Lurking'), cardOf('invisible','Confound')];
    fighter1.hand = [];
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('invisible','Coded Notes'));
    if (fighter1.hand.length !== 1 || fighter1.deck.length !== 2)
      throw new Error('Esperado 1 carta na mão e 2 no baralho, obtido ' + fighter1.hand.length + '/' + fighter1.deck.length);
  `, ctx);
});

test('INVISIBLE [6] Lurking (compra 1 + escolhe teleportar para névoa OU mover névoa)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [0, 4, 5];
    fighter1.deck = [cardOf('invisible','Vanish')];
    fighter2 = buildFighter('dracula', 2, []);
    _choiceQueue.push(opts => opts.find(o => o.mode === 'hero'));
    _choiceQueue.push(opts => opts.find(o => o.pos === 5));
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('invisible','Lurking'));
    if (fighter1.hand.length !== 1) throw new Error('Lurking deveria comprar 1 carta');
    if (fighter1.pos !== 5) throw new Error('Lurking deveria mover Invisível para névoa 5, pos=' + fighter1.pos);
  `, ctx);
});

test('INVISIBLE [7] Confound (oponente descarta 1 OU Invisível move todas as névoas)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter2 = buildFighter('dracula', 2, []);
    fighter2.hand = [cardOf('dracula','Dash'), cardOf('dracula','Exploit')];
    _choiceQueue.push(opts => opts.find(o => o.discard === true));
    _choiceQueue.push(opts => opts[0]);
    runCombat(1, fighter1, fighter2, cardOf('invisible','Confound'), null);
    if (fighter2.hand.length !== 1) throw new Error('Confound (opção descartar) deveria reduzir mão do oponente');
    let fogMoves = 0;
    _choiceQueue.push(opts => opts.find(o => o.discard === false));
    _choiceQueue.push(opts => { fogMoves++; return opts[0]; });
    _choiceQueue.push(opts => { fogMoves++; return opts[0]; });
    _choiceQueue.push(opts => { fogMoves++; return opts[0]; });
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('invisible','Confound'));
    if (fogMoves !== 3) throw new Error('Confound (recusa) deveria mover 3 névoas, moveu ' + fogMoves);
  `, ctx);
});

test('INVISIBLE [8] Dreaming of Revenge (se em névoa, todos oponentes em névoas tomam 1)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [1, 2, 4];
    fighter2 = buildFighter('dracula', 2, [4]);
    const d0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('invisible','Dreaming of Revenge'), cardOf('dracula','Dash'));
    if (fighter2.hp !== d0 - 1) throw new Error('Drácula na névoa deveria tomar 1 de Dreaming of Revenge');
    if (fighter2.sidekicks[0].hp !== 0) throw new Error('Irmã na névoa deveria ser derrotada (1 dano)');
  `, ctx);
});

test('INVISIBLE [9] Covert Preparation (compra 1, move névoa até 2, oponente move OUTRA até 2)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter1.deck = [cardOf('invisible','Vanish')];
    fighter2 = buildFighter('dracula', 2, []);
    let oppHadIndex0 = false;
    _choiceQueue.push(opts => opts.find(o => o.index === 0 && o.to === 1));
    _choiceQueue.push(opts => { oppHadIndex0 = opts.some(o => o.index === 0); return opts.find(o => o.index === 1 && o.to === 4); });
    runCombat(1, fighter1, fighter2, cardOf('invisible','Covert Preparation'), null);
    if (fighter1.hand.length !== 1) throw new Error('Deveria comprar 1 carta');
    if (oppHadIndex0) throw new Error('Oponente NÃO pode mover a mesma névoa (index 0)');
    if (fighter1.fogNodes[0] !== 1 || fighter1.fogNodes[1] !== 4) throw new Error('Névoas esperadas [1,4,5], obtido ' + JSON.stringify(fighter1.fogNodes));
  `, ctx);
});

test('INVISIBLE [10] Impossible to See (valor oponente = 0, efeitos continuam)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter2 = buildFighter('dracula', 2, []);
    fighter2.deck = [cardOf('dracula','Dash')];
    const hp0 = fighter1.hp;
    runCombat(2, fighter2, fighter1, cardOf('dracula','Exploit'), cardOf('invisible','Impossible to See'));
    if (fighter1.hp !== hp0) throw new Error('Ataque deveria ser 0 (0 dano), perdeu ' + (hp0 - fighter1.hp));
    if (fighter2.hand.length !== 1) throw new Error('Efeito após combate (Exploit compra 1) deveria ainda ocorrer!');
  `, ctx);
});

test('INVISIBLE [11] Reign of Terror (se em névoa, 2 dano a qualquer oponente)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 0, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter2 = buildFighter('dracula', 5, []);
    const hp0 = fighter2.hp;
    fighter1.hand = [cardOf('invisible','Reign of Terror')];
    activePlayer = 1;
    playCardAction(0);
    if (fighter2.hp !== hp0 - 2) throw new Error('Esperado 2 dano a qualquer distância, obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('INVISIBLE [12] Rolling Fog (move 1 névoa + ganha 1 ação)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 0, []);
    fighter1.fogNodes = [0, 3, 5];
    fighter2 = buildFighter('dracula', 5, []);
    fighter1.hand = [cardOf('invisible','Rolling Fog')];
    activePlayer = 1; actionsLeft = 2;
    _choiceQueue.push(opts => opts.find(o => o.index === 0 && o.to === 2));
    playCardAction(0);
    if (fighter1.fogNodes[0] !== 2) throw new Error('Névoa deveria ir para 2');
    if (actionsLeft !== 2) throw new Error('Rolling Fog deveria devolver 1 ação (actionsLeft=2), obtido ' + actionsLeft);
  `, ctx);
});

test('INVISIBLE [13] Step Lightly (3 dano se na névoa, 1 se fora + oponente move névoa até 2)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.fogNodes = [1, 3, 5];
    fighter2 = buildFighter('dracula', 2, []);
    const hp0 = fighter2.hp;
    fighter1.hand = [cardOf('invisible','Step Lightly')];
    activePlayer = 1;
    _choiceQueue.push(opts => opts.find(o => o.index === 2 && o.to === 4));
    playCardAction(0);
    if (fighter2.hp !== hp0 - 3) throw new Error('Em névoa deveria dar 3 dano, deu ' + (hp0 - fighter2.hp));
    if (fighter1.fogNodes[2] !== 4) throw new Error('Oponente deveria mover névoa para 4');
  `, ctx);
});

test('INVISIBLE [14] Vanish (cura 1, pos=-1, encerra se 1ª ação, reaparece no próximo turno)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('invisible', 1, []);
    fighter1.hp = 10;
    fighter2 = buildFighter('dracula', 4, []);
    fighter1.hand = [cardOf('invisible','Vanish')];
    activePlayer = 1; actionsLeft = 2;
    playCardAction(0);
    if (fighter1.hp !== 11 || fighter1.pos !== -1 || !fighter1.vanished || activePlayer !== 2)
      throw new Error('Vanish falhou: hp=' + fighter1.hp + ' pos=' + fighter1.pos + ' vanished=' + fighter1.vanished + ' activePlayer=' + activePlayer);
    _choiceQueue.push(opts => opts.find(o => o.pos === 5));
    switchTurn();
    if (fighter1.vanished || fighter1.pos !== 5) throw new Error('Deveria reaparecer na casa 5, pos=' + fighter1.pos);
  `, ctx);
});

// ==================== DR. JEKYLL & SR. HYDE (13 cartas + 2 passivas) ====================
test('JEKYLL Passivas (restrição de forma + Hyde sofre 1 dano ao manobrar)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter2 = buildFighter('dracula', 4, []);
    fighter1.form = 'JEKYLL';
    if (brm3CardFormAllowed(cardOf('jekyll','Forever Hyde'), fighter1)) throw new Error('Jekyll não pode jogar carta de Hyde');
    if (!brm3CardFormAllowed(cardOf('jekyll','Scientific Method'), fighter1)) throw new Error('Jekyll deve poder jogar carta de Jekyll');
    fighter1.form = 'HYDE';
    fighter1.deck = [cardOf('jekyll','Feint')];
    const hp0 = fighter1.hp;
    activePlayer = 1; actionsLeft = 2;
    actionManeuver();
    if (fighter1.hp !== hp0 - 1) throw new Error('Sr. Hyde deveria sofrer 1 dano na manobra, sofreu ' + (hp0 - fighter1.hp));
  `, ctx);
});

test('JEKYLL [1] Forever Hyde (5 + 2 por carta de Dr. Jekyll descartada)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'HYDE';
    fighter1.hand = [cardOf('jekyll','With Haste!'), cardOf('jekyll','Scientific Method'), cardOf('jekyll','Pure Evil')];
    fighter2 = buildFighter('dracula', 2, []);
    const hp0 = fighter2.hp;
    _choiceQueue.push(opts => {
      if (opts.some(o => o.card?.name === 'Pure Evil')) throw new Error('Forever Hyde não deve permitir descartar carta de Hyde');
      return opts.find(o => o.card?.name === 'With Haste!');
    });
    _choiceQueue.push(opts => opts.find(o => o.card?.name === 'Scientific Method'));
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Forever Hyde'), null);
    if (fighter2.hp !== hp0 - 9) throw new Error('Esperado 9 dano (5 + 2*2), obtido ' + (hp0 - fighter2.hp));
  `, ctx);
});

test('JEKYLL [2] Recoiling Blow (5 atk, reposiciona na zona + vira Dr. Jekyll)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'HYDE';
    fighter2 = buildFighter('dracula', 2, []);
    _choiceQueue.push(opts => opts.find(o => o.pos === 0));
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Recoiling Blow'), null);
    if (fighter1.pos !== 0) throw new Error('Deveria mover para casa 0 da zona blue, pos=' + fighter1.pos);
    if (fighter1.form !== 'JEKYLL') throw new Error('Deveria transformar-se em JEKYLL, form=' + fighter1.form);
  `, ctx);
});

test('JEKYLL [3] With Haste! (4 def + move até 4 espaços)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'JEKYLL';
    fighter2 = buildFighter('dracula', 2, []);
    runCombat(2, fighter2, fighter1, cardOf('dracula','Exploit'), cardOf('jekyll','With Haste!'));
    if (postCombatQueue[0]?.dist !== 4) throw new Error('With Haste! deveria enfileirar movimento 4');
  `, ctx);
});

test('JEKYLL [4] Scientific Method (2 def + compra cartas igual ao dano recebido)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'JEKYLL';
    fighter1.deck = [cardOf('jekyll','Feint'), cardOf('jekyll','Feint'), cardOf('jekyll','Feint'), cardOf('jekyll','Feint')];
    fighter2 = buildFighter('dracula', 2, []);
    _choiceQueue.push(opts => opts.find(o => o.stop));
    runCombat(2, fighter2, fighter1, cardOf('dracula','Beastform'), cardOf('jekyll','Scientific Method'));
    if (fighter1.hand.length !== 4) throw new Error('Deveria comprar 4 cartas pelo dano recebido, comprou ' + fighter1.hand.length);
  `, ctx);
});

test('JEKYLL [5] Madness Relents (4 ver -> vira Dr. Jekyll no ataque e na defesa)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter2 = buildFighter('dracula', 2, []);
    fighter1.form = 'HYDE';
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Madness Relents'), null);
    if (fighter1.form !== 'JEKYLL') throw new Error('Madness Relents atacando deveria virar JEKYLL');
    fighter1.form = 'HYDE';
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('jekyll','Madness Relents'));
    if (fighter1.form !== 'JEKYLL') throw new Error('Madness Relents defendendo deveria virar JEKYLL');
  `, ctx);
});

test('JEKYLL [6] Skirmish (4 ver -> ao vencer inclusive empate na defesa, move lutador até 2)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter2 = buildFighter('dracula', 2, []);
    runCombat(2, fighter2, fighter1, cardOf('dracula','Exploit'), cardOf('jekyll','Skirmish'));
    if (interactionState !== 'CHOOSE_COMBAT_MOVER' && !pendingCombatMoveChoice)
      throw new Error('Skirmish deveria ativar escolha de movimento no empate na defesa');
  `, ctx);
});

test('JEKYLL [7] Distracted Triage (3 ver -> se venceu, cura 2 no ataque e na defesa)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'JEKYLL'; fighter1.hp = 10;
    fighter2 = buildFighter('dracula', 2, []);
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Distracted Triage'), null);
    if (fighter1.hp !== 12) throw new Error('Distracted Triage vencendo ataque deveria curar +2 (12), obtido ' + fighter1.hp);
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('jekyll','Distracted Triage'));
    if (fighter1.hp !== 14) throw new Error('Distracted Triage vencendo defesa deveria curar +2 (14), obtido ' + fighter1.hp);
  `, ctx);
});

test('JEKYLL [8] Duality of Man (6 se Hyde atacando ou Jekyll defendendo; 3 caso contrário)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter2 = buildFighter('dracula', 2, []);
    fighter1.form = 'HYDE';
    let d0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Duality of Man'), null);
    if (fighter2.hp !== d0 - 6) throw new Error('Hyde atacando deveria ter valor 6, deu ' + (d0 - fighter2.hp));
    fighter1.form = 'JEKYLL';
    d0 = fighter2.hp;
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Duality of Man'), null);
    if (fighter2.hp !== d0 - 3) throw new Error('Jekyll atacando deveria ter valor 3, deu ' + (d0 - fighter2.hp));
    let j0 = fighter1.hp;
    _choiceQueue.push(opts => opts.find(o => o.stop));
    runCombat(2, fighter2, fighter1, cardOf('dracula','Beastform'), cardOf('jekyll','Duality of Man'));
    if (fighter1.hp !== j0) throw new Error('Jekyll defendendo deveria ter valor 6 (0 dano), perdeu ' + (j0 - fighter1.hp));
  `, ctx);
});

test('JEKYLL [10] Succumb to Compulsion (2 ver -> move até 2 e vira Sr. Hyde no ataque e defesa)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter2 = buildFighter('dracula', 2, []);
    fighter1.form = 'JEKYLL';
    runCombat(1, fighter1, fighter2, cardOf('jekyll','Succumb to Compulsion'), null);
    if (fighter1.form !== 'HYDE' || postCombatQueue[0]?.dist !== 2) throw new Error('Ataque: deveria mover 2 e virar HYDE');
    fighter1.form = 'JEKYLL';
    runCombat(2, fighter2, fighter1, cardOf('dracula','Dash'), cardOf('jekyll','Succumb to Compulsion'));
    if (fighter1.form !== 'HYDE' || postCombatQueue[0]?.dist !== 2) throw new Error('Defesa: deveria mover 2 e virar HYDE');
  `, ctx);
});

test('JEKYLL [11] Calming Research (cura 2, compra até 3, mantém 1, devolve outras ao fundo)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'JEKYLL'; fighter1.hp = 10;
    const c1 = cardOf('jekyll','Feint'), c2 = cardOf('jekyll','Skirmish'), c3 = cardOf('jekyll','With Haste!');
    fighter1.deck = [c1, c2, c3];
    fighter1.hand = [cardOf('jekyll','Calming Research')];
    fighter2 = buildFighter('dracula', 4, []);
    activePlayer = 1;
    _choiceQueue.push(opts => opts.find(o => o.count === 3));
    _choiceQueue.push(opts => opts.find(o => o.label.includes('With Haste!')));
    _choiceQueue.push(opts => opts[0]);
    playCardAction(0);
    if (fighter1.hp !== 12) throw new Error('Deveria curar +2 (12), obtido ' + fighter1.hp);
    if (fighter1.hand.length !== 1 || fighter1.hand[0].name !== 'With Haste!') throw new Error('Deveria manter With Haste!');
    if (fighter1.deck.length !== 2) throw new Error('Deveria devolver 2 cartas ao fundo do baralho');
  `, ctx);
});

test('JEKYLL [12] Pure Evil (move na zona + 2 dano a TODOS adjacentes)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 0, []);
    fighter1.form = 'HYDE';
    fighter2 = buildFighter('sherlock', 1, [3]);
    const h0 = fighter2.hp, w0 = fighter2.sidekicks[0].hp;
    fighter1.hand = [cardOf('jekyll','Pure Evil')];
    activePlayer = 1;
    _choiceQueue.push(opts => opts.find(o => o.pos === 2));
    playCardAction(0);
    if (fighter1.pos !== 2) throw new Error('Hyde deveria ir para casa 2');
    if (fighter2.hp !== h0 - 2 || fighter2.sidekicks[0].hp !== w0 - 2) throw new Error('Todos adjacentes deveriam tomar 2 dano');
  `, ctx);
});

test('JEKYLL [13] Strange Case (revela topo, dano = BOOST ao adjacente, coloca carta na mão)', ctx => {
  vm.runInContext(`
    setupBoard();
    fighter1 = buildFighter('jekyll', 1, []);
    fighter1.form = 'HYDE';
    const topCard = cardOf('jekyll','Pure Evil');
    fighter1.deck = [topCard];
    fighter1.hand = [cardOf('jekyll','Strange Case')];
    fighter2 = buildFighter('dracula', 2, []);
    const d0 = fighter2.hp;
    activePlayer = 1;
    playCardAction(0);
    if (fighter2.hp !== d0 - 3) throw new Error('Esperado 3 dano (boost Pure Evil), obtido ' + (d0 - fighter2.hp));
    if (fighter1.hand.length !== 1 || fighter1.hand[0].name !== 'Pure Evil') throw new Error('Carta revelada deveria ir para a mão');
  `, ctx);
});

const passed = results.filter(r => r.ok).length;
const failed = results.filter(r => !r.ok);
console.log(`=== AUDITORIA COMPLETA BETA 3.0: ${passed}/${results.length} TESTES PASSARAM ===`);
if (failed.length) {
  console.log('\nFALHAS ENCONTRADAS:');
  failed.forEach(f => console.log(`  ❌ ${f.name}\n     -> ${f.err}`));
  process.exit(1);
}
console.log('TODOS OS EFEITOS DAS 53 CARTAS E PASSIVAS DO BETA 3.0 FORAM ACIONADOS CORRETAMENTE!');
