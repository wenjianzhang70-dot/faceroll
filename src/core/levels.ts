import type { CubeFaces, GridPos, LevelDef, ThemeId, TileDef } from './types';

interface RawLevelSpec {
  id: number;
  chapter: string;
  name: string;
  subtitle: string;
  hintText: string;
  theme: ThemeId;
  initialFaces: CubeFaces;
  parSteps: number;
  twoStarSteps: number;
  grid: readonly string[];
}

export function parseTileChar(ch: string): TileDef {
  switch (ch) {
    case '.':
    case ' ':
      return { kind: 'void' };
    case '_':
    case 'S':
      return { kind: 'floor' };
    case '#':
      return { kind: 'wall' };
    case 'G':
      return { kind: 'goal' };
    case '^':
      return { kind: 'spikes' };
    case 'g':
      return { kind: 'glass' };
    case 'I':
      return { kind: 'ice' };
    case 'W':
      return { kind: 'water' };
    case 'B':
      return { kind: 'ice_block' };
    case '1':
      return { kind: 'switch', channel: 1 };
    case '2':
      return { kind: 'switch', channel: 2 };
    case 'A':
      return { kind: 'gate', channel: 1 };
    case 'C':
      return { kind: 'gate', channel: 2 };
    case 'f':
      return { kind: 'brazier', channel: 3 };
    case 'h':
      return { kind: 'brazier', channel: 4 };
    case 'F':
      return { kind: 'bridge', channel: 3 };
    case 'H':
      return { kind: 'bridge', channel: 4 };
    default:
      throw new Error(`未知关卡地形字符: "${ch}"`);
  }
}

export function buildLevelFromGrid(spec: RawLevelSpec): LevelDef {
  const height = spec.grid.length;
  const width = Math.max(...spec.grid.map((row) => row.length));
  let start: GridPos | null = null;
  const tiles: TileDef[][] = [];

  for (let y = 0; y < height; y++) {
    const rawRow = spec.grid[y] ?? '';
    const row: TileDef[] = [];
    for (let x = 0; x < width; x++) {
      const ch = rawRow[x] ?? '.';
      if (ch === 'S') {
        if (start) throw new Error(`关卡 ${spec.id} 存在多个起点 S`);
        start = { x, y };
      }
      row.push(parseTileChar(ch));
    }
    tiles.push(row);
  }

  if (!start) {
    throw new Error(`关卡 ${spec.id} 缺少起点 S`);
  }

  return {
    id: spec.id,
    chapter: spec.chapter,
    name: spec.name,
    subtitle: spec.subtitle,
    hintText: spec.hintText,
    theme: spec.theme,
    width,
    height,
    start,
    initialFaces: spec.initialFaces,
    tiles,
    parSteps: spec.parSteps,
    twoStarSteps: spec.twoStarSteps,
  };
}

