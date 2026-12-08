import type { StorageAdapter } from '../core/storage';
import {
  isValidAdUnitId,
  MONETIZATION_POLICY,
  resolvePlatformAdConfig,
  type MiniGameAdUnitConfig,
} from './adConfig';

export type PlatformKind =
  | 'wechat'
  | 'douyin'
  | 'xiaohongshu'
  | 'qq'
  | 'poki'
  | 'crazygames'
  | 'web';

interface MiniGameRewardedAd {
  show(): Promise<void>;
  load(): Promise<void>;
  onClose(cb: (res?: { isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { isEnded?: boolean }) => void): void;
  onError(cb: (err: unknown) => void): void;
  offError?(cb: (err: unknown) => void): void;
}

interface MiniGameInterstitialAd {
  show(): Promise<void>;
  load?(): Promise<void>;
  onClose(cb: () => void): void;
  offClose?(cb: () => void): void;
  onError(cb: (err: unknown) => void): void;
  offError?(cb: (err: unknown) => void): void;
  destroy?(): void;
}

interface MiniGameGlobal {
  getStorageSync?: (key: string) => unknown;
  setStorageSync?: (key: string, data: string) => void;
  vibrateShort?: (opts?: { type?: 'light' | 'medium' | 'heavy' }) => void;
  createWebAudioContext?: () => AudioContext;
  createRewardedVideoAd?: (opts: { adUnitId: string }) => MiniGameRewardedAd;
  createInterstitialAd?: (opts: { adUnitId: string }) => MiniGameInterstitialAd;
}

interface PokiSdkGlobal {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happyTime?: (magnitude?: number) => void;
  commercialBreak?: () => Promise<void>;
  rewardedBreak?: () => Promise<boolean>;
}

interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown, errorData?: unknown) => void;
}

interface CrazyGamesGameSettings {
  muteAudio?: boolean;
}

interface CrazyGamesGlobal {
  SDK?: {
    init?: () => Promise<void>;
    data?: {
      getItem?: (key: string) => string | null;
      setItem?: (key: string, value: string) => void;
      removeItem?: (key: string) => void;
    };
    game?: {
      loadingStart?: () => void;
      loadingStop?: () => void;
      gameplayStart?: () => void;
      gameplayStop?: () => void;
      happytime?: () => void;
      settings?: CrazyGamesGameSettings;
      addSettingsChangeListener?: (cb: (settings: CrazyGamesGameSettings) => void) => void;
      removeSettingsChangeListener?: (cb: (settings: CrazyGamesGameSettings) => void) => void;
    };
    ad?: {
      requestAd?: (type: 'midgame' | 'rewarded', callbacks: CrazyGamesAdCallbacks) => void;
    };
  };
}

interface HostGlobals {
  wx?: MiniGameGlobal;
  tt?: MiniGameGlobal;
  xhs?: MiniGameGlobal;
  qq?: MiniGameGlobal;
  PokiSDK?: PokiSdkGlobal;
  CrazyGames?: CrazyGamesGlobal;
}

export interface AdLifecycleHooks {
  onAdStart?: () => void;
  onAdEnd?: () => void;
}

export type RewardedAdPlacement = 'hint' | 'endless_reroll';

export interface RewardedAdResult {
  readonly rewarded: boolean;
  readonly reason: 'completed' | 'skipped' | 'unavailable' | 'error';
}

export interface InterstitialAdResult {
  readonly shown: boolean;
  readonly reason: 'completed' | 'cooldown' | 'unavailable' | 'error';
}

const initializedScopes = new WeakSet<object>();
const rewardedAdCache = new WeakMap<object, Map<string, MiniGameRewardedAd>>();
const lastAdShownAtMap = new WeakMap<object, number>();
let fallbackLastAdShownAt = -Infinity;

function getHostGlobals(scope: unknown = typeof globalThis !== 'undefined' ? globalThis : {}): HostGlobals {
  return (scope ?? {}) as HostGlobals;
}

function getScopeKey(scope?: unknown): object | null {
  const target = scope ?? (typeof globalThis !== 'undefined' ? globalThis : null);
  return target && typeof target === 'object' ? (target as object) : null;
}

function getLastAdTimestamp(scope?: unknown): number {
  const key = getScopeKey(scope);
  if (!key) return fallbackLastAdShownAt;
  return lastAdShownAtMap.get(key) ?? -Infinity;
}

function setLastAdTimestamp(ts: number, scope?: unknown): void {
  const key = getScopeKey(scope);
  if (!key) {
    fallbackLastAdShownAt = ts;
    return;
  }
  lastAdShownAtMap.set(key, ts);
}

