import { describe, expect, it } from 'vitest';
import { ALL_DIRECTIONS, facesKey } from '../src/core/cubeMath';
import { createInitialState, stepMove } from '../src/core/engine';
import { LEVELS } from '../src/core/levels';
import { solveLevel } from '../src/core/solver';
import type { Direction, LevelDef, WorldState } from '../src/core/types';

/** 使用 engine.ts 原生 stepMove 的参考 BFS，用于严格证明位掩码高速 solver 与核心引擎 100% 规则等价 */
function referenceSolve(level: LevelDef, maxStates = 40000): { solvable: boolean; steps: number } {
  const s0 = createInitialState(level);
  const keyOf = (s: WorldState) =>
    `${s.pos.x},${s.pos.y}|${facesKey(s.faces)}|${s.activatedChannels.join(',')}|${s.frozenWaterKeys.join(';')}|${s.meltedBlockKeys.join(';')}`;
  const visited = new Set<string>([keyOf(s0)]);
  const queue: { s: WorldState; d: number }[] = [{ s: s0, d: 0 }];
  let head = 0;

  while (head < queue.length && visited.size < maxStates) {
    const cur = queue[head++]!;
    for (const dir of ALL_DIRECTIONS) {
      const r = stepMove(level, cur.s, dir);
      if (r.outcome === 'won') return { solvable: true, steps: cur.d + 1 };
      if (r.outcome !== 'moved') continue;
      const k = keyOf(r.nextState);
      if (!visited.has(k)) {
        visited.add(k);
        queue.push({ s: r.nextState, d: cur.d + 1 });
      }
    }
  }
  return { solvable: false, steps: -1 };
}

describe('高速位掩码 solver 与原生 stepMove 严格等价性检验', () => {
  it('全部 24 关的最优步数与原生参考 BFS 100% 完全一致且路径可完整回放', () => {
    for (const level of LEVELS) {
      const fast = solveLevel(level, 180000);
      const ref = referenceSolve(level, 180000);
      expect(fast.solvable, `第 ${level.id} 关可解性不一致`).toBe(ref.solvable);
      expect(fast.steps, `第 ${level.id} 关最优步数不一致`).toBe(ref.steps);

      let state = createInitialState(level);
      for (let i = 0; i < fast.path.length; i++) {
        const res = stepMove(level, state, fast.path[i] as Direction);
        expect(res.outcome).toBe(i === fast.path.length - 1 ? 'won' : 'moved');
        state = res.nextState;
      }
    }
  });
});
