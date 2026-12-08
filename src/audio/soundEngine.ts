import { localizeMusicTitle } from '../core/i18n';
import { createPlatformAudioContext } from '../platform/platformAdapter';
import type { FaceType, FailReason, Locale, MusicSceneState, ThemeId } from '../core/types';

/**
 * 音乐曲目编曲谱面（每小节 8 个八分音符，4 小节循环 = 32 步）：
 * - midi 音高编号（0 表示休止符），通过 440 * 2^((m-69)/12) 精确转频
 * - 真正原创的抒情疗愈旋律 + 丰富 maj9/m9/add9 和声 + 低音大提琴根音 + 律动织体
 */
interface MusicSuite {
  readonly title: string;
  readonly bpm: number;
  readonly chords: readonly (readonly number[])[]; // 4 小节和弦 MIDI
  readonly bass: readonly number[]; // 4 小节根音 MIDI
  readonly melody: readonly number[]; // 32 步主旋律（八分音符）
  readonly arp: readonly number[]; // 16 步竖琴/卡林巴律动（十六/八分交替）
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const TITLE_SUITE: MusicSuite = {
  title: '《方寸圣殿序曲》',
  bpm: 72,
  chords: [
    [60, 64, 67, 71, 74], // Cmaj9
    [57, 60, 64, 67, 71], // Am9
    [53, 57, 60, 64, 67], // Fmaj9
    [55, 59, 62, 67, 69], // G6/9
  ],
  bass: [48, 45, 41, 43],
  melody: [
    76, 0, 74, 71, 72, 0, 67, 0,
    72, 0, 76, 79, 76, 0, 74, 0,
    72, 0, 69, 72, 76, 0, 74, 72,
    74, 0, 71, 0, 67, 0, 0, 0,
  ],
  arp: [67, 71, 74, 76, 64, 67, 71, 72, 60, 64, 67, 72, 62, 67, 71, 74],
};

const THEME_SUITES: Record<ThemeId, MusicSuite> = {
  dawn: {
    title: '《晨曦初照 · 浮岛回响》',
    bpm: 78,
    chords: [
      [60, 64, 67, 74], // Cadd9
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 67], // Gadd9
    ],
    bass: [48, 45, 41, 43],
    melody: [
      72, 0, 74, 76, 79, 0, 76, 74,
      72, 0, 69, 72, 76, 0, 0, 0,
      77, 0, 76, 74, 72, 0, 69, 72,
      74, 0, 76, 74, 71, 0, 67, 0,
    ],
    arp: [64, 67, 72, 74, 60, 64, 67, 72, 57, 60, 64, 69, 59, 62, 67, 71],
  },
  oasis: {
    title: '《风吟绿洲 · 弹跃长风》',
    bpm: 84,
    chords: [
      [62, 66, 69, 76], // Dadd9
      [59, 62, 66, 69], // Bm7
      [55, 59, 62, 66], // Gmaj7
      [57, 61, 64, 69], // Aadd9
    ],
    bass: [50, 47, 43, 45],
    melody: [
      74, 76, 78, 0, 81, 0, 78, 76,
      74, 0, 71, 74, 78, 0, 76, 0,
      79, 0, 78, 76, 74, 0, 71, 69,
      73, 0, 76, 74, 73, 0, 69, 0,
    ],
    arp: [66, 69, 74, 76, 62, 66, 69, 74, 59, 62, 66, 71, 61, 64, 69, 73],
  },
  ember: {
    title: '《炽焰圣坛 · 薪火漫燃》',
    bpm: 76,
    chords: [
      [57, 60, 64, 69], // Am
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 67], // G
      [52, 55, 59, 64], // Em7
    ],
    bass: [45, 41, 43, 40],
    melody: [
      69, 0, 72, 74, 76, 0, 74, 72,
      69, 0, 67, 69, 72, 0, 0, 0,
      74, 0, 76, 79, 76, 0, 74, 71,
      72, 0, 71, 69, 64, 0, 0, 0,
    ],
    arp: [60, 64, 69, 72, 57, 60, 64, 69, 59, 62, 67, 71, 55, 59, 64, 67],
  },
  glacier: {
    title: '《镜面冰原 · 霜晶协奏》',
    bpm: 70,
    chords: [
      [60, 63, 67, 70], // Cm7
      [56, 60, 63, 67], // Abmaj7
      [58, 62, 65, 70], // Bbadd9
      [55, 58, 62, 67], // Gm7
    ],
    bass: [48, 44, 46, 43],
    melody: [
      75, 0, 74, 72, 79, 0, 75, 0,
      72, 0, 75, 79, 77, 0, 75, 0,
      74, 0, 77, 75, 74, 0, 70, 72,
      74, 0, 70, 0, 67, 0, 0, 0,
    ],
    arp: [63, 67, 72, 75, 60, 63, 67, 72, 62, 65, 70, 74, 58, 62, 67, 70],
  },
  twilight: {
    title: '《碑谷秘境 · 暮色星图》',
    bpm: 74,
    chords: [
      [59, 63, 66, 73], // Badd9
      [56, 59, 63, 66], // G#m7
      [52, 56, 59, 63], // Emaj7
      [54, 58, 61, 66], // F#add9
    ],
    bass: [47, 44, 40, 42],
    melody: [
      75, 0, 73, 71, 78, 0, 75, 73,
      71, 0, 68, 71, 75, 0, 0, 0,
      76, 0, 75, 73, 71, 0, 68, 66,
      73, 0, 75, 73, 70, 0, 66, 0,
    ],
    arp: [63, 66, 71, 73, 59, 63, 66, 71, 56, 59, 63, 68, 58, 61, 66, 70],
  },
  celestial: {
    title: '《方寸穹顶 · 天穹终章》',
    bpm: 80,
    chords: [
      [60, 64, 67, 71, 74], // Cmaj9
      [57, 60, 64, 67, 74], // Am11
      [53, 57, 60, 64, 69], // Fmaj9
      [55, 59, 62, 67, 71], // Gmaj9
    ],
    bass: [48, 45, 41, 43],
    melody: [
      79, 0, 76, 79, 83, 0, 79, 76,
      74, 0, 76, 72, 76, 0, 79, 0,
      81, 0, 79, 76, 74, 0, 72, 74,
      76, 0, 79, 83, 84, 0, 0, 0,
    ],
    arp: [67, 71, 74, 79, 64, 67, 72, 76, 60, 64, 69, 72, 62, 67, 71, 74],
  },
};

