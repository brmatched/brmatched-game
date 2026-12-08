'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — TESTE E2E ONLINE SIMULADO (SERVIDOR + P1 + P2 + SPEC)
// Execução: node beta5/teste_online_beta5_sim.js
// Valida o protocolo completo de sala autoritativa para as novas mecânicas da
// Beta 5.0 (Ataque Bônus em cadeia, Stolen Memories, Fiery Eyes putBottomDeck,
// Yennenga Split Damage + Timeout de 90s, Wukong Clone e Save/Resume) sem
// modificar o server.js da Beta 4.0!
// ============================================================================
const assert = require('node:assert/strict');
const { BETA5_HEROES_DATA, BETA5_ARENAS_DATA } = require('./dados_beta5.js');
const R = require('./regras_beta5.js');
const ON = require('./online_sync_beta5.js');

const jardins = BETA5_ARENAS_DATA.jardins_suspensos;
const heroById = Object.fromEntries(BETA5_HEROES_DATA.map((h) => [h.id, h]));

function expandDeck(heroId) {
  const out = [];
  for (const c of heroById[heroId].cards) {
    for (let i = 0; i < c.count; i++) out.push({ ...c });
  }
  return out;
}

// Mini servidor autoritativo em memória espelhando server.js + hooks da Beta 5.0
class MockOnlineRoomBeta5 {
  constructor(hero1Id, hero2Id) {
    const d1 = expandDeck(hero1Id);
    const d2 = expandDeck(hero2Id);
    this.revision = 1;
    this.gameState = {
      revision: 1,
      activePlayer: 1,
      interactionState: 'IDLE',
      b5ChoiceOwnerSeat: 1,
      b5PendingDamage: 0,
      fighter1: {
        ...R.brm5CreateHeroRuntimeState(hero1Id),
        hp: heroById[hero1Id].hp,
        maxHp: heroById[hero1Id].hp,
        pos: 15,
        hand: d1.splice(0, 5),
        deck: d1,
        discard: []
      },
      fighter2: {
        ...R.brm5CreateHeroRuntimeState(hero2Id),
        hp: heroById[hero2Id].hp,
        maxHp: heroById[hero2Id].hp,
        pos: 14,
        hand: d2.splice(0, 5),
        deck: d2,
        discard: []
      }
    };
  }

  getView(seat) {
    return ON.brm5MaskStateForSeat(this.gameState, seat);
  }

  submit(senderSeat, mutateFn, opponentOps = []) {
    const controller = ON.brm5GetControllingSeat(this.gameState) || this.gameState.activePlayer;
    assert.equal(
      senderSeat,
      controller,
      `Assento ${senderSeat} tentou agir fora da vez (controlador esperado: ${controller} em ${this.gameState.interactionState})`
    );
    const prevOppKey = senderSeat === 1 ? 'fighter2' : 'fighter1';
    const realOppHand = JSON.parse(JSON.stringify(this.gameState[prevOppKey].hand));
    const realOppDeck = JSON.parse(JSON.stringify(this.gameState[prevOppKey].deck));

    // O cliente só recebe a visão mascarada (nunca conhece o baralho real do oponente!)
    const clientCopy = this.getView(senderSeat);
    mutateFn(clientCopy);

    // Servidor restaura mão/baralho real do oponente e aplica opponentOps autoritativos
    for (const op of opponentOps) {
      if (op.type === 'putBottomDeck') {
        const res = ON.brm5ApplyServerOpponentOp(realOppHand, realOppDeck, op);
        assert.equal(res.applied, true, 'Falha ao aplicar putBottomDeck');
      } else if (op.type === 'draw') {
        for (let i = 0; i < (op.count || 1); i++) {
          if (realOppDeck.length) realOppHand.push(realOppDeck.pop());
        }
      } else if (op.type === 'discardIndex') {
        const [rem] = realOppHand.splice(op.index, 1);
        if (rem) clientCopy[prevOppKey].discard.push(rem);
      }
    }

    clientCopy[prevOppKey].hand = realOppHand;
    clientCopy[prevOppKey].deck = realOppDeck;
    this.revision += 1;
    clientCopy.revision = this.revision;
    this.gameState = clientCopy;
    return this.revision;
  }

  triggerTimeout() {
    const res = ON.brm5AutoResolveTimeout(this.gameState);
    this.revision += 1;
    this.gameState.revision = this.revision;
    return res;
  }

  assertCardConservation() {
    for (const k of ['fighter1', 'fighter2']) {
      const f = this.gameState[k];
      const total = f.hand.length + f.deck.length + f.discard.length;
      assert.equal(total, 30, `Conservação Online quebrada em ${k}: ${total} !== 30`);
    }
  }
}

let passed = 0;
function test(label, fn) {
  fn();
  passed += 1;
  console.log(`  [OK] ${label}`);
}

console.log('\n====================================================================');
console.log('  BRMATCHED BETA 5.0 — TESTE E2E ONLINE SIMULADO (P1 + P2 + SPEC)');
console.log('====================================================================\n');

