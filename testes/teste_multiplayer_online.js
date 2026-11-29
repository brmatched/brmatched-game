'use strict';
// Teste end-to-end do servidor Multiplayer Online (salas, SSE, privacidade de mão, combate oculto, chat e revanche).
const assert = require('node:assert');
const http = require('node:http');
const { createOnlineServer } = require('../multiplayer-server/server');

async function reqJson(base, method, pathname, body = null, token = null) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + pathname, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function openSse(base, code, token) {
  return new Promise((resolve, reject) => {
    const events = [];
    const req = http.get(`${base}/api/rooms/${code}/events?token=${token}`, (res) => {
      if (res.statusCode !== 200) { reject(new Error('SSE HTTP ' + res.statusCode)); return; }
      let buf = '';
      res.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        let idx;
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const evLine = frame.split('\n').find((l) => l.startsWith('event:'));
          const dataLine = frame.split('\n').find((l) => l.startsWith('data:'));
          if (evLine && dataLine) {
            events.push({ event: evLine.slice(6).trim(), data: JSON.parse(dataLine.slice(5).trim()) });
          }
        }
      });
      resolve({ events, close: () => req.destroy() });
    });
    req.on('error', reject);
  });
}

async function waitFor(fn, ms = 2000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Timeout aguardando evento SSE');
}

