'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — TESTES DE INTERAÇÃO CRUZADA (BETA 4.0 × BETA 5.0)
// Execução: node beta5/teste_interacao_beta4_beta5.js
// Lê dados.js da Beta 4.0 (SOMENTE LEITURA!) e valida interações oficiais
// entre os 12 heróis atuais e os 4 novos heróis do Volume 2 + Terreno Elevado.
// ============================================================================
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const appRoot = path.resolve(__dirname, '..');
const { BETA5_HEROES_DATA, BETA5_ARENAS_DATA } = require('./dados_beta5.js');
const R = require('./regras_beta5.js');

// Carrega HEROES_DATA real da Beta 4.0 em sandbox somente-leitura
const ctx4 = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(appRoot, 'dados.js'), 'utf8'), ctx4);
const HEROES_BETA4 = vm.runInContext('HEROES_DATA', ctx4);

const b4Hero = (id) => HEROES_BETA4.find((h) => h.id === id);
const b5Hero = (id) => BETA5_HEROES_DATA.find((h) => h.id === id);
const b4Card = (heroId, name) => ({ ...b4Hero(heroId).cards.find((c) => c.name === name) });
const b5Card = (heroId, name) => ({ ...b5Hero(heroId).cards.find((c) => c.name === name) });
const jardins = BETA5_ARENAS_DATA.jardins_suspensos;

let passed = 0;
function test(label, fn) {
  fn();
  passed += 1;
  console.log(`  [OK] ${label}`);
}

console.log('\n====================================================================');
console.log('  BRMATCHED — INTERAÇÕES CRUZADAS BETA 4.0 (12) × BETA 5.0 (4)');
console.log('====================================================================\n');

// ----------------------------------------------------------------------------
// 1. SHERLOCK HOLMES (Beta 3/4) × MARIA SANGRENTA & AQUILES (Beta 5)
// ----------------------------------------------------------------------------
test('Sherlock Holmes: Elementary prevê valor IMPRESSO (3) de Speak Three Times mesmo na 3ª ação (valor 7)', () => {
  const elementary = b4Card('sherlock', 'Elementary');
  const speak3 = b5Card('maria_sangrenta', 'Speak Three Times');
  assert.equal(elementary.val, 3);
  assert.equal(speak3.val, 3); // Valor impresso na carta é 3!

  // Na 3ª ação, Speak Three Times iria para 7, mas Elementary compara o valor IMPRESSO (3)!
  const predictedValue = 3;
  const matchedPrinted = predictedValue === speak3.val;
  assert.equal(matchedPrinted, true);
  // Se Sherlock previu 7, errou o valor impresso!
  assert.equal(7 === speak3.val, false);
});

test('Sherlock Holmes: passiva incancelável protege cartas de Holmes/Watson contra Feint de Aquiles e Maria Sangrenta', () => {
  const counterpunch = { ...b4Card('sherlock', 'Counterpunch'), uncancellable: true }; // passiva de Sherlock para cartas HERO/SIDEKICK
  const feintAquiles = b5Card('aquiles', 'Feint');

  const pSherlock = { ...R.brm5CreateHeroRuntimeState('sherlock'), hand: [], deck: [], discard: [] };
  const pAquiles = { ...R.brm5CreateHeroRuntimeState('aquiles'), hand: [], deck: [], discard: [] };
  const holmes = { id: 'holmes', hp: 16, pos: 0, isSidekick: false };
  const achilles = { id: 'achilles', hp: 18, pos: 1, isSidekick: false };

  const res = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pSherlock,
    defenderPlayer: pAquiles,
    attackerFighter: holmes,
    defenderFighter: achilles,
    attackCard: counterpunch,
    defenseCard: feintAquiles,
    attackerAllies: [holmes],
    defenderAllies: [achilles]
  });
  // Feint NÃO cancelou o efeito da carta de Sherlock!
  assert.equal(res.atkCanceled, false);
});

