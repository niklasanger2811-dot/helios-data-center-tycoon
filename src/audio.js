export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.started = false;
    this.fanGain = null;
    this.fanBase = 0.035;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);
      return true;
    } catch { return false; }
  }

  startAmbient() {
    if (!this.ensure() || this.started) return;
    this.started = true;
    const ctx = this.ctx;
    // room fan noise
    const len = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.985 + white * 0.015;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 480; lp.Q.value = 0.35;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 70;
    const gain = ctx.createGain();
    gain.gain.value = this.fanBase;
    this.fanGain = gain;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    src.connect(lp).connect(hp).connect(gain).connect(this.master);
    src.start();

    // low electrical hum
    for (const [freq, vol] of [[55, 0.016], [110, 0.007], [220, 0.0025]]) {
      const osc = ctx.createOscillator();
      osc.type = "sine"; osc.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = vol;
      osc.connect(g).connect(this.master);
      osc.start();
    }
    // very slow air swell
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.035;
    const sg = ctx.createGain(); sg.gain.value = 0.006;
    swell.connect(sg).connect(this.master);
    swell.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.7, this.ctx.currentTime + 0.15);
    }
  }

  setPaused(paused) {
    if (this.fanGain && this.ctx) {
      this.fanGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.fanGain.gain.linearRampToValueAtTime(
        this.muted ? 0 : paused ? this.fanBase * 0.35 : this.fanBase,
        this.ctx.currentTime + 0.4,
      );
    }
  }

  tone(freq, dur = 0.12, type = "sine", vol = 0.08, slide = 0) {
    if (!this.ensure() || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.15, vol = 0.06, freq = 500, q = 1) {
    if (!this.ensure() || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(bp).connect(g).connect(this.master);
    src.start();
  }

  click() { this.tone(1250, 0.035, "triangle", 0.025); }
  place() {
    this.noise(0.12, 0.1, 210, 1.1);
    this.tone(96, 0.18, "sine", 0.1, -30);
    setTimeout(() => this.tone(880, 0.05, "triangle", 0.02), 60);
  }
  error() { this.tone(180, 0.1, "square", 0.04, -40); setTimeout(() => this.tone(140, 0.14, "square", 0.03, -20), 100); }
  sell() { this.tone(620, 0.09, "triangle", 0.04); setTimeout(() => this.tone(920, 0.12, "triangle", 0.035), 80); }
  levelUp() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.26, "triangle", 0.05), i * 95));
  }
  project() {
    [392, 523, 659, 880].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, "sine", 0.045), i * 110));
  }
  fault() {
    this.tone(420, 0.16, "square", 0.035);
    setTimeout(() => this.tone(320, 0.22, "square", 0.03), 190);
  }
  footstep(sprint = false) {
    this.noise(0.055, sprint ? 0.035 : 0.022, sprint ? 180 : 130, 0.8);
  }
  uiOpen() { this.tone(540, 0.04, "triangle", 0.02); }
  uiClose() { this.tone(380, 0.04, "triangle", 0.018); }
}
