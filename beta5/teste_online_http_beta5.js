'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — TESTE REAL HTTP + SSE DO SERVIDOR & CLIENTE ONLINE 5.0
// Execução: node beta5/teste_online_http_beta5.js
// Sobe o servidor HTTP+SSE da Beta 5.0 em 127.0.0.1:0 e testa de ponta a ponta
// retrocompatibilidade 4.0, novos heróis/mapa, 16 estados B5_*, putBottomDeck,
// discardRandom, controle de assento (403), conflito de revisão (409),
// timeout e SSE em tempo real com P1 + P2 + Espectador.
// ============================================================================
const assert = require('node:assert/strict');
const http = require('node:http');
const { BETA5_HEROES_DATA } = require('./dados_beta5.js');
const R = require('./regras_beta5.js');
const ON = require('./online_sync_beta5.js');
const CLI = require('./online_client_beta5.js');
const SRV = require('./online_server_beta5.js');

const heroById = Object.fromEntries(BETA5_HEROES_DATA.map((h) => [h.id, h]));

function expandDeck(heroId) {
  const out = [];
  for (const c of heroById[heroId].cards) {
    for (let i = 0; i < c.count; i++) out.push({ ...c });
  }
  return out;
}

function makeInitialState(h1, h2) {
  const d1 = expandDeck(h1);
  const d2 = expandDeck(h2);
  return {
    activePlayer: 1,
    actionsLeft: 2,
    interactionState: 'IDLE',
    b5ChoiceOwnerSeat: 1,
    b5PendingDamage: 0,
    fighter1: {
      ...R.brm5CreateHeroRuntimeState(h1),
      hp: heroById[h1].hp,
      maxHp: heroById[h1].hp,
      pos: 15,
      hand: d1.splice(0, 5),
      deck: d1,
      discard: [],
      sidekicks: []
    },
    fighter2: {
      ...R.brm5CreateHeroRuntimeState(h2),
      hp: heroById[h2].hp,
      maxHp: heroById[h2].hp,
      pos: 14,
      hand: d2.splice(0, 5),
      deck: d2,
      discard: [],
      sidekicks: []
    }
  };
}

async function reqJson(baseUrl, method, path, body = null, token = null) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function openSseOnce(baseUrl, roomCode, token) {
  return new Promise((resolve, reject) => {
    const req = http.get(`${baseUrl}/api/rooms/${roomCode}/events?token=${encodeURIComponent(token)}`, (res) => {
      let buf = '';
      const events = [];
      res.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const evMatch = block.match(/^event:\s*(.+)$/m);
          const dataMatch = block.match(/^data:\s*(.+)$/m);
          if (evMatch && dataMatch) {
            events.push({ event: evMatch[1].trim(), data: JSON.parse(dataMatch[1]) });
          }
        }
      });
      resolve({
        events,
        close: () => {
          try { req.destroy(); } catch {}
        }
      });
    });
    req.on('error', reject);
  });
}