(async () => {
  const server = createOnlineServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  let sse1 = null, sse2 = null;

  try {
    // 1. Health check
    const health = await reqJson(base, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.ok, true);
    assert.strictEqual(health.data.heroesCount, 10);
    assert.strictEqual(health.data.mapsCount, 6);

    // 2. Jogador 1 cria sala
    const created = await reqJson(base, 'POST', '/api/rooms', { playerName: 'AliceBR' });
    assert.strictEqual(created.status, 201);
    const code = created.data.roomCode;
    const token1 = created.data.token;
    assert.strictEqual(code.length, 6);
    assert.strictEqual(created.data.seat, 1);

    sse1 = await openSse(base, code, token1);
    await waitFor(() => sse1.events.length >= 1);

    // 3. Jogador 2 entra na sala
    const joined = await reqJson(base, 'POST', '/api/rooms/join', { roomCode: code, playerName: 'DraculaBR' });
    assert.strictEqual(joined.status, 200);
    const token2 = joined.data.token;
    assert.strictEqual(joined.data.seat, 2);

    // 3º jogador bloqueado
    const third = await reqJson(base, 'POST', '/api/rooms/join', { roomCode: code, playerName: 'Intruso' });
    assert.strictEqual(third.status, 409);

    sse2 = await openSse(base, code, token2);
    await waitFor(() => sse2.events.length >= 1);

    // 4. Seleção de mapa e heróis (J2 não pode trocar mapa)
    const badMap = await reqJson(base, 'POST', `/api/rooms/${code}/lobby`, { mapId: 'soho' }, token2);
    assert.strictEqual(badMap.status, 403);

    await reqJson(base, 'POST', `/api/rooms/${code}/lobby`, { mapId: 'mansao_baskerville', heroId: 'sherlock' }, token1);
    await reqJson(base, 'POST', `/api/rooms/${code}/lobby`, { heroId: 'dracula' }, token2);
    await reqJson(base, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, token1);
    await reqJson(base, 'POST', `/api/rooms/${code}/lobby`, { ready: true }, token2);

    // 5. Início da partida com mãos privadas reais
    const initialState = {
      activeArenaId: 'mansao_baskerville',
      activePlayer: 1,
      actionsLeft: 2,
      interactionState: 'IDLE',
      isGameOver: false,
      fighter1: {
        id: 'sherlock', name: 'Sherlock Holmes', hp: 16, maxHp: 16, pos: 0,
        hand: [{ name: 'Elementary', val: 3 }, { name: 'Deduce Strategy', val: 3 }],
        deck: [{ name: 'Counterpunch', val: 3 }], discard: [], sidekicks: []
      },
      fighter2: {
        id: 'dracula', name: 'Drácula', hp: 13, maxHp: 13, pos: 28,
        hand: [{ name: 'Beastform', val: 6 }, { name: 'Mistform', val: 0 }],
        deck: [{ name: 'Prey Upon', val: 0 }], discard: [], sidekicks: []
      },
    };
    const started = await reqJson(base, 'POST', `/api/rooms/${code}/lobby`, { type: 'start', initialState }, token1);
    assert.strictEqual(started.status, 200);

    // 6. Verificar PRIVACIDADE REAL nos dois lados via SSE
    await waitFor(() => sse1.events.some((e) => e.event === 'start'));
    await waitFor(() => sse2.events.some((e) => e.event === 'start'));
    const startP1 = sse1.events.find((e) => e.event === 'start').data.gameState;
    const startP2 = sse2.events.find((e) => e.event === 'start').data.gameState;

    assert.strictEqual(startP1.fighter1.hand[0].name, 'Elementary', 'P1 deve ver sua própria carta real');
    assert.strictEqual(startP1.fighter2.hand[0].hidden, true, 'P1 NÃO pode ver a carta real do P2');
    assert.strictEqual(startP1.fighter2.hand.length, 2, 'P1 vê apenas a contagem da mão do P2');

    assert.strictEqual(startP2.fighter2.hand[0].name, 'Beastform', 'P2 deve ver sua própria carta real');
    assert.strictEqual(startP2.fighter1.hand[0].hidden, true, 'P2 NÃO pode ver a carta real do P1');
    assert.strictEqual(startP2.fighter1.hand.length, 2, 'P2 vê apenas a contagem da mão do P1');

    // 7. Sincronização: P1 envia ataque (com mão do P2 mascarada no payload de P1) -> servidor preserva mão real do P2 e oculta carta de ataque do P1!
    const atkState = JSON.parse(JSON.stringify(startP1));
    atkState.interactionState = 'DEFEND_SELECT_CARD';
    atkState.pendingAttackCard = { name: 'Deduce Strategy', type: 'VERSATIL', val: 3, boost: 1 };
    atkState.fighter1.hand.pop();
    const syncRes = await reqJson(base, 'POST', `/api/rooms/${code}/sync`, {
      baseRevision: 1, eventLabel: 'Ataque declarado', state: atkState
    }, token1);
    assert.strictEqual(syncRes.status, 200);
    assert.strictEqual(syncRes.data.revision, 2);

    await waitFor(() => sse2.events.some((e) => e.event === 'state' && e.data.revision === 2));
    const stateAtP2 = sse2.events.find((e) => e.event === 'state' && e.data.revision === 2).data.gameState;
    assert.strictEqual(stateAtP2.fighter2.hand[0].name, 'Beastform', 'Mão real do P2 preservada após sync de P1!');
    assert.strictEqual(stateAtP2.pendingAttackCard.hidden, true, 'Carta de ataque oculta para P2 durante escolha de defesa!');

    // 8. Chat + Revanche + Saída
    const chatRes = await reqJson(base, 'POST', `/api/rooms/${code}/chat`, { text: 'Boa sorte!' }, token1);
    assert.strictEqual(chatRes.status, 200);
    await waitFor(() => sse2.events.some((e) => e.event === 'chat'));

    await reqJson(base, 'POST', `/api/rooms/${code}/rematch`, {}, token1);
    const rem2 = await reqJson(base, 'POST', `/api/rooms/${code}/rematch`, {}, token2);
    assert.strictEqual(rem2.data.room.phase, 'LOBBY', 'Revanche aceita por ambos retorna ao LOBBY');

    await reqJson(base, 'POST', `/api/rooms/${code}/leave`, {}, token1);
    await waitFor(() => sse2.events.some((e) => e.event === 'closed'));

    console.log('MULTIPLAYER_ONLINE_TESTS_OK: Salas, SSE, 10 heróis, 6 mapas, privacidade de mão, ataque oculto, chat e revanche 100% validados!');
  } finally {
    sse1?.close();
    sse2?.close();
    server.close();
  }
})().catch((err) => {
  console.error('FALHA NO TESTE MULTIPLAYER:', err);
  process.exit(1);
});
