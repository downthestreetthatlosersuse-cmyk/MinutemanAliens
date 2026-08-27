/** Procedural PS2-era sound effects — no assets, all WebAudio. */
export class SFX {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private ambient: AudioNode[] = [];
  private ambientOn = false;

  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private noise(
    dur: number,
    f0: number,
    f1: number,
    gain: number,
    type: BiquadFilterType = "lowpass"
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    const buf = this.noiseBuf;
    if (!ctx || !master || !buf) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(Math.max(40, f0), t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    delay = 0
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /* ------- weapons ------- */
  musket(): void {
    this.noise(0.34, 1100, 140, 1.0);
    this.noise(0.1, 3200, 900, 0.5, "bandpass");
    this.tone("sine", 140, 38, 0.28, 0.9);
  }
  repeater(): void {
    this.noise(0.11, 1600, 420, 0.55);
    this.tone("square", 240, 170, 0.05, 0.18);
  }
  rocketFire(): void {
    this.tone("square", 62, 34, 0.24, 0.5);
    this.tone("sawtooth", 140, 460, 0.55, 0.2);
    this.noise(0.6, 2600, 350, 0.3, "highpass");
    this.noise(0.35, 700, 180, 0.22);
  }
  mortarFire(): void {
    this.tone("sine", 95, 30, 0.4, 0.9);
    this.noise(0.25, 500, 90, 0.6);
  }
  explosion(): void {
    this.noise(0.8, 800, 55, 1.2);
    this.tone("sine", 120, 24, 0.65, 1.0);
    this.noise(0.2, 2400, 300, 0.4, "bandpass");
  }
  empty(): void {
    this.noise(0.05, 2600, 1400, 0.25, "highpass");
  }
  reload(stage: number): void {
    this.tone("square", 420 + stage * 260, 300, 0.05, 0.16);
    this.noise(0.04, 2000, 900, 0.15, "highpass");
  }

  /* ------- combat feedback ------- */
  hitmark(kill: boolean): void {
    if (kill) {
      this.tone("square", 920, 920, 0.05, 0.22);
      this.tone("square", 1380, 1380, 0.07, 0.2, 0.05);
    } else {
      this.tone("square", 1150, 900, 0.045, 0.16);
    }
  }
  alienHit(): void {
    this.tone("sawtooth", 320, 110, 0.13, 0.26);
  }
  alienDie(): void {
    this.tone("sawtooth", 240, 36, 0.4, 0.4);
    this.noise(0.25, 900, 120, 0.4);
  }
  spit(): void {
    this.tone("sine", 950, 260, 0.18, 0.2);
    this.tone("sawtooth", 1400, 500, 0.1, 0.08);
  }
  hurt(): void {
    this.tone("sine", 75, 42, 0.3, 0.85);
    this.noise(0.16, 240, 60, 0.5);
  }

  /* ------- pickups / ui ------- */
  pickupHealth(): void {
    this.tone("sine", 620, 620, 0.09, 0.22);
    this.tone("sine", 930, 930, 0.14, 0.22, 0.09);
  }
  pickupPowder(): void {
    this.tone("square", 210, 210, 0.07, 0.2);
    this.tone("square", 320, 320, 0.1, 0.18, 0.08);
  }
  ui(): void {
    this.tone("square", 720, 700, 0.05, 0.14);
  }
  unlock(): void {
    this.tone("square", 440, 440, 0.09, 0.2);
    this.tone("square", 554, 554, 0.09, 0.2, 0.09);
    this.tone("square", 660, 660, 0.16, 0.2, 0.18);
  }
  horn(): void {
    this.tone("sawtooth", 110, 110, 0.7, 0.2);
    this.tone("sawtooth", 165, 165, 0.7, 0.16, 0.02);
    this.tone("sawtooth", 220, 218, 0.9, 0.14, 0.04);
  }
  step(): void {
    this.noise(0.05, 320, 120, 0.1);
  }

  /* ------- saucer ------- */
  private humNodes: AudioNode[] = [];
  private humGain: GainNode | null = null;

  private ensureHum(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.humGain) return;
    const g = ctx.createGain();
    g.gain.value = 0;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 420;
    const o1 = ctx.createOscillator();
    o1.type = "sawtooth";
    o1.frequency.value = 46;
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = 92.5;
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 5.2;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 6;
    lfo.connect(lfoG);
    lfoG.connect(o1.frequency);
    o1.connect(filt);
    o2.connect(filt);
    filt.connect(g);
    g.connect(master);
    o1.start();
    o2.start();
    lfo.start();
    this.humNodes = [o1, o2, lfo];
    this.humGain = g;
  }

  /** 0 = silent … 1 = full beam drone. Call every frame. */
  humLevel(l: number): void {
    this.ensureHum();
    const ctx = this.ctx;
    const g = this.humGain;
    if (!ctx || !g) return;
    const target = Math.max(0, Math.min(1, l)) * 0.055;
    g.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
  }

  beam(): void {
    this.tone("sine", 220, 1250, 0.5, 0.22);
    this.tone("sawtooth", 110, 620, 0.5, 0.08);
    this.noise(0.4, 400, 2400, 0.1, "bandpass");
  }

  thud(): void {
    this.tone("sine", 105, 34, 0.2, 0.7);
    this.noise(0.12, 500, 90, 0.3);
  }

  /* ------- combat extras ------- */
  bayonet(): void {
    this.noise(0.16, 3600, 700, 0.3, "highpass");
    this.tone("triangle", 300, 130, 0.12, 0.3);
  }
  bayonetHit(): void {
    this.tone("square", 190, 70, 0.14, 0.5);
    this.noise(0.1, 1200, 250, 0.35);
  }
  crit(): void {
    this.tone("square", 1500, 1500, 0.05, 0.24);
    this.tone("square", 2100, 2100, 0.08, 0.2, 0.045);
  }
  spitWarn(): void {
    this.tone("sawtooth", 700, 1400, 0.3, 0.1);
    this.tone("sine", 350, 700, 0.3, 0.08);
  }
  roar(): void {
    this.tone("sawtooth", 90, 42, 0.55, 0.5);
    this.tone("square", 58, 30, 0.6, 0.4);
    this.noise(0.4, 300, 70, 0.3);
  }
  chime(step: number): void {
    const f = 660 + step * 110;
    this.tone("square", f, f, 0.08, 0.2);
    this.tone("square", f * 1.5, f * 1.5, 0.12, 0.18, 0.07);
  }

  /* ------- ambience ------- */
  startAmbient(): void {
    const ctx = this.ctx;
    const master = this.master;
    const buf = this.noiseBuf;
    if (!ctx || !master || !buf || this.ambientOn) return;
    this.ambientOn = true;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 170;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start();
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 52;
    const og = ctx.createGain();
    og.gain.value = 0.025;
    osc.connect(og);
    og.connect(master);
    osc.start();
    this.ambient = [src, osc];
  }
  stopAmbient(): void {
    for (const n of this.ambient) {
      try {
        (n as AudioScheduledSourceNode).stop();
      } catch {
        /* already stopped */
      }
    }
    this.ambient = [];
    this.ambientOn = false;
  }
}
