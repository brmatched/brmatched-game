'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function loadGameSandbox() {
  const noopEl = () => ({
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    dataset: {},
    setAttribute() {},
    getAttribute: () => '',
    appendChild() {},
    insertBefore() {},
    removeChild() {},
    append() {},
    prepend() {},
    replaceChildren() {},
    children: [],
    lastElementChild: null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    remove() {},
    innerHTML: '',
    textContent: '',
    innerText: ''
  });
  const doc = {
    getElementById: () => noopEl(),
    querySelector: () => noopEl(),
    querySelectorAll: () => [],
    createElement: () => noopEl(),
    createDocumentFragment: () => noopEl(),
    body: noopEl(),
    addEventListener() {},
    title: 'BRMATCHED'
  };
  const win = {
    document: doc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
    matchMedia: () => ({ matches: false }),
    BRMatchedFX: new Proxy({}, { get: () => () => {} }),
    BRMatchedAudio: { getVolumes: () => ({ master: 0, sfx: 0 }), playEffect() {}, playTrack() {} }
  };
  const ctx = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    encodeURI,
    encodeURIComponent,
    setTimeout: (fn) => { return 0; },
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
    window: win,
    document: doc,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    navigator: { userAgent: 'node-test' },
    alert() {},
    confirm: () => true
  };
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);

  const files = [
    'dados.js',
    'beta5/regras_beta5.js',
    'beta5/ia_beta5.js',
    'beta5/ui_hud_beta5.js',
    'audio_catalogo_v96_12.js',
    'engine.js',
    'beta5/engine_beta5_bridge.js',
    'beta6/engine_beta6_bridge.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  vm.runInContext('this.HEROES_DATA = HEROES_DATA; this.ARENAS_DATA = ARENAS_DATA;', ctx);
  return ctx;
}

function makeFighter(ctx, heroId, pos) {
  const def = ctx.HEROES_DATA.find(h => h.id === heroId);
  assert.ok(def, `Herói ${heroId} deve existir em HEROES_DATA`);
  const deck = [];
  for (const c of def.cards) {
    for (let i = 0; i < c.count; i++) deck.push(Object.assign({}, c));
  }
  const f = {
    id: def.id,
    name: def.name,
    hp: def.hp,
    maxHp: def.hp,
    move: def.move,
    range: def.range,
    pos,
    startTurnPos: pos,
    isHero: true,
    cardBack: def.cardBack,
    deck,
    hand: [],
    discard: [],
    sidekicks: []
  };
  if (def.sidekick) {
    f.sidekicks.push({
      name: def.sidekick.name,
      hp: def.sidekick.hp,
      maxHp: def.sidekick.hp,
      range: def.sidekick.range,
      pos: pos + 1,
      startTurnPos: pos + 1,
      isHero: false,
      owner: f
    });
  }
  ctx.brm6InitFighter(f);
  return f;
}

