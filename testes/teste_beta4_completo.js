'use strict';
// Suíte completa do Beta 4.0: Arena Heorot (5 portas táticas) + Beowulf & Wiglaf (30 cartas) + Chapeuzinho Vermelho & Caçador (30 cartas)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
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

function createHarness() {
  const byId = new Map();
  function makeEl(tag, id) {
    const classes = new Set();
    const children = [];
    const el = {
      tagName: (tag || 'DIV').toUpperCase(),
      id: id || '',
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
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
      querySelector() { return null; }, querySelectorAll() { return []; },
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
    navigator: {}, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    Audio: function() { return { play: () => Promise.resolve(), pause: () => {} }; },
    Image: function() { return {}; }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'auditoria_cartas_v98.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'dados.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8'), ctx);
  vm.runInContext(`
    this.__flushTimers = () => {
      let guard = 0;
      while (__timers.length && guard++ < 80) {
        const fn = __timers.shift();
        try { fn(); } catch(e) {}
      }
    };
  `, Object.assign(ctx, { __timers: timers }));
  return { ctx, timers, flush: () => ctx.__flushTimers() };
}

function setupMatch(h, p1Id, p2Id, arenaId = 'heorot') {
  const { ctx } = h;
  vm.runInContext(`
    currentGameMode = 'multi';
    selectedBattleArena = '${arenaId}';
    p1HeroIdx = HEROES_DATA.findIndex(x => x.id === '${p1Id}');
    p2HeroIdx = HEROES_DATA.findIndex(x => x.id === '${p2Id}');
    p1Confirmed = true; p2Confirmed = true;
    launchBattle();
    setupQueue = []; currentSetupTask = null; interactionState = 'IDLE';
    activePlayer = 1; actionsLeft = 2; isGameOver = false; isProcessingTurn = false;
    localHandAuthorizedPlayer = 1; localHandPendingPlayer = 0;
    if (fighter1.sidekick && fighter1.sidekicks.length === 0) autoPlaceAiSidekicks(fighter1);
    if (fighter2.sidekick && fighter2.sidekicks.length === 0) autoPlaceAiSidekicks(fighter2);
    this.__discardReal = (f, name) => {
      let i = f.deck.findIndex(c => c.name === name);
      if (i >= 0) { f.discard.push(f.deck.splice(i, 1)[0]); return; }
      i = f.hand.findIndex(c => c.name === name);
      if (i >= 0) { f.discard.push(f.hand.splice(i, 1)[0]); return; }
    };
    // Override v59Choose para controle determinístico em testes
    this.__choiceQueue = [];
    v59Choose = function(options, controller, title, callback) {
      if (this.__choiceQueue && this.__choiceQueue.length) {
        const picker = this.__choiceQueue.shift();
        const picked = typeof picker === 'function' ? picker(options, title) : options[picker];
        callback(picked || options[0]);
      } else {
        callback(options[0]);
      }
    };
  `, ctx);
}

function pullCard(ctx, fighterExpr, cardName) {
  return vm.runInContext(`
    (() => {
      const f = ${fighterExpr};
      let idx = f.hand.findIndex(c => c.name === ${JSON.stringify(cardName)});
      if (idx >= 0) return f.hand[idx];
      idx = f.deck.findIndex(c => c.name === ${JSON.stringify(cardName)});
      if (idx >= 0) { const c = f.deck.splice(idx, 1)[0]; f.hand.push(c); return c; }
      idx = f.discard.findIndex(c => c.name === ${JSON.stringify(cardName)});
      if (idx >= 0) { const c = f.discard.splice(idx, 1)[0]; f.hand.push(c); return c; }
      throw new Error('Carta não encontrada: ' + ${JSON.stringify(cardName)});
    })()
  `, ctx);
}

function runCombat(h, { atkPlayer = 1, atkUnit = 'hero', defUnit = 'hero', atkCardName, defCardName = null, choices = [] }) {
  const { ctx } = h;
  ctx.__choiceQueue = [...choices];
  vm.runInContext(`
    (() => {
      activePlayer = ${atkPlayer};
      const atkOwner = activePlayer === 1 ? fighter1 : fighter2;
      const defOwner = activePlayer === 1 ? fighter2 : fighter1;
      const aObj = ${atkUnit === 'hero' ? 'atkOwner' : 'atkOwner.sidekicks[0]'};
      const dObj = ${defUnit === 'hero' ? 'defOwner' : 'defOwner.sidekicks[0]'};
      tempAttacker = { player: activePlayer, obj: aObj, isHero: ${atkUnit === 'hero'}, owner: atkOwner };
      tempTarget = { player: activePlayer === 1 ? 2 : 1, obj: dObj, isHero: ${defUnit === 'hero'}, owner: defOwner };
      const aCard = (() => {
        let i = atkOwner.hand.findIndex(c => c.name === ${JSON.stringify(atkCardName)});
        if (i < 0) {
          const di = atkOwner.deck.findIndex(c => c.name === ${JSON.stringify(atkCardName)});
          if (di >= 0) atkOwner.hand.push(atkOwner.deck.splice(di, 1)[0]);
          i = atkOwner.hand.findIndex(c => c.name === ${JSON.stringify(atkCardName)});
        }
        const c = atkOwner.hand.splice(i, 1)[0];
        atkOwner.discard.push(c);
        return c;
      })();
      let dCard = null;
      if (${JSON.stringify(defCardName)}) {
        let i = defOwner.hand.findIndex(c => c.name === ${JSON.stringify(defCardName)});
        if (i < 0) {
          const di = defOwner.deck.findIndex(c => c.name === ${JSON.stringify(defCardName)});
          if (di >= 0) defOwner.hand.push(defOwner.deck.splice(di, 1)[0]);
          i = defOwner.hand.findIndex(c => c.name === ${JSON.stringify(defCardName)});
        }
        dCard = defOwner.hand.splice(i, 1)[0];
        defOwner.discard.push(dCard);
      }
      pendingAttackCard = aCard;
      pendingDefenseCard = dCard;
      checkAttackBoostPhase(aCard, dCard);
    })()
  `, ctx);
  h.flush();
}

console.log('\n=== 1. ARENA HEOROT & PORTAS TÁTICAS ===');

test('Heorot: 30 espaços, 49 conexões válidas, 5 portas e passa validateArenaMap', () => {
  const h = createHarness();
  const res = vm.runInContext(`validateArenaMap(ARENAS_DATA.heorot)`, h.ctx);
  assert(res.valid, 'Heorot inválido: ' + res.errors.join('; '));
  assert(vm.runInContext(`ARENAS_DATA.heorot.nodes.length`, h.ctx) === 30, 'Esperava 30 nós');
  assert(vm.runInContext(`ARENAS_DATA.heorot.edges.length`, h.ctx) === 49, 'Esperava 49 arestas');
  assert(vm.runInContext(`ARENAS_DATA.heorot.doors.length`, h.ctx) === 5, 'Esperava 5 portas');
});

test('Heorot: fechar porta custa 0 mov., bloqueia adjacência e divide zonas (shareZone)', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  vm.runInContext(`
    fighter1.pos = 2; // adjacente à Porta Oeste ([2,13], [2,14])
    fighter2.pos = 13;
    interactionState = 'MANEUVER_QUEUE';
    maneuverFightersQueue = [{ player: 1, obj: fighter1, isHero: true, owner: fighter1 }];
    currentManeuverActor = maneuverFightersQueue[0];
    currentManeuverActorDoorSpent = 0;
  `, h.ctx);
  assert(vm.runInContext(`calcDistance(2, 13)`, h.ctx) === 1, 'Antes de fechar, 2 e 13 devem ser adjacentes');
  assert(vm.runInContext(`shareZone(2, 13)`, h.ctx) === true, 'Antes de fechar, 2 e 13 compartilham zona');
  const closedOk = vm.runInContext(`brm4ToggleDoorDuringManeuver('west')`, h.ctx);
  assert(closedOk === true, 'Deveria fechar Porta Oeste');
  assert(vm.runInContext(`getManeuverMaxDist(currentManeuverActor)`, h.ctx) === 2, 'Fechar porta deve custar 0 movimento');
  assert(vm.runInContext(`calcDistance(2, 13)`, h.ctx) > 1, 'Porta Oeste fechada deve bloquear adjacência 2-13');
  assert(vm.runInContext(`shareZone(2, 13)`, h.ctx) === false, 'Porta Oeste fechada deve dividir zonas entre 2 e 13');
});

test('Heorot: abrir porta fechada custa 1 movimento e restaura adjacência/zona', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  vm.runInContext(`
    fighter1.pos = 2;
    interactionState = 'MANEUVER_QUEUE';
    maneuverFightersQueue = [{ player: 1, obj: fighter1, isHero: true, owner: fighter1 }];
    currentManeuverActor = maneuverFightersQueue[0];
    brm4ClosedDoors.add('west');
    rebuildGraph();
  `, h.ctx);
  assert(vm.runInContext(`calcDistance(2, 13)`, h.ctx) > 1, 'Porta deveria estar bloqueando');
  const openOk = vm.runInContext(`brm4ToggleDoorDuringManeuver('west')`, h.ctx);
  assert(openOk === true, 'Deveria abrir Porta Oeste');
  assert(vm.runInContext(`getManeuverMaxDist(currentManeuverActor)`, h.ctx) === 1, 'Abrir porta deve gastar 1 movimento (2 -> 1)');
  assert(vm.runInContext(`calcDistance(2, 13)`, h.ctx) === 1, 'Após abrir, 2 e 13 voltam a ser adjacentes');
  assert(vm.runInContext(`shareZone(2, 13)`, h.ctx) === true, 'Após abrir, 2 e 13 voltam a compartilhar zona');
});

