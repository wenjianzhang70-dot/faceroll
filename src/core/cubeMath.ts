import type { CubeFaces, Direction, FaceType, GridPos } from './types';

export const ALL_DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

export const DIR_DELTA: Record<Direction, GridPos> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * 严格遵循 Three.js 右手坐标系的 90° 刚体翻滚置换：
 * - right (+X): 绕 Z 轴转 -90°，east 落到底面
 * - left  (-X): 绕 Z 轴转 +90°，west 落到底面
 * - down  (+Z): 绕 X 轴转 +90°，south 落到底面
 * - up    (-Z): 绕 X 轴转 -90°，north 落到底面
 */
export function rollFaces(faces: CubeFaces, dir: Direction): CubeFaces {
  switch (dir) {
    case 'right':
      return {
        top: faces.west,
        bottom: faces.east,
        east: faces.top,
        west: faces.bottom,
        north: faces.north,
        south: faces.south,
      };
    case 'left':
      return {
        top: faces.east,
        bottom: faces.west,
        west: faces.top,
        east: faces.bottom,
        north: faces.north,
        south: faces.south,
      };
    case 'down':
      return {
        top: faces.north,
        bottom: faces.south,
        south: faces.top,
        north: faces.bottom,
        east: faces.east,
        west: faces.west,
      };
    case 'up':
      return {
        top: faces.south,
        bottom: faces.north,
        north: faces.top,
        south: faces.bottom,
        east: faces.east,
        west: faces.west,
      };
  }
}

/** 预测朝某方向翻滚一格后的底面属性（直接等于该方向的侧面） */
export function predictNextBottom(faces: CubeFaces, dir: Direction): FaceType {
  switch (dir) {
    case 'up':
      return faces.north;
    case 'down':
      return faces.south;
    case 'left':
      return faces.west;
    case 'right':
      return faces.east;
  }
}

/** 将 CubeFaces 编码为紧凑字符串键（用于 BFS 去重与单元测试对比） */
export function facesKey(faces: CubeFaces): string {
  return `${faces.top[0]}${faces.bottom[0]}${faces.north[0]}${faces.south[0]}${faces.east[0]}${faces.west[0]}`;
}

/** Three.js BoxGeometry 材质数组标准顺序：[+X, -X, +Y, -Y, +Z, -Z] */
export function toThreeBoxOrder(
  faces: CubeFaces,
): readonly [FaceType, FaceType, FaceType, FaceType, FaceType, FaceType] {
  return [faces.east, faces.west, faces.top, faces.bottom, faces.south, faces.north];
}

export function posKey(pos: GridPos): string {
  return `${pos.x},${pos.y}`;
}

export function addPos(pos: GridPos, dir: Direction, scale = 1): GridPos {
  const d = DIR_DELTA[dir];
  return { x: pos.x + d.x * scale, y: pos.y + d.y * scale };
}