/** 测试或场景重置时清空指定 scope 的广告冷却状态 */
export function resetAdCooldownForScope(scope?: unknown): void {
  const key = getScopeKey(scope);
  if (!key) {
    fallbackLastAdShownAt = -Infinity;
    return;
  }
  lastAdShownAtMap.delete(key);
}

/** 自动识别当前运行的宿主平台（微信/抖音/小红书/QQ小游戏、Poki、CrazyGames、标准 Web/PWA） */
export function detectPlatform(scope?: unknown): PlatformKind {
  const g = getHostGlobals(scope);
  if (g.tt && typeof g.tt.getStorageSync === 'function') return 'douyin';
  if (g.xhs && typeof g.xhs.getStorageSync === 'function') return 'xiaohongshu';
  if (g.qq && typeof g.qq.getStorageSync === 'function') return 'qq';
  if (g.wx && typeof g.wx.getStorageSync === 'function') return 'wechat';
  if (g.PokiSDK) return 'poki';
  if (g.CrazyGames?.SDK) return 'crazygames';
  return 'web';
}

function getMiniGameHost(scope?: unknown): MiniGameGlobal | null {
  const g = getHostGlobals(scope);
  const kind = detectPlatform(scope);
  if (kind === 'douyin') return g.tt ?? null;
  if (kind === 'xiaohongshu') return g.xhs ?? null;
  if (kind === 'qq') return g.qq ?? null;
  if (kind === 'wechat') return g.wx ?? null;
  return null;
}

function getMiniGameAdUnits(scope?: unknown): MiniGameAdUnitConfig | null {
  const kind = detectPlatform(scope);
  const cfg = resolvePlatformAdConfig(scope);
  if (kind === 'wechat') return cfg.wechat ?? null;
  if (kind === 'douyin') return cfg.douyin ?? null;
  if (kind === 'qq') return cfg.qq ?? null;
  if (kind === 'xiaohongshu') return cfg.xiaohongshu ?? null;
  return null;
}

/**
 * 异步初始化平台 SDK（幂等、永不抛错、永不阻塞无广告浏览器启动）：
 * - CrazyGames SDK v3 要求显式 await window.CrazyGames.SDK.init()
 * - Poki SDK v2 要求显式 PokiSDK.init() 并容忍拦截器 catch
 */
export async function initPlatformSdk(scope?: unknown): Promise<PlatformKind> {
  const kind = detectPlatform(scope);
  const g = getHostGlobals(scope);
  const key = getScopeKey(scope);
  if (key && initializedScopes.has(key)) return kind;
  if (key) initializedScopes.add(key);

  try {
    if (g.CrazyGames?.SDK?.init) {
      await g.CrazyGames.SDK.init();
    }
  } catch {
    // CrazyGames 本地非托管环境或拦截器下容错降级
  }

  try {
    if (g.PokiSDK?.init) {
      await g.PokiSDK.init();
    }
  } catch {
    // Poki 拦截器下按官方建议忽略并继续启动游戏
  }

  return kind;
}

/** 当前宿主环境是否具备可用的激励视频广告能力（纯 Web / itch.io 返回 false，绝不弹出假广告） */
export function hasRewardedAdSupport(scope?: unknown): boolean {
  const g = getHostGlobals(scope);
  if (typeof g.CrazyGames?.SDK?.ad?.requestAd === 'function') return true;
  if (typeof g.PokiSDK?.rewardedBreak === 'function') return true;
  const mini = getMiniGameHost(scope);
  const units = getMiniGameAdUnits(scope);
  return Boolean(mini?.createRewardedVideoAd && isValidAdUnitId(units?.rewardedAdUnitId));
}

/** 当前宿主环境是否具备可用的关卡间插屏广告能力 */
export function hasInterstitialAdSupport(scope?: unknown): boolean {
  const g = getHostGlobals(scope);
  if (typeof g.CrazyGames?.SDK?.ad?.requestAd === 'function') return true;
  if (typeof g.PokiSDK?.commercialBreak === 'function') return true;
  const mini = getMiniGameHost(scope);
  const units = getMiniGameAdUnits(scope);
  return Boolean(mini?.createInterstitialAd && isValidAdUnitId(units?.interstitialAdUnitId));
}