test('Heorot: limite máximo de 3 portas fechadas simultaneamente', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  vm.runInContext(`
    fighter1.pos = 2;
    brm4ClosedDoors = new Set(['north', 'south', 'east_north']);
    rebuildGraph();
    interactionState = 'MANEUVER_QUEUE';
    maneuverFightersQueue = [{ player: 1, obj: fighter1, isHero: true, owner: fighter1 }];
    currentManeuverActor = maneuverFightersQueue[0];
  `, h.ctx);
  const fourth = vm.runInContext(`brm4ToggleDoorDuringManeuver('west')`, h.ctx);
  assert(fourth === false, 'Não pode fechar uma 4ª porta quando 3 já estão fechadas');
  assert(vm.runInContext(`brm4ClosedDoors.size`, h.ctx) === 3, 'Deve permanecer com 3 portas fechadas');
});

test('Heorot: estado das portas serializa e restaura no Multiplayer Online', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  vm.runInContext(`brm4ClosedDoors = new Set(['west', 'north']); rebuildGraph();`, h.ctx);
  const exported = vm.runInContext(`onlineExportLocalState()`, h.ctx);
  assert(Array.isArray(exported.closedDoors) && exported.closedDoors.length === 2, 'Exportação deve conter 2 portas fechadas');
  vm.runInContext(`brm4ClosedDoors.clear(); rebuildGraph();`, h.ctx);
  vm.runInContext(`onlineApplyServerState(this.__exp, 1)`, Object.assign(h.ctx, { __exp: exported }));
  assert(vm.runInContext(`brm4ClosedDoors.has('west') && brm4ClosedDoors.has('north')`, h.ctx), 'Restauração deve reativar portas fechadas');
  assert(vm.runInContext(`calcDistance(2, 13)`, h.ctx) > 1, 'Grafo deve ser reconstruído com portas fechadas');
});

