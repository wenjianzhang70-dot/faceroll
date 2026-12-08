import { MONETIZATION_POLICY } from '../platform/adConfig';
import type {
  CareerStats,
  DailyQuota,
  EndlessProgress,
  GameSettings,
  LevelProgress,
  SaveData,
} from './types';

const STORAGE_KEY = 'fanmian_fangkuai_save_v1';
const ENDLESS_KEY = 'fanmian_fangkuai_endless_v1';
const SETTINGS_KEY = 'fanmian_fangkuai_settings_v1';
const STATS_KEY = 'fanmian_fangkuai_stats_v1';
const QUOTA_KEY = 'fanmian_fangkuai_quota_v1';

function formatLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createFreshDailyQuota(dateKey: string): DailyQuota {
  return {
    dateKey,
    freeHintsLeft: MONETIZATION_POLICY.dailyFreeHints,
    freeRerollsLeft: MONETIZATION_POLICY.dailyFreeRerolls,
  };
}

/**
 * 平台无关存档适配器接口：
 * 后续上架微信 (wx.getStorageSync)、抖音 (tt.getStorageSync)、小红书 (xhs.getStorageSync) 时
 * 只需注入对应平台适配器即可，核心业务代码零改动。
 */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const defaultAdapter: StorageAdapter = {
  getItem(key: string): string | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, value);
      }
    } catch {
      // 忽略无痕/受限环境写入错误
    }
  },
};

const DEFAULT_ENDLESS: EndlessProgress = {
  currentFloor: 1,
  bestFloor: 0,
  totalCleared: 0,
  totalStars: 0,
};

export const DEFAULT_SETTINGS: GameSettings = {
  bgmEnabled: true,
  sfxEnabled: true,
  bgmVolume: 0.78,
  sfxVolume: 0.85,
  hapticsEnabled: true,
  highDpi: true,
  hasSeenOnboarding: false,
};

const DEFAULT_STATS: CareerStats = {
  totalMoves: 0,
  totalClears: 0,
};

