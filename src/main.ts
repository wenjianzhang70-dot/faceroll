import './ui/styles.css';
import { SoundEngine } from './audio/soundEngine';
import { addPos } from './core/cubeMath';
import { generateEndlessLevel } from './core/endless';
import { computeStars, createInitialState, stepMove } from './core/engine';
import {
  detectDefaultLocale,
  getDirectionLabel,
  localizeEngineMessage,
} from './core/i18n';
import { getLevelById, LEVELS } from './core/levels';
import { solveFromState } from './core/solver';
import { SaveManager } from './core/storage';
import type { AppScreen, Direction, GameMode, LevelDef, Locale, WorldState } from './core/types';
import { InputController } from './input/inputController';
import { MONETIZATION_POLICY } from './platform/adConfig';
import {
  createPlatformStorageAdapter,
  detectPlatform,
  hasInterstitialAdSupport,
  hasRewardedAdSupport,
  initPlatformSdk,
  notifyPlatformEvent,
  showInterstitialAd,
  showRewardedAd,
  subscribePlatformMute,
  triggerPlatformHaptic,
  type AdLifecycleHooks,
} from './platform/platformAdapter';
import { SceneManager } from './render/sceneManager';
import { GameHud } from './ui/hud';

class CubeFlipApp {
  private sceneManager: SceneManager;
  private sound = new SoundEngine();
  private saveManager = new SaveManager(createPlatformStorageAdapter());
  private hud: GameHud;
  private input: InputController;

  private screen: AppScreen = 'title';
  private mode: GameMode = 'campaign';
  private locale: Locale = 'zh';
  private lastCampaignLevelId = 1;
  private endlessFloor = 1;
  private endlessVariant = 0;

  private level!: LevelDef;
  private state!: WorldState;
  private undoStack: WorldState[] = [];
  private busy = false;
  private adPlaying = false;
  private unsubscribePlatformMute: () => void = () => {};