test('E2E Online 1: Fluxo completo de Ataque Bônus em cadeia (P1 ataca -> P2 defende bônus -> revisão monotônica)', () => {
  const room = new MockOnlineRoomBeta5('aquiles', 'maria_sangrenta');

  // P1 enfileira Ataque Bônus e passa controle para P2 em B5_BONUS_ATTACK_DEFENSE
  const r2 = room.submit(1, (st) => {
    st.fighter1.pendingBonusAttacks.push({ name: 'Relentless Assault', val: 3 });
    st.interactionState = 'B5_BONUS_ATTACK_DEFENSE';
  });
  assert.equal(r2, 2);
  assert.equal(ON.brm5GetControllingSeat(room.gameState), 2);

  // P1 tentando agir durante defesa do bônus é rejeitado pelo controle de assento!
  assert.throws(() => room.submit(1, () => {}), /fora da vez/);

  // Espectador não vê nenhuma mão real
  const spec = room.getView(0);
  assert.equal(spec.fighter1.hand[0].hidden, true);
  assert.equal(spec.fighter2.hand[0].hidden, true);

  // P2 escolhe defesa (joga carta 0 para o descarte) e devolve ao IDLE
  const r3 = room.submit(2, (st) => {
    const [defCard] = st.fighter2.hand.splice(0, 1);
    st.fighter2.discard.push(defCard);
    st.fighter1.pendingBonusAttacks.shift();
    st.interactionState = 'IDLE';
  });
  assert.equal(r3, 3);
  room.assertCardConservation();
});

test('E2E Online 2: Stolen Memories (revelação controlada para P1 -> sigilo pro Spec -> P2 decide descartar)', () => {
  const room = new MockOnlineRoomBeta5('maria_sangrenta', 'yennenga');

  // P1 entra em B5_MARY_STOLEN_MEMORIES_PICK -> P1 pode ver mão real de P2, mas Espectador NÃO!
  room.submit(1, (st) => {
    st.interactionState = 'B5_MARY_STOLEN_MEMORIES_PICK';
  });
  const p1View = room.getView(1);
  const specView = room.getView(0);
  assert.equal(p1View.fighter2.hand[0].hidden, undefined); // P1 vê a mão de P2 legitimamente!
  assert.equal(p1View.fighter2.deck[0].hidden, true); // Baralho continua oculto!
  assert.equal(specView.fighter2.hand[0].hidden, true); // Espectador continua blindado!

  // P1 escolhe índice 0 e passa controle para P2 em B5_MARY_STOLEN_MEMORIES_RESPOND
  room.submit(1, (st) => {
    st.b5StolenCardIndex = 0;
    st.interactionState = 'B5_MARY_STOLEN_MEMORIES_RESPOND';
  });
  assert.equal(ON.brm5GetControllingSeat(room.gameState), 2);
  // Revelação da mão de P2 para P1 imediatamente revogada!
  assert.equal(room.getView(1).fighter2.hand[0].hidden, true);

  // P2 opta por descartar a carta escolhida
  room.submit(2, (st) => {
    const [rem] = st.fighter2.hand.splice(st.b5StolenCardIndex, 1);
    st.fighter2.discard.push(rem);
    st.interactionState = 'IDLE';
  });
  room.assertCardConservation();
});

test('E2E Online 3: Fiery Eyes That See usa putBottomDeck autoritativo no servidor e preserva 30/30 cartas', () => {
  const room = new MockOnlineRoomBeta5('sun_wukong', 'aquiles');
  room.submit(1, (st) => {
    st.interactionState = 'B5_WUKONG_FIERY_EYES_PICK';
  });
  const targetCardName = room.getView(1).fighter2.hand[1].name;

  // P1 envia carta índice 1 de P2 ao fundo do baralho + ambos compram 1 carta!
  room.submit(
    1,
    (st) => {
      // P1 compra 1 do próprio baralho
      st.fighter1.hand.push(st.fighter1.deck.pop());
      st.interactionState = 'IDLE';
    },
    [
      { type: 'putBottomDeck', index: 1 },
      { type: 'draw', count: 1 }
    ]
  );
  assert.equal(room.gameState.fighter2.deck[0].name, targetCardName);
  room.assertCardConservation();
});

test('E2E Online 4: Yennenga Split Damage com Timeout de 90s expirado (anti-travamento + conservação)', () => {
  const room = new MockOnlineRoomBeta5('aquiles', 'yennenga');
  const yenHpBefore = room.gameState.fighter2.hp;

  room.submit(1, (st) => {
    st.interactionState = 'B5_YENNENGA_SPLIT_DAMAGE';
    st.b5ChoiceOwnerSeat = 2;
    st.b5PendingDamage = 4;
  });
  assert.equal(ON.brm5GetControllingSeat(room.gameState), 2);

  // Cronômetro zera -> servidor auto-resolve aplicando 4 de dano diretamente em Yennenga e voltando a IDLE!
  const timeoutRes = room.triggerTimeout();
  assert.equal(timeoutRes.handled, true);
  assert.equal(room.gameState.interactionState, 'IDLE');
  assert.equal(room.gameState.fighter2.hp, yenHpBefore - 4);
  room.assertCardConservation();
});

test('E2E Online 5: Save/Resume no meio da partida preserva estado runtime 5.0 perfeitamente', () => {
  const room = new MockOnlineRoomBeta5('sun_wukong', 'aquiles');
  room.gameState.fighter1.clonesInReserve = 1;
  room.gameState.fighter2.patroclusFallen = true;

  const saved1 = ON.brm5SerializePlayerState(room.gameState.fighter1);
  const saved2 = ON.brm5SerializePlayerState(room.gameState.fighter2);
  const restored1 = ON.brm5HydratePlayerState(saved1);
  const restored2 = ON.brm5HydratePlayerState(saved2);

  assert.equal(restored1.clonesInReserve, 1);
  assert.equal(restored2.patroclusFallen, true);
  assert.equal(R.brm5GetHighGroundBonus(jardins, 15, 16), 1);
});

console.log('\n--------------------------------------------------------------------');
console.log(`  TESTE E2E ONLINE SIMULADO BETA 5.0: ${passed}/${passed} PASS`);
console.log('--------------------------------------------------------------------\n');
