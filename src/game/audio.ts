/** Tiny procedural ambience: a low drone, filtered wind, and UI blips. No assets, no latency. */
class Ambience {
  enabled = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sources: (OscillatorNode | AudioBufferSourceNode)[] = [];

  private ensureCtx(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
    } catch {
      return null;
    }
    return this.ctx;
  }

  async start() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      await ctx.resume();
    } catch {
      /* browser refused audio — stay silent */
    }
    if (this.master) {
      this.master.gain.cancelScheduledValues(ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 1.4);
      this.enabled = true;
      return;
    }

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = 1.1;
    filter.connect(master);

    [55, 82.4, 110, 164.8].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = i * 3.5;
      const g = ctx.createGain();
      g.gain.value = 0.3 / (i + 1.4);
      osc.connect(g);
      g.connect(filter);
      osc.start();
      this.sources.push(osc);
    });

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.sources.push(lfo);

    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.2), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 300;
    nf.Q.value = 0.55;
    const ng = ctx.createGain();
    ng.gain.value = 0.06;
    noise.connect(nf);
    nf.connect(ng);
    ng.connect(master);
    noise.start();
    this.sources.push(noise);

    this.master = master;
    master.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 1.6);
    this.enabled = true;
  }

  stop() {
    this.enabled = false;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.linearRampToValueAtTime(0.0001, t + 0.5);
    window.setTimeout(() => {
      for (const s of this.sources) {
        try {
          s.stop();
        } catch {
          /* already stopped */
        }
      }
      this.sources = [];
      try {
        master.disconnect();
      } catch {
        /* noop */
      }
      this.master = null;
    }, 700);
  }

  toggle() {
    if (this.enabled) {
      this.stop();
      return false;
    }
    void this.start();
    return true;
  }

  blip(freq = 620, dur = 0.1, gain = 0.05) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.7, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

export const audio = new Ambience();
