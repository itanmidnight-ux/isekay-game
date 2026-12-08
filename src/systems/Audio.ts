import type { TravelSurface } from './Locomotion';

// Fully procedural audio: generative adaptive music, layered ambience and synthesized SFX.
// Original offline soundscapes supplement the small procedural WebAudio graph.
export type Mood =
  | 'town' | 'field' | 'forest' | 'mountain' | 'desert'
  | 'snow' | 'dark' | 'battle' | 'menu' | 'celestial';

export type Soundscape = 'forest' | 'meadow' | 'mountain' | 'desert' | 'wetland' | 'cavern';
export type Surface = TravelSurface;
export type AmbientLayer = 'wind' | 'rain' | 'water' | 'birds' | 'town' | 'cave' | 'forge';
type ContinuousLayer = 'wind' | 'rain' | 'water' | 'town';

const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  penta: [0, 2, 4, 7, 9],
  japanese: [0, 1, 5, 7, 8],
};

interface MoodConfig {
  root: number;
  scale: string;
  bpm: number;
  pad: number;
  lead: number;
  drums: boolean;
}

const MOOD_CFG: Record<Mood, MoodConfig> = {
  menu:      { root: 57, scale: 'major',    bpm: 62,  pad: 0.50, lead: 0.22, drums: false },
  celestial: { root: 60, scale: 'major',    bpm: 52,  pad: 0.60, lead: 0.30, drums: false },
  town:      { root: 55, scale: 'dorian',   bpm: 84,  pad: 0.35, lead: 0.30, drums: false },
  field:     { root: 57, scale: 'major',    bpm: 92,  pad: 0.28, lead: 0.34, drums: false },
  forest:    { root: 53, scale: 'dorian',   bpm: 76,  pad: 0.42, lead: 0.26, drums: false },
  mountain:  { root: 50, scale: 'minor',    bpm: 70,  pad: 0.45, lead: 0.28, drums: false },
  desert:    { root: 52, scale: 'phrygian', bpm: 78,  pad: 0.33, lead: 0.32, drums: false },
  snow:      { root: 58, scale: 'minor',    bpm: 60,  pad: 0.55, lead: 0.24, drums: false },
  dark:      { root: 45, scale: 'japanese', bpm: 66,  pad: 0.50, lead: 0.20, drums: false },
  battle:    { root: 50, scale: 'minor',    bpm: 138, pad: 0.24, lead: 0.30, drums: true  },
};

export class AudioSystem {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicGain!: GainNode;
  sfxGain!: GainNode;

  private started = false;
  private soundscape?: Soundscape;
  private landscape?: { audio: HTMLAudioElement; gain: GainNode };

  private mood: Mood = 'field';
  private nextNote = 0;
  private step = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastFoot = 0;
  private noiseBuf: AudioBuffer | null = null;
  private volMusic = 0.55;
  private volSfx = 0.8;
  private intensity = 0;
  private targetIntensity = 0;

  private surface: Surface = 'grass';
  private indoor = false;
  private ambientGain!: GainNode;
  private musicPadGain!: GainNode;
  private musicLeadGain!: GainNode;
  private musicBassGain!: GainNode;
  private musicPercGain!: GainNode;
  private musicAirGain!: GainNode;
  private currentBeat = 60 / MOOD_CFG.field.bpm;

  private ambientSources: Partial<Record<ContinuousLayer, {
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    secondaryFilter?: BiquadFilterNode;
    gain: GainNode;
  }>> = {};
  private ambientOverrides: Partial<Record<AmbientLayer, boolean>> = {};
  private ambientLevels: Record<AmbientLayer, number> = {
    wind: 0, rain: 0, water: 0, birds: 0, town: 0, cave: 0, forge: 0,
  };
  private nextBird = 0;
  private nextCave = 0;
  private nextForge = 0;

