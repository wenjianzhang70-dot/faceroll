import { computeAchievements } from '../core/achievements';
import { getFaceMeta, localizeChapter, localizeLevel } from '../core/i18n';
import { LEVELS } from '../core/levels';
import type {
  AppScreen,
  CareerStats,
  CubeFaces,
  DailyQuota,
  Direction,
  EndlessProgress,
  FaceType,
  GameMode,
  GameSettings,
  LevelDef,
  Locale,
  SaveData,
} from '../core/types';
import { THEMES } from '../render/themes';

export interface HudCallbacks {
  onStartAdventure(): void;
  onReturnTitle(): void;
  onMove(dir: Direction): void;
  onUndo(): void;
  onReset(): void;
  onHint(): void;
  onRerollEndless(): void;
  onSwitchMode(mode: GameMode): void;
  onSelectLevel(levelId: number): void;
  onNextLevel(): void;
  onToggleBgm(): void;
  onToggleSfx(): void;
  onQuickMuteToggle(): void;
  onChangeBgmVolume(vol01: number): void;
  onChangeSfxVolume(vol01: number): void;
  onToggleHaptics(): void;
  onSetHighDpi(enabled: boolean): void;
  onSetLocale(locale: Locale): void;
  onResetProgress(): void;
  onUiSound(kind: 'tap' | 'switch_on' | 'switch_off' | 'sheet_open' | 'sheet_close'): void;
  onStarChime(starIndex: 1 | 2 | 3): void;
  onModalStateChange?(open: boolean): void;
  getNowPlayingTitle(): string;
}

type SheetId = 'pause' | 'levels' | 'settings' | 'guide' | 'achievements' | 'about';

const SVG = {
  logoCube: `<svg viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="gTop" x1="8" y1="6" x2="40" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#f7d6a0"/>
        <stop offset="1" stop-color="#d49354"/>
      </linearGradient>
      <linearGradient id="gLeft" x1="8" y1="16" x2="24" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#e55c34"/>
        <stop offset="1" stop-color="#a12e18"/>
      </linearGradient>
      <linearGradient id="gRight" x1="24" y1="16" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#58b8e5"/>
        <stop offset="1" stop-color="#226694"/>
      </linearGradient>
    </defs>
    <path d="M24 5.5L40.5 15v18L24 42.5 7.5 33V15L24 5.5z" fill="#faf3e8" stroke="rgba(24,20,26,0.12)" stroke-width="1.2"/>
    <path d="M24 8.5L37.5 16.3 24 24 10.5 16.3 24 8.5z" fill="url(#gTop)"/>
    <path d="M10.5 16.3L24 24v15.4L10.5 31.6V16.3z" fill="url(#gLeft)"/>
    <path d="M37.5 16.3L24 24v15.4l13.5-7.8V16.3z" fill="url(#gRight)"/>
    <path d="M24 13l4 2.4-4 2.4-4-2.4L24 13z" fill="#fff7e6" opacity="0.9"/>
    <circle cx="17.2" cy="27.5" r="2.6" fill="#ffe7a8"/>
    <path d="M30.8 24.5v6M28.2 26l5.2 3M33.4 26l-5.2 3" stroke="#e9fbff" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,
  play: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M6.2 4.3a1.2 1.2 0 0 1 1.8-1.03l8.6 5.2a1.2 1.2 0 0 1 0 2.06l-8.6 5.2A1.2 1.2 0 0 1 6.2 14.7V4.3z"/></svg>`,
  grid: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.2" y="3.2" width="5.6" height="5.6" rx="1.4"/><rect x="11.2" y="3.2" width="5.6" height="5.6" rx="1.4"/><rect x="3.2" y="11.2" width="5.6" height="5.6" rx="1.4"/><rect x="11.2" y="11.2" width="5.6" height="5.6" rx="1.4"/></svg>`,
  infinity: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7.2 7.2a3.3 3.3 0 1 0 0 5.6c1.5-1.1 4.1-4.5 5.6-5.6a3.3 3.3 0 1 1 0 5.6c-1.5-1.1-4.1-4.5-5.6-5.6z"/></svg>`,
  book: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.8h4.7a2.8 2.8 0 0 1 2.8 2.8v8.6a2.1 2.1 0 0 0-2.1-2.1H3.5V4.8z"/><path d="M16.5 4.8h-4.7A2.8 2.8 0 0 0 9 7.6v8.6a2.1 2.1 0 0 1 2.1-2.1h5.4V4.8z"/></svg>`,
  trophy: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8v4.2a4 4 0 0 1-8 0V3.5z"/><path d="M6 5.2H3.8a1.4 1.4 0 0 0 0 2.8H6M14 5.2h2.2a1.4 1.4 0 0 1 0 2.8H14"/><path d="M10 11.7v3.8M6.8 16.5h6.4"/></svg>`,
  info: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 9.2v4.3M10 6.5h.01"/></svg>`,
  pause: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7.2 5v10M12.8 5v10"/></svg>`,
  home: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.2L10 3.8l6.5 5.4"/><path d="M5.5 8.5v7.2a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8.5"/></svg>`,
  chevronRight: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;color:var(--ink-tertiary)"><path d="M6 4l4 4-4 4"/></svg>`,
  chevronDown: `<svg class="chevron-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>`,
  close: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>`,
  starFill: `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.5l1.95 4.02 4.43.63-3.22 3.12.77 4.41L8 11.58l-3.93 2.1.77-4.41-3.22-3.12 4.43-.63L8 1.5z"/></svg>`,
  starDim: `<svg class="dim" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.5l1.95 4.02 4.43.63-3.22 3.12.77 4.41L8 11.58l-3.93 2.1.77-4.41-3.22-3.12 4.43-.63L8 1.5z"/></svg>`,
  speakerOn: `<svg data-icon="on" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.8h3.1l4-3.3v11l-4-3.3H3.5a1 1 0 0 1-1-1V8.8a1 1 0 0 1 1-1z"/><path d="M13.8 7.2a4.1 4.1 0 0 1 0 5.6"/><path d="M16 4.8a7.4 7.4 0 0 1 0 10.4"/></svg>`,
  speakerOff: `<svg data-icon="off" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.8h3.1l4-3.3v11l-4-3.3H3.5a1 1 0 0 1-1-1V8.8a1 1 0 0 1 1-1z"/><path d="M13.5 7.5l4.2 5M17.7 7.5l-4.2 5"/></svg>`,
  sliders: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 6.8h4.2M12.3 6.8h4.2"/><circle cx="10" cy="6.8" r="2.2"/><path d="M3.5 13.2h8.2M16.3 13.2h.2"/><circle cx="14" cy="13.2" r="2.2"/></svg>`,
  undo: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7H12a4.5 4.5 0 1 1 0 9H8.5"/><path d="M8.5 4L5.2 7l3.3 3"/></svg>`,
  hint: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.8l1.6 4.2 4.2 1.6-4.2 1.6L10 14.4l-1.6-4.2-4.2-1.6 4.2-1.6L10 2.8z"/><path d="M15.4 13.8l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"/></svg>`,
  reset: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 10a6 6 0 1 1-1.7-4.2"/><path d="M16 3.5v3.2h-3.2"/></svg>`,
  reroll: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.5h2.5c1.8 0 3.2 1.3 4.5 3.5s2.7 3.5 4.5 3.5H17"/><path d="M14.8 11.3l2.4 2.2-2.4 2.2"/><path d="M3 13.5h2.5c1.4 0 2.5-.8 3.6-2.2"/><path d="M11.6 8.3c.9-1.1 1.9-1.8 2.9-1.8H17"/><path d="M14.8 4.3l2.4 2.2-2.4 2.2"/></svg>`,
  videoAd: `<svg viewBox="0 0 16 16" fill="currentColor" style="width:10px;height:10px;flex-shrink:0"><path d="M4.2 3.3a.9.9 0 0 1 1.36-.77l7.1 4.2a.9.9 0 0 1 0 1.54l-7.1 4.2a.9.9 0 0 1-1.36-.77V3.3z"/></svg>`,
  swipe: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h12M12 6l4 4-4 4"/></svg>`,
  warn: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.8v3.6M8 11.2h.01"/></svg>`,
  check: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.4l3 3 6-6.2"/></svg>`,
  arrowRight: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px"><path d="M4 9h10M10 5l4 4-4 4"/></svg>`,
  faceWood: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M10 3.5L16.5 10 10 16.5 3.5 10 10 3.5z"/><circle cx="10" cy="10" r="2" fill="currentColor"/></svg>`,
  faceIron: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M10 2.8l6 2.5v4.5c0 3.9-2.5 6.4-6 7.5-3.5-1.1-6-3.6-6-7.5V5.3l6-2.5z"/><path d="M7.5 10h5M10 7.5v5"/></svg>`,
  faceSpring: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7.5L10 4l3.5 3.5"/><path d="M6 11.5h8M7 15h6"/></svg>`,
  faceFire: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.4 3c.6 2.5 3.8 4 3.8 7.5a4.2 4.2 0 1 1-8.4 0c0-1.7.8-3.1 1.8-4.2.2 1.2 1 1.8 1.5 1.8.4-1.8.5-3.5 1.3-5.1z"/></svg>`,
  faceIce: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M10 2.8v14.4M3.8 6.4l12.4 7.2M16.2 6.4L3.8 13.6"/><circle cx="10" cy="10" r="2.2" fill="currentColor"/></svg>`,
};

