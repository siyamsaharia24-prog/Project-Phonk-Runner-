/**
 * Procedural Web Audio synthesizer + Phonk track crossfade deck manager.
 */
export const PHONK_TRACKS: readonly string[] = [
  '/assets/aistudio/Amader_Deshe__6a04514a__bf3a2c8c.mp3',
  '/assets/aistudio/Bangla_Phonk__b2fce299__02e71886.mp3',
  '/assets/aistudio/Bangla_Phonk__003c680c__94450aed.mp3',
  '/assets/aistudio/Psychopath_s____Aixenz_M4A_128K__9c2eed65.m4a',
  '/assets/aistudio/THIS_PHONK_HITS_DIFFERENT______SIGMA_PHONK__shorts__phonk__edit_M4A_128K__d74ea359.m4a',
  '/assets/aistudio/Phonk_Use_Headset____bass__bassbosted__funk__music__phonk__song__slowed__aveeplayer__foryou_M4A_128K__40cbfb2d.m4a',
  '/assets/aistudio/Don_t_sleep_on_31st_December______phonk__edit__aesthetic__savage__1millionviews_M4A_128K__b5af92cd.m4a',
  '/assets/aistudio/_That_was_unexpected_____phonk__bmw__attitude__aura__shorts_MP3_160K__2f4b3593.mp3',
  '/assets/aistudio/Bangladesh_X_Airtel_Phonk_edit_________bangladesh__nature__beautiful__fyp__viralvideo_MP3__38a86fb6.mp3',
  '/assets/aistudio/_BANGLA_PHONK_____fyp__bikeride__song__viralpost__viralvideo_MP3__81f90af8.mp3',
  '/assets/aistudio/_creatorsearchinsights__stepbystepsouprecipesforbeginners__maldives_MP3__a0391624.mp3',
];

const PHONK_TARGET_GAIN = 0.62;
const CROSSFADE_SEC = 0.28;
const DEFAULT_LOBBY_MUSIC_URL = '/assets/aistudio/InShot_20261219_130208874_6cac517f.mp3';
const LOBBY_TARGET_VOLUME = 0.07;

interface PhonkDeck {
  audio: HTMLAudioElement;
  trackIndex: number;
  sourceNode: MediaElementAudioSourceNode | null;
  gainNode: GainNode | null;
  env: number;
  targetEnv: number;
  fadeRate: number; // change per second
  stopping: boolean;
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private smoothBeat = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private lastFftElapsed = -1;
  private readonly spectrumOut = { active: false, bass: 0, mid: 0, high: 0 };
  private muted = false;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private musicPlaying = false;
  private stepIndex = 0;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  // Phonk Token Crossfade Player
  private phonkActive = false;
  private phonkPaused = false;
  private currentPhonkIndex = -1;
  private activeDeck: PhonkDeck | null = null;
  private fadingOutDecks: PhonkDeck[] = [];
  private fadeTimer: number | null = null;
  private lastFadeTickMs = 0;

  // Lobby Background Music (low volume loop with smooth fade & autoplay unlock)
  private lobbyAudio: HTMLAudioElement | null = null;
  private lobbySrcUrl: string = DEFAULT_LOBBY_MUSIC_URL;
  private lobbyWanted = false;
  private lobbyEnv = 0;
  private lobbyTargetEnv = 0;
  private lobbyFadeRate = 1 / 0.65;
  private lobbyUnlockBound: (() => void) | null = null;
  private pageHidden = false;
  private onVisibilityChangeBound: (() => void) | null = null;
  private onPageHideBound: (() => void) | null = null;
  private onPageShowBound: (() => void) | null = null;

  // Custom User Tracks (unlocked at Level 50 / 50,000 coins)
  private customTrackUrls: string[] = [];
  private customLobbyUrl: string | null = null;
  private previewAudio: HTMLAudioElement | null = null;
  private previewTrackId: string | null = null;

  // Tropical pentatonic marimba melody (C5, D5, E5, G5, A5, C6)
  private readonly melody = [
    523.25, 659.25, 783.99, 659.25,
    880.0, 783.99, 659.25, 587.33,
    523.25, 587.33, 659.25, 783.99,
    1046.5, 880.0, 783.99, 659.25,
  ];
  private readonly bass = [
    130.81, 0, 196.0, 0,
    174.61, 0, 130.81, 0,
    146.83, 0, 196.0, 0,
    130.81, 0, 196.0, 0,
  ];

