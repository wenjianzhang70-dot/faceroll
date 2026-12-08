import { addPos, posKey, rollFaces } from './cubeMath';
import type {
  Direction,
  GridPos,
  LevelDef,
  MoveSegment,
  StepResult,
  TileDef,
  WorldEffect,
  WorldState,
} from './types';

export type EffectiveTileKind =
  | 'void'
  | 'floor'
  | 'wall'
  | 'goal'
  | 'spikes'
  | 'glass'
  | 'ice'
  | 'frozen'
  | 'water'
  | 'ice_block'
  | 'switch'
  | 'gate'
  | 'brazier'
  | 'bridge';

export function createInitialState(level: LevelDef): WorldState {
  return {
    pos: { ...level.start },
    faces: { ...level.initialFaces },
    steps: 0,
    activatedChannels: [],
    frozenWaterKeys: [],
    meltedBlockKeys: [],
    won: false,
  };
}

export function inBounds(level: LevelDef, pos: GridPos): boolean {
  return pos.x >= 0 && pos.x < level.width && pos.y >= 0 && pos.y < level.height;
}

export function getRawTile(level: LevelDef, pos: GridPos): TileDef | null {
  if (!inBounds(level, pos)) return null;
  const row = level.tiles[pos.y];
  if (!row) return null;
  return row[pos.x] ?? null;
}

export function getEffectiveTile(
  level: LevelDef,
  state: WorldState,
  pos: GridPos,
): { kind: EffectiveTileKind; channel?: number } {
  const raw = getRawTile(level, pos);
  if (!raw) return { kind: 'void' };

  const key = posKey(pos);
  switch (raw.kind) {
    case 'gate':
      if (raw.channel !== undefined && state.activatedChannels.includes(raw.channel)) {
        return { kind: 'floor', channel: raw.channel };
      }
      return { kind: 'gate', channel: raw.channel };
    case 'bridge':
      if (raw.channel !== undefined && state.activatedChannels.includes(raw.channel)) {
        return { kind: 'floor', channel: raw.channel };
      }
      return { kind: 'bridge', channel: raw.channel };
    case 'water':
      if (state.frozenWaterKeys.includes(key)) {
        return { kind: 'frozen' };
      }
      return { kind: 'water' };
    case 'ice_block':
      if (state.meltedBlockKeys.includes(key)) {
        return { kind: 'floor' };
      }
      return { kind: 'ice_block' };
    default:
      return { kind: raw.kind, channel: raw.channel };
  }
}

function insertSortedNum(arr: readonly number[], value: number): number[] {
  if (arr.includes(value)) return [...arr];
  return [...arr, value].sort((a, b) => a - b);
}

function insertSortedStr(arr: readonly string[], value: string): string[] {
  if (arr.includes(value)) return [...arr];
  return [...arr, value].sort();
}

function isTallObstacle(kind: EffectiveTileKind): boolean {
  return kind === 'wall' || kind === 'gate' || kind === 'ice_block';
}

interface LandingOutcome {
  status: 'safe' | 'won' | 'failed';
  failReason?: 'void' | 'spikes' | 'glass' | 'water';
  message?: string;
  state: WorldState;
  effects: WorldEffect[];
}

/**
 * 解析方块落到目标格 pos（底面为 state.faces.bottom）时的地形交互结果。
 * 注：假定阻挡检查（墙、未开闸门、非火面撞冰障）已完成。
 */