  init() {
    if (this.ctx) return;
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      const c = new AC();
      this.ctx = c;

      // The final limiter and conservative master gain prevent clipping when
      // several sounds overlap. Every public sound uses a modest peak level.
      this.master = c.createGain();
      this.master.gain.value = 0.82;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 8;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -1;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.16;
      this.master.connect(comp);
      comp.connect(limiter);
      limiter.connect(c.destination);

      this.musicGain = c.createGain();
      this.musicGain.gain.value = this.volMusic;
      this.sfxGain = c.createGain();
      this.sfxGain.gain.value = this.volSfx;
      this.ambientGain = c.createGain();
      this.ambientGain.gain.value = 0.72;
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.ambientGain.connect(this.master);

      this.musicPadGain = c.createGain();
      this.musicLeadGain = c.createGain();
      this.musicBassGain = c.createGain();
      this.musicPercGain = c.createGain();
      this.musicAirGain = c.createGain();
      this.musicPadGain.connect(this.musicGain);
      this.musicLeadGain.connect(this.musicGain);
      this.musicBassGain.connect(this.musicGain);
      this.musicPercGain.connect(this.musicGain);
      this.musicAirGain.connect(this.musicGain);

      // One shared, loop-safe noise buffer is used by SFX and every ambience
      // layer, avoiding repeated large allocations on mobile.
      const len = Math.floor(c.sampleRate * 4);
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const fade = Math.min(Math.floor(c.sampleRate * 0.12), Math.floor(len / 8));
      for (let i = 0; i < fade; i++) {
        const x = i / Math.max(1, fade - 1);
        d[len - fade + i] = d[len - fade + i] * (1 - x) + d[0] * x;
      }

      this.started = true;
      this.applyAmbientMix(c.currentTime);
      this.scheduleLoop();
    } catch (e) {
      console.warn('audio unavailable', e);
    }
  }

  resume() {
    this.init();
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  setVolumes(music: number, sfx: number) {
    this.volMusic = Math.max(0, Math.min(1, music));
    this.volSfx = Math.max(0, Math.min(1, sfx));
    const now = this.ctx?.currentTime;
    if (this.musicGain) {
      if (now !== undefined) this.musicGain.gain.setTargetAtTime(this.volMusic, now, 0.05);
      else this.musicGain.gain.value = this.volMusic;
    }
    if (this.sfxGain) {
      if (now !== undefined) this.sfxGain.gain.setTargetAtTime(this.volSfx, now, 0.05);
      else this.sfxGain.gain.value = this.volSfx;
    }
  }

  setMood(mood: Mood) {
    if (this.mood === mood) return;
    this.mood = mood;
    this.step = 0;
    if (mood === 'battle') this.targetIntensity = 1;
    if (this.ctx) this.applyAmbientMix(this.ctx.currentTime);
  }

  setSoundscape(soundscape?: Soundscape) {
    if (!this.ctx || this.soundscape === soundscape) return;
    const previous = this.landscape;
    if (previous) {
      const now = this.ctx.currentTime;
      previous.gain.gain.cancelScheduledValues(now);
      previous.gain.gain.setTargetAtTime(0, now, 0.16);
      window.setTimeout(() => {
        previous.audio.pause();
        previous.audio.removeAttribute('src');
        previous.audio.load();
        previous.gain.disconnect();
      }, 650);
    }
    this.soundscape = soundscape;
    this.landscape = undefined;
    if (!soundscape) return;
    const audio = new Audio(`./world-detail/${soundscape}.ogg`);
    audio.loop = true;
    const source = this.ctx.createMediaElementSource(audio);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.ambientGain);
    this.landscape = { audio, gain };
    audio.play().then(() => {
      if (this.landscape?.audio !== audio || !this.ctx) return;
      gain.gain.setTargetAtTime(0.36, this.ctx.currentTime, 0.45);
    }).catch(() => {
      // A missing optional file should not be retried every game frame.
      if (this.landscape?.audio === audio) this.landscape = undefined;
      source.disconnect();
      gain.disconnect();
    });
  }

  setBattle(on: boolean) {
    this.targetIntensity = on ? 1 : 0;
  }

  /** Select the material used by footstep and landing sounds. */
  setSurface(surface: Surface) {
    this.surface = surface;
  }

  /** Indoors muffles exterior wind/rain and city noise. */
  setIndoor(indoor: boolean) {
    if (this.indoor === indoor) return;
    this.indoor = indoor;
    if (this.ctx) this.applyAmbientMix(this.ctx.currentTime);
  }

  /**
   * Enable or disable one ambience layer. `undefined` is never needed:
   * the mood chooses sensible defaults; a manual choice overrides that default.
   */
  setAmbience(layer: AmbientLayer, on: boolean) {
    // El motor consulta el entorno cada frame. No volver a programar decenas
    // de parámetros WebAudio si nada cambió: causaba cortes y carga extra.
    if (this.ambientOverrides[layer] === on) return;
    this.ambientOverrides[layer] = on;
    if (this.ctx) this.applyAmbientMix(this.ctx.currentTime);
  }

  setRain(on: boolean) {
    this.setAmbience('rain', on);
  }

  setForgeAmbient(on: boolean) {
    this.setAmbience('forge', on);
  }

  private midi(n: number) { return 440 * Math.pow(2, (n - 69) / 12); }

  private scheduleLoop() {
    if (this.timer) clearInterval(this.timer);
    // One scheduler handles music and sparse ambience events. No per-sound
    // intervals are created, which keeps background mode inexpensive.
    this.timer = setInterval(() => this.tick(), 220);
  }

  private tick() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const cfg = MOOD_CFG[this.mood];
    const now = c.currentTime;

    this.intensity += (this.targetIntensity - this.intensity) * 0.07;
    const targetBeat = 60 / cfg.bpm;
    this.currentBeat += (targetBeat - this.currentBeat) * 0.045;
    this.updateMusicMix(now);

    if (this.nextNote === 0) this.nextNote = now + 0.08;
    if (this.nextNote < now - 0.5) this.nextNote = now + 0.03;
    const lookahead = 0.32;
    let guard = 0;
    while (this.nextNote < now + lookahead && guard++ < 12) {
      this.playStep(this.nextNote, this.currentBeat, cfg);
      this.nextNote += this.currentBeat / 2;
      this.step++;
    }
    this.triggerAmbientEvents(now);
  }

  private updateMusicMix(now: number) {
    const cfg = MOOD_CFG[this.mood];
    const battle = this.intensity;
    this.musicPadGain.gain.setTargetAtTime(cfg.pad * (1 - battle * 0.28), now, 0.35);
    this.musicLeadGain.gain.setTargetAtTime(cfg.lead * (1 + battle * 0.25), now, 0.3);
    this.musicBassGain.gain.setTargetAtTime((0.12 + cfg.pad * 0.25) * (1 + battle * 0.8), now, 0.28);
    this.musicPercGain.gain.setTargetAtTime(
      cfg.drums ? 0.12 + battle * 0.2 : 0.025 + battle * 0.09,
      now,
      0.3,
    );
    this.musicAirGain.gain.setTargetAtTime(cfg.pad * (0.24 + battle * 0.08), now, 0.45);
  }

  private playStep(t: number, beat: number, cfg: MoodConfig) {
    const c = this.ctx!;
    const s = this.step;
    const scale = SCALES[cfg.scale];
    const deg = (n: number) => {
      const o = Math.floor(n / scale.length);
      return cfg.root + scale[((n % scale.length) + scale.length) % scale.length] + o * 12;
    };

    // Wide, slow chord bed. Detuning and the filter give it a soft string feel.
    if (s % 8 === 0) {
      const prog = [0, 5, 3, 4];
      const chordRoot = prog[Math.floor(s / 8) % prog.length];
      const notes = [deg(chordRoot), deg(chordRoot + 2), deg(chordRoot + 4), deg(chordRoot + 6)];
      for (const n of notes) this.pad(t, this.midi(n), beat * 4.1, 0.18);
      this.pad(t, this.midi(notes[0] - 12), beat * 4.2, 0.16);
    }

    // Varied arpeggio: contour, occasional octave lift and softer endings.
    if (s % 2 === 0 && cfg.lead > 0) {
      const pattern = [0, 4, 2, 5, 4, 2, 6, 3, 0, 5, 4, 6];
      let d = pattern[s % pattern.length];
      if (Math.random() < 0.20) d += 7;
      const variation = 0.72 + Math.random() * 0.25;
      this.pluck(t, this.midi(deg(d) + 12), beat * 0.82, 0.19 * variation, 'triangle', this.musicLeadGain);
    }

    // Pulsing bass follows the harmony and becomes more forceful in battle.
    if (s % 4 === 0) {
      this.pluck(t, this.midi(deg(0) - 12), beat * 1.55, 0.24, 'sine', this.musicBassGain);
    }

    // A bowed/wind layer fills the space between melody notes.
    if (s % 4 === 2) {
      const d = s % 8 === 2 ? 4 : 2;
      this.stringTone(t, this.midi(deg(d) + 12), beat * 2.4, 0.10, this.musicAirGain);
    }

    // Very soft rim tick in peaceful moods; the same bus swells for battle.
    if (s % 4 === 2) this.rim(t, 0.22);

    if (this.intensity > 0.24) {
      if (s % 2 === 0) this.kick(t);
      if (s % 4 === 2) this.snare(t);
      if (Math.random() < 0.42) this.hat(t);
    }

    if ((this.mood === 'town' || this.mood === 'celestial') && s % 16 === 0) {
      this.bell(t, this.midi(deg(2) + 12), 2.6, 0.12, this.musicLeadGain);
    }
  }

  private pad(t: number, f: number, dur: number, vol: number, dest?: GainNode) {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(650, t);
    filt.frequency.linearRampToValueAtTime(1250, t + dur * 0.55);
    filt.Q.value = 0.55;
    for (const det of [-7, 7]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f * Math.pow(2, det / 1200);
      o.connect(filt);
      o.start(t);
      o.stop(t + dur + 0.15);
    }
    filt.connect(g);
    g.connect(dest || this.musicPadGain);
  }

  private pluck(t: number, f: number, dur: number, vol: number, type: OscillatorType = 'triangle', dest?: GainNode) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest || this.musicLeadGain);
    o.start(t);
    o.stop(t + dur + 0.04);
  }

  private stringTone(t: number, f: number, dur: number, vol: number, dest: GainNode) {
    const c = this.ctx!;
    const g = c.createGain();
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1700;
    filt.Q.value = 0.7;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    for (const det of [-5, 5]) {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f * Math.pow(2, det / 1200);
      o.connect(filt);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 4.8;
    lfoGain.gain.value = 2.5;
    lfo.connect(lfoGain);
    lfoGain.connect(filt.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.1);

    filt.connect(g);
    g.connect(dest);
  }

  private bell(t: number, f: number, dur: number, vol: number, dest?: GainNode) {
    const c = this.ctx!;
    [1, 2.01, 3.03].forEach((m, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol / (i + 1), t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(dest || this.musicGain);
      o.start(t);
      o.stop(t + dur + 0.08);
    });
  }

  private kick(t: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(145, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    g.gain.setValueAtTime(0.34, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
    o.connect(g);
    g.connect(this.musicPercGain);
    o.start(t);
    o.stop(t + 0.3);
  }

  private snare(t: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1750;
    f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.17, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicPercGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.18);
  }

  private hat(t: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6500;
    const g = c.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicPercGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.07);
  }

  private rim(t: number, vol: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 4200;
    const g = c.createGain();
    g.gain.setValueAtTime(vol * 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicPercGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.06);
  }

  // ===================== SFX helpers =====================
  private noise(
    dur: number,
    filterFreq: number,
    gain: number,
    type: BiquadFilterType = 'bandpass',
    sweepTo?: number,
    start = 0,
    q = 1,
    dest?: GainNode,
  ) {
    const c = this.ctx;
    if (!c || !this.noiseBuf) return;
    const t = c.currentTime + start;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(Math.max(30, filterFreq), t);
    f.Q.value = q;
    if (sweepTo && sweepTo > 0) {
      f.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), t + dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.008, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.sfxGain);
    const offset = Math.random() * Math.max(0, this.noiseBuf.duration - dur - 0.03);
    src.start(t, offset, dur + 0.02);
    src.stop(t + dur + 0.03);
  }

  private tone(
    freq: number,
    dur: number,
    gain: number,
    type: OscillatorType = 'sine',
    slide?: number,
    start = 0,
    dest?: GainNode,
  ) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + start;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (slide && slide > 0) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest || this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private metalTone(freq: number, dur: number, gain: number, start = 0, dest?: GainNode) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + start;
    [1, 1.47, 2.13].forEach((m, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = freq * m;
      g.gain.setValueAtTime(gain / (1 + i * 1.5), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1 - i * 0.18));
      o.connect(g);
      g.connect(dest || this.sfxGain);
      o.start(t);
      o.stop(t + dur + 0.03);
    });
  }

  // ===================== SFX =====================
  swing(heavy = false) {
    this.noise(heavy ? 0.36 : 0.18, heavy ? 850 : 2600, heavy ? 0.22 : 0.16, 'bandpass', heavy ? 120 : 420, 0, 0.8);
    this.tone(heavy ? 155 : 430, heavy ? 0.18 : 0.12, heavy ? 0.10 : 0.055, 'triangle', heavy ? 68 : 145);
    if (heavy) this.tone(72, 0.24, 0.08, 'sine', 45);
  }

  hit(crit = false) {
    // Wet flesh/body impact: filtered transient plus a short pitched thud.
    this.noise(0.17, 780, 0.30, 'lowpass', 105, 0, 0.8);
    this.tone(118, 0.16, 0.20, 'sine', 48);
    this.tone(72, 0.20, 0.12, 'triangle', 38);
    if (crit) {
      this.noise(0.055, 3600, 0.15, 'highpass', undefined, 0, 0.7);
      this.tone(960, 0.10, 0.075, 'triangle', 360);
      this.noise(0.30, 760, 0.065, 'bandpass', 360, 0, 1.2);
    }
  }

  block() {
    this.noise(0.055, 2800, 0.17, 'highpass', undefined, 0, 0.7);
    this.metalTone(930, 0.32, 0.105);
    this.metalTone(1570, 0.22, 0.055, 0.012);
  }

  dodge() {
    this.noise(0.22, 1900, 0.13, 'bandpass', 420, 0, 0.7);
    this.tone(235, 0.18, 0.035, 'triangle', 130);
  }

  jump() {
    this.noise(0.09, 1300, 0.065, 'bandpass', 500, 0, 0.6);
    this.tone(220, 0.18, 0.08, 'sine', 390);
  }

  land() {
    this.noise(0.13, 430, 0.20, 'lowpass', 95, 0, 0.8);
    this.tone(68, 0.20, 0.15, 'sine', 40);
    if (this.surface === 'water') this.noise(0.25, 1500, 0.10, 'bandpass', 3600, 0, 0.6);
    if (this.surface === 'wood') this.metalTone(170, 0.11, 0.035);
    if (this.surface === 'snow') this.noise(0.16, 2600, 0.055, 'lowpass', 800, 0, 0.5);
  }

  footstep(water = false) {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    if (now - this.lastFoot < 0.11) return;
    this.lastFoot = now;
    const surface: Surface = water ? 'water' : this.surface;
    switch (surface) {
      case 'grass':
        this.noise(0.075, 1050, 0.055, 'bandpass', 520, 0, 0.45);
        break;
      case 'stone':
        this.noise(0.055, 2900, 0.075, 'highpass', undefined, 0, 0.5);
        this.tone(135, 0.055, 0.035, 'triangle', 85);
        break;
      case 'wood':
        this.noise(0.065, 620, 0.065, 'bandpass', 380, 0, 1.3);
        this.tone(145, 0.07, 0.04, 'triangle', 95);
        break;
      case 'water':
        this.noise(0.13, 1800, 0.10, 'bandpass', 3600, 0, 0.65);
        this.tone(260, 0.09, 0.025, 'sine', 470);
        break;
      case 'mud':
        this.noise(0.12, 580, 0.078, 'bandpass', 280, 0, 0.6);
        this.noise(0.19, 1160, 0.028, 'lowpass', 300, 0.035, 0.75);
        break;
      case 'snow':
        this.noise(0.11, 3300, 0.055, 'lowpass', 1100, 0, 0.45);
        break;
    }
  }

  coin() {
    this.tone(1180, 0.10, 0.095, 'triangle', 1740);
    this.tone(1650, 0.13, 0.075, 'triangle', 2050, 0.065);
    this.metalTone(2350, 0.16, 0.025, 0.06);
  }

  pickup() {
    this.tone(620, 0.12, 0.085, 'sine', 980);
    this.tone(980, 0.16, 0.055, 'triangle', 1320, 0.07);
  }

  levelup() {
    [0, 4, 7, 12, 16].forEach((n, i) => {
      this.tone(392 * Math.pow(2, n / 12), 0.55, 0.105, 'triangle', undefined, i * 0.09);
    });
    this.tone(784, 0.9, 0.055, 'sine', undefined, 0.48);
  }

  quest() {
    [0, 7, 12].forEach((n, i) => {
      this.tone(523.25 * Math.pow(2, n / 12), 0.62, 0.085, 'sine', undefined, i * 0.11);
    });
  }

  /** Brighter, conclusive fanfare used when a quest is completed. */
  questComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.72, 0.095, 'triangle', undefined, i * 0.13));
    this.tone(1318.5, 1.15, 0.085, 'sine', undefined, 0.55);
    this.tone(1046.5, 1.25, 0.055, 'triangle', undefined, 0.55);
    this.metalTone(2093, 0.8, 0.022, 0.56);
  }

  victory() {
    this.questComplete();
  }

  ui() {
    this.tone(820, 0.055, 0.035, 'sine', 1080);
  }

  uiOpen() {
    this.tone(520, 0.08, 0.035, 'sine', 880);
    this.tone(1040, 0.09, 0.025, 'triangle', undefined, 0.045);
  }

  uiClose() {
    this.tone(760, 0.08, 0.035, 'sine', 430);
  }

  uiConfirm() {
    this.tone(660, 0.09, 0.045, 'triangle', 880);
    this.tone(1320, 0.18, 0.035, 'sine', undefined, 0.07);
  }

  error() {
    this.tone(190, 0.15, 0.105, 'sawtooth', 125);
    this.tone(96, 0.18, 0.055, 'square', 82);
  }

  door() {
    this.noise(0.58, 240, 0.12, 'bandpass', 720, 0, 2.2);
    this.tone(105, 0.55, 0.045, 'sawtooth', 235);
    this.noise(0.09, 950, 0.10, 'lowpass', 180, 0.5, 0.9);
    this.tone(72, 0.20, 0.10, 'sine', 42, 0.52);
  }

  gateOpen() {
    this.noise(0.9, 260, 0.17, 'bandpass', 85, 0, 1.8);
    this.tone(76, 0.85, 0.10, 'sawtooth', 58);
    this.metalTone(470, 0.55, 0.055, 0.18);
    this.metalTone(760, 0.42, 0.035, 0.24);
  }

  heal() {
    [0, 5, 9, 12].forEach((n, i) => {
      this.tone(523.25 * Math.pow(2, n / 12), 0.75, 0.065, 'sine', undefined, i * 0.09);
    });
  }

  cast(element: string) {
    const e = element.toLowerCase();
    switch (e) {
      case 'fire':
        this.noise(0.38, 180, 0.15, 'lowpass', 1900, 0, 0.8);
        this.tone(120, 0.42, 0.11, 'sawtooth', 62);
        this.noise(0.12, 3200, 0.055, 'bandpass', 1200, 0.18, 1.4);
        break;
      case 'ice':
        this.tone(980, 0.62, 0.075, 'sine', 1480);
        this.tone(1560, 0.48, 0.05, 'triangle', 1180, 0.06);
        this.noise(0.30, 3200, 0.045, 'highpass', undefined, 0, 0.8);
        break;
      case 'lightning':
        this.noise(0.09, 3400, 0.16, 'highpass', undefined, 0, 0.55);
        this.tone(1450, 0.13, 0.085, 'square', 210);
        this.noise(0.32, 1200, 0.055, 'bandpass', 420, 0.07, 1.2);
        break;
      case 'water':
        this.noise(0.40, 480, 0.095, 'bandpass', 1700, 0, 0.8);
        this.tone(280, 0.35, 0.065, 'sine', 690);
        this.tone(690, 0.22, 0.04, 'sine', 420, 0.18);
        break;
      case 'earth':
        this.tone(64, 0.48, 0.15, 'sine', 38);
        this.noise(0.28, 420, 0.09, 'lowpass', 90, 0, 0.8);
        break;
      case 'wind':
        this.noise(0.48, 420, 0.105, 'bandpass', 1800, 0, 1.1);
        this.tone(520, 0.38, 0.035, 'sine', 940);
        break;
      case 'light':
        this.metalTone(1040, 0.85, 0.075);
        this.tone(1560, 0.70, 0.045, 'sine', 2080);
        break;
      case 'dark':
        this.tone(190, 0.62, 0.09, 'sawtooth', 45);
        this.noise(0.38, 420, 0.07, 'lowpass', 80, 0, 1.1);
        break;
      case 'space':
        this.tone(620, 0.70, 0.075, 'sine', 1240);
        this.tone(1240, 0.48, 0.045, 'triangle', 620, 0.12);
        break;
      case 'time':
        this.tone(700, 0.55, 0.07, 'triangle', 145);
        this.tone(350, 0.45, 0.04, 'sine', 780, 0.14);
        break;
      case 'gravity':
        this.tone(105, 0.65, 0.13, 'sine', 32);
        this.noise(0.3, 280, 0.075, 'lowpass', 55, 0, 0.8);
        break;
      case 'nature':
        this.tone(440, 0.42, 0.06, 'triangle', 660);
        this.tone(660, 0.35, 0.045, 'sine', 880, 0.08);
        break;
      case 'spirit':
        this.tone(880, 0.80, 0.065, 'sine', 1320);
        this.tone(1320, 0.55, 0.035, 'triangle', 660, 0.12);
        break;
      case 'physical':
        this.noise(0.20, 700, 0.11, 'bandpass', 240, 0, 0.8);
        this.tone(155, 0.22, 0.11, 'triangle', 58);
        break;
      default:
        this.noise(0.32, 520, 0.10, 'bandpass', 1500, 0, 1.1);
        this.tone(520, 0.36, 0.075, 'sine', 940);
        break;
    }
  }

  /** Element-specific impact, separate from the casting sound. */
  magicImpact(element: string) {
    const e = element.toLowerCase();
    this.noise(0.16, 620, 0.18, 'lowpass', 90, 0, 0.8);
    this.tone(92, 0.22, 0.14, 'sine', 42);
    if (e === 'fire') this.noise(0.34, 500, 0.12, 'lowpass', 2100, 0, 0.8);
    else if (e === 'ice') this.tone(1320, 0.38, 0.065, 'sine', 820);
    else if (e === 'lightning') {
      this.noise(0.10, 3200, 0.13, 'highpass', undefined, 0, 0.6);
      this.tone(760, 0.13, 0.06, 'square', 110);
    } else if (e === 'water') this.noise(0.30, 1700, 0.085, 'bandpass', 600, 0, 0.8);
    else if (e === 'earth') this.tone(52, 0.45, 0.12, 'sine', 30);
    else if (e === 'dark') this.tone(145, 0.42, 0.075, 'sawtooth', 42);
    else if (e === 'nature' || e === 'spirit' || e === 'light') this.metalTone(880, 0.42, 0.045);
  }

  bowShot() {
    this.noise(0.12, 2100, 0.105, 'highpass', 650, 0, 0.7);
    this.tone(185, 0.13, 0.09, 'triangle', 62);
    this.tone(310, 0.22, 0.035, 'sawtooth', 145, 0.025);
  }

  explode() {
    this.noise(0.85, 900, 0.38, 'lowpass', 48, 0, 0.7);
    this.tone(78, 0.72, 0.30, 'sine', 27);
    this.noise(0.09, 2400, 0.14, 'highpass', undefined, 0, 0.6);
  }

  bossRoar() {
    this.tone(68, 1.45, 0.24, 'sawtooth', 39);
    this.tone(103, 1.20, 0.13, 'sawtooth', 57, 0.035);
    this.noise(1.35, 360, 0.24, 'lowpass', 72, 0, 0.9);
    this.tone(46, 1.55, 0.15, 'sine', 31, 0.08);
  }

  hurt() {
    this.noise(0.12, 640, 0.16, 'lowpass', 130, 0, 0.8);
    this.tone(175, 0.17, 0.15, 'sawtooth', 88);
    this.tone(82, 0.22, 0.09, 'sine', 52);
  }

  death() {
    this.tone(170, 1.25, 0.19, 'sawtooth', 35);
    this.noise(0.72, 340, 0.07, 'lowpass', 55, 0.05, 0.8);
    this.tone(58, 1.4, 0.09, 'sine', 28, 0.18);
  }

  sneak() {
    this.noise(0.45, 950, 0.032, 'bandpass', 420, 0, 0.7);
  }

  forge() {
    this.noise(0.10, 1800, 0.17, 'bandpass', 700, 0, 1.1);
    this.tone(92, 0.17, 0.16, 'triangle', 48);
    this.metalTone(720, 0.72, 0.085);
    this.metalTone(1130, 0.58, 0.045, 0.012);
  }

  drink() {
    for (let i = 0; i < 3; i++) {
      this.noise(0.10, 430, 0.07, 'bandpass', 850, i * 0.16, 0.9);
      this.tone(190 + i * 18, 0.12, 0.035, 'sine', 105 + i * 15, i * 0.16);
    }
  }

  windGust() {
    this.noise(2.35, 260, 0.09, 'lowpass', 1150, 0, 0.65);
    this.noise(1.55, 1700, 0.035, 'bandpass', 480, 0.25, 0.8);
  }

  /** Starts the persistent rain bed. Use setRain(false) to stop it. */
  rainLoop() {
    this.setAmbience('rain', true);
  }

  thunder() {
    this.noise(0.20, 1700, 0.20, 'highpass', undefined, 0, 0.6);
    this.noise(2.7, 210, 0.33, 'lowpass', 34, 0.08, 0.75);
    this.tone(52, 2.2, 0.12, 'sine', 25, 0.1);
  }

  // ===================== Ambience =====================
  private ensureAmbientLoop(layer: ContinuousLayer) {
    const c = this.ctx;
    if (!c || !this.noiseBuf || this.ambientSources[layer]) return;
    const source = c.createBufferSource();
    source.buffer = this.noiseBuf;
    source.loop = true;
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    gain.gain.value = 0.0001;

    if (layer === 'wind') {
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      filter.Q.value = 0.45;
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 190;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (layer === 'rain') {
      filter.type = 'highpass';
      filter.frequency.value = 1650;
      filter.Q.value = 0.4;
      const low = c.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 7200;
      filter.connect(low);
      low.connect(gain);
      source.connect(filter);
      source.start();
      this.ambientSources[layer] = { source, filter, secondaryFilter: low, gain };
      return;
    } else if (layer === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 1250;
      filter.Q.value = 0.55;
    } else {
      // Low, slowly modulated band-passed noise suggests distant voices.
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.8;
      const voice = c.createGain();
      voice.gain.value = 0.46;
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.frequency.value = 4.6;
      lfoGain.gain.value = 0.34;
      lfo.connect(lfoGain);
      lfoGain.connect(voice.gain);
      lfo.start();
      source.connect(filter);
      filter.connect(voice);
      voice.connect(gain);
      source.start();
      this.ambientSources[layer] = { source, filter, gain };
      return;
    }

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambientGain);
    source.start();
    this.ambientSources[layer] = { source, filter, gain };
  }

  private applyAmbientMix(now: number) {
    const auto: Record<AmbientLayer, number> = {
      wind: 0,
      rain: 0,
      water: 0,
      birds: 0,
      town: 0,
      cave: 0,
      forge: 0,
    };
    switch (this.mood) {
      case 'town':
        auto.wind = 0.07; auto.town = 0.105; auto.forge = 0.065; auto.birds = 0.018;
        break;
      case 'field':
        auto.wind = 0.115; auto.birds = 0.045;
        break;
      case 'forest':
        auto.wind = 0.055; auto.birds = 0.14;
        break;
      case 'mountain':
        auto.wind = 0.205;
        break;
      case 'desert':
        auto.wind = 0.135;
        break;
      case 'snow':
        auto.wind = 0.09;
        break;
      case 'dark':
        auto.wind = 0.025; auto.cave = 0.18; auto.water = 0.035;
        break;
      case 'battle':
        auto.wind = 0.045;
        break;
      case 'celestial':
        auto.wind = 0.055;
        break;
      case 'menu':
        break;
    }

    const manualBase: Record<AmbientLayer, number> = {
      wind: 0.10, rain: 0.09, water: 0.07, birds: 0.12, town: 0.09, cave: 0.16, forge: 0.07,
    };
    (Object.keys(auto) as AmbientLayer[]).forEach((layer) => {
      const override = this.ambientOverrides[layer];
      let level = override === undefined ? auto[layer] : (override ? manualBase[layer] : 0);
      if (this.indoor && (layer === 'wind' || layer === 'rain' || layer === 'town')) level *= 0.25;
      if (this.indoor && layer === 'birds') level *= 0.65;
      this.ambientLevels[layer] = level;
    });

    (Object.keys(this.ambientSources) as ContinuousLayer[]).forEach((layer) => {
      const node = this.ambientSources[layer];
      if (node) {
        node.gain.gain.setTargetAtTime(this.ambientLevels[layer], now, 0.8);
        if (layer === 'rain') {
          // Roofs leave rain audible outside, but remove its sharp splash hiss.
          node.filter.frequency.setTargetAtTime(this.indoor ? 520 : 1650, now, 0.45);
          node.secondaryFilter?.frequency.setTargetAtTime(this.indoor ? 1900 : 7200, now, 0.45);
        }
      }
    });
    (['wind', 'rain', 'water', 'town'] as ContinuousLayer[]).forEach((layer) => {
      if (this.ambientLevels[layer] > 0.001) {
        this.ensureAmbientLoop(layer);
        const node = this.ambientSources[layer];
        if (node) {
          node.gain.gain.setTargetAtTime(this.ambientLevels[layer], now, 0.8);
          if (layer === 'rain') {
            node.filter.frequency.setTargetAtTime(this.indoor ? 520 : 1650, now, 0.45);
            node.secondaryFilter?.frequency.setTargetAtTime(this.indoor ? 1900 : 7200, now, 0.45);
          }
        }
      }
    });
  }

  private triggerAmbientEvents(now: number) {
    if (this.ambientLevels.birds > 0.001 && now >= this.nextBird) {
      this.playBird(now);
      this.nextBird = now + 2.2 + Math.random() * 4.8;
    }
    if (this.ambientLevels.cave > 0.001 && now >= this.nextCave) {
      this.playDrip(now);
      this.nextCave = now + 0.9 + Math.random() * 2.8;
    }
    if (this.ambientLevels.forge > 0.001 && now >= this.nextForge) {
      this.playForgeHammer(now);
      this.nextForge = now + 1.5 + Math.random() * 2.2;
    }
  }

  private playBird(_now: number) {
    const base = 1500 + Math.random() * 900;
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const delay = i * (0.11 + Math.random() * 0.06);
      const f = base * (0.92 + Math.random() * 0.16);
      this.tone(f, 0.075, 0.035 * this.ambientLevels.birds + 0.006, 'sine', f * 1.35, delay, this.ambientGain);
    }
    // Reeds rustle close to the bird call.
    this.noise(0.18, 1900, 0.018 * this.ambientLevels.birds + 0.002, 'bandpass', 800, 0, 0.7, this.ambientGain);
  }

  private playDrip(_now: number) {
    const f = 1050 + Math.random() * 850;
    this.tone(f, 0.16, 0.07 * this.ambientLevels.cave + 0.008, 'sine', f * 0.42, 0, this.ambientGain);
    this.tone(f * 1.72, 0.09, 0.025 * this.ambientLevels.cave + 0.003, 'sine', f * 0.8, 0.012, this.ambientGain);
  }

  private playForgeHammer(_now: number) {
    this.noise(0.09, 1700, 0.11 * this.ambientLevels.forge + 0.008, 'bandpass', 650, 0, 1.1, this.ambientGain);
    this.tone(88, 0.15, 0.10 * this.ambientLevels.forge + 0.007, 'triangle', 46, 0, this.ambientGain);
    this.metalTone(650, 0.58, 0.045 * this.ambientLevels.forge + 0.003, 0, this.ambientGain);
  }
}
