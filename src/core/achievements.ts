import { LEVELS } from './levels';
import type { AchievementItem, CareerStats, EndlessProgress, SaveData } from './types';

function countClearedInRange(save: SaveData, fromId: number, toId: number): number {
  let c = 0;
  for (let id = fromId; id <= toId; id++) {
    if (save[id]) c++;
  }
  return c;
}

/** 计算 8 项上架级荣誉成就（纯确定性函数，零 DOM 依赖，便于单测） */
export function computeAchievements(
  save: SaveData,
  endless: EndlessProgress,
  stats: CareerStats,
): AchievementItem[] {
  const totalLevels = LEVELS.length;
  const clearedCount = Object.keys(save).length;
  const totalStars = Object.values(save).reduce((s, item) => s + item.stars, 0);
  const threeStars = Object.values(save).filter((item) => item.stars >= 3).length;
  const ch1 = countClearedInRange(save, 1, 4);
  const ch2 = countClearedInRange(save, 5, 8);
  const ch34 = countClearedInRange(save, 9, 16);

  return [
    {
      id: 'first_clear',
      title: '初试锋芒',
      desc: '通关第 1 关「初遇方寸」',
      unlocked: Boolean(save[1]),
      progressText: save[1] ? '已达成' : '0 / 1',
      progressRatio: save[1] ? 1 : 0,
    },
    {
      id: 'ch1_master',
      title: '轻重自如',
      desc: '通关第一章全部 4 座浮岛（第 1–4 关）',
      unlocked: ch1 >= 4,
      progressText: `${ch1} / 4`,
      progressRatio: Math.min(1, ch1 / 4),
    },
    {
      id: 'spring_wind',
      title: '腾跃之风',
      desc: '通关第二章全部 4 座弹簧浮岛（第 5–8 关）',
      unlocked: ch2 >= 4,
      progressText: `${ch2} / 4`,
      progressRatio: Math.min(1, ch2 / 4),
    },
    {
      id: 'fire_ice',
      title: '炎霜宗师',
      desc: '精通烈焰与寒冰，通关第 9–16 关',
      unlocked: ch34 >= 8,
      progressText: `${ch34} / 8`,
      progressRatio: Math.min(1, ch34 / 8),
    },
    {
      id: 'perfectionist',
      title: '步法无瑕',
      desc: '累计斩获 10 关主线满三星最优解',
      unlocked: threeStars >= 10,
      progressText: `${Math.min(10, threeStars)} / 10`,
      progressRatio: Math.min(1, threeStars / 10),
    },
    {
      id: 'campaign_clear',
      title: '方寸穹顶',
      desc: `通关全部 ${totalLevels} 关主线圣殿`,
      unlocked: clearedCount >= totalLevels,
      progressText: `${clearedCount} / ${totalLevels}`,
      progressRatio: Math.min(1, clearedCount / totalLevels),
    },
    {
      id: 'star_collector',
      title: '星辉满贯',
      desc: `集齐主线全部 ${totalLevels * 3} 颗星`,
      unlocked: totalStars >= totalLevels * 3,
      progressText: `${totalStars} / ${totalLevels * 3}`,
      progressRatio: Math.min(1, totalStars / (totalLevels * 3)),
    },
    {
      id: 'endless_walker',
      title: '无尽行者',
      desc: `无尽试炼突破第 5 层（累计已翻滚 ${stats.totalMoves} 步）`,
      unlocked: endless.bestFloor >= 5,
      progressText: `${Math.min(5, endless.bestFloor)} / 5 层`,
      progressRatio: Math.min(1, endless.bestFloor / 5),
    },
  ];
}
