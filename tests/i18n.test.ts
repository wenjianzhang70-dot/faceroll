import { describe, expect, it } from 'vitest';
import { computeAchievements } from '../src/core/achievements';
import { generateEndlessLevel } from '../src/core/endless';
import {
  detectDefaultLocale,
  getDirectionLabel,
  getFaceMeta,
  localizeEngineMessage,
  localizeLevel,
  localizeMusicTitle,
} from '../src/core/i18n';
import { LEVELS } from '../src/core/levels';
import type { FaceType, ThemeId } from '../src/core/types';

const HAS_CJK = /[\u4e00-\u9fff]/;

describe('Bilingual i18n & English Zero-Leak Guard', () => {
  it('defaults to English on CrazyGames/Poki and non-Chinese browsers, Chinese on domestic mini-games', () => {
    expect(detectDefaultLocale('crazygames', { navigator: { language: 'zh-CN' } })).toBe('en');
    expect(detectDefaultLocale('poki', { navigator: { language: 'zh-CN' } })).toBe('en');
    expect(detectDefaultLocale('wechat', { navigator: { language: 'en-US' } })).toBe('zh');
    expect(detectDefaultLocale('douyin', { navigator: { language: 'en-US' } })).toBe('zh');
    expect(detectDefaultLocale('web', { navigator: { language: 'en-US' } })).toBe('en');
    expect(detectDefaultLocale('web', { navigator: { language: 'zh-CN' } })).toBe('zh');
    expect(
      detectDefaultLocale('web', {
        __FACEROLL_DEFAULT_LOCALE__: 'en',
        navigator: { language: 'zh-CN' },
      }),
    ).toBe('en');
    expect(
      detectDefaultLocale('crazygames', {
        location: { search: '?lang=zh' },
      }),
    ).toBe('zh');
  });

  it('produces zero CJK characters in English mode across all 24 levels, endless floors, faces, achievements, and music', () => {
    for (const lvl of LEVELS) {
      const loc = localizeLevel(lvl, 'en');
      expect(HAS_CJK.test(loc.chapter)).toBe(false);
      expect(HAS_CJK.test(loc.name)).toBe(false);
      expect(HAS_CJK.test(loc.subtitle)).toBe(false);
    }

    for (let floor = 1; floor <= 6; floor++) {
      const elvl = generateEndlessLevel(floor, 0);
      const loc = localizeLevel(elvl, 'en');
      expect(HAS_CJK.test(loc.chapter)).toBe(false);
      expect(HAS_CJK.test(loc.name)).toBe(false);
      expect(HAS_CJK.test(loc.subtitle)).toBe(false);
    }

    const faces: FaceType[] = ['wood', 'iron', 'spring', 'fire', 'ice'];
    for (const f of faces) {
      const meta = getFaceMeta(f, 'en');
      expect(HAS_CJK.test(meta.label)).toBe(false);
      expect(HAS_CJK.test(meta.shortLabel)).toBe(false);
      expect(HAS_CJK.test(meta.desc)).toBe(false);
    }

    const achs = computeAchievements(
      { 1: { bestSteps: 4, stars: 3 } },
      { currentFloor: 2, bestFloor: 1, totalCleared: 1, totalStars: 3 },
      { totalMoves: 20, totalClears: 2 },
      'en',
    );
    for (const a of achs) {
      expect(HAS_CJK.test(a.title)).toBe(false);
      expect(HAS_CJK.test(a.desc)).toBe(false);
      expect(HAS_CJK.test(a.progressText)).toBe(false);
    }

    const themes: ('title' | ThemeId)[] = [
      'title',
      'dawn',
      'oasis',
      'ember',
      'glacier',
      'twilight',
      'celestial',
    ];
    for (const t of themes) {
      expect(HAS_CJK.test(localizeMusicTitle(t, '中文曲名', 'en'))).toBe(false);
    }

    expect(getDirectionLabel('up', 'en')).toBe('UP');
    expect(HAS_CJK.test(localizeEngineMessage('尖刺阻挡！请将重铁面翻到底面通过', 'en')!)).toBe(
      false,
    );
  });
});