function resolveLanding(
  level: LevelDef,
  baseState: WorldState,
  pos: GridPos,
): LandingOutcome {
  const eff = getEffectiveTile(level, baseState, pos);
  const bottom = baseState.faces.bottom;
  const effects: WorldEffect[] = [];
  let state: WorldState = { ...baseState, pos };

  switch (eff.kind) {
    case 'void':
    case 'bridge':
      return {
        status: 'failed',
        failReason: 'void',
        message: eff.kind === 'bridge' ? '前方石桥尚未升起，先用烈焰面点燃火盆' : '前方是断崖缺口，尝试用弹簧面跃过',
        state,
        effects,
      };
    case 'spikes':
      if (bottom === 'iron') {
        return { status: 'safe', state, effects };
      }
      return {
        status: 'failed',
        failReason: 'spikes',
        message: '尖刺阻挡！请将重铁面翻到底面通过',
        state,
        effects,
      };
    case 'glass':
      if (bottom === 'iron') {
        return {
          status: 'failed',
          failReason: 'glass',
          message: '重铁面太沉，压碎了脆弱玻璃！请换其他面通过',
          state,
          effects,
        };
      }
      return { status: 'safe', state, effects };
    case 'water':
      if (bottom === 'ice') {
        const key = posKey(pos);
        state = {
          ...state,
          frozenWaterKeys: insertSortedStr(state.frozenWaterKeys, key),
        };
        effects.push({ type: 'freeze_water', pos });
        return {
          status: 'safe',
          message: '寒冰凝水成桥！',
          state,
          effects,
        };
      }
      return {
        status: 'failed',
        failReason: 'water',
        message: '落入水池！请将寒冰面翻到底面冻结水面',
        state,
        effects,
      };
    case 'ice_block':
      if (bottom === 'fire') {
        const key = posKey(pos);
        state = {
          ...state,
          meltedBlockKeys: insertSortedStr(state.meltedBlockKeys, key),
        };
        effects.push({ type: 'melt_ice_block', pos });
        return {
          status: 'safe',
          message: '烈焰融化了冰封障碍！',
          state,
          effects,
        };
      }
      // 理论上在进入前已作为阻挡拦下，这里兜底防御
      return {
        status: 'failed',
        failReason: 'void',
        message: '需要烈焰面融化冰封障碍',
        state,
        effects,
      };
    case 'switch':
      if (bottom === 'iron' && eff.channel !== undefined && !state.activatedChannels.includes(eff.channel)) {
        state = {
          ...state,
          activatedChannels: insertSortedNum(state.activatedChannels, eff.channel),
        };
        effects.push({ type: 'activate_switch', pos, channel: eff.channel });
        return {
          status: 'safe',
          message: '重铁压下机关，石闸门已开启！',
          state,
          effects,
        };
      }
      return {
        status: 'safe',
        message:
          eff.channel !== undefined && !state.activatedChannels.includes(eff.channel)
            ? '开关纹丝不动，需要用重铁面才能压下'
            : undefined,
        state,
        effects,
      };
    case 'brazier':
      if (bottom === 'fire' && eff.channel !== undefined && !state.activatedChannels.includes(eff.channel)) {
        state = {
          ...state,
          activatedChannels: insertSortedNum(state.activatedChannels, eff.channel),
        };
        effects.push({ type: 'ignite_brazier', pos, channel: eff.channel });
        return {
          status: 'safe',
          message: '火盆点亮，远方石桥升起！',
          state,
          effects,
        };
      }
      return {
        status: 'safe',
        message:
          eff.channel !== undefined && !state.activatedChannels.includes(eff.channel)
            ? '需要用烈焰面点燃火盆'
            : undefined,
        state,
        effects,
      };
    case 'goal':
      state = { ...state, won: true };
      return { status: 'won', state, effects };
    case 'floor':
    case 'frozen':
    case 'ice':
      return { status: 'safe', state, effects };
    case 'wall':
    case 'gate':
      return { status: 'failed', failReason: 'void', state, effects };
  }
}

/**
 * 当方块停留在光滑冰面 ('ice') 上时，沿当前移动方向保持朝向不变滑行。
 */
