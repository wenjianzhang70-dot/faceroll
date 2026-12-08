import { describe, expect, it } from 'vitest';
import { generateEndlessLevel } from '../src/core/endless';
import { solveLevel } from '../src/core/solver';

describe('BFS 实证无尽试炼生成器（第 1–30 层 + 换题变体检验）', () => {
  it('连续生成第 1 至第 30 层全部 100% 数学可解、带精确三星步数且单层生成快速', () => {
    const startMs = performance.now();
    for (let floor = 1; floor <= 30; floor++) {
      const level = generateEndlessLevel(floor, 0);
      expect(level.isEndless).toBe(true);
      expect(level.endlessFloor).toBe(floor);
      expect(level.parSteps).toBeGreaterThanOrEqual(5);

      const solved = solveLevel(level, 35000);
      expect(solved.solvable, `无尽第 ${floor} 层不可解`).toBe(true);
      expect(level.parSteps, `无尽第 ${floor} 层三星步数应严格等于最短步数`).toBe(solved.steps);
    }
    const elapsedMs = performance.now() - startMs;
    // 30 层全部生成+二次独立验算总耗时应流畅可控（< 5 秒）
    expect(elapsedMs).toBeLessThan(5000);
  });

  it('相同层数与变体号具备确定性，不同变体号可换出新关卡', () => {
    const a1 = generateEndlessLevel(7, 0);
    const a2 = generateEndlessLevel(7, 0);
    const b1 = generateEndlessLevel(7, 1);

    expect(a1.endlessSeed).toBe(a2.endlessSeed);
    expect(a1.tiles).toEqual(a2.tiles);
    expect(b1.endlessSeed).not.toBe(a1.endlessSeed);
  });
});
