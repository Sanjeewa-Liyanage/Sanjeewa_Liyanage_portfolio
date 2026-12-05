// Synthesized soundscape for the Cyber Metropolis: no audio files, everything is built with Web Audio.
//
// - Ambience: no background bed, just hover cars whooshing past every few seconds
//   (panned across the stereo field with a doppler pitch drop).
// - Effects: select, focus whoosh, train arrival chime, courier scan, clock-tower bell.
// - Clock: while the clock tower is focused, a soft tick-tock on each real second.
//
// Browsers only allow audio after a user gesture, so the engine starts muted and the page turns it
// on from a click. The user's choice is remembered in localStorage.

export type CitySfx = 'select' | 'focus' | 'arrive' | 'scan' | 'clock';

const STORAGE_KEY = 'cyber-city-sound';
const MASTER_VOLUME = 0.88;
const AMBIENT_VOLUME = 0.3;
const SFX_VOLUME = 0.5;
/** Level of the train's run (rumble, motor and wheel clacks) within the effects bus. */
const TRAIN_VOLUME = 0.9;

type AudioContextCtor = typeof AudioContext;

class CitySoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private carTimer: number | undefined;
  private tickTimer: number | undefined;
  private clockTicking = false;
  private tickCount = 0;
  private enabled = false;
  private active = true;
  private listeners = new Set<(enabled: boolean) => void>();

  get isEnabled() {
    return this.enabled;
  }

  /** The visitor's saved preference (default: off). */
  storedPreference() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'on';
    } catch {
      return false;
    }
  }

  subscribe(listener: (enabled: boolean) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Must be called from a user gesture (click / key press) the first time. */
  async enable() {
    if (!this.ensureContext()) return;
    this.enabled = true;
    this.persist();
    this.emit();
    await this.applyState();
  }

  async disable() {
    this.enabled = false;
    this.persist();
    this.emit();
    await this.applyState();
  }

  toggle() {
    return this.enabled ? this.disable() : this.enable();
  }

  /** Pause everything while the city is off screen or the tab is hidden. */
  setActive(active: boolean) {
    if (this.active === active) return;
    this.active = active;
    void this.applyState();
  }

  play(effect: CitySfx) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.enabled || !this.active || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    switch (effect) {
      case 'select': return this.playSelect(t);
      case 'focus': return this.playFocus(t);
      case 'arrive': return this.playArrive(t);
      case 'scan': return this.playScan(t);
      case 'clock': return this.playClockBell(t);
    }
  }

  /** Transit train leaving a station; `seconds` is how long it runs before the next stop. */
  playTrainRun(seconds: number) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.enabled || !this.active || ctx.state !== 'running') return;
    this.playTrain(ctx.currentTime + 0.02, Math.max(1.5, Math.min(seconds, 12)));
  }

  /** Tick-tock on every real second while the clock tower is focused. */
  setClockTicking(on: boolean) {
    if (this.clockTicking === on) return;
    this.clockTicking = on;
    this.updateTicking();
  }

  // ------------------------------------------------------------------
  // Setup and state
  // ------------------------------------------------------------------

  private ensureContext() {
    if (this.ctx) return true;
    const Ctor: AudioContextCtor | undefined =
      typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
    if (!Ctor) return false;

    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0;
    // Gentle compression keeps overlapping effects from clipping.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 6;
    master.connect(limiter).connect(ctx.destination);

    const ambientBus = ctx.createGain();
    ambientBus.gain.value = AMBIENT_VOLUME;
    ambientBus.connect(master);
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_VOLUME;
    sfxBus.connect(master);

    // Two seconds of white noise, reused for car whooshes, clock ticks and the focus sweep.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.ctx = ctx;
    this.master = master;
    this.ambientBus = ambientBus;
    this.sfxBus = sfxBus;
    this.noiseBuffer = noise;
    return true;
  }

  private async applyState() {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const audible = this.enabled && this.active;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);

    if (audible) {
      if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
      master.gain.linearRampToValueAtTime(MASTER_VOLUME, ctx.currentTime + 1.5);
      this.scheduleCar();
      this.updateTicking();
    } else {
      master.gain.linearRampToValueAtTime(0, now + 0.4);
      window.clearTimeout(this.carTimer);
      this.carTimer = undefined;
      this.updateTicking();
      window.setTimeout(() => {
        if (!(this.enabled && this.active) && ctx.state === 'running') void ctx.suspend();
      }, 500);
    }
  }

  private persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, this.enabled ? 'on' : 'off');
    } catch {
      // Storage can be unavailable (private mode); the toggle still works for this visit.
    }
  }

  private emit() {
    this.listeners.forEach((listener) => listener(this.enabled));
  }

  private noiseSource() {
    const source = this.ctx!.createBufferSource();
    source.buffer = this.noiseBuffer;
    return source;
  }

  // ------------------------------------------------------------------
  // Ambience
  // ------------------------------------------------------------------

  /** A hover car passes every few seconds; now and then two in a row. */
  private scheduleCar() {
    if (this.carTimer !== undefined) return;
    const next = () => {
      this.carTimer = window.setTimeout(() => {
        this.carTimer = undefined;
        if (!this.enabled || !this.active) return;
        const t = this.ctx!.currentTime + 0.02;
        this.playCarPass(t);
        if (Math.random() < 0.25) this.playCarPass(t + 0.6 + Math.random() * 0.6);
        next();
      }, 3000 + Math.random() * 5000);
    };
    next();
  }

  /** One hover car flying past: an air whoosh plus an electric motor whine with a doppler drop. */
  private playCarPass(t: number) {
    const ctx = this.ctx!;
    const duration = 2 + Math.random() * 1.5;
    const mid = t + duration / 2;
    const end = t + duration;
    const direction = Math.random() < 0.5 ? -1 : 1;
    const loudness = 0.55 + Math.random() * 0.45; // nearer or farther cars

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(-0.9 * direction, t);
    panner.pan.linearRampToValueAtTime(0.9 * direction, end);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(loudness, mid);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    panner.connect(out).connect(this.ambientBus!);

    // Air whoosh
    const noise = this.noiseSource();
    noise.loop = true;
    const air = ctx.createBiquadFilter();
    air.type = 'bandpass';
    air.Q.value = 1.1;
    air.frequency.setValueAtTime(450, t);
    air.frequency.exponentialRampToValueAtTime(1500, mid);
    air.frequency.exponentialRampToValueAtTime(380, end);
    const airGain = ctx.createGain();
    airGain.gain.value = 0.32;
    noise.connect(air).connect(airGain).connect(panner);
    noise.start(t);
    noise.stop(end + 0.05);

    // Electric motor whine: pitch higher on approach, drops as it passes (doppler).
    const base = 160 + Math.random() * 120;
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(base * 1.15, t);
    motor.frequency.setValueAtTime(base * 1.15, mid - 0.15);
    motor.frequency.exponentialRampToValueAtTime(base * 0.85, mid + 0.25);
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 900;
    const motorGain = ctx.createGain();
    motorGain.gain.value = 0.035;
    motor.connect(motorFilter).connect(motorGain).connect(panner);
    motor.start(t);
    motor.stop(end + 0.05);
  }

  /** Start or stop the clock tick loop to match focus + audibility, aligned to real seconds. */
  private updateTicking() {
    const shouldTick = this.clockTicking && this.enabled && this.active && this.ctx !== null;
    if (!shouldTick) {
      window.clearTimeout(this.tickTimer);
      this.tickTimer = undefined;
      return;
    }
    if (this.tickTimer !== undefined) return;
    const loop = () => {
      this.tickTimer = window.setTimeout(() => {
        this.tickTimer = undefined;
        if (!(this.clockTicking && this.enabled && this.active)) return;
        this.playTick(this.tickCount++ % 2 === 0);
        loop();
      }, 1000 - (Date.now() % 1000));
    };
    loop();
  }

  private playTick(isTick: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    // Mechanical click: a very short high-passed noise burst...
    const click = this.noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isTick ? 3200 : 2300;
    filter.Q.value = 4;
    const env = this.envelope(t, 0.5, 0.001, 0.035);
    click.connect(filter).connect(env).connect(this.sfxBus!);
    click.start(t);
    click.stop(t + 0.06);
    // ...with a little woody resonance under it.
    this.tone(t, isTick ? 1450 : 1100, 'sine', 0.05, 0.05);
  }

  // ------------------------------------------------------------------
  // Effects
  // ------------------------------------------------------------------

  /** Gain node shaped as attack → exponential release. */
  private envelope(start: number, peak: number, attack: number, release: number) {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + release);
    return gain;
  }

  private tone(start: number, freq: number, type: OscillatorType, peak: number, release: number, glideTo?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + release);
    const env = this.envelope(start, peak, 0.008, release);
    osc.connect(env).connect(this.sfxBus!);
    osc.start(start);
    osc.stop(start + release + 0.05);
  }

  /** Two quick rising square blips: a terminal "confirm". */
  private playSelect(t: number) {
    this.tone(t, 880, 'square', 0.08, 0.08);
    this.tone(t + 0.07, 1318.5, 'square', 0.07, 0.12);
  }

  /** Camera fly-to: a band-passed noise sweep with a soft low tone under it. */
  private playFocus(t: number) {
    const ctx = this.ctx!;
    const noise = this.noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.45);
    filter.frequency.exponentialRampToValueAtTime(600, t + 0.9);
    const env = this.envelope(t, 0.35, 0.25, 0.65);
    noise.connect(filter).connect(env).connect(this.sfxBus!);
    noise.start(t);
    noise.stop(t + 1);
    this.tone(t, 110, 'sine', 0.12, 0.8, 165);
  }

  /** Train run: track rumble, an electric motor that spins up and eases off, and wheel clacks. */
  private playTrain(t: number, duration: number) {
    const ctx = this.ctx!;
    const end = t + duration;
    const fadeIn = Math.min(0.7, duration * 0.3);
    const fadeOut = Math.min(0.9, duration * 0.35);

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(TRAIN_VOLUME, t + fadeIn);
    out.gain.setValueAtTime(TRAIN_VOLUME, end - fadeOut);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    out.connect(this.sfxBus!);

    // Track rumble
    const rumble = this.noiseSource();
    rumble.loop = true;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 260;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.16;
    rumble.connect(rumbleFilter).connect(rumbleGain).connect(out);
    rumble.start(t);
    rumble.stop(end + 0.05);

    // Electric motor: pitch rises as it accelerates, settles, then drops as it brakes.
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(70, t);
    motor.frequency.exponentialRampToValueAtTime(150, t + duration * 0.4);
    motor.frequency.setValueAtTime(150, end - fadeOut);
    motor.frequency.exponentialRampToValueAtTime(85, end);
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 600;
    const motorGain = ctx.createGain();
    motorGain.gain.value = 0.035;
    motor.connect(motorFilter).connect(motorGain).connect(out);
    motor.start(t);
    motor.stop(end + 0.05);

    // Wheel clacks over rail joints: "clack-clack" pairs, closer together at speed.
    let time = t + 0.35;
    while (time < end - 0.3) {
      for (const offset of [0, 0.1]) {
        const click = this.noiseSource();
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1600;
        filter.Q.value = 3;
        const env = this.envelope(time + offset, 0.12, 0.002, 0.05);
        click.connect(filter).connect(env).connect(out);
        click.start(time + offset);
        click.stop(time + offset + 0.08);
      }
      const progress = (time - t) / duration;
      time += progress < 0.4 ? 0.7 - progress * 0.6 : progress > 0.7 ? 0.45 + (progress - 0.7) * 1.2 : 0.46;
    }
  }

  /** Transit train pulls into a station: a soft two-note chime. */
  private playArrive(t: number) {
    this.tone(t, 659.25, 'triangle', 0.12, 0.9);
    this.tone(t + 0.22, 987.77, 'triangle', 0.1, 1.1);
  }

  /** Courier robot scan: a rising sine sweep with a light tremolo. */
  private playScan(t: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(1400, t + 0.6);
    const tremolo = ctx.createOscillator();
    tremolo.frequency.value = 22;
    const tremoloDepth = ctx.createGain();
    tremoloDepth.gain.value = 0.03;
    const env = this.envelope(t, 0.06, 0.05, 0.6);
    tremolo.connect(tremoloDepth).connect(env.gain);
    osc.connect(env).connect(this.sfxBus!);
    osc.start(t);
    tremolo.start(t);
    osc.stop(t + 0.7);
    tremolo.stop(t + 0.7);
    this.tone(t + 0.62, 1760, 'sine', 0.05, 0.15);
  }

  /** Clock-tower bell: two tolls built from inharmonic partials, like a real bell. */
  private playClockBell(t: number) {
    const partials: [number, number][] = [[0.5, 0.35], [1, 1], [2.0, 0.45], [2.76, 0.3], [5.4, 0.12], [8.93, 0.05]];
    const toll = (start: number, fundamental: number) => {
      for (const [ratio, level] of partials) {
        const release = 3.2 / Math.sqrt(ratio); // higher partials die away faster
        this.tone(start, fundamental * ratio, 'sine', 0.1 * level, release);
      }
    };
    toll(t, 659.25); // E5
    toll(t + 0.75, 523.25); // C5
  }
}

/** One shared engine for the page. */
export const citySound = new CitySoundEngine();