  constructor(initialMuted = false, initialMusicEnabled = true) {
    this.muted = initialMuted;
    this.musicEnabled = initialMusicEnabled;
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.pageHidden = document.hidden;
      this.attachLifecycleListeners();
    }
  }

  private pauseAllForBackground(): void {
    this.pageHidden = true;
    this.detachLobbyUnlockListeners();
    if (this.lobbyAudio && !this.lobbyAudio.paused) {
      this.lobbyEnv = 0;
      this.lobbyTargetEnv = 0;
      this.lobbyAudio.volume = 0;
      this.lobbyAudio.pause();
    }
    if (this.previewAudio && !this.previewAudio.paused) {
      this.previewAudio.pause();
    }
    if (this.activeDeck && !this.activeDeck.audio.paused) {
      this.activeDeck.audio.pause();
    }
    for (const d of this.fadingOutDecks) {
      if (!d.audio.paused) d.audio.pause();
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  private resumeAfterBackground(): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    this.pageHidden = false;
    if (this.muted) return;
    if (this.ctx && this.ctx.state === 'suspended' && this.phonkActive && !this.phonkPaused) {
      void this.ctx.resume().catch(() => {});
    }
    if (this.lobbyWanted && this.musicEnabled) {
      this.startLobbyMusic();
    }
  }

  private attachLifecycleListeners(): void {
    if (this.onVisibilityChangeBound) return;
    this.onVisibilityChangeBound = () => {
      if (document.hidden) {
        this.pauseAllForBackground();
      } else {
        this.resumeAfterBackground();
      }
    };
    this.onPageHideBound = () => {
      this.pauseAllForBackground();
    };
    this.onPageShowBound = () => {
      this.resumeAfterBackground();
    };
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    window.addEventListener('pagehide', this.onPageHideBound);
    window.addEventListener('pageshow', this.onPageShowBound);
    window.addEventListener('blur', this.onPageHideBound);
    window.addEventListener('focus', this.onPageShowBound);
  }

  private detachLifecycleListeners(): void {
    if (this.onVisibilityChangeBound) {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
      this.onVisibilityChangeBound = null;
    }
    if (this.onPageHideBound) {
      window.removeEventListener('pagehide', this.onPageHideBound);
      window.removeEventListener('blur', this.onPageHideBound);
      this.onPageHideBound = null;
    }
    if (this.onPageShowBound) {
      window.removeEventListener('pageshow', this.onPageShowBound);
      window.removeEventListener('focus', this.onPageShowBound);
      this.onPageShowBound = null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.pauseMusic();
      this.stopLobbyMusic(true);
      this.setRainSound(false);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.pauseMusic();
      this.stopLobbyMusic(true);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && !this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.7;
      this.analyser.connect(this.ctx.destination);
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    if (this.ctx && !this.bgmGain) {
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 1;
      this.bgmGain.connect(this.analyser ?? this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  /**
   * True only while a music token track (or BGM) is actively playing.
   */
  public isMusicPlaying(): boolean {
    if (this.muted || !this.musicEnabled) return false;
    if (this.musicPlaying) return true;
    return (
      this.phonkActive &&
      !this.phonkPaused &&
      this.activeDeck !== null &&
      !this.activeDeck.stopping &&
      !this.activeDeck.audio.ended
    );
  }

  /**
   * Pulls analyser FFT data at most once per frame for zero duplicate work.
   */
  private readFreqBinsOnce(elapsedSec: number): boolean {
    if (!this.analyser || !this.freqBins || this.ctx?.state !== 'running') {
      return false;
    }
    if (this.lastFftElapsed !== elapsedSec) {
      this.analyser.getByteFrequencyData(this.freqBins);
      this.lastFftElapsed = elapsedSec;
    }
    return true;
  }

  /**
   * Returns smoothed low-frequency beat intensity (0..1) synchronized to the active music.
   */
  public getBeatIntensity(elapsedSec = 0): number {
    let raw = 0;
    const isPlayingAudio = this.isMusicPlaying();

    if (isPlayingAudio && this.readFreqBinsOnce(elapsedSec) && this.freqBins) {
      let sum = 0;
      const n = Math.min(5, this.freqBins.length);
      for (let i = 0; i < n; i++) sum += this.freqBins[i];
      raw = sum / (n * 255);
      raw = Math.min(1, Math.pow(Math.max(0, raw - 0.14) / 0.72, 1.35));
    } else if (isPlayingAudio) {
      raw = Math.pow(Math.max(0, Math.sin(elapsedSec * Math.PI * 2.15)), 4) * 0.55;
    } else {
      raw = 0.08 + 0.04 * Math.sin(elapsedSec * 1.6);
    }

    const coeff = raw > this.smoothBeat ? 0.35 : 0.14;
    this.smoothBeat += (raw - this.smoothBeat) * coeff;
    return this.smoothBeat;
  }

  /**
   * Returns smoothed 3-band frequency spectrum (bass, mid, high) and active playback flag
   * for driving sky visualizers. Reuses a single output object to avoid per-frame GC.
   */
  public getMusicSpectrum(elapsedSec = 0): {
    active: boolean;
    bass: number;
    mid: number;
    high: number;
  } {
    const active = this.isMusicPlaying();
    let rawBass = 0;
    let rawMid = 0;
    let rawHigh = 0;

    if (active) {
      if (this.readFreqBinsOnce(elapsedSec) && this.freqBins) {
        const len = this.freqBins.length;
        const bassEnd = Math.min(5, len);
        const midEnd = Math.min(15, len);
        const highEnd = Math.min(28, len);

        let bSum = 0;
        for (let i = 0; i < bassEnd; i++) bSum += this.freqBins[i];
        rawBass = bassEnd > 0 ? bSum / (bassEnd * 255) : 0;

        let mSum = 0;
        for (let i = bassEnd; i < midEnd; i++) mSum += this.freqBins[i];
        rawMid = midEnd > bassEnd ? mSum / ((midEnd - bassEnd) * 255) : 0;

        let hSum = 0;
        for (let i = midEnd; i < highEnd; i++) hSum += this.freqBins[i];
        rawHigh = highEnd > midEnd ? hSum / ((highEnd - midEnd) * 255) : 0;

        rawBass = Math.min(1, Math.pow(Math.max(0, rawBass - 0.10) / 0.72, 1.25));
        rawMid = Math.min(1, Math.pow(Math.max(0, rawMid - 0.08) / 0.65, 1.15));
        rawHigh = Math.min(1, Math.pow(Math.max(0, rawHigh - 0.05) / 0.55, 1.1));
      }

      if (rawBass + rawMid + rawHigh < 0.04) {
        const pulse = Math.pow(Math.max(0, Math.sin(elapsedSec * Math.PI * 2.15)), 3);
        rawBass = 0.25 + pulse * 0.58;
        rawMid = 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(elapsedSec * 4.7));
        rawHigh = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(elapsedSec * 8.3 + 1.1));
      }
    }

    this.smoothBass += (rawBass - this.smoothBass) * (rawBass > this.smoothBass ? 0.36 : 0.10);
    this.smoothMid += (rawMid - this.smoothMid) * (rawMid > this.smoothMid ? 0.28 : 0.09);
    this.smoothHigh += (rawHigh - this.smoothHigh) * (rawHigh > this.smoothHigh ? 0.32 : 0.12);

    this.spectrumOut.active = active;
    this.spectrumOut.bass = this.smoothBass;
    this.spectrumOut.mid = this.smoothMid;
    this.spectrumOut.high = this.smoothHigh;
    return this.spectrumOut;
  }

  public startMusic(): void {
    if (this.muted || !this.musicEnabled) return;
    this.unlock();
    if (this.phonkActive && this.activeDeck) {
      this.phonkPaused = false;
      this.activeDeck.stopping = false;
      this.activeDeck.targetEnv = 1;
      this.activeDeck.fadeRate = 1 / 0.55;
      void this.activeDeck.audio.play().catch(() => {});
      this.ensureFadeLoop();
    }
  }

  private startProceduralMusic(): void {
    if (this.muted || !this.musicEnabled || this.musicPlaying || !this.ctx) return;
    if (this.bgmGain) {
      this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.bgmGain.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    this.musicPlaying = true;
    this.stepIndex = 0;
    const schedule = () => {
      if (!this.musicPlaying || this.muted || !this.musicEnabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const note = this.melody[this.stepIndex % this.melody.length];
      const bassNote = this.bass[this.stepIndex % this.bass.length];

      // Soft marimba pluck routed through bgmGain for smooth crossfading
      if (note > 0 && this.stepIndex % 2 === 0) {
        this.playMarimbaNote(note, now, 0.045, 0.16, this.bgmGain ?? undefined);
      } else if (note > 0 && this.stepIndex % 4 === 3) {
        this.playMarimbaNote(note * 1.5, now, 0.025, 0.11, this.bgmGain ?? undefined);
      }

      if (bassNote > 0) {
        this.playBassNote(bassNote, now, 0.04, 0.22, this.bgmGain ?? undefined);
      }

      this.stepIndex++;
      this.musicTimer = window.setTimeout(schedule, 210);
    };
    schedule();
  }

  private stopProceduralMusic(fadeSec = 0): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (fadeSec > 0 && this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
      this.bgmGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    }
  }

  private getPlayableTracks(): string[] {
    if (this.customTrackUrls.length === 0) return PHONK_TRACKS as string[];
    return [...PHONK_TRACKS, ...this.customTrackUrls];
  }

  public setCustomTracks(urls: string[]): void {
    this.customTrackUrls = urls.filter((u) => typeof u === 'string' && u.length > 0);
  }

  public setCustomLobbyTrack(url: string | null): void {
    this.customLobbyUrl = url && url.length > 0 ? url : null;
    const nextUrl = this.customLobbyUrl ?? DEFAULT_LOBBY_MUSIC_URL;
    if (this.lobbySrcUrl === nextUrl) return;
    this.lobbySrcUrl = nextUrl;
    if (this.lobbyAudio) {
      const wasPlaying = !this.lobbyAudio.paused && this.lobbyWanted && !this.muted && this.musicEnabled;
      this.lobbyAudio.pause();
      this.lobbyAudio.src = nextUrl;
      this.lobbyAudio.load();
      if (wasPlaying && !this.pageHidden) {
        this.lobbyEnv = Math.max(0.001, this.lobbyEnv);
        this.lobbyTargetEnv = 1;
        this.lobbyAudio.volume = this.lobbyEnv * LOBBY_TARGET_VOLUME;
        void this.lobbyAudio.play().catch(() => {});
        this.ensureFadeLoop();
      }
    }
  }

  public togglePreviewTrack(id: string, url: string, onEnded?: () => void): boolean {
    if (this.previewTrackId === id && this.previewAudio && !this.previewAudio.paused) {
      this.stopPreviewTrack();
      return false;
    }
    this.stopPreviewTrack();
    if (this.lobbyAudio && !this.lobbyAudio.paused) {
      this.lobbyAudio.pause();
    }
    const audio = new Audio(url);
    audio.volume = 0.45;
    audio.loop = false;
    audio.addEventListener('ended', () => {
      if (this.previewAudio === audio) {
        this.stopPreviewTrack();
        onEnded?.();
      }
    });
    this.previewAudio = audio;
    this.previewTrackId = id;
    void audio.play().catch(() => {});
    return true;
  }

  public stopPreviewTrack(): void {
    if (this.previewAudio) {
      try {
        this.previewAudio.pause();
        this.previewAudio.removeAttribute('src');
        this.previewAudio.load();
      } catch {
        // ignore
      }
      this.previewAudio = null;
      this.previewTrackId = null;
    }
    if (this.lobbyWanted && !this.muted && this.musicEnabled && this.lobbyAudio?.paused) {
      this.startLobbyMusic();
    }
  }

  public playRandomPhonkTrack(): void {
    const pool = this.getPlayableTracks();
    if (pool.length === 0) return;
    this.unlock();
    this.stopPreviewTrack();
    this.stopLobbyMusic(false);
    this.phonkActive = true;
    this.phonkPaused = false;

    // Fade out procedural background loop swiftly if it was playing
    this.stopProceduralMusic(0.22);

    // Pick a random track different from the currently playing one
    let nextIndex = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && nextIndex === this.currentPhonkIndex) {
      nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this.currentPhonkIndex = nextIndex;

    // Smoothly fade out & stop the previous Phonk track
    if (this.activeDeck) {
      const prevDeck = this.activeDeck;
      prevDeck.stopping = true;
      prevDeck.targetEnv = 0;
      prevDeck.fadeRate = 1 / CROSSFADE_SEC;
      this.fadingOutDecks.push(prevDeck);
      this.activeDeck = null;
    }

    if (this.muted || !this.musicEnabled) {
      this.ensureFadeLoop();
      return;
    }

    const deck = this.createPhonkDeck(nextIndex, pool[nextIndex]);
    deck.env = 0.001;
    deck.targetEnv = 1;
    deck.fadeRate = 1 / CROSSFADE_SEC;
    this.applyDeckVolume(deck);
    this.activeDeck = deck;
    void deck.audio.play().catch(() => {});
    this.ensureFadeLoop();
  }

  private createPhonkDeck(trackIndex: number, trackUrl?: string): PhonkDeck {
    const audio = new Audio(trackUrl ?? PHONK_TRACKS[trackIndex]);
    audio.preload = 'auto';
    audio.loop = false;

    let sourceNode: MediaElementAudioSourceNode | null = null;
    let gainNode: GainNode | null = null;
    if (this.ctx) {
      try {
        sourceNode = this.ctx.createMediaElementSource(audio);
        gainNode = this.ctx.createGain();
        gainNode.gain.value = 0.001;
        sourceNode.connect(gainNode);
        gainNode.connect(this.analyser ?? this.ctx.destination);
      } catch {
        sourceNode = null;
        gainNode = null;
      }
    }

    const deck: PhonkDeck = {
      audio,
      trackIndex,
      sourceNode,
      gainNode,
      env: 0.001,
      targetEnv: 1,
      fadeRate: 1 / CROSSFADE_SEC,
      stopping: false,
    };

    // Play the token's song once, then stay silent until another music token is collected
    audio.addEventListener('ended', () => {
      if (this.activeDeck === deck) {
        this.activeDeck = null;
        this.phonkActive = false;
        this.phonkPaused = false;
        this.disposeDeck(deck);
      }
    });

    return deck;
  }

  private applyDeckVolume(deck: PhonkDeck): void {
    const vol = Math.max(0, Math.min(1, deck.env)) * PHONK_TARGET_GAIN;
    if (deck.gainNode && this.ctx) {
      deck.gainNode.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.008);
    } else {
      deck.audio.volume = vol;
    }
  }

  private disposeDeck(deck: PhonkDeck): void {
    try {
      deck.audio.pause();
      deck.audio.removeAttribute('src');
      deck.audio.load();
    } catch {
      // ignore
    }
    try {
      deck.sourceNode?.disconnect();
      deck.gainNode?.disconnect();
    } catch {
      // ignore
    }
  }

  private ensureFadeLoop(): void {
    if (this.fadeTimer !== null) return;
    this.lastFadeTickMs = performance.now();
    this.fadeTimer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.005, (now - this.lastFadeTickMs) / 1000));
      this.lastFadeTickMs = now;

      let stillFading = false;

      if (this.activeDeck) {
        const d = this.activeDeck;
        if (Math.abs(d.env - d.targetEnv) > 0.005) {
          stillFading = true;
          const step = d.fadeRate * dt;
          if (d.env < d.targetEnv) d.env = Math.min(d.targetEnv, d.env + step);
          else d.env = Math.max(d.targetEnv, d.env - step);
          this.applyDeckVolume(d);
        } else if (d.env !== d.targetEnv) {
          d.env = d.targetEnv;
          this.applyDeckVolume(d);
        }
        if (d.stopping && d.env <= 0.005) {
          this.disposeDeck(d);
          this.activeDeck = null;
        }
      }

      for (let i = this.fadingOutDecks.length - 1; i >= 0; i--) {
        const d = this.fadingOutDecks[i];
        d.env = Math.max(0, d.env - d.fadeRate * dt);
        this.applyDeckVolume(d);
        if (d.env <= 0.005) {
          this.disposeDeck(d);
          this.fadingOutDecks.splice(i, 1);
        } else {
          stillFading = true;
        }
      }

      if (this.lobbyAudio && !this.pageHidden) {
        if (Math.abs(this.lobbyEnv - this.lobbyTargetEnv) > 0.005) {
          stillFading = true;
          const step = this.lobbyFadeRate * dt;
          if (this.lobbyEnv < this.lobbyTargetEnv) {
            this.lobbyEnv = Math.min(this.lobbyTargetEnv, this.lobbyEnv + step);
          } else {
            this.lobbyEnv = Math.max(this.lobbyTargetEnv, this.lobbyEnv - step);
          }
          this.lobbyAudio.volume = Math.max(0, Math.min(1, this.lobbyEnv)) * LOBBY_TARGET_VOLUME;
        } else if (this.lobbyEnv !== this.lobbyTargetEnv) {
          this.lobbyEnv = this.lobbyTargetEnv;
          this.lobbyAudio.volume = Math.max(0, Math.min(1, this.lobbyEnv)) * LOBBY_TARGET_VOLUME;
        }
        if (!this.lobbyWanted && this.lobbyEnv <= 0.005 && !this.lobbyAudio.paused) {
          this.lobbyAudio.pause();
        }
      }

      if (!stillFading && this.fadeTimer !== null) {
        window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, 16);
  }

  private ensureLobbyAudio(): HTMLAudioElement {
    if (!this.lobbyAudio) {
      this.lobbySrcUrl = this.customLobbyUrl ?? DEFAULT_LOBBY_MUSIC_URL;
      const audio = new Audio(this.lobbySrcUrl);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      this.lobbyAudio = audio;
    }
    return this.lobbyAudio;
  }

  private detachLobbyUnlockListeners(): void {
    if (!this.lobbyUnlockBound) return;
    window.removeEventListener('pointerdown', this.lobbyUnlockBound);
    window.removeEventListener('keydown', this.lobbyUnlockBound);
    this.lobbyUnlockBound = null;
  }

  private attachLobbyUnlockListeners(): void {
    if (this.lobbyUnlockBound || this.pageHidden) return;
    const retry = () => {
      if (
        this.pageHidden ||
        (typeof document !== 'undefined' && document.hidden) ||
        !this.lobbyWanted ||
        this.muted ||
        !this.musicEnabled
      ) {
        this.detachLobbyUnlockListeners();
        return;
      }
      const audio = this.ensureLobbyAudio();
      void audio
        .play()
        .then(() => {
          this.detachLobbyUnlockListeners();
        })
        .catch(() => {
          // Keep listener until browser grants audio playback
        });
    };
    this.lobbyUnlockBound = retry;
    window.addEventListener('pointerdown', retry);
    window.addEventListener('keydown', retry);
  }

  public startLobbyMusic(): void {
    this.lobbyWanted = true;
    if (
      this.muted ||
      !this.musicEnabled ||
      this.pageHidden ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }
    const audio = this.ensureLobbyAudio();
    this.lobbyTargetEnv = 1;
    this.lobbyFadeRate = 1 / 0.65;
    if (audio.paused) {
      this.lobbyEnv = Math.max(0.001, this.lobbyEnv);
      audio.volume = this.lobbyEnv * LOBBY_TARGET_VOLUME;
      void audio
        .play()
        .then(() => {
          this.detachLobbyUnlockListeners();
        })
        .catch(() => {
          this.attachLobbyUnlockListeners();
        });
    }
    this.ensureFadeLoop();
  }

  public stopLobbyMusic(immediate = false): void {
    this.lobbyWanted = false;
    this.detachLobbyUnlockListeners();
    if (!this.lobbyAudio) {
      this.lobbyEnv = 0;
      this.lobbyTargetEnv = 0;
      return;
    }
    if (immediate) {
      this.lobbyEnv = 0;
      this.lobbyTargetEnv = 0;
      this.lobbyAudio.volume = 0;
      this.lobbyAudio.pause();
      return;
    }
    this.lobbyTargetEnv = 0;
    this.lobbyFadeRate = 1 / 0.45;
    this.ensureFadeLoop();
  }

  public pauseMusic(): void {
    this.stopProceduralMusic();
    this.phonkPaused = true;
    if (this.activeDeck) {
      this.activeDeck.audio.pause();
    }
    while (this.fadingOutDecks.length > 0) {
      const d = this.fadingOutDecks.pop()!;
      this.disposeDeck(d);
    }
  }

  public stopMusic(resetPhonk = true): void {
    this.stopProceduralMusic();
    if (resetPhonk) {
      this.phonkActive = false;
      this.phonkPaused = false;
      this.currentPhonkIndex = -1;
      if (this.activeDeck) {
        const d = this.activeDeck;
        this.activeDeck = null;
        if (this.muted || !this.musicEnabled) {
          this.disposeDeck(d);
        } else {
          d.stopping = true;
          d.targetEnv = 0;
          d.fadeRate = 1 / 0.45;
          this.fadingOutDecks.push(d);
          this.ensureFadeLoop();
        }
      }
    } else {
      this.pauseMusic();
    }
  }

  private playMarimbaNote(
    freq: number,
    startTime: number,
    volume: number,
    duration: number,
    dest?: AudioNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(dest ?? this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playBassNote(
    freq: number,
    startTime: number,
    volume: number,
    duration: number,
    dest?: AudioNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(dest ?? this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private ensureReady(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    return this.ctx;
  }

  public playJump(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playDoubleJump(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playDash(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playLand(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBounce(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.24);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  public playCoin(combo = 0): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(combo, 10) * 35;
    const f1 = 987.77 + pitchBoost;
    const f2 = 1318.51 + pitchBoost;

    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(f1, now);
    g1.gain.setValueAtTime(0.12, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc1.connect(g1);
    g1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.1);

    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f2, now + 0.06);
    g2.gain.setValueAtTime(0.13, now + 0.06);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc2.connect(g2);
    g2.connect(ctx.destination);
    osc2.start(now + 0.06);
    osc2.stop(now + 0.23);
  }

  public playPowerUp(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.065;
      this.playMarimbaNote(f, t, 0.15, 0.22);
    });
  }

  public playCheckpoint(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      const t = now + i * 0.07;
      this.playMarimbaNote(f, t, 0.16, 0.28);
    });
  }

  public playHit(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.22);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playShieldPop(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.2);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playSplash(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = ctx.sampleRate * 0.25;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playLevelWin(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const fanfare = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.09, d: 0.16 },
      { f: 783.99, t: 0.18, d: 0.18 },
      { f: 1046.5, t: 0.28, d: 0.42 },
      { f: 880.0, t: 0.44, d: 0.16 },
      { f: 1046.5, t: 0.56, d: 0.55 },
      { f: 1318.51, t: 0.58, d: 0.55 },
    ];
    fanfare.forEach((n) => {
      this.playMarimbaNote(n.f, now + n.t, 0.2, n.d);
    });
  }

  public playThunder(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Initial sharp lightning crack + 2.2s deep rolling thunder rumble
    const len = Math.floor(ctx.sampleRate * 2.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04; // warm brown-noise rumble
      const crack = t < 0.14 ? white * (1 - t / 0.14) * 0.65 : 0;
      const rollEnv = Math.exp(-t * 1.35) * (0.7 + 0.3 * Math.sin(t * 14));
      data[i] = (last * 3.4 * rollEnv + crack) * 0.75;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 1.8);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.15);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public setRainSound(active: boolean): void {
    if (!active || this.muted) {
      if (this.rainSource) {
        try {
          this.rainSource.stop();
        } catch {
          // ignore
        }
        this.rainSource.disconnect();
        this.rainSource = null;
      }
      if (this.rainGain) {
        this.rainGain.disconnect();
        this.rainGain = null;
      }
      return;
    }

    if (this.rainSource) return;
    const ctx = this.ensureReady();
    if (!ctx) return;

    const len = Math.floor(ctx.sampleRate * 2.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 0.8);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.rainSource = src;
    this.rainGain = gain;
  }

  public playButton(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playMarimbaNote(740, now, 0.09, 0.09);
  }

  public dispose(): void {
    this.detachLifecycleListeners();
    this.stopProceduralMusic();
    this.phonkActive = false;
    this.phonkPaused = false;
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.activeDeck) {
      this.disposeDeck(this.activeDeck);
      this.activeDeck = null;
    }
    while (this.fadingOutDecks.length > 0) {
      this.disposeDeck(this.fadingOutDecks.pop()!);
    }
    if (this.bgmGain) {
      this.bgmGain.disconnect();
      this.bgmGain = null;
    }
    this.stopPreviewTrack();
    this.stopLobbyMusic(true);
    if (this.lobbyAudio) {
      try {
        this.lobbyAudio.pause();
        this.lobbyAudio.removeAttribute('src');
        this.lobbyAudio.load();
      } catch {
        // ignore
      }
      this.lobbyAudio = null;
    }
    this.setRainSound(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