/** 创建跨平台存档适配器：小游戏走原生同步存储，CrazyGames 走官方云存档 Data Module，Web 自动走 localStorage */
export function createPlatformStorageAdapter(scope?: unknown): StorageAdapter {
  const mini = getMiniGameHost(scope);
  if (mini?.getStorageSync && mini?.setStorageSync) {
    return {
      getItem(key: string): string | null {
        try {
          const val = mini.getStorageSync!(key);
          return typeof val === 'string' && val.length > 0 ? val : null;
        } catch {
          return null;
        }
      },
      setItem(key: string, value: string): void {
        try {
          mini.setStorageSync!(key, value);
        } catch {
          // 忽略配额或受限存储异常
        }
      },
    };
  }

  const g = getHostGlobals(scope);
  if (
    typeof g.CrazyGames?.SDK?.data?.getItem === 'function' &&
    typeof g.CrazyGames?.SDK?.data?.setItem === 'function'
  ) {
    const cgData = g.CrazyGames.SDK.data;
    return {
      getItem(key: string): string | null {
        try {
          const val = cgData.getItem!(key);
          return typeof val === 'string' && val.length > 0 ? val : null;
        } catch {
          try {
            return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
          } catch {
            return null;
          }
        }
      },
      setItem(key: string, value: string): void {
        try {
          cgData.setItem!(key, value);
        } catch {
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(key, value);
            }
          } catch {
            // 忽略受限存储异常
          }
        }
      },
    };
  }

  return {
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
        // 忽略隐私浏览/沙箱写入限制
      }
    },
  };
}

/** 跨平台震动反馈：小游戏自动调用 vibrateShort，移动 Web 自动调用 navigator.vibrate */
export function triggerPlatformHaptic(
  style: 'light' | 'medium' | 'heavy' | number[],
  scope?: unknown,
): void {
  const mini = getMiniGameHost(scope);
  if (mini?.vibrateShort) {
    try {
      const type = Array.isArray(style) ? 'heavy' : style;
      mini.vibrateShort({ type });
      return;
    } catch {
      // 降级忽略
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      const pattern = Array.isArray(style)
        ? style
        : style === 'light'
          ? 9
          : style === 'medium'
            ? 16
            : 24;
      navigator.vibrate(pattern);
    } catch {
      // 忽略桌面/受限浏览器异常
    }
  }
}

/** 跨平台 WebAudio 上下文创建：优先兼容微信/抖音小游戏原生 WebAudioContext */
export function createPlatformAudioContext(scope?: unknown): AudioContext | null {
  const mini = getMiniGameHost(scope);
  if (mini?.createWebAudioContext) {
    try {
      return mini.createWebAudioContext();
    } catch {
      // 降级标准 AudioContext
    }
  }
  const win = scope
    ? (scope as Record<string, unknown>)
    : typeof window !== 'undefined'
      ? (window as unknown as Record<string, unknown>)
      : {};
  const AudioCtx = (win.AudioContext || win.webkitAudioContext) as (new () => AudioContext) | undefined;
  return AudioCtx ? new AudioCtx() : null;
}

export type PlatformLifecycleEvent =
  | 'loading_finished'
  | 'gameplay_start'
  | 'gameplay_stop'
  | 'happy_time';

/**
 * 订阅平台级强制静音（CrazyGames SDK v3 底栏静音按钮优先于局内音量设置）：
 * - 立即回调当前初始状态，并在平台设置变化时同步触发
 * - 返回卸载函数便于热更新或销毁清理
 */
export function subscribePlatformMute(
  onMuteChange: (muted: boolean) => void,
  scope?: unknown,
): () => void {
  const g = getHostGlobals(scope);
  const cgGame = g.CrazyGames?.SDK?.game;
  if (!cgGame) return () => {};

  try {
    if (cgGame.settings && typeof cgGame.settings.muteAudio === 'boolean') {
      onMuteChange(cgGame.settings.muteAudio);
    }
    if (typeof cgGame.addSettingsChangeListener === 'function') {
      const listener = (next: CrazyGamesGameSettings) => {
        if (typeof next?.muteAudio === 'boolean') {
          onMuteChange(next.muteAudio);
        }
      };
      cgGame.addSettingsChangeListener(listener);
      return () => {
        try {
          cgGame.removeSettingsChangeListener?.(listener);
        } catch {
          // 忽略卸载异常
        }
      };
    }
  } catch {
    // 平台监听异常不阻断启动
  }
  return () => {};
}