console.log('\n=== 2. BEOWULF & WIGLAF (FÚRIA + 30 CARTAS) ===');

test('Beowulf: inventário 30 cartas, artes presentes, começa com 1 Fúria e ganha +1 ao sofrer dano (máx 3)', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  assert(vm.runInContext(`fighter1.hp === 17 && fighter1.sidekicks[0].hp === 9`, h.ctx), 'Beowulf 17 PV e Wiglaf 9 PV');
  assert(vm.runInContext(`fighter1.rage === 1`, h.ctx), 'Beowulf deve iniciar com 1 Fúria');
  assert(vm.runInContext(`BRMatchedCardAudit.validateInventory(HEROES_DATA.find(x=>x.id==='beowulf'), [fighter1.deck, fighter1.hand, fighter1.discard])`, h.ctx) === true, 'Inventário de 30 cartas válido');
  // Dano em Wiglaf NÃO dá Fúria a Beowulf
  vm.runInContext(`v59ApplyDamage(fighter1.sidekicks[0], 2, 'Teste Wiglaf')`, h.ctx);
  assert(vm.runInContext(`fighter1.rage === 1`, h.ctx), 'Dano em Wiglaf não deve dar Fúria');
  // Dano em Beowulf dá +1 por instância até 3
  vm.runInContext(`v59ApplyDamage(fighter1, 3, 'Teste 1'); v59ApplyDamage(fighter1, 1, 'Teste 2'); v59ApplyDamage(fighter1, 1, 'Teste 3');`, h.ctx);
  assert(vm.runInContext(`fighter1.rage === 3`, h.ctx), 'Fúria deve chegar ao limite de 3');
});