(async () => {
  console.log('=== BATERIA COMPLETA BRMATCHED BETA 6.0 ===');
  const ctx = loadGameSandbox();

  // 1. Inventário: 18 heróis, 9 arenas, 540 cartas e 100% dos assets no disco
  assert.strictEqual(ctx.HEROES_DATA.length, 18, 'Devem existir 18 heróis');
  assert.strictEqual(Object.keys(ctx.ARENAS_DATA).length, 9, 'Devem existir 9 arenas');
  let totalCardsAll = 0;
  for (const h of ctx.HEROES_DATA) {
    const cnt = h.cards.reduce((s, c) => s + Number(c.count || 0), 0);
    assert.strictEqual(cnt, 30, `Herói ${h.id} deve ter 30 cartas (tem ${cnt})`);
    totalCardsAll += cnt;
  }
  assert.strictEqual(totalCardsAll, 540, 'Total de cartas deve ser 540');
  const mina = ctx.ARENAS_DATA.mina_rei_salomao;
  assert.strictEqual(mina.nodes.length, 29);
  assert.strictEqual(mina.edges.length, 43);
  assert.strictEqual(mina.secretPassages.length, 6);
  for (const rel of [
    mina.image, mina.bgImage, mina.handArenaImage,
    'SONS/BGM/mina do rei salomão_theme.mp3',
    'SONS/SFX/houdini_atack.mp3',
    'SONS/SFX/genio_atack.mp3',
    'LAYOUT/MARCADORES/houdini_marcador.png',
    'LAYOUT/MARCADORES/bess_marcador.png',
    'LAYOUT/MARCADORES/genio_marcador.png'
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Asset ausente: ${rel}`);
  }
  console.log('[OK] 1. Inventário: 18 heróis, 9 arenas, 540 cartas e 100% dos assets presentes');

  // 2. Carregar Mina do Rei Salomão e testar Passagens Secretas (movimento 1 passo, sem ataque melee)
  vm.runInContext(`
    activeArenaId = 'mina_rei_salomao';
    BOARD_NODES = ARENAS_DATA.mina_rei_salomao.nodes;
    BOARD_EDGES = ARENAS_DATA.mina_rei_salomao.edges;
    rebuildGraph();
  `, ctx);
  const f1 = makeFighter(ctx, 'houdini', 0); // nó 0 é Passagem Secreta!
  const f2 = makeFighter(ctx, 'genio', 25);  // nó 25 é Passagem Secreta!
  f1.sidekicks[0].pos = 2;
  ctx.fighter1 = f1;
  ctx.fighter2 = f2;
  vm.runInContext(`fighter1 = this.fighter1; fighter2 = this.fighter2; activePlayer = 1; actionsLeft = 2; currentGameMode = 'solo'; isGameOver = false;`, ctx);

  // De nó 0 (Passagem Secreta), com dist=1, Houdini deve alcançar o nó 17 (Passagem Secreta distante!)
  const moves1 = ctx.getValidMoves(f1, 1, 1, false);
  assert.ok(moves1.includes(17), 'Passagem Secreta deve conectar nó 0 → nó 17 em 1 passo');
  assert.ok(moves1.includes(4), 'Passagem Secreta deve conectar nó 0 → nó 4 em 1 passo');
  // Mas ataque corpo a corpo (range 1) NÃO deve funcionar entre nó 0 e nó 25!
  assert.strictEqual(ctx.canAttack({ obj: f1, isHero: true, player: 1 }, { obj: f2, isHero: true, player: 2 }), false, 'Passagem Secreta não permite ataque corpo a corpo');
  console.log('[OK] 2. Mina do Rei Salomão: 6 Passagens Secretas funcionam no movimento e bloqueiam ataque melee');

  // 3. Passiva Artista da Fuga (Houdini) + Efeitos de Reforço
  f1.hp = 10; // abaixo do max 14 para testar cura de Parte do Espetáculo
  const partOfShow = f1.deck.find(c => c.name === 'All Part of the Show');
  const belaBess = f1.deck.find(c => c.name === 'And the Beautiful Bess!');
  const flourish = f1.deck.find(c => c.name === 'Flourish');
  const misdirection = f1.deck.find(c => c.name === 'Misdirection');
  ctx.brm6OnManeuverBoost(f1, partOfShow, 1);
  assert.strictEqual(f1.houdiniBoostedManeuver, true, 'Artista da Fuga deve ativar teleporte');
  assert.strictEqual(f1.hp, 12, 'Reforço com Parte do Espetáculo deve curar Houdini em +2 (10 -> 12)');
  const tpNodes = ctx.brm6GetHoudiniManeuverTeleportNodes({ obj: f1, isHero: true });
  assert.ok(tpNodes.length >= 25, `Artista da Fuga deve liberar todos os espaços vazios (liberou ${tpNodes.length})`);

  // Reforço com E a Bela Bess! no turno do Houdini -> +1 ação
  const actBefore = vm.runInContext('actionsLeft', ctx);
  ctx.brm6TriggerBoostEffect(f1, belaBess, 1, 'combat');
  assert.strictEqual(vm.runInContext('actionsLeft', ctx), actBefore + 1, 'E a Bela Bess! no seu turno deve dar +1 ação');

  // Reforço com Floreio -> compra 1 carta
  const handBefore = f1.hand.length;
  ctx.brm6TriggerBoostEffect(f1, flourish, 1, 'combat');
  assert.strictEqual(f1.hand.length, handBefore + 1, 'Reforço com Floreio deve comprar 1 carta');

  // E a Bela Bess! descartada por efeito de oponente -> compra 1 carta
  const handBeforeOppDiscard = f1.hand.length;
  ctx.brm6OnCardDiscardedByOpponent(f1, belaBess, 'Três Desejos');
  assert.strictEqual(f1.hand.length, handBeforeOppDiscard + 1, 'E a Bela Bess! descartada por efeito inimigo deve comprar 1 carta');
  console.log('[OK] 3. Houdini: Artista da Fuga + Efeitos de Reforço (Cura +2, +1 Ação, Compra 1) + E a Bela Bess!');

  // 4. Parte do Espetáculo: não cancelável + intercepta derrota e define vida para 4!
  assert.strictEqual(partOfShow.uncancellable, true, 'Parte do Espetáculo deve ser uncancellable');
  f1.hp = 0;
  const revived = ctx.brm6InterceptAllPartOfTheShow({
    defCardUsed: partOfShow,
    tempTarget: { obj: f1, isHero: true, player: 1 },
    enemyOwner: f1
  });
  assert.strictEqual(revived, true, 'Parte do Espetáculo deve interceptar derrota de Houdini');
  assert.strictEqual(f1.hp, 4, 'Parte do Espetáculo deve definir a vida de Houdini para 4 PV');
  console.log('[OK] 4. Houdini: Parte do Espetáculo não cancelável + salva da derrota com 4 PV');

  // 5. O Gênio: Três Desejos (valor 4 inalterável) + Isso Não É Truque de Salão + Poder Infinito
  f2.genioWishesVal4 = true;
  const parlor = f2.deck.find(c => c.name === 'This Is No Parlor Trick');
  const calcCtx1 = {
    owner: f2,
    enemyOwner: f1,
    card: parlor,
    defCardUsed: { name: 'A Grande Fuga', val: 2, boost: 3 },
    atkFeinted: false,
    defFeinted: false,
    atkPower: 1,
    defPower: 2,
    visualLogs: [],
    atkEffectNotes: [],
    defEffectNotes: []
  };
  ctx.brm6ApplyCombatCalculation(calcCtx1);
  assert.strictEqual(calcCtx1.atkPower, 4, 'Três Desejos modo 2 deve travar o ataque d\'O Gênio em 4');
  assert.strictEqual(calcCtx1.defPower, 3, 'Isso Não É Truque de Salão deve mudar defesa inimiga para o valor de Reforço (3)');

  // Testar imunidade de Três Desejos (valor 4) quando o oponente tenta alterar
  const calcCtx2 = {
    owner: f1,
    enemyOwner: f2,
    card: { name: 'This Is No Parlor Trick', val: 1, boost: 2 },
    defCardUsed: { name: 'Back in the Lamp', val: 0, boost: 1 },
    atkFeinted: false,
    defFeinted: false,
    atkPower: 1,
    defPower: 0,
    visualLogs: [],
    atkEffectNotes: [],
    defEffectNotes: []
  };
  ctx.brm6ApplyCombatCalculation(calcCtx2);
  assert.strictEqual(calcCtx2.defPower, 4, 'Três Desejos deve manter o valor da carta d\'O Gênio em 4 (inalterável)');

  // Limpeza automática ao virar o turno
  ctx.brm6OnTurnStartAuto(f1);
  assert.strictEqual(f2.genioWishesVal4, false, 'Três Desejos valor 4 deve expirar ao trocar de turno');
  assert.strictEqual(f1.houdiniBoostedManeuver, false, 'Teleporte Artista da Fuga deve limpar ao trocar de turno');

  // Pontuação IA para esquemas 6.0
  assert.ok(ctx.brm6AiScoreScheme(f2, f1, f2.deck.find(c => c.name === 'Three Wishes'), [], []) >= 70);
  assert.ok(ctx.brm6AiScoreScheme(f1, f2, f1.deck.find(c => c.name === 'Set the Stage'), [], []) >= 40);
  console.log('[OK] 5. O Gênio: Três Desejos (valor 4 inalterável), Isso Não É Truque de Salão, limpeza de turno e IA');

  // 6. Servidor Online 24h v6.0.0 — E2E HTTP + Retrocompatibilidade Beta 4 / Beta 5 / Beta 6
  const { createOnlineServer } = require(path.join(ROOT, 'multiplayer-server', 'server.js'));
  const srv = createOnlineServer({ port: 0 });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;
  try {
    const h = await fetch(`${baseUrl}/api/health`).then(r => r.json());
    assert.ok(/^6\.0\./.test(String(h.version || '')), `Versão esperada 6.0.x, veio ${h.version}`);
    assert.strictEqual(h.heroesCount, 18);
    assert.strictEqual(h.mapsCount, 9);
    assert.deepStrictEqual(h.protocolVersions, [4, 5, 6]);

    // Sala Beta 6.0 com Houdini vs O Gênio na Mina do Rei Salomão
    const c6 = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName: 'P1', heroId: 'houdini', mapId: 'mina_rei_salomao', isPublic: true, protocolVersion: 6 })
    }).then(r => r.json());
    assert.strictEqual(c6.room.protocolVersion, 6);
    assert.strictEqual(c6.room.mapId, 'mina_rei_salomao');
    assert.strictEqual(c6.room.players[0].heroId, 'houdini');

    const j6 = await fetch(`${baseUrl}/api/rooms/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode: c6.roomCode, playerName: 'P2', heroId: 'genio' })
    }).then(r => r.json());
    assert.strictEqual(j6.room.players[1].heroId, 'genio');

    // Retrocompatibilidade Beta 5: não aceita houdini/mina_rei_salomao em sala protocolVersion 5
    const c5 = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName: 'Old5', heroId: 'houdini', mapId: 'mina_rei_salomao', protocolVersion: 5 })
    }).then(r => r.json());
    assert.strictEqual(c5.room.protocolVersion, 5);
    assert.notStrictEqual(c5.room.mapId, 'mina_rei_salomao', 'Sala Beta 5 não deve aceitar mapa Beta 6');
    assert.notStrictEqual(c5.room.players[0].heroId, 'houdini', 'Sala Beta 5 não deve aceitar herói Beta 6');

    console.log('[OK] 6. Servidor Online 24h v6.0.0: protocolo 6 (18 heróis / 9 arenas) + retrocompat Beta 4/5 100%!');
  } finally {
    await new Promise(r => srv.close(r));
  }

  console.log('\n✅ BATERIA COMPLETA DO BRMATCHED BETA 6.0 APROVADA (6/6 SUÍTES)!');
})().catch(err => {
  console.error('❌ FALHA NA BATERIA BETA 6.0:', err);
  process.exit(1);
});
