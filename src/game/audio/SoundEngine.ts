import { GameOptions, SimEvent } from '../types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private masterGain = 0.8;
  private musicGain = 0.8;
  private sfxGain = 0.8;
  private voiceGain = 0.8;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  public applyOptions(opts: GameOptions): void {
    this.masterGain = opts.masterVolume / 100;
    this.musicGain = opts.musicVolume / 100;
    this.sfxGain = opts.sfxVolume / 100;
    this.voiceGain = opts.voiceVolume / 100;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    if (val) this.stopBattleMusic();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) this.stopBattleMusic();
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.masterGain <= 0.01) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    baseVol: number,
    channel: 'sfx' | 'music' | 'voice' = 'sfx',
    delay = 0
  ): void {
    const chMult =
      channel === 'music'
        ? this.musicGain
        : channel === 'voice'
        ? this.voiceGain
        : this.sfxGain;
    const volume = baseVol * this.masterGain * chMult;
    if (volume <= 0.002) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public startBattleMusic(): void {
    if (this.bgmTimer !== null || this.muted) return;
    const bassNotes = [110, 110, 130.8, 146.8, 110, 110, 164.8, 146.8];
    const leadNotes = [440, 523.2, 659.2, 587.3, 523.2, 659.2, 784, 659.2];
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || this.masterGain <= 0.01 || this.musicGain <= 0.01) return;
      const b = bassNotes[this.bgmStep % bassNotes.length];
      this.playTone(b, b * 0.96, 0.14, 'triangle', 0.045, 'music');
      if (this.bgmStep % 2 === 0) {
        const l = leadNotes[(this.bgmStep / 2) % leadNotes.length];
        this.playTone(l, l, 0.10, 'square', 0.022, 'music');
      }
      this.bgmStep += 1;
    }, 185);
  }

  public stopBattleMusic(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public playUiSelect(): void {
    this.playTone(540, 810, 0.055, 'square', 0.06, 'sfx');
  }

  public playUiConfirm(): void {
    this.playTone(440, 880, 0.08, 'square', 0.075, 'sfx', 0);
    this.playTone(660, 1100, 0.11, 'triangle', 0.075, 'sfx', 0.05);
  }

  public playUiBack(): void {
    this.playTone(460, 260, 0.07, 'square', 0.06, 'sfx');
  }

  public playVoiceCue(cue: 'fight' | 'ko' | 'domain'): void {
    if (cue === 'fight') {
      this.playTone(520, 780, 0.09, 'sawtooth', 0.07, 'voice', 0);
      this.playTone(780, 1040, 0.12, 'triangle', 0.07, 'voice', 0.07);
    } else if (cue === 'domain') {
      this.playTone(220, 110, 0.25, 'sawtooth', 0.09, 'voice', 0);
      this.playTone(660, 330, 0.22, 'triangle', 0.08, 'voice', 0.05);
    } else {
      this.playTone(300, 90, 0.35, 'sawtooth', 0.10, 'voice', 0);
    }
  }

  public handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'hit':
          this.playTone(220, 75, 0.08, 'sawtooth', 0.12, 'sfx');
          break;
        case 'heavy_hit':
          this.playTone(150, 38, 0.16, 'sawtooth', 0.18, 'sfx');
          this.playTone(620, 110, 0.11, 'square', 0.10, 'sfx');
          break;
        case 'block':
          this.playTone(480, 280, 0.07, 'square', 0.10, 'sfx');
          break;
        case 'counter':
        case 'deflect':
          this.playTone(980, 1480, 0.14, 'triangle', 0.14, 'sfx');
          this.playTone(220, 70, 0.16, 'square', 0.12, 'sfx', 0.04);
          break;
        case 'dash':
          this.playTone(360, 140, 0.09, 'triangle', 0.06, 'sfx');
          break;
        case 'jump':
          this.playTone(260, 520, 0.08, 'square', 0.05, 'sfx');
          break;
        case 'cast':
          this.playTone(420, 740, 0.10, 'triangle', 0.08, 'sfx');
          break;
        case 'domain_start':
          this.playTone(110, 42, 0.45, 'sawtooth', 0.20, 'sfx', 0);
          this.playTone(880, 440, 0.35, 'triangle', 0.12, 'sfx', 0.06);
          this.playVoiceCue('domain');
          break;
        case 'ko':
          this.playTone(180, 36, 0.48, 'sawtooth', 0.22, 'sfx', 0);
          this.playVoiceCue('ko');
          break;
      }
    }
  }
}