/**
 * 遵循 audio-design 规范的总线混音与自适应动态配乐引擎：
 * - 完整混音树：Master(含安全限幅器) ← { MusicDuck ← MusicBus ← (Bed + Melody + Pulse), SfxBus, UiBus }
 * - 平方感知音量曲线（0..1 滑块平滑自然，0 为真正静音）
 * - 独立 MusicDuck 闪避总线：胜利欢呼或关键机关触发时自然压低音乐而不覆盖玩家音量滑块
 * - 基于 ctx.currentTime 前瞻调度（80ms 节拍器 + 0.22s 前瞻）实现零漂移乐句与小节边界无缝切曲
 * - 3 层垂直自适应织体：标题序曲铺底 → 进关淡入主旋律 → 解谜进行/无尽试炼淡入律动织体
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;

  private musicBus: GainNode | null = null;
  private musicDuckBus: GainNode | null = null;
  private bedStem: GainNode | null = null;
  private melodyStem: GainNode | null = null;
  private pulseStem: GainNode | null = null;

  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private sharedNoiseBuffer: AudioBuffer | null = null;

  private sfxMuted = false;
  private bgmMuted = false;
  private adSuspended = false;
  private platformMuted = false;
  private bgmVolume = 0.78;
  private sfxVolume = 0.85;

  private currentTheme: ThemeId = 'dawn';
  private pendingTheme: ThemeId | null = null;
  private musicState: MusicSceneState = 'title';
  private intensity = 0; // 0: 标题静谧, 1: 进关旋律, 2: 解谜律动/无尽模式

  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private duckReleaseTimer = 0;

  get isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  get isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  get currentBgmVolume(): number {
    return this.bgmVolume;
  }

  get currentSfxVolume(): number {
    return this.sfxVolume;
  }

  getNowPlayingTitle(locale: Locale = 'zh'): string {
    if (this.musicState === 'title') {
      return localizeMusicTitle('title', TITLE_SUITE.title, locale);
    }
    const themeKey = this.pendingTheme ?? this.currentTheme;
    return localizeMusicTitle(themeKey, THEME_SUITES[themeKey].title, locale);
  }

  applySettings(opts: {
    bgmEnabled: boolean;
    sfxEnabled: boolean;
    bgmVolume: number;
    sfxVolume: number;
  }): void {
    this.bgmMuted = !opts.bgmEnabled;
    this.sfxMuted = !opts.sfxEnabled;
    this.bgmVolume = Math.max(0, Math.min(1, opts.bgmVolume));
    this.sfxVolume = Math.max(0, Math.min(1, opts.sfxVolume));
    this.syncBusGains();
  }

  setBgmVolume(vol01: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol01));
    if (this.bgmVolume > 0 && this.bgmMuted) {
      this.bgmMuted = false;
    }
    this.syncBusGains();
  }

  setSfxVolume(vol01: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol01));
    if (this.sfxVolume > 0 && this.sfxMuted) {
      this.sfxMuted = false;
    }
    this.syncBusGains();
  }

  setTheme(theme: ThemeId): void {
    if (theme === this.currentTheme) {
      this.pendingTheme = null;
      return;
    }
    // 若正在播放音乐，则在下一小节边界平滑切主题（Horizontal Re-Sequencing）
    if (this.ctx && this.ctx.state === 'running' && this.schedulerTimer !== null) {
      this.pendingTheme = theme;
    } else {
      this.currentTheme = theme;
      this.pendingTheme = null;
    }
  }

  setMusicState(state: MusicSceneState, intensityLevel?: number): void {
    this.musicState = state;
    if (intensityLevel !== undefined) {
      this.intensity = Math.max(0, Math.min(2, intensityLevel));
    } else {
      this.intensity = state === 'title' ? 0 : 1;
    }
    this.syncStemGains();
  }

  setIntensity(level: 0 | 1 | 2): void {
    if (this.intensity === level) return;
    this.intensity = level;
    this.syncStemGains();
  }

  toggleSfx(): boolean {
    this.sfxMuted = !this.sfxMuted;
    this.syncBusGains();
    return this.sfxMuted;
  }

  toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    this.syncBusGains();
    if (!this.bgmMuted) {
      this.unlockAndStartBgm();
    }
    return this.bgmMuted;
  }

  unlockAndStartBgm(): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    if (this.schedulerTimer === null) {
      this.nextStepTime = ctx.currentTime + 0.08;
      this.stepIndex = 0;
      this.schedulerTick();
      this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 80);
    }
  }

  /** 平台级强制静音（如 CrazyGames 底栏静音按钮），优先级高于局内音量开关 */
  setPlatformMuted(muted: boolean): void {
    if (this.platformMuted === muted) return;
    this.platformMuted = muted;
    if (!this.ctx) return;
    this.syncBusGains();
    if (muted && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    } else if (!muted && !this.adSuspended && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /** 广告播放期间临时静音挂起全部总线，广告结束后无损恢复玩家原音量设置 */
  setAdSuspended(suspended: boolean): void {
    if (this.adSuspended === suspended) return;
    this.adSuspended = suspended;
    if (!this.ctx) return;
    if (suspended) {
      this.syncBusGains();
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else {
      if (!this.platformMuted && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.syncBusGains();
    }
  }

  private perceptualGain(vol01: number, muted: boolean): number {
    if (this.adSuspended || this.platformMuted || muted || vol01 <= 0.001) return 0.0001;
    // 平方映射让 0..1 滑块符合人耳对数响度感知（audio-design 规范）
    return Math.max(0.0001, vol01 * vol01);
  }

  private syncBusGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.musicBus) {
      const target = this.perceptualGain(this.bgmVolume, this.bgmMuted) * 0.85;
      this.musicBus.gain.setTargetAtTime(target, now, 0.08);
    }
    if (this.sfxBus) {
      const target = this.perceptualGain(this.sfxVolume, this.sfxMuted) * 0.92;
      this.sfxBus.gain.setTargetAtTime(target, now, 0.04);
    }
    if (this.uiBus) {
      const target = this.perceptualGain(this.sfxVolume, this.sfxMuted) * 0.72;
      this.uiBus.gain.setTargetAtTime(target, now, 0.04);
    }
  }

  private syncStemGains(): void {
    if (!this.ctx || !this.bedStem || !this.melodyStem || !this.pulseStem) return;
    const now = this.ctx.currentTime;
    this.bedStem.gain.setTargetAtTime(1.0, now, 0.35);
    // 标题屏保留柔和旋律微声（0.55），进关提至满载（1.0）
    this.melodyStem.gain.setTargetAtTime(this.musicState === 'title' ? 0.58 : 1.0, now, 0.45);
    // 律动竖琴/沙槌层在进入解谜推进（intensity >= 2）时丝滑淡入
    this.pulseStem.gain.setTargetAtTime(this.intensity >= 2 ? 0.95 : 0.0001, now, 0.65);
  }

  /** 独立闪避总线（MusicDuck）：不覆盖玩家 Music 滑块，平滑压低后恢复 */
  private duckMusic(dipGain = 0.42, holdMs = 750): void {
    if (!this.ctx || !this.musicDuckBus) return;
    const now = this.ctx.currentTime;
    this.musicDuckBus.gain.setTargetAtTime(dipGain, now, 0.04);
    window.clearTimeout(this.duckReleaseTimer);
    this.duckReleaseTimer = window.setTimeout(() => {
      if (this.ctx && this.musicDuckBus) {
        this.musicDuckBus.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.35);
      }
    }, holdMs);
  }

  private ensureContext(allowWhenSfxMuted = false): AudioContext | null {
    if (this.platformMuted) return null;
    if (!allowWhenSfxMuted && (this.sfxMuted || this.sfxVolume <= 0.001)) return null;
    if (!this.ctx) {
      const created = createPlatformAudioContext();
      if (!created) return null;
      this.ctx = created;
      this.setupMasterBuses(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private setupMasterBuses(ctx: AudioContext): void {
    // Master 安全限幅器：防止多声部叠加削波失真（留足 headroom）
    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -4;
    this.masterLimiter.knee.value = 10;
    this.masterLimiter.ratio.value = 6;
    this.masterLimiter.attack.value = 0.004;
    this.masterLimiter.release.value = 0.18;

    const masterOut = ctx.createGain();
    masterOut.gain.value = 0.9;
    this.masterLimiter.connect(masterOut);
    masterOut.connect(ctx.destination);

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.85;
    this.dryBus.connect(this.masterLimiter);

    const convolver = ctx.createConvolver();
    convolver.buffer = this.buildWarmReverbIR(ctx, 1.15, 2.4);

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.value = 3300;

    this.wetBus = ctx.createGain();
    this.wetBus.gain.value = 0.38;
    this.wetBus.connect(convolver);
    convolver.connect(reverbFilter);
    reverbFilter.connect(this.masterLimiter);

    // Music 总线链：Stems → MusicBus(用户滑块) → MusicDuck(闪避) → Dry + Wet
    this.musicDuckBus = ctx.createGain();
    this.musicDuckBus.gain.value = 1.0;
    this.musicDuckBus.connect(this.dryBus);
    this.musicDuckBus.connect(this.wetBus);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.perceptualGain(this.bgmVolume, this.bgmMuted) * 0.85;
    this.musicBus.connect(this.musicDuckBus);

    this.bedStem = ctx.createGain();
    this.melodyStem = ctx.createGain();
    this.pulseStem = ctx.createGain();
    this.bedStem.connect(this.musicBus);
    this.melodyStem.connect(this.musicBus);
    this.pulseStem.connect(this.musicBus);
    this.syncStemGains();

    // SFX 与 UI 总线
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.perceptualGain(this.sfxVolume, this.sfxMuted) * 0.92;
    this.sfxBus.connect(this.dryBus);

    this.uiBus = ctx.createGain();
    this.uiBus.gain.value = this.perceptualGain(this.sfxVolume, this.sfxMuted) * 0.72;
    this.uiBus.connect(this.dryBus);

    // 预烘焙 0.36s 共享白噪缓冲区（零 GC）
    const nLen = Math.floor(ctx.sampleRate * 0.36);
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      nData[i] = Math.random() * 2 - 1;
    }
    this.sharedNoiseBuffer = nBuf;
  }

  private buildWarmReverbIR(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.66 + white * 0.34;
        data[i] = lp * env;
      }
    }
    return buffer;
  }

  /** 基于 AudioContext.currentTime 的高精度前瞻编曲调度器 */
  private schedulerTick(): void {
    if (
      document.hidden ||
      this.bgmMuted ||
      this.bgmVolume <= 0.001 ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.08;
      return;
    }

    const ctx = this.ctx;
    const lookahead = 0.24;
    if (this.nextStepTime < ctx.currentTime - 0.15) {
      this.nextStepTime = ctx.currentTime + 0.05;
    }

    while (this.nextStepTime < ctx.currentTime + lookahead) {
      this.scheduleMusicalStep(ctx, this.stepIndex, this.nextStepTime);
      const suite = this.getActiveSuite();
      const eighthSec = 60 / suite.bpm / 2; // 每个步进 = 1 个八分音符
      this.nextStepTime += eighthSec;
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  }

  private getActiveSuite(): MusicSuite {
    if (this.musicState === 'title') return TITLE_SUITE;
    return THEME_SUITES[this.currentTheme];
  }

  private scheduleMusicalStep(ctx: AudioContext, step: number, time: number): void {
    // 小节边界（每 8 个八分音符 = 1 小节）安全响应主题切换
    if (step % 8 === 0 && this.pendingTheme) {
      this.currentTheme = this.pendingTheme;
      this.pendingTheme = null;
    }

    const suite = this.getActiveSuite();
    const eighthSec = 60 / suite.bpm / 2;
    const barIndex = Math.floor(step / 8) % suite.chords.length;

    // Layer 0 (BedStem): 小节首拍触发温暖弦乐铺底和弦 + 浑厚大提琴低音根音
    if (step % 8 === 0 && this.bedStem) {
      const barDur = eighthSec * 8;
      const chord = suite.chords[barIndex]!;
      for (let i = 0; i < chord.length; i++) {
        this.scheduleWarmPad(ctx, midiToHz(chord[i]!), time + i * 0.025, barDur * 1.06, 0.032);
      }
      const bassMidi = suite.bass[barIndex]!;
      this.scheduleWarmBass(ctx, midiToHz(bassMidi), time, barDur * 0.96, 0.068);
    }

    // Layer 1 (MelodyStem): 原创抒情羊毛毡钢琴 / 柔钟主旋律
    const melMidi = suite.melody[step % suite.melody.length] ?? 0;
    if (melMidi > 0 && this.melodyStem) {
      const accent = step % 4 === 0 ? 1.0 : 0.82;
      this.scheduleFeltPiano(ctx, midiToHz(melMidi), time, eighthSec * 3.1, 0.056 * accent);
    }

    // Layer 2 (PulseStem): 解谜律动卡林巴/竖琴分解和弦 + 轻柔木质节拍点
    if (this.pulseStem) {
      if (step % 2 === 0) {
        const arpMidi = suite.arp[(step / 2) % suite.arp.length]!;
        this.scheduleKalimbaPluck(ctx, midiToHz(arpMidi), time, eighthSec * 1.9, 0.034);
      }
      if (step % 4 === 2) {
        this.scheduleSoftBrush(ctx, time, 0.016);
      }
    }
  }

  private scheduleWarmPad(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    vol: number,
  ): void {
    if (!this.bedStem) return;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time); // 轻微失谐营造丰润合唱感

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(860, time);
    filter.frequency.linearRampToValueAtTime(1240, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(760, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + Math.min(0.65, dur * 0.3));
    gain.gain.setValueAtTime(vol * 0.88, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.bedStem);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  private scheduleWarmBass(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    vol: number,
  ): void {
    if (!this.bedStem) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(290, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bedStem);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  /** 温暖羊毛毡钢琴音色（基音正弦 + 柔泛音三角 + 动态低通包络） */
  private scheduleFeltPiano(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    vol: number,
  ): void {
    if (!this.melodyStem) return;
    const fund = ctx.createOscillator();
    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    fund.type = 'triangle';
    fund.frequency.setValueAtTime(freq, time);
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 2, time);
    overGain.gain.setValueAtTime(0.24, time);
    overGain.gain.exponentialRampToValueAtTime(0.02, time + dur * 0.45);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);
    filter.frequency.exponentialRampToValueAtTime(680, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(vol * 0.28, time + dur * 0.42);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    fund.connect(filter);
    over.connect(overGain);
    overGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.melodyStem);

    fund.start(time);
    over.start(time);
    fund.stop(time + dur + 0.05);
    over.stop(time + dur + 0.05);
  }

  private scheduleKalimbaPluck(
    ctx: AudioContext,
    freq: number,
    time: number,
    dur: number,
    vol: number,
  ): void {
    if (!this.pulseStem) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    gain.connect(this.pulseStem);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private scheduleSoftBrush(ctx: AudioContext, time: number, vol: number): void {
    if (!this.sharedNoiseBuffer || !this.pulseStem) return;
    const src = ctx.createBufferSource();
    src.buffer = this.sharedNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(4200, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.pulseStem);
    src.start(time, 0, 0.1);
  }

  private jitter(): number {
    return 0.96 + Math.random() * 0.08;
  }

  // ==================== 精致 Apple UI 微交互音效 ====================

  playUiTap(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const j = this.jitter();
    this.uiTone(ctx, 'sine', 780 * j, 620 * j, 0.045, 0.09, now);
  }

  playUiSwitch(enabled: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    if (enabled) {
      this.uiTone(ctx, 'sine', 540, 820, 0.07, 0.1, now);
    } else {
      this.uiTone(ctx, 'sine', 720, 440, 0.07, 0.09, now);
    }
  }

  playUiSheet(open: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    if (open) {
      this.uiTone(ctx, 'triangle', 380, 560, 0.11, 0.065, now);
    } else {
      this.uiTone(ctx, 'triangle', 500, 340, 0.09, 0.055, now);
    }
  }

  playStarChime(starIndex: 1 | 2 | 3): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const freqs = [880, 1108.73, 1318.51];
    const f = freqs[starIndex - 1] ?? 880;
    this.tone(ctx, 'sine', f, f * 1.005, 0.36, 0.1, now, 0.85);
  }

  private uiTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    startTime: number,
  ): void {
    if (!this.uiBus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.uiBus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // ==================== 物理材质与机关拟音 ====================

  playRoll(bottomFace: FaceType): void {
    this.unlockAndStartBgm();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const j = this.jitter();

    if (bottomFace === 'iron') {
      this.tone(ctx, 'triangle', 148 * j, 74 * j, 0.16, 0.24, now, 0.45);
      this.tone(ctx, 'sine', 640 * j, 590 * j, 0.22, 0.08, now, 0.7);
      this.tone(ctx, 'sine', 1290 * j, 1180 * j, 0.14, 0.035, now, 0.8);
      this.noiseBurst(ctx, 0.045, 700, 0.08, now);
    } else if (bottomFace === 'ice') {
      this.tone(ctx, 'sine', 1046 * j, 1340 * j, 0.14, 0.08, now, 0.85);
      this.tone(ctx, 'sine', 1568 * j, 1620 * j, 0.18, 0.045, now + 0.015, 0.9);
      this.tone(ctx, 'triangle', 310 * j, 180 * j, 0.09, 0.12, now, 0.3);
    } else if (bottomFace === 'fire') {
      this.tone(ctx, 'triangle', 255 * j, 138 * j, 0.12, 0.17, now, 0.4);
      this.noiseBurst(ctx, 0.11, 950, 0.075, now);
    } else if (bottomFace === 'spring') {
      this.tone(ctx, 'sine', 230 * j, 360 * j, 0.09, 0.16, now, 0.4);
      this.tone(ctx, 'triangle', 460 * j, 520 * j, 0.07, 0.05, now + 0.02, 0.5);
    } else {
      this.tone(ctx, 'triangle', 360 * j, 182 * j, 0.095, 0.2, now, 0.35);
      this.tone(ctx, 'sine', 690 * j, 490 * j, 0.06, 0.07, now, 0.45);
      this.noiseBurst(ctx, 0.03, 1400, 0.05, now);
    }
  }

  playSpringLeap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const j = this.jitter();
    this.tone(ctx, 'sine', 210 * j, 740 * j, 0.25, 0.19, now, 0.55);
    this.tone(ctx, 'triangle', 330 * j, 990 * j, 0.2, 0.085, now + 0.025, 0.65);
    this.noiseBurst(ctx, 0.14, 1800, 0.04, now + 0.05);
  }

  playSlide(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, 0.22, 3200, 0.065, now);
    this.tone(ctx, 'sine', 1175, 1568, 0.2, 0.055, now, 0.9);
  }

  playMelt(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, 0.28, 1350, 0.13, now);
    this.tone(ctx, 'sine', 520, 240, 0.24, 0.09, now, 0.6);
    this.tone(ctx, 'triangle', 784, 587, 0.18, 0.05, now + 0.05, 0.75);
  }

  playFreeze(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1046.5, 1318.5, 1568, 2093].forEach((freq, i) => {
      this.tone(ctx, 'sine', freq, freq * 1.02, 0.28, 0.08, now + i * 0.042, 0.95);
    });
  }

  playSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckMusic(0.65, 420);
    this.noiseBurst(ctx, 0.26, 260, 0.14, now);
    this.tone(ctx, 'triangle', 175, 98, 0.16, 0.22, now, 0.5);
    this.tone(ctx, 'sine', 523.25, 659.25, 0.28, 0.11, now + 0.06, 0.85);
    this.tone(ctx, 'sine', 783.99, 783.99, 0.34, 0.08, now + 0.14, 0.9);
  }

  playBrazier(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckMusic(0.65, 420);
    this.noiseBurst(ctx, 0.34, 680, 0.15, now);
    this.tone(ctx, 'triangle', 329.63, 659.25, 0.3, 0.13, now + 0.03, 0.8);
    this.tone(ctx, 'sine', 493.88, 739.99, 0.36, 0.09, now + 0.1, 0.9);
  }

  playBlocked(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', 160, 105, 0.095, 0.16, now, 0.25);
  }

  playFail(reason: FailReason): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckMusic(0.55, 520);
    if (reason === 'glass') {
      [1680, 1240, 1980, 960, 1460].forEach((f, i) => {
        this.tone(ctx, 'triangle', f, f * 0.82, 0.11, 0.085, now + i * 0.022, 0.8);
      });
      this.noiseBurst(ctx, 0.14, 3800, 0.08, now);
    } else if (reason === 'water') {
      this.noiseBurst(ctx, 0.24, 1050, 0.12, now);
      this.tone(ctx, 'sine', 420, 150, 0.2, 0.15, now, 0.55);
      this.tone(ctx, 'sine', 260, 520, 0.11, 0.06, now + 0.07, 0.6);
    } else if (reason === 'spikes') {
      this.tone(ctx, 'sawtooth', 260, 115, 0.16, 0.1, now, 0.35);
      this.tone(ctx, 'triangle', 180, 92, 0.18, 0.14, now + 0.02, 0.4);
    } else {
      this.tone(ctx, 'sine', 340, 110, 0.28, 0.15, now, 0.6);
    }
  }

  playUndo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', 520, 360, 0.1, 0.1, now, 0.55);
  }

  playHint(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', 659.25, 880, 0.18, 0.1, now, 0.85);
    this.tone(ctx, 'sine', 987.77, 1318.5, 0.22, 0.06, now + 0.06, 0.9);
  }

  playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 过关欢呼时独立闪避总线优雅压低音乐 1.3s，不篡改玩家音量
    this.duckMusic(0.32, 1350);
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((freq, i) => {
      this.tone(ctx, 'sine', freq, freq, 0.78, 0.125, now + i * 0.085, 0.95);
      this.tone(ctx, 'triangle', freq * 2, freq * 2, 0.38, 0.032, now + i * 0.085, 0.95);
    });
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    startTime: number,
    reverbSend = 0.4,
  ): void {
    if (!this.sfxBus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.sfxBus);

    if (this.wetBus && reverbSend > 0) {
      const send = ctx.createGain();
      send.gain.value = reverbSend * this.perceptualGain(this.sfxVolume, this.sfxMuted);
      gain.connect(send);
      send.connect(this.wetBus);
    }

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private noiseBurst(
    ctx: AudioContext,
    duration: number,
    filterFreq: number,
    gainVal: number,
    startTime: number,
  ): void {
    if (!this.sharedNoiseBuffer || !this.sfxBus) return;
    const source = ctx.createBufferSource();
    source.buffer = this.sharedNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(1.1, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    if (this.wetBus) {
      const send = ctx.createGain();
      send.gain.value = 0.35 * this.perceptualGain(this.sfxVolume, this.sfxMuted);
      gain.connect(send);
      send.connect(this.wetBus);
    }
    source.start(startTime, 0, Math.min(duration + 0.02, 0.35));
  }

  dispose(): void {
    window.clearTimeout(this.duckReleaseTimer);
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
