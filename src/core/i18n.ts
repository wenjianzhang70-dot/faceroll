import type { Direction, FaceType, LevelDef, Locale, ThemeId } from './types';
import type { PlatformKind } from '../platform/platformAdapter';

export interface LocalizedFaceMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly desc: string;
}

const FACE_I18N: Record<Locale, Record<FaceType, LocalizedFaceMeta>> = {
  zh: {
    wood: { label: '轻木面', shortLabel: '木', desc: '轻盈平稳，可安全通过脆弱玻璃' },
    iron: { label: '重铁面', shortLabel: '铁', desc: '免疫尖刺、压下重压开关，但会压碎脆弱玻璃' },
    spring: { label: '弹簧面', shortLabel: '弹', desc: '落地安全格时沿滚向飞跃 2 格，跨越断崖与障碍' },
    fire: { label: '烈焰面', shortLabel: '火', desc: '融化冰封障碍、点燃火盆升起火焰桥' },
    ice: { label: '寒冰面', shortLabel: '冰', desc: '踏入水面瞬间冻结成坚实冰桥' },
  },
  en: {
    wood: { label: 'Wood Face', shortLabel: 'Wood', desc: 'Light and steady. Safely rolls over fragile glass tiles.' },
    iron: { label: 'Iron Face', shortLabel: 'Iron', desc: 'Immune to spikes and presses heavy switches, but shatters fragile glass.' },
    spring: { label: 'Spring Face', shortLabel: 'Jump', desc: 'Leaps 2 tiles forward upon landing to cross gaps and hazards.' },
    fire: { label: 'Fire Face', shortLabel: 'Fire', desc: 'Melts frozen ice pillars and lights braziers to raise fire bridges.' },
    ice: { label: 'Ice Face', shortLabel: 'Ice', desc: 'Instantly freezes deep water into a solid walkable ice bridge.' },
  },
};

const CHAPTER_EN: Record<string, string> = {
  '第一章 · 轻重初悟': 'Chapter 1 · Weight & Balance',
  '第二章 · 腾跃之风': 'Chapter 2 · Spring & Wind',
  '第三章 · 炎霜交响': 'Chapter 3 · Ember Sanctum',
  '第四章 · 镜面冰原': 'Chapter 4 · Mirror Glacier',
  '第五章 · 碑谷秘境': 'Chapter 5 · Twilight Valley',
  '第六章 · 天穹大师': 'Chapter 6 · Celestial Mastery',
};

const LEVEL_EN: Record<number, { name: string; subtitle: string }> = {
  1: { name: 'First Roll', subtitle: 'Roll the Iron face to the bottom to cross spikes safely' },
  2: { name: 'Light & Heavy', subtitle: 'Iron shatters fragile glass, yet withstands sharp spikes' },
  3: { name: 'Stone Gate', subtitle: 'Press the golden switch with Iron to lower the gate' },
  4: { name: 'Shifting Hall', subtitle: 'Master Iron timing across alternating glass and spikes' },
  5: { name: 'Skyward Leap', subtitle: 'Land on Spring to vault 2 tiles across the chasm' },
  6: { name: 'Isle Echo', subtitle: 'Leap to the side isle, trigger the switch, and return' },
  7: { name: 'Twin Gaps', subtitle: 'Chain your spring leaps across two floating cliffs' },
  8: { name: 'Dual Locks', subtitle: 'Activate both pressure switches to open twin gates' },
  9: { name: 'Melting Pillar', subtitle: 'Roll Fire to the bottom to melt blocking ice pillars' },
  10: { name: 'Passing Flame', subtitle: 'Light the brazier with Fire to raise the valley bridge' },
  11: { name: 'Ember Maze', subtitle: 'Alternate Fire and Iron to breach ice and stone gates' },
  12: { name: 'Sky Beacon', subtitle: 'Vault across the chasm to ignite the high beacon' },
  13: { name: 'Frozen Path', subtitle: 'Step onto water with Ice to freeze a permanent bridge' },
  14: { name: 'Glacier Drift', subtitle: 'Smooth ice slides without flipping, preserving your bottom face' },
  15: { name: 'Ice & Flame', subtitle: 'Freeze water, melt pillars, and light the distant brazier' },
  16: { name: 'Frost Corridor', subtitle: 'Slide with Fire to smash ice, then align Iron for spikes' },
  17: { name: 'Four Elements', subtitle: 'Freeze water, press switches, and align every face' },
  18: { name: 'Twin Skybridges', subtitle: 'Ignite both braziers to connect the central fire bridges' },
  19: { name: 'Mirror Pool', subtitle: 'Glide on ice to press the switch, then freeze and ignite' },
  20: { name: 'Monument Finale', subtitle: 'Unite all elemental faces across the floating sanctum' },
  21: { name: 'Water Vault', subtitle: 'Freeze footholds and spring-leap over floating voids' },
  22: { name: 'Twin Seals', subtitle: 'Open both heavy gates through ice and flame loops' },
  23: { name: 'Glacier Vault', subtitle: 'Seamlessly chain ice glides with spring leaps' },
  24: { name: 'Celestial Dome', subtitle: 'The grand master trial uniting every mechanism' },
};

