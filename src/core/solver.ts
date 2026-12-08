import { posKey } from './cubeMath';
import { createInitialState } from './engine';
import type { CubeFaces, Direction, FaceType, LevelDef, TileKind, WorldState } from './types';

export interface SolveResult {
  readonly solvable: boolean;
  readonly steps: number;
  readonly path: readonly Direction[];
  readonly exploredStates: number;
}

// 5 种面紧凑 3-bit 编码
const F_WOOD = 0;
const F_IRON = 1;
const F_SPRING = 2;
const F_FIRE = 3;
const F_ICE = 4;

function encodeFace(f: FaceType): number {
  switch (f) {
    case 'wood':
      return F_WOOD;
    case 'iron':
      return F_IRON;
    case 'spring':
      return F_SPRING;
    case 'fire':
      return F_FIRE;
    case 'ice':
      return F_ICE;
  }
}

/** 将 6 面压缩为单个 18-bit 整数：[top, bottom, north, south, east, west] 各占 3 bit */
function packFaces(f: CubeFaces): number {
  return (
    encodeFace(f.top) |
    (encodeFace(f.bottom) << 3) |
    (encodeFace(f.north) << 6) |
    (encodeFace(f.south) << 9) |
    (encodeFace(f.east) << 12) |
    (encodeFace(f.west) << 15)
  );
}

/** 纯位运算完成 90° 翻滚，零对象分配（dirIdx: 0=up, 1=down, 2=left, 3=right） */
function rollPackedFaces(pf: number, dirIdx: number): number {
  const top = pf & 7;
  const bottom = (pf >> 3) & 7;
  const north = (pf >> 6) & 7;
  const south = (pf >> 9) & 7;
  const east = (pf >> 12) & 7;
  const west = (pf >> 15) & 7;

  if (dirIdx === 3) {
    // right: top=west, bottom=east, east=top, west=bottom
    return west | (east << 3) | (north << 6) | (south << 9) | (top << 12) | (bottom << 15);
  }
  if (dirIdx === 2) {
    // left: top=east, bottom=west, west=top, east=bottom
    return east | (west << 3) | (north << 6) | (south << 9) | (bottom << 12) | (top << 15);
  }
  if (dirIdx === 1) {
    // down: top=north, bottom=south, south=top, north=bottom
    return north | (south << 3) | (bottom << 6) | (top << 9) | (east << 12) | (west << 15);
  }
  // up: top=south, bottom=north, north=top, south=bottom
  return south | (north << 3) | (top << 6) | (bottom << 9) | (east << 12) | (west << 15);
}

const TK_VOID = 0;
const TK_FLOOR = 1;
const TK_WALL = 2;
const TK_GOAL = 3;
const TK_SPIKES = 4;
const TK_GLASS = 5;
const TK_ICE = 6;
const TK_WATER = 7;
const TK_ICE_BLOCK = 8;
const TK_SWITCH = 9;
const TK_GATE = 10;
const TK_BRAZIER = 11;
const TK_BRIDGE = 12;

function encodeTileKind(k: TileKind): number {
  switch (k) {
    case 'void':
      return TK_VOID;
    case 'floor':
      return TK_FLOOR;
    case 'wall':
      return TK_WALL;
    case 'goal':
      return TK_GOAL;
    case 'spikes':
      return TK_SPIKES;
    case 'glass':
      return TK_GLASS;
    case 'ice':
      return TK_ICE;
    case 'water':
      return TK_WATER;
    case 'ice_block':
      return TK_ICE_BLOCK;
    case 'switch':
      return TK_SWITCH;
    case 'gate':
      return TK_GATE;
    case 'brazier':
      return TK_BRAZIER;
    case 'bridge':
      return TK_BRIDGE;
  }
}

const DIR_BY_IDX: readonly Direction[] = ['up', 'down', 'left', 'right'];
const DX = new Int8Array([0, 0, -1, 1]);
const DY = new Int8Array([-1, 1, 0, 0]);

interface CompiledLevel {
  w: number;
  h: number;
  kinds: Uint8Array;
  channels: Uint8Array; // bitmask (1 << (ch - 1)) 或 0
  dynBit: Uint16Array;  // 水池与冰障各自的唯一动态 bit（支持最多 16 个动态格，超量自动回退安全）
  waterMap: Map<string, number>;
  iceBlockMap: Map<string, number>;
  dynCount: number;
}