/** 零侵入桥接海外 Web 游戏平台 SDK（Poki / CrazyGames v3）的必填生命周期钩子 */
export function notifyPlatformEvent(event: PlatformLifecycleEvent, scope?: unknown): void {
  const g = getHostGlobals(scope);
  try {
    if (g.PokiSDK) {
      if (event === 'loading_finished') g.PokiSDK.gameLoadingFinished?.();
      else if (event === 'gameplay_start') g.PokiSDK.gameplayStart?.();
      else if (event === 'gameplay_stop') g.PokiSDK.gameplayStop?.();
      else if (event === 'happy_time') g.PokiSDK.happyTime?.(0.8);
    }
    if (g.CrazyGames?.SDK?.game) {
      if (event === 'loading_finished') g.CrazyGames.SDK.game.loadingStop?.();
      else if (event === 'gameplay_start') g.CrazyGames.SDK.game.gameplayStart?.();
      else if (event === 'gameplay_stop') g.CrazyGames.SDK.game.gameplayStop?.();
      else if (event === 'happy_time') g.CrazyGames.SDK.game.happytime?.();
    }
  } catch {
    // 平台 SDK 异常绝不阻断游戏主流程
  }
}

function getOrCreateMiniRewardedAd(
  mini: MiniGameGlobal,
  adUnitId: string,
  scope?: unknown,
): MiniGameRewardedAd {
  const key = getScopeKey(scope);
  if (key) {
    let perScope = rewardedAdCache.get(key);
    if (!perScope) {
      perScope = new Map<string, MiniGameRewardedAd>();
      rewardedAdCache.set(key, perScope);
    }
    const existing = perScope.get(adUnitId);
    if (existing) return existing;
    const created = mini.createRewardedVideoAd!({ adUnitId });
    perScope.set(adUnitId, created);
    return created;
  }
  return mini.createRewardedVideoAd!({ adUnitId });
}

/**
 * 统一激励视频广告调用（支持 CrazyGames SDK v3 / Poki SDK v2 / 微信·抖音·QQ·小红书小游戏）：
 * - 完整保障 onAdStart / onAdEnd 配对调用（静音与恢复、暂停与继续），绝不死锁输入
 * - 激励视频完整观看后顺带刷新插屏冷却计时，避免玩家刚看完激励广告又紧接着弹出插屏
 */
export async function showRewardedAd(
  _placement: RewardedAdPlacement,
  hooks: AdLifecycleHooks = {},
  options: { scope?: unknown; now?: () => number } = {},
): Promise<RewardedAdResult> {
  const scope = options.scope;
  const now = options.now ?? (() => Date.now());
  const g = getHostGlobals(scope);

  if (!hasRewardedAdSupport(scope)) {
    return { rewarded: false, reason: 'unavailable' };
  }

  let started = false;
  const beginAd = () => {
    if (started) return;
    started = true;
    hooks.onAdStart?.();
  };
  const endAd = () => {
    if (!started) return;
    started = false;
    hooks.onAdEnd?.();
  };

  // 1. CrazyGames SDK v3（官方回调模式）
  if (typeof g.CrazyGames?.SDK?.ad?.requestAd === 'function') {
    return new Promise<RewardedAdResult>((resolve) => {
      let settled = false;
      const finish = (result: RewardedAdResult) => {
        if (settled) return;
        settled = true;
        if (result.rewarded) setLastAdTimestamp(now(), scope);
        endAd();
        resolve(result);
      };
      beginAd();
      try {
        g.CrazyGames!.SDK!.ad!.requestAd!('rewarded', {
          adStarted: () => beginAd(),
          adFinished: () => finish({ rewarded: true, reason: 'completed' }),
          adError: () => finish({ rewarded: false, reason: 'error' }),
        });
      } catch {
        finish({ rewarded: false, reason: 'error' });
      }
    });
  }

  // 2. Poki SDK v2（Promise<boolean> 模式）
  if (typeof g.PokiSDK?.rewardedBreak === 'function') {
    beginAd();
    try {
      const granted = await g.PokiSDK.rewardedBreak();
      if (granted) setLastAdTimestamp(now(), scope);
      return granted
        ? { rewarded: true, reason: 'completed' }
        : { rewarded: false, reason: 'skipped' };
    } catch {
      return { rewarded: false, reason: 'error' };
    } finally {
      endAd();
    }
  }

  // 3. 国内小游戏（微信 / 抖音 / QQ / 小红书，全局单例 + 严格 offClose 防重复发奖）
  const mini = getMiniGameHost(scope);
  const units = getMiniGameAdUnits(scope);
  if (mini?.createRewardedVideoAd && isValidAdUnitId(units?.rewardedAdUnitId)) {
    return new Promise<RewardedAdResult>((resolve) => {
      let settled = false;
      const ad = getOrCreateMiniRewardedAd(mini, units!.rewardedAdUnitId!, scope);

      const cleanup = () => {
        ad.offClose?.(onClose);
        ad.offError?.(onError);
      };
      const finish = (result: RewardedAdResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (result.rewarded) setLastAdTimestamp(now(), scope);
        endAd();
        resolve(result);
      };
      const onClose = (res?: { isEnded?: boolean }) => {
        // 微信基础库 < 2.1.0 时 res 为 undefined，官方建议按完整观看兼容；>= 2.1.0 严格校验 res.isEnded
        const isCompleted = res === undefined || Boolean(res.isEnded);
        finish(
          isCompleted
            ? { rewarded: true, reason: 'completed' }
            : { rewarded: false, reason: 'skipped' },
        );
      };
      const onError = () => {
        finish({ rewarded: false, reason: 'error' });
      };

      ad.onClose(onClose);
      ad.onError(onError);
      beginAd();

      ad.show().catch(() => {
        ad.load()
          .then(() => ad.show())
          .catch(() => finish({ rewarded: false, reason: 'error' }));
      });
    });
  }

  return { rewarded: false, reason: 'unavailable' };
}

