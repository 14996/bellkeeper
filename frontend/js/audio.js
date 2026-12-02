/* 钟楼旅馆 — procedural audio. No external assets. */

const SURFACES = new Set(['wood', 'carpet', 'tile']);

function clamp01(v) {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambientGain = null;
    this.started = false;
    this.stepSide = 0;
    this.heartTimer = 0;
    this.lastDanger = 0;

    this.volume = 0.5;
    this.muted = false;
    try {
      const savedVolume = parseFloat(localStorage.getItem('bellkeeper.audio.volume'));
      if (Number.isFinite(savedVolume)) this.volume = clamp01(savedVolume);
      this.muted = localStorage.getItem('bellkeeper.audio.muted') === '1';
    } catch (err) {
      // Storage can be unavailable in private mode; keep the defaults.
    }

    this._ambientStarted = false;
    this._ambientNodes = [];
    this._ambientTimer = 8 + Math.random() * 17;

    this._chaseNodes = null;
    this._chaseApplied = -1;
    this.chaseTarget = 0;
    this.chaseLevel = 0;

    this._rescueProgress = -1;
    this._rescueAt = -Infinity;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 16;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;

    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    this.noiseBuffer = this.makeNoise(2.0);
    this._ambientStarted = false;
    this._ambientTimer = 8 + Math.random() * 17;
    this.startAmbient();
    this.started = true;
  }

  makeNoise(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  startAmbient() {
    if (!this.ctx || !this.master || this._ambientStarted) return;
    const ctx = this.ctx;
    this._ambientStarted = true;
    this._ambientTimer = 8 + Math.random() * 17;

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.035;
    this.ambientGain.connect(this.master);
    this._ambientNodes.push(this.ambientGain);

    // --- Legacy bed: sub rumble -------------------------------------------
    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = 38;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.55;
    low.connect(lowGain).connect(this.ambientGain);
    low.start();
    this._ambientNodes.push(low, lowGain);

    // --- Legacy bed: slow detuned drift -----------------------------------
    const drift = ctx.createOscillator();
    drift.type = 'sawtooth';
    drift.frequency.value = 57.3;
    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'lowpass';
    driftFilter.frequency.value = 140;
    const driftGain = ctx.createGain();
    driftGain.gain.value = 0.09;
    drift.connect(driftFilter).connect(driftGain).connect(this.ambientGain);
    drift.start();
    this._ambientNodes.push(drift, driftFilter, driftGain);

    // --- Legacy bed: air / room tone --------------------------------------
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer;
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 320;
    airFilter.Q.value = 0.6;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.07;
    air.connect(airFilter).connect(airGain).connect(this.ambientGain);
    air.start();
    this._ambientNodes.push(air, airFilter, airGain);

    // --- Legacy bed: pipe drone with breathing LFO ------------------------
    const drone = ctx.createOscillator();
    drone.type = 'triangle';
    drone.frequency.value = 76.4;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.018;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(droneGain.gain);
    drone.connect(droneGain).connect(this.ambientGain);
    lfo.start();
    drone.start();
    this._ambientNodes.push(drone, droneGain, lfo, lfoGain);

    // --- Low wind: filtered noise, slowly swelling ------------------------
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.045;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.07;
    const windFreqGain = ctx.createGain();
    windFreqGain.gain.value = 150;
    windLfo.connect(windLfoGain).connect(windGain.gain);
    windLfo.connect(windFreqGain).connect(windFilter.frequency);
    wind.connect(windFilter).connect(windGain).connect(this.ambientGain);
    wind.start();
    windLfo.start();
    this._ambientNodes.push(wind, windFilter, windGain, windLfo, windLfoGain, windFreqGain);

    // --- Room breathing: very slow filtered-noise swell -------------------
    const breath = ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    breath.loop = true;
    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.frequency.value = 170;
    breathFilter.Q.value = 1.1;
    const breathGain = ctx.createGain();
    breathGain.gain.value = 0.045;
    const breathLfo = ctx.createOscillator();
    breathLfo.type = 'sine';
    breathLfo.frequency.value = 0.085;
    const breathLfoGain = ctx.createGain();
    breathLfoGain.gain.value = 0.035;
    const breathFreqGain = ctx.createGain();
    breathFreqGain.gain.value = 55;
    breathLfo.connect(breathLfoGain).connect(breathGain.gain);
    breathLfo.connect(breathFreqGain).connect(breathFilter.frequency);
    breath.connect(breathFilter).connect(breathGain).connect(this.ambientGain);
    breath.start();
    breathLfo.start();
    this._ambientNodes.push(breath, breathFilter, breathGain, breathLfo, breathLfoGain, breathFreqGain);

    // --- Dissonant string pad: minor second, drifting out of tune ---------
    const padGain = ctx.createGain();
    padGain.gain.value = 0.07;
    padGain.connect(this.ambientGain);
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 720;
    padFilter.Q.value = 0.8;
    padFilter.connect(padGain);

    const padA = ctx.createOscillator();
    padA.type = 'triangle';
    padA.frequency.value = 220;
    const padAGain = ctx.createGain();
    padAGain.gain.value = 0.5;
    padA.connect(padAGain).connect(padFilter);

    const padB = ctx.createOscillator();
    padB.type = 'triangle';
    padB.frequency.value = 233.1;
    const padBGain = ctx.createGain();
    padBGain.gain.value = 0.35;
    padB.connect(padBGain).connect(padFilter);

    const padDrift = ctx.createOscillator();
    padDrift.type = 'sine';
    padDrift.frequency.value = 0.037;
    const padDriftGain = ctx.createGain();
    padDriftGain.gain.value = 5;
    padDrift.connect(padDriftGain);
    padDriftGain.connect(padA.detune);
    padDriftGain.connect(padB.detune);

    const padSwell = ctx.createOscillator();
    padSwell.type = 'sine';
    padSwell.frequency.value = 0.061;
    const padSwellGain = ctx.createGain();
    padSwellGain.gain.value = 0.016;
    padSwell.connect(padSwellGain).connect(padGain.gain);

    padA.start();
    padB.start();
    padDrift.start();
    padSwell.start();
    this._ambientNodes.push(
      padGain, padFilter, padA, padAGain, padB, padBGain,
      padDrift, padDriftGain, padSwell, padSwellGain
    );

    // --- Music box shimmer: faint high tone, slow warble + tremolo --------
    const box = ctx.createOscillator();
    box.type = 'sine';
    box.frequency.value = 1046.5;
    const boxFilter = ctx.createBiquadFilter();
    boxFilter.type = 'lowpass';
    boxFilter.frequency.value = 2300;
    boxFilter.Q.value = 0.5;
    const boxGain = ctx.createGain();
    boxGain.gain.value = 0.03;
    box.connect(boxFilter).connect(boxGain).connect(this.ambientGain);

    const boxLfo = ctx.createOscillator();
    boxLfo.type = 'sine';
    boxLfo.frequency.value = 0.11;
    const boxLfoGain = ctx.createGain();
    boxLfoGain.gain.value = 0.012;
    boxLfo.connect(boxLfoGain).connect(boxGain.gain);

    const boxDrift = ctx.createOscillator();
    boxDrift.type = 'sine';
    boxDrift.frequency.value = 0.019;
    const boxDriftGain = ctx.createGain();
    boxDriftGain.gain.value = 9;
    boxDrift.connect(boxDriftGain).connect(box.detune);

    box.start();
    boxLfo.start();
    boxDrift.start();
    this._ambientNodes.push(box, boxFilter, boxGain, boxLfo, boxLfoGain, boxDrift, boxDriftGain);
  }

  setDanger(v) {
    if (!this.ctx || !this.ambientGain) return;
    const d = clamp01(v);
    const target = 0.035 + Math.min(0.12, d * 0.11);
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  applyMasterGain() {
    if (!this.ctx || !this.master) return;
    const target = this.muted ? 0 : this.volume;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  setVolume(value, persist = true) {
    this.volume = clamp01(Number(value));
    this.applyMasterGain();
    if (persist) {
      try { localStorage.setItem('bellkeeper.audio.volume', String(this.volume)); } catch (err) { /* storage unavailable */ }
    }
    return this.volume;
  }

  setMuted(value, persist = true) {
    this.muted = !!value;
    this.applyMasterGain();
    if (persist) {
      try { localStorage.setItem('bellkeeper.audio.muted', this.muted ? '1' : '0'); } catch (err) { /* storage unavailable */ }
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  tone(freq, type, dur, gain = 0.1, freqEnd = null, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.now() + delay;
    const d = Math.max(0.02, Number.isFinite(dur) ? dur : 0.1);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, Number.isFinite(freq) ? freq : 220), t);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + d);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g).connect(this.master);
    osc.onended = () => {
      try { osc.disconnect(); } catch (e) { /* already gone */ }
      try { g.disconnect(); } catch (e) { /* already gone */ }
    };
    osc.start(t);
    osc.stop(t + d + 0.05);
  }

  noise(dur, gain, freq = 900, q = 0.8, type = 'lowpass', delay = 0) {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const t = this.now() + delay;
    const d = Math.max(0.02, Number.isFinite(dur) ? dur : 0.1);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = Math.max(20, freq);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, gain), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(filter).connect(g).connect(this.master);
    src.onended = () => {
      try { src.disconnect(); } catch (e) { /* already gone */ }
      try { filter.disconnect(); } catch (e) { /* already gone */ }
      try { g.disconnect(); } catch (e) { /* already gone */ }
    };
    src.start(t);
    src.stop(t + d + 0.05);
  }

  /* Footsteps: legacy call step(running) stays identical (wood). */
  step(running = false, surface = 'wood') {
    if (!this.ctx) return;
    this.stepSide = 1 - this.stepSide;
    const side = this.stepSide;
    const kind = SURFACES.has(surface) ? surface : 'wood';

    if (kind === 'carpet') {
      this.noise(running ? 0.1 : 0.13, running ? 0.075 : 0.048, 300, 0.7, 'lowpass');
      this.noise(0.05, 0.01, 1500, 1.6, 'bandpass', 0.015);
      this.tone(40 + side * 3, 'sine', 0.1, running ? 0.03 : 0.018, 28);
      return;
    }

    if (kind === 'tile') {
      this.noise(running ? 0.09 : 0.12, running ? 0.095 : 0.06, 1150 + side * 140, 2.6, 'bandpass');
      this.tone(1350 + side * 180, 'triangle', 0.05, running ? 0.026 : 0.016, 930);
      this.tone(56 + side * 5, 'sine', 0.11, running ? 0.045 : 0.026, 36);
      return;
    }

    // wood
    const base = running ? 105 : 78;
    this.noise(running ? 0.12 : 0.16, running ? 0.13 : 0.075, base + side * 18, 0.9, 'lowpass');
    this.tone(52 + side * 6, 'sine', 0.12, running ? 0.055 : 0.03, 34);
  }

  door(open = true) {
    if (!this.ctx) return;
    const start = open ? 180 : 120;
    const end = open ? 72 : 95;
    this.tone(start, 'sawtooth', 0.55, 0.045, end);
    this.noise(0.4, 0.035, open ? 520 : 380, 4, 'bandpass', 0.06);
    if (!open) this.tone(58, 'sine', 0.22, 0.06, 40, 0.4);
  }

  key() {
    if (!this.ctx) return;
    this.tone(880, 'sine', 0.22, 0.07);
    this.tone(1320, 'sine', 0.34, 0.045, null, 0.075);
    this.tone(1760, 'triangle', 0.22, 0.02, null, 0.14);
  }

  bell(volume = 0.12) {
    if (!this.ctx) return;
    const partials = [146.8, 220.5, 293.7, 440.2, 587.4, 880.7];
    const gains = [0.5, 0.32, 0.24, 0.14, 0.08, 0.04];
    partials.forEach((f, i) => {
      const t = this.now() + i * 0.005;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume * gains[i], t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.6);
      osc.connect(g).connect(this.master);
      osc.onended = () => {
        try { osc.disconnect(); } catch (e) { /* already gone */ }
        try { g.disconnect(); } catch (e) { /* already gone */ }
      };
      osc.start(t);
      osc.stop(t + 4.8);
    });
    this.noise(0.12, volume * 0.5, 2400, 0.8, 'highpass');
  }

  growl() {
    if (!this.ctx) return;
    this.tone(74, 'sawtooth', 1.1, 0.055, 38);
    this.noise(1.0, 0.05, 220, 1.2, 'lowpass');
    this.tone(41, 'sine', 1.3, 0.05, 28, 0.1);
  }

  heartbeat(intensity = 0.5) {
    if (!this.ctx) return;
    const g = 0.045 + intensity * 0.09;
    this.tone(49, 'sine', 0.19, g, 31);
    this.tone(44, 'sine', 0.22, g * 0.7, 28, 0.19);
  }

  scare() {
    if (!this.ctx) return;
    this.noise(0.9, 0.28, 1400, 0.8, 'lowpass');
    this.tone(160, 'sawtooth', 1.2, 0.18, 38);
    this.tone(82, 'square', 1.0, 0.09, 28, 0.04);
    this.tone(1200, 'sawtooth', 0.35, 0.05, 300, 0.02);
    this.bell(0.18);
  }

  win() {
    if (!this.ctx) return;
    const notes = [146.8, 185.0, 220.0, 293.7, 370.0];
    notes.forEach((f, i) => this.tone(f, 'sine', 2.6, 0.045, null, i * 0.22));
    this.bell(0.1);
  }

  // ---------------------------------------------------------------------
  // Chase layer / terror cues
  // ---------------------------------------------------------------------

  /* One-shot accent when the chase begins. */
  chaseStart() {
    if (!this.ctx) return;
    this.tone(440, 'sawtooth', 0.55, 0.075, 110);
    this.tone(660, 'sawtooth', 0.45, 0.045, 165, 0.02);
    this.noise(0.45, 0.1, 2400, 1.1, 'bandpass');
    this.noise(0.6, 0.045, 300, 1.0, 'lowpass', 0.03);
    this.tone(55, 'sine', 0.8, 0.09, 30);
  }

  /* Continuous chase bed, 0..1. Smoothed in update(). */
  setChase(v) {
    if (!this.ctx) return;
    this.chaseTarget = clamp01(v);
    if (this.chaseTarget > 0) this._ensureChase();
  }

  /* Short "you just saw it" fright. */
  stinger() {
    if (!this.ctx) return;
    this.tone(1180, 'sawtooth', 0.28, 0.055, 220);
    this.tone(1560, 'square', 0.18, 0.024, 320, 0.012);
    this.noise(0.3, 0.09, 3200, 1.2, 'highpass');
    this.tone(70, 'sine', 0.5, 0.075, 34, 0.02);
  }

  /* Knocked down: tinnitus + slowing, falling heartbeat. */
  downed() {
    if (!this.ctx) return;
    this.noise(2.4, 0.05, 180, 0.9, 'lowpass');
    this.tone(210, 'sine', 2.6, 0.03, 42);
    this.tone(3140, 'sine', 4.2, 0.009);
    this.tone(3187, 'sine', 4.2, 0.007, null, 0.08);
    const beats = [0.15, 0.85, 1.72, 2.75, 3.95];
    beats.forEach((d, i) => {
      const pitch = 52 - i * 3.5;
      this.tone(pitch, 'sine', 0.24, Math.max(0.02, 0.06 - i * 0.008), pitch * 0.62, d);
      this.tone(pitch * 0.88, 'sine', 0.28, Math.max(0.015, 0.045 - i * 0.006), pitch * 0.55, d + 0.2);
    });
  }

  /* Rescue progress 0..1: gentle rising tone, throttled. */
  rescue(progress = 0) {
    if (!this.ctx) return;
    const p = clamp01(progress);
    const t = this.now();
    if (p < this._rescueProgress - 0.02) {
      this._rescueProgress = -1;
      this._rescueAt = -Infinity;
    }
    if (p >= 0.999 && this._rescueProgress >= 0.999) return;
    const delta = p - Math.max(0, this._rescueProgress);
    if (delta < 0.055 && p < 0.999) return;
    if (t - this._rescueAt < 0.26) return;
    this._rescueProgress = p;
    this._rescueAt = t;
    const base = 196 * Math.pow(2, 0.9 * p);
    this.tone(base, 'sine', 0.5, 0.016 + p * 0.009, base * 1.34);
    this.tone(base * 1.5, 'triangle', 0.35, 0.008, base * 1.75, 0.05);
  }

  /* Warm major chord on being revived. */
  revived() {
    if (!this.ctx) return;
    const chord = [130.81, 164.81, 196.0, 261.63];
    chord.forEach((f, i) => {
      this.tone(f, 'sine', 3.0, 0.03, null, i * 0.11);
      this.tone(f * 2, 'triangle', 2.2, 0.008, null, i * 0.11 + 0.03);
    });
    this.tone(65.41, 'sine', 3.4, 0.03, 55);
    this.noise(1.6, 0.012, 900, 0.6, 'lowpass', 0.1);
  }

  /* Slammed into the basement: iron door + lock bolt. */
  locked() {
    if (!this.ctx) return;
    this.tone(92, 'sawtooth', 0.5, 0.085, 36);
    this.tone(46, 'sine', 0.7, 0.07, 27, 0.01);
    this.noise(0.42, 0.075, 320, 2.8, 'bandpass');
    this.noise(0.1, 0.045, 2600, 1.4, 'highpass', 0.3);
    this.tone(1720, 'square', 0.05, 0.014, 1500, 0.3);
    this.tone(910, 'triangle', 0.16, 0.02, 610, 0.34);
  }

  /* Small, bright item pickup. */
  pickup() {
    if (!this.ctx) return;
    this.tone(1046.5, 'sine', 0.14, 0.022);
    this.tone(1568, 'sine', 0.24, 0.014, null, 0.045);
    this.noise(0.035, 0.01, 4200, 1.1, 'highpass', 0.01);
  }

  /* Dull "you cannot carry that" thud. */
  inventoryFull() {
    if (!this.ctx) return;
    this.tone(112, 'triangle', 0.24, 0.045, 82);
    this.tone(96, 'sine', 0.3, 0.032, 70, 0.1);
    this.noise(0.14, 0.018, 280, 0.9, 'lowpass', 0.02);
  }

  /* Generic held-item use. */
  heldUse() {
    if (!this.ctx) return;
    this.noise(0.18, 0.022, 850, 1.6, 'bandpass');
    this.tone(196, 'triangle', 0.2, 0.025, 138, 0.01);
    this.tone(392, 'sine', 0.1, 0.01, 330, 0.03);
  }

  /* Cloth-on-floor rustle while crawling. */
  crawl() {
    if (!this.ctx) return;
    this.stepSide = 1 - this.stepSide;
    const side = this.stepSide;
    this.noise(0.2, 0.03, 950 + side * 180, 1.7, 'bandpass');
    this.noise(0.16, 0.018, 380, 0.8, 'lowpass', 0.04);
    this.tone(64 + side * 4, 'sine', 0.1, 0.015, 44, 0.02);
  }

  update(dt, danger = 0) {
    if (!this.ctx || !this.started) return;
    const delta = Math.max(0, Math.min(0.5, Number.isFinite(dt) ? dt : 0));
    const d = clamp01(danger);
    this.lastDanger = d;

    this.setDanger(d);
    this.heartTimer -= delta;
    if (d > 0.15) {
      const interval = 1.35 - Math.min(0.9, d * 0.9);
      if (this.heartTimer <= 0) {
        this.heartbeat(d);
        this.heartTimer = interval;
      }
    } else {
      this.heartTimer = Math.min(this.heartTimer, 0.4);
    }

    this._updateChase(delta);
    this._updateAmbient(delta, d);
  }

  /* ---------------------------------------------------------------------
   * Internals
   * ------------------------------------------------------------------- */

  _ensureChase() {
    if (!this.ctx || !this.master || !this.noiseBuffer || this._chaseNodes) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    filter.Q.value = 1;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);

    const pulse = ctx.createOscillator();
    pulse.type = 'sine';
    pulse.frequency.value = 52;
    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 0;
    pulse.connect(pulseGain).connect(this.master);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 1.3;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0;
    lfo.connect(pulseDepth).connect(pulseGain.gain);

    src.start();
    pulse.start();
    lfo.start();
    this._chaseNodes = { src, filter, gain, pulse, pulseGain, lfo, pulseDepth };
    this._chaseApplied = -1;
  }

  _applyChaseLevel() {
    const n = this._chaseNodes;
    if (!n) return;
    const lvl = this.chaseLevel;
    const t = this.now();
    n.gain.gain.setTargetAtTime(lvl * 0.085, t, 0.2);
    n.pulseGain.gain.setTargetAtTime(lvl * 0.028, t, 0.2);
    n.pulseDepth.gain.setTargetAtTime(lvl * 0.024, t, 0.2);
    n.pulse.frequency.setTargetAtTime(52 + lvl * 10, t, 0.4);
    n.lfo.frequency.setTargetAtTime(1.3 + lvl * 3.0, t, 0.35);
    n.filter.frequency.setTargetAtTime(280 + lvl * 1500, t, 0.25);
    n.filter.Q.setTargetAtTime(1 + lvl * 2.5, t, 0.25);
  }

  _updateChase(dt) {
    if (!this._chaseNodes) return;
    const k = 1 - Math.exp(-dt * 3.0);
    this.chaseLevel += (this.chaseTarget - this.chaseLevel) * k;
    if (this.chaseTarget === 0 && this.chaseLevel < 0.01) this.chaseLevel = 0;
    if (Math.abs(this.chaseLevel - this._chaseApplied) < 0.008) return;
    this._chaseApplied = this.chaseLevel;
    this._applyChaseLevel();
  }

  _updateAmbient(dt, danger) {
    if (!this._ambientStarted) return;
    this._ambientTimer -= dt;
    if (this._ambientTimer > 0) return;

    // Sparser, and more often skipped, when danger is already high.
    this._ambientTimer = (8 + Math.random() * 17) * (1 + danger * 1.1);
    if (Math.random() < 0.35 + danger * 0.35) return;

    const r = Math.random();
    if (r < 0.44) this._ambientMetal();
    else if (r < 0.74) this._ambientWood();
    else this._ambientBell();
  }

  /* Distant pipe tick or hollow double-knock. */
  _ambientMetal() {
    if (!this.ctx) return;
    if (Math.random() < 0.6) {
      const f = 900 + Math.random() * 1500;
      this.tone(f, 'sine', 0.09 + Math.random() * 0.08, 0.012, f * 0.72);
      this.noise(0.05, 0.008, f * 2, 3, 'bandpass', 0.005);
      return;
    }
    const f = 150 + Math.random() * 180;
    this.tone(f, 'triangle', 0.22, 0.022, f * 0.7);
    this.tone(f * 1.98, 'sine', 0.14, 0.008, f * 1.6, 0.012);
    this.noise(0.12, 0.012, 420 + Math.random() * 300, 2.4, 'bandpass', 0.01);
  }

  /* Old timber cracking somewhere in the walls. */
  _ambientWood() {
    if (!this.ctx) return;
    const cracks = 2 + Math.floor(Math.random() * 2);
    let delay = 0;
    for (let i = 0; i < cracks; i++) {
      this.noise(0.05, Math.max(0.006, 0.016 - i * 0.003), 700 + Math.random() * 900, 2.2, 'bandpass', delay);
      this.tone(240 + Math.random() * 160, 'triangle', 0.07, 0.008, 120, delay);
      delay += 0.03 + Math.random() * 0.05;
    }
    this.noise(0.18, 0.012, 220, 0.8, 'lowpass', 0.02);
  }

  /* Far-off tower bell. */
  _ambientBell() {
    if (!this.ctx) return;
    this.bell(0.022 + Math.random() * 0.02);
  }

  /* Tear down every continuous node and close the context. */
  dispose() {
    const nodes = this._ambientNodes.slice();
    if (this._chaseNodes) {
      for (const key of Object.keys(this._chaseNodes)) nodes.push(this._chaseNodes[key]);
    }
    for (const node of nodes) {
      try { if (typeof node.stop === 'function') node.stop(); } catch (e) { /* already stopped */ }
      try { if (typeof node.disconnect === 'function') node.disconnect(); } catch (e) { /* already gone */ }
    }
    this._ambientNodes = [];
    this._chaseNodes = null;
    this._ambientStarted = false;
    this.started = false;
    this.ambientGain = null;
    this.master = null;
    this.noiseBuffer = null;
    this.chaseLevel = 0;
    this.chaseTarget = 0;
    this._chaseApplied = -1;
    this._rescueProgress = -1;
    this._rescueAt = -Infinity;
    if (this.ctx) {
      try {
        const closing = this.ctx.close();
        if (closing && typeof closing.catch === 'function') closing.catch(() => {});
      } catch (e) { /* already closed */ }
      this.ctx = null;
    }
  }
}