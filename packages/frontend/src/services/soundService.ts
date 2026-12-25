// Load the installed Tone.js package on demand after an audio gesture.
let Tone: typeof import('tone') | undefined;

import { useClientStateStore } from '../stores/clientStateStore';

/**
 * Simple and pleasant sound service using Tone.js for game audio
 */
export class SoundService {
  private static instance: SoundService;

  // Audio state
  private isInitialized = false;
  private initialization?: Promise<void>;
  private unsubscribe?: () => void;
  private masterGain: any;
  private effectsGain: any;
  private ambientGain: any;
  private compressor: any;
  private musicEnabled = true;
  private generation = 0;
  private ambientRequested = false;
  private pendingNotes = new Set<ReturnType<typeof setTimeout>>();
  get ready(){return this.isInitialized;}
  private enabled = true;
  private masterVolume = 0.4; // Pleasant default volume
  private sfxVolume = 0.5;
  private musicVolume = 0.3;

  // Sound generators with pleasant profiles
  private clickSynth: any = null;
  private moveSynth: any = null;
  private successSynth: any = null;
  private errorSynth: any = null;
  private pickupSynth: any = null;
  private notificationSynth: any = null;
  private ambientSynth: any = null;

  // Audio context
  private masterMeter: any = null;

  // Ambient interval id so we can clear it on dispose
  private ambientIntervalId: number | null = null;

  constructor() {
    // Do NOT initialize Tone nodes here (must be created after user gesture / Tone.start()).
    // Constructor intentionally lightweight to avoid creating AudioNodes before user gesture.
  }

  /**
   * Create synths and connect them to master. Idempotent.
   */
  private initializeSynths(): void {
    if (typeof Tone === 'undefined') {
      console.warn('⚠️ Tone.js not loaded - sounds will be disabled');
      return;
    }

    // If synths already created, don't recreate
    if (this.clickSynth) return;

    try {
      // Initialize synths with pleasant, musical settings
      this.clickSynth = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: {
          attack: 0.01,
          decay: 0.1,
          sustain: 0.2,
          release: 0.3
        }
      });

      this.moveSynth = new Tone.MonoSynth({
        oscillator: { type: 'sine' },
        filter: { Q: 2, frequency: 300 },
        envelope: {
          attack: 0.02,
          decay: 0.3,
          sustain: 0.1,
          release: 0.4
        },
        filterEnvelope: {
          attack: 0.02,
          decay: 0.3,
          sustain: 0.2,
          release: 0.3,
          baseFrequency: 200,
          octaves: 3
        }
      });

