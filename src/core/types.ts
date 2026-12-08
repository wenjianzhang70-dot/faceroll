export type FaceType = 'wood' | 'iron' | 'spring' | 'fire' | 'ice';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type GameMode = 'campaign' | 'endless';

export interface GridPos {
  readonly x: number;
  readonly y: number;
}

/**
 * 与 Three.js 右手世界坐标严格一一对应：
 * - top:    +Y (顶面)
 * - bottom: -Y (底面，与地形直接发生克制交互)
 * - east:   +X (右面，向右翻滚后变为底面)
 * - west:   -X (左面，向左翻滚后变为底面)
 * - south:  +Z (朝向玩家的正面，向下翻滚后变为底面)
 * - north:  -Z (远离玩家的背面，向上翻滚后变为底面)
 */
export interface CubeFaces {
  readonly top: FaceType;
  readonly bottom: FaceType;
  readonly north: FaceType;
  readonly south: FaceType;
  readonly east: FaceType;
  readonly west: FaceType;
}

export type TileKind =
  | 'void'
  | 'floor'
  | 'wall'
  | 'goal'
  | 'spikes'
  | 'glass'
  | 'ice'
  | 'water'
  | 'ice_block'
  | 'switch'
  | 'gate'
  | 'brazier'
  | 'bridge';

export interface TileDef {
  readonly kind: TileKind;
  readonly channel?: number;
}

export type ThemeId = 'dawn' | 'oasis' | 'ember' | 'glacier' | 'twilight' | 'celestial';

export interface LevelDef {
  readonly id: number;
  readonly chapter: string;
  readonly name: string;
  readonly subtitle: string;
  readonly hintText: string;
  readonly width: number;
  readonly height: number;
  readonly start: GridPos;
  readonly initialFaces: CubeFaces;
  readonly tiles: readonly (readonly TileDef[])[];
  readonly parSteps: number;
  readonly twoStarSteps: number;
  readonly theme: ThemeId;
  readonly isEndless?: boolean;
  readonly endlessFloor?: number;
  readonly endlessSeed?: number;
}

export interface WorldState {
  readonly pos: GridPos;
  readonly faces: CubeFaces;
  readonly steps: number;
  readonly activatedChannels: readonly number[];
  readonly frozenWaterKeys: readonly string[];
  readonly meltedBlockKeys: readonly string[];
  readonly won: boolean;
}

export type FailReason = 'void' | 'spikes' | 'glass' | 'water';
export type BlockReason = 'wall' | 'gate' | 'ice_block' | 'bounds';

export type MoveSegment =
  | {
      readonly type: 'roll';
      readonly from: GridPos;
      readonly to: GridPos;
      readonly dir: Direction;
      readonly facesAfter: CubeFaces;
    }
  | {
      readonly type: 'slide';
      readonly from: GridPos;
      readonly to: GridPos;
      readonly dir: Direction;
      readonly faces: CubeFaces;
      readonly stoppedByWall: boolean;
    }
  | {
      readonly type: 'spring_leap';
      readonly from: GridPos;
      readonly over: GridPos;
      readonly to: GridPos;
      readonly dir: Direction;
      readonly faces: CubeFaces;
      readonly bonked: boolean;
    };

export type WorldEffect =
  | { readonly type: 'melt_ice_block'; readonly pos: GridPos }
  | { readonly type: 'freeze_water'; readonly pos: GridPos }
  | { readonly type: 'activate_switch'; readonly pos: GridPos; readonly channel: number }
  | { readonly type: 'ignite_brazier'; readonly pos: GridPos; readonly channel: number };

export interface StepResult {
  readonly outcome: 'moved' | 'won' | 'blocked' | 'failed';
  readonly nextState: WorldState;
  readonly segments: readonly MoveSegment[];
  readonly effects: readonly WorldEffect[];
  readonly blockReason?: BlockReason;
  readonly failReason?: FailReason;
  readonly failPos?: GridPos;
  readonly failFaces?: CubeFaces;
  readonly message?: string;
}

export interface FaceMeta {
  readonly id: FaceType;
  readonly label: string;
  readonly shortLabel: string;
  readonly desc: string;
  readonly accentHex: string;
}

export const FACE_META: Record<FaceType, FaceMeta> = {
  wood: {
    id: 'wood',
    label: '轻木面',
    shortLabel: '木',
    desc: '轻盈平稳，可安全通过脆弱玻璃',
    accentHex: '#d9b589',
  },
  iron: {
    id: 'iron',
    label: '重铁面',
    shortLabel: '铁',
    desc: '免疫尖刺、压下重压开关，但会压碎脆弱玻璃',
    accentHex: '#637381',
  },
  spring: {
    id: 'spring',
    label: '弹簧面',
    shortLabel: '弹',
    desc: '落地安全格时沿滚向飞跃 2 格，跨越断崖与障碍',
    accentHex: '#52b788',
  },
  fire: {
    id: 'fire',
    label: '烈焰面',
    shortLabel: '火',
    desc: '融化冰封障碍、点燃火盆升起火焰桥',
    accentHex: '#e76f51',
  },
  ice: {
    id: 'ice',
    label: '寒冰面',
    shortLabel: '冰',
    desc: '踏入水面瞬间冻结成坚实冰桥',
    accentHex: '#56b4d3',
  },
};

export interface LevelProgress {
  readonly bestSteps: number;
  readonly stars: 1 | 2 | 3;
}

export interface EndlessProgress {
  readonly currentFloor: number;
  readonly bestFloor: number;
  readonly totalCleared: number;
  readonly totalStars: number;
}

export type SaveData = Record<number, LevelProgress>;

export type Locale = 'zh' | 'en';

export interface GameSettings {
  readonly bgmEnabled: boolean;
  readonly sfxEnabled: boolean;
  readonly bgmVolume: number;
  readonly sfxVolume: number;
  readonly hapticsEnabled: boolean;
  readonly highDpi: boolean;
  readonly hasSeenOnboarding: boolean;
  readonly locale?: Locale;
}

export interface CareerStats {
  readonly totalMoves: number;
  readonly totalClears: number;
}

export interface DailyQuota {
  readonly dateKey: string;
  readonly freeHintsLeft: number;
  readonly freeRerollsLeft: number;
}

export interface AchievementItem {
  readonly id: string;
  readonly title: string;
  readonly desc: string;
  readonly unlocked: boolean;
  readonly progressText: string;
  readonly progressRatio: number;
}

export type AppScreen = 'title' | 'playing';
export type MusicSceneState = 'title' | 'playing';
