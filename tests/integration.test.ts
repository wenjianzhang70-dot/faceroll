import { describe, expect, it } from 'vitest';
import { computeStars, createInitialState, stepMove } from '../src/core/engine';
import { LEVELS } from '../src/core/levels';
import { solveFromState, solveLevel } from '../src/core/solver';
import { SaveManager, type StorageAdapter } from '../src/core/storage';
import type { WorldState } from '../src/core/types';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('全链路玩法集成：撤回栈、实时提示、24 关与无尽存档持久化', () => {
  it('全部 24 关沿 BFS 最优路径逐步执行均能完美拿下 3 星并正确持久化存档', () => {
    const adapter = createMemoryStorage();
    const save = new SaveManager(adapter);

    for (const level of LEVELS) {
      const solved = solveLevel(level, 180000);
      expect(solved.solvable).toBe(true);

      let state = createInitialState(level);
      const undoStack: WorldState[] = [];

      for (let i = 0; i < solved.path.length; i++) {
        const dir = solved.path[i]!;
        if (i === Math.floor(solved.path.length / 2)) {
          const midHint = solveFromState(level, state, 120000);
          expect(midHint.solvable).toBe(true);
          expect(midHint.steps).toBe(solved.path.length - i);
        }

        const res = stepMove(level, state, dir);
        undoStack.push(state);
        state = res.nextState;

        if (i === solved.path.length - 1) {
          expect(res.outcome).toBe('won');
          expect(state.won).toBe(true);
        } else {
          expect(res.outcome).toBe('moved');
        }
      }

      const stars = computeStars(level, state.steps);
      expect(stars).toBe(3);
      save.recordClear(level.id, state.steps, stars);

      const beforeWin = undoStack.pop()!;
      expect(beforeWin.won).toBe(false);
      expect(beforeWin.steps).toBe(solved.steps - 1);
    }

    const reloaded = new SaveManager(adapter);
    expect(reloaded.getTotalStars()).toBe(LEVELS.length * 3);
  });

  it('无尽模式存档准确记录当前层、最高层与累计星数', () => {
    const adapter = createMemoryStorage();
    const save = new SaveManager(adapter);
    expect(save.getEndless()).toEqual({
      currentFloor: 1,
      bestFloor: 0,
      totalCleared: 0,
      totalStars: 0,
    });

    save.recordEndlessClear(1, 3);
    save.recordEndlessClear(2, 2);

    const reloaded = new SaveManager(adapter);
    expect(reloaded.getEndless()).toEqual({
      currentFloor: 3,
      bestFloor: 2,
      totalCleared: 2,
      totalStars: 5,
    });
  });
});