      this.successSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sawtooth' },
        envelope: {
          attack: 0.02,
          decay: 0.2,
          sustain: 0.3,
          release: 0.8
        }
      });

      this.errorSynth = new Tone.AMSynth({
        harmonicity: 2,
        oscillator: { type: 'sawtooth' },
        envelope: {
          attack: 0.01,
          decay: 0.2,
          sustain: 0.2,
          release: 0.3
        },
        modulation: { type: 'square' },
        modulationEnvelope: {
          attack: 0.5,
          decay: 0.01,
          sustain: 0.1,
          release: 0.3
        }
      });

      this.pickupSynth = new Tone.FMSynth({
        harmonicity: 1.5,
        modulationIndex: 2,
        envelope: {
          attack: 0.01,
          decay: 0.2,
          sustain: 0.2,
          release: 0.4
        },
        modulationEnvelope: {
          attack: 0.01,
          decay: 0.2,
          sustain: 0.1,
          release: 0.4
        }
      });

      this.notificationSynth = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: {
          attack: 0.05,
          decay: 0.2,
          sustain: 0.4,
          release: 0.8
        }
      });

      this.ambientSynth = new Tone.PluckSynth({
        attackNoise: 1,
        dampening: 4000,
        resonance: 0.7
      });

      // Volume meter for monitoring
      this.masterMeter = new Tone.Meter();

      // Connect all synths to master output via meter
      this.connectToMaster();
    } catch (err) {
      console.error('❌ Error initializing synths:', err);
      // If synth creation fails, ensure we don't leave partially-initialized nodes
      this.dispose();
      throw err;
    }
  }

  private connectToMaster(): void {
    if (typeof Tone === 'undefined') return;

    this.masterGain = new Tone.Gain(this.masterVolume);
    this.effectsGain = new Tone.Gain(this.sfxVolume);
    this.ambientGain = new Tone.Gain(this.musicVolume);
    this.compressor = new Tone.Compressor({ratio:3,threshold:-24,release:0.25,attack:0.003,knee:30});
    for(const synth of [this.clickSynth,this.moveSynth,this.successSynth,this.errorSynth,this.pickupSynth,this.notificationSynth])synth.connect(this.effectsGain);
    this.ambientSynth.connect(this.ambientGain);
    this.effectsGain.connect(this.masterGain);
    this.ambientGain.connect(this.masterGain);
    this.masterGain.connect(this.compressor);
    this.compressor.connect(Tone.Destination);
    this.compressor.connect(this.masterMeter);
  }

  /** Initialize only from an explicit audio gesture; propagate failures to UI. */
  initialize(): Promise<void> {
    if(this.isInitialized)return Promise.resolve();
    if(this.initialization)return this.initialization;
    const generation=this.generation;
    this.initialization=(async()=>{
      Tone ??= await import('tone');
      await Tone.start();
      if(generation!==this.generation)throw Error('Audio initialization cancelled');
      this.updateSettings();
      this.initializeSynths();
      this.isInitialized=true;
      this.unsubscribe=useClientStateStore.subscribe((state,previous)=>{
        if(state.unifiedSettings.audio!==previous.unifiedSettings.audio)this.updateSettings();
      });
      this.updateSettings();
    })().catch(error=>{if(generation===this.generation)this.dispose();throw error;}).finally(()=>{
      if(generation===this.generation)this.initialization=undefined;
    });
    return this.initialization;
  }

  /** Apply the actual client settings to the existing live mixer. */
  updateSettings(): void {
    const settings=useClientStateStore.getState().unifiedSettings.audio;
    const gain=(v:number,fallback:number)=>Math.max(0,Math.min(100,Number.isFinite(v)?v:fallback))/100;
    this.masterVolume=gain(settings.audioMasterVolume,80);
    this.sfxVolume=gain(settings.sfxVolume,70);
    this.musicVolume=gain(settings.musicVolume,60);
    this.enabled=settings.soundEnabled!==false;
    this.musicEnabled=settings.musicEnabled!==false;
    const set=(node:any,value:number)=>{if(node)node.gain.rampTo(value,0.025);};
    set(this.masterGain,this.enabled?this.masterVolume:0);
    set(this.effectsGain,this.sfxVolume);
    set(this.ambientGain,this.musicEnabled?this.musicVolume:0);
    if(!this.enabled){for(const timer of this.pendingNotes)clearTimeout(timer);this.pendingNotes.clear();}
    this.syncAmbient();
  }

  private later(fn:()=>void,delay:number){
    const timer=setTimeout(()=>{
      this.pendingNotes.delete(timer);
      if(this.isInitialized&&this.enabled){try{fn();}catch{/* disposed or unavailable */}}
    },delay);
    this.pendingNotes.add(timer);
  }

  // 🎵 SIMPLE BUT PLEASANT SOUND EFFECTS

  /**
   * Pleasant button/menu click sound
   */
  playClick(): void {
    if (!this.enabled || !this.isInitialized) return;

    if (!this.clickSynth || typeof this.clickSynth.triggerAttackRelease !== 'function') return;

    // Gentle ascending triangle wave
    this.clickSynth.triggerAttackRelease('C4', '16n');

    // Create a pleasant modulation after
    this.later(() => {
      try { this.clickSynth.triggerAttackRelease('E4', '32n'); } catch (e) { /* ignore */ }
    }, 60);
  }

  /**
   * Smooth player movement sound
   */
  playMove(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.moveSynth || typeof this.moveSynth.triggerAttackRelease !== 'function') return;

    // Gentle sine wave glide
    this.moveSynth.triggerAttackRelease('A3', '8n');
  }

  /**
   * Pleasant item pickup sound
   */
  playPickup(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.pickupSynth || typeof this.pickupSynth.triggerAttackRelease !== 'function') return;

    // Bright FM synthesis "bling"
    this.pickupSynth.triggerAttackRelease('C5', '16n');

    // Add harmonic
    this.later(() => {
      try { this.pickupSynth.triggerAttackRelease('G5', '16n'); } catch (e) { /* ignore */ }
    }, 40);
  }

  /**
   * Successful action completion
   */
  playSuccess(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.successSynth || typeof this.successSynth.triggerAttackRelease !== 'function') return;

    // Pleasant chord progression
    const notes = ['C4', 'E4', 'G4'];

    this.successSynth.triggerAttackRelease(notes, '8n');

    // Add a secondary chord
    this.later(() => {
      try {
        const highNotes = ['G5', 'B5', 'D6'];
        this.successSynth.triggerAttackRelease(highNotes, '4n');
      } catch (e) { /* ignore */ }
    }, 150);
  }

  /**
   * Level up or achievement sound
   */
  playLevelUp(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.successSynth || typeof this.successSynth.triggerAttackRelease !== 'function') return;

    // Majestic rising sequence
    const sequence = ['G3', 'C4', 'E4', 'G4', 'C5'];

    sequence.forEach((note, index) => {
      this.later(() => {
        try { this.successSynth.triggerAttackRelease(note, '16n'); } catch (e) { /* ignore */ }
      }, index * 80);
    });
  }

  /**
   * Player attack action
   */
  playAttack(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.errorSynth || typeof this.errorSynth.triggerAttackRelease !== 'function') return;

    // Aggressive but pleasant attack sound
    this.errorSynth.triggerAttackRelease('D3', '8n');
  }

  /**
   * Player damage taken
   */
  playDamage(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.errorSynth || typeof this.errorSynth.triggerAttackRelease !== 'function') return;

    // Tense but pleasant hurt sound
    this.errorSynth.triggerAttackRelease('F2', '8n');
  }

  /**
   * Error or invalid action
   */
  playError(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.errorSynth || typeof this.errorSynth.triggerAttackRelease !== 'function') return;

    // Gentle error sound - not harsh
    this.errorSynth.triggerAttackRelease('D2', '4n');
  }

  /**
   * Menu navigation
   */
  playNavigation(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.notificationSynth || typeof this.notificationSynth.triggerAttackRelease !== 'function') return;

    // Smooth navigation blip
    this.notificationSynth.triggerAttackRelease('A4', '32n');
  }

  /**
   * Ambient background melody (if enabled)
   *
   * Creates a single interval that is tracked and cleared on dispose.
   */
  playAmbient(): void {
    this.ambientRequested=true;
    this.syncAmbient();
  }

  private syncAmbient(){
    const active=this.ambientRequested&&this.isInitialized&&this.enabled&&this.musicEnabled&&this.musicVolume>0;
    if(!active){
      if(this.ambientIntervalId!==null)clearInterval(this.ambientIntervalId);
      this.ambientIntervalId=null;
      return;
    }
    if(this.ambientIntervalId!==null)return;
    const notes=['C4','F4','A4','D5'];
    const note=()=>{try{this.ambientSynth?.triggerAttack(notes[Math.floor(Math.random()*notes.length)],'+0',0.25);}catch{}};
    note();
    this.ambientIntervalId=window.setInterval(note,4000);
  }

  /**
   * New notification
   */
  playNotification(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.notificationSynth || typeof this.notificationSynth.triggerAttackRelease !== 'function') return;

    // Pleasant notification ping
    this.notificationSynth.triggerAttackRelease('E5', '8n');
  }

  /**
   * Healing or positive effect
   */
  playHeal(): void {
    if (!this.enabled || !this.isInitialized) return;
    if (!this.pickupSynth || typeof this.pickupSynth.triggerAttackRelease !== 'function') return;

    // Soothing healing sound
    this.pickupSynth.triggerAttackRelease('C4', '4n');
    this.later(()=>this.pickupSynth.triggerAttackRelease('A4','8n'),120);
  }

  /**
   * Get current audio levels for debugging
   */
  getLevels(): { master: number; enabled: boolean } {
    try {
      const masterValue = this.masterMeter && typeof this.masterMeter.getValue === 'function'
        ? (this.masterMeter.getValue() as number)
        : 0;
      return {
        master: masterValue,
        enabled: this.enabled
      };
    } catch (e) {
      return { master: 0, enabled: this.enabled };
    }
  }

  // Singleton pattern
  public static getInstance(): SoundService {
    if (!SoundService.instance) {
      SoundService.instance = new SoundService();
    }
    return SoundService.instance;
  }

  // Cleanup
  dispose(): void {
    this.generation++;
    this.initialization=undefined;
    this.unsubscribe?.();this.unsubscribe=undefined;
    this.ambientRequested=false;
    for(const timer of this.pendingNotes)clearTimeout(timer);
    this.pendingNotes.clear();
    // Clear ambient interval
    if (this.ambientIntervalId !== null) {
      try { clearInterval(this.ambientIntervalId); } catch (e) { /* ignore */ }
      this.ambientIntervalId = null;
    }

    // Dispose of all synths and meter defensively
    try {
      if (this.clickSynth && typeof this.clickSynth.dispose === 'function') {
        try { this.clickSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.moveSynth && typeof this.moveSynth.dispose === 'function') {
        try { this.moveSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.successSynth && typeof this.successSynth.dispose === 'function') {
        try { this.successSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.errorSynth && typeof this.errorSynth.dispose === 'function') {
        try { this.errorSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.pickupSynth && typeof this.pickupSynth.dispose === 'function') {
        try { this.pickupSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.notificationSynth && typeof this.notificationSynth.dispose === 'function') {
        try { this.notificationSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.ambientSynth && typeof this.ambientSynth.dispose === 'function') {
        try { this.ambientSynth.dispose(); } catch (e) { /* ignore */ }
      }
      if (this.masterMeter && typeof this.masterMeter.dispose === 'function') {
        try { this.masterMeter.dispose(); } catch (e) { /* ignore */ }
      }
    } finally {
      for(const node of [this.masterGain,this.effectsGain,this.ambientGain,this.compressor]){
        try{node?.dispose();}catch{}
      }
      this.masterGain=this.effectsGain=this.ambientGain=this.compressor=undefined;
      // Null out references
      this.clickSynth = null;
      this.moveSynth = null;
      this.successSynth = null;
      this.errorSynth = null;
      this.pickupSynth = null;
      this.notificationSynth = null;
      this.ambientSynth = null;
      this.masterMeter = null;
      this.isInitialized = false;
    }
  }
}

// Export singleton instance
export const soundService = SoundService.getInstance();

// Convenience functions for easy access
export const initializeSounds = () => soundService.initialize();
export const playClick = () => soundService.playClick();
export const playMove = () => soundService.playMove();
export const playPickup = () => soundService.playPickup();
export const playSuccess = () => soundService.playSuccess();
export const playLevelUp = () => soundService.playLevelUp();
export const playAttack = () => soundService.playAttack();
export const playDamage = () => soundService.playDamage();
export const playError = () => soundService.playError();
export const playNavigation = () => soundService.playNavigation();
export const playAmbient = () => soundService.playAmbient();
export const playNotification = () => soundService.playNotification();
export const playHeal = () => soundService.playHeal();
