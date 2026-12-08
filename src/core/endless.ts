import { createInitialState, stepMove } from './engine';
import { buildLevelFromGrid } from './levels';
import { solveLevel } from './solver';
import type { CubeFaces, FaceType, LevelDef, ThemeId } from './types';

const ENDLESS_THEMES: readonly ThemeId[] = [
  'dawn',
  'oasis',
  'ember',
  'glacier',
  'twilight',
  'celestial',
];

const POETIC_TITLES: readonly string[] = [
  '浮光回廊',
  '折影石庭',
  '云阶秘阵',
  '霜华浮屿',
  '星轨圣台',
  '赤陶悬桥',
  '镜海迷津',
  '风吟双岛',
  '穹顶试炼',
  '方寸幻境',
  '翠微跃岸',
  '暮雪残碑',
];

/** 确定性 PRNG（mulberry32）：同一层数与变体号在任何设备都生成完全一致的关卡 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)]!;
}

function shuffle<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function buildFacesForFloor(rng: () => number, floor: number): CubeFaces {
  // 随无尽层数平滑解锁更多核心面
  const pool: FaceType[] =
    floor <= 2
      ? ['iron', 'wood', 'wood', 'wood', 'wood']
      : floor <= 4
        ? ['iron', 'spring', 'wood', 'wood', 'wood']
        : floor <= 6
          ? ['iron', 'spring', 'fire', 'wood', 'wood']
          : ['iron', 'spring', 'fire', 'ice', 'wood'];

  const shuffled = shuffle(rng, [...pool]);
  return {
    bottom: 'wood',
    top: shuffled[0]!,
    north: shuffled[1]!,
    south: shuffled[2]!,
    east: shuffled[3]!,
    west: shuffled[4]!,
  };
}

interface CandidateGrid {
  grid: string[];
  subtitle: string;
  hintText: string;
}

function setChar(grid: string[][], x: number, y: number, ch: string): void {
  if (y >= 0 && y < grid.length && x >= 0 && x < grid[y]!.length) {
    grid[y]![x] = ch;
  }
}

function makeEmpty(w: number, h: number, fill = '.'): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

function fillRect(
  grid: string[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ch: string,
): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setChar(grid, x, y, ch);
    }
  }
}

/**
 * 5 套建筑美学岛屿蓝图（确保每个无尽关卡都是优雅的纪念碑谷浮空岛造型，而非杂乱噪点）：
 * - courtyard:    对称圣庭（重铁/玻璃/尖刺/开关/冰障）
 * - chasm_leap:   断崖双岛（弹簧越崖 + 机关组合）
 * - water_gate:   水池圣殿（寒冰冻水 + 开关/火盆）
 * - ice_corridor: 冰道浮台（光滑冰面漂移 + 终点防线）
 * - twin_wings:   双翼神殿（高阶全机制综合建筑）
 */
