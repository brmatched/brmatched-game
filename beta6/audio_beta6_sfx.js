(function (globalScope) {
  'use strict';
  // ============================================================================
  // BRMATCHED BETA 6.0 — EFEITOS SONOROS ASSINATURA (HOUDINI & O GÊNIO)
  // Sintetizador WebAudio leve, 100% offline, respeitando o mixer Master × SFX.
  // ============================================================================

  let sfxCtx = null;
  let lastKeyTime = Object.create(null);

  function getAudioCtx() {
    try {
      if (typeof globalScope.globalAudioCtx !== 'undefined' && globalScope.globalAudioCtx) {
        if (globalScope.globalAudioCtx.state === 'suspended') globalScope.globalAudioCtx.resume().catch(() => {});
        return globalScope.globalAudioCtx;
      }
      const Ctx = globalScope.AudioContext || globalScope.webkitAudioContext;
      if (!Ctx) return null;
      if (!sfxCtx) sfxCtx = new Ctx();
      if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      return sfxCtx;
    } catch {
      return null;
    }
  }

  function getEffectiveVolume() {
    try {
      if (globalScope.BRMatchedAudio && typeof globalScope.BRMatchedAudio.getVolumes === 'function') {
        const v = globalScope.BRMatchedAudio.getVolumes();
        return Math.max(0, Math.min(1, Number(v.master ?? 1) * Number(v.sfx ?? 1)));
      }
      if (globalScope.audioMixer) {
        return Math.max(0, Math.min(1, Number(globalScope.audioMixer.master ?? 1) * Number(globalScope.audioMixer.sfx ?? 1)));
      }
    } catch {}
    return 0.8;
  }

  function playTone(ctx, dest, opts) {
    const t0 = opts.start;
    const dur = opts.dur || 0.22;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(25, opts.endFreq), t0 + dur);
    const peak = Math.max(0.0005, opts.gain || 0.14);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + Math.min(dur * 0.25, opts.attack || 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const RECIPES = {
    // 🎩 Houdini — Teleporte / Artista da Fuga (brilho mágico + sopro ascendente)
    houdini_escape(ctx, out, now) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playTone(ctx, out, { start: now + i * 0.045, dur: 0.24, type: 'triangle', freq: f, endFreq: f * 1.18, gain: 0.13 });
      });
    },
    // 🎩 Houdini — Efeito de Reforço ativado
    houdini_boost(ctx, out, now) {
      playTone(ctx, out, { start: now, dur: 0.18, type: 'sine', freq: 440, endFreq: 880, gain: 0.15 });
      playTone(ctx, out, { start: now + 0.08, dur: 0.26, type: 'triangle', freq: 659.25, endFreq: 1318.5, gain: 0.13 });
    },
    // 🎩 Houdini — Parte do Espetáculo (sobrevive com 4 PV!)
    houdini_revive(ctx, out, now) {
      [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playTone(ctx, out, { start: now + i * 0.06, dur: 0.36, type: 'triangle', freq: f, gain: 0.14 });
      });
    },
    // 🧞‍♂️ O Gênio — Poder Infinito / Desejo concedido (acorde místico árabe)
    genio_wish(ctx, out, now) {
      [293.66, 369.99, 440.0, 554.37, 587.33, 880.0].forEach((f, i) => {
        playTone(ctx, out, { start: now + i * 0.055, dur: 0.42, type: i % 2 ? 'sine' : 'triangle', freq: f, endFreq: f * 1.03, gain: 0.12 });
      });
    },
    // 🧞‍♂️ O Gênio — De Volta à Lâmpada (cura mística)
    genio_lamp(ctx, out, now) {
      playTone(ctx, out, { start: now, dur: 0.45, type: 'sine', freq: 329.63, endFreq: 659.25, gain: 0.14, attack: 0.06 });
      playTone(ctx, out, { start: now + 0.12, dur: 0.42, type: 'triangle', freq: 493.88, endFreq: 987.77, gain: 0.12, attack: 0.05 });
    },
    // 🧞‍♂️ O Gênio — Eu Estou Livre (explosão arcana)
    genio_freed(ctx, out, now) {
      playTone(ctx, out, { start: now, dur: 0.35, type: 'sawtooth', freq: 220, endFreq: 75, gain: 0.14 });
      playTone(ctx, out, { start: now + 0.05, dur: 0.4, type: 'triangle', freq: 587.33, endFreq: 1174.66, gain: 0.13 });
    }
  };

  function playBeta6Sfx(key) {
    try {
      const fn = RECIPES[key];
      if (!fn) return false;
      const nowMs = Date.now();
      if (nowMs - (lastKeyTime[key] || 0) < 90) return false;
      lastKeyTime[key] = nowMs;
      const ctx = getAudioCtx();
      if (!ctx) return false;
      const vol = getEffectiveVolume();
      if (vol <= 0.005) return false;
      const master = ctx.createGain();
      master.gain.setValueAtTime(vol, ctx.currentTime);
      master.connect(ctx.destination);
      fn(ctx, master, ctx.currentTime + 0.01);
      return true;
    } catch {
      return false;
    }
  }

  globalScope.playBeta6Sfx = playBeta6Sfx;
  globalScope.BRM6_AUDIO_SFX = { playBeta6Sfx };
})(typeof globalThis !== 'undefined' ? globalThis : window);