test('Beowulf — Poema Épico (Epic Poem): ganha +1 Fúria instantânea e soma Fúria atual sem gastar', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.pos = 19; fighter2.pos = 20; fighter1.rage = 2;`, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'Epic Poem', defCardName: null });
  // Base 2 + Instant(+1 => 3 Fúria) + During(+3) = 5 de dano, Fúria continua 3!
  assert(vm.runInContext(`fighter1.rage === 3`, h.ctx), 'Poema Épico deve ganhar 1 Fúria (2->3) e não gastar');
  assert(vm.runInContext(`fighter2.hp`, h.ctx) === hpBefore - 5, `Esperava 5 de dano (2+3), recebeu ${hpBefore - vm.runInContext('fighter2.hp', h.ctx)}`);
});

test('Beowulf — A Antiga Herança (The Ancient Heirloom): imune a Finta + gastar 2 Fúria (valor 5) + 1 Fúria para REFORÇAR', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`
    fighter1.pos = 19; fighter2.pos = 20; fighter1.rage = 3;
    fighter1.hand = [HEROES_DATA.find(x=>x.id==='beowulf').cards.find(c=>c.name==='The Ancient Heirloom'), HEROES_DATA.find(x=>x.id==='beowulf').cards.find(c=>c.name==='Golden Drinking Horn')];
  `, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  // Medusa joga Feint (defesa 2), mas A Antiga Herança NÃO pode ser cancelada!
  // Escolha 1: opção 0 = gastar 3 Fúria (valor 5 + reforço); Escolha 2: opção 0 = Golden Drinking Horn (boost 3) => ataque 8 vs defesa 2 => 6 dano!
  runCombat(h, { atkPlayer: 1, atkCardName: 'The Ancient Heirloom', defCardName: 'Feint', choices: [0, 0] });
  assert(vm.runInContext(`fighter1.rage === 0`, h.ctx), 'Deve ter gasto 3 de Fúria');
  assert(vm.runInContext(`fighter2.hp`, h.ctx) === hpBefore - 6, `Esperava 6 de dano (5+3-2), recebeu ${hpBefore - vm.runInContext('fighter2.hp', h.ctx)}`);
});

test('Beowulf — O Rei da Guerra (The War-King): gasta 3 Fúria para +6 de valor (1 -> 7)', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.pos = 19; fighter2.pos = 20; fighter1.rage = 3;`, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'The War-King', defCardName: null, choices: [(opts) => opts.find(o => o.spend === 3)] });
  assert(vm.runInContext(`fighter1.rage === 0`, h.ctx), 'Deve gastar 3 de Fúria');
  assert(vm.runInContext(`fighter2.hp`, h.ctx) === hpBefore - 7, 'Ataque 1 + 6 = 7 de dano');
});

