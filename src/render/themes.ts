import type { ThemeId } from '../core/types';

export interface ThemePalette {
  readonly skyTop: string;
  readonly skyMid: string;
  readonly skyBottom: string;
  readonly sunOrbColor: string;
  readonly fogColor: number;
  readonly floorTop: number;
  readonly floorAlt: number;
  readonly trimColor: number;
  readonly pillarColor: number;
  readonly wallTop: number;
  readonly wallSide: number;
  readonly mountainNear: number;
  readonly mountainFar: number;
  readonly monumentColor: number;
  readonly cloudColor: number;
  readonly moteColor: number;
  readonly sunColor: number;
  readonly rimColor: number;
  readonly ambientColor: number;
  readonly hemiGround: number;
  readonly accent: string;
  readonly accentDark: string;
}

/**
 * 6 套高层次感真实大气色板：
 * 天空保持自然通透的晨昏/晴空色阶，与受阳光照射的浅色洞石浮岛拉开清晰主体反差，
 * 彻底避免“白石融于白雾”的灰蒙感。
 */
export const THEMES: Record<ThemeId, ThemePalette> = {
  dawn: {
    skyTop: '#6b8eb5',
    skyMid: '#d5a897',
    skyBottom: '#f2c5a6',
    sunOrbColor: 'rgba(255, 240, 208, 0.78)',
    fogColor: 0xe7bfa6,
    floorTop: 0xfbf4ea,
    floorAlt: 0xe0ceb6,
    trimColor: 0xd4ad8f,
    pillarColor: 0xb97d65,
    wallTop: 0xefe0cf,
    wallSide: 0x9f644f,
    mountainNear: 0xa46b5c,
    mountainFar: 0x8d7588,
    monumentColor: 0xb78472,
    cloudColor: 0xfff0e2,
    moteColor: 0xffe4a8,
    sunColor: 0xfff3de,
    rimColor: 0xffc7a6,
    ambientColor: 0xffeede,
    hemiGround: 0xb97d66,
    accent: '#d4633c',
    accentDark: '#b34b28',
  },
  oasis: {
    skyTop: '#4c8896',
    skyMid: '#8fc0ba',
    skyBottom: '#d2e6dc',
    sunOrbColor: 'rgba(246, 255, 238, 0.74)',
    fogColor: 0xbad9d2,
    floorTop: 0xf7faf5,
    floorAlt: 0xd5e5da,
    trimColor: 0x9ec0b4,
    pillarColor: 0x558478,
    wallTop: 0xdcebe4,
    wallSide: 0x426e63,
    mountainNear: 0x4b7772,
    mountainFar: 0x6b9799,
    monumentColor: 0x689288,
    cloudColor: 0xf2fcf9,
    moteColor: 0xd2ffe6,
    sunColor: 0xfff8e8,
    rimColor: 0xb6f0dc,
    ambientColor: 0xe9f6f2,
    hemiGround: 0x5a887c,
    accent: '#238c6d',
    accentDark: '#196f55',
  },
  ember: {
    skyTop: '#5b4b6e',
    skyMid: '#b56e67',
    skyBottom: '#e79e7c',
    sunOrbColor: 'rgba(255, 218, 168, 0.8)',
    fogColor: 0xd48e76,
    floorTop: 0xf9ece2,
    floorAlt: 0xdcc0ad,
    trimColor: 0xc98b76,
    pillarColor: 0x9c5545,
    wallTop: 0xe8cab8,
    wallSide: 0x824034,
    mountainNear: 0x7c4444,
    mountainFar: 0x755970,
    monumentColor: 0x9c5d52,
    cloudColor: 0xffe4d0,
    moteColor: 0xffb36b,
    sunColor: 0xffe2c2,
    rimColor: 0xffa882,
    ambientColor: 0xffe6d8,
    hemiGround: 0x985343,
    accent: '#d64c27',
    accentDark: '#b13919',
  },
  glacier: {
    skyTop: '#3e6e9c',
    skyMid: '#7cb1d4',
    skyBottom: '#c9e3f2',
    sunOrbColor: 'rgba(248, 253, 255, 0.84)',
    fogColor: 0xb4d4e8,
    floorTop: 0xf5f9fd,
    floorAlt: 0xd0e2f0,
    trimColor: 0x9abbd6,
    pillarColor: 0x567b9c,
    wallTop: 0xd6e6f4,
    wallSide: 0x416382,
    mountainNear: 0x4c6f8e,
    mountainFar: 0x6f94b4,
    monumentColor: 0x6c8dab,
    cloudColor: 0xf6fbff,
    moteColor: 0xe0f6ff,
    sunColor: 0xf5fbff,
    rimColor: 0xbbe6ff,
    ambientColor: 0xe8f4fc,
    hemiGround: 0x5c7f9e,
    accent: '#1f7cb5',
    accentDark: '#165e8c',
  },
  twilight: {
    skyTop: '#3e3963',
    skyMid: '#7b6899',
    skyBottom: '#c9a9c9',
    sunOrbColor: 'rgba(255, 232, 214, 0.72)',
    fogColor: 0xb397be,
    floorTop: 0xf8f3fb,
    floorAlt: 0xd9cbe8,
    trimColor: 0xb49ec9,
    pillarColor: 0x6d578a,
    wallTop: 0xe1d5ee,
    wallSide: 0x564272,
    mountainNear: 0x584673,
    mountainFar: 0x766491,
    monumentColor: 0x7b6696,
    cloudColor: 0xf6ecff,
    moteColor: 0xffe8b6,
    sunColor: 0xffeee0,
    rimColor: 0xdcbcff,
    ambientColor: 0xf0e7fa,
    hemiGround: 0x6e598c,
    accent: '#764ba6',
    accentDark: '#5b3785',
  },
  celestial: {
    skyTop: '#456a94',
    skyMid: '#8aa8c8',
    skyBottom: '#e5d9c6',
    sunOrbColor: 'rgba(255, 244, 206, 0.88)',
    fogColor: 0xd2d3d9,
    floorTop: 0xfefbf4,
    floorAlt: 0xe1d6c2,
    trimColor: 0xd1b884,
    pillarColor: 0x7d8ba3,
    wallTop: 0xf4ece0,
    wallSide: 0x67758d,
    mountainNear: 0x64758f,
    mountainFar: 0x8496ae,
    monumentColor: 0x8c98ad,
    cloudColor: 0xfffaf0,
    moteColor: 0xffe082,
    sunColor: 0xfff5dc,
    rimColor: 0xffe19c,
    ambientColor: 0xf7f2e6,
    hemiGround: 0x828fa6,
    accent: '#b87e1e',
    accentDark: '#926111',
  },
};

export const CHANNEL_COLORS: Record<number, number> = {
  1: 0xe8a82e, // 暖金（开关1 / 闸门A）
  2: 0x26a4b5, // 青玉（开关2 / 闸门C）
  3: 0xeb5e38, // 烈焰珊瑚（火盆f / 火焰桥F）
  4: 0xd44272, // 绯红（火盆h / 火焰桥H）
};

export const FACE_GLOW_COLORS: Record<string, number> = {
  wood: 0xdfb98a,
  iron: 0x8ca5be,
  spring: 0x3ec986,
  fire: 0xff6e38,
  ice: 0x5bcaf2,
};