function clamp01(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export class SaveManager {
  private adapter: StorageAdapter;
  private data: SaveData;
  private endless: EndlessProgress;
  private settings: GameSettings;
  private stats: CareerStats;
  private quota: DailyQuota;

  constructor(adapter: StorageAdapter = defaultAdapter) {
    this.adapter = adapter;
    this.data = this.loadCampaign();
    this.endless = this.loadEndless();
    this.settings = this.loadSettings();
    this.stats = this.loadStats();
    this.quota = this.loadQuota();
  }

  private loadCampaign(): SaveData {
    const raw = this.adapter.getItem(STORAGE_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as SaveData;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private loadEndless(): EndlessProgress {
    const raw = this.adapter.getItem(ENDLESS_KEY);
    if (!raw) return { ...DEFAULT_ENDLESS };
    try {
      const parsed = JSON.parse(raw) as Partial<EndlessProgress>;
      return {
        currentFloor: Math.max(1, Number(parsed.currentFloor) || 1),
        bestFloor: Math.max(0, Number(parsed.bestFloor) || 0),
        totalCleared: Math.max(0, Number(parsed.totalCleared) || 0),
        totalStars: Math.max(0, Number(parsed.totalStars) || 0),
      };
    } catch {
      return { ...DEFAULT_ENDLESS };
    }
  }

  private loadSettings(): GameSettings {
    const raw = this.adapter.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    try {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : DEFAULT_SETTINGS.bgmEnabled,
        sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
        bgmVolume: clamp01(parsed.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
        sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
        hapticsEnabled:
          typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : DEFAULT_SETTINGS.hapticsEnabled,
        highDpi: typeof parsed.highDpi === 'boolean' ? parsed.highDpi : DEFAULT_SETTINGS.highDpi,
        hasSeenOnboarding:
          typeof parsed.hasSeenOnboarding === 'boolean'
            ? parsed.hasSeenOnboarding
            : DEFAULT_SETTINGS.hasSeenOnboarding,
        ...(parsed.locale === 'zh' || parsed.locale === 'en' ? { locale: parsed.locale } : {}),
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private loadStats(): CareerStats {
    const raw = this.adapter.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    try {
      const parsed = JSON.parse(raw) as Partial<CareerStats>;
      return {
        totalMoves: Math.max(0, Number(parsed.totalMoves) || 0),
        totalClears: Math.max(0, Number(parsed.totalClears) || 0),
      };
    } catch {
      return { ...DEFAULT_STATS };
    }
  }

  private loadQuota(now: Date = new Date()): DailyQuota {
    const today = formatLocalDateKey(now);
    const raw = this.adapter.getItem(QUOTA_KEY);
    if (!raw) return createFreshDailyQuota(today);
    try {
      const parsed = JSON.parse(raw) as Partial<DailyQuota>;
      if (parsed.dateKey !== today) return createFreshDailyQuota(today);
      return {
        dateKey: today,
        freeHintsLeft: Math.max(
          0,
          Math.min(
            MONETIZATION_POLICY.dailyFreeHints,
            Number.isFinite(Number(parsed.freeHintsLeft))
              ? Number(parsed.freeHintsLeft)
              : MONETIZATION_POLICY.dailyFreeHints,
          ),
        ),
        freeRerollsLeft: Math.max(
          0,
          Math.min(
            MONETIZATION_POLICY.dailyFreeRerolls,
            Number.isFinite(Number(parsed.freeRerollsLeft))
              ? Number(parsed.freeRerollsLeft)
              : MONETIZATION_POLICY.dailyFreeRerolls,
          ),
        ),
      };
    } catch {
      return createFreshDailyQuota(today);
    }
  }

  private persistQuota(): void {
    this.adapter.setItem(QUOTA_KEY, JSON.stringify(this.quota));
  }

  private ensureTodayQuota(now: Date = new Date()): DailyQuota {
    const today = formatLocalDateKey(now);
    if (this.quota.dateKey !== today) {
      this.quota = createFreshDailyQuota(today);
      this.persistQuota();
    }
    return this.quota;
  }

  getDailyQuota(now: Date = new Date()): DailyQuota {
    return { ...this.ensureTodayQuota(now) };
  }

  consumeFreeHint(now: Date = new Date()): boolean {
    const q = this.ensureTodayQuota(now);
    if (q.freeHintsLeft <= 0) return false;
    this.quota = { ...q, freeHintsLeft: q.freeHintsLeft - 1 };
    this.persistQuota();
    return true;
  }

  consumeFreeReroll(now: Date = new Date()): boolean {
    const q = this.ensureTodayQuota(now);
    if (q.freeRerollsLeft <= 0) return false;
    this.quota = { ...q, freeRerollsLeft: q.freeRerollsLeft - 1 };
    this.persistQuota();
    return true;
  }

  private persistCampaign(): void {
    this.adapter.setItem(STORAGE_KEY, JSON.stringify(this.data));
  }

  private persistEndless(): void {
    this.adapter.setItem(ENDLESS_KEY, JSON.stringify(this.endless));
  }

  private persistSettings(): void {
    this.adapter.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
  }

  private persistStats(): void {
    this.adapter.setItem(STATS_KEY, JSON.stringify(this.stats));
  }

  getAll(): SaveData {
    return { ...this.data };
  }

  getLevel(levelId: number): LevelProgress | undefined {
    return this.data[levelId];
  }

  recordClear(levelId: number, steps: number, stars: 1 | 2 | 3): LevelProgress {
    const prev = this.data[levelId];
    const next: LevelProgress = {
      bestSteps: prev ? Math.min(prev.bestSteps, steps) : steps,
      stars: prev ? (Math.max(prev.stars, stars) as 1 | 2 | 3) : stars,
    };
    this.data = { ...this.data, [levelId]: next };
    this.stats = { ...this.stats, totalClears: this.stats.totalClears + 1 };
    this.persistCampaign();
    this.persistStats();
    return next;
  }

  getTotalStars(): number {
    return Object.values(this.data).reduce((sum, item) => sum + item.stars, 0);
  }

  getClearedCount(): number {
    return Object.keys(this.data).length;
  }

  getThreeStarCount(): number {
    return Object.values(this.data).filter((item) => item.stars >= 3).length;
  }

  getNextRecommendedLevelId(totalLevels = 24): number {
    for (let id = 1; id <= totalLevels; id++) {
      if (!this.data[id]) return id;
    }
    return totalLevels;
  }

  getEndless(): EndlessProgress {
    return { ...this.endless };
  }

  recordEndlessClear(floor: number, stars: 1 | 2 | 3): EndlessProgress {
    this.endless = {
      currentFloor: floor + 1,
      bestFloor: Math.max(this.endless.bestFloor, floor),
      totalCleared: this.endless.totalCleared + 1,
      totalStars: this.endless.totalStars + stars,
    };
    this.stats = { ...this.stats, totalClears: this.stats.totalClears + 1 };
    this.persistEndless();
    this.persistStats();
    return { ...this.endless };
  }

  recordMove(): CareerStats {
    this.stats = { ...this.stats, totalMoves: this.stats.totalMoves + 1 };
    this.persistStats();
    return { ...this.stats };
  }

  getCareerStats(): CareerStats {
    return { ...this.stats };
  }

  getSettings(): GameSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<GameSettings>): GameSettings {
    this.settings = {
      ...this.settings,
      ...patch,
      bgmVolume: patch.bgmVolume !== undefined ? clamp01(patch.bgmVolume, this.settings.bgmVolume) : this.settings.bgmVolume,
      sfxVolume: patch.sfxVolume !== undefined ? clamp01(patch.sfxVolume, this.settings.sfxVolume) : this.settings.sfxVolume,
    };
    this.persistSettings();
    return { ...this.settings };
  }

  /** 安全重置全部通关与无尽进度（保留玩家的音量与画质偏好） */
  resetProgress(): void {
    this.data = {};
    this.endless = { ...DEFAULT_ENDLESS };
    this.stats = { ...DEFAULT_STATS };
    this.settings = { ...this.settings, hasSeenOnboarding: false };
    this.persistCampaign();
    this.persistEndless();
    this.persistStats();
    this.persistSettings();
  }
}
