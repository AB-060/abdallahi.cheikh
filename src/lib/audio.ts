/**
 * Optional sound. Nothing is created or played until the visitor turns sound on (a user
 * gesture), so browsers never autoplay.
 *
 * - Ambience: a procedural low drone (detuned oscillators + filtered noise "air"), no files.
 *   If `AMBIENT_URL` points at an audio file in /public, that file is looped instead.
 * - Effects: `whoosh()` for camera transitions, `tick()` for hovers.
 */
const AMBIENT_URL = ''; // e.g. '/audio/ambient.mp3' (not shipped: no licensed track in the project)

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private started = false;
  private fileEl: HTMLAudioElement | null = null;
  enabled = false;

  private ensure() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  private startAmbience() {
    if (this.started || !this.ctx || !this.master) return;
    this.started = true;
    const ctx = this.ctx;
    if (AMBIENT_URL) {
      this.fileEl = new Audio(AMBIENT_URL);
      this.fileEl.loop = true;
      ctx.createMediaElementSource(this.fileEl).connect(this.master);
      void this.fileEl.play();
      return;
    }
    const bus = ctx.createBiquadFilter();
    bus.type = 'lowpass';
    bus.frequency.value = 420;
    bus.Q.value = 0.6;
    const drone = ctx.createGain();
    drone.gain.value = 0.22;
    bus.connect(drone).connect(this.master);
    for (const [f, type, g] of [[55, 'sine', 0.5], [55.4, 'triangle', 0.25], [82.4, 'sine', 0.18], [110.2, 'sine', 0.08]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(bus);
      o.start();
    }
    // slow breathing of the filter
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(bus.frequency);
    lfo.start();
    // air: band-passed noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(4);
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.4;
    const ng = ctx.createGain();
    ng.gain.value = 0.018;
    noise.connect(bp).connect(ng).connect(this.master);
    noise.start();
  }

  private noiseBuffer(seconds: number) {
    const ctx = this.ctx!;
    const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /** Call from a click/tap handler only. */
  async setEnabled(on: boolean) {
    this.enabled = on;
    if (!on && !this.ctx) return;
    const ctx = this.ensure();
    if (ctx.state === 'suspended') await ctx.resume();
    this.startAmbience();
    const g = this.master!.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, on ? 0.8 : 0.25);
  }

  whoosh(duration = 2.4) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(duration);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(180, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(1800, ctx.currentTime + duration * 0.55);
    f.frequency.exponentialRampToValueAtTime(240, ctx.currentTime + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + duration * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start();
    // low "monument" rumble
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(42, ctx.currentTime);
    o.frequency.linearRampToValueAtTime(30, ctx.currentTime + duration);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, ctx.currentTime);
    og.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.6);
    og.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    o.connect(og).connect(this.master);
    o.start();
    o.stop(ctx.currentTime + duration + 0.1);
  }

  tick() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 1760;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.03, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(ctx.currentTime + 0.1);
  }
}

export const sound = new SoundEngine();