function resolveIceSlide(
  level: LevelDef,
  startState: WorldState,
  dir: Direction,
): {
  outcome: 'moved' | 'won' | 'failed';
  state: WorldState;
  segment: MoveSegment;
  effects: WorldEffect[];
  failReason?: 'void' | 'spikes' | 'glass' | 'water';
  failPos?: GridPos;
  message?: string;
} {
  let curr = startState.pos;
  let state = startState;
  const maxSteps = Math.max(level.width, level.height) + 2;

  for (let i = 0; i < maxSteps; i++) {
    const next = addPos(curr, dir, 1);
    const nextEff = getEffectiveTile(level, state, next);

    // 撞到实体障碍（墙、未开闸门，或非烈焰面撞冰封障碍）→ 稳稳停在当前冰面格
    if (
      nextEff.kind === 'wall' ||
      nextEff.kind === 'gate' ||
      (nextEff.kind === 'ice_block' && state.faces.bottom !== 'fire')
    ) {
      return {
        outcome: 'moved',
        state: { ...state, pos: curr },
        segment: {
          type: 'slide',
          from: startState.pos,
          to: curr,
          dir,
          faces: state.faces,
          stoppedByWall: true,
        },
        effects: [],
      };
    }

    // 如果下一格还是光滑冰面，继续往前滑
    if (nextEff.kind === 'ice') {
      curr = next;
      continue;
    }

    // 滑出冰面，落入非冰格 next，按该格地形执行完整判定
    const landing = resolveLanding(level, state, next);
    if (landing.status === 'failed') {
      return {
        outcome: 'failed',
        state: startState,
        segment: {
          type: 'slide',
          from: startState.pos,
          to: next,
          dir,
          faces: state.faces,
          stoppedByWall: false,
        },
        effects: landing.effects,
        failReason: landing.failReason,
        failPos: next,
        message: landing.message,
      };
    }

    return {
      outcome: landing.status === 'won' ? 'won' : 'moved',
      state: landing.state,
      segment: {
        type: 'slide',
        from: startState.pos,
        to: next,
        dir,
        faces: landing.state.faces,
        stoppedByWall: false,
      },
      effects: landing.effects,
      message: landing.message,
    };
  }

  return {
    outcome: 'moved',
    state: { ...state, pos: curr },
    segment: {
      type: 'slide',
      from: startState.pos,
      to: curr,
      dir,
      faces: state.faces,
      stoppedByWall: true,
    },
    effects: [],
  };
}

/**
 * 纯函数核心步进：给定关卡、当前状态和方向，返回确定性的下一状态与完整动画片段。
 * 渲染层与 BFS 求解器共享同一函数，保证 100% 规则一致。
 */