// 用 WeakMap 缓存编译后的扁平棋盘，反复提示/验算零重复编译且不阻碍 GC
const compiledCache = new WeakMap<LevelDef, CompiledLevel>();

function compileLevel(level: LevelDef): CompiledLevel {
  const cached = compiledCache.get(level);
  if (cached) return cached;

  const w = level.width;
  const h = level.height;
  const size = w * h;
  const kinds = new Uint8Array(size);
  const channels = new Uint8Array(size);
  const dynBit = new Uint16Array(size);
  const waterMap = new Map<string, number>();
  const iceBlockMap = new Map<string, number>();
  let dynCount = 0;

  for (let y = 0; y < h; y++) {
    const row = level.tiles[y];
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const t = row?.[x];
      if (!t) continue;
      const tk = encodeTileKind(t.kind);
      kinds[idx] = tk;
      if (t.channel !== undefined && t.channel >= 1 && t.channel <= 6) {
        channels[idx] = 1 << (t.channel - 1);
      }
      if (tk === TK_WATER && dynCount < 16) {
        const bit = 1 << dynCount;
        dynBit[idx] = bit;
        waterMap.set(posKey({ x, y }), bit);
        dynCount += 1;
      } else if (tk === TK_ICE_BLOCK && dynCount < 16) {
        const bit = 1 << dynCount;
        dynBit[idx] = bit;
        iceBlockMap.set(posKey({ x, y }), bit);
        dynCount += 1;
      }
    }
  }

  const compiled: CompiledLevel = {
    w,
    h,
    kinds,
    channels,
    dynBit,
    waterMap,
    iceBlockMap,
    dynCount,
  };
  compiledCache.set(level, compiled);
  return compiled;
}

// 复用紧凑型扁平 BFS 队列（零对象分配，大幅削减 GC 与峰值堆内存）
let qPos = new Uint8Array(0);
let qFaces = new Int32Array(0);
let qCh = new Uint8Array(0);
let qDyn = new Uint16Array(0);
let qParent = new Int32Array(0);
let qDir = new Uint8Array(0);

function ensureQueueCapacity(cap: number): void {
  if (qPos.length >= cap) return;
  qPos = new Uint8Array(cap);
  qFaces = new Int32Array(cap);
  qCh = new Uint8Array(cap);
  qDyn = new Uint16Array(cap);
  qParent = new Int32Array(cap);
  qDir = new Uint8Array(cap);
}

/**
 * 零分配整数位掩码 BFS 最优解求解器：
 * - 单状态编码为单个 53-bit 安全整数（无字符串拼接与对象构造）
 * - 与 engine.ts stepMove 规则严格等价（由 tests/solver-equivalence.test.ts 双重验证）
 */
