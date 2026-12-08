import { describe, expect, it } from 'vitest';
import {
  ALL_DIRECTIONS,
  facesKey,
  predictNextBottom,
  rollFaces,
  toThreeBoxOrder,
} from '../src/core/cubeMath';
import type { CubeFaces, Direction } from '../src/core/types';

// 用 6 个可区分字符串模拟严格标号验证 24 态立方体旋转群（SO(3)）
const LABELED_CUBE = {
  top: 'wood',
  bottom: 'iron',
  north: 'fire',
  south: 'ice',
  east: 'spring',
  west: 'wood',
} as CubeFaces;

describe('cubeMath 正方体翻滚群数学性质', () => {
  it('朝任意单一方向连续翻滚 4 次必还原初始朝向', () => {
    for (const dir of ALL_DIRECTIONS) {
      let cur = LABELED_CUBE;
      for (let i = 0; i < 4; i++) {
        cur = rollFaces(cur, dir);
      }
      expect(cur).toEqual(LABELED_CUBE);
    }
  });

  it('相反方向翻滚严格互逆（up↔down, left↔right）', () => {
    const pairs: [Direction, Direction][] = [
      ['up', 'down'],
      ['left', 'right'],
    ];
    for (const [a, b] of pairs) {
      expect(rollFaces(rollFaces(LABELED_CUBE, a), b)).toEqual(LABELED_CUBE);
      expect(rollFaces(rollFaces(LABELED_CUBE, b), a)).toEqual(LABELED_CUBE);
    }
  });

  it('predictNextBottom 与 rollFaces(...).bottom 完全一致', () => {
    for (const dir of ALL_DIRECTIONS) {
      expect(predictNextBottom(LABELED_CUBE, dir)).toBe(rollFaces(LABELED_CUBE, dir).bottom);
    }
  });

  it('6 个互异标签的立方体在四向翻滚下恰好生成 24 种三维朝向', () => {
    const distinct = {
      top: '1',
      bottom: '2',
      north: '3',
      south: '4',
      east: '5',
      west: '6',
    } as unknown as CubeFaces;

    const visited = new Set<string>([facesKey(distinct)]);
    const queue: CubeFaces[] = [distinct];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const dir of ALL_DIRECTIONS) {
        const next = rollFaces(cur, dir);
        const k = facesKey(next);
        if (!visited.has(k)) {
          visited.add(k);
          queue.push(next);
        }
      }
    }
    expect(visited.size).toBe(24);
  });

  it('Three.js BoxGeometry 材质顺序 [+X,-X,+Y,-Y,+Z,-Z] 严格对齐 east/west/top/bottom/south/north', () => {
    expect(toThreeBoxOrder(LABELED_CUBE)).toEqual([
      LABELED_CUBE.east,
      LABELED_CUBE.west,
      LABELED_CUBE.top,
      LABELED_CUBE.bottom,
      LABELED_CUBE.south,
      LABELED_CUBE.north,
    ]);
  });
});