const ENDLESS_TITLE_EN: Record<string, string> = {
  浮光回廊: 'Shimmer Hall',
  折影石庭: 'Shadow Court',
  云阶秘阵: 'Cloud Steps',
  霜华浮屿: 'Frost Isle',
  星轨圣台: 'Star Altar',
  赤陶悬桥: 'Terracotta Span',
  镜海迷津: 'Mirror Bay',
  风吟双岛: 'Twin Winds',
  穹顶试炼: 'Dome Trial',
  方寸幻境: 'Cube Mirage',
  翠微跃岸: 'Emerald Leap',
  暮雪残碑: 'Dusk Obelisk',
};

const ENDLESS_SUBTITLE_EN: Record<string, string> = {
  '无尽双岛试炼 · 借弹簧飞跃断崖突破防线': 'Endless Twin Isles · Vault the gap with Spring',
  '无尽冰湖试炼 · 寒冰凝水成桥踏浪登顶': 'Endless Frost Lake · Freeze water to reach the goal',
  '无尽镜面滑道 · 借光滑冰面护送底面属性': 'Endless Ice Drift · Glide to keep your bottom face',
  '无尽圣殿试炼 · 双翼机关协同破阵': 'Endless Sanctum · Unlock both wings to ascend',
  '无尽庭院试炼 · 巧用地形克制寻找最优步法': 'Endless Courtyard · Match cube faces to every tile',
  '无尽圣庭 · 重铁开关与尖刺交错的精密试炼': 'Endless Citadel · Balance Iron switches and spikes',
};

const ENGINE_MSG_EN: Record<string, string> = {
  '前方石桥尚未升起，先用烈焰面点燃火盆': 'Bridge not raised yet! Light the brazier with Fire first.',
  '前方是断崖缺口，尝试用弹簧面跃过': 'Void gap ahead! Use the Spring face to leap across.',
  '尖刺阻挡！请将重铁面翻到底面通过': 'Blocked by spikes! Roll the Iron face to the bottom.',
  '重铁面太沉，压碎了脆弱玻璃！请换其他面通过': 'Iron shattered the fragile glass! Use another face.',
  '寒冰凝水成桥！': 'Ice froze the water into a bridge!',
  '落入水池！请将寒冰面翻到底面冻结水面': 'Splashed into water! Roll the Ice face down to freeze it.',
  '烈焰融化了冰封障碍！': 'Fire melted the frozen pillar!',
  '需要烈焰面融化冰封障碍': 'Roll the Fire face down to melt the ice pillar.',
  '重铁压下机关，石闸门已开启！': 'Heavy switch pressed — stone gate opened!',
  '开关纹丝不动，需要用重铁面才能压下': 'Too light! Only the Iron face can press this switch.',
  '火盆点亮，远方石桥升起！': 'Brazier ignited — fire bridge raised!',
  '需要用烈焰面点燃火盆': 'Roll the Fire face down to ignite the brazier.',
  '石门紧闭！先用重铁面压下对应开关': 'Gate closed! Press the matching switch with Iron first.',
  '冰柱挡路！将烈焰面滚到底面即可融化': 'Ice pillar ahead! Roll Fire to the bottom to melt it.',
  '前方高障挡住了弹簧弹跳，回落原格': 'Tall obstacle blocked the spring leap!',
};