(async () => {
  const { server } = SRV.createBeta5OnlineServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  async function test(label, fn) {
    await fn();
    passed += 1;
    console.log(`  [OK] ${label}`);
  }

  console.log('\n====================================================================');
  console.log('  BRMATCHED BETA 5.0 — TESTE REAL HTTP + SSE (ONLINE 5.0)');
  console.log('====================================================================\n');

  try {
    await test('Health endpoint reporta contagem separada Beta 4.0 (12/7) e Beta 5.0 (16/8)', async () => {
      const { status, data } = await reqJson(baseUrl, 'GET', '/api/health');
      assert.equal(status, 200);
      assert.equal(data.heroesBeta4, 12);
      assert.equal(data.heroesBeta5, 16);
      assert.equal(data.mapsBeta4, 7);
      assert.equal(data.mapsBeta5, 8);
    });

    await test('Retrocompatibilidade: salas Beta 4.0 no modo random NUNCA sorteiam heróis ou mapas da Beta 5.0', async () => {
      for (let i = 0; i < 15; i++) {
        const c = await reqJson(baseUrl, 'POST', '/api/rooms', {
          protocolVersion: 4,
          playerName: 'P1_40',
          heroId: 'random',
          mapId: 'random'
        });
        assert.equal(c.status, 201);
        const code = c.data.roomCode;
        const j = await reqJson(baseUrl, 'POST', '/api/rooms/join', {
          roomCode: code,
          playerName: 'P2_40',
          heroId: 'random'
        });
        assert.equal(j.status, 200);
        await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, c.data.token);
        await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, j.data.token);
        const st = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { type: 'start' }, c.data.token);
        assert.equal(st.status, 200);
        assert.ok(SRV.VALID_MAPS_BETA4.has(st.data.room.mapId), `Mapa 5.0 vazou em sala 4.0: ${st.data.room.mapId}`);
        assert.ok(SRV.VALID_HEROES_BETA4.has(st.data.room.players[0].heroId));
        assert.ok(SRV.VALID_HEROES_BETA4.has(st.data.room.players[1].heroId));
      }
    });

    await test('Fluxo HTTP + SSE completo: Beta 5.0 (Aquiles vs Maria Sangrenta em Jardins Suspensos) + Ataque Bônus + 403/409 + Stolen Memories', async () => {
      const c = await reqJson(baseUrl, 'POST', '/api/rooms', {
        protocolVersion: 5,
        playerName: 'Heroi1',
        heroId: 'aquiles',
        mapId: 'jardins_suspensos',
        turnTimerSec: 90
      });
      assert.equal(c.status, 201);
      const code = c.data.roomCode;
      assert.equal(c.data.room.mapId, 'jardins_suspensos');
      assert.equal(c.data.room.players[0].heroId, 'aquiles');

      const j2 = await reqJson(baseUrl, 'POST', '/api/rooms/join', {
        roomCode: code,
        playerName: 'Heroi2',
        heroId: 'maria_sangrenta'
      });
      assert.equal(j2.status, 200);
      assert.equal(j2.data.room.players[1].heroId, 'maria_sangrenta');

      const spec = await reqJson(baseUrl, 'POST', '/api/rooms/join', {
        roomCode: code,
        playerName: 'Espectador',
        spectate: true
      });
      assert.equal(spec.status, 200);

      // Conecta SSE do espectador!
      const specStream = await openSseOnce(baseUrl, code, spec.data.token);
      try {
        await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, c.data.token);
        await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, j2.data.token);
        const startRes = await reqJson(
          baseUrl,
          'POST',
          `/api/rooms/${code}/lobby`,
          { type: 'start', initialState: makeInitialState('aquiles', 'maria_sangrenta') },
          c.data.token
        );
        assert.equal(startRes.status, 200);
        let rev = startRes.data.room.revision;

        // P1 enfileira Ataque Bônus -> controle vai para P2 em B5_BONUS_ATTACK_DEFENSE
        const p1View = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, c.data.token)).data.room.gameState;
        p1View.fighter1.pendingBonusAttacks.push({ name: 'Relentless Assault', val: 3 });
        p1View.interactionState = 'B5_BONUS_ATTACK_DEFENSE';
        const s1 = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev, state: p1View }, c.data.token);
        assert.equal(s1.status, 200);
        rev = s1.data.revision;

        // P1 tentando agir durante defesa de P2 recebe HTTP 403!
        const forbidden = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev, state: p1View }, c.data.token);
        assert.equal(forbidden.status, 403);

        // P2 enviando baseRevision antiga recebe HTTP 409!
        const p2View = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, j2.data.token)).data.room.gameState;
        const conflict = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev - 1, state: p2View }, j2.data.token);
        assert.equal(conflict.status, 409);

        // P2 defende e volta a IDLE; passa vez para P2 (Maria Sangrenta) testar Stolen Memories!
        p2View.interactionState = 'B5_MARY_STOLEN_MEMORIES_PICK';
        p2View.activePlayer = 2;
        const s2 = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev, state: p2View }, j2.data.token);
        assert.equal(s2.status, 200);
        rev = s2.data.revision;

        // Agora P2 vê mão real de P1, mas Espectador NÃO vê nenhuma mão!
        const p2See = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, j2.data.token)).data.room.gameState;
        const specSee = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, spec.data.token)).data.room.gameState;
        assert.equal(p2See.fighter1.hand[0].hidden, undefined);
        assert.equal(p2See.fighter1.deck[0].hidden, true);
        assert.equal(specSee.fighter1.hand[0].hidden, true);
        assert.equal(specSee.fighter2.hand[0].hidden, true);

        // Aguarda um tick para confirmar que SSE recebeu eventos de estado
        await new Promise((r) => setTimeout(r, 60));
        assert.ok(specStream.events.length >= 2, `SSE deveria ter recebido eventos (recebeu ${specStream.events.length})`);
      } finally {
        specStream.close();
      }
    });

    await test('Fluxo HTTP: Fiery Eyes That See (putBottomDeck + draw), Out of the Mirror (discardRandom) e Timeout em Yennenga Split Damage', async () => {
      const c = await reqJson(baseUrl, 'POST', '/api/rooms', {
        protocolVersion: 5,
        heroId: 'sun_wukong',
        mapId: 'jardins_suspensos'
      });
      const code = c.data.roomCode;
      const j2 = await reqJson(baseUrl, 'POST', '/api/rooms/join', { roomCode: code, heroId: 'yennenga' });
      await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, c.data.token);
      await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, j2.data.token);

      const init = makeInitialState('sun_wukong', 'yennenga');
      const expectedBottomCard = init.fighter2.hand[2].name;
      const startRes = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/lobby`, { type: 'start', initialState: init }, c.data.token);
      let rev = startRes.data.room.revision;

      // 1) Fiery Eyes That See via HTTP usando opponentOps gerado pelo cliente Online 5.0
      const p1View = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, c.data.token)).data.room.gameState;
      p1View.fighter1.hand.push(p1View.fighter1.deck.pop()); // P1 compra 1
      const fieryOps = CLI.brm5BuildOpponentOpsForCard('Fiery Eyes That See', { chosenIndex: 2 });
      const s1 = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev, state: p1View, opponentOps: fieryOps }, c.data.token);
      assert.equal(s1.status, 200);
      rev = s1.data.revision;

      // Confirma que a carta foi para o fundo do baralho de P2 (deck[0]) com conservação 30/30,
      // e continua oculta na visão do adversário (P1)!
      const p2After = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, j2.data.token)).data.room.gameState;
      const p1After = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, c.data.token)).data.room.gameState;
      assert.equal(p2After.fighter2.hand.length + p2After.fighter2.deck.length + p2After.fighter2.discard.length, 30);
      assert.equal(p2After.fighter2.deck[0].name, expectedBottomCard);
      assert.equal(p1After.fighter2.deck[0].hidden, true);

      // 2) Out of the Mirror (discardRandom autoritativo no servidor!)
      const p1View2 = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, c.data.token)).data.room.gameState;
      const mirrorOps = CLI.brm5BuildOpponentOpsForCard('Out of the Mirror');
      const s2 = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev, state: p1View2, opponentOps: mirrorOps }, c.data.token);
      assert.equal(s2.status, 200);
      assert.ok(s2.data.room.gameState.lastServerRandomDiscard?.name, 'Servidor deveria registrar lastServerRandomDiscard');
      rev = s2.data.revision;

      // 3) Yennenga entra em B5_YENNENGA_SPLIT_DAMAGE e tempo de 90s esgota -> POST /timeout resolve sem travar!
      const p1View3 = (await reqJson(baseUrl, 'GET', `/api/rooms/${code}`, null, c.data.token)).data.room.gameState;
      const yenHpBefore = p1View3.fighter2.hp;
      p1View3.interactionState = 'B5_YENNENGA_SPLIT_DAMAGE';
      p1View3.b5ChoiceOwnerSeat = 2;
      p1View3.b5PendingDamage = 3;
      const s3 = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/sync`, { baseRevision: rev, state: p1View3 }, c.data.token);
      assert.equal(s3.status, 200);

      const tRes = await reqJson(baseUrl, 'POST', `/api/rooms/${code}/timeout`, {}, j2.data.token);
      assert.equal(tRes.status, 200);
      assert.equal(tRes.data.timeout.handled, true);
      assert.equal(tRes.data.room.gameState.interactionState, 'IDLE');
      assert.equal(tRes.data.room.gameState.fighter2.hp, yenHpBefore - 3);
      // Confirma conservação 30/30 após tudo!
      const finalP2 = tRes.data.room.gameState.fighter2;
      assert.equal(finalP2.hand.length + finalP2.deck.length + finalP2.discard.length, 30);
      assert.ok(expectedBottomCard);
    });

    await test('Cliente Online 5.0: lastSyncHash, deferRemoteApply, timeout handler e banners para todos os 16 estados B5_*', async () => {
      const base = makeInitialState('aquiles', 'sun_wukong');
      const h0 = CLI.brm5BuildSyncHash(base);

      // Mudar patroclusFallen DEVE mudar o hash!
      const c1 = JSON.parse(JSON.stringify(base));
      c1.fighter1.patroclusFallen = true;
      assert.notEqual(CLI.brm5BuildSyncHash(c1), h0);

      // Mudar clonesInReserve DEVE mudar o hash!
      const c2 = JSON.parse(JSON.stringify(base));
      c2.fighter2.clonesInReserve = 2;
      assert.notEqual(CLI.brm5BuildSyncHash(c2), h0);

      // Mudar pendingBonusAttacks DEVE mudar o hash!
      const c3 = JSON.parse(JSON.stringify(base));
      c3.fighter1.pendingBonusAttacks.push({ name: 'Relentless Assault', val: 3 });
      assert.notEqual(CLI.brm5BuildSyncHash(c3), h0);

      // Defer apply bloqueia poll atrasado enquanto o dono do modal B5_* está escolhendo
      assert.equal(
        CLI.brm5ShouldDeferRemoteApply({
          activeB5ChoiceModal: true,
          localInteractionState: 'B5_YENNENGA_SPLIT_DAMAGE',
          activePlayer: 1,
          b5ChoiceOwnerSeat: 2,
          mySeat: 2
        }),
        true
      );
      assert.equal(
        CLI.brm5ShouldDeferRemoteApply({
          activeB5ChoiceModal: true,
          localInteractionState: 'B5_YENNENGA_SPLIT_DAMAGE',
          activePlayer: 1,
          b5ChoiceOwnerSeat: 2,
          mySeat: 1
        }),
        false
      );

      // Todos os 16 estados B5_* possuem banner em PT-BR para mine, wait e spec + timeout handler!
      const allStates = Object.keys(ON.BETA5_ONLINE_STATES);
      assert.equal(allStates.length, 16);
      for (const stName of allStates) {
        const gs = { activePlayer: 1, b5ChoiceOwnerSeat: 2, interactionState: stName, fighter1: { hp: 15 }, fighter2: { hp: 15 } };
        const b1 = CLI.brm5GetOnlineTurnBanner(gs, 1);
        const b2 = CLI.brm5GetOnlineTurnBanner(gs, 2);
        const b0 = CLI.brm5GetOnlineTurnBanner(gs, 0);
        assert.ok(b1?.text && b2?.text && b0?.text, `Banner ausente em ${stName}`);
        assert.notEqual(b1.mode, b2.mode, `Um assento deve ser 'mine' e o outro 'wait' em ${stName}`);
        assert.equal(b0.mode, 'spec');
        const tOut = CLI.brm5OnlineHandleTurnTimeout(gs);
        assert.equal(tOut.handled, true);
      }
    });

    console.log('\n--------------------------------------------------------------------');
    console.log(`  TESTE REAL HTTP + SSE ONLINE BETA 5.0: ${passed}/${passed} PASS`);
    console.log('--------------------------------------------------------------------\n');
  } finally {
    await new Promise((r) => server.close(r));
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
