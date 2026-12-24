import type { Sound } from '../../entities/shift';
type Cue = Exclude<Sound, 'step'>;

// One filtered noise loop for rain, reused in short envelopes for footsteps.
class Ambience {
  private ctx = new AudioContext();
  private noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 5, this.ctx.sampleRate);
  private rain = this.ctx.createBiquadFilter();
  private hum = this.ctx.createGain();
  private liftGain = this.ctx.createGain();
  private moving = false;
  constructor() {
    const sample = this.noise.getChannelData(0);
    for (let i = 0; i < sample.length; i++) {
      sample[i] = 2 * Math.random() - 1;
    }
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = this.noise;
    source.loop = true;
    gain.gain.value = 0.066;
    this.rain.frequency.value = 1850;
    this.rain.type = 'lowpass';
    source.connect(this.rain).connect(gain).connect(this.ctx.destination);
    source.start();
    const rumble = this.ctx.createBiquadFilter();
    rumble.type = 'lowpass';
    rumble.frequency.value = 295;
    rumble.Q.value = 4;
    source.connect(rumble).connect(this.liftGain);
    const gear = this.ctx.createOscillator(),
      tremolo = this.ctx.createOscillator(),
      depth = this.ctx.createGain();
    gear.type = 'triangle';
    gear.frequency.value = 96;
    tremolo.frequency.value = 6;
    depth.gain.value = 5;
    tremolo.connect(depth).connect(gear.frequency);
    gear.connect(this.liftGain);
    this.liftGain.gain.value = 0;
    this.liftGain.connect(this.ctx.destination);
    gear.start();
    tremolo.start();
    for (const f of [73, 74.3, 146]) {
      const motor = this.ctx.createOscillator();
      motor.frequency.value = f;
      motor.connect(this.hum);
      motor.start();
    }
    this.hum.gain.value = 0.005;
    this.hum.connect(this.ctx.destination);
  }
  motor(on: boolean) {
    if (this.moving === on) return;
    this.moving = on;
    this.liftGain.gain.setTargetAtTime(on ? 0.104 : 0, this.ctx.currentTime, on ? 0.25 : 0.075);
  }
  async set(active: boolean) {
    if (active) {
      await this.ctx.resume();
    } else {
      await this.ctx.suspend();
    }
  }
  cue(event: Cue, beat = 0) {
    if (this.ctx.state !== 'running') {
      return;
    }
    if (event === 'scrape') {
      const source = this.ctx.createBufferSource(),
        gain = this.ctx.createGain(),
        filter = this.ctx.createBiquadFilter();
      const t = this.ctx.currentTime;
      source.buffer = this.noise;
      filter.type = 'bandpass';
      filter.Q.value = 3;
      filter.frequency.setValueAtTime(560, t);
      filter.frequency.exponentialRampToValueAtTime(1840, t + 0.45);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.17, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      source.connect(filter).connect(gain).connect(this.ctx.destination);
      source.start(t, 0, 0.6);
      return;
    }
    if (event === 'cart' || event === 'impact') {
      // Wheel clicks followed by the metal stop ringing out.
      for (const [delay, hz, volume, length] of event === 'impact'
        ? [
            [0, 82, 0.23, 0.42],
            [0, 362, 0.1, 0.37],
            [0, 1255, 0.05, 0.47],
            [0.12, 178, 0.07, 0.22],
          ]
        : [
            [0, 115, 0.052, 0.08],
            [0.13, 144, 0.045, 0.07],
            [0.26, 107, 0.065, 0.08],
            [0.36, 92, 0.13, 0.32],
            [0.36, 477, 0.062, 0.27],
            [0.36, 1137, 0.036, 0.38],
          ]) {
        const at = this.ctx.currentTime + delay;
        const tone = this.ctx.createOscillator(),
          gain = this.ctx.createGain();
        tone.type = 'triangle';
        tone.frequency.value = hz;
        gain.gain.setValueAtTime(volume, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + length);
        tone.connect(gain).connect(this.ctx.destination);
        tone.start(at);
        tone.stop(at + length);
      }
      return;
    }
    if (event === 'shot') {
      const t = this.ctx.currentTime;
      const burst = this.ctx.createBufferSource(),
        gain = this.ctx.createGain(),
        filter = this.ctx.createBiquadFilter();
      burst.buffer = this.noise;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(6400, t);
      filter.frequency.exponentialRampToValueAtTime(230, t + 0.16);
      gain.gain.setValueAtTime(0.52, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
      burst.connect(filter).connect(gain).connect(this.ctx.destination);
      burst.start(t, 0, 0.24);
      return;
    }
    if (event === 'vent') {
      const source = this.ctx.createBufferSource(),
        gain = this.ctx.createGain(),
        filter = this.ctx.createBiquadFilter();
      source.buffer = this.noise;
      filter.type = 'bandpass';
      filter.frequency.value = 3100;
      const t = this.ctx.currentTime;
      gain.gain.value = 0.001;
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
      source.connect(filter).connect(gain).connect(this.ctx.destination);
      source.start(t, 0, 3.55);
      return;
    }
    const notes = {
      radio: [
        392, 494, 587, 740, 587, 494, 440, 392, 330, 294, 392, 494, 587, 740, 659, 587, 494, 440, 392, 330,
        392, 294, 392, 494,
      ],
      dispatch: [1320, 880],
      coin: [1730, 2630, 2200],
      alarm: [440, 330],
      siren: [660, 495, 660, 495],
      power: [180, 90],
      terminal: [740, 1109],
      countdown: [880],
    }[event];
    const phrase = event === 'radio' ? [notes[beat % notes.length]] : notes;
    phrase.forEach((f, i) => {
      const tone = this.ctx.createOscillator(),
        gain = this.ctx.createGain();
      const at = this.ctx.currentTime + i * (event === 'coin' ? 0.067 : 0.18);
      tone.frequency.value = f;
      tone.type = event === 'alarm' || event === 'siren' ? 'triangle' : 'sine';
      tone.connect(gain).connect(this.ctx.destination);
      gain.gain.setValueAtTime(0.001, at);
      gain.gain.exponentialRampToValueAtTime(
        event === 'radio' || event === 'dispatch' || event === 'terminal' || event === 'countdown'
          ? 0.04
          : event === 'coin'
          ? 0.062
          : 0.15,
        at + 0.008,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      tone.start(at);
      tone.stop(at + 0.37);
    });
  }
  step(metal: boolean, quiet: boolean) {
    if (this.ctx.state !== 'running') {
      return;
    }
    const time = this.ctx.currentTime;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      filter = this.ctx.createBiquadFilter();
    source.buffer = this.noise;
    filter.type = 'lowpass';
    filter.frequency.value = metal ? 1900 : 670;
    filter.Q.value = metal ? 5 : 1;
    source.connect(filter).connect(gain).connect(this.ctx.destination);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.exponentialRampToValueAtTime(quiet ? 0.045 : 0.28, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + (metal ? 0.21 : 0.14));
    source.start(time, Math.random() * 4, 0.24);
  }
  close() {
    return this.ctx.close();
  }
}

export function createSound(signal: AbortSignal) {
  let ambience: Ambience | undefined;
  let enabled = false;
  document.addEventListener('visibilitychange', () => {
    if (enabled) void ambience?.set(!document.hidden);
  }, { signal });
  signal.addEventListener('abort', () => {
    enabled = false;
    void ambience?.close();
    ambience = undefined;
  }, { once: true });

  return {
    async toggle() {
      if (signal.aborted) return false;
      ambience ??= new Ambience();
      const next = !enabled;
      await ambience.set(next);
      enabled = next && !signal.aborted;
      return enabled;
    },
    step(metal: boolean, quiet: boolean) { ambience?.step(metal, quiet); },
    cue(event: Cue) { ambience?.cue(event); },
    motor(on: boolean) { ambience?.motor(on); },
  };
}

export type SessionSound = ReturnType<typeof createSound>;