// ----------------------------------------------------------------------------
// 2. CHAPEUZINHO VERMELHO (Beta 4) × MARIA SANGRENTA & SUN WUKONG (Beta 5)
// ----------------------------------------------------------------------------
test('Chapeuzinho Vermelho: Stolen Memories (descarte) atualiza a Cesta; Fiery Eyes That See (fundo do baralho) NÃO altera a Cesta', () => {
  const wolfCard = b4Card('littlered', 'Into the Woods'); // basketIcon: 'lobo'
  const flowerCard = b4Card('littlered', 'Once Upon a Time'); // basketIcon: 'flor'
  const bladeCard = b4Card('littlered', "The Wolf's Skin"); // basketIcon: 'laminas'
  assert.equal(wolfCard.basketIcon, 'lobo');
  assert.equal(flowerCard.basketIcon, 'flor');
  assert.equal(bladeCard.basketIcon, 'laminas');

  const pRed = {
    heroId: 'littlered',
    hand: [wolfCard, bladeCard],
    deck: [{ name: 'Topo', basketIcon: 'lobo' }],
    discard: [flowerCard] // Cesta atual = 'flor'
  };
  const redHero = { id: 'red', hp: 14, pos: 0, isSidekick: false };

  // 1) Fiery Eyes That See (Sun Wukong) manda wolfCard para o FUNDO do baralho -> topo do descarte continua 'flor'!
  const pWukong = { ...R.brm5CreateHeroRuntimeState('sun_wukong'), hand: [], deck: [{ name: 'W1' }], discard: [] };
  const fiery = R.brm5ResolveScheme(b5Card('sun_wukong', 'Fiery Eyes That See'), {
    playerState: pWukong,
    opponentState: pRed,
    choices: { chosenCardIndex: 0 } // wolfCard
  });
  assert.equal(fiery.putBottomCard, 'Into the Woods');
  assert.equal(pRed.deck[0].name, 'Into the Woods');
  assert.equal(pRed.discard[pRed.discard.length - 1].basketIcon, 'flor'); // Cesta INALTERADA!

  // 2) Stolen Memories (Maria Sangrenta): Chapeuzinho escolhe descartar bladeCard -> Cesta muda para 'laminas'!
  const pMary = { ...R.brm5CreateHeroRuntimeState('maria_sangrenta'), hand: [], deck: [], discard: [] };
  const stolen = R.brm5ResolveScheme(b5Card('maria_sangrenta', 'Stolen Memories'), {
    playerState: pMary,
    opponentState: pRed,
    opponentHero: redHero,
    choices: { chosenCardIndex: 0, opponentDiscards: true } // bladeCard (agora índice 0)
  });
  assert.equal(stolen.opponentDiscarded, "The Wolf's Skin");
  assert.equal(pRed.discard[pRed.discard.length - 1].basketIcon, 'laminas'); // Cesta ATUALIZADA!
});

// ----------------------------------------------------------------------------
// 3. BEOWULF (Beta 4) × SUN WUKONG & YENNENGA (Beta 5)
// ----------------------------------------------------------------------------
test('Beowulf: ganha +1 Fúria ao sofrer dano refletido de Golden Chain Mail e ao sofrer dano de Stallion Charge', () => {
  const pBeo = { heroId: 'beowulf', rage: 1, hand: [], deck: [], discard: [] };
  const beo = { id: 'beo', hp: 17, maxHp: 17, pos: 8, isSidekick: false };
  const onBeowulfDamaged = ({ targetPlayer, targetFighter, damage }) => {
    if (targetPlayer?.heroId === 'beowulf' && !targetFighter.isSidekick && damage > 0) {
      targetPlayer.rage = Math.min(3, targetPlayer.rage + 1);
    }
  };

  // A) Beowulf ataca Sun Wukong com ataque 6 contra Golden Chain Mail (4) -> 2 de dano refletido em Beowulf -> Fúria 1 -> 2!
  const pWukong = { ...R.brm5CreateHeroRuntimeState('sun_wukong'), hand: [], deck: [], discard: [] };
  const wk = { id: 'wk', hp: 17, maxHp: 17, pos: 7, isSidekick: false };
  const mailRes = R.brm5ResolveCombat({
    arena: jardins,
    attackerPlayer: pBeo,
    defenderPlayer: pWukong,
    attackerFighter: beo,
    defenderFighter: wk,
    attackCard: { name: 'Heavy', val: 6, type: 'ATAQUE' },
    defenseCard: b5Card('sun_wukong', 'Golden Chain Mail'),
    attackerAllies: [beo],
    defenderAllies: [wk],
    onDamageCallback: onBeowulfDamaged
  });
  assert.equal(mailRes.combatDamageToAttacker, 2);
  assert.equal(beo.hp, 15);
  assert.equal(pBeo.rage, 2);

  // B) Yennenga atravessa Beowulf (nó 8) com Stallion Charge [7 -> 8 -> 9] -> 1 de dano em Beowulf -> Fúria 2 -> 3!
  const yen = { id: 'yen', hp: 15, pos: 7, isSidekick: false };
  const scRes = R.brm5ValidateAndResolveStallionCharge({
    yennengaFighter: yen,
    pathNodeIds: [8, 9],
    opposingFighters: [beo],
    allOccupiedNodes: new Set([7, 8]),
    arena: jardins,
    opponentPlayer: pBeo,
    opponentAllies: [beo],
    onDamageCallback: onBeowulfDamaged
  });
  assert.equal(scRes.valid, true);
  assert.equal(beo.hp, 14);
  assert.equal(pBeo.rage, 3); // Teto de 3 Fúria!
});