  constructor() {
    const canvasRoot = document.getElementById('canvas-container')!;
    const uiRoot = document.getElementById('ui-root')!;

    const settings = this.saveManager.getSettings();
    const detectedPlatform = detectPlatform();
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    this.locale =
      urlLang === 'en' || urlLang === 'zh'
        ? urlLang
        : settings.locale ?? detectDefaultLocale(detectedPlatform);
    this.sound.applySettings(settings);
    this.endlessFloor = this.saveManager.getEndless().currentFloor;
    this.lastCampaignLevelId = this.saveManager.getNextRecommendedLevelId(LEVELS.length);

    this.sceneManager = new SceneManager(canvasRoot);
    this.sceneManager.setHighDpi(settings.highDpi);

    this.hud = new GameHud(
      uiRoot,
      {
        onStartAdventure: () => this.startAdventureFromTitle(),
        onReturnTitle: () => this.enterTitleScreen(),
        onMove: (dir) => void this.handleMove(dir),
        onUndo: () => this.handleUndo(),
        onReset: () => this.resetLevel(),
        onHint: () => void this.handleHint(),
        onRerollEndless: () => void this.rerollEndless(),
        onSwitchMode: (mode) => this.switchMode(mode),
        onSelectLevel: (id) => {
          this.mode = 'campaign';
          this.enterPlayingScreen();
          this.loadCampaignLevel(id, true);
        },
        onNextLevel: () => void this.loadNextLevel(),
        onToggleBgm: () => this.toggleBgm(),
        onToggleSfx: () => this.toggleSfx(),
        onQuickMuteToggle: () => this.quickMuteToggle(),
        onChangeBgmVolume: (v) => this.changeBgmVolume(v),
        onChangeSfxVolume: (v) => this.changeSfxVolume(v),
        onToggleHaptics: () => this.toggleHaptics(),
        onSetHighDpi: (enabled) => this.setHighDpi(enabled),
        onSetLocale: (loc) => this.setLocale(loc),
        onResetProgress: () => this.resetAllProgress(),
        onUiSound: (kind) => this.playUiFeedback(kind),
        onStarChime: (idx) => this.sound.playStarChime(idx),
        onModalStateChange: (open) => {
          if (this.screen === 'playing' && !this.state.won && !this.adPlaying) {
            notifyPlatformEvent(open ? 'gameplay_stop' : 'gameplay_start');
          }
        },
        getNowPlayingTitle: () => this.sound.getNowPlayingTitle(this.locale),
      },
      this.locale,
    );

    this.input = new InputController(canvasRoot, {
      onMove: (dir) => void this.handleMove(dir),
      onUndo: () => this.handleUndo(),
      onReset: () => this.resetLevel(),
      onHint: () => void this.handleHint(),
    });

    // 挂载只读性能采样钩子供调试与基线回归验证
    (window as unknown as Record<string, unknown>).__GET_PERF__ = () =>
      this.sceneManager.getPerfStats();

    // 同步初始设置与战绩
    this.syncMetaPanels();

    // 支持 ?mode=endless&floor=N 或 ?level=N 深度直达局内；默认入口展示实时 3D 开始界面
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'endless') {
      const f = Number(params.get('floor'));
      this.mode = 'endless';
      if (Number.isInteger(f) && f >= 1) this.endlessFloor = f;
      this.enterPlayingScreen();
      this.loadEndlessFloor(this.endlessFloor, 0, true);
    } else if (params.has('level')) {
      const requested = Number(params.get('level'));
      const startId = Number.isInteger(requested) && getLevelById(requested) ? requested : 1;
      this.mode = 'campaign';
      this.enterPlayingScreen();
      this.loadCampaignLevel(startId, true);
    } else {
      // 开始界面：以玩家当前推荐关或第 24 关全机制天穹圣殿作为活态 3D 封面！
      const showcaseId = this.saveManager.getClearedCount() > 0 ? this.lastCampaignLevelId : 24;
      const showcaseLevel = getLevelById(showcaseId) ?? LEVELS[0]!;
      this.mountLevel(showcaseLevel, false);
      this.enterTitleScreen();
    }
    this.unsubscribePlatformMute = subscribePlatformMute((muted) => {
      this.sound.setPlatformMuted(muted);
    });
    this.syncAdQuotaUi();
    notifyPlatformEvent('loading_finished');
  }

  private getAdHooks(): AdLifecycleHooks {
    return {
      onAdStart: () => {
        this.adPlaying = true;
        this.sound.setAdSuspended(true);
        notifyPlatformEvent('gameplay_stop');
      },
      onAdEnd: () => {
        this.adPlaying = false;
        this.sound.setAdSuspended(false);
        if (this.screen === 'playing' && !this.state.won) {
          notifyPlatformEvent('gameplay_start');
        }
      },
    };
  }

  private syncAdQuotaUi(): void {
    this.hud.syncAdQuota(hasRewardedAdSupport(), this.saveManager.getDailyQuota());
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.saveManager.getSettings().hapticsEnabled) return;
    if (Array.isArray(pattern)) {
      triggerPlatformHaptic(pattern);
    } else {
      triggerPlatformHaptic(pattern >= 18 ? 'heavy' : pattern >= 12 ? 'medium' : 'light');
    }
  }

  private playUiFeedback(
    kind: 'tap' | 'switch_on' | 'switch_off' | 'sheet_open' | 'sheet_close',
  ): void {
    this.sound.unlockAndStartBgm();
    if (kind === 'tap') {
      this.sound.playUiTap();
      this.vibrate(8);
    } else if (kind === 'switch_on') {
      this.sound.playUiSwitch(true);
      this.vibrate(10);
    } else if (kind === 'switch_off') {
      this.sound.playUiSwitch(false);
      this.vibrate(8);
    } else if (kind === 'sheet_open') {
      this.sound.playUiSheet(true);
    } else {
      this.sound.playUiSheet(false);
    }
  }

  private enterTitleScreen(): void {
    this.screen = 'title';
    this.hud.hideVictory();
    this.hud.setScreen('title');
    this.sceneManager.setTitleShowcase(true);
    this.sound.setMusicState('title', 0);
    notifyPlatformEvent('gameplay_stop');
    this.syncMetaPanels();
  }

  private enterPlayingScreen(): void {
    this.screen = 'playing';
    this.hud.setScreen('playing');
    this.sceneManager.setTitleShowcase(false);
    this.sound.unlockAndStartBgm();
    this.sound.setMusicState('playing', this.mode === 'endless' ? 2 : 1);
    notifyPlatformEvent('gameplay_start');
  }

  private startAdventureFromTitle(): void {
    this.mode = 'campaign';
    const nextId = this.saveManager.getNextRecommendedLevelId(LEVELS.length);
    this.enterPlayingScreen();
    this.loadCampaignLevel(nextId, true);
  }

  private toggleBgm(): void {
    this.sound.unlockAndStartBgm();
    const cur = this.saveManager.getSettings();
    const nextEnabled = !cur.bgmEnabled;
    const updated = this.saveManager.updateSettings({
      bgmEnabled: nextEnabled,
      bgmVolume: nextEnabled && cur.bgmVolume <= 0.01 ? 0.78 : cur.bgmVolume,
    });
    this.sound.applySettings(updated);
    if (nextEnabled) this.sound.unlockAndStartBgm();
    this.sound.playUiSwitch(nextEnabled);
    this.hud.syncSettings(updated);
  }

  private toggleSfx(): void {
    const cur = this.saveManager.getSettings();
    const nextEnabled = !cur.sfxEnabled;
    const updated = this.saveManager.updateSettings({
      sfxEnabled: nextEnabled,
      sfxVolume: nextEnabled && cur.sfxVolume <= 0.01 ? 0.85 : cur.sfxVolume,
    });
    this.sound.applySettings(updated);
    if (nextEnabled) this.sound.playUiSwitch(true);
    this.hud.syncSettings(updated);
  }

  private quickMuteToggle(): void {
    this.sound.unlockAndStartBgm();
    const cur = this.saveManager.getSettings();
    const anyOn =
      (cur.bgmEnabled && cur.bgmVolume > 0.01) || (cur.sfxEnabled && cur.sfxVolume > 0.01);
    const updated = this.saveManager.updateSettings(
      anyOn
        ? { bgmEnabled: false, sfxEnabled: false }
        : {
            bgmEnabled: true,
            sfxEnabled: true,
            bgmVolume: cur.bgmVolume <= 0.01 ? 0.78 : cur.bgmVolume,
            sfxVolume: cur.sfxVolume <= 0.01 ? 0.85 : cur.sfxVolume,
          },
    );
    this.sound.applySettings(updated);
    if (!anyOn) {
      this.sound.unlockAndStartBgm();
      this.sound.playUiSwitch(true);
    }
    this.hud.syncSettings(updated);
    if (this.screen === 'playing') {
      const en = this.locale === 'en';
      this.hud.showToast(
        anyOn
          ? en
            ? 'Music & SFX muted'
            : '音乐与音效已静音'
          : en
            ? 'Audio enabled'
            : '原声配乐与音效已开启',
        'info',
        1400,
      );
    }
  }

  private changeBgmVolume(vol01: number): void {
    this.sound.unlockAndStartBgm();
    const updated = this.saveManager.updateSettings({
      bgmVolume: vol01,
      bgmEnabled: vol01 > 0.005,
    });
    this.sound.applySettings(updated);
    this.hud.syncSettings(updated);
  }

  private changeSfxVolume(vol01: number): void {
    const updated = this.saveManager.updateSettings({
      sfxVolume: vol01,
      sfxEnabled: vol01 > 0.005,
    });
    this.sound.applySettings(updated);
    this.hud.syncSettings(updated);
  }

  private toggleHaptics(): void {
    const cur = this.saveManager.getSettings();
    const next = !cur.hapticsEnabled;
    const updated = this.saveManager.updateSettings({ hapticsEnabled: next });
    this.sound.playUiSwitch(next);
    if (next) this.vibrate(14);
    this.hud.syncSettings(updated);
  }

  private setHighDpi(enabled: boolean): void {
    const updated = this.saveManager.updateSettings({ highDpi: enabled });
    this.sceneManager.setHighDpi(enabled);
    this.hud.syncSettings(updated);
    if (this.screen === 'playing') {
      const en = this.locale === 'en';
      this.hud.showToast(
        enabled
          ? en
            ? 'Switched to HD 2x rendering'
            : '已切换至高清 2x 渲染'
          : en
            ? 'Switched to Eco 1.5x rendering'
            : '已切换至省电 1.5x 渲染',
        'info',
        1500,
      );
    }
  }

  private setLocale(nextLocale: Locale): void {
    if (this.locale === nextLocale) return;
    this.locale = nextLocale;
    this.saveManager.updateSettings({ locale: nextLocale });
    this.hud.setLocale(nextLocale);
    this.syncHud();
    this.syncMetaPanels();
    this.syncAdQuotaUi();
  }

  private resetAllProgress(): void {
    this.saveManager.resetProgress();
    this.lastCampaignLevelId = 1;
    this.endlessFloor = 1;
    this.endlessVariant = 0;
    this.mode = 'campaign';
    this.syncMetaPanels();
    if (this.screen === 'playing') {
      this.loadCampaignLevel(1, true);
      this.hud.showToast(this.locale === 'en' ? 'All progress reset' : '全部游戏进度已重置', 'info', 1800);
    } else {
      this.mountLevel(getLevelById(24) ?? LEVELS[0]!, false);
      this.enterTitleScreen();
    }
  }

  private switchMode(targetMode: GameMode): void {
    if (this.busy || this.adPlaying) return;
    this.sound.unlockAndStartBgm();
    if (this.screen !== 'playing') {
      this.enterPlayingScreen();
    }
    if (targetMode === 'endless') {
      this.mode = 'endless';
      this.endlessFloor = Math.max(1, this.saveManager.getEndless().currentFloor);
      this.endlessVariant = 0;
      this.sound.setMusicState('playing', 2);
      this.loadEndlessFloor(this.endlessFloor, 0);
      this.hud.showToast(
        this.locale === 'en'
          ? `Endless Trial · Floor ${this.endlessFloor}`
          : `已进入无尽试炼 · 第 ${this.endlessFloor} 层`,
        'good',
        2000,
      );
    } else {
      this.mode = 'campaign';
      this.sound.setMusicState('playing', 1);
      this.loadCampaignLevel(this.lastCampaignLevelId);
    }
  }

  private loadCampaignLevel(levelId: number, playIntro = true): void {
    const lvl = getLevelById(levelId) ?? LEVELS[0]!;
    this.lastCampaignLevelId = lvl.id;
    this.mountLevel(lvl, playIntro);
  }

  private loadEndlessFloor(floor: number, variant: number, playIntro = true): void {
    this.endlessFloor = Math.max(1, floor);
    this.endlessVariant = variant;
    const lvl = generateEndlessLevel(this.endlessFloor, this.endlessVariant);
    this.mountLevel(lvl, playIntro);
  }

  private mountLevel(lvl: LevelDef, playIntro: boolean): void {
    this.level = lvl;
    this.state = createInitialState(lvl);
    this.undoStack = [];
    this.busy = false;

    this.sound.setTheme(lvl.theme);
    if (this.screen === 'playing') {
      this.sound.setIntensity(this.mode === 'endless' ? 2 : 1);
    }
    this.hud.hideVictory();
    this.sceneManager.loadLevel(lvl, this.state, playIntro);
    this.sceneManager.boardRenderer.showHint(null);
    this.syncHud();
    this.syncMetaPanels();

    // 首次游玩第 1 关展示非阻断新手引导气泡
    const settings = this.saveManager.getSettings();
    const showCoach =
      this.screen === 'playing' &&
      !settings.hasSeenOnboarding &&
      this.mode === 'campaign' &&
      lvl.id === 1;
    this.hud.setCoachVisible(showCoach);
  }

  private async loadNextLevel(): Promise<void> {
    if (this.busy || this.adPlaying) return;
    const eligibleForInterstitial =
      this.mode === 'endless' ||
      this.level.id >= MONETIZATION_POLICY.interstitialMinCampaignLevel;
    if (eligibleForInterstitial && hasInterstitialAdSupport()) {
      this.busy = true;
      try {
        await showInterstitialAd(this.getAdHooks());
      } finally {
        this.busy = false;
      }
    }

    if (this.mode === 'endless') {
      this.loadEndlessFloor(this.endlessFloor + 1, 0, true);
      notifyPlatformEvent('gameplay_start');
      return;
    }
    const next = getLevelById(this.level.id + 1);
    if (next) {
      this.loadCampaignLevel(next.id, true);
      notifyPlatformEvent('gameplay_start');
    } else {
      this.switchMode('endless');
    }
  }

  private async rerollEndless(): Promise<void> {
    if (this.busy || this.adPlaying || this.mode !== 'endless') return;
    this.sound.unlockAndStartBgm();

    let unlockedByAd = false;
    if (hasRewardedAdSupport()) {
      const usedFree = this.saveManager.consumeFreeReroll();
      this.syncAdQuotaUi();
      if (!usedFree) {
        this.busy = true;
        try {
          const adRes = await showRewardedAd('endless_reroll', this.getAdHooks());
          if (!adRes.rewarded) {
            const en = this.locale === 'en';
            this.hud.showToast(
              adRes.reason === 'skipped'
                ? en
                  ? 'Watch the full ad to generate a new puzzle'
                  : '完整观看视频即可解锁本次换题'
                : en
                  ? 'Ad unavailable right now, try again shortly'
                  : '激励广告暂未就绪，请稍后再试',
              'info',
              2200,
            );
            return;
          }
          unlockedByAd = true;
        } finally {
          this.busy = false;
        }
      }
    }

    this.endlessVariant += 1;
    this.loadEndlessFloor(this.endlessFloor, this.endlessVariant, true);
    const en = this.locale === 'en';
    this.hud.showToast(
      unlockedByAd
        ? en
          ? `Reward unlocked · New Floor ${this.endlessFloor} puzzle`
          : `激励解锁 · 已生成第 ${this.endlessFloor} 层全新机关岛`
        : en
          ? `Generated solvable Floor ${this.endlessFloor} puzzle`
          : `已生成第 ${this.endlessFloor} 层全新机关岛（BFS 验算可解）`,
      'good',
      2000,
    );
  }

  private resetLevel(): void {
    if (this.busy || this.adPlaying) return;
    this.mountLevel(this.level, false);
    if (this.screen === 'playing') {
      notifyPlatformEvent('gameplay_start');
    }
    this.hud.showToast(this.locale === 'en' ? 'Level reset' : '已重置本关', 'info', 1300);
  }

  private handleUndo(): void {
    if (this.busy || this.adPlaying || this.undoStack.length === 0) return;
    this.sound.unlockAndStartBgm();
    const prev = this.undoStack.pop()!;
    this.state = prev;
    this.sound.playUndo();
    this.vibrate(10);
    if (this.mode === 'campaign' && this.state.steps < 2) {
      this.sound.setIntensity(1);
    }
    this.sceneManager.boardRenderer.syncState(this.state, false);
    this.sceneManager.boardRenderer.showHint(null);
    this.sceneManager.cubeRenderer.snapTo(this.state.pos, this.state.faces);
    this.syncHud();
  }

  private async handleHint(): Promise<void> {
    if (this.busy || this.adPlaying || this.state.won) return;
    this.sound.unlockAndStartBgm();

    // 先验证当前局面确实可解，绝不让玩家白看广告后才提示“无解”
    const en = this.locale === 'en';
    const solved = solveFromState(this.level, this.state, 90000);
    if (!solved.solvable || solved.path.length === 0) {
      this.hud.showToast(
        en ? 'No path from here — try Undo or Reset' : '当前局面暂无解，请点撤回或重开本关',
        'warn',
      );
      return;
    }

    let unlockedByAd = false;
    if (hasRewardedAdSupport()) {
      const usedFree = this.saveManager.consumeFreeHint();
      this.syncAdQuotaUi();
      if (!usedFree) {
        this.busy = true;
        try {
          const adRes = await showRewardedAd('hint', this.getAdHooks());
          if (!adRes.rewarded) {
            this.hud.showToast(
              adRes.reason === 'skipped'
                ? en
                  ? 'Watch the full ad to unlock this hint'
                  : '完整观看视频即可免费解锁本步提示'
                : en
                  ? 'Ad unavailable right now, try again shortly'
                  : '激励广告暂未就绪，请稍后再试',
              'info',
              2200,
            );
            return;
          }
          unlockedByAd = true;
        } finally {
          this.busy = false;
        }
      }
    }

    const nextDir = solved.path[0]!;
    const dirLabel = getDirectionLabel(nextDir, this.locale);
    const nextPos = addPos(this.state.pos, nextDir, 1);
    this.sceneManager.boardRenderer.showHint(nextPos);
    this.sound.playHint();
    this.vibrate(10);
    this.hud.showToast(
      unlockedByAd
        ? en
          ? `Reward unlocked · Roll ${dirLabel} (${solved.steps} moves to goal)`
          : `激励解锁 · 最优建议：向【${dirLabel}】翻滚（距终点 ${solved.steps} 步）`
        : en
          ? `Best move: Roll ${dirLabel} (${solved.steps} moves to goal)`
          : `最优建议：向【${dirLabel}】翻滚（距终点 ${solved.steps} 步）`,
      'good',
      3000,
    );
  }

  private async handleMove(dir: Direction): Promise<void> {
    if (this.screen !== 'playing' || this.busy || this.adPlaying || this.state.won) return;
    this.sound.unlockAndStartBgm();

    if (!this.saveManager.getSettings().hasSeenOnboarding) {
      this.saveManager.updateSettings({ hasSeenOnboarding: true });
      this.hud.setCoachVisible(false);
    }

    this.sceneManager.boardRenderer.showHint(null);
    const result = stepMove(this.level, this.state, dir);

    if (result.outcome === 'blocked') {
      this.busy = true;
      this.sound.playBlocked();
      this.vibrate([12, 24, 12]);
      if (result.message) {
        this.hud.showToast(localizeEngineMessage(result.message, this.locale)!, 'warn');
      }
      await this.sceneManager.cubeRenderer.playBlockedBump(dir);
      this.busy = false;
      return;
    }

    this.busy = true;
    const prevState = this.state;

    await this.sceneManager.cubeRenderer.playSegments(
      result.segments,
      { pos: prevState.pos, faces: prevState.faces },
      result.outcome === 'failed' && result.failReason && result.failPos
        ? { reason: result.failReason, pos: result.failPos }
        : undefined,
      {
        onSegmentComplete: (seg) => {
          if (seg.type === 'roll') {
            this.sound.playRoll(seg.facesAfter.bottom);
            this.vibrate(seg.facesAfter.bottom === 'iron' ? 18 : 9);
            this.sceneManager.spawnBurst(seg.to, 0xead7c3, 6, {
              spread: 1.4,
              upSpeed: 1.8,
              yOffset: 0.08,
            });
          } else if (seg.type === 'spring_leap') {
            this.sound.playSpringLeap();
            this.vibrate(16);
            this.sceneManager.spawnBurst(seg.from, 0x56c991, 14, {
              spread: 2.3,
              upSpeed: 3.6,
            });
          } else if (seg.type === 'slide') {
            this.sound.playSlide();
            this.sceneManager.spawnBurst(seg.to, 0xb5ecff, 12, {
              spread: 1.9,
              upSpeed: 2.2,
            });
          }
        },
        onFailImpact: (reason, failPos) => {
          this.sound.playFail(reason);
          this.vibrate([24, 30, 36]);
          this.sceneManager.triggerShake(0.18);
          const color =
            reason === 'glass'
              ? 0xd6f4fa
              : reason === 'water'
                ? 0x5ab8e0
                : reason === 'spikes'
                  ? 0xe8644c
                  : 0xd9a189;
          this.sceneManager.spawnBurst(failPos, color, 20, {
            spread: 2.9,
            upSpeed: 4.1,
          });
          if (result.message) {
            this.hud.showToast(localizeEngineMessage(result.message, this.locale)!, 'warn', 2800);
          }
        },
      },
    );

    if (result.outcome === 'failed') {
      this.busy = false;
      return;
    }

    this.undoStack.push(prevState);
    this.state = result.nextState;
    this.saveManager.recordMove();
    if (this.state.steps >= 2) {
      // 自适应垂直织体：走入第 2 步后律动卡林巴/竖琴层丝滑淡入！
      this.sound.setIntensity(2);
    }
    this.sceneManager.boardRenderer.syncState(this.state, false);

    for (const eff of result.effects) {
      if (eff.type === 'melt_ice_block') {
        this.sound.playMelt();
        this.sceneManager.spawnBurst(eff.pos, 0xff9f68, 22, { spread: 2.9, upSpeed: 4.4 });
      } else if (eff.type === 'freeze_water') {
        this.sound.playFreeze();
        this.sceneManager.spawnBurst(eff.pos, 0x9be5ff, 20, { spread: 2.5, upSpeed: 3.5 });
      } else if (eff.type === 'activate_switch') {
        this.sound.playSwitch();
        this.vibrate(20);
        this.sceneManager.triggerShake(0.09);
        this.sceneManager.spawnBurst(eff.pos, 0xf2c256, 18, { spread: 2.5, upSpeed: 3.6 });
      } else if (eff.type === 'ignite_brazier') {
        this.sound.playBrazier();
        this.vibrate(20);
        this.sceneManager.spawnBurst(eff.pos, 0xff7b3d, 24, { spread: 2.7, upSpeed: 4.6 });
      }
    }

    if (result.message && result.outcome !== 'won') {
      this.hud.showToast(localizeEngineMessage(result.message, this.locale)!, 'good', 2200);
    }

    this.syncHud();

    if (result.outcome === 'won') {
      const stars = computeStars(this.level, this.state.steps);
      let endlessAfter = this.saveManager.getEndless();
      if (this.mode === 'endless') {
        endlessAfter = this.saveManager.recordEndlessClear(this.endlessFloor, stars);
      } else {
        this.saveManager.recordClear(this.level.id, this.state.steps, stars);
      }

      this.syncMetaPanels();
      this.sound.playVictory();
      notifyPlatformEvent('happy_time');
      notifyPlatformEvent('gameplay_stop');
      this.vibrate([16, 40, 24]);
      this.sceneManager.cubeRenderer.setVictoryFloat(true);
      this.sceneManager.spawnBurst(this.state.pos, 0xffd25a, 32, {
        spread: 3.5,
        upSpeed: 5.6,
        gravity: 6.2,
      });
      this.sceneManager.spawnBurst(this.state.pos, 0x6ad8a2, 18, {
        spread: 3.1,
        upSpeed: 4.9,
        gravity: 6.2,
      });

      const hasNext = this.mode === 'endless' || Boolean(getLevelById(this.level.id + 1));
      window.setTimeout(() => {
        this.hud.showVictory(
          this.level,
          this.state.steps,
          stars,
          hasNext,
          this.mode === 'endless' ? endlessAfter : undefined,
        );
      }, 480);
    }

    this.busy = false;
  }

  private syncHud(): void {
    this.hud.updateHeader(
      this.level,
      this.mode,
      this.state.steps,
      this.undoStack.length > 0,
      this.saveManager.getTotalStars(),
      this.saveManager.getEndless(),
    );
    this.hud.updateCubeNet(this.state.faces);
  }

  private syncMetaPanels(): void {
    const saveData = this.saveManager.getAll();
    const endless = this.saveManager.getEndless();
    const stats = this.saveManager.getCareerStats();
    const settings = this.saveManager.getSettings();

    this.hud.syncSettings(settings);
    this.hud.updateTitleOverview(
      this.saveManager.getTotalStars(),
      this.saveManager.getClearedCount(),
      this.saveManager.getNextRecommendedLevelId(LEVELS.length),
      endless,
    );
    this.hud.refreshLevelSelector(this.mode, this.level?.id ?? 1, saveData, endless);
    this.hud.refreshAchievements(saveData, endless, stats);
  }

  dispose(): void {
    this.unsubscribePlatformMute();
    this.hud.dispose();
    this.input.dispose();
    this.sceneManager.dispose();
    this.sound.dispose();
  }
}

let activeApp: CubeFlipApp | null = null;

async function bootstrap(): Promise<void> {
  // 按 CrazyGames SDK v3 / Poki SDK v2 规范先完成异步初始化，确保云存档 Data Module 就绪后再读档
  await initPlatformSdk();
  activeApp = new CubeFlipApp();
}

void bootstrap();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    activeApp?.dispose();
    activeApp = null;
  });
}