export function solveFromState(
  level: LevelDef,
  startState: WorldState,
  maxStates = 60000,
): SolveResult {
  if (startState.won) {
    return { solvable: true, steps: 0, path: [], exploredStates: 1 };
  }

  const cl = compileLevel(level);
  const { w, h, kinds, channels, dynBit } = cl;
  const maxSlide = (w > h ? w : h) + 2;

  let startCh = 0;
  for (let i = 0; i < startState.activatedChannels.length; i++) {
    const c = startState.activatedChannels[i]!;
    if (c >= 1 && c <= 6) startCh |= 1 << (c - 1);
  }
  let startDyn = 0;
  for (let i = 0; i < startState.frozenWaterKeys.length; i++) {
    const bit = cl.waterMap.get(startState.frozenWaterKeys[i]!);
    if (bit) startDyn |= bit;
  }
  for (let i = 0; i < startState.meltedBlockKeys.length; i++) {
    const bit = cl.iceBlockMap.get(startState.meltedBlockKeys[i]!);
    if (bit) startDyn |= bit;
  }

  const cap = Math.min(maxStates + 4, 200000);
  ensureQueueCapacity(cap);

  const startPosIdx = startState.pos.y * w + startState.pos.x;
  const startFaces = packFaces(startState.faces);

  // 状态键 = dyn(16b) * 2^31 + ch(6b)*2^25 + pos(7b)*2^18 + faces(18b) <= 2^47（严格 53-bit 安全整数）
  const makeKey = (posIdx: number, pf: number, ch: number, dyn: number): number =>
    dyn * 2147483648 + ((ch << 25) | (posIdx << 18) | pf);

  const visited = new Set<number>();
  visited.add(makeKey(startPosIdx, startFaces, startCh, startDyn));

  qPos[0] = startPosIdx;
  qFaces[0] = startFaces;
  qCh[0] = startCh;
  qDyn[0] = startDyn;
  qParent[0] = -1;
  qDir[0] = 0;

  let head = 0;
  let tail = 1;

  // 辅助读取有效地形：0=void, 1=floor/frozen/open, 2=wall, 3=goal, 4=spikes, 5=glass, 6=ice, 7=water, 8=ice_block, 9=switch, 10=gate, 11=brazier, 12=bridge
  const effKind = (x: number, y: number, chMask: number, dMask: number): number => {
    if (x < 0 || x >= w || y < 0 || y >= h) return TK_VOID;
    const idx = y * w + x;
    const k = kinds[idx]!;
    if (k === TK_GATE) return (chMask & channels[idx]!) !== 0 ? TK_FLOOR : TK_GATE;
    if (k === TK_BRIDGE) return (chMask & channels[idx]!) !== 0 ? TK_FLOOR : TK_BRIDGE;
    if (k === TK_WATER) return (dMask & dynBit[idx]!) !== 0 ? TK_FLOOR : TK_WATER;
    if (k === TK_ICE_BLOCK) return (dMask & dynBit[idx]!) !== 0 ? TK_FLOOR : TK_ICE_BLOCK;
    return k;
  };

  while (head < tail && visited.size < maxStates) {
    const currIdx = head++;
    const pIdx = qPos[currIdx]!;
    const cx = pIdx % w;
    const cy = (pIdx - cx) / w;
    const cFaces = qFaces[currIdx]!;
    const cCh = qCh[currIdx]!;
    const cDyn = qDyn[currIdx]!;

    for (let d = 0; d < 4; d++) {
      const dx = DX[d]!;
      const dy = DY[d]!;
      let tx = cx + dx;
      let ty = cy + dy;
      if (tx < 0 || tx >= w || ty < 0 || ty >= h) continue;

      const nFaces = rollPackedFaces(cFaces, d);
      const bottom = (nFaces >> 3) & 7;
      let nCh = cCh;
      let nDyn = cDyn;

      const tk1 = effKind(tx, ty, nCh, nDyn);
      // 阻挡检查
      if (tk1 === TK_WALL || tk1 === TK_GATE || (tk1 === TK_ICE_BLOCK && bottom !== F_FIRE)) {
        continue;
      }

      // 落地判定（内联消除对象创建）
      let status = 0; // 0=safe, 1=won, 2=failed
      const idx1 = ty * w + tx;
      if (tk1 === TK_VOID || tk1 === TK_BRIDGE) {
        status = 2;
      } else if (tk1 === TK_SPIKES) {
        if (bottom !== F_IRON) status = 2;
      } else if (tk1 === TK_GLASS) {
        if (bottom === F_IRON) status = 2;
      } else if (tk1 === TK_WATER) {
        if (bottom === F_ICE) nDyn |= dynBit[idx1]!;
        else status = 2;
      } else if (tk1 === TK_ICE_BLOCK) {
        if (bottom === F_FIRE) nDyn |= dynBit[idx1]!;
        else status = 2;
      } else if (tk1 === TK_SWITCH) {
        if (bottom === F_IRON) nCh |= channels[idx1]!;
      } else if (tk1 === TK_BRAZIER) {
        if (bottom === F_FIRE) nCh |= channels[idx1]!;
      } else if (tk1 === TK_GOAL) {
        status = 1;
      }

      if (status === 2) continue;
      if (status === 1) {
        const path: Direction[] = [DIR_BY_IDX[d]!];
        let p = currIdx;
        while (p > 0) {
          path.push(DIR_BY_IDX[qDir[p]!]!);
          p = qParent[p]!;
        }
        path.reverse();
        return { solvable: true, steps: path.length, path, exploredStates: visited.size };
      }

      // 弹簧飞跃判定（落在非光滑冰面的安全格且 bottom === F_SPRING）
      let landedKind = effKind(tx, ty, nCh, nDyn);
      if (landedKind !== TK_ICE && bottom === F_SPRING) {
        const ox = tx + dx;
        const oy = ty + dy;
        const jx = tx + dx * 2;
        const jy = ty + dy * 2;
        const ok = effKind(ox, oy, nCh, nDyn);
        const jk = effKind(jx, jy, nCh, nDyn);
        const blockedOver = ok === TK_WALL || ok === TK_GATE || ok === TK_ICE_BLOCK;
        const blockedDest = jk === TK_WALL || jk === TK_GATE || jk === TK_ICE_BLOCK;

        if (!blockedOver && !blockedDest) {
          tx = jx;
          ty = jy;
          // 弹簧飞跃落点底面恒为 F_SPRING：落到断崖/未升桥/尖刺/未冻水必败，落到终点必胜，其余安全
          if (jk === TK_VOID || jk === TK_BRIDGE || jk === TK_SPIKES || jk === TK_WATER) {
            status = 2;
          } else if (jk === TK_GOAL) {
            status = 1;
          }
          if (status === 2) continue;
          if (status === 1) {
            const path: Direction[] = [DIR_BY_IDX[d]!];
            let p = currIdx;
            while (p > 0) {
              path.push(DIR_BY_IDX[qDir[p]!]!);
              p = qParent[p]!;
            }
            path.reverse();
            return { solvable: true, steps: path.length, path, exploredStates: visited.size };
          }
          landedKind = effKind(tx, ty, nCh, nDyn);
        }
      }

      // 光滑冰面滑行判定
      if (landedKind === TK_ICE) {
        for (let step = 0; step < maxSlide; step++) {
          const nx = tx + dx;
          const ny = ty + dy;
          const nk = effKind(nx, ny, nCh, nDyn);
          if (nk === TK_WALL || nk === TK_GATE || (nk === TK_ICE_BLOCK && bottom !== F_FIRE)) {
            break;
          }
          tx = nx;
          ty = ny;
          if (nk === TK_ICE) continue;

          const nIdx = ty * w + tx;
          if (nk === TK_VOID || nk === TK_BRIDGE) {
            status = 2;
          } else if (nk === TK_SPIKES) {
            if (bottom !== F_IRON) status = 2;
          } else if (nk === TK_GLASS) {
            if (bottom === F_IRON) status = 2;
          } else if (nk === TK_WATER) {
            if (bottom === F_ICE) nDyn |= dynBit[nIdx]!;
            else status = 2;
          } else if (nk === TK_ICE_BLOCK) {
            if (bottom === F_FIRE) nDyn |= dynBit[nIdx]!;
            else status = 2;
          } else if (nk === TK_SWITCH) {
            if (bottom === F_IRON) nCh |= channels[nIdx]!;
          } else if (nk === TK_BRAZIER) {
            if (bottom === F_FIRE) nCh |= channels[nIdx]!;
          } else if (nk === TK_GOAL) {
            status = 1;
          }
          break;
        }
        if (status === 2) continue;
        if (status === 1) {
          const path: Direction[] = [DIR_BY_IDX[d]!];
          let p = currIdx;
          while (p > 0) {
            path.push(DIR_BY_IDX[qDir[p]!]!);
            p = qParent[p]!;
          }
          path.reverse();
          return { solvable: true, steps: path.length, path, exploredStates: visited.size };
        }
      }

      const nextPosIdx = ty * w + tx;
      const key = makeKey(nextPosIdx, nFaces, nCh, nDyn);
      if (!visited.has(key)) {
        visited.add(key);
        if (tail < cap) {
          qPos[tail] = nextPosIdx;
          qFaces[tail] = nFaces;
          qCh[tail] = nCh;
          qDyn[tail] = nDyn;
          qParent[tail] = currIdx;
          qDir[tail] = d;
          tail += 1;
        }
      }
    }
  }

  return {
    solvable: false,
    steps: -1,
    path: [],
    exploredStates: visited.size,
  };
}

export function solveLevel(level: LevelDef, maxStates = 60000): SolveResult {
  return solveFromState(level, createInitialState(level), maxStates);
}