function faceIconSvg(face: FaceType): string {
  switch (face) {
    case 'wood':
      return SVG.faceWood;
    case 'iron':
      return SVG.faceIron;
    case 'spring':
      return SVG.faceSpring;
    case 'fire':
      return SVG.faceFire;
    case 'ice':
      return SVG.faceIce;
  }
}

function faceClass(face: FaceType): string {
  return `face-${face}`;
}

function renderMiniStars(stars: number): string {
  let out = '';
  for (let i = 1; i <= 3; i++) {
    out += i <= stars ? SVG.starFill : SVG.starDim;
  }
  return out;
}

export class GameHud {
  private root: HTMLElement;
  private cb: HudCallbacks;
  private locale: Locale;

  private screen: AppScreen = 'title';
  private activeSheet: SheetId | null = null;
  private resetArmed = false;
  private resetArmTimer = 0;

  private titlePlayBtn!: HTMLButtonElement;
  private titlePlayLabel!: HTMLElement;
  private titleProgressEl!: HTMLElement;
  private titleAudioSwapEl!: HTMLElement;
  private titleAudioLabelEl!: HTMLElement;

  private levelNumEl!: HTMLElement;
  private levelNameEl!: HTMLElement;
  private stepsOdoEl!: HTMLElement;
  private parValEl!: HTMLElement;
  private audioSwapEl!: HTMLElement;
  private segControlEl!: HTMLElement;
  private islandEl!: HTMLElement;
  private islandIconEl!: HTMLElement;
  private islandTextEl!: HTMLElement;
  private coachHintEl!: HTMLElement;

  private undoBtn!: HTMLButtonElement;
  private resetBtn!: HTMLButtonElement;
  private rerollBtn!: HTMLButtonElement;
  private hintQuotaBadge!: HTMLElement;
  private rerollQuotaBadge!: HTMLElement;

  private topCornerEl!: HTMLElement;
  private netCenter!: HTMLElement;
  private netNorth!: HTMLButtonElement;
  private netSouth!: HTMLButtonElement;
  private netWest!: HTMLButtonElement;
  private netEast!: HTMLButtonElement;

  private sheets!: Record<SheetId, HTMLElement>;
  private levelSheetBody!: HTMLElement;
  private achSheetBody!: HTMLElement;
  private victoryBackdrop!: HTMLElement;
  private victoryCard!: HTMLElement;

  private nowPlayingTrackEl!: HTMLElement;
  private eqBarsEl!: HTMLElement;
  private bgmSwitch!: HTMLButtonElement;
  private sfxSwitch!: HTMLButtonElement;
  private hapticsSwitch!: HTMLButtonElement;
  private bgmSlider!: HTMLInputElement;
  private sfxSlider!: HTMLInputElement;
  private bgmVolValEl!: HTMLElement;
  private sfxVolValEl!: HTMLElement;
  private qHighBtn!: HTMLButtonElement;
  private qEcoBtn!: HTMLButtonElement;
  private langZhBtn!: HTMLButtonElement;
  private langEnBtn!: HTMLButtonElement;
  private resetDataBtn!: HTMLButtonElement;

  private prevSteps = 0;
  private prevFacesKey = '';
  private currentSubtitle = '';
  private islandResetTimer = 0;
  private starTimers: number[] = [];

  constructor(root: HTMLElement, callbacks: HudCallbacks, initialLocale: Locale = 'zh') {
    this.root = root;
    this.cb = callbacks;
    this.locale = initialLocale;
    this.applyDocumentLocale();
    this.buildDom();
    window.addEventListener('keydown', this.handleModalKey);
  }

  private applyDocumentLocale(): void {
    document.documentElement.lang = this.locale === 'en' ? 'en' : 'zh-CN';
    document.title =
      this.locale === 'en' ? 'FaceRoll · 3D Elemental Cube Puzzle' : '翻面方块 · 立体属性解谜';
    const canvas = document.getElementById('canvas-container');
    if (canvas) {
      canvas.setAttribute('aria-label', this.locale === 'en' ? '3D Puzzle Board' : '游戏立体棋盘');
    }
  }

  setLocale(nextLocale: Locale): void {
    if (this.locale === nextLocale) return;
    const prevScreen = this.screen;
    const prevSheet = this.activeSheet;
    this.locale = nextLocale;
    this.prevFacesKey = '';
    this.applyDocumentLocale();
    this.buildDom();
    this.screen = prevScreen;
    this.root.setAttribute('data-screen', prevScreen);
    if (prevSheet) {
      this.activeSheet = prevSheet;
      for (const [k, el] of Object.entries(this.sheets) as [SheetId, HTMLElement][]) {
        el.setAttribute('data-open', k === prevSheet ? 'true' : 'false');
      }
      this.root.setAttribute('data-modal-open', 'true');
    }
  }

