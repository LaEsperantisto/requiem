// Procedural WebAudio: no asset files. A detuned drone for the wasteland,
// short synthesized blips for gameplay events.

import { DEFAULT_SETTINGS, type Settings } from './save';

export class AudioMan {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  volume = DEFAULT_SETTINGS.volume;
  muted = DEFAULT_SETTINGS.muted;
  bossTension = 0;

  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    // Safari exposes the constructor under the webkit name; TS types don't model it.
    const w = window as unknown as { webkitAudioContext?: typeof AudioContext };
    const Ctx = window.AudioContext ?? w.webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);

    // noise buffer for whooshes/hits
    const len = this.ctx.sampleRate * 1;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // wasteland drone: two detuned saws through a lowpass, slow LFO on the filter
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.05;
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 180;
    this.droneFilter.Q.value = 2;
    for (const f of [55, 55.6]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.connect(this.droneFilter);
      osc.start();
    }
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.master);

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 60;
    lfo.connect(lfoGain);
    lfoGain.connect(this.droneFilter.frequency);
    lfo.start();
  }

  applySettings(s: Settings): void {
    this.volume = s.volume;
    this.muted = s.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  /** 0..1 - how close the player is to the boss; raises drone tension. */
  setBossTension(t: number): void {
    this.bossTension = t;
    if (this.droneFilter && this.ctx) {
      this.droneFilter.frequency.setTargetAtTime(180 + t * 500, this.ctx.currentTime, 0.3);
    }
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(0.05 + t * 0.05, this.ctx.currentTime, 0.3);
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, gain: number, freq: number): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  hop(): void { this.tone(220, 0.06, 'sine', 0.03, -60); }
  slam(): void { this.noise(0.12, 0.25, 300); this.tone(110, 0.1, 'square', 0.06, -40); }
  hit(): void { this.noise(0.08, 0.2, 900); }
  hurt(): void { this.tone(160, 0.25, 'sawtooth', 0.12, -100); }
  absorb(): void { this.tone(330, 0.4, 'sine', 0.1, 220); this.tone(495, 0.5, 'sine', 0.06, 330); }
  ability(id: string): void {
    switch (id) {
      case 'overload': this.noise(0.5, 0.4, 150); this.tone(70, 0.5, 'square', 0.15, -30); break;
      case 'ember': this.noise(0.3, 0.25, 700); break;
      case 'dash': this.noise(0.2, 0.2, 1400); break;
      default: this.tone(440, 0.15, 'triangle', 0.08, 120);
    }
  }
  ui(): void { this.tone(660, 0.05, 'square', 0.04); }
  enemyShot(): void { this.tone(520, 0.15, 'sawtooth', 0.05, -200); }
  whoosh(): void { this.noise(0.25, 0.15, 600); }
  bossSting(): void { this.tone(82, 1.2, 'sawtooth', 0.2, -20); this.noise(0.8, 0.2, 200); }
  explode(): void { this.noise(0.5, 0.3, 150); this.tone(70, 0.5, 'square', 0.15, -30); }
  death(): void { this.tone(110, 1.0, 'sawtooth', 0.15, -70); }
  stone(): void { this.tone(392, 0.6, 'sine', 0.08, 0); this.tone(523, 0.8, 'sine', 0.05, 0); }
  ending(): void { this.tone(262, 1.5, 'sine', 0.1, 0); this.tone(330, 1.8, 'sine', 0.07, 0); this.tone(392, 2.2, 'sine', 0.05, 0); }
}