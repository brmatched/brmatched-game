'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — SERVIDOR MULTIPLAYER ONLINE (STAGING RETROCOMPATÍVEL)
// Espelha multiplayer-server/server.js adicionando suporte completo à Beta 5.0
// (4 novos heróis, Jardins Suspensos, 16 estados B5_*, putBottomDeck, revelação
// controlada e feature-flag de protocolo para NUNCA quebrar clientes Beta 4.0).
// ============================================================================
const http = require('node:http');
const crypto = require('node:crypto');
const ON = require('./online_sync_beta5.js');

const VALID_HEROES_BETA4 = new Set([
  'medusa', 'arthur', 'alice', 'sinbad', 'bigfoot', 'robinhood',
  'sherlock', 'dracula', 'invisible', 'jekyll', 'beowulf', 'littlered'
]);
const VALID_HEROES_BETA5 = new Set([
  ...VALID_HEROES_BETA4,
  'aquiles', 'maria_sangrenta', 'sun_wukong', 'yennenga'
]);

const VALID_MAPS_BETA4 = new Set([
  'soho', 'mansao_baskerville', 'floresta_sherwood', 'yukon',
  'marmoreal', 'sarpedon', 'heorot'
]);
const VALID_MAPS_BETA5 = new Set([
  ...VALID_MAPS_BETA4,
  'jardins_suspensos'
]);

const VALID_TURN_TIMERS = new Set([0, 45, 60, 90, 120]);