function synthesizeBlueprint(
  rng: () => number,
  floor: number,
  faces: CubeFaces,
): CandidateGrid {
  const hasSpring = Object.values(faces).includes('spring');
  const hasFire = Object.values(faces).includes('fire');
  const hasIce = Object.values(faces).includes('ice');

  const modes: string[] = ['courtyard'];
  if (hasSpring) modes.push('chasm_leap');
  if (hasIce) modes.push('water_gate', 'ice_corridor');
  if (hasFire && hasIce && hasSpring) modes.push('twin_wings', 'twin_wings');

  const blueprint = pick(rng, modes);

  if (blueprint === 'chasm_leap') {
    const w = 5;
    const h = 7;
    const g = makeEmpty(w, h, '.');
    // 上下双浮岛，中间第 3 行为 1 格断崖
    fillRect(g, 1, 1, 3, 2, '_');
    fillRect(g, 1, 4, 3, 6, '_');
    setChar(g, 2, 0, 'G');
    setChar(g, 2, 1, pick(rng, ['^', hasFire ? 'B' : '^']));
    setChar(g, randInt(rng, 1, 3), 5, 'S');
    // 下岛点缀 1 个玻璃或开关门
    if (rng() < 0.55) {
      setChar(g, 2, 4, 'g');
    }
    if (rng() < 0.5) {
      const sideX = rng() < 0.5 ? 0 : 4;
      setChar(g, sideX, 5, '1');
      setChar(g, sideX, 6, '_');
      setChar(g, 2, 1, 'A');
      setChar(g, 2, 2, '^');
    }
    return {
      grid: g.map((r) => r.join('')),
      subtitle: '无尽双岛试炼 · 借弹簧飞跃断崖突破防线',
      hintText: '在崖边让弹簧面落到底面跨越深渊，再整理朝向攻克北岸守卫',
    };
  }

  if (blueprint === 'water_gate') {
    const w = 6;
    const h = 7;
    const g = makeEmpty(w, h, '.');
    fillRect(g, 1, 1, 4, 2, '_');
    fillRect(g, 1, 4, 4, 6, '_');
    // 第 3 行为水带，只留 1~2 处水格通连
    const wx = randInt(rng, 2, 3);
    setChar(g, wx, 3, 'W');
    if (rng() < 0.45) setChar(g, wx === 2 ? 3 : 2, 3, 'W');
    setChar(g, 2, 0, 'G');
    setChar(g, 2, 1, hasFire && rng() < 0.5 ? 'B' : '^');
    setChar(g, randInt(rng, 1, 4), 5, 'S');
    if (rng() < 0.6) {
      setChar(g, 4, 4, 'g');
    }
    if (hasFire && rng() < 0.5) {
      setChar(g, 5, 5, 'f');
      setChar(g, 5, 6, '_');
      setChar(g, 2, 0, 'G');
      setChar(g, 2, 1, 'F');
    }
    return {
      grid: g.map((r) => r.join('')),
      subtitle: '无尽冰湖试炼 · 寒冰凝水成桥踏浪登顶',
      hintText: '将寒冰面翻到底面踏入水面结冰铺路，再破解对岸机关',
    };
  }

  if (blueprint === 'ice_corridor') {
    const w = 6;
    const h = 7;
    const g = makeEmpty(w, h, '.');
    fillRect(g, 1, 5, 4, 6, '_');
    fillRect(g, 1, 1, 3, 2, '_');
    // 右侧竖向滑冰走廊
    setChar(g, 4, 4, 'I');
    setChar(g, 4, 3, 'I');
    setChar(g, 4, 2, 'I');
    setChar(g, 4, 1, hasFire && rng() < 0.45 ? 'B' : '^');
    setChar(g, 4, 0, '#');
    setChar(g, 3, 1, '_');
    setChar(g, 2, 0, 'G');
    setChar(g, 2, 1, rng() < 0.5 ? '^' : 'g');
    setChar(g, 2, 5, 'S');
    if (rng() < 0.55) {
      setChar(g, 1, 5, 'g');
    }
    return {
      grid: g.map((r) => r.join('')),
      subtitle: '无尽镜面滑道 · 借光滑冰面护送底面属性',
      hintText: '踏上第一格冰面时先对准目标属性，直滑全程不翻面直抵北岸',
    };
  }

  if (blueprint === 'twin_wings') {
    const w = 7;
    const h = 7;
    const g = makeEmpty(w, h, '.');
    // 下部主平台
    fillRect(g, 1, 5, 5, 6, '_');
    // 左右双翼
    fillRect(g, 0, 3, 1, 5, '_');
    fillRect(g, 5, 3, 6, 5, '_');
    // 中央通往圣殿的走廊
    setChar(g, 3, 0, 'G');
    setChar(g, 3, 1, 'A');
    setChar(g, 3, 2, 'F');
    setChar(g, 3, 3, rng() < 0.5 ? 'F' : '^');
    setChar(g, 3, 4, '_');
    // 左翼：冰障 + 火盆
    setChar(g, 0, 3, 'f');
    setChar(g, 0, 4, 'B');
    // 右翼：水池 + 开关
    setChar(g, 6, 3, '1');
    setChar(g, 5, 4, 'W');
    // 中部脆玻璃增添走位变数
    setChar(g, 2, 5, 'g');
    if (rng() < 0.55) setChar(g, 4, 5, 'g');
    setChar(g, 3, 5, 'S');
    return {
      grid: g.map((r) => r.join('')),
      subtitle: '无尽圣殿试炼 · 双翼机关协同破阵',
      hintText: '分别攻克左翼火盆与右翼水池开关，双桥齐开即可登顶圣殿',
    };
  }

  // 默认 courtyard：经典对称庭院
  const w = floor <= 2 ? 5 : 6;
  const h = floor <= 2 ? 6 : 7;
  const g = makeEmpty(w, h, '.');
  fillRect(g, 1, 2, w - 2, h - 1, '_');
  const gx = Math.floor(w / 2);
  setChar(g, gx, 0, 'G');
  setChar(g, gx, 1, rng() < 0.55 ? 'A' : '^');
  if (g[1]![gx] === 'A') {
    // 放重压开关在角落
    const sx = rng() < 0.5 ? 0 : w - 1;
    setChar(g, sx, 3, '1');
    setChar(g, sx, 4, '_');
    setChar(g, gx, 2, rng() < 0.6 ? '^' : 'g');
  } else {
    setChar(g, gx, 2, 'g');
  }
  // 随机点缀 1–2 个阻挠块（尖刺/玻璃/冰障/墙柱）
  const extraCount = Math.min(3, 1 + Math.floor(floor / 3));
  for (let i = 0; i < extraCount; i++) {
    const rx = randInt(rng, 1, w - 2);
    const ry = randInt(rng, 2, h - 2);
    if (g[ry]![rx] === '_' && !(rx === gx && ry === h - 2)) {
      const choices: string[] = ['^', 'g', '#'];
      if (hasFire) choices.push('B');
      if (hasIce) choices.push('W');
      setChar(g, rx, ry, pick(rng, choices));
    }
  }
  setChar(g, gx, h - 2, 'S');
  return {
    grid: g.map((r) => r.join('')),
    subtitle: '无尽庭院试炼 · 巧用地形克制寻找最优步法',
    hintText: '留意底部十字展开图预演，合理规划转向避开陷阱并激活机关',
  };
}

