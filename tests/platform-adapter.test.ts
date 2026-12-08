import { describe, expect, it, vi } from 'vitest';
import { isValidAdUnitId } from '../src/platform/adConfig';
import {
  createPlatformStorageAdapter,
  detectPlatform,
  hasInterstitialAdSupport,
  hasRewardedAdSupport,
  initPlatformSdk,
  notifyPlatformEvent,
  resetAdCooldownForScope,
  showInterstitialAd,
  showRewardedAd,
  subscribePlatformMute,
  triggerPlatformHaptic,
} from '../src/platform/platformAdapter';

describe('Multi-Platform Runtime & Ad Adapter', () => {
  it('detects WeChat, Douyin, Xiaohongshu, QQ, Poki, CrazyGames, and Web hosts cleanly', () => {
    const stub = { getStorageSync: () => '', setStorageSync: () => {} };
    expect(detectPlatform({ wx: stub })).toBe('wechat');
    expect(detectPlatform({ tt: stub })).toBe('douyin');
    expect(detectPlatform({ xhs: stub })).toBe('xiaohongshu');
    expect(detectPlatform({ qq: stub })).toBe('qq');
    expect(detectPlatform({ PokiSDK: {} })).toBe('poki');
    expect(detectPlatform({ CrazyGames: { SDK: { game: {} } } })).toBe('crazygames');
    expect(detectPlatform({})).toBe('web');
  });

  it('rejects empty and placeholder ad unit IDs so unconfigured mini-games stay silent', () => {
    expect(isValidAdUnitId('')).toBe(false);
    expect(isValidAdUnitId('YOUR_WECHAT_REWARDED_AD_UNIT_ID')).toBe(false);
    expect(isValidAdUnitId('PLACEHOLDER_123')).toBe(false);
    expect(isValidAdUnitId('adunit-a1b2c3d4e5f6')).toBe(true);
  });

  it('routes storage and haptics to mini-game APIs when running inside WeChat/Douyin host', () => {
    const store = new Map<string, string>();
    const vibrateShort = vi.fn();
    const host = {
      wx: {
        getStorageSync: (k: string) => store.get(k) ?? '',
        setStorageSync: (k: string, v: string) => {
          store.set(k, v);
        },
        vibrateShort,
      },
    };

    const adapter = createPlatformStorageAdapter(host);
    expect(adapter.getItem('k1')).toBeNull();
    adapter.setItem('k1', '{"ok":true}');
    expect(adapter.getItem('k1')).toBe('{"ok":true}');

    triggerPlatformHaptic('medium', host);
    expect(vibrateShort).toHaveBeenCalledWith({ type: 'medium' });
  });

  it('initializes CrazyGames v3 and Poki v2 SDKs idempotently and tolerates adblock failures', async () => {
    const cgInit = vi.fn().mockResolvedValue(undefined);
    const pokiInit = vi.fn().mockRejectedValue(new Error('adblock'));
    const scope = {
      CrazyGames: { SDK: { init: cgInit, game: {} } },
      PokiSDK: { init: pokiInit },
    };

    expect(await initPlatformSdk(scope)).toBe('poki');
    expect(await initPlatformSdk(scope)).toBe('poki');
    expect(cgInit).toHaveBeenCalledTimes(1);
    expect(pokiInit).toHaveBeenCalledTimes(1);
  });

  it('forwards lifecycle events to Poki and CrazyGames SDKs safely without throwing', () => {
    const poki = {
      gameLoadingFinished: vi.fn(),
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
      happyTime: vi.fn(),
    };
    const cg = {
      loadingStop: vi.fn(),
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
      happytime: vi.fn(),
    };
    const scope = { PokiSDK: poki, CrazyGames: { SDK: { game: cg } } };

    notifyPlatformEvent('loading_finished', scope);
    notifyPlatformEvent('gameplay_start', scope);
    notifyPlatformEvent('happy_time', scope);
    notifyPlatformEvent('gameplay_stop', scope);

    expect(poki.gameLoadingFinished).toHaveBeenCalledTimes(1);
    expect(poki.gameplayStart).toHaveBeenCalledTimes(1);
    expect(poki.happyTime).toHaveBeenCalledTimes(1);
    expect(poki.gameplayStop).toHaveBeenCalledTimes(1);
    expect(cg.loadingStop).toHaveBeenCalledTimes(1);
    expect(cg.gameplayStart).toHaveBeenCalledTimes(1);
    expect(cg.happytime).toHaveBeenCalledTimes(1);
    expect(cg.gameplayStop).toHaveBeenCalledTimes(1);
  });

  it('handles CrazyGames SDK v3 rewarded and 180s-throttled midgame ads with paired audio hooks', async () => {
    const requestAd = vi.fn((_type: 'midgame' | 'rewarded', cb: { adStarted?: () => void; adFinished?: () => void }) => {
      cb.adStarted?.();
      cb.adFinished?.();
    });
    const scope = { CrazyGames: { SDK: { ad: { requestAd }, game: {} } } };
    resetAdCooldownForScope(scope);

    expect(hasRewardedAdSupport(scope)).toBe(true);
    expect(hasInterstitialAdSupport(scope)).toBe(true);
    expect(hasRewardedAdSupport({})).toBe(false);

    let clock = 1_000_000;
    const onAdStart = vi.fn();
    const onAdEnd = vi.fn();

    const mid1 = await showInterstitialAd({ onAdStart, onAdEnd }, { scope, now: () => clock });
    expect(mid1).toEqual({ shown: true, reason: 'completed' });
    expect(onAdStart).toHaveBeenCalledTimes(1);
    expect(onAdEnd).toHaveBeenCalledTimes(1);

    // 100 秒后仍在 180 秒冷却期内，必须零等待拦截
    clock += 100_000;
    const midBlocked = await showInterstitialAd({ onAdStart, onAdEnd }, { scope, now: () => clock });
    expect(midBlocked).toEqual({ shown: false, reason: 'cooldown' });
    expect(requestAd).toHaveBeenCalledTimes(1);

    // 玩家主动看完激励视频后应发放奖励，并顺带刷新插屏冷却计时
    const rew = await showRewardedAd('hint', { onAdStart, onAdEnd }, { scope, now: () => clock });
    expect(rew).toEqual({ rewarded: true, reason: 'completed' });
    expect(onAdStart).toHaveBeenCalledTimes(2);
    expect(onAdEnd).toHaveBeenCalledTimes(2);

    // 刚看完激励视频 60 秒内不应再弹插屏
    clock += 60_000;
    expect(await showInterstitialAd({}, { scope, now: () => clock })).toEqual({
      shown: false,
      reason: 'cooldown',
    });

    // 满 180 秒后放行下一次温和插屏
    clock += 120_000;
    expect(await showInterstitialAd({}, { scope, now: () => clock })).toEqual({
      shown: true,
      reason: 'completed',
    });
  });

  it('handles Poki SDK v2 rewardedBreak (completed vs skipped) and commercialBreak', async () => {
    const rewardedBreak = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const commercialBreak = vi.fn().mockResolvedValue(undefined);
    const scope = { PokiSDK: { rewardedBreak, commercialBreak } };
    resetAdCooldownForScope(scope);

    const r1 = await showRewardedAd('hint', {}, { scope, now: () => 10_000 });
    expect(r1).toEqual({ rewarded: true, reason: 'completed' });

    const r2 = await showRewardedAd('endless_reroll', {}, { scope, now: () => 20_000 });
    expect(r2).toEqual({ rewarded: false, reason: 'skipped' });

    const c1 = await showInterstitialAd({}, { scope, now: () => 250_000 });
    expect(c1).toEqual({ shown: true, reason: 'completed' });
    expect(commercialBreak).toHaveBeenCalledTimes(1);
  });

  it('handles WeChat mini-game rewarded video retry, isEnded check, and offClose leak prevention', async () => {
    let closeListeners: Array<(res?: { isEnded?: boolean }) => void> = [];
    let errorListeners: Array<(err: unknown) => void> = [];
    let showAttempt = 0;

    const fakeRewardedAd = {
      load: vi.fn().mockResolvedValue(undefined),
      show: vi.fn(() => {
        showAttempt += 1;
        if (showAttempt === 1) {
          return Promise.reject(new Error('not loaded yet'));
        }
        queueMicrotask(() => {
          const isEnded = showAttempt === 2;
          [...closeListeners].forEach((fn) => fn({ isEnded }));
        });
        return Promise.resolve();
      }),
      onClose: vi.fn((cb: (res?: { isEnded?: boolean }) => void) => {
        closeListeners.push(cb);
      }),
      offClose: vi.fn((cb: (res?: { isEnded?: boolean }) => void) => {
        closeListeners = closeListeners.filter((f) => f !== cb);
      }),
      onError: vi.fn((cb: (err: unknown) => void) => {
        errorListeners.push(cb);
      }),
      offError: vi.fn((cb: (err: unknown) => void) => {
        errorListeners = errorListeners.filter((f) => f !== cb);
      }),
    };

    const createRewardedVideoAd = vi.fn(() => fakeRewardedAd);
    const scope = {
      wx: {
        getStorageSync: () => '',
        setStorageSync: () => {},
        createRewardedVideoAd,
      },
      __FACEROLL_AD_CONFIG__: {
        wechat: {
          rewardedAdUnitId: 'adunit-wechat-rewarded-001',
        },
      },
    };

    expect(hasRewardedAdSupport(scope)).toBe(true);
    expect(hasInterstitialAdSupport(scope)).toBe(false);

    // 第一次 show 失败自动 load + retry，最终 isEnded=true 发奖
    const res1 = await showRewardedAd('hint', {}, { scope, now: () => 1_000 });
    expect(res1).toEqual({ rewarded: true, reason: 'completed' });
    expect(fakeRewardedAd.load).toHaveBeenCalledTimes(1);
    expect(closeListeners).toHaveLength(0);

    // 第二次复用同一全局单例，中途关闭（isEnded=false）不发奖，且监听正确清理
    const res2 = await showRewardedAd('hint', {}, { scope, now: () => 2_000 });
    expect(res2).toEqual({ rewarded: false, reason: 'skipped' });
    expect(createRewardedVideoAd).toHaveBeenCalledTimes(1);
    expect(closeListeners).toHaveLength(0);
  });

  it('routes cloud saves to CrazyGames SDK Data Module and syncs platform muteAudio setting', () => {
    const cloud = new Map<string, string>();
    const listeners: Array<(s: { muteAudio?: boolean }) => void> = [];
    const removeListener = vi.fn();

    const scope = {
      CrazyGames: {
        SDK: {
          data: {
            getItem: (k: string) => cloud.get(k) ?? null,
            setItem: (k: string, v: string) => {
              cloud.set(k, v);
            },
          },
          game: {
            settings: { muteAudio: true },
            addSettingsChangeListener: (cb: (s: { muteAudio?: boolean }) => void) => {
              listeners.push(cb);
            },
            removeSettingsChangeListener: removeListener,
          },
        },
      },
    };

    const storage = createPlatformStorageAdapter(scope);
    storage.setItem('save', '{"lvl":24}');
    expect(storage.getItem('save')).toBe('{"lvl":24}');
    expect(cloud.get('save')).toBe('{"lvl":24}');

    const states: boolean[] = [];
    const unsub = subscribePlatformMute((m) => states.push(m), scope);
    expect(states).toEqual([true]);
    listeners.forEach((cb) => cb({ muteAudio: false }));
    expect(states).toEqual([true, false]);
    unsub();
    expect(removeListener).toHaveBeenCalledTimes(1);
  });
});