const RAW_LEVELS: readonly RawLevelSpec[] = [
  // ================= 第 1 章：轻重初悟（晨光杏桃） =================
  {
    id: 1,
    chapter: '第一章 · 轻重初悟',
    name: '初遇方寸',
    subtitle: '将重铁面翻至底面，安然踏过尖刺',
    hintText: '观察底部十字展开图：先向上再向右，就能让重铁面稳稳落在尖刺上',
    theme: 'dawn',
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'wood',
      west: 'wood',
    },
    parSteps: 4,
    twoStarSteps: 6,
    grid: [
      '..G..',
      '..^..',
      '.___.',
      '.S__.',
    ],
  },
  {
    id: 2,
    chapter: '第一章 · 轻重初悟',
    name: '轻重之别',
    subtitle: '重铁会压碎玻璃，却能无视尖刺',
    hintText: '先在下方平台转开重铁面安全过玻璃，再到上方把重铁面翻下来过尖刺',
    theme: 'dawn',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'iron',
      south: 'wood',
      east: 'wood',
      west: 'wood',
    },
    parSteps: 11,
    twoStarSteps: 15,
    grid: [
      '..G..',
      '..^..',
      '.___.',
      '.___.',
      '..g..',
      '._S_.',
      '.___.',
    ],
  },
  {
    id: 3,
    chapter: '第一章 · 轻重初悟',
    name: '机关石门',
    subtitle: '以重铁之力压下开关，开启通途',
    hintText: '绕过脆弱玻璃，用重铁面踩下金色压力开关降下石门',
    theme: 'dawn',
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'wood',
      west: 'wood',
    },
    parSteps: 8,
    twoStarSteps: 12,
    grid: [
      '..G..',
      '..A..',
      '__g_1',
      '____.',
      '._S_.',
    ],
  },
  {
    id: 4,
    chapter: '第一章 · 轻重初悟',
    name: '错步回廊',
    subtitle: '在玻璃与尖刺交错的石廊中掌控铁面节拍',
    hintText: '先绕去左侧压下压力开关，再避开重铁踩玻璃，最后亮出重铁踏过门前尖刺',
    theme: 'dawn',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 11,
    twoStarSteps: 16,
    grid: [
      '...G.',
      '...A.',
      '1_.^.',
      '__g_.',
      '__S_.',
      '.___.' ,
    ],
  },

  // ================= 第 2 章：腾跃之风（碧水浮台） =================
  {
    id: 5,
    chapter: '第二章 · 腾跃之风',
    name: '一跃惊鸿',
    subtitle: '弹簧面落地即刻沿滚向飞跃 2 格，越过断崖',
    hintText: '在崖边让绿色的弹簧面落到底面，借力一口气跳过深渊，再用重铁过尖刺',
    theme: 'oasis',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'spring',
      south: 'wood',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 10,
    twoStarSteps: 14,
    grid: [
      '..G..',
      '..^..',
      '.___.',
      '.___.',
      '.....',
      '.___.',
      '._S_.',
    ],
  },
  {
    id: 6,
    chapter: '第二章 · 腾跃之风',
    name: '孤岛回声',
    subtitle: '借弹簧飞跃孤岛触发开关，再稳妥返航',
    hintText: '先用弹簧跨越左岸断崖，重铁压下开关降下石门后再跃回主岛登顶',
    theme: 'oasis',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'iron',
      south: 'wood',
      east: 'wood',
      west: 'spring',
    },
    parSteps: 10,
    twoStarSteps: 15,
    grid: [
      '....G..',
      '....A..',
      '1__.g_.',
      '___._S_',
      '___.___',
    ],
  },
  {
    id: 7,
    chapter: '第二章 · 腾跃之风',
    name: '连环飞渡',
    subtitle: '两道浮空断崖相隔，巧借回廊连跳跨越',
    hintText: '在中途浮岛调整朝向，注意避开重铁压碎玻璃，再借弹簧跃上终点高台',
    theme: 'oasis',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'spring',
      south: 'wood',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 9,
    twoStarSteps: 13,
    grid: [
      '..G..',
      '._^_.',
      '.___.',
      '.....',
      '.___.',
      '._g_.',
      '.___.',
      '.....',
      '.___.',
      '._S_.',
    ],
  },
  {
    id: 8,
    chapter: '第二章 · 腾跃之风',
    name: '悬庭双闸',
    subtitle: '两处浮岛各藏重压机关，开启双重石门',
    hintText: '左右两侧石岛分别藏有金色与青玉开关，先用重铁开启两道闸门再直取高台',
    theme: 'oasis',
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'wood',
      west: 'spring',
    },
    parSteps: 23,
    twoStarSteps: 30,
    grid: [
      '....G..',
      '....C..',
      '....A..',
      '1__.g_2',
      '___._S_',
      '___.___',
    ],
  },

  // ================= 第 3 章：炎霜交响（落日赤陶） =================
  {
    id: 9,
    chapter: '第三章 · 炎霜交响',
    name: '融冰破障',
    subtitle: '将烈焰面滚至底面，融化挡路冰柱',
    hintText: '只有下一步底面为烈焰面时才能冲破冰封障碍，注意避开重铁踩玻璃',
    theme: 'ember',
    initialFaces: {
      top: 'fire',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'iron',
      west: 'spring',
    },
    parSteps: 7,
    twoStarSteps: 10,
    grid: [
      '..G..',
      '..^..',
      '._B_.',
      '._g_.',
      '.___.',
      '._S_.',
    ],
  },
  {
    id: 10,
    chapter: '第三章 · 炎霜交响',
    name: '薪火相传',
    subtitle: '以烈焰点燃火盆，唤起跨谷石桥',
    hintText: '穿过冰障抵达右侧点燃火盆升起火焰桥，再用重铁面安全踏过尖刺',
    theme: 'ember',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'fire',
      south: 'spring',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 16,
    twoStarSteps: 22,
    grid: [
      '.G....',
      '.^....',
      '.F.f_.',
      '.F.___',
      '._B___',
      '._S__.',
    ],
  },
  {
    id: 11,
    chapter: '第三章 · 炎霜交响',
    name: '炽焰迷津',
    subtitle: '冰封与重门双锁前路，火铁交替破关',
    hintText: '先用烈焰破开左侧冰柱进入高台，切换重铁压下开关降下石门后再融冰登顶',
    theme: 'ember',
    initialFaces: {
      top: 'fire',
      bottom: 'wood',
      north: 'wood',
      south: 'iron',
      east: 'spring',
      west: 'wood',
    },
    parSteps: 13,
    twoStarSteps: 18,
    grid: [
      '..G..',
      '..B..',
      '..A..',
      '1_g_.',
      'B___.',
      '__S_.',
    ],
  },
  {
    id: 12,
    chapter: '第三章 · 炎霜交响',
    name: '凌空烽火',
    subtitle: '弹簧跨崖赴烽火台，一举唤起通天长桥',
    hintText: '先跃过右侧断崖融冰点燃火盆，再返回左岸借升起的火焰长桥踏过尖刺',
    theme: 'ember',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'fire',
      south: 'wood',
      east: 'spring',
      west: 'iron',
    },
    parSteps: 21,
    twoStarSteps: 28,
    grid: [
      '.G.....',
      '.^.....',
      '.F..f_.',
      '.F..B_.',
      '___.___',
      '_S_.___',
    ],
  },

  // ================= 第 4 章：镜面冰原（晴空雪原） =================
  {
    id: 13,
    chapter: '第四章 · 镜面冰原',
    name: '踏水成冰',
    subtitle: '寒冰面踏入水面瞬间凝水成桥',
    hintText: '翻出浅蓝色的寒冰面落入水池将其冻结成坚实冰桥，再以烈焰融冰登顶',
    theme: 'glacier',
    initialFaces: {
      top: 'ice',
      bottom: 'wood',
      north: 'fire',
      south: 'spring',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 11,
    twoStarSteps: 15,
    grid: [
      '..G..',
      '._B_.',
      '.___.',
      '..W..',
      '.___.',
      '._S_.',
    ],
  },
  {
    id: 14,
    chapter: '第四章 · 镜面冰原',
    name: '冰面漂移',
    subtitle: '光滑冰面直滑不翻面，可护送底面属性直抵远方',
    hintText: '踏上第一格冰面时就把重铁面转到底面，滑行全程朝向不变即可安全撞过尖刺',
    theme: 'glacier',
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'ice',
      south: 'fire',
      east: 'spring',
      west: 'wood',
    },
    parSteps: 7,
    twoStarSteps: 11,
    grid: [
      '..#...',
      '..G^..',
      '.__I..',
      '...I..',
      '...I..',
      '._S__.',
      '.____.',
    ],
  },
  {
    id: 15,
    chapter: '第四章 · 镜面冰原',
    name: '冰火二重奏',
    subtitle: '冻水渡河、融冰点火，冰与火的双向奔赴',
    hintText: '先用寒冰面冻住水面进入右岸融冰点火，待火焰桥升起后再直通终点',
    theme: 'glacier',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'ice',
      south: 'fire',
      east: 'iron',
      west: 'spring',
    },
    parSteps: 21,
    twoStarSteps: 27,
    grid: [
      '.G....',
      '.F....',
      '.F..f.',
      '._W_B_',
      '._S___',
      '.___..',
    ],
  },
  {
    id: 16,
    chapter: '第四章 · 镜面冰原',
    name: '霜道穿行',
    subtitle: '借光滑冰道直冲融冰，再切重铁横渡尖刺',
    hintText: '让烈焰面踏上第一格冰道直滑撞碎尽头的冰柱，随后在北岸整理朝向通过尖刺',
    theme: 'glacier',
    initialFaces: {
      top: 'fire',
      bottom: 'wood',
      north: 'iron',
      south: 'ice',
      east: 'spring',
      west: 'wood',
    },
    parSteps: 14,
    twoStarSteps: 19,
    grid: [
      '..G#..',
      '..^_..',
      '.__B..',
      '...I..',
      '...I..',
      '...I..',
      '._S__.',
      '.____.',
    ],
  },

  // ================= 第 5 章：碑谷秘境（暮紫圣殿） =================
  {
    id: 17,
    chapter: '第五章 · 碑谷秘境',
    name: '四象迷宫',
    subtitle: '寒冰铺路、重铁开闸、精准控面破阵',
    hintText: '先用寒冰面冻住右侧水池，绕进去用重铁压下开关打开石门，再以重铁过尖刺',
    theme: 'twilight',
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'spring',
      south: 'fire',
      east: 'ice',
      west: 'wood',
    },
    parSteps: 24,
    twoStarSteps: 30,
    grid: [
      '..G...',
      '..A...',
      '..^...',
      '.__..1',
      '...W__',
      '.__S__',
      '.____.',
    ],
  },
  {
    id: 18,
    chapter: '第五章 · 碑谷秘境',
    name: '浮空双桥',
    subtitle: '点亮左右两座秘境火盆，接通浮空天桥',
    hintText: '左右两侧各有需烈焰点燃的火盆，点亮后中间两段悬空火焰桥会依次升起',
    theme: 'twilight',
    initialFaces: {
      top: 'fire',
      bottom: 'wood',
      north: 'ice',
      south: 'wood',
      east: 'iron',
      west: 'spring',
    },
    parSteps: 24,
    twoStarSteps: 32,
    grid: [
      '...G...',
      '...H...',
      '...H...',
      '...F...',
      'f_.F.h_',
      'B_g_gW_',
      '___S___',
      '._____.',
    ],
  },
  {
    id: 19,
    chapter: '第五章 · 碑谷秘境',
    name: '镜花水月',
    subtitle: '滑冰保面点亮火盆，冻水铺路步入殿堂',
    hintText: '先沿冰道滑行到右侧压下重开关，再去左岸冻水点燃火盆，最后借石桥跨越尖刺',
    theme: 'twilight',
    initialFaces: {
      top: 'wood',
      bottom: 'wood',
      north: 'fire',
      south: 'ice',
      east: 'iron',
      west: 'spring',
    },
    parSteps: 23,
    twoStarSteps: 31,
    grid: [
      '...G.#.',
      '...A.1.',
      '__.F.I.',
      'f_.F.I.',
      '.W._.I.',
      '__gS__.',
      '._____.' ,
    ],
  },
  {
    id: 20,
    chapter: '第五章 · 碑谷秘境',
    name: '纪念碑终章',
    subtitle: '六面合一的浮空圣殿全景试炼',
    hintText: '先取左岸融冰点燃火盆唤起中央石桥，再赴右岸冻水开闸，最后直上浮空圣殿',
    theme: 'twilight',
    initialFaces: {
      top: 'fire',
      bottom: 'wood',
      north: 'ice',
      south: 'spring',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 31,
    twoStarSteps: 39,
    grid: [
      '...G...',
      '...A...',
      '...F...',
      'f..F..1',
      'B_._.W_',
      '__gS___',
      '._____.' ,
    ],
  },

  // ================= 第 6 章：天穹大师（天穹金白） =================
  {
    id: 21,
    chapter: '第六章 · 天穹大师',
    name: '凌波微步',
    subtitle: '水域与断崖环伺，寒冰与弹簧共舞',
    hintText: '先冻住水池获取落脚点，再用弹簧飞跃断崖，注意高台上的玻璃与尖刺',
    theme: 'celestial',
    initialFaces: {
      top: 'ice',
      bottom: 'wood',
      north: 'spring',
      south: 'fire',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 17,
    twoStarSteps: 23,
    grid: [
      '..G..',
      '._^_.',
      '._g_.',
      '.....',
      '.___.',
      '.___.',
      '..W..',
      '._S_.',
      '.___.',
    ],
  },
  {
    id: 22,
    chapter: '第六章 · 天穹大师',
    name: '霜火双锁',
    subtitle: '重铁双门与烈焰冰障构成的精密回环',
    hintText: '先融冰进左殿开第一道门，再渡水去右殿开第二道门，保持节奏步步为营',
    theme: 'celestial',
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'fire',
      south: 'ice',
      east: 'spring',
      west: 'wood',
    },
    parSteps: 23,
    twoStarSteps: 31,
    grid: [
      '...G...',
      '...C...',
      '...A...',
      '1_._.2_',
      'B_._._W',
      '__gS___',
      '._____.',
    ],
  },
  {
    id: 23,
    chapter: '第六章 · 天穹大师',
    name: '冰轨腾跃',
    subtitle: '在冰道漂移与断崖飞跃之间无缝衔接',
    hintText: '利用右侧冰道把重铁面直接滑送到压力开关上，再回到左翼借弹簧跨崖登顶',
    theme: 'celestial',
    initialFaces: {
      top: 'spring',
      bottom: 'wood',
      north: 'iron',
      south: 'fire',
      east: 'ice',
      west: 'wood',
    },
    parSteps: 19,
    twoStarSteps: 25,
    grid: [
      '.G...#.',
      '.A...1.',
      '.___.I.',
      '.....I.',
      '._g_.I.',
      '.__S__.',
      '._____.' ,
    ],
  },
  {
    id: 24,
    chapter: '第六章 · 天穹大师',
    name: '方寸穹顶',
    subtitle: '全机制交响的大师级天穹圣殿',
    hintText: '结合融冰、冻水、火盆升桥、重铁开闸与尖刺突破，完成最终的六面大师试炼',
    theme: 'celestial',
    initialFaces: {
      top: 'fire',
      bottom: 'wood',
      north: 'spring',
      south: 'ice',
      east: 'iron',
      west: 'wood',
    },
    parSteps: 27,
    twoStarSteps: 35,
    grid: [
      '...G...',
      '...^...',
      '...A...',
      '...F...',
      'fB._.W1',
      '__g_g__',
      '._S___.' ,
      '..___..',
    ],
  },
];

export const LEVELS: readonly LevelDef[] = RAW_LEVELS.map(buildLevelFromGrid);

export function getLevelById(id: number): LevelDef | undefined {
  return LEVELS.find((lvl) => lvl.id === id);
}
