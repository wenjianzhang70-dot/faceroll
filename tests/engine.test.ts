import { describe, expect, it } from 'vitest';
import { createInitialState, stepMove } from '../src/core/engine';
import type { CubeFaces, LevelDef, TileDef } from '../src/core/types';

function makeMiniLevel(rows: string[], initialFaces: CubeFaces): LevelDef {
  let start = { x: 0, y: 0 };
  const tiles: TileDef[][] = rows.map((r, y) =>
    r.split('').map((ch, x) => {
      if (ch === 'S') start = { x, y };
      switch (ch) {
        case '.':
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
        case 'A':
          return { kind: 'gate', channel: 1 };
        case 'f':
          return { kind: 'brazier', channel: 3 };
        case 'F':
          return { kind: 'bridge', channel: 3 };
        default:
          throw new Error(ch);
      }
    }),
  );

  return {
    id: 999,
    chapter: '测试',
    name: '测试关',
    subtitle: '',
    hintText: '',
    theme: 'dawn',
    width: rows[0]!.length,
    height: rows.length,
    start,
    initialFaces,
    tiles,
    parSteps: 1,
    twoStarSteps: 2,
  };
}

describe('engine 全地形克制与交互规则', () => {
  it('重铁面免疫尖刺，木面踩尖刺失败且不改变安全状态', () => {
    const lvlIron = makeMiniLevel(['S^G'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'iron',
      west: 'wood',
    });
    const s0 = createInitialState(lvlIron);
    const r1 = stepMove(lvlIron, s0, 'right');
    expect(r1.outcome).toBe('moved');
    expect(r1.nextState.pos).toEqual({ x: 1, y: 0 });
    expect(r1.nextState.faces.bottom).toBe('iron');

    const lvlWood = makeMiniLevel(['S^G'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'wood',
      west: 'wood',
    });
    const sWood = createInitialState(lvlWood);
    const rFail = stepMove(lvlWood, sWood, 'right');
    expect(rFail.outcome).toBe('failed');
    expect(rFail.failReason).toBe('spikes');
    expect(rFail.nextState).toEqual(sWood);
  });

  it('重铁面压碎脆弱玻璃失败，木面安全通过玻璃', () => {
    const lvl = makeMiniLevel(['SgG'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'iron',
      west: 'wood',
    });
    const rFail = stepMove(lvl, createInitialState(lvl), 'right');
    expect(rFail.outcome).toBe('failed');
    expect(rFail.failReason).toBe('glass');

    const lvlSafe = makeMiniLevel(['SgG'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'wood',
      west: 'wood',
    });
    const rOk = stepMove(lvlSafe, createInitialState(lvlSafe), 'right');
    expect(rOk.outcome).toBe('moved');
    expect(rOk.nextState.pos).toEqual({ x: 1, y: 0 });
  });

  it('弹簧面落地安全格后向前飞跃 2 格跨越断崖', () => {
    const lvl = makeMiniLevel(['S_.G'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'spring',
      west: 'wood',
    });
    const r = stepMove(lvl, createInitialState(lvl), 'right');
    expect(r.outcome).toBe('won');
    expect(r.nextState.pos).toEqual({ x: 3, y: 0 });
    expect(r.segments.map((s) => s.type)).toEqual(['roll', 'spring_leap']);
  });

  it('烈焰面可融化冰封障碍并点燃火盆升起火焰桥', () => {
    const lvl = makeMiniLevel(['SBfFG'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'fire',
      west: 'wood',
    });
    const s0 = createInitialState(lvl);
    // 向右滚到 B，底面变 fire，融化 B
    const r1 = stepMove(lvl, s0, 'right');
    expect(r1.outcome).toBe('moved');
    expect(r1.nextState.meltedBlockKeys).toContain('1,0');
    expect(r1.effects[0]?.type).toBe('melt_ice_block');

    // 验证非火面无法通过未融冰柱（被拦截而非死亡）
    const lvlBlocked = makeMiniLevel(['SBG'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'wood',
      west: 'wood',
    });
    const rBlock = stepMove(lvlBlocked, createInitialState(lvlBlocked), 'right');
    expect(rBlock.outcome).toBe('blocked');
    expect(rBlock.blockReason).toBe('ice_block');
  });

  it('寒冰面滚入水面冻结成桥并稳稳停住', () => {
    const lvl = makeMiniLevel(['SWG'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'ice',
      west: 'wood',
    });
    const r1 = stepMove(lvl, createInitialState(lvl), 'right');
    expect(r1.outcome).toBe('moved');
    expect(r1.nextState.pos).toEqual({ x: 1, y: 0 });
    expect(r1.nextState.frozenWaterKeys).toContain('1,0');
    expect(r1.effects[0]?.type).toBe('freeze_water');
  });

  it('光滑冰面直滑保持底面朝向不变，可将重铁面护送到尖刺上', () => {
    const lvl = makeMiniLevel(['SII^#'], {
      top: 'wood',
      bottom: 'wood',
      north: 'wood',
      south: 'wood',
      east: 'iron',
      west: 'wood',
    });
    const r = stepMove(lvl, createInitialState(lvl), 'right');
    expect(r.outcome).toBe('moved');
    expect(r.nextState.pos).toEqual({ x: 3, y: 0 });
    expect(r.nextState.faces.bottom).toBe('iron');
    expect(r.segments.map((s) => s.type)).toEqual(['roll', 'slide']);
  });
});
