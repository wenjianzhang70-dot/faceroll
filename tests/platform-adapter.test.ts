import { describe, expect, it, vi } from 'vitest';
import {
  createPlatformStorageAdapter,
  detectPlatform,
  notifyPlatformEvent,
  triggerPlatformHaptic,
} from '../src/platform/platformAdapter';

describe('Multi-Platform Runtime Adapter', () => {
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

  it('forwards lifecycle events to Poki and CrazyGames SDKs safely without throwing', () => {
    const poki = {
      gameLoadingFinished: vi.fn(),
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
      happyTime: vi.fn(),
    };
    const cg = {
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
    expect(cg.gameplayStart).toHaveBeenCalledTimes(1);
    expect(cg.happytime).toHaveBeenCalledTimes(1);
    expect(cg.gameplayStop).toHaveBeenCalledTimes(1);
  });
});