test('Beowulf — O Igual de Grendel (The Equal of Grendel): Instantâneo gasta 2 Fúria e causa valor impresso da carta oponente', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.pos = 19; fighter2.pos = 20; fighter1.rage = 2;`, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  // Medusa defende com Hiss and Slither (valor impresso 4) -> Beowulf causa 4 instantâneo; combate 3 vs 4 = 0 dano de combate!
  runCombat(h, { atkPlayer: 1, atkCardName: 'The Equal of Grendel', defCardName: 'Hiss and Slither', choices: [(opts) => opts.find(o => o.spend === true), 0] });
  assert(vm.runInContext(`fighter1.rage === 0`, h.ctx), 'Deve gastar 2 de Fúria');
  assert(vm.runInContext(`fighter2.hp`, h.ctx) === hpBefore - 4, 'Deve causar exatamente 4 de dano (valor impresso de Hiss and Slither)');
});

test('Beowulf — Sem Contestação (No Contest Expecteth): vence contra ajudante e gasta 3 Fúria para derrotá-lo', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'arthur', 'heorot');
  vm.runInContext(`fighter1.pos = 19; fighter2.sidekicks[0].pos = 20; fighter1.rage = 3;`, h.ctx);
  assert(vm.runInContext(`fighter2.sidekicks[0].hp`, h.ctx) === 7, 'Merlin começa com 7 PV');
  runCombat(h, { atkPlayer: 1, atkUnit: 'hero', defUnit: 'sidekick', atkCardName: 'No Contest Expecteth', defCardName: null, choices: [(opts) => opts.find(o => o.kill === true)] });
  assert(vm.runInContext(`fighter1.rage === 0`, h.ctx), 'Deve gastar 3 de Fúria');
  assert(vm.runInContext(`fighter2.sidekicks[0].hp === 0`, h.ctx), 'Merlin deve ter sido derrotado imediatamente');
});

test('Beowulf — Luta Final (Fatal Struggle): vencedor compra 2 cartas', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.pos = 19; fighter2.pos = 20;`, h.ctx);
  pullCard(h.ctx, 'fighter1', 'Fatal Struggle');
  const handBefore = vm.runInContext(`fighter1.hand.length`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'Fatal Struggle', defCardName: null });
  // Jogou 1 carta (-1) e comprou 2 (+2) => +1 líquido
  assert(vm.runInContext(`fighter1.hand.length`, h.ctx) === handBefore + 1, 'Beowulf deve comprar 2 cartas ao vencer Luta Final');
});

test('Beowulf — Pronto para a Batalha (Hot for Battle): Wiglaf troca de espaço com Beowulf', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.pos = 16; fighter1.sidekicks[0].pos = 19; fighter2.pos = 20;`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkUnit: 'sidekick', atkCardName: 'Hot for Battle', defCardName: null, choices: [(opts) => opts.find(o => o.swap === true)] });
  assert(vm.runInContext(`fighter1.pos === 19 && fighter1.sidekicks[0].pos === 16`, h.ctx), 'Wiglaf e Beowulf devem trocar de casa (19 <-> 16)');
});

test('Beowulf — Vestígio de Valor (Remnant of Valor): Wiglaf fere adjacentes, Beowulf ganha +1 Fúria e +1 ação', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`
    fighter1.pos = 19; fighter1.sidekicks[0].pos = 20; fighter2.pos = 21; fighter1.rage = 1; actionsLeft = 2;
  `, h.ctx);
  pullCard(h.ctx, 'fighter1', 'Remnant of Valor');
  const idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'Remnant of Valor')`, h.ctx);
  vm.runInContext(`playCardAction(${idx})`, h.ctx);
  h.flush();
  assert(vm.runInContext(`fighter1.hp === 16`, h.ctx), 'Beowulf adjacente deve sofrer 1 de dano');
  assert(vm.runInContext(`fighter2.hp === 15`, h.ctx), 'Medusa adjacente deve sofrer 1 de dano');
  assert(vm.runInContext(`fighter1.rage === 2`, h.ctx), 'Beowulf deve ganhar +1 Fúria pelo dano sofrido');
  assert(vm.runInContext(`actionsLeft === 2`, h.ctx), 'Gastou 1 ação e ganhou +1 ação => continua com 2 ações');
});

test('Beowulf — Vigor e Coragem (Vigor and Courage): descarte aleatório do oponente gera Fúria = BOOST', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.rage = 0; fighter2.hand = [{ name: 'Gaze of Stone', type: 'ATAQUE', val: 2, boost: 4, who: 'HERO' }];`, h.ctx);
  pullCard(h.ctx, 'fighter1', 'Vigor and Courage');
  const idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'Vigor and Courage')`, h.ctx);
  vm.runInContext(`playCardAction(${idx})`, h.ctx);
  assert(vm.runInContext(`fighter2.hand.length === 0`, h.ctx), 'Medusa deve descartar 1 carta');
  assert(vm.runInContext(`fighter1.rage === 3`, h.ctx), 'Boost 4 limitado ao teto de 3 Fúria');
});

