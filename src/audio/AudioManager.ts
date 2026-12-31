import { MenuMusic } from './MenuMusic';
import { preloadLaunchSoundtrack } from './LaunchVoice';
import { CONFIG } from '../config';

type AudioPosition = { x: number; y: number; z: number };
type AudioListenerState = { position: AudioPosition; forward: AudioPosition; up: AudioPosition; boosting: boolean };
type AudioSessionLike = { type?: string; state?: string };
export type AudioPreferences = { master: number; music: number; sfx: number; muted: boolean };

const AUDIO_STORAGE_KEY = 'veu-audio-settings';
const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = { master: 0.7, music: 0.4, sfx: 0.75, muted: false };

function clampVolume(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

export function getAudioPreferences(): AudioPreferences {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_AUDIO_PREFERENCES };
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY); if (!raw) return { ...DEFAULT_AUDIO_PREFERENCES };
    const stored = JSON.parse(raw) as Partial<AudioPreferences>;
    return {
      master: clampVolume(stored.master, DEFAULT_AUDIO_PREFERENCES.master),
      music: clampVolume(stored.music, DEFAULT_AUDIO_PREFERENCES.music),
      sfx: clampVolume(stored.sfx, DEFAULT_AUDIO_PREFERENCES.sfx),
      muted: typeof stored.muted === 'boolean' ? stored.muted : DEFAULT_AUDIO_PREFERENCES.muted,
    };
  } catch { return { ...DEFAULT_AUDIO_PREFERENCES }; }
}

function saveAudioPreferences(preferences: AudioPreferences) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({ version: 1, ...preferences }));
  } catch { /* Storage can be unavailable in privacy mode. */ }
}

