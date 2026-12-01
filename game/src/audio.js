// Every sound is synthesised here with WebAudio. No audio file ships with the game, so
// there is nothing to download and nothing to load.

const NOTES = { c: 261.63, d: 293.66, e: 329.63, f: 349.23, g: 392.0, a: 440.0, b: 493.88 };

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.droneGain = null;
  }

  /** Browsers only allow audio after a gesture, so the graph is built on first sound. */
  ensure() {
    if (this.ctx) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.3;
    this.master.connect(this.ctx.destination);
    this.startDrone();
    return true;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.3;
    return this.muted;
  }

  /** A low bed of wind that sits under the whole game and swells after dark. */
  startDrone() {
    const noise = this.noiseSource(4);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start();
    this.droneGain = gain;
  }

  /** Raises the wind as night falls, so the world sounds colder before it looks it. */
  setTension(amount) {
    if (this.droneGain) this.droneGain.gain.value = 0.035 + amount * 0.09;
  }

  /** A buffer of white noise, the base of every impact and rustle. */
  noiseSource(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  /** One shaped tone: the building block of the melodic cues. */
  tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** One shaped burst of noise: the building block of the impacts. */
  thud(dur, cutoff, vol = 0.3, type = 'lowpass') {
    const t = this.ctx.currentTime;
    const src = this.noiseSource(0.4);
    src.loop = false;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(90, cutoff * 0.3), t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(name) {
    if (!this.ensure() || this.muted) return;
    this.resume();
    switch (name) {
      case 'chop': this.thud(0.17, 1900, 0.34); this.tone(180, 0.1, 'triangle', 0.16, 110); break;
      case 'punch': this.thud(0.1, 900, 0.22); break;
      case 'whiff': this.thud(0.12, 3400, 0.08, 'highpass'); break;
      case 'gather': this.tone(NOTES.e * 2, 0.09, 'triangle', 0.16); this.thud(0.1, 1400, 0.14); break;
      case 'pickup': this.tone(NOTES.g * 2, 0.07, 'square', 0.1); this.tone(NOTES.b * 2, 0.11, 'square', 0.08); break;
      case 'craft': [NOTES.c, NOTES.e, NOTES.g].forEach((f, i) => setTimeout(() => this.tone(f * 2, 0.14, 'triangle', 0.18), i * 62)); break;
      case 'build': this.thud(0.22, 700, 0.3); this.tone(140, 0.2, 'sine', 0.2, 90); break;
      case 'place-bad': this.tone(150, 0.14, 'sawtooth', 0.12, 90); break;
      case 'eat': this.thud(0.14, 600, 0.17); this.tone(NOTES.a, 0.1, 'sine', 0.1); break;
      case 'torch': this.thud(0.4, 2600, 0.2, 'bandpass'); this.tone(NOTES.f, 0.26, 'sine', 0.1, NOTES.c * 2); break;
      case 'hurt': this.tone(220, 0.22, 'sawtooth', 0.26, 90); this.thud(0.14, 500, 0.24); break;
      case 'kill': this.tone(NOTES.a * 2, 0.1, 'square', 0.14, NOTES.e * 2); this.thud(0.26, 1100, 0.2); break;
      case 'death': [NOTES.a, NOTES.f, NOTES.d, NOTES.c].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, 'sine', 0.2), i * 190)); break;
      case 'dawn': [NOTES.c, NOTES.e, NOTES.g, NOTES.c * 2].forEach((f, i) => setTimeout(() => this.tone(f * 1.5, 0.4, 'triangle', 0.14), i * 110)); break;
      case 'nightfall': this.tone(110, 0.9, 'sine', 0.2, 72); this.tone(164, 0.7, 'sine', 0.1, 110); break;
      case 'warn': this.tone(320, 0.16, 'square', 0.1, 220); break;
      case 'ui': this.tone(NOTES.e * 2, 0.045, 'square', 0.07); break;
      default: break;
    }
  }
}