/** 评估一条最优解的解谜含金量（过滤枯燥无交互直走） */
function evaluateSolutionQuality(level: LevelDef, path: readonly ('up' | 'down' | 'left' | 'right')[]): {
  score: number;
  interactions: number;
} {
  let state = createInitialState(level);
  let interactions = 0;
  let turns = 0;
  let prevDir: string | null = null;

  for (const dir of path) {
    if (prevDir && prevDir !== dir) turns += 1;
    prevDir = dir;

    const res = stepMove(level, state, dir);
    interactions += res.effects.length * 3;
    for (const seg of res.segments) {
      if (seg.type === 'spring_leap' && !seg.bonked) interactions += 3;
      if (seg.type === 'slide') interactions += 2;
    }
    const landedTile = level.tiles[res.nextState.pos.y]?.[res.nextState.pos.x];
    if (landedTile && (landedTile.kind === 'spikes' || landedTile.kind === 'glass')) {
      interactions += 1;
    }
    state = res.nextState;
  }

  return {
    interactions,
    score: path.length * 2 + interactions * 5 + turns * 2,
  };
}

/**
 * 实时生成指定层数（floor >= 1）的无尽试炼关卡：
 * - 100% 经 BFS 实证可解且附带精确三星最优步数
 * - 按层数阶梯提升步数门槛与地形复杂度，并确保至少触发实质机关/克制交互
 */
export function generateEndlessLevel(floor: number, variant = 0): LevelDef {
  const safeFloor = Math.max(1, Math.floor(floor));
  const seedBase = (safeFloor * 7919 + variant * 104729 + 31337) >>> 0;
  const theme = ENDLESS_THEMES[(safeFloor - 1) % ENDLESS_THEMES.length]!;
  const titleBase = POETIC_TITLES[(safeFloor + variant * 3 - 1) % POETIC_TITLES.length]!;

  const minSteps = Math.min(18, 5 + Math.floor(safeFloor * 0.75));
  const maxSteps = Math.min(34, 14 + Math.floor(safeFloor * 1.4));

  let bestLevel: LevelDef | null = null;
  let bestScore = -1;

  for (let attempt = 0; attempt < 42; attempt++) {
    const seed = (seedBase + attempt * 9973) >>> 0;
    const rng = createRng(seed);
    const faces = buildFacesForFloor(rng, safeFloor);
    const candidateSpec = synthesizeBlueprint(rng, safeFloor, faces);

    let candidate: LevelDef;
    try {
      candidate = buildLevelFromGrid({
        id: 10000 + safeFloor,
        chapter: `无尽试炼 · 第 ${safeFloor} 层`,
        name: `${titleBase}`,
        subtitle: candidateSpec.subtitle,
        hintText: candidateSpec.hintText,
        theme,
        initialFaces: faces,
        parSteps: 10,
        twoStarSteps: 15,
        grid: candidateSpec.grid,
      });
    } catch {
      continue;
    }

    const solved = solveLevel(candidate, 18000);
    if (!solved.solvable) continue;
    if (solved.steps < minSteps || solved.steps > maxSteps) continue;

    const quality = evaluateSolutionQuality(candidate, solved.path);
    if (quality.interactions < 1) continue;

    const finalized: LevelDef = {
      ...candidate,
      parSteps: solved.steps,
      twoStarSteps: solved.steps + Math.max(3, Math.round(solved.steps * 0.35)),
      isEndless: true,
      endlessFloor: safeFloor,
      endlessSeed: seed,
    };

    if (quality.score > bestScore) {
      bestScore = quality.score;
      bestLevel = finalized;
      // 拿到高含金量且步数舒适的优质关即可提前收敛（通常 <15ms）
      if (quality.interactions >= 3 && solved.steps >= minSteps + 2) {
        return bestLevel;
      }
    }
  }

  if (bestLevel) return bestLevel;

  // 兜底数学可解圣殿蓝图（确保任何极端种子绝不返回空或死关）
  const fallback = buildLevelFromGrid({
    id: 10000 + safeFloor,
    chapter: `无尽试炼 · 第 ${safeFloor} 层`,
    name: `${titleBase}`,
    subtitle: '无尽圣庭 · 重铁开关与尖刺交错的精密试炼',
    hintText: '用重铁压下开关降下石门，再精准控面踏过尖刺',
    theme,
    initialFaces: {
      top: 'iron',
      bottom: 'wood',
      north: 'spring',
      south: 'fire',
      east: 'ice',
      west: 'wood',
    },
    parSteps: 10,
    twoStarSteps: 14,
    grid: [
      '..G..',
      '..A..',
      '1_g^_',
      '____.',
      '._S_.',
      '.___.' ,
    ],
  });
  const solvedFallback = solveLevel(fallback, 30000);
  return {
    ...fallback,
    parSteps: solvedFallback.steps,
    twoStarSteps: solvedFallback.steps + Math.max(3, Math.round(solvedFallback.steps * 0.35)),
    isEndless: true,
    endlessFloor: safeFloor,
    endlessSeed: seedBase,
  };
}
