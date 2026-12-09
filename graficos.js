/* BRMATCHED — Configurações gráficas V2.
   O navegador determina resolução, composição e frequência dos frames.
   Este módulo altera apenas a apresentação, sem mudar engine/dados. */
(() => {
  'use strict';
  const KEY = 'brmatched_graphics_v3';
  const OLD_KEY = 'brmatched_graphics_v2';
  const DEFAULTS = {
    display:'window', mode:'auto', uiScale:'auto', scale:100, text:100, quality:'high',
    motion:true, brightness:100, contrast:100
  };
  const UI_SCALE_LABELS = {
    auto: 'Automático',
    xs: 'Ultra-compacto (1024×768)',
    sm: 'Notebook HD (1280×720 / 1366×768)',
    md: 'Médio (1440×900 / 1600×900)',
    lg: 'Padrão Full HD (1920×1080)',
    xl: 'Grande / 2K / 4K (2560×1440+)',
  };
  const state = {...DEFAULTS};
  const $ = id => document.getElementById(id);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, Number(v) || min));
  const choices = (val, opts, fallback) => opts.includes(val) ? val : fallback;
  const pct = (id, n) => { if ($(id)) $(id).textContent = n + '%'; };
  function load() {
    try {
      const newer = localStorage.getItem(KEY);
      const saved = JSON.parse(newer || localStorage.getItem(OLD_KEY) || localStorage.getItem('brmatched_graphics_v1') || '{}');
      if (saved && typeof saved === 'object') {
        state.mode = choices(saved.mode, ['auto','manual'], 'auto');
        state.uiScale = choices(saved.uiScale, ['auto','xs','sm','md','lg','xl'], 'auto');
        state.scale = clamp(saved.scale ?? 100, 50, 150);
        state.quality = choices(saved.quality, ['high','medium','low'], 'high');
        if (typeof saved.motion === 'boolean') state.motion = saved.motion;
        if (saved.reduced === true) state.motion = false;
        for (const key of ['text','brightness','contrast'])
          if (Number.isFinite(Number(saved[key]))) state[key] = clamp(saved[key], key === 'text' ? 85 : 70, key === 'text' ? 125 : 130);
      }
    } catch (_) {}
    // Tela cheia precisa de gesto humano e não pode ser restaurada automaticamente.
    state.display = document.fullscreenElement ? 'fullscreen' : 'window';
  }
  function save() { try { localStorage.setItem(KEY,JSON.stringify(state)); } catch (_) {} }
  function setPresets(quality) {
    state.quality = choices(quality,['high','medium','low'],'high');
    // A preferência de animação é independente da qualidade.
  }
  function controls() {
    const vals = {
      'cfg-graphics-display':state.display,'cfg-graphics-mode':state.mode,
      'cfg-graphics-uiscale':state.uiScale,
      'cfg-graphics-scale':state.scale,'cfg-graphics-text':state.text,
      'cfg-graphics-quality':state.quality,
      'cfg-graphics-brightness':state.brightness,'cfg-graphics-contrast':state.contrast
      
    };
    for (const [id,v] of Object.entries(vals)) if ($(id)) $(id).value = v;
    $('cfg-graphics-motion').checked = state.motion;
    $('cfg-graphics-scale').disabled = state.mode === 'auto';
    $('lbl-graphics-scale').textContent = state.mode === 'auto' ? 'Automático' : state.scale + '%';
    pct('lbl-graphics-text',state.text);
    for (const k of ['brightness','contrast']) pct('lbl-graphics-'+k,state[k]);
  }
  function computeResolutionTier() {
    if (state.uiScale && state.uiScale !== 'auto') return state.uiScale;
    const w = window.innerWidth || 1366;
    const h = window.innerHeight || 768;
    if (w <= 1160 || h <= 680) return 'xs';
    if (w <= 1390 || h <= 790) return 'sm';
    if (w <= 1660 || h <= 920) return 'md';
    if (w > 2200 && h > 1020) return 'xl';
    return 'lg';
  }
  function applyAutoViewport() {
    const prevTier = document.body.dataset.brmRes || '';
    const tier = computeResolutionTier();
    document.body.dataset.brmRes = tier;
    document.body.classList.toggle('brm-viewport-compact', tier === 'xs' || tier === 'sm' || tier === 'md');
    document.body.classList.toggle('brm-viewport-small', tier === 'xs' || tier === 'sm');
    document.body.classList.toggle('brm-viewport-xs', tier === 'xs');
    document.body.classList.toggle('brm-viewport-xl', tier === 'xl');
    if (prevTier && prevTier !== tier) {
      requestAnimationFrame(() => { boardScale(); handLayout(); });
    }
    return tier;
  }
  function boardScale() {
    const tier = applyAutoViewport();
    const board = $('board-nodes-container');
    const wrapper = board?.closest('.board-wrapper');
    if (!wrapper || !wrapper.clientWidth || !wrapper.clientHeight) return;
    // Reserva automaticamente as laterais ocupadas pelas fichas dos heróis (e acessórios laterais)
    // para que o tabuleiro nunca fique por baixo das fichas ou do painel de manobra em monitores menores.
    let safeSide = tier === 'xs' ? 10 : (tier === 'sm' ? 14 : 20);
    const padExtra = tier === 'xs' ? 8 : (tier === 'sm' ? 12 : 18);
    const leftSide = $('hero-side-p1');
    const rightSide = $('hero-side-p2');
    const wRect = wrapper.getBoundingClientRect();
    const accSel = '.brm4-rage-marker, .brm4-basket-marker, .alice-marker, .jekyll-form-marker, .b5-hud-badges';
    const checkSide = (el, isLeft) => {
      if (!el) return safeSide;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return safeSide;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return safeSide;
      let gutter = isLeft ? Math.max(0, r.right - wRect.left) : Math.max(0, wRect.right - r.left);
      const acc = el.querySelector(accSel);
      if (acc && getComputedStyle(acc).display !== 'none') {
        const ar = acc.getBoundingClientRect();
        if (ar.width > 0) {
          gutter = Math.max(gutter, isLeft ? Math.max(0, ar.right - wRect.left) : Math.max(0, wRect.right - ar.left));
        }
      }
      return gutter + padExtra;
    };
    const leftGutter = checkSide(leftSide, true);
    const rightGutter = checkSide(rightSide, false);
    const candidateSide = Math.max(leftGutter, rightGutter, safeSide);
    if (wrapper.clientWidth - candidateSide * 2 >= 340) {
      safeSide = candidateSide;
    } else {
      safeSide = Math.max(10, Math.min(candidateSide, (wrapper.clientWidth - 340) / 2));
    }
    const vertPad = tier === 'xs' ? 16 : (tier === 'sm' ? 24 : 36);
    const usableW = Math.max(280, wrapper.clientWidth - safeSide * 2);
    const usableH = Math.max(200, wrapper.clientHeight - vertPad);
    const fit = Math.min(usableW / 900, usableH / 520);
    const maxAuto = tier === 'xl' ? 1.55 : 1.35;
    const auto = Math.min(maxAuto, fit);
    const scale = state.mode === 'manual' ? Math.min(fit * 1.15, auto * state.scale / 100) : auto;
    board.style.setProperty('--board-scale', String(Math.max(0.1, scale)));
  }
  // Ajusta somente o leque da mão. Cartas em modais não são afetadas.
  function handLayout() {
    const rack=$('cards-hand-rack');
    const area=rack?.closest('.deck-area');
    if (!rack || !area || !area.clientWidth) return;
    const count=rack.querySelectorAll(':scope > .deck-card').length;
    const available=Math.max(90,area.clientWidth-12);
    const bottom=$('arena-screen')?.querySelector('.hud-bottom');
    const availableHeight=bottom?.clientHeight || 205;
    document.documentElement.style.setProperty('--gfx-combat-hud-height',availableHeight+'px');
    const cardHeight=Math.max(85,Math.min(192,availableHeight-14));
    const width=Math.min(138,cardHeight*132/184);
    // Reserva uma área de leitura para cada carta; sobreposição cresce
    // progressivamente quando a mão aumenta ou a janela diminui.
    const visibleStep=count>0 ? Math.min(width,available/Math.max(count,1)) : width;
    const margin=Math.min(0,(visibleStep-width)/2);
    rack.style.setProperty('--gfx-hand-card-width',width.toFixed(1)+'px');
    rack.style.setProperty('--gfx-hand-card-height',cardHeight.toFixed(1)+'px');
    rack.style.setProperty('--gfx-hand-card-margin',margin.toFixed(1)+'px');
    rack.style.setProperty('--gfx-hand-rack-height',Math.max(90,cardHeight+3)+'px');
  }
  function apply() {
    const b = document.body;
    b.classList.toggle('graphics-no-motion',!state.motion);
    b.classList.toggle('graphics-no-shadows',state.quality === 'low');
    b.classList.toggle('graphics-no-blur',state.quality !== 'high');
    b.classList.toggle('graphics-medium',state.quality === 'medium');
    b.classList.toggle('graphics-low',state.quality === 'low');
    const root = document.documentElement;
    root.style.setProperty('--gfx-text-scale', String(state.text/100));
    root.style.setProperty('--gfx-board-brightness', String(state.brightness/100));
    root.style.setProperty('--gfx-board-contrast', String(state.contrast/100));
    b.classList.toggle('gfx-board-filter-active', state.brightness !== 100 || state.contrast !== 100);
    boardScale(); handLayout(); controls(); updateInfo();
  }
  function updateInfo() {
    const info = $('gfx-display-info'); if (!info) return;
    const scr = window.screen;
    const dpr = window.devicePixelRatio || 1;
    const tier = document.body.dataset.brmRes || computeResolutionTier();
    const tierLabel = UI_SCALE_LABELS[tier] || 'Padrão';
    const suffix = state.uiScale === 'auto' ? 'Auto' : 'Manual';
    info.textContent = `Tela: ${scr.width} × ${scr.height} · Janela: ${window.innerWidth} × ${window.innerHeight} · Densidade: ${dpr.toFixed(2)}× · Perfil: ${tierLabel} (${suffix})`;
  }
  function change(key, value) {
    state[key]=value;
    save(); apply();
  }
  async function setFullscreen(value) {
    try {
      if (value === 'fullscreen' && !document.fullscreenElement) {
        if (!document.documentElement.requestFullscreen) throw new Error('indisponível');
        await document.documentElement.requestFullscreen();
      } else if (value === 'window' && document.fullscreenElement) await document.exitFullscreen();
    } catch (_) {
      $('gfx-save-status').textContent='Tela cheia indisponível ou bloqueada neste navegador';
    }
    state.display = document.fullscreenElement ? 'fullscreen' : 'window';
    save(); apply();
  }
  function bind() {
    if (!$('cfg-graphics-mode')) return;
    for (const btn of document.querySelectorAll('[data-gfx-tab]')) btn.addEventListener('click', () => {
      for (const t of document.querySelectorAll('[data-gfx-tab]')) {
        const active=t===btn; t.classList.toggle('active',active); t.setAttribute('aria-selected',String(active));
        $('gfx-page-'+t.dataset.gfxTab).classList.toggle('active',active);
      }
    });
    $('cfg-graphics-display').addEventListener('change',e => setFullscreen(e.target.value));
    $('cfg-graphics-mode').addEventListener('change',e => change('mode',e.target.value));
    if ($('cfg-graphics-uiscale')) {
      $('cfg-graphics-uiscale').addEventListener('change', e => change('uiScale', e.target.value));
    }
    for (const k of ['scale','text','brightness','contrast'])
      $('cfg-graphics-'+k).addEventListener('input',e => change(k,Number(e.target.value)));
    $('cfg-graphics-quality').addEventListener('change',e => {
      setPresets(e.target.value); save(); apply();
    });
    $('cfg-graphics-motion').addEventListener('change',e => change('motion',e.target.checked));
    $('cfg-clean-art').addEventListener('change', e => {
      if (typeof window.setCleanArtMode === 'function') window.setCleanArtMode(e.target.checked);
    });
    $('cfg-show-battle-log').addEventListener('change', e => {
      if (typeof window.setBattleLogVisible === 'function') window.setBattleLogVisible(e.target.checked);
    });
    $('cfg-graphics-reset').addEventListener('click',() => {
      Object.assign(state,DEFAULTS); save(); apply();
      // Sair de tela cheia somente se autorizado por uma ação direta do usuário.
      if (document.fullscreenElement) setFullscreen('window');
      $('gfx-save-status').textContent='Padrões restaurados';
    });
    document.addEventListener('fullscreenchange',()=> {
      state.display=document.fullscreenElement?'fullscreen':'window'; save(); apply();
    });
    if ('ResizeObserver' in window) {
      const wrapper=document.querySelector('.board-wrapper');
      if (wrapper) new ResizeObserver(boardScale).observe(wrapper);
      const handArea=document.querySelector('.deck-area');
      const hudBottom=document.querySelector('#arena-screen .hud-bottom');
      if (handArea) new ResizeObserver(handLayout).observe(handArea);
      if (hudBottom) new ResizeObserver(handLayout).observe(hudBottom);
    }
    window.addEventListener('resize',()=>{boardScale();handLayout();updateInfo();});
    const rack=$('cards-hand-rack');
    if (rack && 'MutationObserver' in window)
      new MutationObserver(handLayout).observe(rack,{childList:true});
    const arena=$('arena-screen');
    if (arena && 'MutationObserver' in window)
      new MutationObserver(()=>{boardScale();handLayout();}).observe(arena,{attributes:true,attributeFilter:['class','style']});
  }
  function init() {
    load(); bind(); apply();
    let visible = true;
    try { visible = localStorage.getItem('brmatched_battle_log_visible') !== 'false'; } catch (_) {}
    if (typeof window.setBattleLogVisible === 'function') window.setBattleLogVisible(visible);
    let clean = true;
    try { clean = localStorage.getItem('brmatched_clean_art') !== 'false'; } catch (_) {}
    if (typeof window.setCleanArtMode === 'function') window.setCleanArtMode(clean);
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
  window.BRMatchedGraphics={refresh:()=>{boardScale();handLayout();}};
})();
