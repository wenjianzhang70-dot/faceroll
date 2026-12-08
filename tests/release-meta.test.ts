import { describe, expect, it } from 'vitest';
import { computeAchievements } from '../src/core/achievements';
import { DEFAULT_SETTINGS, SaveManager, type StorageAdapter } from '../src/core/storage';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('Release Storage Settings & Achievements', () => {
  it('persists audio/quality settings, clamps volumes, and preserves preferences on progress reset', () => {
    const mem = createMemoryStorage();
    const sm1 = new SaveManager(mem);

    expect(sm1.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(sm1.getNextRecommendedLevelId(24)).toBe(1);

    sm1.updateSettings({
      bgmVolume: 1.4,
      sfxVolume: -0.2,
      highDpi: false,
      hapticsEnabled: false,
      hasSeenOnboarding: true,
    });
    sm1.recordMove();
    sm1.recordMove();
    sm1.recordClear(1, 4, 3);
    sm1.recordEndlessClear(1, 3);

    // 重新加载验证持久化
    const sm2 = new SaveManager(mem);
    expect(sm2.getSettings().bgmVolume).toBe(1);
    expect(sm2.getSettings().sfxVolume).toBe(0);
    expect(sm2.getSettings().highDpi).toBe(false);
    expect(sm2.getSettings().hapticsEnabled).toBe(false);
    expect(sm2.getCareerStats().totalMoves).toBe(2);
    expect(sm2.getNextRecommendedLevelId(24)).toBe(2);

    // 重置进度应清空星级、无尽、步数并恢复新手引导，但保留音量与画质偏好
    sm2.resetProgress();
    expect(sm2.getTotalStars()).toBe(0);
    expect(sm2.getEndless().bestFloor).toBe(0);
    expect(sm2.getCareerStats().totalMoves).toBe(0);
    expect(sm2.getSettings().hasSeenOnboarding).toBe(false);
    expect(sm2.getSettings().highDpi).toBe(false);
    expect(sm2.getSettings().bgmVolume).toBe(1);
  });

  it('computes all 8 achievements deterministically across progression milestones', () => {
    const empty = computeAchievements(
      {},
      { currentFloor: 1, bestFloor: 0, totalCleared: 0, totalStars: 0 },
      { totalMoves: 0, totalClears: 0 },
    );
    expect(empty).toHaveLength(8);
    expect(empty.every((a) => !a.unlocked)).toBe(true);

    const fullSave: Record<number, { bestSteps: number; stars: 1 | 2 | 3 }> = {};
    for (let id = 1; id <= 24; id++) {
      fullSave[id] = { bestSteps: 5, stars: 3 };
    }
    const mastered = computeAchievements(
      fullSave,
      { currentFloor: 6, bestFloor: 5, totalCleared: 5, totalStars: 15 },
      { totalMoves: 320, totalClears: 29 },
    );
    expect(mastered.every((a) => a.unlocked)).toBe(true);
    expect(mastered.every((a) => a.progressRatio === 1)).toBe(true);
  });

  it('tracks daily free hint and endless reroll quotas and resets automatically on a new day', () => {
    const mem = createMemoryStorage();
    const sm = new SaveManager(mem);
    const day1 = new Date(2026, 11, 8, 10, 0, 0);
    const day2 = new Date(2026, 11, 9, 9, 0, 0);

    expect(sm.getDailyQuota(day1)).toEqual({
      dateKey: '2026-12-08',
      freeHintsLeft: 3,
      freeRerollsLeft: 2,
    });

    expect(sm.consumeFreeHint(day1)).toBe(true);
    expect(sm.consumeFreeHint(day1)).toBe(true);
    expect(sm.consumeFreeHint(day1)).toBe(true);
    expect(sm.consumeFreeHint(day1)).toBe(false);

    expect(sm.consumeFreeReroll(day1)).toBe(true);
    expect(sm.consumeFreeReroll(day1)).toBe(true);
    expect(sm.consumeFreeReroll(day1)).toBe(false);

    // 同日重启保持已消耗额度
    const smReload = new SaveManager(mem);
    expect(smReload.getDailyQuota(day1).freeHintsLeft).toBe(0);
    expect(smReload.getDailyQuota(day1).freeRerollsLeft).toBe(0);

    // 跨日自动恢复满额免费次数
    expect(smReload.getDailyQuota(day2)).toEqual({
      dateKey: '2026-12-09',
      freeHintsLeft: 3,
      freeRerollsLeft: 2,
    });
  });
});
