import { clamp, shishiOdoshiState } from './events.js';
const CHIME_NOTES = [1567.98, 1760.0, 2093.0, 2349.32, 2637.02]; // G6, A6, C7, D7, E7
const ORRERY_NOTES = [587.33, 659.25, 880.0, 987.77, 1174.66]; // D5, E5, A5, B5, D6
const CRICKET_GAPS = [1.05, 1.42, 1.18, 1.78, 1.26, 1.90, 1.34];

function createNoiseBuffer(ctx, seconds = 3.0, color = 'pink') {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let last = 0;

  // Deterministic LCG so noise buffer generation is reproducible and offline
  let seed = color === 'pink' ? 0x13579bdf : 0x2468ace1;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };

  for (let i = 0; i < length; i++) {
    const white = nextRand();
    if (color === 'pink') {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    } else {
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 1.8;
    }
  }

  // Smooth loop seam over last 256 samples
  const fade = Math.min(256, Math.floor(length / 8));
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    data[length - fade + i] = data[length - fade + i] * (1 - w) + data[i] * w;
  }

  return buffer;
}

/**
 * 100% 离线程序化 Web Audio 声景引擎（默认静音，导出模式严格静默）
 */
export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let masterCompressor = null;
  let breezeSource = null;
  let breezeFilter = null;
  let breezeGain = null;
  let streamSource = null;
  let streamFilter = null;
  let streamGain = null;
  let pinkNoiseBuffer = null;
  let brownNoiseBuffer = null;

  let enabled = false;
  let isExporting = false;
  let disposed = false;

  let lastChimeTime = -10;
  let chimeCounter = 0;
  let lastCricketTime = -10;
  let cricketCounter = 0;
  let prevShishiKnock = false;

  function ensureContext() {
    if (disposed || ctx) return Boolean(ctx);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
    } catch {
      ctx = null;
      return false;
    }

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0, ctx.currentTime);

    masterCompressor = null;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      try {
        masterCompressor = ctx.createDynamicsCompressor();
        const t0 = ctx.currentTime;
        const setParam = (param, val) => {
          if (!param) return;
          if (typeof param.setValueAtTime === 'function') {
            param.setValueAtTime(val, t0);
          } else if ('value' in param) {
            param.value = val;
          }
        };
        setParam(masterCompressor.threshold, -10);
        setParam(masterCompressor.knee, 12);
        setParam(masterCompressor.ratio, 4);
        setParam(masterCompressor.attack, 0.005);
        setParam(masterCompressor.release, 0.12);
      } catch {
        masterCompressor = null;
      }
    }

    if (masterCompressor) {
      masterGain.connect(masterCompressor);
      masterCompressor.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    pinkNoiseBuffer = createNoiseBuffer(ctx, 4.0, 'pink');
    brownNoiseBuffer = createNoiseBuffer(ctx, 4.0, 'brown');

    // 1. 轻柔秋风底噪（随 gust 平滑推高截止频率与音量）
    breezeSource = ctx.createBufferSource();
    breezeSource.buffer = pinkNoiseBuffer;
    breezeSource.loop = true;

    breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.setValueAtTime(320, ctx.currentTime);
    breezeFilter.Q.setValueAtTime(0.85, ctx.currentTime);

    breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0.045, ctx.currentTime);

    breezeSource.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(masterGain);
    breezeSource.start();

    // 2. 溪流/水池轻柔水声底床
    streamSource = ctx.createBufferSource();
    streamSource.buffer = brownNoiseBuffer;
    streamSource.loop = true;

    streamFilter = ctx.createBiquadFilter();
    streamFilter.type = 'bandpass';
    streamFilter.frequency.setValueAtTime(520, ctx.currentTime);
    streamFilter.Q.setValueAtTime(0.65, ctx.currentTime);

    streamGain = ctx.createGain();
    streamGain.gain.setValueAtTime(0.04, ctx.currentTime);

    streamSource.connect(streamFilter);
    streamFilter.connect(streamGain);
    streamGain.connect(masterGain);
    streamSource.start();

    return true;
  }

  function applyMasterGain(target, timeConstant = 0.08) {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(target, now, timeConstant);
    } catch {
      // 忽略关闭过程中的调度异常
    }
  }

  function scheduleFurinPing(now, intensity = 0.7) {
    if (!ctx || !masterGain || isExporting || !enabled) return;
    const baseFreq = CHIME_NOTES[chimeCounter % CHIME_NOTES.length];
    chimeCounter += 1;

    const partials = [
      { ratio: 1.0, amp: 0.055 * intensity, dur: 1.7 },
      { ratio: 2.756, amp: 0.022 * intensity, dur: 0.95 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + p.dur + 0.03);
    }
  }

  function scheduleCricketChirp(now, level) {
    if (!ctx || !masterGain || isExporting || !enabled) return;
    const freq = 4150 + (cricketCounter % 3) * 165;
    cricketCounter += 1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const amp = clamp(level, 0, 1) * 0.016;
    const pulses = 3 + (cricketCounter % 2);
    gain.gain.setValueAtTime(0.0001, now);
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.052;
      gain.gain.linearRampToValueAtTime(amp, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);
    }

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + pulses * 0.055 + 0.02);
  }

  function scheduleShishiClack(now) {
    if (!ctx || !masterGain || isExporting || !enabled) return;

    // 空心竹筒敲击石头的木质双共振
    const tones = [
      { f0: 340, f1: 250, amp: 0.14, dur: 0.16, type: 'triangle' },
      { f0: 710, f1: 580, amp: 0.075, dur: 0.10, type: 'sine' },
    ];
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.f0, now);
      osc.frequency.exponentialRampToValueAtTime(tone.f1, now + tone.dur);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(tone.amp, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.dur);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + tone.dur + 0.02);
    }

    if (pinkNoiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = pinkNoiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(980, now);
      filt.Q.setValueAtTime(2.4, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      click.connect(filt);
      filt.connect(gain);
      gain.connect(masterGain);
      click.start(now);
      click.stop(now + 0.055);
    }
  }

  function triggerSfx(kind) {
    if (disposed || !enabled || isExporting || !ctx || !masterGain) return;
    if (ctx.state === 'suspended') {
      Promise.resolve(ctx.resume()).catch(() => {});
    }
    const now = ctx.currentTime;

    if (kind === 'orrery') {
      // 浑天仪星辉五声铜铃琶音
      ORRERY_NOTES.forEach((freq, idx) => {
        const t0 = now + idx * 0.075;
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        over.type = 'sine';
        over.frequency.setValueAtTime(freq * 2.0, t0);

        const overGain = ctx.createGain();
        overGain.gain.setValueAtTime(0.32, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.062, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);

        osc.connect(gain);
        over.connect(overGain);
        overGain.connect(gain);
        gain.connect(masterGain);

        osc.start(t0);
        over.start(t0);
        osc.stop(t0 + 1.4);
        over.stop(t0 + 1.4);
      });
    } else if (kind === 'cat') {
      // 温暖呼噜低频脉冲 + 轻柔上扬猫叫短音
      const purr = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const purrGain = ctx.createGain();
      const purrFilter = ctx.createBiquadFilter();

      purr.type = 'triangle';
      purr.frequency.setValueAtTime(112, now);
      purrFilter.type = 'lowpass';
      purrFilter.frequency.setValueAtTime(240, now);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(26, now);
      lfoGain.gain.setValueAtTime(0.032, now);
      lfoGain.gain.linearRampToValueAtTime(0.0001, now + 0.48);

      purrGain.gain.setValueAtTime(0.0001, now);
      purrGain.gain.linearRampToValueAtTime(0.055, now + 0.06);
      purrGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

      lfo.connect(lfoGain);
      lfoGain.connect(purrGain.gain);
      purr.connect(purrFilter);
      purrFilter.connect(purrGain);
      purrGain.connect(masterGain);

      purr.start(now);
      lfo.start(now);
      purr.stop(now + 0.52);
      lfo.stop(now + 0.52);

      // 柔和上扬短鸣
      const chirp = ctx.createOscillator();
      const chirpGain = ctx.createGain();
      const tChirp = now + 0.09;
      chirp.type = 'sine';
      chirp.frequency.setValueAtTime(520, tChirp);
      chirp.frequency.exponentialRampToValueAtTime(920, tChirp + 0.13);
      chirp.frequency.exponentialRampToValueAtTime(760, tChirp + 0.23);

      chirpGain.gain.setValueAtTime(0.0001, tChirp);
      chirpGain.gain.linearRampToValueAtTime(0.048, tChirp + 0.03);
      chirpGain.gain.exponentialRampToValueAtTime(0.0001, tChirp + 0.25);

      chirp.connect(chirpGain);
      chirpGain.connect(masterGain);
      chirp.start(tChirp);
      chirp.stop(tChirp + 0.28);
    } else if (kind === 'shrineBell') {
      // 神社青铜本坪铃（suzu）摇铃簇 + 暖铜余韵
      const partials = [1480, 1985, 2630, 3140, 3890];
      for (let shake = 0; shake < 3; shake++) {
        const t0 = now + shake * 0.085;
        const shakeScale = shake === 0 ? 1.0 : shake === 1 ? 0.72 : 0.46;
        for (let i = 0; i < partials.length; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(partials[i] * (1 + shake * 0.008), t0);

          const amp = (0.034 / (1 + i * 0.35)) * shakeScale;
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(amp, t0 + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);

          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(t0);
          osc.stop(t0 + 0.7);
        }
      }

      // 温暖青铜基频余韵
      for (const f of [440, 659.25]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.032, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 1.9);
      }
    } else if (kind === 'gust') {
      // 清朗秋风呼啸扫频 + 3 音风铃清鸣
      if (pinkNoiseBuffer) {
        const whoosh = ctx.createBufferSource();
        whoosh.buffer = pinkNoiseBuffer;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.Q.setValueAtTime(1.15, now);
        filt.frequency.setValueAtTime(300, now);
        filt.frequency.exponentialRampToValueAtTime(1250, now + 0.55);
        filt.frequency.exponentialRampToValueAtTime(360, now + 1.9);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);

        whoosh.connect(filt);
        filt.connect(gain);
        gain.connect(masterGain);
        whoosh.start(now);
        whoosh.stop(now + 2.05);
      }

      const gustChime = [1760.0, 2093.0, 2637.02];
      gustChime.forEach((freq, idx) => {
        const t0 = now + 0.12 + idx * 0.14;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.048, t0 + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(t0);
        osc.stop(t0 + 1.6);
      });
    }
  }

  function setEnabled(next) {
    if (disposed) return false;
    const want = Boolean(next);
    if (want) {
      if (!ensureContext()) {
        enabled = false;
        return false;
      }
      enabled = true;
      if (!isExporting) {
        if (ctx.state === 'suspended') {
          Promise.resolve(ctx.resume()).catch(() => {});
        }
        applyMasterGain(0.85, 0.12);
      } else {
        applyMasterGain(0.0, 0.015);
      }
    } else {
      enabled = false;
      if (ctx) {
        applyMasterGain(0.0, 0.06);
      }
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function setExporting(nextExporting) {
    const want = Boolean(nextExporting);
    if (want === isExporting) return;
    isExporting = want;
    if (!ctx || !masterGain) return;
    if (isExporting) {
      applyMasterGain(0.0, 0.01);
    } else if (enabled) {
      if (ctx.state === 'suspended') {
        Promise.resolve(ctx.resume()).catch(() => {});
      }
      applyMasterGain(0.85, 0.12);
    }
  }

  function update(simCtx) {
    if (disposed || !enabled || isExporting || !ctx || !masterGain) return;
    if (!simCtx || simCtx.isExporting) return;
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const wind = typeof simCtx.windAt === 'function' ? simCtx.windAt(0, 0) : { gust: 0 };
    const gust = clamp(wind.gust || 0, 0, 1);

    // 1. 秋风滤频与增益随阵风平滑起伏
    if (breezeFilter && breezeGain) {
      breezeFilter.frequency.setTargetAtTime(280 + gust * 860, now, 0.18);
      breezeGain.gain.setTargetAtTime(0.038 + gust * 0.17, now, 0.18);
    }

    // 2. 溪流水声柔和呼吸微调
    if (streamGain) {
      const shimmer = 0.038 + 0.008 * Math.sin((simCtx.t || 0) * 0.55);
      streamGain.gain.setTargetAtTime(shimmer, now, 0.25);
    }

    // 3. 黄昏 / 观星夜虫鸣（确定性自然抖动节拍）
    const mood = simCtx.mood || { dusk: 0, night: 0 };
    const cricketLevel = clamp((mood.dusk || 0) * 0.45 + (mood.night || 0) * 0.9, 0, 1);
    const nextCricketGap = CRICKET_GAPS[cricketCounter % CRICKET_GAPS.length];
    if (cricketLevel > 0.04 && now - lastCricketTime >= nextCricketGap) {
      lastCricketTime = now;
      scheduleCricketChirp(now + 0.02, cricketLevel);
    }

    // 4. 阵风吹响玻璃风铃（确定性冷却）
    if (gust > 0.45 && now - lastChimeTime >= 3.4) {
      lastChimeTime = now;
      scheduleFurinPing(now + 0.02, 0.65 + gust * 0.35);
    }

    // 5. 竹筒鹿威し空心敲石声（与 events.js 中 shishiOdoshiState(t).knock 上升沿严格同相）
    const t = typeof simCtx.t === 'number' ? simCtx.t : 0;
    const isKnock = shishiOdoshiState(t).knock > 0.5;
    if (isKnock && !prevShishiKnock) {
      scheduleShishiClack(now + 0.01);
    }
    prevShishiKnock = isKnock;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    enabled = false;
    isExporting = false;

    const safeStop = (node) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // 已停止或未启动
      }
      try {
        node.disconnect();
      } catch {
        // 忽略断开异常
      }
    };

    const safeDisconnect = (node) => {
      if (!node) return;
      try {
        node.disconnect();
      } catch {
        // 忽略断开异常
      }
    };

    safeStop(breezeSource);
    safeStop(streamSource);
    safeDisconnect(breezeFilter);
    safeDisconnect(breezeGain);
    safeDisconnect(streamFilter);
    safeDisconnect(streamGain);
    safeDisconnect(masterGain);
    safeDisconnect(masterCompressor);

    if (ctx && typeof ctx.close === 'function') {
      try {
        Promise.resolve(ctx.close()).catch(() => {});
      } catch {
        // 忽略关闭异常
      }
    }

    breezeSource = null;
    breezeFilter = null;
    breezeGain = null;
    streamSource = null;
    streamFilter = null;
    streamGain = null;
    masterGain = null;
    masterCompressor = null;
    pinkNoiseBuffer = null;
    brownNoiseBuffer = null;
    ctx = null;
    prevShishiKnock = false;
  }

  return {
    isEnabled: () => enabled && !disposed,
    toggle,
    setEnabled,
    setExporting,
    update,
    triggerSfx,
    dispose,
  };
}
