import { LEVELS } from './levels';
import type { AchievementItem, CareerStats, EndlessProgress, Locale, SaveData } from './types';

function countClearedInRange(save: SaveData, fromId: number, toId: number): number {
  let c = 0;
  for (let id = fromId; id <= toId; id++) {
    if (save[id]) c++;
  }
  return c;
}

/** 计算 8 项上架级荣誉成就（纯确定性函数，支持中英双语，零 DOM 依赖） */
export function computeAchievements(
  save: SaveData,
  endless: EndlessProgress,
  stats: CareerStats,
  locale: Locale = 'zh',
): AchievementItem[] {
  const totalLevels = LEVELS.length;
  const clearedCount = Object.keys(save).length;
  const totalStars = Object.values(save).reduce((s, item) => s + item.stars, 0);
  const threeStars = Object.values(save).filter((item) => item.stars >= 3).length;
  const ch1 = countClearedInRange(save, 1, 4);
  const ch2 = countClearedInRange(save, 5, 8);
  const ch34 = countClearedInRange(save, 9, 16);
  const en = locale === 'en';

  return [
    {
      id: 'first_clear',
      title: en ? 'First Roll' : '初试锋芒',
      desc: en ? 'Clear Level 1 — First Roll' : '通关第 1 关「初遇方寸」',
      unlocked: Boolean(save[1]),
      progressText: save[1] ? (en ? 'Done' : '已达成') : '0 / 1',
      progressRatio: save[1] ? 1 : 0,
    },
    {
      id: 'ch1_master',
      title: en ? 'Balance Keeper' : '轻重自如',
      desc: en ? 'Clear all 4 islands of Chapter 1 (Levels 1–4)' : '通关第一章全部 4 座浮岛（第 1–4 关）',
      unlocked: ch1 >= 4,
      progressText: `${ch1} / 4`,
      progressRatio: Math.min(1, ch1 / 4),
    },
    {
      id: 'spring_wind',
      title: en ? 'Sky Vaulter' : '腾跃之风',
      desc: en ? 'Clear all 4 spring islands of Chapter 2 (Levels 5–8)' : '通关第二章全部 4 座弹簧浮岛（第 5–8 关）',
      unlocked: ch2 >= 4,
      progressText: `${ch2} / 4`,
      progressRatio: Math.min(1, ch2 / 4),
    },
    {
      id: 'fire_ice',
      title: en ? 'Flame & Frost' : '炎霜宗师',
      desc: en ? 'Master Fire and Ice across Levels 9–16' : '精通烈焰与寒冰，通关第 9–16 关',
      unlocked: ch34 >= 8,
      progressText: `${ch34} / 8`,
      progressRatio: Math.min(1, ch34 / 8),
    },
    {
      id: 'perfectionist',
      title: en ? 'Flawless Path' : '步法无瑕',
      desc: en ? 'Earn 3-star optimal ratings on 10 campaign levels' : '累计斩获 10 关主线满三星最优解',
      unlocked: threeStars >= 10,
      progressText: `${Math.min(10, threeStars)} / 10`,
      progressRatio: Math.min(1, threeStars / 10),
    },
    {
      id: 'campaign_clear',
      title: en ? 'Celestial Master' : '方寸穹顶',
      desc: en ? `Clear all ${totalLevels} campaign sanctums` : `通关全部 ${totalLevels} 关主线圣殿`,
      unlocked: clearedCount >= totalLevels,
      progressText: `${clearedCount} / ${totalLevels}`,
      progressRatio: Math.min(1, clearedCount / totalLevels),
    },
    {
      id: 'star_collector',
      title: en ? 'Starlight Crown' : '星辉满贯',
      desc: en ? `Collect all ${totalLevels * 3} campaign stars` : `集齐主线全部 ${totalLevels * 3} 颗星`,
      unlocked: totalStars >= totalLevels * 3,
      progressText: `${totalStars} / ${totalLevels * 3}`,
      progressRatio: Math.min(1, totalStars / (totalLevels * 3)),
    },
    {
      id: 'endless_walker',
      title: en ? 'Endless Walker' : '无尽行者',
      desc: en
        ? `Reach Floor 5 in Endless Trial (${stats.totalMoves} total rolls)`
        : `无尽试炼突破第 5 层（累计已翻滚 ${stats.totalMoves} 步）`,
      unlocked: endless.bestFloor >= 5,
      progressText: en ? `${Math.min(5, endless.bestFloor)} / 5F` : `${Math.min(5, endless.bestFloor)} / 5 层`,
      progressRatio: Math.min(1, endless.bestFloor / 5),
    },
  ];
}