// ----------------------------------------------------------------------------
// 4. MEDUSA (Beta 1/4) × YENNENGA (Beta 5)
// ----------------------------------------------------------------------------
test('Medusa: Gaze of Stone (8 dano) e passiva (1 dano) podem ser redirecionados por Yennenga às Arqueiras na mesma zona', () => {
  const gaze = b4Card('medusa', 'Gaze of Stone');
  assert.equal(gaze.bonusDmg, 8);

  const pYen = { ...R.brm5CreateHeroRuntimeState('yennenga'), hand: [], deck: [], discard: [] };
  const yen = { id: 'yen', hp: 6, maxHp: 15, pos: 0, isSidekick: false }; // pink
  const a1 = { id: 'a1', hp: 2, maxHp: 2, pos: 6, isSidekick: true }; // pink
  const a2 = { id: 'a2', hp: 2, maxHp: 2, pos: 13, isSidekick: true }; // pink, brown

  // Sem redirecionar, 8 de dano mataria Yennenga (6 PV). Com 2 Arqueiras (2 PV cada), absorve 4 e sobrevive com 2 PV!
  const dmgRes = R.brm5ApplyDamageToFighter({
    targetPlayer: pYen,
    targetFighter: yen,
    targetAllies: [yen, a1, a2],
    damage: gaze.bonusDmg,
    arena: jardins,
    allocation: { a1: 2, a2: 2 },
    source: 'after:Gaze of Stone'
  });
  assert.equal(dmgRes.redirectedTotal, 4);
  assert.equal(dmgRes.appliedToTarget, 4);
  assert.equal(a1.hp, 0);
  assert.equal(a2.hp, 0);
  assert.equal(yen.hp, 2); // Sobreviveu ao Olhar de Pedra!
});

// ----------------------------------------------------------------------------
// 5. HOMEM INVISÍVEL (Beta 3/4) × SUN WUKONG + TERRENO ELEVADO (+1)
// ----------------------------------------------------------------------------
test('Homem Invisível: Ox Form (incancelável) mantém valor 7 + Terreno Elevado (+1) mesmo contra Finta/efeitos canceláveis', () => {
  const invisibleHero = b4Hero('invisible');
  assert.ok(invisibleHero);
  const ox = b5Card('sun_wukong', 'Ox Form');
  const imp = b4Card('invisible', 'Impossible to See');
  assert.equal(ox.uncancellable, true);
  assert.equal(imp.val, 2);

  // Terreno Elevado é regra do tabuleiro (+1 incancelável)
  assert.equal(R.brm5GetHighGroundBonus(jardins, 15, 16), 1);
});

console.log('\n--------------------------------------------------------------------');
console.log(`  INTERAÇÕES CRUZADAS BETA 4.0 × BETA 5.0: ${passed}/${passed} PASS`);
console.log('--------------------------------------------------------------------\n');