  private handleModalKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (this.activeSheet !== null) {
        e.preventDefault();
        this.closeAllModals();
        return;
      }
      if (this.screen === 'playing' && this.victoryBackdrop.getAttribute('data-open') !== 'true') {
        e.preventDefault();
        this.openSheet('pause');
      }
      return;
    }

    if (
      (e.key === 'Enter' || e.key === ' ') &&
      this.victoryBackdrop.getAttribute('data-open') === 'true'
    ) {
      e.preventDefault();
      const primary =
        (this.victoryCard.querySelector('#btn-vic-next') as HTMLButtonElement | null) ??
        (this.victoryCard.querySelector('#btn-vic-endless') as HTMLButtonElement | null);
      primary?.click();
      return;
    }

    if (
      e.key === 'Enter' &&
      this.screen === 'title' &&
      this.activeSheet === null &&
      this.victoryBackdrop.getAttribute('data-open') !== 'true'
    ) {
      const active = document.activeElement;
      if (!active || active === document.body) {
        e.preventDefault();
        this.titlePlayBtn.click();
      }
    }
  };

  dispose(): void {
    window.removeEventListener('keydown', this.handleModalKey);
    window.clearTimeout(this.islandResetTimer);
    window.clearTimeout(this.resetArmTimer);
    for (const id of this.starTimers) window.clearTimeout(id);
    this.starTimers = [];
  }

  private buildDom(): void {
    const en = this.locale === 'en';
    this.root.setAttribute('data-screen', this.screen);
    this.root.setAttribute('data-modal-open', 'false');
    this.root.setAttribute('data-locale', this.locale);

    const woodMeta = getFaceMeta('wood', this.locale);

    this.root.innerHTML = `
      <!-- ================= 实时 3D 开始界面（封面） ================= -->
      <div class="title-screen" id="screen-title" aria-label="${en ? 'Title Screen' : '开始界面'}">
        <div class="title-topbar">
          <button class="cadpa-pill glass-pill tappable" id="btn-title-cadpa" type="button" title="${en ? 'About & Age Rating' : '适龄提示与合规说明'}">
            <span class="cadpa-dot">${en ? 'E' : '8+'}</span>
            <span>${en ? 'All Ages' : '适龄提示'}</span>
          </button>
          <button class="title-audio-btn glass-pill tappable" id="btn-title-audio" type="button" title="${en ? 'Toggle Audio' : '开启或静音游戏配乐'}">
            <span class="t-icon-swap" id="title-audio-swap" data-state="on">
              ${SVG.speakerOn}
              ${SVG.speakerOff}
            </span>
            <span id="title-audio-label">${en ? 'Music On' : '原声配乐'}</span>
          </button>
        </div>

        <div class="title-hero">
          <div class="title-emblem">${SVG.logoCube}</div>
          <h1 class="title-heading">${en ? 'FaceRoll' : '翻面方块'}</h1>
          <p class="title-sub">${en ? '3D ELEMENTAL CUBE PUZZLE' : 'FACEROLL · 立体属性解谜'}</p>
          <div class="title-progress-pill glass-pill" id="title-progress-pill">
            ${SVG.starFill}
            <span id="title-progress-text">${en ? '24 Handcrafted Levels · Endless Trial' : '24 关匠心圣殿 · 无限试炼'}</span>
          </div>
        </div>

        <div class="title-window-spacer" aria-hidden="true"></div>

        <div class="title-dock-wrap">
          <div class="title-action-card glass-pill">
            <button class="title-play-btn tappable" id="btn-title-play" type="button">
              ${SVG.play}
              <span id="title-play-label">${en ? 'Start Adventure' : '开始冒险'}</span>
            </button>

            <div class="title-mid-row">
              <button class="title-sec-btn tappable" id="btn-title-levels" type="button">
                ${SVG.grid}
                <span>${en ? 'Levels' : '关卡选择'}</span>
              </button>
              <button class="title-sec-btn endless-btn tappable" id="btn-title-endless" type="button">
                ${SVG.infinity}
                <span>${en ? 'Endless' : '无尽试炼'}</span>
              </button>
            </div>

            <div class="title-util-row">
              <button class="title-mini-btn tappable" id="btn-title-guide" type="button">
                ${SVG.book}
                <span>${en ? 'Guide' : '图鉴'}</span>
              </button>
              <button class="title-mini-btn tappable" id="btn-title-ach" type="button">
                ${SVG.trophy}
                <span>${en ? 'Stats' : '战绩'}</span>
              </button>
              <button class="title-mini-btn tappable" id="btn-title-settings" type="button">
                ${SVG.sliders}
                <span>${en ? 'Settings' : '设置'}</span>
              </button>
              <button class="title-mini-btn tappable" id="btn-title-about" type="button">
                ${SVG.info}
                <span>${en ? 'About' : '关于'}</span>
              </button>
            </div>
          </div>

          <div class="title-compliance">
            ${
              en
                ? 'FaceRoll · Original 3D Puzzle & Adaptive Soundtrack · v1.2.0'
                : '健康游戏忠告：抵制不良游戏，拒绝盗版游戏 · 合理安排时间 · v1.2.0'
            }
          </div>
        </div>
      </div>

      <!-- ================= 局内顶部 HUD ================= -->
      <div class="top-zone hud-chrome">
        <div class="top-nav">
          <button class="nav-menu-btn glass-pill tappable" id="btn-open-pause" type="button" title="${en ? 'Pause Menu (Esc)' : '暂停菜单 (Esc)'}" aria-label="${en ? 'Pause Menu' : '暂停菜单'}">
            ${SVG.pause}
          </button>

          <button class="level-trigger glass-pill tappable" id="btn-open-levels" type="button" title="${en ? 'Select Level' : '选择关卡'}">
            <span class="level-num-pill" id="hud-lvl-num">1</span>
            <span class="level-name-txt" id="hud-lvl-name">${en ? 'First Roll' : '初遇方寸'}</span>
            ${SVG.chevronDown}
          </button>

          <div class="top-right-group">
            <div class="steps-capsule glass-pill" title="${en ? 'Moves / 3-Star Par' : '当前步数 / 三星最优步数'}">
              <span class="t-odo" id="hud-steps-odo"><span class="t-odo-slot"><span class="t-odo-digit">0</span></span></span>
              <span class="steps-divider">/</span>
              <span class="steps-par">${SVG.starFill}<span id="hud-par">4</span></span>
            </div>

            <div class="utility-capsule glass-pill">
              <button class="util-btn tappable" id="btn-audio-quick" type="button" title="${en ? 'Mute / Unmute' : '一键静音或开启声音'}">
                <span class="t-icon-swap" id="audio-icon-swap" data-state="on">
                  ${SVG.speakerOn}
                  ${SVG.speakerOff}
                </span>
              </button>
              <span class="util-sep" aria-hidden="true"></span>
              <button class="util-btn tappable" id="btn-open-settings" type="button" title="${en ? 'Audio, Graphics & Language' : '声音、画质与设置'}">
                ${SVG.sliders}
              </button>
            </div>
          </div>
        </div>

        <div class="segmented-control glass-pill" id="mode-segmented" data-mode="campaign" role="tablist" aria-label="${en ? 'Game Mode' : '游戏模式'}">
          <span class="seg-thumb" aria-hidden="true"></span>
          <button class="seg-btn" id="tab-campaign" data-mode="campaign" type="button" role="tab">${en ? '24 Levels' : '主线 24关'}</button>
          <button class="seg-btn" id="tab-endless" data-mode="endless" type="button" role="tab">${en ? '∞ Endless' : '∞ 无尽试炼'}</button>
        </div>

        <div class="dynamic-island" id="hud-island" data-tone="subtitle" role="status" aria-live="polite">
          <span class="island-icon" id="island-icon" style="display:none;"></span>
          <span id="island-text"></span>
        </div>
      </div>

      <!-- ================= 局内底部区（新手引导 + 一体化操控坞） ================= -->
      <div class="hud-chrome" style="display:flex;flex-direction:column;width:100%;pointer-events:none;">
        <div class="coach-hint" id="coach-hint" data-visible="false">
          ${SVG.swipe}
          <span>${en ? 'Swipe, use Arrow/WASD keys, or tap compass to roll' : '滑动棋盘或点按左下罗盘翻滚方块'}</span>
        </div>

        <div class="bottom-dock glass-pill">
          <div class="cube-compass" aria-label="${en ? '6-Face Cube Compass' : '正方体六面翻滚罗盘'}">
            <div class="top-face-corner face-wood" id="net-top-corner" title="${en ? 'Current Top Face' : '当前朝上顶面'}">
              <span class="tf-k">${en ? 'TOP' : '顶'}</span>
              <span class="tf-v">${woodMeta.shortLabel}</span>
            </div>

            <button class="net-tile tappable face-wood" id="net-north" style="grid-column:2;grid-row:1;" type="button" title="${en ? 'Roll Up (W / ↑)' : '向上翻滚 (W / ↑)'}">
              ${SVG.faceWood}<span class="lbl">${woodMeta.shortLabel}</span>
            </button>

            <button class="net-tile tappable face-wood" id="net-west" style="grid-column:1;grid-row:2;" type="button" title="${en ? 'Roll Left (A / ←)' : '向左翻滚 (A / ←)'}">
              ${SVG.faceWood}<span class="lbl">${woodMeta.shortLabel}</span>
            </button>

            <div class="net-tile center-tile face-wood" id="net-center" style="grid-column:2;grid-row:2;" title="${en ? 'Current Bottom Face' : '当前接触地面底面'}">
              ${SVG.faceWood}<span class="lbl">${en ? woodMeta.shortLabel : '底面'}</span>
            </div>

            <button class="net-tile tappable face-wood" id="net-east" style="grid-column:3;grid-row:2;" type="button" title="${en ? 'Roll Right (D / →)' : '向右翻滚 (D / →)'}">
              ${SVG.faceWood}<span class="lbl">${woodMeta.shortLabel}</span>
            </button>

            <button class="net-tile tappable face-wood" id="net-south" style="grid-column:2;grid-row:3;" type="button" title="${en ? 'Roll Down (S / ↓)' : '向下翻滚 (S / ↓)'}">
              ${SVG.faceWood}<span class="lbl">${woodMeta.shortLabel}</span>
            </button>
          </div>

          <div class="dock-divider" aria-hidden="true"></div>

          <div class="dock-actions">
            <div class="dock-row">
              <button class="dock-btn tappable is-disabled" id="btn-undo" type="button" title="${en ? 'Undo Move (Z)' : '撤回一步 (Z)'}">
                ${SVG.undo}<span>${en ? 'Undo' : '撤回'}</span>
              </button>
              <button class="dock-btn hint-btn tappable" id="btn-hint" type="button" title="${en ? 'Optimal Next Move Hint (H)' : '实时计算最优下一步 (H)'}">
                ${SVG.hint}<span>${en ? 'Hint' : '提示'}</span><span class="quota-pill" id="badge-hint-quota" style="display:none;"></span>
              </button>
            </div>
            <div class="dock-row">
              <button class="dock-btn compact-row reroll-btn tappable" id="btn-reroll" type="button" title="${en ? 'Generate New Solvable Puzzle' : '生成同层全新机关岛'}" style="display:none;">
                ${SVG.reroll}<span>${en ? 'New' : '换题'}</span><span class="quota-pill" id="badge-reroll-quota" style="display:none;"></span>
              </button>
              <button class="dock-btn compact-row tappable" id="btn-reset" type="button" title="${en ? 'Restart Level (R)' : '重新开始本关 (R)'}">
                ${SVG.reset}<span id="lbl-reset">${en ? 'Reset' : '重开本关'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- ================= iOS 暂停与快捷菜单抽屉 ================= -->
      <div class="sheet-backdrop" id="sheet-pause" data-open="false">
        <div class="ios-sheet" role="dialog" aria-label="${en ? 'Pause Menu' : '暂停菜单'}">
          <div class="sheet-grabber"></div>
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${en ? 'Paused' : '游戏已暂停'}</h2>
              <p class="sheet-sub" id="pause-subtitle">${en ? 'Adjust audio, switch levels, or return to title' : '随时调整声音、切换关卡或返回主菜单'}</p>
            </div>
            <button class="sheet-close-btn tappable" data-close-sheet type="button" aria-label="${en ? 'Close' : '关闭'}">
              ${SVG.close}
            </button>
          </div>
          <div class="pause-menu-stack">
            <button class="pause-action-btn primary tappable" id="btn-pause-resume" type="button">
              ${SVG.play}<span>${en ? 'Resume' : '继续解谜'}</span>
            </button>
            <button class="pause-action-btn tappable" id="btn-pause-restart" type="button">
              ${SVG.reset}<span>${en ? 'Restart Level' : '重新开始本关'}</span>
            </button>
            <button class="pause-action-btn tappable" id="btn-pause-levels" type="button">
              ${SVG.grid}<span>${en ? 'Select Level' : '选择其他关卡'}</span>
            </button>
            <button class="pause-action-btn tappable" id="btn-pause-settings" type="button">
              ${SVG.sliders}<span>${en ? 'Audio & Settings' : '音乐与画质设置'}</span>
            </button>
            <button class="pause-action-btn tappable" id="btn-pause-guide" type="button">
              ${SVG.book}<span>${en ? 'Element Guide' : '元素与机关图鉴'}</span>
            </button>
            <button class="pause-action-btn subtle-danger tappable" id="btn-pause-home" type="button">
              ${SVG.home}<span>${en ? 'Title Screen' : '返回开始界面'}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- ================= iOS 选关底部抽屉 ================= -->
      <div class="sheet-backdrop" id="sheet-levels" data-open="false">
        <div class="ios-sheet" role="dialog" aria-label="${en ? 'Level Select' : '选择关卡'}">
          <div class="sheet-grabber"></div>
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${en ? 'Levels & Trials' : '关卡与试炼'}</h2>
              <p class="sheet-sub" id="sheet-stars-summary">${en ? 'Campaign 0 / 72 ★' : '主线 0 / 72 ★'}</p>
            </div>
            <button class="sheet-close-btn tappable" data-close-sheet type="button" aria-label="${en ? 'Close' : '关闭'}">
              ${SVG.close}
            </button>
          </div>
          <div class="sheet-scroll" id="sheet-levels-body"></div>
        </div>
      </div>

      <!-- ================= iOS 音乐、画质与设置抽屉 ================= -->
      <div class="sheet-backdrop" id="sheet-settings" data-open="false">
        <div class="ios-sheet" role="dialog" aria-label="${en ? 'Settings' : '音乐与系统设置'}">
          <div class="sheet-grabber"></div>
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${en ? 'Audio & Settings' : '声景与系统设置'}</h2>
              <p class="sheet-sub">${en ? 'Adaptive Live Soundtrack · Independent Buses' : '原创实时动态配乐 · 独立混音总线'}</p>
            </div>
            <button class="sheet-close-btn tappable" data-close-sheet type="button" aria-label="${en ? 'Close' : '关闭'}">
              ${SVG.close}
            </button>
          </div>
          <div class="sheet-scroll">
            <div class="now-playing-bar">
              <div class="np-meta">
                <span class="np-label">${en ? 'NOW PLAYING · ADAPTIVE SUITE' : '正在演奏 · 自适应主题曲'}</span>
                <span class="np-track" id="np-track-title">${this.cb.getNowPlayingTitle()}</span>
              </div>
              <div class="eq-bars" id="np-eq-bars" data-paused="false" aria-hidden="true">
                <span></span><span></span><span></span>
              </div>
            </div>

            <div class="settings-group">
              <div class="setting-row">
                <span>${en ? 'Adaptive Music' : '动态背景音乐'}</span>
                <button class="ios-switch" id="sw-bgm" type="button" role="switch" aria-checked="true">
                  <span class="ios-switch-knob"></span>
                </button>
              </div>
              <div class="slider-row">
                <input class="ios-slider" id="rng-bgm" type="range" min="0" max="100" value="78" aria-label="${en ? 'Music Volume' : '背景音乐音量'}" />
                <span class="slider-val" id="val-bgm">78%</span>
              </div>
              <div class="setting-row">
                <span>${en ? 'Material & UI Sound Effects' : '物理材质与界面音效'}</span>
                <button class="ios-switch" id="sw-sfx" type="button" role="switch" aria-checked="true">
                  <span class="ios-switch-knob"></span>
                </button>
              </div>
              <div class="slider-row">
                <input class="ios-slider" id="rng-sfx" type="range" min="0" max="100" value="85" aria-label="${en ? 'SFX Volume' : '音效音量'}" />
                <span class="slider-val" id="val-sfx">85%</span>
              </div>
            </div>

            <div class="settings-group">
              <div class="setting-row">
                <span>${en ? 'Haptic Feedback' : '翻滚触感震动'}</span>
                <button class="ios-switch" id="sw-haptics" type="button" role="switch" aria-checked="true">
                  <span class="ios-switch-knob"></span>
                </button>
              </div>
              <div class="setting-row">
                <span>${en ? 'Render Quality' : '画面分辨率档位'}</span>
                <div class="quality-pills" role="group" aria-label="${en ? 'Quality' : '画质档位'}">
                  <button class="q-btn active" id="btn-q-high" type="button">${en ? 'HD 2x' : '高清 2x'}</button>
                  <button class="q-btn" id="btn-q-eco" type="button">${en ? 'Eco 1.5x' : '省电 1.5x'}</button>
                </div>
              </div>
              <div class="setting-row">
                <span>${en ? 'Language' : '界面语言'}</span>
                <div class="quality-pills" role="group" aria-label="Language">
                  <button class="q-btn ${en ? '' : 'active'}" id="btn-lang-zh" type="button">中文</button>
                  <button class="q-btn ${en ? 'active' : ''}" id="btn-lang-en" type="button">English</button>
                </div>
              </div>
            </div>

            <div class="settings-group">
              <button class="sheet-link-row tappable" id="btn-set-guide" type="button">
                <span>${en ? 'Element & Mechanism Guide' : '玩法与元素图鉴'}</span>${SVG.chevronRight}
              </button>
              <button class="sheet-link-row tappable" id="btn-set-ach" type="button">
                <span>${en ? 'Stats & Achievements' : '荣誉战绩与成就'}</span>${SVG.chevronRight}
              </button>
              <button class="sheet-link-row tappable" id="btn-set-about" type="button">
                <span>${en ? 'About & Privacy' : '关于、适龄提示与隐私说明'}</span>${SVG.chevronRight}
              </button>
            </div>

            <button class="pause-action-btn subtle-danger tappable" id="btn-reset-progress" type="button">
              ${en ? 'Reset All Progress' : '重置全部游戏进度'}
            </button>
          </div>
        </div>
      </div>

      <!-- ================= iOS 玩法与元素图鉴抽屉 ================= -->
      <div class="sheet-backdrop" id="sheet-guide" data-open="false">
        <div class="ios-sheet" role="dialog" aria-label="${en ? 'Element Guide' : '玩法与元素图鉴'}">
          <div class="sheet-grabber"></div>
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${en ? 'Element Guide' : '玩法与元素图鉴'}</h2>
              <p class="sheet-sub">${en ? 'Swipe, use Arrow/WASD keys, or tap the compass to roll' : '单指四向滑动、点击罗盘或方向键翻滚正方体'}</p>
            </div>
            <button class="sheet-close-btn tappable" data-close-sheet type="button" aria-label="${en ? 'Close' : '关闭'}">
              ${SVG.close}
            </button>
          </div>
          <div class="sheet-scroll">
            <div class="guide-list">
              ${(['wood', 'iron', 'spring', 'fire', 'ice'] as const)
                .map((f) => {
                  const meta = getFaceMeta(f, this.locale);
                  return `
                <div class="guide-row">
                  <div class="guide-badge ${faceClass(f)}">${faceIconSvg(f)}</div>
                  <div class="guide-copy">
                    <strong>${meta.label}</strong>
                    ${meta.desc}
                  </div>
                </div>`;
                })
                .join('')}
              <div class="guide-row">
                <div class="guide-badge face-ice">${SVG.faceIce}</div>
                <div class="guide-copy">
                  <strong>${en ? 'Smooth Ice & Energy Arcs' : '光滑冰道与能量弧线'}</strong>
                  ${
                    en
                      ? 'Glide straight across smooth ice while keeping your bottom face intact. Glowing arcs link switches and braziers to their matching gates or fire bridges.'
                      : '踩上光滑冰面保持底面朝向直滑；浮岛发光弧线连接重压开关/火盆与其控制的石门或火焰桥'
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ================= iOS 荣誉战绩与成就抽屉 ================= -->
      <div class="sheet-backdrop" id="sheet-achievements" data-open="false">
        <div class="ios-sheet" role="dialog" aria-label="${en ? 'Stats & Achievements' : '荣誉战绩与成就'}">
          <div class="sheet-grabber"></div>
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${en ? 'Achievements' : '荣誉战绩'}</h2>
              <p class="sheet-sub" id="ach-summary-sub">${en ? 'Unlocked 0 / 8 achievements' : '已解锁 0 / 8 项成就'}</p>
            </div>
            <button class="sheet-close-btn tappable" data-close-sheet type="button" aria-label="${en ? 'Close' : '关闭'}">
              ${SVG.close}
            </button>
          </div>
          <div class="sheet-scroll" id="sheet-ach-body"></div>
        </div>
      </div>

      <!-- ================= iOS 关于与上架合规抽屉 ================= -->
      <div class="sheet-backdrop" id="sheet-about" data-open="false">
        <div class="ios-sheet" role="dialog" aria-label="${en ? 'About & Privacy' : '关于与合规说明'}">
          <div class="sheet-grabber"></div>
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${en ? 'About & Privacy' : '关于与合规说明'}</h2>
              <p class="sheet-sub">${en ? 'FaceRoll · Release Build' : '翻面方块 FaceRoll · 正式上架版'}</p>
            </div>
            <button class="sheet-close-btn tappable" data-close-sheet type="button" aria-label="${en ? 'Close' : '关闭'}">
              ${SVG.close}
            </button>
          </div>
          <div class="sheet-scroll">
            <div class="about-hero">
              <div class="title-emblem" style="width:48px;height:48px;border-radius:14px;flex-shrink:0;">
                ${SVG.logoCube}
              </div>
              <div>
                <div style="font-size:16px;font-weight:700;">${en ? 'FaceRoll · 3D Cube Puzzle' : '翻面方块 · FaceRoll'}</div>
                <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
                  ${en ? 'Version v1.2.0 · 24 Campaign Levels + Verified Endless Mode' : '版本 v1.2.0 · 24 关主线 + BFS 实证无尽试炼'}
                </div>
              </div>
            </div>

            ${
              en
                ? `
            <div class="compliance-block">
              <strong>Family-Friendly All Ages Puzzle</strong>
              FaceRoll is a pure spatial logic and elemental puzzle game suitable for all ages. No violence, no loot boxes, and no mandatory sign-up required.
            </div>
            <div class="compliance-block">
              <strong>Privacy & Local Storage</strong>
              Your stars, endless floor record, and audio settings are stored locally on your device. FaceRoll does not collect personal data or run background tracking.
            </div>
            <div class="compliance-block">
              <strong>Controls</strong>
              Swipe on touchscreens, click the bottom cube compass, or use Arrow keys / WASD to roll. Press Z to undo, H for an optimal hint, R to restart, and Esc to pause.
            </div>`
                : `
            <div class="compliance-block">
              <strong>适龄提示（CADPA 8+）</strong>
              1）本游戏为纯空间逻辑与属性克制解谜类益智游戏，适用于年满 8 周岁及以上的用户，建议未成年人在家长监护下合理体验。<br/>
              2）游戏不含暴力血腥、恐怖惊悚及不良社交内容，不含随机抽奖与强制诱导消费。
            </div>
            <div class="compliance-block">
              <strong>隐私保护与离线存档声明</strong>
              本游戏为纯本地运行的益智作品：您的关卡星级、无尽纪录与声音偏好仅保存在当前设备本地存储中，不采集手机号、定位、通讯录或任何个人身份信息，零后台追踪。
            </div>
            <div class="compliance-block">
              <strong>健康游戏忠告</strong>
              抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。
            </div>`
            }
          </div>
        </div>
      </div>

      <!-- ================= 标志性过关庆祝弹窗 ================= -->
      <div class="modal-center-backdrop" id="modal-victory" data-open="false">
        <div class="victory-card" id="modal-victory-body" role="dialog" aria-label="${en ? 'Level Complete' : '通关结算'}"></div>
      </div>
    `;

    this.titlePlayBtn = this.root.querySelector('#btn-title-play')!;
    this.titlePlayLabel = this.root.querySelector('#title-play-label')!;
    this.titleProgressEl = this.root.querySelector('#title-progress-text')!;
    this.titleAudioSwapEl = this.root.querySelector('#title-audio-swap')!;
    this.titleAudioLabelEl = this.root.querySelector('#title-audio-label')!;

    this.levelNumEl = this.root.querySelector('#hud-lvl-num')!;
    this.levelNameEl = this.root.querySelector('#hud-lvl-name')!;
    this.stepsOdoEl = this.root.querySelector('#hud-steps-odo')!;
    this.parValEl = this.root.querySelector('#hud-par')!;
    this.audioSwapEl = this.root.querySelector('#audio-icon-swap')!;
    this.segControlEl = this.root.querySelector('#mode-segmented')!;
    this.islandEl = this.root.querySelector('#hud-island')!;
    this.islandIconEl = this.root.querySelector('#island-icon')!;
    this.islandTextEl = this.root.querySelector('#island-text')!;
    this.coachHintEl = this.root.querySelector('#coach-hint')!;

    this.undoBtn = this.root.querySelector('#btn-undo')!;
    this.resetBtn = this.root.querySelector('#btn-reset')!;
    this.rerollBtn = this.root.querySelector('#btn-reroll')!;
    this.hintQuotaBadge = this.root.querySelector('#badge-hint-quota')!;
    this.rerollQuotaBadge = this.root.querySelector('#badge-reroll-quota')!;

    this.topCornerEl = this.root.querySelector('#net-top-corner')!;
    this.netCenter = this.root.querySelector('#net-center')!;
    this.netNorth = this.root.querySelector('#net-north')!;
    this.netSouth = this.root.querySelector('#net-south')!;
    this.netWest = this.root.querySelector('#net-west')!;
    this.netEast = this.root.querySelector('#net-east')!;

    this.sheets = {
      pause: this.root.querySelector('#sheet-pause')!,
      levels: this.root.querySelector('#sheet-levels')!,
      settings: this.root.querySelector('#sheet-settings')!,
      guide: this.root.querySelector('#sheet-guide')!,
      achievements: this.root.querySelector('#sheet-achievements')!,
      about: this.root.querySelector('#sheet-about')!,
    };
    this.levelSheetBody = this.root.querySelector('#sheet-levels-body')!;
    this.achSheetBody = this.root.querySelector('#sheet-ach-body')!;
    this.victoryBackdrop = this.root.querySelector('#modal-victory')!;
    this.victoryCard = this.root.querySelector('#modal-victory-body')!;

    this.nowPlayingTrackEl = this.root.querySelector('#np-track-title')!;
    this.eqBarsEl = this.root.querySelector('#np-eq-bars')!;
    this.bgmSwitch = this.root.querySelector('#sw-bgm')!;
    this.sfxSwitch = this.root.querySelector('#sw-sfx')!;
    this.hapticsSwitch = this.root.querySelector('#sw-haptics')!;
    this.bgmSlider = this.root.querySelector('#rng-bgm')!;
    this.sfxSlider = this.root.querySelector('#rng-sfx')!;
    this.bgmVolValEl = this.root.querySelector('#val-bgm')!;
    this.sfxVolValEl = this.root.querySelector('#val-sfx')!;
    this.qHighBtn = this.root.querySelector('#btn-q-high')!;
    this.qEcoBtn = this.root.querySelector('#btn-q-eco')!;
    this.langZhBtn = this.root.querySelector('#btn-lang-zh')!;
    this.langEnBtn = this.root.querySelector('#btn-lang-en')!;
    this.resetDataBtn = this.root.querySelector('#btn-reset-progress')!;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.titlePlayBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onStartAdventure();
    });
    this.root.querySelector('#btn-title-levels')!.addEventListener('click', () => {
      this.openSheet('levels');
    });
    this.root.querySelector('#btn-title-endless')!.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSwitchMode('endless');
    });
    this.root.querySelector('#btn-title-guide')!.addEventListener('click', () => {
      this.openSheet('guide');
    });
    this.root.querySelector('#btn-title-ach')!.addEventListener('click', () => {
      this.openSheet('achievements');
    });
    this.root.querySelector('#btn-title-settings')!.addEventListener('click', () => {
      this.openSheet('settings');
    });
    this.root.querySelector('#btn-title-about')!.addEventListener('click', () => {
      this.openSheet('about');
    });
    this.root.querySelector('#btn-title-cadpa')!.addEventListener('click', () => {
      this.openSheet('about');
    });
    this.root.querySelector('#btn-title-audio')!.addEventListener('click', () => {
      this.cb.onQuickMuteToggle();
    });

    this.netNorth.addEventListener('click', () => this.cb.onMove('up'));
    this.netSouth.addEventListener('click', () => this.cb.onMove('down'));
    this.netWest.addEventListener('click', () => this.cb.onMove('left'));
    this.netEast.addEventListener('click', () => this.cb.onMove('right'));

    this.undoBtn.addEventListener('click', () => {
      if (this.undoBtn.classList.contains('is-disabled')) {
        this.shakeElement(this.undoBtn);
        return;
      }
      this.cb.onUndo();
    });
    this.resetBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onReset();
    });
    this.rerollBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onRerollEndless();
    });
    this.root.querySelector('#btn-hint')!.addEventListener('click', () => this.cb.onHint());

    this.root.querySelector('#tab-campaign')!.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSwitchMode('campaign');
    });
    this.root.querySelector('#tab-endless')!.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSwitchMode('endless');
    });

    this.root.querySelector('#btn-open-pause')!.addEventListener('click', () => {
      this.openSheet('pause');
    });
    this.root.querySelector('#btn-open-levels')!.addEventListener('click', () => {
      this.openSheet('levels');
    });
    this.root.querySelector('#btn-audio-quick')!.addEventListener('click', () => {
      this.cb.onQuickMuteToggle();
    });
    this.root.querySelector('#btn-open-settings')!.addEventListener('click', () => {
      this.openSheet('settings');
    });

    this.root.querySelector('#btn-pause-resume')!.addEventListener('click', () => {
      this.closeAllModals();
    });
    this.root.querySelector('#btn-pause-restart')!.addEventListener('click', () => {
      this.closeAllModals();
      this.cb.onReset();
    });
    this.root.querySelector('#btn-pause-levels')!.addEventListener('click', () => {
      this.openSheet('levels');
    });
    this.root.querySelector('#btn-pause-settings')!.addEventListener('click', () => {
      this.openSheet('settings');
    });
    this.root.querySelector('#btn-pause-guide')!.addEventListener('click', () => {
      this.openSheet('guide');
    });
    this.root.querySelector('#btn-pause-home')!.addEventListener('click', () => {
      this.closeAllModals();
      this.cb.onReturnTitle();
    });

    this.bgmSwitch.addEventListener('click', () => this.cb.onToggleBgm());
    this.sfxSwitch.addEventListener('click', () => this.cb.onToggleSfx());
    this.hapticsSwitch.addEventListener('click', () => this.cb.onToggleHaptics());

    this.bgmSlider.addEventListener('input', () => {
      const v = Number(this.bgmSlider.value) / 100;
      this.bgmVolValEl.textContent = `${Math.round(v * 100)}%`;
      this.cb.onChangeBgmVolume(v);
    });
    this.sfxSlider.addEventListener('input', () => {
      const v = Number(this.sfxSlider.value) / 100;
      this.sfxVolValEl.textContent = `${Math.round(v * 100)}%`;
      this.cb.onChangeSfxVolume(v);
    });

    this.qHighBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSetHighDpi(true);
    });
    this.qEcoBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSetHighDpi(false);
    });

    this.langZhBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSetLocale('zh');
    });
    this.langEnBtn.addEventListener('click', () => {
      this.cb.onUiSound('tap');
      this.cb.onSetLocale('en');
    });

    this.root.querySelector('#btn-set-guide')!.addEventListener('click', () => {
      this.openSheet('guide');
    });
    this.root.querySelector('#btn-set-ach')!.addEventListener('click', () => {
      this.openSheet('achievements');
    });
    this.root.querySelector('#btn-set-about')!.addEventListener('click', () => {
      this.openSheet('about');
    });

    this.resetDataBtn.addEventListener('click', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.resetDataBtn.classList.add('armed');
        this.resetDataBtn.textContent =
          this.locale === 'en'
            ? 'Tap again to erase all progress'
            : '再次点击确认清空全部进度（不可撤销）';
        this.shakeElement(this.resetDataBtn);
        window.clearTimeout(this.resetArmTimer);
        this.resetArmTimer = window.setTimeout(() => this.disarmResetButton(), 3500);
        return;
      }
      this.disarmResetButton();
      this.closeAllModals();
      this.cb.onResetProgress();
    });

    for (const el of Object.values(this.sheets)) {
      el.addEventListener('click', (e) => {
        if (e.target === el) this.closeAllModals();
      });
    }
    this.root.querySelectorAll('[data-close-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeAllModals());
    });
  }

  private disarmResetButton(): void {
    this.resetArmed = false;
    window.clearTimeout(this.resetArmTimer);
    this.resetDataBtn.classList.remove('armed');
    this.resetDataBtn.textContent = this.locale === 'en' ? 'Reset All Progress' : '重置全部游戏进度';
  }

  setScreen(screen: AppScreen): void {
    this.screen = screen;
    this.root.setAttribute('data-screen', screen);
    if (screen === 'title') {
      this.setCoachVisible(false);
      this.titlePlayBtn.focus({ preventScroll: true });
    }
  }

  setCoachVisible(visible: boolean): void {
    this.coachHintEl.setAttribute('data-visible', visible ? 'true' : 'false');
  }

  updateTitleOverview(
    totalStars: number,
    clearedCount: number,
    nextLevelId: number,
    endless: EndlessProgress,
  ): void {
    const en = this.locale === 'en';
    if (clearedCount === 0 && endless.bestFloor === 0) {
      this.titlePlayLabel.textContent = en ? 'Start Adventure' : '开始冒险';
      this.titleProgressEl.textContent = en
        ? '24 Handcrafted Levels · Endless Trial'
        : '24 关匠心圣殿 · 无限试炼';
    } else if (clearedCount >= LEVELS.length) {
      this.titlePlayLabel.textContent = en
        ? `Replay · Level ${nextLevelId}`
        : `重温圣殿 · 第 ${nextLevelId} 关`;
      this.titleProgressEl.textContent = en
        ? `${totalStars}/${LEVELS.length * 3} ★ · Endless Best ${endless.bestFloor}F`
        : `主线 ${totalStars}/${LEVELS.length * 3} ★ · 无尽最高 ${endless.bestFloor} 层`;
    } else {
      this.titlePlayLabel.textContent = en
        ? `Continue · Level ${nextLevelId}`
        : `继续冒险 · 第 ${nextLevelId} 关`;
      this.titleProgressEl.textContent = en
        ? `${totalStars}/${LEVELS.length * 3} ★ · Endless Best ${endless.bestFloor}F`
        : `主线 ${totalStars}/${LEVELS.length * 3} ★ · 无尽最高 ${endless.bestFloor} 层`;
    }
  }

  syncSettings(settings: GameSettings): void {
    const en = this.locale === 'en';
    const anyAudioOn =
      (settings.bgmEnabled && settings.bgmVolume > 0.001) ||
      (settings.sfxEnabled && settings.sfxVolume > 0.001);
    const bgmActive = settings.bgmEnabled && settings.bgmVolume > 0.001;

    this.bgmSwitch.setAttribute('aria-checked', String(settings.bgmEnabled));
    this.sfxSwitch.setAttribute('aria-checked', String(settings.sfxEnabled));
    this.hapticsSwitch.setAttribute('aria-checked', String(settings.hapticsEnabled));

    const bgmPct = Math.round(settings.bgmVolume * 100);
    const sfxPct = Math.round(settings.sfxVolume * 100);
    this.bgmSlider.value = String(bgmPct);
    this.sfxSlider.value = String(sfxPct);
    this.bgmVolValEl.textContent = `${bgmPct}%`;
    this.sfxVolValEl.textContent = `${sfxPct}%`;

    this.qHighBtn.classList.toggle('active', settings.highDpi);
    this.qEcoBtn.classList.toggle('active', !settings.highDpi);
    this.langZhBtn.classList.toggle('active', this.locale === 'zh');
    this.langEnBtn.classList.toggle('active', this.locale === 'en');

    this.audioSwapEl.setAttribute('data-state', anyAudioOn ? 'on' : 'off');
    this.titleAudioSwapEl.setAttribute('data-state', bgmActive ? 'on' : 'off');
    this.titleAudioLabelEl.textContent = bgmActive
      ? en
        ? 'Music On'
        : '原声配乐'
      : en
        ? 'Muted'
        : '音乐静音';

    this.nowPlayingTrackEl.textContent = this.cb.getNowPlayingTitle();
    this.eqBarsEl.setAttribute('data-paused', String(!bgmActive));
  }

  refreshNowPlaying(): void {
    this.nowPlayingTrackEl.textContent = this.cb.getNowPlayingTitle();
  }

  syncAdQuota(hasAds: boolean, quota: DailyQuota): void {
    const adLabel = this.locale === 'en' ? 'AD' : '广告';
    const updateBadge = (el: HTMLElement, remaining: number) => {
      if (!hasAds) {
        el.style.display = 'none';
        el.removeAttribute('data-ad');
        el.innerHTML = '';
        return;
      }
      el.style.display = 'inline-flex';
      if (remaining > 0) {
        el.setAttribute('data-ad', 'false');
        el.textContent = `${remaining}`;
      } else {
        el.setAttribute('data-ad', 'true');
        el.innerHTML = `${SVG.videoAd}<span>${adLabel}</span>`;
      }
    };
    updateBadge(this.hintQuotaBadge, quota.freeHintsLeft);
    updateBadge(this.rerollQuotaBadge, quota.freeRerollsLeft);
  }

  openSheet(id: SheetId): void {
    this.disarmResetButton();
    if (id === 'settings') {
      this.refreshNowPlaying();
    }
    const wasClosed = this.activeSheet === null;
    this.activeSheet = id;
    for (const [k, el] of Object.entries(this.sheets) as [SheetId, HTMLElement][]) {
      el.setAttribute('data-open', k === id ? 'true' : 'false');
    }
    this.root.setAttribute('data-modal-open', 'true');
    this.cb.onUiSound('sheet_open');
    if (wasClosed) this.cb.onModalStateChange?.(true);
  }

  closeAllModals(): void {
    const wasOpen = this.activeSheet !== null;
    this.disarmResetButton();
    this.activeSheet = null;
    for (const el of Object.values(this.sheets)) {
      el.setAttribute('data-open', 'false');
    }
    this.victoryBackdrop.setAttribute('data-open', 'false');
    this.root.setAttribute('data-modal-open', 'false');
    if (wasOpen) {
      this.cb.onUiSound('sheet_close');
      this.cb.onModalStateChange?.(false);
    }
  }

  private shakeElement(el: HTMLElement): void {
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    el.addEventListener('animationend', () => el.classList.remove('is-shaking'), { once: true });
  }

  private renderOdometerSteps(next: number): void {
    const prev = this.prevSteps;
    this.prevSteps = next;
    const dir = next >= prev ? 1 : -1;
    this.stepsOdoEl.style.setProperty('--odo-dir', String(dir));

    const prevStr = String(prev).padStart(String(next).length, ' ');
    const nextStr = String(next);
    this.stepsOdoEl.innerHTML = [...nextStr]
      .map((ch, i) => {
        const rolling = ch !== prevStr[i] && prev !== next ? ' data-rolling' : '';
        return `<span class="t-odo-slot"><span class="t-odo-digit"${rolling}>${ch}</span></span>`;
      })
      .join('');
  }

  updateHeader(
    level: LevelDef,
    mode: GameMode,
    steps: number,
    canUndo: boolean,
    _campaignStars: number,
    _endless: EndlessProgress,
  ): void {
    const en = this.locale === 'en';
    const isEndless = mode === 'endless' || Boolean(level.isEndless);
    const loc = localizeLevel(level, this.locale);
    const palette = THEMES[level.theme];
    document.documentElement.style.setProperty('--accent', palette.accent);
    document.documentElement.style.setProperty('--accent-dark', palette.accentDark);

    this.levelNumEl.className = isEndless ? 'level-num-pill endless' : 'level-num-pill';
    this.levelNumEl.textContent = isEndless ? `∞${level.endlessFloor ?? 1}` : `${level.id}`;
    this.levelNameEl.textContent = loc.name;
    this.renderOdometerSteps(steps);
    this.parValEl.textContent = `${level.parSteps}`;

    const pauseSub = this.root.querySelector('#pause-subtitle');
    if (pauseSub) {
      pauseSub.textContent = isEndless
        ? en
          ? `Endless · Floor ${level.endlessFloor ?? 1} — ${loc.name}`
          : `无尽试炼 · 第 ${level.endlessFloor ?? 1} 层「${loc.name}」`
        : en
          ? `${loc.chapter} · Level ${level.id} — ${loc.name}`
          : `${loc.chapter} · 第 ${level.id} 关「${loc.name}」`;
    }

    this.undoBtn.classList.toggle('is-disabled', !canUndo);
    this.segControlEl.setAttribute('data-mode', isEndless ? 'endless' : 'campaign');

    this.rerollBtn.style.display = isEndless ? 'inline-flex' : 'none';
    const resetLbl = this.root.querySelector('#lbl-reset');
    if (resetLbl) {
      resetLbl.textContent = en ? 'Reset' : isEndless ? '重开' : '重开本关';
    }

    this.currentSubtitle = loc.subtitle;
    if (this.islandResetTimer === 0) {
      if (steps === 0) {
        this.islandEl.setAttribute('data-tone', 'subtitle');
        this.islandIconEl.style.display = 'none';
        this.islandTextEl.textContent = loc.subtitle;
      } else {
        this.islandEl.setAttribute('data-tone', 'quiet');
      }
    }
    this.refreshNowPlaying();
  }

  updateCubeNet(faces: CubeFaces): void {
    const en = this.locale === 'en';
    const key = `${this.locale}-${faces.top}-${faces.bottom}-${faces.north}-${faces.south}-${faces.east}-${faces.west}`;
    const changed = this.prevFacesKey !== '' && this.prevFacesKey !== key;
    this.prevFacesKey = key;

    const topMeta = getFaceMeta(faces.top, this.locale);
    this.topCornerEl.className = `top-face-corner ${faceClass(faces.top)}`;
    this.topCornerEl.innerHTML = `<span class="tf-k">${en ? 'TOP' : '顶'}</span><span class="tf-v">${topMeta.shortLabel}</span>`;

    this.setTile(this.netCenter, faces.bottom, true, changed);
    this.setTile(this.netNorth, faces.north, false, changed);
    this.setTile(this.netSouth, faces.south, false, changed);
    this.setTile(this.netWest, faces.west, false, changed);
    this.setTile(this.netEast, faces.east, false, changed);
  }

  private setTile(el: HTMLElement, face: FaceType, isCenter: boolean, animate: boolean): void {
    const base = isCenter ? 'net-tile center-tile' : 'net-tile tappable';
    el.className = `${base} ${faceClass(face)}`;
    const meta = getFaceMeta(face, this.locale);
    const lbl =
      this.locale === 'en'
        ? meta.shortLabel
        : isCenter
          ? `${meta.shortLabel}·底`
          : meta.shortLabel;
    el.innerHTML = `${faceIconSvg(face)}<span class="lbl">${lbl}</span>`;
    if (animate) {
      el.classList.add('is-swapped');
      el.addEventListener('animationend', () => el.classList.remove('is-swapped'), { once: true });
    }
  }

  showToast(message: string, tone: 'info' | 'warn' | 'good' = 'info', durationMs = 2400): void {
    window.clearTimeout(this.islandResetTimer);
    this.islandEl.setAttribute('data-tone', tone);
    this.islandTextEl.textContent = message;

    if (tone === 'warn') {
      this.islandIconEl.innerHTML = SVG.warn;
      this.islandIconEl.style.display = 'inline-flex';
      this.shakeElement(this.islandEl);
    } else if (tone === 'good') {
      this.islandIconEl.innerHTML = SVG.check;
      this.islandIconEl.style.display = 'inline-flex';
    } else {
      this.islandIconEl.style.display = 'none';
    }

    this.islandResetTimer = window.setTimeout(() => {
      this.islandResetTimer = 0;
      if (this.prevSteps === 0) {
        this.islandEl.setAttribute('data-tone', 'subtitle');
        this.islandIconEl.style.display = 'none';
        this.islandTextEl.textContent = this.currentSubtitle;
      } else {
        this.islandEl.setAttribute('data-tone', 'quiet');
      }
    }, durationMs);
  }

  refreshLevelSelector(
    currentMode: GameMode,
    currentLevelId: number,
    saveData: SaveData,
    endless: EndlessProgress,
  ): void {
    const en = this.locale === 'en';
    const totalStars = Object.values(saveData).reduce((acc, p) => acc + p.stars, 0);
    const summary = this.root.querySelector('#sheet-stars-summary');
    if (summary) {
      summary.textContent = en
        ? `Campaign ${totalStars} / ${LEVELS.length * 3} ★ · Endless Best ${endless.bestFloor}F`
        : `主线 ${totalStars} / ${LEVELS.length * 3} ★ · 无尽最高 ${endless.bestFloor} 层`;
    }

    this.levelSheetBody.innerHTML = '';

    const endlessCard = document.createElement('button');
    endlessCard.type = 'button';
    endlessCard.className = 'endless-entry-card tappable';
    endlessCard.innerHTML = `
      <div>
        <div class="endless-entry-title">${en ? `∞ Endless Trial · Floor ${endless.currentFloor}` : `∞ 无尽试炼 · 第 ${endless.currentFloor} 层`}</div>
        <div class="endless-entry-sub">${
          en
            ? `Solver-verified puzzles · Best ${endless.bestFloor}F · Cleared ${endless.totalCleared}`
            : `BFS 实证可解 · 最高 ${endless.bestFloor} 层 · 累计通关 ${endless.totalCleared} 局`
        }</div>
      </div>
      ${SVG.arrowRight}
    `;
    endlessCard.addEventListener('click', () => {
      this.closeAllModals();
      this.cb.onSwitchMode('endless');
    });
    this.levelSheetBody.appendChild(endlessCard);

    const grouped = new Map<string, LevelDef[]>();
    for (const lvl of LEVELS) {
      const chapKey = localizeChapter(lvl.chapter, this.locale);
      const list = grouped.get(chapKey) ?? [];
      list.push(lvl);
      grouped.set(chapKey, list);
    }

    for (const [chapter, lvls] of grouped.entries()) {
      const groupEl = document.createElement('div');
      groupEl.className = 'chapter-group';
      groupEl.innerHTML = `<div class="chapter-heading">${chapter}</div><div class="level-grid"></div>`;
      const grid = groupEl.querySelector('.level-grid')!;

      for (const lvl of lvls) {
        const prog = saveData[lvl.id];
        const loc = localizeLevel(lvl, this.locale);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `level-cell tappable ${currentMode === 'campaign' && lvl.id === currentLevelId ? 'active' : ''}`;
        btn.innerHTML = `
          <span class="num">${lvl.id}</span>
          <span class="lname">${loc.name}</span>
          <span class="level-stars">${renderMiniStars(prog?.stars ?? 0)}</span>
        `;
        btn.addEventListener('click', () => {
          this.closeAllModals();
          this.cb.onSelectLevel(lvl.id);
        });
        grid.appendChild(btn);
      }

      this.levelSheetBody.appendChild(groupEl);
    }
  }

  refreshAchievements(saveData: SaveData, endless: EndlessProgress, stats: CareerStats): void {
    const en = this.locale === 'en';
    const items = computeAchievements(saveData, endless, stats, this.locale);
    const unlockedCount = items.filter((a) => a.unlocked).length;
    const totalStars = Object.values(saveData).reduce((acc, p) => acc + p.stars, 0);
    const threeStarCount = Object.values(saveData).filter((p) => p.stars >= 3).length;

    const sub = this.root.querySelector('#ach-summary-sub');
    if (sub) {
      sub.textContent = en
        ? `Unlocked ${unlockedCount} / ${items.length} achievements`
        : `已解锁 ${unlockedCount} / ${items.length} 项荣誉成就`;
    }

    this.achSheetBody.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <span class="stat-k">${en ? 'Campaign Stars' : '主线总星数'}</span>
          <span class="stat-v">${totalStars} / ${LEVELS.length * 3}</span>
        </div>
        <div class="stat-card">
          <span class="stat-k">${en ? '3-Star Clears' : '满三星关卡'}</span>
          <span class="stat-v">${threeStarCount} / ${LEVELS.length}</span>
        </div>
        <div class="stat-card">
          <span class="stat-k">${en ? 'Endless Best' : '无尽最高纪录'}</span>
          <span class="stat-v">${en ? `Floor ${endless.bestFloor}` : `第 ${endless.bestFloor} 层`}</span>
        </div>
        <div class="stat-card">
          <span class="stat-k">${en ? 'Total Rolls' : '累计翻滚步数'}</span>
          <span class="stat-v">${stats.totalMoves}</span>
        </div>
      </div>

      <div class="ach-list">
        ${items
          .map(
            (a) => `
          <div class="ach-card ${a.unlocked ? 'unlocked' : ''}">
            <div class="ach-medal">${a.unlocked ? SVG.trophy : SVG.starDim}</div>
            <div class="ach-body">
              <div class="ach-top">
                <span class="ach-title">${a.title}</span>
                <span class="ach-prog-txt">${a.progressText}</span>
              </div>
              <div class="ach-desc">${a.desc}</div>
              <div class="ach-bar"><i style="width:${Math.round(a.progressRatio * 100)}%"></i></div>
            </div>
          </div>`,
          )
          .join('')}
      </div>
    `;
  }

  showVictory(
    level: LevelDef,
    steps: number,
    stars: 1 | 2 | 3,
    hasNext: boolean,
    endlessProgress?: EndlessProgress,
  ): void {
    const en = this.locale === 'en';
    const isEndless = Boolean(level.isEndless);
    const floor = level.endlessFloor ?? 1;
    const isCampaignFinale = !isEndless && !hasNext;
    const loc = localizeLevel(level, this.locale);

    const starSvg = (index: number, isCenter: boolean) => {
      const earned = index <= stars;
      const delay = (index - 1) * 140;
      return `
        <svg class="v-star-svg ${isCenter ? 'center-star' : ''} ${earned ? 'v-star-earned' : ''}"
             style="--star-delay:${delay}ms" viewBox="0 0 24 24">
          <path class="v-star-outline" pathLength="1"
            d="M12 2.4l2.92 6.02 6.64.94-4.82 4.68 1.15 6.6L12 17.52l-5.89 3.12 1.15-6.6-4.82-4.68 6.64-.94L12 2.4z"/>
        </svg>
      `;
    };

    this.victoryCard.innerHTML = `
      <div style="font-size:12px;color:var(--ink-secondary);font-weight:600;">
        ${
          isCampaignFinale
            ? en
              ? 'All 24 Levels Cleared · Master Sanctum Complete'
              : '主线全通 · 大师殿堂达成'
            : loc.chapter
        }
      </div>
      <h2 class="sheet-title" style="font-size:22px;">
        ${
          isEndless
            ? en
              ? `Floor ${floor} · ${loc.name}`
              : `第 ${floor} 层 · ${loc.name}`
            : en
              ? `Level ${level.id} · ${loc.name}`
              : `第 ${level.id} 关 · ${loc.name}`
        }
      </h2>
      <div class="victory-stars-row" aria-label="${en ? `Earned ${stars} stars` : `获得 ${stars} 星`}">
        ${starSvg(1, false)}
        ${starSvg(2, true)}
        ${starSvg(3, false)}
      </div>
      <div class="victory-metrics">
        <div class="metric-cell">
          <span class="metric-label">${en ? 'Your Moves' : '本次步数'}</span>
          <span class="metric-val">${steps}</span>
        </div>
        <div class="metric-cell">
          <span class="metric-label">${en ? '3-Star Par' : '三星最优'}</span>
          <span class="metric-val">${level.parSteps}</span>
        </div>
      </div>
      <div style="font-size:12.5px;color:var(--ink-secondary);">
        ${
          isCampaignFinale
            ? en
              ? 'Congratulations! Ready for Endless Trial?'
              : '恭喜通关全部 24 座浮空圣殿！欢迎踏入无尽试炼'
            : isEndless && endlessProgress
              ? en
                ? `Endless Best: Floor ${endlessProgress.bestFloor}`
                : `无尽纪录已达 ${endlessProgress.bestFloor} 层`
              : stars === 3
                ? en
                  ? 'Flawless optimal solution!'
                  : '完美最优解，六面步法分毫不差'
                : en
                  ? 'Cleared! Fewer moves unlock 3 stars.'
                  : '漂亮过关，精简步数即可斩获满星'
        }
      </div>
      <div class="victory-actions">
        <button class="cta-secondary tappable" id="btn-vic-replay" type="button">${en ? 'Replay' : '再试一次'}</button>
        ${
          isEndless
            ? `<button class="cta-primary endless tappable" id="btn-vic-next" type="button">${en ? `Floor ${floor + 1}` : `第 ${floor + 1} 层`} ${SVG.arrowRight}</button>`
            : hasNext
              ? `<button class="cta-primary tappable" id="btn-vic-next" type="button">${en ? 'Next Level' : '下一关'} ${SVG.arrowRight}</button>`
              : `<button class="cta-primary endless tappable" id="btn-vic-endless" type="button">${en ? 'Endless ∞' : '无尽试炼 ∞'}</button>`
        }
      </div>
    `;

    this.victoryCard.querySelector('#btn-vic-replay')!.addEventListener('click', () => {
      this.hideVictory();
      this.cb.onReset();
    });

    const nextBtn = this.victoryCard.querySelector('#btn-vic-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this.hideVictory();
        this.cb.onNextLevel();
      });
    } else {
      this.victoryCard.querySelector('#btn-vic-endless')?.addEventListener('click', () => {
        this.hideVictory();
        this.cb.onSwitchMode('endless');
      });
    }

    for (const id of this.starTimers) window.clearTimeout(id);
    this.starTimers = [];
    for (let s = 1 as 1 | 2 | 3; s <= stars; s = (s + 1) as 1 | 2 | 3) {
      const idx = s;
      const timerId = window.setTimeout(() => this.cb.onStarChime(idx), 180 + (idx - 1) * 140);
      this.starTimers.push(timerId);
    }

    this.victoryBackdrop.setAttribute('data-open', 'true');
    this.root.setAttribute('data-modal-open', 'true');
  }

  hideVictory(): void {
    this.victoryBackdrop.setAttribute('data-open', 'false');
    if (this.activeSheet === null) {
      this.root.setAttribute('data-modal-open', 'false');
    }
  }
}
