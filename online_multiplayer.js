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
    token: '',
    revision: 0,
    room: null,
    es: null,
    applyingRemote: false,
    syncTimer: null,
    lastSyncHash: '',
    pingMs: null,
    pingTimer: null,
    inMatch: false,
    chatOpen: false,
    unreadChat: 0,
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
        sessionStorage.setItem(SESSION_ROOM_KEY, JSON.stringify({
          serverUrl: state.serverUrl,
          roomCode: state.roomCode,
          seat: state.seat,
          token: state.token,
          playerName: state.playerName,
        }));
      } else {
        sessionStorage.removeItem(SESSION_ROOM_KEY);
      }
    } catch {}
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
      badge.textContent = '🟡 Conectando ao servidor oficial 24h...';
      badge.dataset.state = 'wait';
    }
    if (!silent) setStatus('Conectando ao servidor oficial (na primeira conexão do dia pode levar até ~20s)...', 'info');
    try {
      const info = await api('GET', '/api/health');
      const ms = Math.max(1, Math.round(performance.now() - t0));
      state.pingMs = ms;
      if (badge) {
        badge.textContent = `🟢 Servidor Oficial Online (${ms}ms) · ${info.roomsActive || 0} sala(s)`;
        badge.dataset.state = 'ok';
      }
      const hudPing = $('ol-hud-ping');
      if (hudPing) hudPing.textContent = `🟢 ${ms}ms`;
      if (!silent) setStatus('Servidor oficial pronto! Crie uma sala ou entre com um código de 6 letras.', 'ok');
      return true;
    } catch {
      state.pingMs = null;
      if (badge) {
        badge.textContent = '🔴 Sem conexão — clique em Testar novamente ou verifique sua internet';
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
  }

  function connectStream() {
    closeStream();
    if (!state.roomCode || !state.token) return;
    const url = `${state.serverUrl}/api/rooms/${encodeURIComponent(state.roomCode)}/events?token=${encodeURIComponent(state.token)}`;
    const es = new EventSource(url);
    state.es = es;

    const handleRoomEvent = (ev, kind) => {
      try {
        const room = JSON.parse(ev.data);
        onRoomUpdate(room, kind);
      } catch {}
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
  }

  function leaveLocalState() {
    closeStream();
    clearTimeout(state.syncTimer);
    state.roomCode = '';
    state.seat = 0;
    state.token = '';
    state.room = null;
    state.revision = 0;
    state.inMatch = false;
    state.lastSyncHash = '';
    saveSession();
    if (typeof window.onlineMySeat !== 'undefined') window.onlineMySeat = 0;
    const bar = $('online-arena-bar');
    if (bar) bar.hidden = true;
    const chatBox = $('online-arena-chat');
    if (chatBox) chatBox.hidden = true;
    renderLobbyUI();
  }

  function onRoomUpdate(room, kind) {
    if (!room) return;
    const prevBoth = hasBothPlayers(state.room);
    const prevChatLen = state.room?.chat?.length || 0;
    state.room = room;
    state.seat = room.yourSeat || state.seat;
    state.revision = room.revision || state.revision;

    if (!prevBoth && hasBothPlayers(room) && room.phase === 'LOBBY') {
      setStatus('🎉 Os dois jogadores estão na sala! Escolham seus heróis (ou 🎲 Aleatório), a arena e cliquem em CONFIRMAR PRONTO.', 'ok');
    }

    if (kind === 'chat' && state.inMatch && !state.chatOpen && room.chat.length > prevChatLen) {
      state.unreadChat += (room.chat.length - prevChatLen);
    }

    renderLobbyUI();
    renderArenaBar();
    renderChatMessages();

    if (room.phase === 'LOBBY' && state.inMatch) {
      // Voltou para o lobby (ex.: revanche aceita ou convidado saiu)
      state.inMatch = false;
      const bar = $('online-arena-bar');
      if (bar) bar.hidden = true;
      if (typeof showScreen === 'function') showScreen('online-lobby-screen');
      setStatus('De volta ao lobby da sala!', 'ok');
      return;
    }

    if ((room.phase === 'PLAYING' || room.phase === 'FINISHED') && room.gameState) {
      const needEnterArena = !state.inMatch || !$('arena-screen')?.classList.contains('active');
      if (needEnterArena) {
        enterOnlineArenaFromRoom(room);
      } else if (room.gameState.lastActorSeat !== state.seat || kind === 'start') {
        applyRemoteState(room.gameState);
      }
    }
  }

  function enterOnlineArenaFromRoom(room) {
    state.inMatch = true;
    state.applyingRemote = true;
    try {
      if (typeof window.onlineStartFromServer === 'function') {
        window.onlineStartFromServer(room, state.seat);
      }
      renderArenaBar();
    } finally {
      state.applyingRemote = false;
    }
  }

  function applyRemoteState(remoteState) {
    if (!remoteState || typeof window.onlineApplyServerState !== 'function') return;
    state.applyingRemote = true;
    try {
      window.onlineApplyServerState(remoteState, state.seat);
    } finally {
      state.applyingRemote = false;
    }
  }

  function scheduleSync(eventLabel = '', opponentOps = []) {
    if (!state.inMatch || state.applyingRemote || !state.roomCode || !state.token) return;
    if (typeof window.onlineExportLocalState !== 'function') return;
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(() => pushStateNow(eventLabel, opponentOps), 75);
  }

  async function pushStateNow(eventLabel = '', opponentOps = []) {
    if (!state.inMatch || state.applyingRemote || !state.roomCode || !state.token) return;
    if (typeof window.onlineExportLocalState !== 'function') return;
    const exported = window.onlineExportLocalState();
    if (!exported) return;
    const hash = JSON.stringify({
      ap: exported.activePlayer, al: exported.actionsLeft, is: exported.interactionState,
      cd: exported.closedDoors || [],
      f1: [exported.fighter1?.hp, exported.fighter1?.pos, exported.fighter1?.form, exported.fighter1?.rage, exported.fighter1?.hand?.length, exported.fighter1?.discard?.length, exported.fighter1?.discard?.slice(-1)?.[0]?.name || null, exported.fighter1?.fogNodes],
      f2: [exported.fighter2?.hp, exported.fighter2?.pos, exported.fighter2?.form, exported.fighter2?.rage, exported.fighter2?.hand?.length, exported.fighter2?.discard?.length, exported.fighter2?.discard?.slice(-1)?.[0]?.name || null, exported.fighter2?.fogNodes],
      sk1: (exported.fighter1?.sidekicks || []).map(s => [s.hp, s.pos]),
      sk2: (exported.fighter2?.sidekicks || []).map(s => [s.hp, s.pos]),
      pa: exported.pendingAttackCard?.name || null,
      sq: exported.setupQueue?.length || 0,
      pq: exported.postCombatQueue?.length || 0,
      go: exported.isGameOver,
      ev: eventLabel,
      ops: opponentOps.length,
    });
    if (hash === state.lastSyncHash && !eventLabel && !opponentOps.length) return;
    state.lastSyncHash = hash;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/sync`, {
        baseRevision: state.revision,
        eventLabel,
        opponentOps,
        state: exported,
      });
      if (res && Number.isInteger(res.revision)) state.revision = res.revision;
      if (res?.room) state.room = res.room;
    } catch (err) {
      if (err.status === 409 && err.data?.room) {
        state.room = err.data.room;
        state.revision = err.data.room.revision || state.revision;
        if (err.data.room.gameState) applyRemoteState(err.data.room.gameState);
      } else {
        console.warn('[BRMATCHED Online] Falha ao sincronizar:', err.message);
      }
    }
  }

  // ==================== AÇÕES DO LOBBY ====================
  async function openLobby() {
    if (typeof showScreen === 'function') showScreen('online-lobby-screen');
    const urlInput = $('ol-server-url');
    if (urlInput) urlInput.value = state.serverUrl;
    const nameInput = $('ol-player-name');
    if (nameInput && !nameInput.value) nameInput.value = state.playerName || '';
    renderHeroAndMapPickers();
    renderLobbyUI();
    await checkServerHealth(true);

    // Tenta restaurar sessão ativa caso o jogador tenha voltado ao lobby
    if (!state.roomCode) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(SESSION_ROOM_KEY) || 'null');
        if (saved?.roomCode && saved?.token && saved?.serverUrl === state.serverUrl) {
          state.roomCode = saved.roomCode;
          state.seat = saved.seat;
          state.token = saved.token;
          const res = await api('GET', `/api/rooms/${encodeURIComponent(state.roomCode)}`);
          if (res?.room) {
            connectStream();
            onRoomUpdate(res.room, 'room');
          } else {
            leaveLocalState();
          }
        }
      } catch {
        leaveLocalState();
      }
    }
  }

  async function createRoom() {
    const urlInput = $('ol-server-url');
    const nameInput = $('ol-player-name');
    state.serverUrl = normalizeServerUrl(urlInput?.value || state.serverUrl);
    state.playerName = String(nameInput?.value || '').trim() || 'Jogador 1';
    try {
      localStorage.setItem(STORAGE_SERVER_KEY, state.serverUrl);
      localStorage.setItem(STORAGE_NAME_KEY, state.playerName);
    } catch {}
    setStatus('Criando sala online...', 'info');
    try {
      const res = await api('POST', '/api/rooms', { playerName: state.playerName });
      state.roomCode = res.roomCode;
      state.seat = res.seat;
      state.token = res.token;
      state.room = res.room;
      state.revision = res.room.revision || 0;
      saveSession();
      connectStream();
      renderLobbyUI();
      setStatus(`Sala ${state.roomCode} criada! Envie este código para seu amigo entrar.`, 'ok');
    } catch (err) {
      setStatus(`Erro ao criar sala: ${err.message}`, 'err');
    }
  }

  async function joinRoom() {
    const urlInput = $('ol-server-url');
    const nameInput = $('ol-player-name');
    const codeInput = $('ol-room-code');
    state.serverUrl = normalizeServerUrl(urlInput?.value || state.serverUrl);
    state.playerName = String(nameInput?.value || '').trim() || 'Jogador 2';
    const code = String(codeInput?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      setStatus('Digite um código de sala válido com 6 letras/números.', 'err');
      return;
    }
    try {
      localStorage.setItem(STORAGE_SERVER_KEY, state.serverUrl);
      localStorage.setItem(STORAGE_NAME_KEY, state.playerName);
    } catch {}
    setStatus(`Entrando na sala ${code}...`, 'info');
    try {
      const res = await api('POST', '/api/rooms/join', { roomCode: code, playerName: state.playerName });
      state.roomCode = res.roomCode;
      state.seat = res.seat;
      state.token = res.token;
      state.room = res.room;
      state.revision = res.room.revision || 0;
      saveSession();
      connectStream();
      renderLobbyUI();
      setStatus(`Conectado na sala ${state.roomCode} como Jogador 2! Escolha seu herói e clique em PRONTO.`, 'ok');
    } catch (err) {
      setStatus(`Não foi possível entrar: ${err.message}`, 'err');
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
      setStatus(err.message, 'err');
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

  async function requestRematch() {
    if (!state.roomCode || !state.token) return;
    try {
      const res = await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/rematch`, {});
      if (res?.room) onRoomUpdate(res.room, 'room');
    } catch {}
  }

  async function leaveRoom(goMenu = false) {
    if (state.roomCode && state.token) {
      try { await api('POST', `/api/rooms/${encodeURIComponent(state.roomCode)}/leave`, {}); } catch {}
    }
    leaveLocalState();
    if (goMenu && typeof showScreen === 'function') showScreen('main-menu');
  }

  function copyRoomCode() {
    if (!state.roomCode) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(state.roomCode).then(() => setStatus(`Código ${state.roomCode} copiado!`, 'ok')).catch(() => {});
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
  function renderHeroAndMapPickers() {
    const heroBox = $('ol-hero-grid');
    if (heroBox && typeof HEROES_DATA !== 'undefined') {
      heroBox.innerHTML = '';
      // Opção 🎲 Aleatório (Random)
      const randBtn = document.createElement('button');
      randBtn.type = 'button';
      randBtn.className = 'ol-hero-tile ol-hero-tile-random';
      randBtn.dataset.heroId = 'random';
      randBtn.title = 'Sorteia um herói aleatório ao iniciar a partida!';
      randBtn.onclick = () => selectHero('random');
      const randIco = document.createElement('div');
      randIco.className = 'ol-hero-ico';
      randIco.textContent = '🎲';
      const randNm = document.createElement('span');
      randNm.className = 'ol-hero-name';
      randNm.textContent = 'Aleatório';
      randBtn.append(randIco, randNm);
      heroBox.appendChild(randBtn);

      HEROES_DATA.forEach((h) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ol-hero-tile';
        btn.dataset.heroId = h.id;
        btn.onclick = () => selectHero(h.id);
        const ico = document.createElement('div');
        ico.className = 'ol-hero-ico';
        if (h.iconImg && typeof safeBgImg === 'function') ico.style.backgroundImage = safeBgImg(h.iconImg);
        else ico.textContent = h.iconFallback || '⚔️';
        const nm = document.createElement('span');
        nm.className = 'ol-hero-name';
        nm.textContent = h.name;
        btn.append(ico, nm);
        heroBox.appendChild(btn);
      });
    }
    const mapSelect = $('ol-map-select');
    if (mapSelect && typeof ARENAS_DATA !== 'undefined' && mapSelect.options.length === 0) {
      const randOpt = document.createElement('option');
      randOpt.value = 'random';
      randOpt.textContent = '🎲 Arena Aleatória (Random)';
      mapSelect.appendChild(randOpt);
      Object.values(ARENAS_DATA).forEach((m) => {
        if (!m || m.ready === false) return;
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.nodes?.length || 0} casas)`;
        mapSelect.appendChild(opt);
      });
    }
  }

  function heroNameById(id) {
    if (id === 'random') return '🎲 Aleatório (Surpresa)';
    if (typeof HEROES_DATA === 'undefined') return id || '—';
    return HEROES_DATA.find((h) => h.id === id)?.name || id || '—';
  }

  function renderLobbyUI() {
    const entry = $('ol-entry-panel');
    const roomPanel = $('ol-room-panel');
    const inRoom = !!(state.roomCode && state.room);
    if (entry) entry.hidden = inRoom;
    if (roomPanel) roomPanel.hidden = !inRoom;
    if (!inRoom) return;

    const codeEl = $('ol-display-code');
    if (codeEl) codeEl.textContent = state.room.code;
    const seatEl = $('ol-display-seat');
    if (seatEl) seatEl.textContent = state.seat === 1 ? 'Jogador 1 (Anfitrião)' : 'Jogador 2 (Convidado)';

    const [p1, p2] = state.room.players || [null, null];
    const bothJoined = !!(p1 && p2);

    const waitingCard = $('ol-waiting-p2-card');
    const selectionCard = $('ol-selection-card');
    if (waitingCard) waitingCard.hidden = bothJoined;
    if (selectionCard) selectionCard.hidden = !bothJoined;

    const renderSlot = (slotEl, p, num) => {
      if (!slotEl) return;
      if (!p) {
        slotEl.innerHTML = `<div class="ol-slot-title">JOGADOR ${num}</div><div class="ol-slot-wait">⏳ Aguardando amigo entrar com o código <strong>${state.room.code}</strong>...</div>`;
        slotEl.classList.remove('is-ready');
        return;
      }
      slotEl.classList.toggle('is-ready', bothJoined && !!p.ready);
      const heroLine = bothJoined
        ? `<div class="ol-slot-hero">Herói: <strong>${heroNameById(p.heroId)}</strong></div>` +
          `<div class="ol-slot-badge">${p.ready ? '✅ PRONTO' : '⏳ Escolhendo...'}</div>`
        : `<div class="ol-slot-hero" style="color:#94a3b8;">Aguardando o 2º jogador para escolher heróis...</div>`;
      slotEl.innerHTML =
        `<div class="ol-slot-title">JOGADOR ${num} ${p.seat === state.seat ? '(VOCÊ)' : ''} · ${p.connected ? '🟢 Online' : '🟡 Offline'}</div>` +
        `<div class="ol-slot-name">${p.name}</div>` +
        heroLine;
    };
    renderSlot($('ol-slot-p1'), p1, 1);
    renderSlot($('ol-slot-p2'), p2, 2);

    const me = state.seat === 1 ? p1 : p2;
    document.querySelectorAll('#ol-hero-grid .ol-hero-tile').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.heroId === me?.heroId);
    });

    const mapSel = $('ol-map-select');
    if (mapSel) {
      mapSel.value = state.room.mapId || 'soho';
      mapSel.disabled = state.seat !== 1 || !bothJoined;
    }

    const readyBtn = $('ol-btn-ready');
    if (readyBtn) {
      readyBtn.disabled = !bothJoined;
      readyBtn.textContent = me?.ready ? '✕ Cancelar Pronto' : '✅ CONFIRMAR PRONTO';
      readyBtn.classList.toggle('is-ready', !!me?.ready);
    }

    const startBtn = $('ol-btn-start');
    if (startBtn) {
      const canStart = state.seat === 1 && bothJoined && !!(p1?.ready && p2?.ready);
      startBtn.hidden = state.seat !== 1;
      startBtn.disabled = !canStart;
    }

    renderChatMessages();
  }

  function renderChatMessages() {
    const msgs = state.room?.chat || [];
    for (const id of ['ol-chat-list', 'ol-arena-chat-list']) {
      const box = $(id);
      if (!box) continue;
      box.innerHTML = '';
      msgs.forEach((m) => {
        const div = document.createElement('div');
        div.className = `ol-chat-msg seat-${m.seat}`;
        div.innerHTML = `<strong>${m.author}:</strong> `;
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
    if (codeSpan) codeSpan.textContent = `SALA ${state.room.code} · J${state.seat}`;
    const chatBtn = $('ol-hud-chat-btn');
    if (chatBtn) chatBtn.textContent = state.unreadChat > 0 ? `💬 Chat (${state.unreadChat})` : '💬 Chat';
    const rematchBtn = $('ol-hud-rematch-btn');
    if (rematchBtn) {
      const over = state.room.phase === 'FINISHED' || (typeof isGameOver !== 'undefined' && isGameOver);
      rematchBtn.hidden = !over;
    }
  }

  window.BRMatchedOnline = {
    openLobby,
    checkServerHealth,
    createRoom,
    joinRoom,
    selectHero,
    selectMap,
    toggleReady,
    startMatch,
    sendChat,
    requestRematch,
    leaveRoom,
    copyRoomCode,
    toggleArenaChat,
    scheduleSync,
    pushStateNow,
    isActive: () => state.inMatch && !!state.roomCode,
    getSeat: () => state.seat,
    isApplyingRemote: () => state.applyingRemote,
    getRoom: () => state.room,
  };
})();