export class AudioManager {
  private readonly menuMusic = new MenuMusic();
  private context?: AudioContext;
  private resumePromise?: Promise<void>;
  private master?: GainNode;
  private compressor?: DynamicsCompressorNode;
  private sfx?: GainNode;
  private music?: GainNode;
  private launchMusic?: GainNode;
  private noiseBuffer?: AudioBuffer;
  private engine?: OscillatorNode;
  private engineGain?: GainNode;
  private ambient?: OscillatorNode;
  private ambientGain?: GainNode;
  private beat = 0;
  private beatTimer = 0;
  private radarTimer = 0;
  private musicDuck = 1;
  private musicDuckHold = 0;
  private appliedMusicGain = 0;
  private volume = getAudioPreferences();
  private muted = this.volume.muted;
  private activationAttempts = 0;
  private lastActivation = 'never';
  private lastAudioError = 'none';
  private contextNeedsRecovery = false;
  private contextStalledFor = 0;
  private lastContextTime = 0;
  private mediaUnlock?: HTMLAudioElement;
  private launchVoiceSource?: AudioBufferSourceNode;
  private launchVoiceGain?: GainNode;
  private launchVoiceGeneration = 0;
  private launchVoiceLoad?: { context: AudioContext; url: string; promise: Promise<AudioBuffer> };
  private launchSoundtrackSource?: AudioBufferSourceNode;
  private launchSoundtrackGain?: GainNode;
  private launchSoundtrackGeneration = 0;
  private launchSoundtrackLoad?: { context: AudioContext; url: string; promise: Promise<AudioBuffer> };
  private menuMusicUrl?: string;
  private menuAudioRequestedAt = 0;
  private menuAudioContextRunningAt = 0;
  private menuAudioSourceStartedAt = 0;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.contextNeedsRecovery = true;
      });
    }
  }

  private configureAudioSession() {
    if (typeof navigator === 'undefined') return;
    const audioSession = (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
    if (!audioSession) return;
    try {
      // iOS may otherwise classify Web Audio as ambient and silence it with
      // the hardware ringer switch. This is progressive enhancement; browsers
      // without AudioSession simply keep the normal Web Audio path.
      audioSession.type = 'playback';
    } catch (error) {
      this.lastAudioError = error instanceof Error ? error.name : 'AudioSession configuration failed';
    }
  }

  private isIOSWebKit() {
    if (typeof navigator === 'undefined') return false;
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  private createSilentMediaSource() {
    const sampleRate = 8000;
    const sampleCount = sampleRate / 4;
    const dataSize = sampleCount * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const write = (offset: number, value: string) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
    write(0, 'RIFF'); view.setUint32(4, 36 + dataSize, true); write(8, 'WAVE');
    write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    write(36, 'data'); view.setUint32(40, dataSize, true);
    // A near-silent non-zero sample prevents WebKit from treating the media
    // element as an empty source while remaining inaudible to the player.
    for (let offset = 44; offset < buffer.byteLength; offset += 2) view.setInt16(offset, 1, true);
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    return `data:audio/wav;base64,${btoa(binary)}`;
  }

  private primeIOSMediaSession() {
    if (!this.isIOSWebKit() || this.muted || typeof document === 'undefined') return;
    if (!this.mediaUnlock) {
      this.mediaUnlock = document.createElement('audio');
      this.mediaUnlock.setAttribute('playsinline', '');
      this.mediaUnlock.setAttribute('aria-hidden', 'true');
      this.mediaUnlock.preload = 'auto';
      this.mediaUnlock.loop = true;
      this.mediaUnlock.volume = 0.0001;
      this.mediaUnlock.src = this.createSilentMediaSource();
      this.mediaUnlock.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;pointer-events:none;';
      document.body.appendChild(this.mediaUnlock);
    }
    void this.mediaUnlock.play().catch(error => {
      if (this.lastAudioError === 'none') this.lastAudioError = error instanceof Error ? error.name : 'Media session unlock failed';
    });
  }

  private discardContext() {
    this.stopLaunchVoice(0);
    this.stopLaunchSoundtrack(0);
    this.menuMusic.stop(0);
    const context = this.context;
    this.context = undefined;
    this.master = undefined; this.compressor = undefined; this.sfx = undefined; this.music = undefined; this.launchMusic = undefined;
    this.noiseBuffer = undefined; this.engine = undefined; this.engineGain = undefined; this.ambient = undefined; this.ambientGain = undefined;
    this.resumePromise = undefined;
    this.contextStalledFor = 0;
    this.lastContextTime = 0;
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }

  private ensureContext() {
    if (this.context?.state === 'closed') {
      this.discardContext();
    }
    if (this.context) return this.context;
    if (typeof window === 'undefined') return undefined;

    const audioContextConstructor = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audioContextConstructor) return undefined;

    let ctx: AudioContext;
    try {
      ctx = this.context = new audioContextConstructor();
    } catch (error) {
      this.lastAudioError = error instanceof Error ? error.name : 'AudioContext construction failed';
      return undefined;
    }
    ctx.addEventListener('statechange', () => {
      this.lastActivation = `${ctx.state} @ ${Math.round(performance.now())}ms`;
      if (String(ctx.state) === 'interrupted') this.contextNeedsRecovery = true;
      if (String(ctx.state) === 'running') {
        this.lastAudioError = 'none';
        this.menuAudioContextRunningAt = performance.now();
        if (this.menuMusicUrl && !this.muted && this.music) {
          void this.menuMusic.play(ctx, this.music, this.menuMusicUrl).then(() => {
            this.menuAudioSourceStartedAt = performance.now();
          });
        }
      }
    });
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.volume.master;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -20; this.compressor.knee.value = 18; this.compressor.ratio.value = 5; this.compressor.attack.value = 0.003; this.compressor.release.value = 0.24;
    this.master.connect(this.compressor); this.compressor.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.volume.sfx; this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = this.volume.music; this.music.connect(this.master);
    // Keep launch music independent from voice ducking while preserving the
    // player's configured music volume and the master compressor.
    this.launchMusic = ctx.createGain(); this.launchMusic.gain.value = this.volume.music; this.launchMusic.connect(this.master);
    this.noiseBuffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.5), ctx.sampleRate);
    const noise = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
    this.engine = ctx.createOscillator(); this.engine.type = 'sawtooth'; this.engine.frequency.value = 38;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.012;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 150;
    this.engine.connect(filter); filter.connect(this.engineGain); this.engineGain.connect(this.sfx); this.engine.start();
    this.ambient = ctx.createOscillator(); this.ambient.type = 'triangle'; this.ambient.frequency.value = 62;
    this.ambientGain = ctx.createGain(); this.ambientGain.gain.value = 0.0025;
    const ambientFilter = ctx.createBiquadFilter(); ambientFilter.type = 'lowpass'; ambientFilter.frequency.value = 220;
    this.ambient.connect(ambientFilter); ambientFilter.connect(this.ambientGain); this.ambientGain.connect(this.sfx); this.ambient.start();
    this.appliedMusicGain = this.volume.music;
    return ctx;
  }

  resume() {
    const ctx = this.context;
    if (!ctx || ctx.state === 'running') return Promise.resolve();
    if (ctx.state === 'closed') return Promise.reject(new Error('AudioContext is closed'));
    if (!this.resumePromise) {
      try {
        // Keep resume tied to the gesture that reached activate(). WebKit may
        // reject an interrupted context synchronously.
        this.resumePromise = Promise.resolve(ctx.resume()).finally(() => { this.resumePromise = undefined; });
      } catch (error) {
        this.lastAudioError = error instanceof Error ? error.name : 'AudioContext resume failed';
        return Promise.reject(error);
      }
    }
    return this.resumePromise;
  }

  isMuted() { return this.muted; }
  state() { return this.context?.state ?? 'uninitialized'; }
  diagnostics() {
    const context = this.context?.state ?? 'uninitialized';
    const master = this.master?.gain.value ?? 0;
    const music = this.music?.gain.value ?? 0;
    const sfx = this.sfx?.gain.value ?? 0;
    const availability = typeof window !== 'undefined' && Boolean(window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    const audioSession = typeof navigator !== 'undefined' ? (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession : undefined;
    return `STATE ${context} | SESSION ${audioSession?.type ?? 'unavailable'}/${audioSession?.state ?? 'n/a'} | IOSMEDIA ${this.mediaUnlock?.paused === false ? 'PLAYING' : 'STOPPED'} | AVAILABLE ${availability ? 'YES' : 'NO'} | MUTED ${this.muted ? 'YES' : 'NO'} | MASTER ${master.toFixed(2)} | MUSIC ${music.toFixed(2)} | SFX ${sfx.toFixed(2)} | MENU ${this.menuMusic.state} | MENU_TIMING req=${this.menuAudioRequestedAt ? Math.round(this.menuAudioRequestedAt) : 'n/a'} ctx=${this.menuAudioContextRunningAt ? Math.round(this.menuAudioContextRunningAt) : 'n/a'} src=${this.menuAudioSourceStartedAt ? Math.round(this.menuAudioSourceStartedAt) : 'n/a'} | ACTIVATIONS ${this.activationAttempts} | LAST ${this.lastActivation} | ERROR ${this.lastAudioError}`;
  }

  /** Call only from a player gesture that is allowed to unlock browser audio. */
  activate() {
    this.activationAttempts += 1;
    this.lastActivation = `gesture @ ${Math.round(performance.now())}ms`;
    this.configureAudioSession();
    if (this.context && (this.contextNeedsRecovery || this.contextStalledFor > 0.35)) {
      this.discardContext();
      this.contextNeedsRecovery = false;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      if (this.lastAudioError === 'none') this.lastAudioError = 'AudioContext unavailable';
      return;
    }
    // iOS WebKit may require a source to be started during the same gesture
    // that resumes the context. The buffer is silent and does not override a
    // player's mute preference.
    try {
      const unlock = ctx.createBufferSource();
      unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      unlock.connect(ctx.destination);
      unlock.start(0);
      unlock.stop(0.01);
    } catch (error) {
      this.lastAudioError = error instanceof Error ? error.name : 'Audio unlock failed';
    }
    if (!this.muted) {
      this.primeIOSMediaSession();
      void this.resume().then(() => {
        this.lastActivation = `${ctx.state} @ ${Math.round(performance.now())}ms`;
        if (ctx.state === 'running') this.lastAudioError = 'none';
        else {
          this.contextNeedsRecovery = true;
          this.lastAudioError = `AudioContext remains ${ctx.state}`;
        }
      }).catch(error => {
        this.lastAudioError = error instanceof Error ? error.name : 'AudioContext resume failed';
      });
    }
  }
  private readonly sessionSources = new Map<AudioScheduledSourceNode, () => void>();
  get activeSessionSources() { return this.sessionSources.size; }
  resetSession() {
    this.stopLaunchVoice(0);
    this.stopLaunchSoundtrack(0);
    for (const [source, release] of this.sessionSources) {
      source.onended = null;
      try { source.stop(); } catch { /* A source may already have ended. */ }
      release();
    }
    this.sessionSources.clear();
    this.musicDuck = 1; this.musicDuckHold = 0;
    this.radarTimer = 0;
  }
  private restoreMusicAfterVoice() {
    this.musicDuck = 1;
    this.musicDuckHold = 0;
    const ctx = this.context;
    if (!ctx || !this.music || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    this.music.gain.cancelAndHoldAtTime(now);
    this.music.gain.linearRampToValueAtTime(this.volume.music, now + 0.18);
    this.appliedMusicGain = this.volume.music;
  }
  private stopLaunchVoice(fade = 0.08) {
    this.launchVoiceGeneration++;
    const source = this.launchVoiceSource;
    const gain = this.launchVoiceGain;
    const ctx = this.context;
    this.launchVoiceSource = undefined;
    this.launchVoiceGain = undefined;
    if (source && gain) {
      source.onended = null;
      try {
        if (fade > 0 && ctx?.state === 'running') {
          gain.gain.cancelAndHoldAtTime(ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
          source.stop(ctx.currentTime + fade);
        } else source.stop();
      } catch { /* The voice may already have ended. */ }
      source.disconnect();
      gain.disconnect();
    }
    this.restoreMusicAfterVoice();
  }
  private loadLaunchVoice(context: AudioContext, url: string) {
    if (this.launchVoiceLoad?.context === context && this.launchVoiceLoad.url === url) return this.launchVoiceLoad.promise;
    const promise = fetch(url).then(response => {
      if (!response.ok) throw new Error(`Launch voice HTTP ${response.status}`);
      return response.arrayBuffer();
    }).then(bytes => context.decodeAudioData(bytes.slice(0)));
    this.launchVoiceLoad = { context, url, promise };
    void promise.catch(() => { if (this.launchVoiceLoad?.promise === promise) this.launchVoiceLoad = undefined; });
    return promise;
  }
  private loadLaunchSoundtrack(context: AudioContext, url: string) {
    if (this.launchSoundtrackLoad?.context === context && this.launchSoundtrackLoad.url === url) return this.launchSoundtrackLoad.promise;
    const promise = preloadLaunchSoundtrack(url).then(bytes => context.decodeAudioData(bytes.slice(0)));
    this.launchSoundtrackLoad = { context, url, promise };
    void promise.catch(() => { if (this.launchSoundtrackLoad?.promise === promise) this.launchSoundtrackLoad = undefined; });
    return promise;
  }
  private promoteLaunchSoundtrack() {
    const ctx = this.context;
    const gain = this.launchSoundtrackGain;
    if (!ctx || !gain || ctx.state === 'closed') return;
    gain.gain.cancelAndHoldAtTime(ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.45, ctx.currentTime + 0.45);
  }
  /** Plays the launch-only soundtrack below the voice, then raises it after narration. */
  playLaunchSoundtrack(url: string) {
    const context = this.context;
    const bus = this.launchMusic;
    if (!context || !bus || this.muted) return;
    this.stopLaunchSoundtrack(0);
    const generation = ++this.launchSoundtrackGeneration;
    void this.loadLaunchSoundtrack(context, url).then(buffer => {
      if (generation !== this.launchSoundtrackGeneration || context.state === 'closed' || this.context !== context || this.launchMusic !== bus || this.muted) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(0, context.currentTime);
      // Crossfade in below the voice while the menu track finishes fading out.
      gain.gain.linearRampToValueAtTime(0.25, context.currentTime + 0.7);
      source.connect(gain); gain.connect(bus);
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (this.launchSoundtrackSource === source) {
          this.launchSoundtrackSource = undefined;
          this.launchSoundtrackGain = undefined;
        }
      };
      this.launchSoundtrackSource = source;
      this.launchSoundtrackGain = gain;
      source.start();
    }).catch(error => {
      // The soundtrack is optional and must never block the launch sequence.
      this.lastAudioError = error instanceof Error ? error.message : 'Mission launch soundtrack unavailable';
    });
  }
  stopLaunchSoundtrack(fade = 0.7) {
    this.launchSoundtrackGeneration++;
    const source = this.launchSoundtrackSource;
    const gain = this.launchSoundtrackGain;
    const ctx = this.context;
    this.launchSoundtrackSource = undefined;
    this.launchSoundtrackGain = undefined;
    if (!source || !gain) return;
    source.onended = null;
    try {
      if (fade > 0 && ctx?.state === 'running') {
        gain.gain.cancelAndHoldAtTime(ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
        source.stop(ctx.currentTime + fade);
      } else source.stop();
    } catch { /* The soundtrack may already have ended. */ }
    source.disconnect();
    gain.disconnect();
  }
  /** Plays one localized launch transmission on the existing SFX bus. */
  playLaunchVoice(url: string) {
    const context = this.context;
    const bus = this.sfx;
    if (!context || !bus || this.muted) return;
    this.stopLaunchVoice(0);
    const generation = ++this.launchVoiceGeneration;
    void this.loadLaunchVoice(context, url).then(buffer => {
      if (generation !== this.launchVoiceGeneration || context.state === 'closed' || this.context !== context || this.sfx !== bus || this.muted) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(1.3, context.currentTime + 0.08);
      source.connect(gain); gain.connect(bus);
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (this.launchVoiceSource === source) {
          this.launchVoiceSource = undefined;
          this.launchVoiceGain = undefined;
          this.restoreMusicAfterVoice();
          this.promoteLaunchSoundtrack();
        }
      };
      this.launchVoiceSource = source;
      this.launchVoiceGain = gain;
      this.musicDuck = Math.min(this.musicDuck, 0.28);
      this.musicDuckHold = Math.max(this.musicDuckHold, buffer.duration + 0.25);
      if (this.music) {
        this.music.gain.cancelAndHoldAtTime(context.currentTime);
        this.music.gain.linearRampToValueAtTime(this.volume.music * this.musicDuck, context.currentTime + 0.18);
        this.appliedMusicGain = this.volume.music * this.musicDuck;
      }
      source.start();
    }).catch(error => {
      // Voice is an enhancement; a failed fetch/decode must never block launch.
      this.lastAudioError = error instanceof Error ? error.message : 'Launch voice unavailable';
      this.promoteLaunchSoundtrack();
    });
  }
  activateMenu(url: string) {
    this.menuMusicUrl = url;
    this.menuAudioRequestedAt = performance.now();
    this.activate();
    if (this.muted || !this.context || !this.music) return;
    // Engine/flight ambience remains silent until the existing gameplay update.
    this.engineGain?.gain.setValueAtTime(0, this.context.currentTime);
    this.ambientGain?.gain.setValueAtTime(0, this.context.currentTime);
    void this.menuMusic.play(this.context, this.music, url).then(() => {
      this.menuAudioSourceStartedAt = performance.now();
    });
  }
  leaveMenu() { this.menuMusicUrl = undefined; this.menuMusic.stop(); }
  start() { this.activate(); }
  setVolume(bus: 'master' | 'music' | 'sfx', value: number) {
    this.volume[bus] = clampVolume(value, this.volume[bus]); const node = this[bus];
    if (node && !(bus === 'master' && this.muted)) node.gain.value = bus === 'music' ? this.volume[bus] * this.musicDuck : this.volume[bus];
    if (bus === 'music' && this.launchMusic) this.launchMusic.gain.setTargetAtTime(this.volume.music, this.context?.currentTime ?? 0, 0.04);
    if (bus === 'music') this.appliedMusicGain = this.volume.music * this.musicDuck;
    saveAudioPreferences(this.volume);
  }
  setMuted(muted: boolean) {
    this.muted = muted;
    this.volume.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : this.volume.master;
    if (muted) this.mediaUnlock?.pause();
    saveAudioPreferences(this.volume);
  }
  private createPanner(position: AudioPosition) {
    const panner = this.context!.createPanner();
    panner.panningModel = 'HRTF'; panner.distanceModel = 'inverse'; panner.refDistance = 120; panner.maxDistance = 4000; panner.rolloffFactor = 0.45;
    panner.setPosition(position.x, position.y, position.z);
    return panner;
  }
  private randomPitch(amount = 0.04) { return 1 + (Math.random() * 2 - 1) * amount; }
  private duckMusic(amount: number) { this.musicDuck = Math.min(this.musicDuck, amount); this.musicDuckHold = Math.max(this.musicDuckHold, 0.22); }
  private tone(frequency: number, end: number, duration: number, volume: number, type: OscillatorType, music = false, position?: AudioPosition) {
    const ctx = this.context; const bus = music ? this.music : this.sfx; if (!ctx || !bus) return;
    const oscillator = ctx.createOscillator(), gain = ctx.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, ctx.currentTime); oscillator.frequency.exponentialRampToValueAtTime(Math.max(10, end), ctx.currentTime + duration);
    const mixBoost = music ? 1.8 : 1.5;
    gain.gain.setValueAtTime(volume * mixBoost, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    oscillator.connect(gain); const panner = position ? this.createPanner(position) : undefined;
    if (panner) { gain.connect(panner); panner.connect(bus); } else gain.connect(bus);
    oscillator.start(); oscillator.stop(ctx.currentTime + duration);
    const release = () => { oscillator.disconnect(); gain.disconnect(); panner?.disconnect(); this.sessionSources.delete(oscillator); };
    this.sessionSources.set(oscillator, release);
    oscillator.onended = release;
  }
  private noise(duration: number, volume: number, cutoff: number, music = false, position?: AudioPosition) {
    const ctx = this.context; const bus = music ? this.music : this.sfx; if (!ctx || !bus || !this.noiseBuffer) return;
    const source = ctx.createBufferSource(); source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(cutoff, ctx.currentTime);
    const gain = ctx.createGain(); const mixBoost = music ? 1.2 : 1.5;
    gain.gain.setValueAtTime(volume * mixBoost, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    source.connect(filter); filter.connect(gain); const panner = position ? this.createPanner(position) : undefined;
    if (panner) { gain.connect(panner); panner.connect(bus); } else gain.connect(bus);
    source.start(); source.stop(ctx.currentTime + duration);
    const release = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); panner?.disconnect(); this.sessionSources.delete(source); };
    this.sessionSources.set(source, release);
    source.onended = release;
  }
  laser(position?: AudioPosition) {
    const pitch = this.randomPitch(0.035);
    this.tone(1180 * pitch, 260 * pitch, 0.09, 0.045, 'sawtooth', false, position);
    this.tone(1850 * pitch, 650 * pitch, 0.045, 0.025, 'triangle', false, position);
    this.noise(0.045, 0.018, 5200 * pitch, false, position);
  }
  plasma(position?: AudioPosition) {
    const pitch = this.randomPitch(0.06); this.duckMusic(0.72);
    this.tone(180 * pitch, 35 * pitch, 0.4, 0.14, 'sawtooth', false, position);
    this.tone(75 * pitch, 25 * pitch, 0.32, 0.08, 'triangle', false, position);
    this.noise(0.18, 0.045, 900 * pitch, false, position);
  }
  burst(position?: AudioPosition) {
    const pitch = this.randomPitch(0.05); this.duckMusic(0.55);
    this.tone(430 * pitch, 25 * pitch, 0.9, 0.20, 'triangle', false, position);
    this.tone(900 * pitch, 120 * pitch, 0.22, 0.08, 'sawtooth', false, position);
    this.noise(0.28, 0.07, 2600 * pitch, false, position);
  }
  hit(position?: AudioPosition, heavy = false) {
    const pitch = this.randomPitch(0.08); this.duckMusic(heavy ? 0.48 : 0.78);
    this.tone(1250 * pitch, 700 * pitch, 0.06, heavy ? 0.075 : 0.06, 'triangle', false, position);
    this.noise(0.035, heavy ? 0.022 : 0.015, 6000 * pitch, false, position);
  }
  explosion(position?: AudioPosition, size = 1) {
    const pitch = this.randomPitch(0.045); this.duckMusic(size >= 2 ? 0.3 : 0.48);
    this.tone(55 * pitch, 14 * pitch, 0.95, 0.30, 'sawtooth', false, position);
    this.tone(135 * pitch, 20 * pitch, 0.45, 0.12, 'triangle', false, position);
    this.noise(0.78, 0.16, 950 * pitch, false, position);
    this.noise(0.20, 0.08, 3800 * pitch, false, position);
  }
  asteroidExplosion(position?: AudioPosition, size = 1) {
    const pitch = this.randomPitch(0.07); this.duckMusic(0.62);
    this.tone(92 * pitch, 24 * pitch, 0.62, 0.18 * Math.min(1.4, size), 'sawtooth', false, position);
    this.tone(360 * pitch, 68 * pitch, 0.28, 0.07, 'square', false, position);
    this.noise(0.42, 0.095 * Math.min(1.4, size), 1450 * pitch, false, position);
    this.noise(0.12, 0.045, 5200 * pitch, false, position);
  }
  damage(position?: AudioPosition) {
    this.duckMusic(0.45);
    this.tone(170, 90, 0.32, 0.12, 'sawtooth', false, position);
    this.tone(620, 420, 0.22, 0.06, 'square', false, position);
  }
  repair(position?: AudioPosition) {
    this.tone(420, 980, 0.18, 0.055, 'sine', false, position);
    this.tone(760, 1240, 0.12, 0.035, 'triangle', false, position);
  }
  enemyCharge(position: AudioPosition, kind: 'scout' | 'assault' | 'elite') {
    const base = kind === 'elite' ? 620 : kind === 'assault' ? 460 : 360;
    this.tone(base, base * 1.8, CONFIG.enemies.fireCharge, 0.06, 'sine', false, position);
    this.noise(CONFIG.enemies.fireCharge, 0.02, kind === 'elite' ? 2600 : 1800, false, position);
  }
  enemyFire(position: AudioPosition, kind: 'scout' | 'assault' | 'elite') {
    const pitch = kind === 'elite' ? 1.12 : kind === 'assault' ? 0.96 : 1;
    this.tone(1550 * pitch, 520 * pitch, 0.08, 0.035, 'sawtooth', false, position);
    this.noise(0.045, 0.018, 4200, false, position);
  }
  bossArrival(position?: AudioPosition) {
    this.duckMusic(0.3);
    this.tone(42, 110, 1.8, 0.18, 'sawtooth', false, position);
    this.tone(88, 28, 1.25, 0.12, 'sine', false, position);
    this.noise(1.4, 0.07, 700, false, position);
  }
  bossPhase(position: AudioPosition, phase: number) {
    const base = [180, 240, 130, 82][Math.min(3, phase)];
    this.duckMusic(0.52);
    this.tone(base, base * 2.1, 0.55, 0.13, 'square', false, position);
    this.tone(base * 0.5, base * 0.24, 0.9, 0.09, 'sawtooth', false, position);
    this.noise(0.32, 0.045, 1800, false, position);
  }
  bossSubsystem(position: AudioPosition, phase: number) {
    const tones = [[280, 70, 0.36], [620, 110, 0.48], [105, 26, 0.72], [150, 18, 1.05]][Math.min(3, phase)];
    this.duckMusic(phase === 3 ? 0.28 : 0.58);
    this.tone(tones[0], tones[1], tones[2], phase === 3 ? 0.16 : 0.11, phase === 0 ? 'square' : 'sawtooth', false, position);
    this.noise(Math.min(0.6, tones[2]), phase === 3 ? 0.11 : 0.055, phase === 0 ? 3200 : 1300, false, position);
  }
  bossFinale(position: AudioPosition, intensity: number, final = false) {
    const pitch = this.randomPitch(0.04); const size = Math.min(8, Math.max(1, intensity));
    this.duckMusic(final ? 0.18 : 0.38);
    this.tone(48 * pitch, 14 * pitch, final ? 1.35 : 0.5, (final ? 0.32 : 0.12) * Math.min(1.5, size / 4), 'sawtooth', false, position);
    this.tone(120 * pitch, 28 * pitch, final ? 0.75 : 0.3, (final ? 0.14 : 0.06) * Math.min(1.5, size / 4), 'triangle', false, position);
    this.noise(final ? 1.15 : 0.38, (final ? 0.18 : 0.07) * Math.min(1.5, size / 4), final ? 780 : 1100, false, position);
  }
  lock() { this.tone(740 * this.randomPitch(0.03), 1480, 0.18, 0.08, 'sine'); }
  alert() { this.duckMusic(0.7); this.tone(520, 390, 0.65, 0.10, 'triangle'); }
  pause() { void this.context?.suspend(); this.mediaUnlock?.pause(); }
  update(dt: number, speed: number, stage: number, listener?: AudioListenerState, contacts = 0, radarPosition?: AudioPosition) {
    if (!this.context) return;
    const ctx = this.context;
    if (ctx.state === 'running') {
      if (this.lastContextTime > 0 && ctx.currentTime <= this.lastContextTime + 0.00001) this.contextStalledFor += dt;
      else this.contextStalledFor = 0;
      this.lastContextTime = ctx.currentTime;
    } else {
      this.contextStalledFor = 0;
      this.lastContextTime = ctx.currentTime;
    }
    if (listener) {
      const audioListener = ctx.listener;
      audioListener.setPosition(listener.position.x, listener.position.y, listener.position.z);
      audioListener.setOrientation(listener.forward.x, listener.forward.y, listener.forward.z, listener.up.x, listener.up.y, listener.up.z);
    }
    if (this.musicDuckHold > 0) this.musicDuckHold -= dt;
    else this.musicDuck += (1 - this.musicDuck) * (1 - Math.exp(-dt * 3.2));
    const targetMusicGain = this.volume.music * this.musicDuck;
    if (this.music && Math.abs(targetMusicGain - this.appliedMusicGain) > 0.004) {
      this.music.gain.setTargetAtTime(targetMusicGain, ctx.currentTime, 0.04); this.appliedMusicGain = targetMusicGain;
    }
    this.engine?.frequency.setTargetAtTime(30 + speed * 0.23, this.context.currentTime, 0.2);
    this.engineGain?.gain.setTargetAtTime(0.012 + Math.min(speed, 240) * 0.000035 + (listener?.boosting ? 0.008 : 0), ctx.currentTime, 0.16);
    this.ambient?.frequency.setTargetAtTime(58 + speed * 0.09, ctx.currentTime, 0.3);
    this.ambientGain?.gain.setTargetAtTime(0.0025 + Math.min(speed, 240) * 0.000006 + (listener?.boosting ? 0.003 : 0), ctx.currentTime, 0.25);
    this.radarTimer -= dt;
    if (contacts > 0 && this.radarTimer <= 0) { this.radarTimer = stage >= 4 ? 0.62 : 0.95; this.tone(760, 1280, 0.055, 0.018, 'sine', false, radarPosition); }
    this.beatTimer -= dt;
    if (this.beatTimer > 0) return;
    this.beatTimer = stage >= 5 ? 0.34 : stage >= 2 ? 0.48 : 0.8;
    const notes = [55, 82.41, 110, 65.41, 55, 98, 73.42, 82.41];
    const note = notes[this.beat++ % notes.length];
    this.tone(note, note, 2.5, 0.035, 'sine', true);
    this.tone(note * 2, note * 2, 1.6, 0.018, 'triangle', true);
    if (stage >= 2) this.tone(110, 35, 0.18, 0.07, 'sine', true);
    if (stage >= 5) this.tone(note * 4, note * 4, 0.5, 0.025, 'triangle', true);
  }
}