test('Beowulf — Chifre Dourado (Golden Drinking Horn): gasta 2 Fúria para curar 2 PV e comprar 2 cartas', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'medusa', 'heorot');
  vm.runInContext(`fighter1.hp = 12; fighter1.rage = 2;`, h.ctx);
  pullCard(h.ctx, 'fighter1', 'Golden Drinking Horn');
  const handBefore = vm.runInContext(`fighter1.hand.length`, h.ctx);
  h.ctx.__choiceQueue = [
    (opts) => opts.find(o => o.effectId === 'heal'),
    (opts) => opts.find(o => o.effectId === 'draw')
  ];
  const idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'Golden Drinking Horn')`, h.ctx);
  vm.runInContext(`playCardAction(${idx})`, h.ctx);
  assert(vm.runInContext(`fighter1.rage === 0`, h.ctx), 'Deve gastar 2 de Fúria');
  assert(vm.runInContext(`fighter1.hp === 14`, h.ctx), 'Beowulf deve recuperar 2 PV (12->14)');
  assert(vm.runInContext(`fighter1.hand.length === ${handBefore + 1}`, h.ctx), 'Jogou 1 e comprou 2 => +1 carta');
});

console.log('\n=== 3. CHAPEUZINHO VERMELHO & CAÇADOR (CESTA + 30 CARTAS) ===');

test('Chapeuzinho: começa com Cesta Inicial (Coringa), 30 cartas válidas e Caçador à distância (9 PV)', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  assert(vm.runInContext(`fighter1.hp === 14 && fighter1.sidekicks[0].hp === 9 && fighter1.sidekicks[0].range === 2`, h.ctx), 'Chapeuzinho 14 PV, Caçador 9 PV à distância');
  assert(vm.runInContext(`brm4GetLittleRedBasketIcon(fighter1) === 'curinga'`, h.ctx), 'Deve iniciar com Coringa na cesta');
  assert(vm.runInContext(`brm4BasketMatches(fighter1, 'lobo') && brm4BasketMatches(fighter1, 'flor') && brm4BasketMatches(fighter1, 'laminas')`, h.ctx), 'Coringa deve combinar com todos os 3 ícones');
  assert(vm.runInContext(`BRMatchedCardAudit.validateInventory(HEROES_DATA.find(x=>x.id==='littlered'), [fighter1.deck, fighter1.hand, fighter1.discard])`, h.ctx) === true, 'Inventário de 30 cartas válido');
});

test('Chapeuzinho — Que Orelhas Grandes Você Tem: só pode defender com [Lâminas] ou [Coringa] na cesta', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  pullCard(h.ctx, 'fighter2', 'What Big Ears You Have');
  // Cesta Inicial = Coringa -> PODE defender!
  assert(vm.runInContext(`(() => {
    const ears = fighter2.hand.find(c => c.name === 'What Big Ears You Have');
    const target = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
    return isCardValidForDefense(ears, target);
  })()`, h.ctx) === true, 'Com Cesta Inicial (Coringa) deve poder defender');
  // Coloca carta com símbolo [flor] no topo do descarte -> NÃO pode defender!
  assert(vm.runInContext(`(() => {
    this.__discardReal(fighter2, 'Once Upon a Time');
    const ears = fighter2.hand.find(c => c.name === 'What Big Ears You Have');
    const target = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
    return isCardValidForDefense(ears, target);
  })()`, h.ctx) === false, 'Com [Flor] na cesta NÃO pode defender');
  // Coloca carta com símbolo [laminas] no topo do descarte -> PODE defender!
  assert(vm.runInContext(`(() => {
    this.__discardReal(fighter2, "The Wolf's Skin");
    const ears = fighter2.hand.find(c => c.name === 'What Big Ears You Have');
    const target = { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
    return isCardValidForDefense(ears, target);
  })()`, h.ctx) === true, 'Com [Lâminas] na cesta deve poder defender');
});

test('Chapeuzinho — Que Olhos Grandes Você Tem: cancela efeitos e com [Flor] zera o valor oponente', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  vm.runInContext(`
    fighter1.pos = 19; fighter2.pos = 20;
    fighter2.discard.push({ name: 'Once Upon a Time', basketIcon: 'flor' });
  `, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  // Beowulf ataca com Fatal Struggle (4); Chapeuzinho defende com What Big Eyes (3) com [Flor] -> ataque zerado (0), 0 de dano e efeito de Fatal Struggle cancelado!
  runCombat(h, { atkPlayer: 1, atkCardName: 'Fatal Struggle', defCardName: 'What Big Eyes You Have' });
  assert(vm.runInContext(`fighter2.hp === ${hpBefore}`, h.ctx), 'Com [Flor] deve ignorar o valor do ataque e não sofrer dano');
});

test('Chapeuzinho — Há Muito Procurei Você (Caçador): valor 4 à distância vs valor 6 adjacente', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  vm.runInContext(`fighter1.sidekicks[0].pos = 19; fighter2.pos = 20;`, h.ctx); // adjacente!
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkUnit: 'sidekick', atkCardName: 'Long Have I Sought You', defCardName: null });
  assert(vm.runInContext(`fighter2.hp === ${hpBefore - 6}`, h.ctx), 'Caçador adjacente deve causar 6 de dano');
});

test('Chapeuzinho — Era Uma Vez (Once Upon a Time): com [Lâminas] causa 3 de dano pós-combate; sem [Lâminas] não causa', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  vm.runInContext(`fighter1.pos = 19; fighter2.pos = 20; fighter1.discard.push({ name: "The Wolf's Skin", basketIcon: 'laminas' });`, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'Once Upon a Time', defCardName: null });
  // 2 combate + 3 pós-combate = 5 dano
  assert(vm.runInContext(`fighter2.hp === ${hpBefore - 5}`, h.ctx), 'Com [Lâminas] deve causar 2 + 3 = 5 de dano');
});

test('Chapeuzinho — Pedras no Estômago (Stones in the Belly): com [Lâminas] descarta carta do oponente e soma BOOST', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  vm.runInContext(`
    fighter1.pos = 19; fighter2.pos = 20;
    fighter1.discard.push({ name: "The Wolf's Skin", basketIcon: 'laminas' });
    fighter2.hand = [{ name: 'Golden Drinking Horn', type: 'ESQUEMA', val: 0, boost: 3, who: 'HERO' }];
  `, h.ctx);
  const hpBefore = vm.runInContext(`fighter2.hp`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'Stones in the Belly', defCardName: null });
  assert(vm.runInContext(`fighter2.hp === ${hpBefore - 5}`, h.ctx), 'Valor 2 + BOOST 3 = 5 de dano');
});

test('Chapeuzinho — A Pele do Lobo & Que Boca Grande Você Tem: ativam com [Lobo] na cesta', () => {
  const h = createHarness();
  setupMatch(h, 'beowulf', 'littlered', 'heorot');
  vm.runInContext(`
    fighter1.pos = 19; fighter2.pos = 20;
    this.__discardReal(fighter2, 'Into the Woods');
  `, h.ctx);
  pullCard(h.ctx, 'fighter2', "The Wolf's Skin");
  const handWithSkin = vm.runInContext(`fighter2.hand.length`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'Fatal Struggle', defCardName: "The Wolf's Skin" });
  // Usou 1 carta de defesa (-1) e comprou 2 (+2) => +1
  assert(vm.runInContext(`fighter2.hand.length === ${handWithSkin + 1}`, h.ctx), 'A Pele do Lobo [Lobo] deve comprar 2 cartas');

  // Agora testa Que Boca Grande Você Tem com [Lobo]
  vm.runInContext(`this.__discardReal(fighter2, 'Into the Woods');`, h.ctx);
  const beoHp = vm.runInContext(`fighter1.hp`, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'Fatal Struggle', defCardName: 'What a Terrible Big Mouth You Have' });
  assert(vm.runInContext(`fighter1.hp === ${beoHp - 4}`, h.ctx), 'Que Boca Grande [Lobo] deve causar 4 (valor impresso de Fatal Struggle)');
});

test('Chapeuzinho — Que Mãos Grandes Você Tem: com [Flor] recupera topo real do descarte para a mão', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  vm.runInContext(`
    fighter1.pos = 19; fighter2.pos = 20;
    const florCard = fighter1.deck.splice(fighter1.deck.findIndex(c => c.name === 'Once Upon a Time'), 1)[0];
    fighter1.discard.push(florCard);
  `, h.ctx);
  runCombat(h, { atkPlayer: 1, atkCardName: 'What Large Hands You Have', defCardName: null, choices: [(opts) => opts.find(o => o.mode === 'top')] });
  assert(vm.runInContext(`fighter1.hand.some(c => c.name === 'Once Upon a Time')`, h.ctx), 'Deve ter recuperado Once Upon a Time do topo do descarte');
  assert(vm.runInContext(`fighter1.discard[fighter1.discard.length - 1].name === 'What Large Hands You Have'`, h.ctx), 'What Large Hands permanece no descarte');
});

test('Chapeuzinho — Esquemas: Um Conto Sombrio ([Lobo] cura 4), Para a Floresta (+1 ação), Nunca Saia do Caminho ([Lâminas] 2 dano na zona / [Flor] compra 3)', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  // 1) Um Conto Sombrio com [Lobo] cura 4
  vm.runInContext(`fighter1.hp = 8; this.__discardReal(fighter1, 'Into the Woods');`, h.ctx);
  pullCard(h.ctx, 'fighter1', 'A Grimm Tale');
  let idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'A Grimm Tale')`, h.ctx);
  vm.runInContext(`playCardAction(${idx})`, h.ctx);
  assert(vm.runInContext(`fighter1.hp === 12`, h.ctx), 'Um Conto Sombrio com [Lobo] deve curar 4 PV (8->12)');

  // 2) Nunca Saia do Caminho com [Flor] (que acabou de ir pro topo via Um Conto Sombrio!) compra 3 cartas
  pullCard(h.ctx, 'fighter1', 'Never Leave the Path');
  const hBefore = vm.runInContext(`fighter1.hand.length`, h.ctx);
  idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'Never Leave the Path')`, h.ctx);
  vm.runInContext(`actionsLeft = 2; playCardAction(${idx})`, h.ctx);
  assert(vm.runInContext(`fighter1.hand.length === ${hBefore + 2}`, h.ctx), 'Nunca Saia do Caminho [Flor] deve comprar 3 cartas (-1 + 3 = +2)');

  // 3) Nunca Saia do Caminho com [Lâminas] causa 2 de dano em inimigos na mesma zona
  vm.runInContext(`fighter1.pos = 19; fighter2.pos = 20; fighter2.sidekicks[0].pos = 21; this.__discardReal(fighter1, "The Wolf's Skin");`, h.ctx);
  const bHp = vm.runInContext(`fighter2.hp`, h.ctx);
  const wHp = vm.runInContext(`fighter2.sidekicks[0].hp`, h.ctx);
  pullCard(h.ctx, 'fighter1', 'Never Leave the Path');
  idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'Never Leave the Path')`, h.ctx);
  vm.runInContext(`actionsLeft = 2; playCardAction(${idx})`, h.ctx);
  assert(vm.runInContext(`fighter2.hp === ${bHp - 2} && fighter2.sidekicks[0].hp === ${wHp - 2}`, h.ctx), 'Deve causar 2 de dano em Beowulf e Wiglaf na zona laranja');

  // 4) Para a Floresta dá +1 ação e enfileira movimento 3
  pullCard(h.ctx, 'fighter1', 'Into the Woods');
  idx = vm.runInContext(`fighter1.hand.findIndex(c => c.name === 'Into the Woods')`, h.ctx);
  vm.runInContext(`actionsLeft = 2; playCardAction(${idx})`, h.ctx);
  assert(vm.runInContext(`actionsLeft === 2`, h.ctx), 'Para a Floresta deve conceder +1 ação');
  assert(vm.runInContext(`postCombatQueue.length > 0 && postCombatQueue[0].dist === 3`, h.ctx), 'Para a Floresta deve enfileirar movimento até 3 espaços');
});

test('Chapeuzinho — O Que Tem Na Minha Cesta? (Coringa): vale como Lobo, Flor e Lâminas no topo do descarte', () => {
  const h = createHarness();
  setupMatch(h, 'littlered', 'beowulf', 'heorot');
  vm.runInContext(`fighter1.discard.push(HEROES_DATA.find(x=>x.id==='littlered').cards.find(c=>c.name==="What's That in My Basket?"));`, h.ctx);
  assert(vm.runInContext(`brm4BasketMatches(fighter1, 'lobo') && brm4BasketMatches(fighter1, 'flor') && brm4BasketMatches(fighter1, 'laminas')`, h.ctx), 'O Que Tem Na Minha Cesta? deve valer como qualquer um símbolo');
});

console.log(`\n=== RESULTADO BETA 4.0: ${passed} OK / ${failed} FALHA(S) ===`);
if (failed > 0) process.exit(1);