/**
 * 统一关卡间温和插屏广告调用：
 * - 硬锁最小冷却间隔（默认 180 秒 / 3 分钟），兼顾玩家体验与 CrazyGames 审核硬标准
 * - 无广告平台或冷却期内零等待立即返回
 */
export async function showInterstitialAd(
  hooks: AdLifecycleHooks = {},
  options: { scope?: unknown; now?: () => number; minIntervalMs?: number } = {},
): Promise<InterstitialAdResult> {
  const scope = options.scope;
  const now = options.now ?? (() => Date.now());
  const minIntervalMs = options.minIntervalMs ?? MONETIZATION_POLICY.minInterstitialIntervalMs;
  const g = getHostGlobals(scope);

  if (!hasInterstitialAdSupport(scope)) {
    return { shown: false, reason: 'unavailable' };
  }

  const currentTs = now();
  const lastTs = getLastAdTimestamp(scope);
  if (currentTs - lastTs < minIntervalMs) {
    return { shown: false, reason: 'cooldown' };
  }

  let started = false;
  const beginAd = () => {
    if (started) return;
    started = true;
    hooks.onAdStart?.();
  };
  const endAd = () => {
    if (!started) return;
    started = false;
    hooks.onAdEnd?.();
  };

  // 1. CrazyGames SDK v3
  if (typeof g.CrazyGames?.SDK?.ad?.requestAd === 'function') {
    return new Promise<InterstitialAdResult>((resolve) => {
      let settled = false;
      const finish = (result: InterstitialAdResult) => {
        if (settled) return;
        settled = true;
        if (result.shown) setLastAdTimestamp(now(), scope);
        endAd();
        resolve(result);
      };
      beginAd();
      try {
        g.CrazyGames!.SDK!.ad!.requestAd!('midgame', {
          adStarted: () => beginAd(),
          adFinished: () => finish({ shown: true, reason: 'completed' }),
          adError: () => finish({ shown: false, reason: 'error' }),
        });
      } catch {
        finish({ shown: false, reason: 'error' });
      }
    });
  }

  // 2. Poki SDK v2
  if (typeof g.PokiSDK?.commercialBreak === 'function') {
    beginAd();
    try {
      await g.PokiSDK.commercialBreak();
      setLastAdTimestamp(now(), scope);
      return { shown: true, reason: 'completed' };
    } catch {
      return { shown: false, reason: 'error' };
    } finally {
      endAd();
    }
  }

  // 3. 国内小游戏（微信 / 抖音 / QQ / 小红书）
  const mini = getMiniGameHost(scope);
  const units = getMiniGameAdUnits(scope);
  if (mini?.createInterstitialAd && isValidAdUnitId(units?.interstitialAdUnitId)) {
    return new Promise<InterstitialAdResult>((resolve) => {
      let settled = false;
      const ad = mini.createInterstitialAd!({ adUnitId: units!.interstitialAdUnitId! });

      const cleanup = () => {
        ad.offClose?.(onClose);
        ad.offError?.(onError);
        ad.destroy?.();
      };
      const finish = (result: InterstitialAdResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (result.shown) setLastAdTimestamp(now(), scope);
        endAd();
        resolve(result);
      };
      const onClose = () => finish({ shown: true, reason: 'completed' });
      const onError = () => finish({ shown: false, reason: 'error' });

      ad.onClose(onClose);
      ad.onError(onError);
      beginAd();

      ad.show().catch(() => finish({ shown: false, reason: 'error' }));
    });
  }

  return { shown: false, reason: 'unavailable' };
}
