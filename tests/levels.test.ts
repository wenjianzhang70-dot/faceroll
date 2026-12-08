import { describe, expect, it } from 'vitest';
import { createInitialState, stepMove } from '../src/core/engine';
import { LEVELS } from '../src/core/levels';
import { solveLevel } from '../src/core/solver';
import type { MoveSegment, WorldEffect } from '../src/core/types';

function replaySolution(levelId: number) {
  const level = LEVELS.find((l) => l.id === levelId)!;
  const solved = solveLevel(level, 180000);
  let state = createInitialState(level);
  const allSegments: MoveSegment[] = [];
  const allEffects: WorldEffect[] = [];

  for (const dir of solved.path) {
    const res = stepMove(level, state, dir);
    expect(res.outcome === 'moved' || res.outcome === 'won').toBe(true);
    allSegments.push(...res.segments);
    allEffects.push(...res.effects);
    state = res.nextState;
  }

  return { level, solved, finalState: state, allSegments, allEffects };
}

describe('全 24 关主线 BFS 数学可解性、最优步数与防逃课机制检验', () => {
  it('主线共包含 24 关且编号连续', () => {
    expect(LEVELS.length).toBe(24);
    expect(LEVELS.map((l) => l.id)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });

  for (const level of LEVELS) {
    it(`第 ${level.id} 关《${level.name}》必可解且 parSteps 与精确最短步数吻合`, () => {
      const result = solveLevel(level, 180000);
      expect(
        result.solvable,
        `第 ${level.id} 关无解！(已探索 ${result.exploredStates} 态)`,
      ).toBe(true);
      expect(result.steps).toBeGreaterThanOrEqual(4);
      expect(
        level.parSteps,
        `第 ${level.id} 关 parSteps(${level.parSteps}) 需对齐数学最优步数(${result.steps})`,
      ).toBe(result.steps);
      expect(level.twoStarSteps).toBeGreaterThan(level.parSteps);
    });
  }

  it('关键教学关与大师关最优解必须触发对应核心机制（杜绝逃课捷径）', () => {
    expect(replaySolution(3).allEffects.some((e) => e.type === 'activate_switch')).toBe(true);
    expect(replaySolution(4).allEffects.some((e) => e.type === 'activate_switch')).toBe(true);
    expect(replaySolution(5).allSegments.some((s) => s.type === 'spring_leap' && !s.bonked)).toBe(true);
    expect(replaySolution(6).allSegments.some((s) => s.type === 'spring_leap' && !s.bonked)).toBe(true);
    expect(replaySolution(6).allEffects.some((e) => e.type === 'activate_switch')).toBe(true);
    expect(replaySolution(7).allSegments.filter((s) => s.type === 'spring_leap' && !s.bonked).length).toBeGreaterThanOrEqual(2);
    expect(replaySolution(8).allEffects.filter((e) => e.type === 'activate_switch').length).toBeGreaterThanOrEqual(2);
    expect(replaySolution(9).allEffects.some((e) => e.type === 'melt_ice_block')).toBe(true);
    expect(replaySolution(10).allEffects.some((e) => e.type === 'ignite_brazier')).toBe(true);
    expect(replaySolution(12).allEffects.some((e) => e.type === 'ignite_brazier')).toBe(true);
    expect(replaySolution(13).allEffects.some((e) => e.type === 'freeze_water')).toBe(true);
    expect(replaySolution(14).allSegments.some((s) => s.type === 'slide')).toBe(true);
    expect(replaySolution(16).allSegments.some((s) => s.type === 'slide')).toBe(true);
    expect(replaySolution(16).allEffects.some((e) => e.type === 'melt_ice_block')).toBe(true);
    expect(replaySolution(18).allEffects.filter((e) => e.type === 'ignite_brazier').length).toBeGreaterThanOrEqual(2);
    expect(replaySolution(20).allEffects.some((e) => e.type === 'ignite_brazier')).toBe(true);
    expect(replaySolution(20).allEffects.some((e) => e.type === 'activate_switch')).toBe(true);
    expect(replaySolution(22).allEffects.filter((e) => e.type === 'activate_switch').length).toBeGreaterThanOrEqual(2);
    expect(replaySolution(24).allEffects.some((e) => e.type === 'ignite_brazier')).toBe(true);
    expect(replaySolution(24).allEffects.some((e) => e.type === 'activate_switch')).toBe(true);
  });
});