function deepClone(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

function pickRandomFromSet(set, exclude = null) {
  const arr = [...set].filter((x) => x !== exclude);
  return arr[crypto.randomInt(arr.length)];
}

function getHeroSetForRoom(room) {
  return Number(room?.protocolVersion || 4) >= 5 ? VALID_HEROES_BETA5 : VALID_HEROES_BETA4;
}

function getMapSetForRoom(room) {
  return Number(room?.protocolVersion || 4) >= 5 ? VALID_MAPS_BETA5 : VALID_MAPS_BETA4;
}

function getControllingSeatBeta5(gs) {
  if (!gs || typeof gs !== 'object') return 0;
  const b5Seat = ON.brm5GetControllingSeat(gs);
  if (b5Seat === 1 || b5Seat === 2) return b5Seat;

  // Fallback 100% idêntico ao server.js da Beta 4.0
  const st = gs.interactionState || 'IDLE';
  if (st === 'ONLINE_RESOLVE_COMBAT' || st === 'ONLINE_TURN_START') return gs.activePlayer || 1;
  if (gs.pendingOnlineEffect?.controllerPlayer) return gs.pendingOnlineEffect.controllerPlayer;
  if (st === 'POST_COMBAT_MOVE' && Array.isArray(gs.postCombatQueue) && gs.postCombatQueue.length > 0) {
    return gs.postCombatQueue[0].controllerPlayer || gs.postCombatQueue[0].unit?.player || gs.activePlayer || 1;
  }
  if (st === 'WINGED_FRENZY_REVIVE' && gs.pendingWingedFrenzyRevive?.player) return gs.pendingWingedFrenzyRevive.player;
  if (st === 'SETUP_SIDEKICKS' || st === 'SETUP_ALICE_SIZE' || st === 'SETUP_FOG' || st === 'SETUP_MULLIGAN') {
    return gs.currentSetupTask?.player || 1;
  }
  if (st === 'DEFEND_SELECT_CARD' && gs.tempTarget?.player) return gs.tempTarget.player;
  if (st === 'LOOKING_GLASS_TELEPORT' && gs.pendingTeleportController) return gs.pendingTeleportController;
  if (st === 'ONLINE_LOOKING_GLASS' && gs.pendingLookingGlassPlayer) return gs.pendingLookingGlassPlayer;
  if (st === 'CHOOSE_COMBAT_MOVER' && gs.pendingCombatMoveChoice?.controllerPlayer) return gs.pendingCombatMoveChoice.controllerPlayer;
  if (st === 'BIGFOOT_ZONE_SELECT' && gs.pendingBigfootZoneSelection?.ownerPlayer) return gs.pendingBigfootZoneSelection.ownerPlayer;
  return gs.activePlayer || 1;
}

function maskFighterPrivate(fighter, allowRevealHand = false) {
  if (!fighter) return fighter;
  const copy = deepClone(fighter);
  if (!allowRevealHand && Array.isArray(copy.hand)) {
    copy.hand = copy.hand.map((_, idx) => ({
      hidden: true, hiddenIndex: idx, name: 'Carta Oculta', type: 'HIDDEN', val: 0, boost: 0
    }));
  }
  if (Array.isArray(copy.deck)) {
    copy.deck = copy.deck.map((_, idx) => ({
      hidden: true, hiddenIndex: idx, name: 'Baralho', type: 'HIDDEN', val: 0, boost: 0
    }));
  }
  return copy;
}

function buildStateForSeatBeta5(room, seat) {
  if (!room.gameState) return null;
  const st = deepClone(room.gameState);
  const b5Meta = ON.BETA5_ONLINE_STATES[st.interactionState];
  const controller = getControllingSeatBeta5(st);
  const b5RevealForSeat = Boolean(b5Meta?.revealOpponentHandToOwner && seat > 0 && seat === controller);

  if (seat === 0) {
    st.fighter1 = maskFighterPrivate(st.fighter1, false);
    st.fighter2 = maskFighterPrivate(st.fighter2, false);
  } else {
    const revealForSeat = st.revealHandToSeat === seat || b5RevealForSeat;
    if (seat === 1) st.fighter2 = maskFighterPrivate(st.fighter2, revealForSeat);
    else st.fighter1 = maskFighterPrivate(st.fighter1, revealForSeat);
  }

  // Oculta carta de ataque durante DEFEND_SELECT_CARD (Ataque Bônus em B5_BONUS_ATTACK_DEFENSE é público!)
  if (st.interactionState === 'DEFEND_SELECT_CARD') {
    const attackerSeat = st.activePlayer === 1 ? 1 : 2;
    if (seat !== attackerSeat && st.pendingAttackCard) {
      st.pendingAttackCard = { hidden: true, name: 'Carta Virada', type: 'HIDDEN', val: 0, boost: 0 };
    }
  }
  return st;
}

function mergeGameStateBeta5(room, senderSeat, incomingState, opponentOps = []) {
  const prev = room.gameState;
  const next = deepClone(incomingState);
  const oppKey = senderSeat === 1 ? 'fighter2' : 'fighter1';
  const myKey = senderSeat === 1 ? 'fighter1' : 'fighter2';

  if (prev && prev[oppKey] && next[oppKey]) {
    const incomingOppHand = Array.isArray(next[oppKey].hand) ? next[oppKey].hand : [];
    const incomingOppDeck = Array.isArray(next[oppKey].deck) ? next[oppKey].deck : [];
    const hasOppHandOp = Array.isArray(opponentOps) && opponentOps.some(
      (op) => op && (op.type === 'discardIndex' || op.type === 'discardRandom' || op.type === 'draw' || op.type === 'putBottomDeck')
    );
    const hasOppDeckOp = Array.isArray(opponentOps) && opponentOps.some(
      (op) => op && (op.type === 'draw' || op.type === 'discardTopDeck' || op.type === 'putBottomDeck')
    );
    const oppHandMasked = incomingOppHand.some((c) => c && c.hidden) || (hasOppHandOp && Array.isArray(prev[oppKey].hand));
    const oppDeckMasked = incomingOppDeck.some((c) => c && c.hidden) || (hasOppDeckOp && Array.isArray(prev[oppKey].deck));

    const realOppHand = oppHandMasked ? deepClone(prev[oppKey].hand || []) : incomingOppHand;
    const realOppDeck = oppDeckMasked ? deepClone(prev[oppKey].deck || []) : incomingOppDeck;

    if (Array.isArray(opponentOps)) {
      for (const op of opponentOps) {
        if (!op || typeof op !== 'object') continue;
        if (op.type === 'putBottomDeck') {
          ON.brm5ApplyServerOpponentOp(realOppHand, realOppDeck, op);
        } else if (op.type === 'draw') {
          const count = Math.max(0, Math.min(10, Number(op.count) || 1));
          for (let i = 0; i < count; i++) {
            if (realOppDeck.length) realOppHand.push(realOppDeck.pop());
          }
        } else if (op.type === 'discardIndex' && Number.isInteger(op.index) && realOppHand[op.index]) {
          const [removed] = realOppHand.splice(op.index, 1);
          next[oppKey].discard = Array.isArray(next[oppKey].discard) ? next[oppKey].discard : [];
          if (!op.alreadyInDiscard && removed) next[oppKey].discard.push(removed);
        } else if (op.type === 'discardRandom' && realOppHand.length) {
          const idx = crypto.randomInt(realOppHand.length);
          const [removed] = realOppHand.splice(idx, 1);
          next[oppKey].discard = Array.isArray(next[oppKey].discard) ? next[oppKey].discard : [];
          if (removed) next[oppKey].discard.push(removed);
          next.lastServerRandomDiscard = removed;
        } else if (op.type === 'discardTopDeck' && realOppDeck.length) {
          const removed = realOppDeck.pop();
          next[oppKey].discard = Array.isArray(next[oppKey].discard) ? next[oppKey].discard : [];
          if (removed) next[oppKey].discard.push(removed);
        }
      }
    }

    next[oppKey].hand = realOppHand;
    next[oppKey].deck = realOppDeck;
  }

  if (prev && prev.pendingAttackCard && next.pendingAttackCard?.hidden) {
    next.pendingAttackCard = deepClone(prev.pendingAttackCard);
  }
  if (prev && prev[myKey] && Array.isArray(next[myKey]?.hand) && next[myKey].hand.some((c) => c && c.hidden)) {
    next[myKey].hand = deepClone(prev[myKey].hand || []);
  }
  if (prev && prev[myKey] && Array.isArray(next[myKey]?.deck) && next[myKey].deck.some((c) => c && c.hidden)) {
    next[myKey].deck = deepClone(prev[myKey].deck || []);
  }

  next.lastActorSeat = senderSeat;
  return next;
}

function createBeta5OnlineServer() {
  const rooms = new Map();

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk.toString('utf8')));
      req.on('end', () => {
        if (!raw.trim()) return resolve({});
        try { resolve(JSON.parse(raw)); } catch { reject(Object.assign(new Error('JSON inválido'), { status: 400 })); }
      });
      req.on('error', reject);
    });

  const sendJson = (res, status, payload) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  };

  const publicRoomView = (room, seat) => ({
    code: room.code,
    phase: room.phase,
    protocolVersion: room.protocolVersion,
    mapId: room.mapId,
    revision: room.revision,
    serverNow: Date.now(),
    yourSeat: seat,
    isSpectator: seat === 0,
    turnTimerSec: room.turnTimerSec,
    turnStartedAt: room.turnStartedAt,
    players: [1, 2].map((s) => (room.players[s] ? { seat: s, name: room.players[s].name, heroId: room.players[s].heroId, ready: room.players[s].ready } : null)),
    gameState: buildStateForSeatBeta5(room, seat)
  });

  const broadcast = (room, event = 'room') => {
    for (const s of [1, 2]) {
      const p = room.players[s];
      if (!p) continue;
      const payload = `event: ${event}\ndata: ${JSON.stringify(publicRoomView(room, s))}\n\n`;
      for (const c of p.clients) if (!c.writableEnded && !c.destroyed) c.write(payload);
    }
    const specPayload = `event: ${event}\ndata: ${JSON.stringify(publicRoomView(room, 0))}\n\n`;
    for (const sp of room.spectators.values()) {
      for (const c of sp.clients) if (!c.writableEnded && !c.destroyed) c.write(specPayload);
    }
  };

  const authRoom = (req, code, qToken = null) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room) throw Object.assign(new Error('Sala não encontrada'), { status: 404 });
    const token = qToken || (String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)?.[1] || '');
    if (room.players[1]?.token === token) return { room, seat: 1, player: room.players[1], isSpectator: false };
    if (room.players[2]?.token === token) return { room, seat: 2, player: room.players[2], isSpectator: false };
    if (room.spectators.has(token)) return { room, seat: 0, player: room.spectators.get(token), isSpectator: true };
    throw Object.assign(new Error('Token inválido'), { status: 401 });
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    try {
      if (req.method === 'GET' && u.pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'brmatched-online-beta5-staging',
          version: '5.0.0-staging',
          heroesBeta4: VALID_HEROES_BETA4.size,
          heroesBeta5: VALID_HEROES_BETA5.size,
          mapsBeta4: VALID_MAPS_BETA4.size,
          mapsBeta5: VALID_MAPS_BETA5.size,
          roomsActive: rooms.size
        });
      }

      if (req.method === 'POST' && u.pathname === '/api/rooms') {
        const data = await readBody(req);
        const protocolVersion = Number(data.protocolVersion) >= 5 ? 5 : 4;
        const heroSet = protocolVersion >= 5 ? VALID_HEROES_BETA5 : VALID_HEROES_BETA4;
        const mapSet = protocolVersion >= 5 ? VALID_MAPS_BETA5 : VALID_MAPS_BETA4;
        const code = String(crypto.randomInt(100000, 999999));
        const token = crypto.randomBytes(24).toString('hex');
        const room = {
          code,
          protocolVersion,
          phase: 'LOBBY',
          mapId: mapSet.has(data.mapId) ? data.mapId : (data.mapId === 'random' ? 'random' : 'soho'),
          revision: 0,
          turnTimerSec: VALID_TURN_TIMERS.has(Number(data.turnTimerSec)) ? Number(data.turnTimerSec) : 0,
          turnStartedAt: null,
          spectators: new Map(),
          players: {
            1: { seat: 1, name: data.playerName || 'J1', token, heroId: heroSet.has(data.heroId) ? data.heroId : (data.heroId === 'random' ? 'random' : 'sherlock'), ready: false, clients: new Set() },
            2: null
          },
          gameState: null
        };
        rooms.set(code, room);
        return sendJson(res, 201, { roomCode: code, seat: 1, token, room: publicRoomView(room, 1) });
      }

      if (req.method === 'POST' && u.pathname === '/api/rooms/join') {
        const data = await readBody(req);
        const room = rooms.get(String(data.roomCode || '').toUpperCase());
        if (!room) return sendJson(res, 404, { error: 'Sala não encontrada' });
        const token = crypto.randomBytes(24).toString('hex');
        if (data.spectate) {
          room.spectators.set(token, { token, name: data.playerName || 'Spec', clients: new Set() });
          return sendJson(res, 200, { roomCode: room.code, seat: 0, role: 'spectator', token, room: publicRoomView(room, 0) });
        }
        const heroSet = getHeroSetForRoom(room);
        room.players[2] = {
          seat: 2,
          name: data.playerName || 'J2',
          token,
          heroId: heroSet.has(data.heroId) ? data.heroId : (data.heroId === 'random' ? 'random' : 'dracula'),
          ready: false,
          clients: new Set()
        };
        broadcast(room, 'room');
        return sendJson(res, 200, { roomCode: room.code, seat: 2, token, room: publicRoomView(room, 2) });
      }

      const m = u.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(events|lobby|sync|timeout))?$/i);
      if (!m) return sendJson(res, 404, { error: 'Rota não encontrada' });
      const [, code, action] = m;

      if (action === 'events' && req.method === 'GET') {
        const { room, seat, player } = authRoom(req, code, u.searchParams.get('token'));
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' });
        player.clients.add(res);
        res.write(`event: room\ndata: ${JSON.stringify(publicRoomView(room, seat))}\n\n`);
        req.on('close', () => player.clients.delete(res));
        return;
      }

      if (!action && req.method === 'GET') {
        const { room, seat } = authRoom(req, code);
        return sendJson(res, 200, { room: publicRoomView(room, seat) });
      }

      if (action === 'lobby' && req.method === 'POST') {
        const { room, seat, player, isSpectator } = authRoom(req, code);
        if (isSpectator) return sendJson(res, 403, { error: 'Espectadores não alteram lobby' });
        const data = await readBody(req);
        const heroSet = getHeroSetForRoom(room);
        const mapSet = getMapSetForRoom(room);
        if (data.heroId && (heroSet.has(data.heroId) || data.heroId === 'random')) player.heroId = data.heroId;
        if (data.mapId && seat === 1 && (mapSet.has(data.mapId) || data.mapId === 'random')) room.mapId = data.mapId;
        if (typeof data.ready === 'boolean') player.ready = data.ready;
        if (data.type === 'start') {
          if (room.mapId === 'random' || !mapSet.has(room.mapId)) room.mapId = pickRandomFromSet(mapSet);
          if (room.players[1].heroId === 'random' || !heroSet.has(room.players[1].heroId)) {
            room.players[1].heroId = pickRandomFromSet(heroSet, room.players[2].heroId !== 'random' ? room.players[2].heroId : null);
          }
          if (room.players[2].heroId === 'random' || !heroSet.has(room.players[2].heroId)) {
            room.players[2].heroId = pickRandomFromSet(heroSet, room.players[1].heroId);
          }
          room.phase = 'PLAYING';
          room.revision = 1;
          room.turnStartedAt = Date.now();
          room.gameState = data.initialState ? deepClone(data.initialState) : null;
          broadcast(room, 'start');
          return sendJson(res, 200, { ok: true, room: publicRoomView(room, seat) });
        }
        broadcast(room, 'room');
        return sendJson(res, 200, { ok: true, room: publicRoomView(room, seat) });
      }

      if (action === 'sync' && req.method === 'POST') {
        const { room, seat, isSpectator } = authRoom(req, code);
        if (isSpectator) return sendJson(res, 403, { error: 'Espectadores não podem sincronizar estado' });
        const data = await readBody(req);
        const expectedSeat = getControllingSeatBeta5(room.gameState);
        if (room.gameState && expectedSeat && seat !== expectedSeat) {
          return sendJson(res, 403, { error: `Fora da vez: assento controlador é ${expectedSeat}`, expectedSeat });
        }
        if (Number.isInteger(data.baseRevision) && data.baseRevision !== room.revision) {
          return sendJson(res, 409, { error: 'Revisão desatualizada', room: publicRoomView(room, seat) });
        }
        room.gameState = mergeGameStateBeta5(room, seat, data.state, data.opponentOps || []);
        room.revision += 1;
        room.turnStartedAt = Date.now();
        broadcast(room, 'state');
        return sendJson(res, 200, { ok: true, revision: room.revision, room: publicRoomView(room, seat) });
      }

      if (action === 'timeout' && req.method === 'POST') {
        const { room, seat } = authRoom(req, code);
        const resTimeout = ON.brm5AutoResolveTimeout(room.gameState);
        room.revision += 1;
        room.turnStartedAt = Date.now();
        broadcast(room, 'state');
        return sendJson(res, 200, { ok: true, timeout: resTimeout, revision: room.revision, room: publicRoomView(room, seat) });
      }

      return sendJson(res, 404, { error: 'Ação desconhecida' });
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Erro interno' });
    }
  });

  return { server, rooms };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    VALID_HEROES_BETA4,
    VALID_HEROES_BETA5,
    VALID_MAPS_BETA4,
    VALID_MAPS_BETA5,
    getControllingSeatBeta5,
    buildStateForSeatBeta5,
    mergeGameStateBeta5,
    createBeta5OnlineServer
  };
}
