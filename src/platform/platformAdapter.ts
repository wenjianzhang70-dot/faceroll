import type { StorageAdapter } from '../core/storage';

export type PlatformKind =
  | 'wechat'
  | 'douyin'
  | 'xiaohongshu'
  | 'qq'
  | 'poki'
  | 'crazygames'
  | 'web';

interface MiniGameGlobal {
  getStorageSync?: (key: string) => unknown;
  setStorageSync?: (key: string, data: string) => void;
  vibrateShort?: (opts?: { type?: 'light' | 'medium' | 'heavy' }) => void;
  createWebAudioContext?: () => AudioContext;
}

interface PokiSdkGlobal {
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happyTime?: (magnitude?: number) => void;
}

interface CrazyGamesGlobal {
  SDK?: {
    game?: {
      gameplayStart?: () => void;
      gameplayStop?: () => void;
      happytime?: () => void;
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

function getHostGlobals(scope: unknown = typeof globalThis !== 'undefined' ? globalThis : {}): HostGlobals {
  return (scope ?? {}) as HostGlobals;
}

/** 自动识别当前运行的宿主平台（微信/抖音/小红书/QQ小游戏、Poki、CrazyGames、标准 Web/PWA） */
export function detectPlatform(scope?: unknown): PlatformKind {
  const g = getHostGlobals(scope);
  if (g.tt && typeof g.tt.getStorageSync === 'function') return 'douyin';
  if (g.xhs && typeof g.xhs.getStorageSync === 'function') return 'xiaohongshu';
  if (g.qq && typeof g.qq.getStorageSync === 'function') return 'qq';
  if (g.wx && typeof g.wx.getStorageSync === 'function') return 'wechat';
  if (g.PokiSDK) return 'poki';
  if (g.CrazyGames?.SDK?.game) return 'crazygames';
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

/** 创建跨平台存档适配器：小游戏宿主自动走原生同步存储，Web/App 自动走 localStorage */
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
  const win = scope ? (scope as Record<string, unknown>) : (typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {});
  const AudioCtx = (win.AudioContext || win.webkitAudioContext) as (new () => AudioContext) | undefined;
  return AudioCtx ? new AudioCtx() : null;
}

export type PlatformLifecycleEvent =
  | 'loading_finished'
  | 'gameplay_start'
  | 'gameplay_stop'
  | 'happy_time';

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
      if (event === 'gameplay_start') g.CrazyGames.SDK.game.gameplayStart?.();
      else if (event === 'gameplay_stop') g.CrazyGames.SDK.game.gameplayStop?.();
      else if (event === 'happy_time') g.CrazyGames.SDK.game.happytime?.();
    }
  } catch {
    // 平台 SDK 异常绝不阻断游戏主流程
  }
}