const MUSIC_SUITE_EN: Record<'title' | ThemeId, string> = {
  title: 'Overture of the Cube Sanctum',
  dawn: 'Dawn Isles · Floating Echoes',
  oasis: 'Verdant Oasis · Tailwind',
  ember: 'Ember Sanctum · Hearthfire',
  glacier: 'Mirror Glacier · Frost Concerto',
  twilight: 'Twilight Valley · Star Atlas',
  celestial: 'Celestial Dome · Grand Finale',
};

export function detectDefaultLocale(
  platform: PlatformKind,
  scope: unknown = typeof globalThis !== 'undefined' ? globalThis : {},
): Locale {
  const g = (scope ?? {}) as {
    __FACEROLL_DEFAULT_LOCALE__?: string;
    location?: { search?: string };
    navigator?: { language?: string };
  };

  if (g.location?.search) {
    const params = new URLSearchParams(g.location.search);
    const q = params.get('lang')?.toLowerCase();
    if (q === 'en' || q === 'zh') return q;
  }

  if (g.__FACEROLL_DEFAULT_LOCALE__ === 'en') return 'en';
  if (g.__FACEROLL_DEFAULT_LOCALE__ === 'zh') return 'zh';

  if (platform === 'crazygames' || platform === 'poki') return 'en';
  if (
    platform === 'wechat' ||
    platform === 'douyin' ||
    platform === 'qq' ||
    platform === 'xiaohongshu'
  ) {
    return 'zh';
  }

  const navLang = g.navigator?.language?.toLowerCase() ?? '';
  if (navLang.startsWith('zh')) return 'zh';
  return navLang ? 'en' : 'zh';
}

export function getFaceMeta(face: FaceType, locale: Locale): LocalizedFaceMeta {
  return FACE_I18N[locale][face];
}

export function getDirectionLabel(dir: Direction, locale: Locale): string {
  if (locale === 'zh') {
    return dir === 'up' ? '上' : dir === 'down' ? '下' : dir === 'left' ? '左' : '右';
  }
  return dir === 'up' ? 'UP' : dir === 'down' ? 'DOWN' : dir === 'left' ? 'LEFT' : 'RIGHT';
}

export function localizeEngineMessage(msg: string | undefined, locale: Locale): string | undefined {
  if (!msg || locale === 'zh') return msg;
  return ENGINE_MSG_EN[msg] ?? msg;
}

export function localizeMusicTitle(key: 'title' | ThemeId, zhTitle: string, locale: Locale): string {
  return locale === 'zh' ? zhTitle : MUSIC_SUITE_EN[key];
}

export function localizeChapter(chapter: string, locale: Locale, endlessFloor?: number): string {
  if (locale === 'zh') return chapter;
  if (endlessFloor !== undefined) return `Endless Trial · Floor ${endlessFloor}`;
  return CHAPTER_EN[chapter] ?? chapter;
}

export function localizeLevel(
  level: LevelDef,
  locale: Locale,
): { chapter: string; name: string; subtitle: string } {
  if (locale === 'zh') {
    return { chapter: level.chapter, name: level.name, subtitle: level.subtitle };
  }
  if (level.isEndless) {
    return {
      chapter: `Endless Trial · Floor ${level.endlessFloor ?? 1}`,
      name: ENDLESS_TITLE_EN[level.name] ?? `Floor ${level.endlessFloor ?? 1}`,
      subtitle: ENDLESS_SUBTITLE_EN[level.subtitle] ?? 'Match cube faces to reach the golden altar',
    };
  }
  const mapped = LEVEL_EN[level.id];
  return {
    chapter: CHAPTER_EN[level.chapter] ?? level.chapter,
    name: mapped?.name ?? level.name,
    subtitle: mapped?.subtitle ?? level.subtitle,
  };
}
