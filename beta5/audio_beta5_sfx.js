(function (globalScope) {
  'use strict';
  // ============================================================================
  // BRMATCHED BETA 5.0 — EFEITOS SONOROS ASSINATURA DOS 4 HERÓIS + TERRENO ELEVADO
  // Sintetizador WebAudio leve, 100% offline, respeitando o mixer Master × SFX.
  // ============================================================================

  let sfxCtx = null;
  let lastKeyTime = Object.create(null);

  function getAudioCtx() {
    try {
      if (typeof globalScope.globalAudioCtx !== 'undefined' && globalScope.globalAudioCtx) {
        if (globalScope.globalAudioCtx.state === 'suspended') {
          globalScope.globalAudioCtx.resume().catch(() => {});
        }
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

  function makeNoiseBuffer(ctx, durationSec) {
    const sampleRate = ctx.sampleRate || 44100;
    const len = Math.max(1, Math.floor(sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function playToneAt(ctx, dest, opts) {
    const t0 = opts.start;
    const dur = opts.dur || 0.2;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t0 + dur);
    }
    const peak = Math.max(0.0005, opts.gain || 0.14);
    const atk = Math.min(dur * 0.3, opts.attack || 0.015);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (opts.filterFreq) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filterType || 'lowpass';
      flt.frequency.setValueAtTime(opts.filterFreq, t0);
      if (opts.filterEndFreq) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEndFreq), t0 + dur);
      }
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playNoiseAt(ctx, dest, opts) {
    const t0 = opts.start;
    const dur = opts.dur || 0.18;
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, dur);
    const flt = ctx.createBiquadFilter();
    flt.type = opts.filterType || 'bandpass';
    flt.Q.setValueAtTime(opts.q || 2.5, t0);
    flt.frequency.setValueAtTime(opts.freq || 1400, t0);
    if (opts.endFreq) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(80, opts.endFreq), t0 + dur);
    }
    const g = ctx.createGain();
    const peak = Math.max(0.0005, opts.gain || 0.16);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const RECIPES = {
    // ⚔️ Aquiles — Fúria despertada (trompa de guerra grega + impacto metálico)
    aquiles_fury(ctx, out, now) {
      playNoiseAt(ctx, out, { start: now, dur: 0.14, freq: 2600, endFreq: 700, q: 4, gain: 0.22 });
      playToneAt(ctx, out, { start: now, dur: 0.65, type: 'sawtooth', freq: 146.83, endFreq: 146.83, filterFreq: 420, filterEndFreq: 1500, gain: 0.16, attack: 0.06 });
      playToneAt(ctx, out, { start: now + 0.05, dur: 0.62, type: 'sawtooth', freq: 220.0, filterFreq: 520, filterEndFreq: 1900, gain: 0.13, attack: 0.07 });
      playToneAt(ctx, out, { start: now + 0.14, dur: 0.58, type: 'triangle', freq: 293.66, endFreq: 329.63, gain: 0.14, attack: 0.05 });
    },

    // ⚔️ Aquiles — Lança / Ataque de bronze
    aquiles_attack(ctx, out, now) {
      playNoiseAt(ctx, out, { start: now, dur: 0.14, freq: 1800, endFreq: 420, q: 2.2, gain: 0.22 });
      playToneAt(ctx, out, { start: now + 0.06, dur: 0.22, type: 'triangle', freq: 920, endFreq: 310, gain: 0.16 });
      playToneAt(ctx, out, { start: now + 0.06, dur: 0.18, type: 'sawtooth', freq: 165, endFreq: 75, filterFreq: 600, gain: 0.18 });
    },

    // 🪞 Bloody Mary — 3ª Ação ativada (3 badaladas fantasmagóricas no espelho)
    maria_third_action(ctx, out, now) {
      const notes = [659.25, 932.33, 1318.51];
      notes.forEach((freq, i) => {
        const t = now + i * 0.11;
        playToneAt(ctx, out, { start: t, dur: 0.42, type: 'sine', freq, gain: 0.14, attack: 0.008 });
        playToneAt(ctx, out, { start: t, dur: 0.34, type: 'triangle', freq: freq * 1.503, gain: 0.06, attack: 0.008 });
      });
      playNoiseAt(ctx, out, { start: now + 0.22, dur: 0.25, filterType: 'highpass', freq: 3400, q: 1.5, gain: 0.08 });
    },

    // 🪞 Bloody Mary — Espelho quebrando (ataque / Réquiem / Vidro Quebrado)
    maria_mirror_shatter(ctx, out, now) {
      playNoiseAt(ctx, out, { start: now, dur: 0.16, filterType: 'highpass', freq: 2600, q: 1.4, gain: 0.24 });
      const shards = [2850, 3620, 4480, 2190, 5120, 3180];
      shards.forEach((f, i) => {
        playToneAt(ctx, out, {
          start: now + i * 0.028,
          dur: 0.14 + (i % 2) * 0.06,
          type: 'sine',
          freq: f,
          endFreq: f * 0.86,
          gain: 0.09,
          attack: 0.004
        });
      });
    },

    // 🐒 Sun Wukong — Invocar Clone / 72 Transformações (nuvem mágica + pentatônica)
    wukong_clone(ctx, out, now) {
      playNoiseAt(ctx, out, { start: now, dur: 0.24, filterType: 'bandpass', freq: 700, endFreq: 2400, q: 1.6, gain: 0.18 });
      const penta = [523.25, 587.33, 659.25, 783.99, 1046.5];
      penta.forEach((freq, i) => {
        playToneAt(ctx, out, {
          start: now + 0.03 + i * 0.048,
          dur: 0.22,
          type: 'triangle',
          freq,
          gain: 0.12,
          attack: 0.006
        });
      });
    },

    // 🐒 Sun Wukong — Bastão Ruyi Jingu Bang (impacto de gongo + golpe giratório)
    wukong_staff(ctx, out, now) {
      playNoiseAt(ctx, out, { start: now, dur: 0.15, filterType: 'bandpass', freq: 520, endFreq: 1350, q: 2.0, gain: 0.2 });
      playToneAt(ctx, out, { start: now + 0.05, dur: 0.45, type: 'triangle', freq: 196, endFreq: 130, gain: 0.22 });
      playToneAt(ctx, out, { start: now + 0.05, dur: 0.36, type: 'sine', freq: 587.33, endFreq: 523.25, gain: 0.1 });
    },

    // 🏹 Yennenga — Chuva de Flechas / Voleio (rajada de flechas cortando o ar)
    yennenga_arrows(ctx, out, now) {
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.065;
        playToneAt(ctx, out, { start: t, dur: 0.09, type: 'triangle', freq: 340 + i * 25, endFreq: 165, gain: 0.12, attack: 0.005 });
        playNoiseAt(ctx, out, { start: t + 0.015, dur: 0.14, filterType: 'bandpass', freq: 2900 - i * 180, endFreq: 850, q: 3.4, gain: 0.18 });
      }
    },

    // 🛡️ Yennenga — Escudo das Arqueiras (bloqueio + eco protetor)
    yennenga_shield(ctx, out, now) {
      playToneAt(ctx, out, { start: now, dur: 0.18, type: 'triangle', freq: 180, endFreq: 78, gain: 0.22, attack: 0.005 });
      playNoiseAt(ctx, out, { start: now, dur: 0.1, filterType: 'bandpass', freq: 950, endFreq: 420, q: 2.5, gain: 0.16 });
      playToneAt(ctx, out, { start: now + 0.06, dur: 0.28, type: 'sine', freq: 440, endFreq: 554.37, gain: 0.11, attack: 0.015 });
    },

    // ⛰️ Jardins Suspensos — Bônus +1 de Terreno Elevado ativado
    high_ground_bonus(ctx, out, now) {
      playToneAt(ctx, out, { start: now, dur: 0.18, type: 'sine', freq: 880, gain: 0.11, attack: 0.006 });
      playToneAt(ctx, out, { start: now + 0.075, dur: 0.26, type: 'triangle', freq: 1318.51, gain: 0.12, attack: 0.008 });
    }
  };

  function play(key) {
    if (!key || !RECIPES[key]) return false;
    const nowMs = Date.now();
    if (lastKeyTime[key] && nowMs - lastKeyTime[key] < 110) return false;
    lastKeyTime[key] = nowMs;

    const vol = getEffectiveVolume();
    if (vol <= 0) return false;
    const ctx = getAudioCtx();
    if (!ctx) return false;

    try {
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(vol, ctx.currentTime);
      masterGain.connect(ctx.destination);
      RECIPES[key](ctx, masterGain, ctx.currentTime + 0.005);
      return true;
    } catch {
      return false;
    }
  }

  function playAttackForHero(heroId, piece) {
    if (heroId === 'aquiles') return play('aquiles_attack');
    if (heroId === 'maria_sangrenta') return play('maria_mirror_shatter');
    if (heroId === 'sun_wukong') return play('wukong_staff');
    if (heroId === 'yennenga') return play('yennenga_arrows');
    return false;
  }

  const api = {
    play,
    playAttackForHero,
    keys: Object.keys(RECIPES)
  };

  globalScope.BRM5_SFX = api;
  globalScope.playBeta5Sfx = play;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
