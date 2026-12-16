type AudioContextWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

export class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOne: OscillatorNode | null = null;
  private engineTwo: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private boostGain: GainNode | null = null;
  private muted = false;

  init(): void {
    if (this.context) {
      if (this.context.state === "suspended") void this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext ?? (window as AudioContextWindow).webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(this.context.destination);

    this.engineOne = this.context.createOscillator();
    this.engineTwo = this.context.createOscillator();
    this.engineOne.type = "sawtooth";
    this.engineTwo.type = "triangle";
    this.engineOne.frequency.value = 65;
    this.engineTwo.frequency.value = 130;
    const engineFilter = this.context.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 260;
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0;
    this.engineOne.connect(engineFilter);
    this.engineTwo.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOne.start();
    this.engineTwo.start();

    const length = this.context.sampleRate * 2;
    const noise = this.context.createBuffer(1, length, this.context.sampleRate);
    const channel = noise.getChannelData(0);
    for (let index = 0; index < length; index++) channel[index] = Math.random() * 2 - 1;
    const noiseSource = this.context.createBufferSource();
    noiseSource.buffer = noise;
    noiseSource.loop = true;
    const boostFilter = this.context.createBiquadFilter();
    boostFilter.type = "bandpass";
    boostFilter.frequency.value = 650;
    boostFilter.Q.value = 0.7;
    this.boostGain = this.context.createGain();
    this.boostGain.gain.value = 0;
    noiseSource.connect(boostFilter);
    boostFilter.connect(this.boostGain);
    this.boostGain.connect(this.master);
    noiseSource.start();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(value ? 0 : 0.42, this.context.currentTime, 0.03);
    }
  }

  updateContinuous(speed: number, boosting: boolean, active: boolean): void {
    if (!this.context || !this.engineOne || !this.engineTwo || !this.engineGain || !this.boostGain) return;
    const now = this.context.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.boostGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const level = Math.max(0, Math.min(1, speed));
    const frequency = 58 + level * 115 + (boosting ? 35 : 0);
    this.engineOne.frequency.setTargetAtTime(frequency, now, 0.05);
    this.engineTwo.frequency.setTargetAtTime(frequency * 1.98, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + level * 0.07, now, 0.06);
    this.boostGain.gain.setTargetAtTime(boosting ? 0.13 : 0, now, 0.04);
  }

  private tone(
    frequency: number,
    duration: number,
    wave: OscillatorType = "sine",
    volume = 0.18,
    endFrequency?: number,
  ): void {
    if (!this.context || !this.master || this.muted) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  playBallHit(intensity = 0.5): void {
    this.tone(125 + intensity * 100, 0.16, "triangle", 0.12 + intensity * 0.14, 48);
  }
  playPostHit(): void { this.tone(720, 0.24, "sine", 0.18, 190); }
  playJump(dodge: boolean): void {
    this.tone(dodge ? 190 : 270, dodge ? 0.24 : 0.14, "triangle", 0.14, dodge ? 680 : 440);
  }
  playSupersonic(): void { this.tone(520, 0.32, "sawtooth", 0.11, 1150); }
  playBoostPickup(big: boolean): void {
    this.tone(big ? 690 : 500, 0.25, "sine", 0.14, big ? 1250 : 850);
  }
  playCountdown(go: boolean): void {
    this.tone(go ? 880 : 440, go ? 0.34 : 0.14, "triangle", 0.19, go ? 1320 : 300);
  }
  playGoalExplosion(): void {
    this.tone(92, 0.75, "sawtooth", 0.3, 28);
    this.tone(410, 0.48, "triangle", 0.18, 70);
  }
  playDemo(): void {
    this.tone(72, 0.48, "sawtooth", 0.22, 25);
  }
}
