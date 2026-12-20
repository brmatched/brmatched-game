/* ==========================================================================
   BRMATCHED — Cliente Multiplayer Online (v4.0 Arena Oficial)
   Conecta a Arena oficial do Beta 4.0 (12 heróis, 7 arenas, 360 cartas)
   ao servidor de salas via REST + SSE, mantendo a mão de cada jogador privada.
   ========================================================================== */
(() => {
  'use strict';

  const STORAGE_SERVER_KEY = 'brmatched_online_server_v3';
  const STORAGE_NAME_KEY = 'brmatched_online_name_v3';
  const SESSION_ROOM_KEY = 'brmatched_online_session_v3';
  const OFFICIAL_SERVER_URL = 'https://brmatched-online.onrender.com';

  function defaultServerUrl() {
    try {
      const saved = localStorage.getItem(STORAGE_SERVER_KEY);
      if (saved && /^https?:\/\//i.test(saved) && !/^http:\/\/localhost:8787\/?$/i.test(saved)) {
        return saved.replace(/\/+$/, '');
      }
    } catch {}
    if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
      return window.location.origin.replace(/\/+$/, '');
    }
    return OFFICIAL_SERVER_URL;
  }

  const state = {
    serverUrl: defaultServerUrl(),
    playerName: '',
    roomCode: '',
    seat: 0,
    isSpectator: false,
    token: '',
    revision: 0,
    lastAppliedRevision: -1,
    room: null,
    es: null,
    applyingRemote: false,
    syncTimer: null,
    lastSyncHash: '',
    pingMs: null,
    pingTimer: null,
    pollTimer: null,
    turnTimerLoop: null,
    lastTimerWarnAt: 0,
    lastTimerCritAt: 0,
    lastTimerAutoEndAt: 0,
    inMatch: false,
    chatOpen: false,
    emoteTrayOpen: false,
    lastEmoteSentAt: 0,
    lastEmoteToastChatId: 0,
    lastAutoRematchId: 0,
    afkClaimBusy: false,
    unreadChat: 0,
    isPublicMode: true,
    createTurnTimerSec: 0,
    publicRooms: [],
    publicListTimer: null,
    publicListLoading: false,
  };

  try {
    state.playerName = localStorage.getItem(STORAGE_NAME_KEY) || '';
  } catch {}

  const $ = (id) => document.getElementById(id);

  function normalizeServerUrl(raw) {
    const trimmed = String(raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return defaultServerUrl();
    if (!/^https?:\/\//i.test(trimmed)) return 'http://' + trimmed;
    return trimmed;
  }

  function saveSession() {
    try {
      if (state.roomCode && state.token) {
        const payload = JSON.stringify({
          serverUrl: state.serverUrl,
          roomCode: state.roomCode,
          seat: state.seat,
          isSpectator: !!state.isSpectator,
          token: state.token,
          playerName: state.playerName,
          savedAt: Date.now(),
        });
        sessionStorage.setItem(SESSION_ROOM_KEY, payload);
        localStorage.setItem(SESSION_ROOM_KEY, payload);
      } else {
        sessionStorage.removeItem(SESSION_ROOM_KEY);
        localStorage.removeItem(SESSION_ROOM_KEY);
      }
    } catch {}
  }

  function loadSavedSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_ROOM_KEY) || localStorage.getItem(SESSION_ROOM_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved?.roomCode || !saved?.token) return null;
      if (saved.savedAt && Date.now() - Number(saved.savedAt) > 1000 * 60 * 90) {
        sessionStorage.removeItem(SESSION_ROOM_KEY);
        localStorage.removeItem(SESSION_ROOM_KEY);
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  }

  async function api(method, endpoint, body = null) {
    const url = `${state.serverUrl}${endpoint}`;
    const headers = {};
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (body !== null) headers['Content-Type'] = 'application/json';
    const res = await fetch(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Erro HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function setStatus(msg, kind = 'info') {
    const el = $('ol-status-msg');
    if (el) {
      el.textContent = msg;
      el.dataset.kind = kind;
      el.hidden = !msg;
    }
  }

  async function checkServerHealth(silent = false) {
    const badge = $('ol-server-health');
    const urlInput = $('ol-server-url');
    if (urlInput && urlInput.value.trim()) {
      state.serverUrl = normalizeServerUrl(urlInput.value);
      try { localStorage.setItem(STORAGE_SERVER_KEY, state.serverUrl); } catch {}
    }
    const t0 = performance.now();
    if (badge) {
      badge.innerHTML = '<span class="ol-health-dot"></span> CONECTANDO...';
      badge.dataset.state = 'wait';
    }
    if (!silent) setStatus('Conectando ao servidor oficial (na primeira conexão do dia pode levar até ~20s)...', 'info');
    try {
      const info = await api('GET', '/api/health');
      const ms = Math.max(1, Math.round(performance.now() - t0));
      state.pingMs = ms;
      if (badge) {
        const roomsTxt = info.roomsActive > 0 ? ` · ${info.roomsActive} SALA(S)` : '';
        badge.innerHTML = `<span class="ol-health-dot"></span> SERVIDOR ONLINE${roomsTxt}`;
        badge.title = `Servidor oficial conectado (${ms}ms)`;
        badge.dataset.state = 'ok';
      }
      const hudPing = $('ol-hud-ping');
      if (hudPing) hudPing.textContent = `🟢 ${ms}ms`;
      if (!silent) setStatus('Servidor oficial pronto! Crie uma sala ou entre com um código de 6 números.', 'ok');
      return true;
    } catch {
      state.pingMs = null;
      if (badge) {
        badge.innerHTML = '<span class="ol-health-dot"></span> SERVIDOR OFFLINE';
        badge.title = 'Sem conexão — clique em Servidor / avançado → Testar Conexão';
        badge.dataset.state = 'err';
      }
      const hudPing = $('ol-hud-ping');
      if (hudPing) hudPing.textContent = '🔴 Reconectando';
      if (!silent) setStatus('Não foi possível conectar ao servidor. Aguarde alguns segundos e clique em Testar Conexão.', 'err');
      return false;
    }
  }

  function closeStream() {
    if (state.es) {
      try { state.es.close(); } catch {}
      state.es = null;
    }
    if (state.pingTimer) {
      clearInterval(state.pingTimer);
      state.pingTimer = null;
    }
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    if (state.turnTimerLoop) {
      clearInterval(state.turnTimerLoop);
      state.turnTimerLoop = null;
    }
  }

  let pollInFlight = false;
  async function pollRoomState() {
    if (pollInFlight || !state.roomCode || !state.token) return;
    pollInFlight = true;
    try {
      const res = await api('GET', `/api/rooms/${encodeURIComponent(state.roomCode)}`);
      if (res?.room) onRoomUpdate(res.room, 'poll');
    } catch (err) {
      if (err?.status === 404) {
        leaveLocalState();
        setStatus('A sala foi encerrada pelo anfitrião.', 'err');
        if (typeof showScreen === 'function') showScreen('online-lobby-screen');
      }
    } finally {
      pollInFlight = false;
    }
  }

  function connectStream() {
    closeStream();
    if (!state.roomCode || !state.token) return;
    const url = `${state.serverUrl}/api/rooms/${encodeURIComponent(state.roomCode)}/events?token=${encodeURIComponent(state.token)}`;
    const es = new EventSource(url);
    state.es = es;

    const handleRoomEvent = (ev, kind) => {
      let room = null;
      try {
        room = JSON.parse(ev.data);
      } catch (parseErr) {
        console.warn('[BRMATCHED Online] SSE JSON inválido:', parseErr);
        return;
      }
      try {
        onRoomUpdate(room, kind);
      } catch (err) {
        console.error('[BRMATCHED Online] Erro ao processar evento', kind, err);
        setStatus(`Erro ao atualizar sala (${kind}): ${err?.message || err}`, 'err');
      }
    };

    es.addEventListener('room', (ev) => handleRoomEvent(ev, 'room'));
    es.addEventListener('peer', (ev) => handleRoomEvent(ev, 'peer'));
    es.addEventListener('start', (ev) => handleRoomEvent(ev, 'start'));
    es.addEventListener('state', (ev) => handleRoomEvent(ev, 'state'));
    es.addEventListener('chat', (ev) => handleRoomEvent(ev, 'chat'));
    es.addEventListener('closed', (ev) => {
      let reason = 'A sala foi encerrada.';
      try { reason = JSON.parse(ev.data).reason || reason; } catch {}
      leaveLocalState();
      setStatus(reason, 'err');
      if (typeof showScreen === 'function') showScreen('online-lobby-screen');
    });
    es.onerror = () => {
      const hudPing = $('ol-hud-ping');
      if (hudPing) hudPing.textContent = '🟡 Reconectando...';
    };

    state.pingTimer = setInterval(() => checkServerHealth(true), 15000);
    // Polling de segurança a cada 2,5s para garantir início/sincronia mesmo se SSE for bloqueado por antivírus/proxy
    state.pollTimer = setInterval(pollRoomState, 2500);
    state.turnTimerLoop = setInterval(updateTurnTimerUI, 500);
  }

  function updateTurnTimerUI() {
    const el = $('ol-hud-timer');
    const txtEl = $('ol-hud-timer-text');
    const fillEl = $('ol-hud-timer-fill');
    const afkBtn = $('ol-hud-afk-btn');
    if (!el) return;
    const sec = Number(state.room?.turnTimerSec || 0);
    const startedAt = Number(state.room?.turnStartedAt || 0);
    const active = state.inMatch && state.room?.phase === 'PLAYING' && sec > 0 && startedAt > 0 && !(typeof isGameOver !== 'undefined' && isGameOver);
    el.hidden = !active;
    if (!active) {
      if (afkBtn) afkBtn.hidden = true;
      return;
    }
    const nowSynced = Date.now() + (Number(state.clockOffsetMs) || 0);
    const elapsedMs = Math.max(0, nowSynced - startedAt);
    const remMs = Math.max(0, sec * 1000 - elapsedMs);
    const rem = Math.ceil(remMs / 1000);
    const pct = Math.max(0, Math.min(100, (remMs / (sec * 1000)) * 100));
    const isMyControl = !state.isSpectator && state.seat > 0 && typeof onlineControllingSeat === 'function' && onlineControllingSeat() === state.seat;
    const prefix = state.isSpectator ? '⏱️' : (isMyControl ? '⏱️ SEU TURNO:' : '⏱️ OPONENTE:');
    if (txtEl) txtEl.textContent = `${prefix} ${rem}s`;
    else el.textContent = `${prefix} ${rem}s`;
    if (fillEl) fillEl.style.width = `${pct.toFixed(1)}%`;
    el.dataset.level = rem <= 10 ? 'crit' : (rem <= 20 ? 'warn' : 'ok');
    el.dataset.mine = isMyControl ? '1' : '0';

    if (isMyControl && rem <= 10 && rem > 0 && state.lastTimerWarnAt !== startedAt) {
      state.lastTimerWarnAt = startedAt;
      if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 860, 'triangle', 0.16);
      if (typeof brmOnlineShowTurnToast === 'function') brmOnlineShowTurnToast('⏱️ Últimos 10 segundos do seu turno!', 'turn');
    }
    if (isMyControl && rem <= 3 && rem > 0 && state.lastTimerCritAt !== startedAt) {
      state.lastTimerCritAt = startedAt;
      if (typeof playSoundEffect === 'function') playSoundEffect('error.mp3', 980, 'square', 0.14);
    }
    if (isMyControl && rem === 0 && state.lastTimerAutoEndAt !== startedAt) {
      if (typeof interactionState !== 'undefined' && typeof brmOnlineHandleTurnTimeout === 'function') {
        const handled = brmOnlineHandleTurnTimeout();
        if (handled !== false) {
          state.lastTimerAutoEndAt = startedAt;
          if (typeof brmOnlineShowTurnToast === 'function') brmOnlineShowTurnToast('⏱️ Tempo esgotado! Ação automática aplicada.', 'turn');
        }
      }
    }
    if (afkBtn) {
      const canClaimAfk = !state.isSpectator && state.seat > 0 && !isMyControl && elapsedMs >= (sec * 1000 + 5000);
      afkBtn.hidden = !canClaimAfk;
      afkBtn.disabled = !!state.afkClaimBusy;
    }
  }

  async function claimAfkTimeout() {
    if (!state.roomCode || !state.token || state.isSpectator || state.afkClaimBusy) return;
    state.afkClaimBusy = true;
    const btn = $('ol-hud-afk-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Pulando...'; }
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/claim-timeout`, {});
      if (res?.room) onRoomUpdate(res.room, 'state');
      if (typeof playSoundEffect === 'function') playSoundEffect('confirm.mp3', 640, 'sine', 0.15);
      if (typeof brmOnlineShowTurnToast === 'function') brmOnlineShowTurnToast('⏭️ Turno AFK do adversário pulado!', 'turn');
    } catch (err) {
      if (typeof brmOnlineShowTurnToast === 'function') brmOnlineShowTurnToast(`⏱️ ${err?.message || 'Aguarde mais alguns segundos.'}`, 'info');
    } finally {
      state.afkClaimBusy = false;
      if (btn) { btn.disabled = false; btn.textContent = '⏭️ Pular AFK'; }
      updateTurnTimerUI();
    }
  }

  function leaveLocalState() {
    closeStream();
    clearTimeout(state.syncTimer);
    clearTimeout(deferredApplyTimer);
    deferredApplyTimer = null;
    state.roomCode = '';
    state.seat = 0;
    state.isSpectator = false;
    state.token = '';
    state.room = null;
    state.revision = 0;
    state.lastAppliedRevision = -1;
    state.inMatch = false;
    state.lastSyncHash = '';
    saveSession();
    if (typeof window.onlineMySeat !== 'undefined') window.onlineMySeat = 0;
    const bar = $('online-arena-bar');
    if (bar) bar.hidden = true;
    const chatBox = $('online-arena-chat');
    if (chatBox) chatBox.hidden = true;
    const emoteTray = $('online-arena-emote-tray');
    if (emoteTray) emoteTray.hidden = true;
    state.emoteTrayOpen = false;
    renderLobbyUI();
  }

  let deferredApplyTimer = null;
  function onRoomUpdate(room, kind) {
    if (!room) return;
    if (Number.isFinite(Number(room.serverNow)) && Number(room.serverNow) > 0) {
      state.clockOffsetMs = Number(room.serverNow) - Date.now();
    }
    const prevRev = state.revision || 0;
    const incomingRevNum = Number(room.revision || 0);
    // Ignora respostas atrasadas de polling/SSE com revisão anterior durante a mesma partida
    if (
      state.inMatch &&
      state.room?.phase === room.phase &&
      (room.phase === 'PLAYING' || room.phase === 'FINISHED') &&
      kind !== 'start' &&
      kind !== 'retry' &&
      incomingRevNum > 0 &&
      incomingRevNum < prevRev
    ) {
      return;
    }
    const prevBoth = hasBothPlayers(state.room);
    const prevChatLen = state.room?.chat?.length || 0;
    state.room = room;
    state.seat = (room.yourSeat === 0) ? 0 : (room.yourSeat || state.seat);
    state.isSpectator = !!room.isSpectator || state.seat === 0;
    state.revision = (room.phase === 'LOBBY' || kind === 'start') ? incomingRevNum : Math.max(prevRev, incomingRevNum);

    if (!prevBoth && hasBothPlayers(room) && room.phase === 'LOBBY') {
      setStatus('🎉 Os dois jogadores estão na sala! Escolham seus heróis (ou 🎲 Aleatório), a arena e cliquem em CONFIRMAR PRONTO.', 'ok');
      if (typeof playSoundEffect === 'function') playSoundEffect('confirm.mp3', 740, 'sine', 0.24);
      try { window.BRMatchedDesktop?.flashFrame?.(true); } catch {}
      if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus?.())) {
        document.title = '🎉 ADVERSÁRIO ENTROU! — BRMATCHED';
      }
    }

    if (state.inMatch && (room.chat?.length || 0) > prevChatLen) {
      const added = (room.chat || []).slice(prevChatLen);
      const fromOther = added.filter((m) => m && m.seat !== state.seat && m.seat !== 0);
      if ((kind === 'chat' || kind === 'poll') && !state.chatOpen) {
        state.unreadChat += added.length;
        if (fromOther.length && typeof playSoundEffect === 'function') {
          playSoundEffect('click.mp3', 780, 'sine', 0.14);
        }
      }
      for (const msg of added) {
        if (!msg || msg.seat === 0) continue;
        const msgId = Number(msg.id || 0);
        if (msgId > 0 && msgId <= state.lastEmoteToastChatId) continue;
        if (msg.isEmote || (msg.seat !== state.seat && !state.chatOpen && String(msg.text || '').length <= 48)) {
          if (msgId > state.lastEmoteToastChatId) state.lastEmoteToastChatId = msgId;
          showEmoteBubble(msg);
        }
      }
    }

    renderLobbyUI();
    renderArenaBar();
    renderChatMessages();
    syncGameOverUI();

    if (room.phase === 'LOBBY' && state.inMatch) {
      // Voltou para o lobby (ex.: revanche aceita ou convidado saiu)
      state.inMatch = false;
      state.lastAppliedRevision = -1;
      state.lastSyncHash = '';
      state.lastTimerWarnAt = 0;
      state.lastTimerCritAt = 0;
      state.lastTimerAutoEndAt = 0;
      state.emoteTrayOpen = false;
      const goOverlay = $('game-over-overlay');
      if (goOverlay) goOverlay.style.display = 'none';
      if (typeof window !== 'undefined') window.BRMatchedFinalFX?.reset?.();
      const bar = $('online-arena-bar');
      if (bar) bar.hidden = true;
      const emoteTray = $('online-arena-emote-tray');
      if (emoteTray) emoteTray.hidden = true;
      const chatBox = $('online-arena-chat');
      if (chatBox) chatBox.hidden = true;
      // Revanche em 1 clique: se ambos escolheram instantânea, o Host inicia automaticamente sem cliques extras!
      const instantId = Number(room.rematchInstantId || 0);
      if (instantId > 0 && instantId !== state.lastAutoRematchId && state.seat === 1 && hasBothPlayers(room) && room.players[0]?.ready && room.players[1]?.ready) {
        state.lastAutoRematchId = instantId;
        setStatus('⚡ Revanche aceita! Iniciando nova batalha automaticamente...', 'ok');
        setTimeout(() => { if (state.room?.phase === 'LOBBY') startMatch(); }, 180);
        return;
      }
      if (instantId > 0) {
        setStatus('⚡ Revanche aceita! Aguardando o anfitrião iniciar a nova batalha...', 'ok');
        if (typeof showScreen === 'function') showScreen('online-lobby-screen');
        return;
      }
      if (typeof showScreen === 'function') showScreen('online-lobby-screen');
      setStatus('De volta ao lobby da sala! Escolham os heróis para a revanche.', 'ok');
      return;
    }

    if (room.phase === 'LOBBY' && !state.inMatch) {
      const instantId = Number(room.rematchInstantId || 0);
      if (instantId > 0 && instantId !== state.lastAutoRematchId && state.seat === 1 && hasBothPlayers(room) && room.players[0]?.ready && room.players[1]?.ready) {
        state.lastAutoRematchId = instantId;
        setTimeout(() => { if (state.room?.phase === 'LOBBY') startMatch(); }, 180);
      }
    }

    if ((room.phase === 'PLAYING' || room.phase === 'FINISHED') && room.gameState) {
      const needEnterArena = !state.inMatch || !$('arena-screen')?.classList.contains('active');
      const incomingRev = Number(room.revision || 0);
      if (needEnterArena) {
        enterOnlineArenaFromRoom(room);
        state.lastAppliedRevision = incomingRev;
      } else if (kind === 'start') {
        state.lastSyncHash = '';
        state.lastTimerWarnAt = 0;
        state.lastTimerAutoEndAt = 0;
        applyRemoteState(room.gameState);
        state.lastAppliedRevision = incomingRev;
      } else if (incomingRev > state.lastAppliedRevision && room.gameState.lastActorSeat !== state.seat) {
        const applied = applyRemoteState(room.gameState);
        if (applied !== false) {
          state.lastAppliedRevision = incomingRev;
        } else if (!deferredApplyTimer) {
          deferredApplyTimer = setTimeout(() => {
            deferredApplyTimer = null;
            if (state.inMatch && state.room?.gameState && Number(state.room.revision || 0) > state.lastAppliedRevision) {
              onRoomUpdate(state.room, 'retry');
            }
          }, 250);
        }
      }
    }
  }

  function enterOnlineArenaFromRoom(room) {
    state.applyingRemote = true;
    state.lastSyncHash = '';
    state.lastTimerWarnAt = 0;
    state.lastTimerCritAt = 0;
    state.lastTimerAutoEndAt = 0;
    state.emoteTrayOpen = false;
    const goOverlay = $('game-over-overlay');
    if (goOverlay) goOverlay.style.display = 'none';
    if (typeof window !== 'undefined') window.BRMatchedFinalFX?.reset?.();
    const emoteTray = $('online-arena-emote-tray');
    if (emoteTray) emoteTray.hidden = true;
    const tailMsg = Array.isArray(room.chat) && room.chat.length ? room.chat[room.chat.length - 1] : null;
    if (tailMsg?.id) state.lastEmoteToastChatId = Math.max(state.lastEmoteToastChatId, Number(tailMsg.id) || 0);
    state.lastTimerAutoEndAt = 0;
    try {
      if (typeof window.onlineStartFromServer === 'function') {
        window.onlineStartFromServer(room, state.seat);
      }
      state.inMatch = true;
      renderArenaBar();
    } catch (err) {
      state.inMatch = false;
      console.error('[BRMATCHED Online] Falha ao iniciar arena online:', err);
      setStatus(`Erro ao iniciar partida online: ${err?.message || err}`, 'err');
    } finally {
      state.applyingRemote = false;
    }
  }

  function applyRemoteState(remoteState) {
    if (!remoteState || typeof window.onlineApplyServerState !== 'function') return true;
    state.applyingRemote = true;
    try {
      const res = window.onlineApplyServerState(remoteState, state.seat);
      return res !== false;
    } finally {
      state.applyingRemote = false;
    }
  }

  let syncChain = Promise.resolve();
  let syncTicket = 0;
  function scheduleSync(eventLabel = '', opponentOps = []) {
    if (!state.inMatch || !state.roomCode || !state.token || state.isSpectator || state.seat === 0) return;
    if (state.applyingRemote) {
      if (eventLabel || (Array.isArray(opponentOps) && opponentOps.length)) {
        setTimeout(() => scheduleSync(eventLabel, opponentOps), 20);
      }
      return;
    }
    if (typeof window.onlineExportLocalState !== 'function') return;
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(() => pushStateNow(eventLabel, opponentOps), 45);
  }

  function pushStateNow(eventLabel = '', opponentOps = []) {
    if (state.applyingRemote && (eventLabel || (Array.isArray(opponentOps) && opponentOps.length))) {
      return new Promise((resolve) => {
        setTimeout(() => resolve(pushStateNow(eventLabel, opponentOps)), 10);
      });
    }
    clearTimeout(state.syncTimer);
    const ticket = ++syncTicket;
    syncChain = syncChain.then(() => doPushStateNow(eventLabel, opponentOps, ticket)).catch(() => {});
    return syncChain;
  }

  async function doPushStateNow(eventLabel = '', opponentOps = [], ticket = syncTicket) {
    if (!state.inMatch || state.applyingRemote || !state.roomCode || !state.token || state.isSpectator || state.seat === 0) return;
    if (typeof window.onlineExportLocalState !== 'function') return;
    const exported = window.onlineExportLocalState();
    if (!exported) return;
    const queuedOps = typeof window.brmOnlineDrainOpponentOps === 'function' ? window.brmOnlineDrainOpponentOps() : [];
    const mergedOps = [...(Array.isArray(opponentOps) ? opponentOps : []), ...(Array.isArray(queuedOps) ? queuedOps : [])];
    const hash = JSON.stringify({
      ap: exported.activePlayer, al: exported.actionsLeft, is: exported.interactionState,
      cd: exported.closedDoors || [],
      f1: [exported.fighter1?.hp, exported.fighter1?.pos, exported.fighter1?.form, exported.fighter1?.rage, exported.fighter1?.size, !!exported.fighter1?.vanished, !!exported.fighter1?.patroclusFallen, Number(exported.fighter1?.actionsTakenThisTurn || 0), Number(exported.fighter1?.clonesInReserve || 0), exported.fighter1?.hand?.length, exported.fighter1?.deck?.length, exported.fighter1?.discard?.length, exported.fighter1?.discard?.slice(-1)?.[0]?.name || null, exported.fighter1?.fogNodes],
      f2: [exported.fighter2?.hp, exported.fighter2?.pos, exported.fighter2?.form, exported.fighter2?.rage, exported.fighter2?.size, !!exported.fighter2?.vanished, !!exported.fighter2?.patroclusFallen, Number(exported.fighter2?.actionsTakenThisTurn || 0), Number(exported.fighter2?.clonesInReserve || 0), exported.fighter2?.hand?.length, exported.fighter2?.deck?.length, exported.fighter2?.discard?.length, exported.fighter2?.discard?.slice(-1)?.[0]?.name || null, exported.fighter2?.fogNodes],
      sk1: (exported.fighter1?.sidekicks || []).map(s => [s.hp, s.pos]),
      sk2: (exported.fighter2?.sidekicks || []).map(s => [s.hp, s.pos]),
      pa: exported.pendingAttackCard?.name || null,
      ab: exported.pendingArthurBoostCard?.name || null,
      pd: exported.pendingDefenseCard ? [exported.pendingDefenseCard.name || null, exported.pendingDefenseCard.brm3ElementaryPrediction ?? null, exported.pendingDefenseCard.brm4WarKingSpent ?? null, exported.pendingDefenseCard.brm3DeduceChoice ?? null, !!exported.pendingDefenseCard.brm4EqualGrendelResolved] : null,
      pe: exported.pendingOnlineEffect ? [exported.pendingOnlineEffect.type || null, exported.pendingOnlineEffect.controllerPlayer || 0] : null,
      pm: exported.pendingOnlineAfterMover ? exported.pendingOnlineAfterMover.player : 0,
      cm: exported.pendingCombatMoveChoice ? [exported.pendingCombatMoveChoice.controllerPlayer || 0, exported.pendingCombatMoveChoice.dist || 0] : null,
      pt: exported.pendingTeleportController || 0,
      lg: exported.pendingLookingGlassPlayer || 0,
      wf: exported.pendingWingedFrenzyRevive ? exported.pendingWingedFrenzyRevive.player : 0,
      jh: exported.pendingJackalopeHorns ? exported.pendingJackalopeHorns.player : 0,
      rs: exported.restlessSpiritsPrimaryNode ?? null,
      bf: exported.pendingBigfootZoneSelection ? 1 : 0,
      ta: exported.tempAttacker ? [exported.tempAttacker.player, exported.tempAttacker.isHero, exported.tempAttacker.skIdx] : null,
      tt: exported.tempTarget ? [exported.tempTarget.player, exported.tempTarget.isHero, exported.tempTarget.skIdx] : null,
      tk: exported.pendingCombatResolveToken || '',
      rc: exported.lastCombatReveal?.id || 0,
      ds: exported.damageStats || null,
      sq: exported.setupQueue?.length || 0,
      pq: exported.postCombatQueue?.length || 0,
      go: exported.isGameOver,
      ev: eventLabel,
      ops: mergedOps.length,
    });
    if (hash === state.lastSyncHash && !eventLabel && !mergedOps.length) return;
    state.lastSyncHash = hash;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/sync`, {
        baseRevision: state.revision,
        eventLabel,
        opponentOps: mergedOps,
        state: exported,
      });
      if (res && Number.isInteger(res.revision)) {
        state.revision = res.revision;
        state.lastAppliedRevision = Math.max(state.lastAppliedRevision, res.revision);
      }
      if (res?.room) {
        state.room = res.room;
        if (mergedOps.length && res.room.gameState && ticket === syncTicket && eventLabel !== 'combat-reveal') {
          applyRemoteState(res.room.gameState);
        }
      }
    } catch (err) {
      if (err.status === 409 && err.data?.room) {
        state.room = err.data.room;
        state.revision = err.data.room.revision || state.revision;
        state.lastAppliedRevision = Math.max(state.lastAppliedRevision, state.revision);
        if (err.data.room.gameState) applyRemoteState(err.data.room.gameState);
      } else {
        console.warn('[BRMATCHED Online] Falha ao sincronizar:', err.message);
      }
    }
  }

  async function peekOpponentHand(reason = 'efeito de carta') {
    if (!state.roomCode || !state.token) return [];
    const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/peek`, { reason });
    return Array.isArray(res?.hand) ? res.hand : [];
  }

  // ==================== SALAS PÚBLICAS ====================
  function escapeHtml(raw) {
    return String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mapNameById(id) {
    if (id === 'random') return '🎲 Aleatória';
    if (typeof ARENAS_DATA !== 'undefined' && ARENAS_DATA[id]?.name) return ARENAS_DATA[id].name;
    return id || 'Soho';
  }

  function formatAgo(ts, now = Date.now()) {
    const diffSec = Math.max(0, Math.floor((now - Number(ts || now)) / 1000));
    if (diffSec < 15) return 'agora mesmo';
    if (diffSec < 60) return `há ${diffSec}s`;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `há ${mins} min`;
    return `há ${Math.floor(mins / 60)}h`;
  }

  function setCreateTurnTimer(sec) {
    const allowed = [0, 60, 90];
    const next = allowed.includes(Number(sec)) ? Number(sec) : 0;
    state.createTurnTimerSec = next;
    document.querySelectorAll('#ol-create-timer-switch [data-create-timer]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.createTimer) === next);
    });
    const hint = $('ol-create-timer-hint');
    if (hint) {
      hint.textContent = next > 0
        ? `Relógio de ${next}s por turno ativo — pula automaticamente ou permite pular adversário AFK.`
        : 'Modo Livre: jogue sem relógio (ou escolha 60s/90s contra jogadores AFK).';
    }
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 520, 'sine', 0.08);
  }

  function setCreateVisibility(isPublic) {
    state.isPublicMode = !!isPublic;
    const pubBtn = $('ol-vis-public');
    const privBtn = $('ol-vis-private');
    const hint = $('ol-vis-hint');
    const createBtn = $('ol-create-room-btn');
    if (pubBtn) pubBtn.classList.toggle('active', state.isPublicMode);
    if (privBtn) privBtn.classList.toggle('active', !state.isPublicMode);
    if (hint) {
      hint.textContent = state.isPublicMode
        ? 'Aparece na lista abaixo para qualquer duelista entrar na hora (e também gera código).'
        : 'Sala fechada: só entra quem tiver o código de 6 números.';
    }
    if (createBtn) {
      createBtn.innerHTML = state.isPublicMode
        ? '<span>🌐</span> CRIAR SALA PÚBLICA'
        : '<span>🔒</span> CRIAR SALA PRIVADA';
    }
  }

  function stopPublicRoomsPolling() {
    if (state.publicListTimer) {
      clearInterval(state.publicListTimer);
      state.publicListTimer = null;
    }
  }

  function startPublicRoomsPolling() {
    stopPublicRoomsPolling();
    state.publicListTimer = setInterval(() => {
      const lobbyScreen = $('online-lobby-screen');
      const isVisible = !!(lobbyScreen && lobbyScreen.classList.contains('active'));
      if (!isVisible || state.roomCode) {
        stopPublicRoomsPolling();
        return;
      }
      refreshPublicRooms(true);
    }, 6000);
  }

  function renderPublicRoomsList(serverNow = Date.now(), errorMsg = '') {
    const listEl = $('ol-public-rooms-list');
    const countEl = $('ol-public-count');
    if (!listEl) return;

    const list = Array.isArray(state.publicRooms) ? state.publicRooms : [];
    const openCount = list.filter((r) => r.canJoin).length;
    if (countEl) {
      countEl.textContent = openCount === 1 ? '1 aberta' : `${openCount} abertas`;
      countEl.dataset.hasOpen = openCount > 0 ? '1' : '0';
    }

    if (errorMsg) {
      listEl.innerHTML = `<div class="ol-public-empty">${escapeHtml(errorMsg)}</div>`;
      return;
    }
    if (!list.length) {
      listEl.innerHTML =
        `<div class="ol-public-empty">` +
          `<div>Nenhuma sala pública aberta neste instante. Seja o primeiro!</div>` +
          `<button type="button" class="ol-btn ol-btn-gold" onclick="BRMatchedOnline.createRoom(true)">🌐 Criar Sala Pública Agora</button>` +
        `</div>`;
      return;
    }

    listEl.innerHTML = list.map((r) => {
      const code = String(r.code || '').replace(/[^A-Z0-9]/gi, '');
      const host = escapeHtml(r.hostName || 'Duelista');
      const mapLabel = escapeHtml(mapNameById(r.mapId));
      const ago = escapeHtml(formatAgo(r.createdAt, serverNow));
      const timerBadge = Number(r.turnTimerSec) > 0
        ? `<span class="ol-pub-tag ol-pub-tag-timer">⏱️ ${Number(r.turnTimerSec)}s/turno</span>`
        : `<span class="ol-pub-tag">∞ Livre</span>`;
      const specBadge = Number(r.spectatorsCount) > 0 ? `<span class="ol-pub-tag">👁️ ${Number(r.spectatorsCount)}</span>` : '';
      const statusHtml = r.canJoin
        ? `<span class="ol-pub-status open">🟢 Aguardando Jogador 2</span>`
        : `<span class="ol-pub-status live">🔥 Em Duelo (${host} vs ${escapeHtml(r.guestName || 'J2')})</span>`;
      const actionBtn = r.canJoin
        ? `<button type="button" class="ol-pub-join-btn" onclick="BRMatchedOnline.joinPublicRoom('${code}', false)">🚀 ENTRAR</button>`
        : `<button type="button" class="ol-pub-spec-btn" onclick="BRMatchedOnline.joinPublicRoom('${code}', true)">👁️ ASSISTIR</button>`;
      return (
        `<div class="ol-public-item ${r.canJoin ? 'is-open' : 'is-live'}">` +
          `<div class="ol-pub-main">` +
            `<div class="ol-pub-top">` +
              `<span class="ol-pub-host">⚔️ ${host}</span>` +
              `<span class="ol-pub-code">#${code}</span>` +
              `${statusHtml}` +
            `</div>` +
            `<div class="ol-pub-meta">` +
              `<span class="ol-pub-tag">🗺️ ${mapLabel}</span>` +
              `${timerBadge}${specBadge}` +
              `<span class="ol-pub-time">${ago}</span>` +
            `</div>` +
          `</div>` +
          `<div class="ol-pub-actions">${actionBtn}</div>` +
        `</div>`
      );
    }).join('');
  }

  async function refreshPublicRooms(silent = true) {
    if (state.publicListLoading) return;
    const urlInput = $('ol-server-url');
    if (urlInput?.value) state.serverUrl = normalizeServerUrl(urlInput.value);
    state.publicListLoading = true;
    const btn = $('ol-public-refresh-btn');
    if (btn && !silent) { btn.disabled = true; btn.textContent = '⏳...'; }
    try {
      const res = await api('GET', '/api/rooms/public?protocol=6');
      state.publicRooms = Array.isArray(res?.rooms) ? res.rooms : [];
      renderPublicRoomsList(res?.serverNow || Date.now());
    } catch (err) {
      if (!silent) {
        renderPublicRoomsList(Date.now(), `⏳ Servidor 24h acordando ou indisponível (${err.message}). Tente atualizar em alguns segundos.`);
      }
    } finally {
      state.publicListLoading = false;
      if (btn && !silent) { btn.disabled = false; btn.textContent = '🔄 Atualizar'; }
    }
  }

  function joinPublicRoom(code, asSpectator = false) {
    return joinRoom(!!asSpectator, code);
  }

  async function toggleRoomVisibility() {
    if (!state.roomCode || !state.token || state.seat !== 1 || !state.room) return;
    const nextPublic = !state.room.isPublic;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/lobby`, { isPublic: nextPublic });
      if (res?.room) onRoomUpdate(res.room, 'room');
      setStatus(
        nextPublic
          ? '🌐 Sua sala agora está na lista de Salas Públicas!'
          : '🔒 Sua sala agora é Privada (apenas por código).',
        'ok'
      );
    } catch (err) {
      setStatus(err.message, 'err');
    }
  }

  // ==================== AÇÕES DO LOBBY ====================
  async function openLobby() {
    if (typeof showScreen === 'function') showScreen('online-lobby-screen');
    const urlInput = $('ol-server-url');
    if (urlInput) urlInput.value = state.serverUrl;
    const nameInput = $('ol-player-name');
    if (nameInput && !nameInput.value) nameInput.value = state.playerName || '';
    setCreateVisibility(state.isPublicMode);
    setCreateTurnTimer(state.createTurnTimerSec);
    renderHeroAndMapPickers();
    renderLobbyUI();
    await checkServerHealth(true);

    // Reconexão automática persistente (funciona mesmo após fechar e reabrir o app!)
    if (!state.roomCode) {
      try {
        const saved = loadSavedSession();
        if (saved?.roomCode && saved?.token && saved?.serverUrl === state.serverUrl) {
          state.roomCode = saved.roomCode;
          state.seat = saved.seat;
          state.token = saved.token;
          const res = await api('GET', `/api/rooms/${encodeURIComponent(state.roomCode)}`);
          if (res?.room && res.room.phase !== 'FINISHED') {
            connectStream();
            onRoomUpdate(res.room, 'room');
            setStatus(`🔄 Reconectado automaticamente à sala ${state.roomCode}!`, 'ok');
          } else {
            leaveLocalState();
          }
        }
      } catch {
        leaveLocalState();
      }
    }
    if (!state.roomCode) {
      await refreshPublicRooms(true);
      startPublicRoomsPolling();
    }
  }

  async function createRoom(overridePublic) {
    const urlInput = $('ol-server-url');
    const nameInput = $('ol-player-name');
    state.serverUrl = normalizeServerUrl(urlInput?.value || state.serverUrl);
    state.playerName = String(nameInput?.value || '').trim() || 'Jogador 1';
    const isPublic = typeof overridePublic === 'boolean' ? overridePublic : !!state.isPublicMode;
    try {
      localStorage.setItem(STORAGE_SERVER_KEY, state.serverUrl);
      localStorage.setItem(STORAGE_NAME_KEY, state.playerName);
    } catch {}
    setStatus(isPublic ? 'Criando sala pública online...' : 'Criando sala privada online...', 'info');
    const slowTimer = setTimeout(() => {
      setStatus('⏳ Acordando servidor oficial 24h (na primeira conexão do dia leva ~20s)...', 'info');
    }, 3000);
    try {
      const res = await api('POST', '/api/rooms', {
        playerName: state.playerName,
        protocolVersion: 6,
        isPublic,
        turnTimerSec: Number(state.createTurnTimerSec || 0),
      });
      stopPublicRoomsPolling();
      state.roomCode = res.roomCode;
      state.seat = res.seat;
      state.token = res.token;
      state.room = res.room;
      state.revision = res.room.revision || 0;
      saveSession();
      connectStream();
      renderLobbyUI();
      setStatus(
        isPublic
          ? `🌐 Sala pública ${state.roomCode} criada! Ela já aparece na lista aberta (e você também pode compartilhar o código).`
          : `🔒 Sala privada ${state.roomCode} criada! Envie este código para seu amigo entrar.`,
        'ok'
      );
    } catch (err) {
      setStatus(`Erro ao criar sala: ${err.message}`, 'err');
    } finally {
      clearTimeout(slowTimer);
    }
  }

  async function joinRoom(asSpectator = false, explicitCode = null) {
    const urlInput = $('ol-server-url');
    const nameInput = $('ol-player-name');
    const codeInput = $('ol-room-code');
    state.serverUrl = normalizeServerUrl(urlInput?.value || state.serverUrl);
    state.playerName = String(nameInput?.value || '').trim() || (asSpectator ? 'Espectador' : 'Jogador 2');
    const rawCode = explicitCode !== null && explicitCode !== undefined ? explicitCode : codeInput?.value;
    const code = String(rawCode || '').replace(/\D/g, '');
    if (code.length !== 6) {
      setStatus('Digite um código de sala válido com 6 números.', 'err');
      return;
    }
    try {
      localStorage.setItem(STORAGE_SERVER_KEY, state.serverUrl);
      localStorage.setItem(STORAGE_NAME_KEY, state.playerName);
    } catch {}
    setStatus(asSpectator ? `Entrando como espectador na sala ${code}...` : `Entrando na sala ${code}...`, 'info');
    const slowTimer = setTimeout(() => {
      setStatus(`⏳ Acordando servidor oficial 24h para entrar na sala ${code} (~20s)...`, 'info');
    }, 3000);
    try {
      const res = await api('POST', '/api/rooms/join', {
        roomCode: code,
        playerName: state.playerName,
        spectate: !!asSpectator,
        protocolVersion: 6,
      });
      stopPublicRoomsPolling();
      state.roomCode = res.roomCode;
      state.seat = res.seat;
      state.isSpectator = !!asSpectator || res.seat === 0;
      state.token = res.token;
      state.room = res.room;
      state.revision = res.room.revision || 0;
      saveSession();
      connectStream();
      if ((res.room.phase === 'PLAYING' || res.room.phase === 'FINISHED') && res.room.gameState) {
        enterOnlineArenaFromRoom(res.room);
        state.lastAppliedRevision = Number(res.room.revision || 0);
      } else {
        renderLobbyUI();
      }
      setStatus(
        state.isSpectator
          ? `👁️ Conectado na sala ${state.roomCode} como Espectador! As mãos ficam ocultas para evitar spoilers.`
          : `Conectado na sala ${state.roomCode} como Jogador 2! Escolha seu herói e clique em PRONTO.`,
        'ok'
      );
    } catch (err) {
      setStatus(`Não foi possível entrar: ${err.message}`, 'err');
      if (explicitCode) refreshPublicRooms(true);
    } finally {
      clearTimeout(slowTimer);
    }
  }

  function hasBothPlayers(room = state.room) {
    return !!(room?.players?.[0] && room?.players?.[1]);
  }

  function pickRandomItem(list, excludeId = null) {
    const filtered = excludeId ? list.filter((x) => x !== excludeId) : list;
    const pool = filtered.length ? filtered : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  async function selectHero(heroId) {
    if (!state.roomCode || !state.token || !hasBothPlayers()) return;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/lobby`, { heroId });
      if (res?.room) onRoomUpdate(res.room, 'room');
    } catch (err) {
      setStatus(err.message, 'err');
    }
  }

  async function selectMap(mapId) {
    if (!state.roomCode || !state.token || state.seat !== 1 || !hasBothPlayers()) return;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/lobby`, { mapId });
      if (res?.room) onRoomUpdate(res.room, 'room');
    } catch (err) {
      setStatus(err.message, 'err');
    }
  }

  async function selectTurnTimer(sec) {
    if (!state.roomCode || !state.token || state.seat !== 1) return;
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 520, 'sine', 0.08);
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/lobby`, { turnTimerSec: Number(sec) || 0 });
      if (res?.room) onRoomUpdate(res.room, 'room');
    } catch (err) {
      setStatus(err.message, 'err');
    }
  }

  function getHeroPoolWithRandom() {
    const ids = typeof HEROES_DATA !== 'undefined' ? HEROES_DATA.map((h) => h.id) : [];
    return [...ids, 'random'];
  }

  function getMapPoolWithRandom() {
    const ids = typeof ARENAS_DATA !== 'undefined'
      ? Object.values(ARENAS_DATA).filter((m) => m && m.ready !== false).map((m) => m.id)
      : ['soho'];
    return [...ids, 'random'];
  }

  function cycleHero(dir) {
    if (!state.roomCode || !state.token || state.isSpectator || state.seat <= 0 || !hasBothPlayers()) return;
    const pool = getHeroPoolWithRandom();
    if (!pool.length) return;
    const me = state.room?.players?.[state.seat - 1];
    const currIdx = Math.max(0, pool.indexOf(me?.heroId));
    const nextId = pool[(currIdx + (dir < 0 ? -1 : 1) + pool.length) % pool.length];
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 450, 'triangle', 0.08);
    selectHero(nextId);
  }

  function cycleMap(dir) {
    if (!state.roomCode || !state.token || state.seat !== 1 || !hasBothPlayers()) return;
    const pool = getMapPoolWithRandom();
    if (!pool.length) return;
    const currIdx = Math.max(0, pool.indexOf(state.room?.mapId));
    const nextId = pool[(currIdx + (dir < 0 ? -1 : 1) + pool.length) % pool.length];
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 500, 'sine', 0.09);
    selectMap(nextId);
  }

  function toggleRandomHero() {
    if (!state.roomCode || !state.token || !hasBothPlayers()) return;
    const me = state.room?.players?.[state.seat - 1];
    if (typeof playSoundEffect === 'function') playSoundEffect('confirm.mp3', 550, 'triangle', 0.12);
    if (me?.heroId === 'random') {
      const ids = typeof HEROES_DATA !== 'undefined' ? HEROES_DATA.map((h) => h.id) : ['sherlock'];
      selectHero(pickRandomItem(ids));
    } else {
      selectHero('random');
    }
  }

  function toggleRandomMap() {
    if (!state.roomCode || !state.token || state.seat !== 1 || !hasBothPlayers()) return;
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 550, 'sine', 0.1);
    if (state.room?.mapId === 'random') {
      const ids = typeof ARENAS_DATA !== 'undefined'
        ? Object.values(ARENAS_DATA).filter((m) => m && m.ready !== false).map((m) => m.id)
        : ['soho'];
      selectMap(pickRandomItem(ids));
    } else {
      selectMap('random');
    }
  }

  function toggleReadyForSeat(seatNum) {
    if (seatNum !== state.seat) return;
    if (typeof playSoundEffect === 'function') playSoundEffect('confirm.mp3', 550, 'sine', 0.15);
    toggleReady();
  }

  function inspectHero(seatNum) {
    const p = state.room?.players?.[seatNum - 1];
    if (!p || !p.heroId || p.heroId === 'random') return;
    if (typeof openAbilityModal === 'function') openAbilityModal(p.heroId);
  }

  async function toggleReady() {
    if (!state.roomCode || !state.token || !state.room || !hasBothPlayers()) return;
    const me = state.room.players[state.seat - 1];
    const nextReady = !me?.ready;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/lobby`, { ready: nextReady });
      if (res?.room) onRoomUpdate(res.room, 'room');
    } catch (err) {
      setStatus(err.message, 'err');
    }
  }

  async function startMatch() {
    if (!state.roomCode || !state.token || state.seat !== 1 || !state.room) return;
    if (typeof window.onlineBuildInitialMatchState !== 'function') {
      setStatus('Motor de partida online não carregado.', 'err');
      return;
    }
    setStatus('Preparando partida online...', 'info');
    try {
      const allHeroIds = typeof HEROES_DATA !== 'undefined' ? HEROES_DATA.map((h) => h.id) : ['sherlock', 'dracula'];
      const allMapIds = typeof ARENAS_DATA !== 'undefined'
        ? Object.values(ARENAS_DATA).filter((m) => m && m.ready !== false).map((m) => m.id)
        : ['soho'];

      let p1Hero = state.room.players?.[0]?.heroId || 'sherlock';
      let p2Hero = state.room.players?.[1]?.heroId || 'dracula';
      let chosenMap = state.room.mapId || 'soho';

      if (p1Hero === 'random' || !allHeroIds.includes(p1Hero)) {
        p1Hero = pickRandomItem(allHeroIds, p2Hero !== 'random' ? p2Hero : null);
      }
      if (p2Hero === 'random' || !allHeroIds.includes(p2Hero)) {
        p2Hero = pickRandomItem(allHeroIds, p1Hero);
      }
      if (chosenMap === 'random' || !allMapIds.includes(chosenMap)) {
        chosenMap = pickRandomItem(allMapIds);
      }

      const resolvedRoom = {
        ...state.room,
        mapId: chosenMap,
        players: [
          { ...(state.room.players?.[0] || {}), heroId: p1Hero },
          { ...(state.room.players?.[1] || {}), heroId: p2Hero },
        ],
      };

      const initialState = window.onlineBuildInitialMatchState(resolvedRoom);
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/lobby`, {
        type: 'start',
        initialState,
        resolvedMapId: chosenMap,
        resolvedHeroes: { 1: p1Hero, 2: p2Hero },
      });
      if (res?.room) onRoomUpdate(res.room, 'start');
    } catch (err) {
      state.inMatch = false;
      if (typeof showScreen === 'function') showScreen('online-lobby-screen');
      setStatus(`Não foi possível iniciar a partida online: ${err.message}`, 'err');
    }
  }

  async function sendChat(fromArena = false) {
    const input = $(fromArena ? 'ol-arena-chat-input' : 'ol-chat-input');
    const text = String(input?.value || '').trim();
    if (!text || !state.roomCode || !state.token) return;
    input.value = '';
    try {
      await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/chat`, { text });
    } catch {}
  }

  function toggleEmoteTray() {
    state.emoteTrayOpen = !state.emoteTrayOpen;
    const tray = $('online-arena-emote-tray');
    if (tray) tray.hidden = !state.emoteTrayOpen;
    const btn = $('ol-hud-emote-btn');
    if (btn) btn.classList.toggle('is-open', state.emoteTrayOpen);
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 560, 'sine', 0.08);
  }

  function showEmoteBubble(msg) {
    const layer = $('ol-emote-toast-layer');
    if (!layer || !msg?.text) return;
    const bubble = document.createElement('div');
    const seatNum = Number(msg.seat || 0);
    const isMine = seatNum > 0 && seatNum === state.seat;
    bubble.className = `ol-emote-bubble seat-${seatNum}${isMine ? ' is-mine' : ''}`;
    bubble.innerHTML = `<span class="ol-emote-author">${escapeHtml(msg.author || 'Duelista')}</span><span class="ol-emote-text">${escapeHtml(msg.text)}</span>`;
    layer.appendChild(bubble);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
    if (!isMine && typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 760, 'sine', 0.12);
    setTimeout(() => {
      bubble.classList.add('is-fading');
      setTimeout(() => bubble.remove(), 350);
    }, 3200);
  }

  async function sendQuickChat(text, isEmote = true) {
    const msg = String(text || '').trim();
    if (!msg || !state.roomCode || !state.token) return;
    const now = Date.now();
    if (isEmote && (now - state.lastEmoteSentAt) < 2200) {
      if (typeof brmOnlineShowTurnToast === 'function') brmOnlineShowTurnToast('⏳ Aguarde 2s para enviar outro emote.', 'info');
      return;
    }
    if (isEmote) state.lastEmoteSentAt = now;
    if (state.emoteTrayOpen) {
      state.emoteTrayOpen = false;
      const tray = $('online-arena-emote-tray');
      if (tray) tray.hidden = true;
      const btn = $('ol-hud-emote-btn');
      if (btn) btn.classList.remove('is-open');
    }
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 660, 'sine', 0.11);
    try {
      await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/chat`, { text: msg, isEmote: !!isEmote });
    } catch {}
  }

  async function forceSyncNow() {
    if (!state.roomCode || !state.token) return;
    const btn = $('ol-hud-sync-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Sync...'; }
    try {
      const res = await api('GET', `/api/rooms/${encodeURIComponent(state.roomCode)}`);
      if (res?.room) {
        state.room = res.room;
        state.revision = res.room.revision || state.revision;
        state.lastAppliedRevision = Math.max(state.lastAppliedRevision, state.revision);
        if ((res.room.phase === 'PLAYING' || res.room.phase === 'FINISHED') && res.room.gameState) {
          if (!state.inMatch) enterOnlineArenaFromRoom(res.room);
          else applyRemoteState(res.room.gameState);
        }
        renderArenaBar();
        renderChatMessages();
      }
      if (typeof playSoundEffect === 'function') playSoundEffect('confirm.mp3', 640, 'sine', 0.12);
    } catch (err) {
      setStatus(`Falha ao ressincronizar: ${err?.message || err}`, 'err');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔄 Sincronizar'; }
    }
  }

  function syncGameOverUI() {
    const rematchBtn = $('btn-game-over-rematch');
    const lobbyBtn = $('btn-game-over-lobby');
    const statusBox = $('game-over-rematch-status');
    const hudRematchBtn = $('ol-hud-rematch-btn');
    if (!state.inMatch || !state.room) {
      if (lobbyBtn) lobbyBtn.hidden = true;
      if (statusBox) statusBox.hidden = true;
      return;
    }
    const isSpec = !!state.isSpectator || state.seat === 0;
    const s1 = Number(state.room.score?.[1] || 0);
    const s2 = Number(state.room.score?.[2] || 0);
    const p1 = state.room.players?.[0];
    const p2 = state.room.players?.[1];
    const me = state.seat === 1 ? p1 : p2;
    const opp = state.seat === 1 ? p2 : p1;
    const myVoted = !!me?.rematchVote;
    const oppVoted = !!opp?.rematchVote;
    const oppMode = opp?.rematchMode === 'lobby' ? 'lobby' : 'instant';

    if (isSpec) {
      if (rematchBtn) rematchBtn.hidden = true;
      if (lobbyBtn) lobbyBtn.hidden = true;
      if (statusBox) {
        statusBox.hidden = false;
        statusBox.dataset.state = 'info';
        statusBox.textContent = `🏆 Placar da Sala: ${p1?.name || 'J1'} ${s1} × ${s2} ${p2?.name || 'J2'}`;
      }
      return;
    }

    if (rematchBtn) {
      rematchBtn.hidden = false;
      rematchBtn.classList.toggle('is-accept-ready', !myVoted && oppVoted);
      rematchBtn.classList.toggle('is-waiting', myVoted && !oppVoted);
      if (myVoted && !oppVoted) {
        rematchBtn.textContent = me?.rematchMode === 'lobby'
          ? '⏳ AGUARDANDO TROCAR HERÓIS (1/2)...'
          : '⏳ AGUARDANDO REVANCHE (1/2)...';
        rematchBtn.disabled = true;
      } else if (!myVoted && oppVoted) {
        rematchBtn.disabled = false;
        rematchBtn.textContent = oppMode === 'lobby'
          ? '✅ ACEITAR REVANCHE (LOBBY)'
          : '✅ ACEITAR REVANCHE AGORA!';
      } else {
        rematchBtn.disabled = false;
        rematchBtn.textContent = '🔄 JOGAR NOVAMENTE';
      }
    }
    if (lobbyBtn) {
      lobbyBtn.hidden = false;
      lobbyBtn.disabled = myVoted && me?.rematchMode === 'lobby';
    }
    if (statusBox) {
      statusBox.hidden = false;
      const scoreTxt = `🏆 Placar: ${p1?.name || 'J1'} ${s1} × ${s2} ${p2?.name || 'J2'}`;
      if (!myVoted && oppVoted) {
        statusBox.dataset.state = 'ready';
        statusBox.textContent = oppMode === 'lobby'
          ? `🔔 ${opp?.name || 'Adversário'} quer trocar heróis e jogar de novo! (${scoreTxt})`
          : `🔔 ${opp?.name || 'Adversário'} pediu revanche! Clique em ACEITAR para iniciar na hora! (${scoreTxt})`;
      } else if (myVoted && !oppVoted) {
        statusBox.dataset.state = 'waiting';
        statusBox.textContent = `⏳ Pedido de revanche enviado (1/2) — aguardando ${opp?.name || 'Adversário'}... (${scoreTxt})`;
      } else {
        statusBox.dataset.state = 'info';
        statusBox.textContent = `${scoreTxt} · 1 clique em "Jogar Novamente" inicia a revanche na mesma sala!`;
      }
    }
    if (hudRematchBtn) {
      hudRematchBtn.classList.toggle('is-accept-ready', !myVoted && oppVoted);
      hudRematchBtn.textContent = !myVoted && oppVoted
        ? '✅ Aceitar Revanche!'
        : (myVoted ? '⏳ Revanche (1/2)' : '🔄 Revanche');
    }
  }

  async function requestRematch(mode = 'instant') {
    if (!state.roomCode || !state.token || state.isSpectator) return;
    const opp = state.room?.players?.[state.seat === 1 ? 1 : 0];
    // Se o adversário já pediu revanche no lobby e o jogador clicou no botão principal de Aceitar, respeita o modo dele
    const effectiveMode = (!state.room?.players?.[state.seat - 1]?.rematchVote && opp?.rematchVote && opp?.rematchMode === 'lobby' && mode === 'instant')
      ? 'lobby'
      : (mode === 'lobby' ? 'lobby' : 'instant');
    if (typeof playSoundEffect === 'function') playSoundEffect('confirm.mp3', 620, 'sine', 0.14);
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/rematch`, { mode: effectiveMode });
      if (res?.room) onRoomUpdate(res.room, 'room');
    } catch (err) {
      if (typeof brmOnlineShowTurnToast === 'function') brmOnlineShowTurnToast(`⚠️ ${err?.message || 'Erro ao pedir revanche.'}`, 'info');
    }
  }

  async function leaveRoom(goMenu = false) {
    if (state.roomCode && state.token) {
      try { await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/leave`, {}); } catch {}
    }
    const goOverlay = document.getElementById('game-over-overlay');
    if (goOverlay) goOverlay.style.display = 'none';
    leaveLocalState();
    if (goMenu) {
      stopPublicRoomsPolling();
      if (typeof showScreen === 'function') showScreen('main-menu');
    } else {
      refreshPublicRooms(true);
      startPublicRoomsPolling();
    }
  }

  function copyRoomCode() {
    if (!state.roomCode) return;
    const code = String(state.roomCode).trim();
    const showCopiedFeedback = () => {
      setStatus(`✅ Código ${code} copiado! Cole com Ctrl+V para enviar ao seu amigo.`, 'ok');
      const btn = document.querySelector('button[onclick*="copyRoomCode"]');
      if (btn) {
        const orig = btn.dataset.origLabel || btn.textContent;
        btn.dataset.origLabel = orig;
        btn.textContent = `✅ Copiado (${code})`;
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(() => { btn.textContent = orig; }, 2200);
      }
    };
    const fallbackExecCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, code.length);
        const ok = document.execCommand && document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) {
          showCopiedFeedback();
          return true;
        }
      } catch {}
      return false;
    };
    // Em Electron file://, navigator.clipboard.writeText pode falhar silenciosamente;
    // tenta fallback síncrono confiável e também a Clipboard API quando disponível.
    if (window.location?.protocol === 'file:' && fallbackExecCopy()) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(showCopiedFeedback).catch(() => {
        if (!fallbackExecCopy()) {
          setStatus(`Código da sala: ${code} (selecione e copie manualmente).`, 'info');
        }
      });
    } else if (!fallbackExecCopy()) {
      setStatus(`Código da sala: ${code} (selecione e copie manualmente).`, 'info');
    }
  }

  function toggleArenaChat() {
    state.chatOpen = !state.chatOpen;
    if (state.chatOpen) state.unreadChat = 0;
    const panel = $('online-arena-chat');
    if (panel) panel.hidden = !state.chatOpen;
    renderArenaBar();
    renderChatMessages();
  }

  // ==================== RENDERIZAÇÃO DO LOBBY ====================
  let lastPreviewMapId = null;

  function renderHeroAndMapPickers() {
    // Mantido por compatibilidade; o palco estilo VS Bot renderiza diretamente em renderLobbyUI()
  }

  function heroNameById(id) {
    if (id === 'random') return '🎲 Aleatório (Surpresa)';
    if (typeof HEROES_DATA === 'undefined') return id || '—';
    return HEROES_DATA.find((h) => h.id === id)?.name || id || '—';
  }

  function renderOnlineHeroColumn(seatNum, p) {
    const prefix = seatNum === 1 ? 'ol-p1' : 'ol-p2';
    const isMe = seatNum === state.seat;
    const banner = $(`${prefix}-banner`);
    const plate = $(`${prefix}-top-plate`);
    const cardArt = $(`${prefix}-card-display`);
    const prevBtn = $(`${prefix}-prev`);
    const nextBtn = $(`${prefix}-next`);
    const confirmBtn = $(`ol-btn-confirm-p${seatNum}`);

    if (banner) {
      const connDot = p?.connected ? '🟢' : '🟡';
      const youTag = isMe ? ' (VOCÊ)' : '';
      banner.textContent = `${connDot} J${seatNum} · ${(p?.name || `JOGADOR ${seatNum}`).toUpperCase()}${youTag}`;
    }
    if (prevBtn) prevBtn.hidden = !isMe;
    if (nextBtn) nextBtn.hidden = !isMe;

    const isRandom = p?.heroId === 'random';
    const hero = !isRandom && typeof HEROES_DATA !== 'undefined'
      ? (HEROES_DATA.find((h) => h.id === p?.heroId) || HEROES_DATA[0])
      : null;

    if (plate) {
      if (isRandom) {
        plate.innerHTML = `<span class="plate-ico">🎲</span> <span class="plate-name">HERÓI ALEATÓRIO</span>`;
      } else if (hero) {
        plate.innerHTML = `<span class="plate-ico">${hero.iconFallback || '⚔️'}</span> <span class="plate-name">${hero.name.toUpperCase()}</span>`;
      }
    }

    if (cardArt) {
      if (isRandom) {
        cardArt.style.backgroundImage = 'none';
        cardArt.style.cursor = 'default';
        cardArt.innerHTML =
          `<div class="ol-random-art-card">` +
            `<div class="ol-random-dice">🎲</div>` +
            `<div class="ol-random-title">ALEATÓRIO</div>` +
            `<div class="ol-random-sub">Um dos ${typeof HEROES_DATA !== 'undefined' ? HEROES_DATA.length : 16} heróis será sorteado automaticamente ao iniciar a batalha!</div>` +
          `</div>`;
      } else if (hero) {
        cardArt.innerHTML = '';
        cardArt.style.cursor = 'pointer';
        cardArt.title = `Clique para ver a habilidade de ${hero.name}`;
        cardArt.style.backgroundImage = typeof formatCardUrl === 'function'
          ? formatCardUrl(hero.abilityCard)
          : `url("${encodeURI(hero.abilityCard)}")`;
      }
    }

    if (confirmBtn) {
      confirmBtn.disabled = !isMe;
      confirmBtn.classList.toggle('confirmed', !!p?.ready);
      confirmBtn.classList.toggle('ol-waiting-opp', !isMe && !p?.ready);
      if (isMe) {
        confirmBtn.textContent = p?.ready ? `✓ JOGADOR ${seatNum} PRONTO!` : 'CONFIRMAR HERÓI';
      } else {
        confirmBtn.textContent = p?.ready ? `✓ JOGADOR ${seatNum} PRONTO!` : `⏳ JOGADOR ${seatNum} ESCOLHENDO...`;
      }
    }
  }

  function renderOnlineArenaPreview(mapId) {
    const isHost = state.seat === 1;
    const prevBtn = $('ol-map-prev');
    const nextBtn = $('ol-map-next');
    const badge = $('ol-selected-arena-badge');
    const preview = $('ol-arena-preview');
    if (prevBtn) prevBtn.hidden = !isHost;
    if (nextBtn) nextBtn.hidden = !isHost;

    const effectiveMap = mapId || 'soho';
    if (effectiveMap === 'random') {
      if (badge) badge.textContent = '🎲 ALEATÓRIA';
      if (preview && lastPreviewMapId !== 'random') {
        lastPreviewMapId = 'random';
        preview.style.removeProperty('--brm-preview-map-image');
        preview.style.backgroundImage = 'none';
        preview.innerHTML =
          `<div class="ol-random-art-card">` +
            `<div class="ol-random-dice">🎲</div>` +
            `<div class="ol-random-title">MAPA ALEATÓRIO</div>` +
            `<div class="ol-random-sub">Uma das ${typeof ARENAS_DATA !== 'undefined' ? Object.values(ARENAS_DATA).filter((m) => m && m.ready !== false).length : 8} arenas será sorteada ao iniciar a partida!</div>` +
          `</div>`;
      }
      return;
    }

    const arena = typeof ARENAS_DATA !== 'undefined' ? (ARENAS_DATA[effectiveMap] || ARENAS_DATA.soho) : null;
    if (badge) badge.textContent = arena ? arena.name.toUpperCase() : effectiveMap.toUpperCase();
    if (!preview || !arena || lastPreviewMapId === effectiveMap) return;

    lastPreviewMapId = effectiveMap;
    preview.innerHTML = '';
    preview.setAttribute('aria-label', `Prévia da arena ${arena.name}`);
    const stem = String(arena.image || '').replace(/\.(png|jpe?g|webp)$/i, '');
    const candidates = ['.png', '.jpg', '.jpeg', '.webp'].map((ext) => stem + ext);
    let idx = 0;
    const probeNext = () => {
      if (lastPreviewMapId !== effectiveMap) return;
      if (idx >= candidates.length) {
        preview.style.removeProperty('--brm-preview-map-image');
        return;
      }
      const path = candidates[idx++];
      const img = new Image();
      img.onload = () => {
        if (lastPreviewMapId !== effectiveMap) return;
        preview.style.setProperty('--brm-preview-map-image', `url("${encodeURI(path)}")`);
      };
      img.onerror = probeNext;
      img.src = encodeURI(path);
    };
    preview.style.removeProperty('--brm-preview-map-image');
    probeNext();
  }

  function renderLobbyUI() {
    const entryHero = $('ol-entry-hero');
    const entry = $('ol-entry-panel');
    const entryFooter = $('ol-entry-footer');
    const roomPanel = $('ol-room-panel');
    const inRoom = !!(state.roomCode && state.room);
    if (entryHero) entryHero.hidden = inRoom;
    if (entry) entry.hidden = inRoom;
    if (entryFooter) entryFooter.hidden = inRoom;
    if (roomPanel) roomPanel.hidden = !inRoom;
    if (!inRoom) {
      lastPreviewMapId = null;
      return;
    }

    const codeEl = $('ol-display-code');
    if (codeEl) codeEl.textContent = state.room.code;
    const seatEl = $('ol-display-seat');
    if (seatEl) {
      seatEl.textContent = state.isSpectator
        ? '👁️ Modo Espectador (somente visualização)'
        : (state.seat === 1 ? 'Jogador 1 (Anfitrião)' : 'Jogador 2 (Convidado)');
    }
    const visPill = $('ol-lobby-visibility');
    if (visPill) {
      visPill.hidden = false;
      visPill.textContent = state.room.isPublic ? '🌐 SALA PÚBLICA' : '🔒 SALA PRIVADA';
      visPill.dataset.public = state.room.isPublic ? '1' : '0';
    }
    const visBtn = $('ol-btn-toggle-public');
    if (visBtn) {
      visBtn.hidden = !(state.seat === 1 && state.room.phase === 'LOBBY');
      visBtn.textContent = state.room.isPublic ? '🔒 Tornar Privada' : '🌐 Tornar Pública';
    }
    const waitSub = $('ol-waiting-p2-sub');
    if (waitSub) {
      waitSub.innerHTML = state.room.isPublic
        ? 'Sua sala já aparece na lista de <strong>🌐 Salas Públicas</strong> para qualquer duelista entrar na hora (ou compartilhe o código com um amigo)!'
        : 'Compartilhe o código da sala com seu amigo. Assim que os dois jogadores estiverem conectados, a seleção de <strong>Heróis (ou 🎲 Aleatório)</strong> e da <strong>Arena</strong> será liberada!';
    }
    const scoreLobby = $('ol-lobby-score');
    if (scoreLobby) {
      const s1 = Number(state.room.score?.[1] || 0);
      const s2 = Number(state.room.score?.[2] || 0);
      scoreLobby.hidden = (s1 + s2) === 0;
      if (!scoreLobby.hidden) scoreLobby.textContent = `🏆 PLACAR: ${s1} × ${s2}`;
    }
    const specsLobby = $('ol-lobby-specs');
    if (specsLobby) {
      const sc = Number(state.room.spectatorsCount || 0);
      specsLobby.hidden = sc <= 0;
      if (sc > 0) specsLobby.textContent = `👁️ ${sc} assistindo`;
    }
    const timerPicker = $('ol-timer-picker');
    if (timerPicker) {
      const activeTimer = Number(state.room.turnTimerSec || 0);
      timerPicker.querySelectorAll('.ol-timer-opt').forEach((btn) => {
        const val = Number(btn.dataset.timer || 0);
        btn.classList.toggle('is-active', val === activeTimer);
        btn.disabled = state.seat !== 1;
      });
    }

    const [p1, p2] = state.room.players || [null, null];
    const bothJoined = !!(p1 && p2);

    const slotsRow = $('ol-slots-row');
    const waitingCard = $('ol-waiting-p2-card');
    const selectionCard = $('ol-selection-card');
    if (slotsRow) slotsRow.hidden = bothJoined;
    if (waitingCard) waitingCard.hidden = bothJoined;
    if (selectionCard) selectionCard.hidden = !bothJoined;

    if (!bothJoined) {
      const renderSlot = (slotEl, p, num) => {
        if (!slotEl) return;
        if (!p) {
          slotEl.innerHTML = `<div class="ol-slot-title">JOGADOR ${num}</div><div class="ol-slot-wait">⏳ Aguardando amigo entrar com o código <strong>${state.room.code}</strong>...</div>`;
          slotEl.classList.remove('is-ready');
          return;
        }
        slotEl.classList.remove('is-ready');
        slotEl.innerHTML = '';
        const tDiv = document.createElement('div');
        tDiv.className = 'ol-slot-title';
        tDiv.textContent = `JOGADOR ${num} ${p.seat === state.seat ? '(VOCÊ)' : ''} · ${p.connected ? '🟢 Online' : '🟡 Offline'}`;
        const nDiv = document.createElement('div');
        nDiv.className = 'ol-slot-name';
        nDiv.textContent = p.name || `Jogador ${num}`;
        const hDiv = document.createElement('div');
        hDiv.className = 'ol-slot-hero';
        hDiv.style.color = '#94a3b8';
        hDiv.textContent = 'Aguardando o 2º jogador para escolher heróis...';
        slotEl.appendChild(tDiv);
        slotEl.appendChild(nDiv);
        slotEl.appendChild(hDiv);
      };
      renderSlot($('ol-slot-p1'), p1, 1);
      renderSlot($('ol-slot-p2'), p2, 2);
      renderChatMessages();
      return;
    }

    // Ambos os jogadores na sala: renderiza o palco VS estilo seleção contra o Bot!
    const modeBadge = $('ol-mode-badge');
    if (modeBadge) modeBadge.textContent = `🌐 SALA ${state.room.code} · ONLINE`;

    renderOnlineHeroColumn(1, p1);
    renderOnlineHeroColumn(2, p2);
    renderOnlineArenaPreview(state.room.mapId);

    const me = state.seat === 1 ? p1 : (state.seat === 2 ? p2 : null);
    const randHeroBtn = $('ol-btn-random-hero');
    if (randHeroBtn) {
      randHeroBtn.hidden = state.isSpectator || state.seat <= 0;
      const heroIsRandom = me?.heroId === 'random';
      randHeroBtn.classList.toggle('is-random-active', heroIsRandom);
      randHeroBtn.textContent = heroIsRandom ? '🎲 HERÓI: ALEATÓRIO ✓' : '🎲 HERÓI ALEATÓRIO';
    }
    const randMapBtn = $('ol-btn-random-map');
    if (randMapBtn) {
      const mapIsRandom = state.room.mapId === 'random';
      randMapBtn.hidden = state.seat !== 1;
      randMapBtn.classList.toggle('is-random-active', mapIsRandom);
      randMapBtn.textContent = mapIsRandom ? '🎲 MAPA: ALEATÓRIO ✓' : '🎲 MAPA ALEATÓRIO';
    }

    const randStatus = $('ol-random-status');
    if (randStatus) {
      const notes = [];
      if (me?.heroId === 'random') notes.push('Seu herói será sorteado ao iniciar');
      if (state.room.mapId === 'random') notes.push('Arena será sorteada ao iniciar');
      randStatus.textContent = notes.length ? `🎲 ${notes.join(' · ')}.` : 'Use ◀ ▶ (ou A/D) para escolher seu herói.';
    }

    const startBtn = $('ol-btn-start');
    const bothReady = !!(p1?.ready && p2?.ready);
    if (startBtn) {
      const canStart = state.seat === 1 && bothReady;
      startBtn.hidden = state.seat !== 1;
      startBtn.disabled = !canStart;
    }
    const readyHint = $('ol-ready-hint');
    if (readyHint) {
      if (bothReady) {
        readyHint.textContent = state.seat === 1
          ? '✓ Ambos prontos! Clique em INICIAR BATALHA!'
          : '✓ Ambos prontos! Aguardando o anfitrião iniciar a batalha...';
      } else {
        readyHint.textContent = 'Confirme os dois heróis para liberar a batalha online.';
      }
    }

    renderChatMessages();
  }

  window.addEventListener('keydown', (e) => {
    const screen = $('online-lobby-screen');
    if (!screen || !screen.classList.contains('active') || !hasBothPlayers() || state.inMatch || state.isSpectator || state.seat <= 0) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
      e.preventDefault();
      cycleHero(-1);
    } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
      e.preventDefault();
      cycleHero(1);
    }
  });

  function renderChatMessages() {
    const msgs = state.room?.chat || [];
    for (const id of ['ol-chat-list', 'ol-arena-chat-list']) {
      const box = $(id);
      if (!box) continue;
      box.innerHTML = '';
      msgs.forEach((m) => {
        const div = document.createElement('div');
        div.className = `ol-chat-msg seat-${m.seat}`;
        const strong = document.createElement('strong');
        strong.textContent = `${m.author || 'Jogador'}: `;
        div.appendChild(strong);
        const txt = document.createElement('span');
        txt.textContent = m.text;
        div.appendChild(txt);
        box.appendChild(div);
      });
      box.scrollTop = box.scrollHeight;
    }
  }

  function renderArenaBar() {
    const bar = $('online-arena-bar');
    if (!bar) return;
    bar.hidden = !state.inMatch;
    if (!state.inMatch || !state.room) return;
    const codeSpan = $('ol-hud-room');
    if (codeSpan) codeSpan.textContent = state.isSpectator ? `SALA ${state.room.code} · 👁️ ESPECTADOR` : `SALA ${state.room.code} · J${state.seat}`;
    const scoreSpan = $('ol-hud-score');
    if (scoreSpan) {
      const s1 = Number(state.room.score?.[1] || 0);
      const s2 = Number(state.room.score?.[2] || 0);
      scoreSpan.hidden = (s1 + s2) === 0;
      if (!scoreSpan.hidden) scoreSpan.textContent = `🏆 ${s1} × ${s2}`;
    }
    const specsSpan = $('ol-hud-specs');
    if (specsSpan) {
      const sc = Number(state.room.spectatorsCount || 0);
      specsSpan.hidden = sc <= 0;
      if (sc > 0) {
        specsSpan.textContent = `👁️ ${sc}`;
        specsSpan.title = `${sc} espectador(es) assistindo ao vivo`;
      }
    }
    updateTurnTimerUI();
    const peerSpan = $('ol-hud-peer');
    if (peerSpan) {
      if (state.isSpectator) {
        const p1 = state.room.players?.[0];
        const p2 = state.room.players?.[1];
        peerSpan.textContent = `⚔️ ${p1?.name || 'J1'} × ${p2?.name || 'J2'}`;
        peerSpan.dataset.peer = 'on';
        peerSpan.title = 'Assistindo ao duelo ao vivo';
      } else {
        const oppSeat = state.seat === 1 ? 2 : 1;
        const opp = state.room.players?.[oppSeat - 1];
        const oppName = opp?.name || `Jogador ${oppSeat}`;
        if (opp?.connected) {
          peerSpan.textContent = `🟢 ${oppName}`;
          peerSpan.dataset.peer = 'on';
          peerSpan.title = `${oppName} está conectado em tempo real`;
        } else {
          peerSpan.textContent = `🟡 ${oppName} (reconectando...)`;
          peerSpan.dataset.peer = 'off';
          peerSpan.title = `${oppName} está reconectando ou em modo polling`;
        }
      }
    }
    const chatBtn = $('ol-hud-chat-btn');
    if (chatBtn) chatBtn.textContent = state.unreadChat > 0 ? `💬 Chat (${state.unreadChat})` : '💬 Chat';
    const rematchBtn = $('ol-hud-rematch-btn');
    if (rematchBtn) {
      const over = !state.isSpectator && (state.room.phase === 'FINISHED' || (typeof isGameOver !== 'undefined' && isGameOver));
      rematchBtn.hidden = !over;
    }
    syncGameOverUI();
  }

  window.brmSelectSettingsTab = function brmSelectSettingsTab(tabKey) {
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 520, 'sine', 0.08);
    document.querySelectorAll('#settings-modal [data-settings-tab]').forEach((btn) => {
      const active = btn.dataset.settingsTab === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    ['audio', 'gameplay', 'graphics', 'arena'].forEach((k) => {
      const pane = document.getElementById(`brm-settings-pane-${k}`);
      if (pane) pane.classList.toggle('is-active', k === tabKey);
    });
  };

  window.brmSelectRulesTab = function brmSelectRulesTab(tabKey) {
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 520, 'sine', 0.08);
    document.querySelectorAll('#rules-modal [data-rules-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.rulesTab === tabKey);
    });
    ['turno', 'combate'].forEach((k) => {
      const pane = document.getElementById(`brm-rules-pane-${k}`);
      if (pane) pane.classList.toggle('is-active', k === tabKey);
    });
  };

  window.brmExitGameApp = function brmExitGameApp() {
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 280, 'triangle', 0.12);
    if (!window.confirm('Deseja sair do BRMATCHED?')) return;
    if (window.BRMatchedDesktop && typeof window.BRMatchedDesktop.quit === 'function') {
      window.BRMatchedDesktop.quit();
      return;
    }
    try { window.close(); } catch {}
    const meta = document.getElementById('save-menu-meta');
    if (meta) {
      meta.textContent = 'No navegador, feche esta aba (Ctrl + W) para sair. No app Windows (.exe), o botão fecha o jogo automaticamente.';
    }
  };

  window.BRMatchedOnline = {
    openLobby,
    checkServerHealth,
    setCreateVisibility,
    setCreateTurnTimer,
    refreshPublicRooms,
    joinPublicRoom,
    toggleRoomVisibility,
    createRoom,
    joinRoom,
    selectHero,
    selectMap,
    selectTurnTimer,
    cycleHero,
    cycleMap,
    toggleRandomHero,
    toggleRandomMap,
    toggleReady,
    toggleReadyForSeat,
    inspectHero,
    startMatch,
    sendChat,
    sendQuickChat,
    toggleEmoteTray,
    claimAfkTimeout,
    syncGameOverUI,
    forceSyncNow,
    requestRematch,
    leaveRoom,
    copyRoomCode,
    toggleArenaChat,
    scheduleSync,
    pushStateNow,
    peekOpponentHand,
    isActive: () => state.inMatch && !!state.roomCode,
    isSpectator: () => !!state.isSpectator,
    getSeat: () => state.seat,
    isApplyingRemote: () => state.applyingRemote,
    getRoom: () => state.room,
  };

  // Warm-up silencioso do servidor 24h assim que o app abre no Menu Principal
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    setTimeout(() => {
      if (!state.roomCode && state.serverUrl) {
        checkServerHealth(true).catch(() => {});
      }
    }, 1500);
  }
})();
