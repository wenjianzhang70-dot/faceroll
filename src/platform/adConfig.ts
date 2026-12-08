export interface MiniGameAdUnitConfig {
  readonly rewardedAdUnitId?: string;
  readonly interstitialAdUnitId?: string;
}

export interface PlatformAdConfig {
  readonly wechat?: MiniGameAdUnitConfig;
  readonly douyin?: MiniGameAdUnitConfig;
  readonly qq?: MiniGameAdUnitConfig;
  readonly xiaohongshu?: MiniGameAdUnitConfig;
}

/**
 * 温和不破坏解谜心流的商业化参数（全平台统一）：
 * - 每日赠送 3 次免费 BFS 最优提示 + 2 次无尽试炼免费换题
 * - 免费额度用完后，仅在已接入广告 SDK 的平台弹出自愿激励视频解锁
 * - 关卡间插屏硬锁 ≥ 180 秒（3 分钟）冷却，满足 CrazyGames 硬性审核规则且保护心流
 * - 新手前 3 关（1–3 关）零插屏广告
 */
export const MONETIZATION_POLICY = {
  dailyFreeHints: 3,
  dailyFreeRerolls: 2,
  minInterstitialIntervalMs: 180_000,
  interstitialMinCampaignLevel: 4,
} as const;

/**
 * 国内小游戏广告位配置（开通流量主后在对应小游戏模板的 ad-config.js 中覆盖 globalThis.__FACEROLL_AD_CONFIG__，
 * 或直接填入此处重新构建；留空或占位符状态不会向 SDK 发送非法 adUnitId）。
 */
export const DEFAULT_AD_CONFIG: PlatformAdConfig = {
  wechat: {
    rewardedAdUnitId: '',
    interstitialAdUnitId: '',
  },
  douyin: {
    rewardedAdUnitId: '',
    interstitialAdUnitId: '',
  },
  qq: {
    rewardedAdUnitId: '',
    interstitialAdUnitId: '',
  },
  xiaohongshu: {
    rewardedAdUnitId: '',
    interstitialAdUnitId: '',
  },
};

export function isValidAdUnitId(id: string | undefined): id is string {
  if (!id) return false;
  const trimmed = id.trim();
  if (trimmed.length < 6) return false;
  if (/^(YOUR_|PLACEHOLDER|TODO|TEST_REPLACE)/i.test(trimmed)) return false;
  return true;
}

export function resolvePlatformAdConfig(scope?: unknown): PlatformAdConfig {
  const g = (scope ?? (typeof globalThis !== 'undefined' ? globalThis : {})) as {
    __FACEROLL_AD_CONFIG__?: PlatformAdConfig;
  };
  const override = g.__FACEROLL_AD_CONFIG__;
  if (!override) return DEFAULT_AD_CONFIG;
  return {
    wechat: { ...DEFAULT_AD_CONFIG.wechat, ...override.wechat },
    douyin: { ...DEFAULT_AD_CONFIG.douyin, ...override.douyin },
    qq: { ...DEFAULT_AD_CONFIG.qq, ...override.qq },
    xiaohongshu: { ...DEFAULT_AD_CONFIG.xiaohongshu, ...override.xiaohongshu },
  };
}