export function stepMove(
  level: LevelDef,
  state: WorldState,
  dir: Direction,
): StepResult {
  if (state.won) {
    return {
      outcome: 'blocked',
      nextState: state,
      segments: [],
      effects: [],
      blockReason: 'bounds',
    };
  }

  const target = addPos(state.pos, dir, 1);
  const nextFaces = rollFaces(state.faces, dir);

  if (!inBounds(level, target)) {
    return {
      outcome: 'blocked',
      nextState: state,
      segments: [],
      effects: [],
      blockReason: 'bounds',
    };
  }

  const targetEff = getEffectiveTile(level, state, target);

  // 实体阻挡（不扣步、不判失败，轻震提示）
  if (targetEff.kind === 'wall') {
    return {
      outcome: 'blocked',
      nextState: state,
      segments: [],
      effects: [],
      blockReason: 'wall',
    };
  }
  if (targetEff.kind === 'gate') {
    return {
      outcome: 'blocked',
      nextState: state,
      segments: [],
      effects: [],
      blockReason: 'gate',
      message: '石门紧闭！先用重铁面压下对应开关',
    };
  }
  if (targetEff.kind === 'ice_block' && nextFaces.bottom !== 'fire') {
    return {
      outcome: 'blocked',
      nextState: state,
      segments: [],
      effects: [],
      blockReason: 'ice_block',
      message: '冰柱挡路！将烈焰面滚到底面即可融化',
    };
  }

  const segments: MoveSegment[] = [
    {
      type: 'roll',
      from: state.pos,
      to: target,
      dir,
      facesAfter: nextFaces,
    },
  ];
  const allEffects: WorldEffect[] = [];

  let workingState: WorldState = {
    ...state,
    pos: target,
    faces: nextFaces,
    steps: state.steps + 1,
  };

  // 第 1 阶段：翻滚落脚到 target 格
  const firstLanding = resolveLanding(level, workingState, target);
  allEffects.push(...firstLanding.effects);
  let lastMessage = firstLanding.message;

  if (firstLanding.status === 'failed') {
    return {
      outcome: 'failed',
      nextState: state,
      segments,
      effects: [],
      failReason: firstLanding.failReason,
      failPos: target,
      failFaces: nextFaces,
      message: firstLanding.message,
    };
  }

  workingState = firstLanding.state;
  if (firstLanding.status === 'won') {
    return {
      outcome: 'won',
      nextState: workingState,
      segments,
      effects: allEffects,
      message: lastMessage,
    };
  }

  const landedEff = getEffectiveTile(level, workingState, target);

  // 第 2 阶段：若是光滑冰面，立即滑行（所有面一致：冰面太滑无法借力起跳）
  if (landedEff.kind === 'ice') {
    const slideRes = resolveIceSlide(level, workingState, dir);
    if (
      slideRes.segment.type === 'slide' &&
      (slideRes.segment.from.x !== slideRes.segment.to.x ||
        slideRes.segment.from.y !== slideRes.segment.to.y)
    ) {
      segments.push(slideRes.segment);
    }
    allEffects.push(...slideRes.effects);
    if (slideRes.outcome === 'failed') {
      return {
        outcome: 'failed',
        nextState: state,
        segments,
        effects: [],
        failReason: slideRes.failReason,
        failPos: slideRes.failPos,
        failFaces: nextFaces,
        message: slideRes.message,
      };
    }
    return {
      outcome: slideRes.outcome,
      nextState: slideRes.state,
      segments,
      effects: allEffects,
      message: slideRes.message ?? lastMessage,
    };
  }

  // 第 3 阶段：若底面是弹簧面且落在了稳固地面，沿当前滚动方向飞跃 2 格（跨过中间 1 格）
  if (workingState.faces.bottom === 'spring') {
    const overPos = addPos(target, dir, 1);
    const destPos = addPos(target, dir, 2);
    const overEff = getEffectiveTile(level, workingState, overPos);
    const destEff = getEffectiveTile(level, workingState, destPos);

    // 若中间或落点被高墙/未开闸门/未融冰柱挡住，原地弹回落点 target
    if (isTallObstacle(overEff.kind) || isTallObstacle(destEff.kind)) {
      segments.push({
        type: 'spring_leap',
        from: target,
        over: overPos,
        to: target,
        dir,
        faces: workingState.faces,
        bonked: true,
      });
      return {
        outcome: 'moved',
        nextState: workingState,
        segments,
        effects: allEffects,
        message: '前方高障挡住了弹簧弹跳，回落原格',
      };
    }

    segments.push({
      type: 'spring_leap',
      from: target,
      over: overPos,
      to: destPos,
      dir,
      faces: workingState.faces,
      bonked: false,
    });

    const leapLanding = resolveLanding(level, workingState, destPos);
    allEffects.push(...leapLanding.effects);
    lastMessage = leapLanding.message ?? lastMessage;

    if (leapLanding.status === 'failed') {
      return {
        outcome: 'failed',
        nextState: state,
        segments,
        effects: [],
        failReason: leapLanding.failReason,
        failPos: destPos,
        failFaces: workingState.faces,
        message: leapLanding.message,
      };
    }

    workingState = leapLanding.state;
    if (leapLanding.status === 'won') {
      return {
        outcome: 'won',
        nextState: workingState,
        segments,
        effects: allEffects,
        message: lastMessage,
      };
    }

    // 弹簧恰好落到光滑冰面上时，顺势滑行
    const destAfterEff = getEffectiveTile(level, workingState, destPos);
    if (destAfterEff.kind === 'ice') {
      const slideRes = resolveIceSlide(level, workingState, dir);
      if (
        slideRes.segment.type === 'slide' &&
        (slideRes.segment.from.x !== slideRes.segment.to.x ||
          slideRes.segment.from.y !== slideRes.segment.to.y)
      ) {
        segments.push(slideRes.segment);
      }
      allEffects.push(...slideRes.effects);
      if (slideRes.outcome === 'failed') {
        return {
          outcome: 'failed',
          nextState: state,
          segments,
          effects: [],
          failReason: slideRes.failReason,
          failPos: slideRes.failPos,
          failFaces: workingState.faces,
          message: slideRes.message,
        };
      }
      return {
        outcome: slideRes.outcome,
        nextState: slideRes.state,
        segments,
        effects: allEffects,
        message: slideRes.message ?? lastMessage,
      };
    }
  }

  return {
    outcome: 'moved',
    nextState: workingState,
    segments,
    effects: allEffects,
    message: lastMessage,
  };
}

/** 根据步数计算星级（3 星 = 最优或 +0~1 容差，按关卡 parSteps / twoStarSteps 判定） */
export function computeStars(level: LevelDef, steps: number): 1 | 2 | 3 {
  if (steps <= level.parSteps) return 3;
  if (steps <= level.twoStarSteps) return 2;
  return 1;
}
