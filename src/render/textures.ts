import * as THREE from 'three';
import type { FaceType } from '../core/types';

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureCrispTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy = 8,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** 生成 90° 旋转对称的细腻写实微颗粒（木孔/石眼/锻锤微坑），零朝向跳变 */
function drawSymmetricMicroGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  seedInit: number,
  count: number,
  lightAlpha: number,
  darkAlpha: number,
): void {
  const half = size / 2;
  const scale = size / 256;
  let seed = seedInit;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const dx = rand() * (half - 10 * scale);
    const dy = rand() * (half - 10 * scale);
    const r = (0.65 + rand() * 1.45) * scale;
    const isLight = rand() > 0.52;
    ctx.fillStyle = isLight ? `rgba(255,252,245,${lightAlpha})` : `rgba(24,16,10,${darkAlpha})`;
    for (const [sx, sy] of [
      [half + dx, half + dy],
      [half - dy, half + dx],
      [half - dx, half - dy],
      [half + dy, half - dx],
    ] as const) {
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * 超清 512×512 PBR 主角六面贴图 + 128×128 锐利浮雕凹凸图（配合硬件最大各向异性过滤，俯视角零糊）：
 * - wood:   高对比胡桃嵌框 + 四向对纹实木细纤维 + 金铜菱形榫印
 * - iron:   深枪灰拉丝锻钢板 + 锐利亮银倒角 + 立体黄铜铆钉 + 高对比钢盾十字徽
 * - spring: 翠绿工业模压胶垫 + 锐利亮白减震同心环 + 四向高对比弹射箭头 + 精钢中轴
 * - fire:   深黑火山玄武岩 + 极高反差炽白金-赤红熔岩裂纹 + 烈焰核心
 * - ice:    深邃钴蓝冰川折面 + 霜白晶边 + 极锐利八角冰晶雪花刻纹
 */
function buildFaceTextures(
  face: FaceType,
  anisotropy: number,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  // 384×384 超采样矢量坐标系（较屏幕实像素仍达 2.5×~3.8× 超采样，清晰度等同 512 而显存直省 44%！）
  const S = 384;
  const BASE = 256;
  const C = BASE / 2;
  const [canvas, ctx] = createCanvas(S);
  ctx.scale(S / BASE, S / BASE);

  const BS = 128;
  const [bCanvas, bCtx] = createCanvas(BS);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, BS, BS);
  bCtx.scale(0.5, 0.5);

  if (face === 'wood') {
    const grad = ctx.createRadialGradient(C, C, 10, C, C, 182);
    grad.addColorStop(0, '#f4d9ab');
    grad.addColorStop(0.62, '#d8aa6e');
    grad.addColorStop(1, '#a9723b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE, BASE);

    // 清晰四象限对纹实木细纤维（真实高级木艺对拼工艺，天然 90° 对称）
    for (let q = 0; q < 4; q++) {
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate((q * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(C, -C);
      ctx.lineTo(C, C);
      ctx.closePath();
      ctx.clip();

      for (let i = -C; i <= C; i += 3.2) {
        const wave = Math.sin(i * 0.16) * 3.2;
        ctx.strokeStyle =
          Math.abs(i % 6.4) < 3.2 ? 'rgba(98, 56, 22, 0.3)' : 'rgba(138, 86, 38, 0.16)';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.quadraticCurveTo(C * 0.5, i + wave, C, i - wave * 0.6);
        ctx.stroke();

        bCtx.save();
        bCtx.translate(C, C);
        bCtx.rotate((q * Math.PI) / 2);
        bCtx.strokeStyle = 'rgba(72,72,72,0.55)';
        bCtx.lineWidth = 1.4;
        bCtx.beginPath();
        bCtx.moveTo(0, i);
        bCtx.lineTo(C, i);
        bCtx.stroke();
        bCtx.restore();
      }
      ctx.restore();
    }

    drawSymmetricMicroGrain(ctx, BASE, 101, 130, 0.05, 0.075);

    // 深胡桃木嵌边榫框 + 内亮边高光（大幅提升与棋盘石砖的边界锐度）
    ctx.strokeStyle = '#5c3314';
    ctx.lineWidth = 12;
    drawRoundedRect(ctx, 8, 8, BASE - 16, BASE - 16, 16);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 236, 198, 0.72)';
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, 22, 22, BASE - 44, BASE - 44, 11);
    ctx.stroke();

    bCtx.strokeStyle = '#242424';
    bCtx.lineWidth = 12;
    drawRoundedRect(bCtx, 10, 10, BASE - 20, BASE - 20, 16);
    bCtx.stroke();

    // 清晰中央木雕菱徽 + 金铜内点
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(116, 66, 24, 0.28)';
    drawRoundedRect(ctx, -38, -38, 76, 76, 10);
    ctx.fill();
    ctx.strokeStyle = '#6c3e18';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 232, 186, 0.68)';
    ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, -26, -26, 52, 52, 6);
    ctx.stroke();

    ctx.fillStyle = '#73421a';
    drawRoundedRect(ctx, -11, -11, 22, 22, 4);
    ctx.fill();
    ctx.restore();

    bCtx.save();
    bCtx.translate(C, C);
    bCtx.rotate(Math.PI / 4);
    bCtx.strokeStyle = '#d8d8d8';
    bCtx.lineWidth = 7;
    drawRoundedRect(bCtx, -36, -36, 72, 72, 10);
    bCtx.stroke();
    bCtx.restore();
  } else if (face === 'iron') {
    const grad = ctx.createRadialGradient(C, C, 8, C, C, 184);
    grad.addColorStop(0, '#6e7f90');
    grad.addColorStop(0.54, '#43505e');
    grad.addColorStop(1, '#202831');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE, BASE);

    // 锐利径向拉丝钢纹
    ctx.save();
    ctx.translate(C, C);
    for (let r = 16; r < 174; r += 2.4) {
      ctx.strokeStyle =
        r % 4.8 < 2.4 ? 'rgba(232, 244, 255, 0.11)' : 'rgba(10, 14, 20, 0.18)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    drawSymmetricMicroGrain(ctx, BASE, 202, 170, 0.06, 0.09);
    drawSymmetricMicroGrain(bCtx, BASE, 202, 130, 0.22, 0.26);

    // 重装甲暗边 + 亮钢内倒角
    ctx.strokeStyle = '#12181f';
    ctx.lineWidth = 12;
    drawRoundedRect(ctx, 8, 8, BASE - 16, BASE - 16, 15);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 238, 252, 0.65)';
    ctx.lineWidth = 3.2;
    drawRoundedRect(ctx, 22, 22, BASE - 44, BASE - 44, 10);
    ctx.stroke();

    bCtx.strokeStyle = '#e8e8e8';
    bCtx.lineWidth = 7;
    drawRoundedRect(bCtx, 22, 22, BASE - 44, BASE - 44, 10);
    bCtx.stroke();

    // 四角立体黄铜铆钉（高光对比更强）
    const rOff = 44;
    const rivets: readonly (readonly [number, number])[] = [
      [rOff, rOff],
      [BASE - rOff, rOff],
      [rOff, BASE - rOff],
      [BASE - rOff, BASE - rOff],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = 'rgba(8, 12, 16, 0.85)';
      ctx.beginPath();
      ctx.arc(rx + 1.8, ry + 1.8, 14.5, 0, Math.PI * 2);
      ctx.fill();

      const rg = ctx.createRadialGradient(rx - 3.5, ry - 3.5, 1.5, rx, ry, 11.5);
      rg.addColorStop(0, '#fff7dc');
      rg.addColorStop(0.45, '#deb466');
      rg.addColorStop(1, '#5d3e14');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, 11, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 12, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 高反差压铸八角铁盾 + 亮银重铁十字
    ctx.save();
    ctx.translate(C, C);
    ctx.fillStyle = '#1b232c';
    ctx.strokeStyle = '#dce8f5';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const r = 56;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(26, 0);
    ctx.moveTo(0, -26);
    ctx.lineTo(0, 26);
    ctx.stroke();
    ctx.restore();

    bCtx.save();
    bCtx.translate(C, C);
    bCtx.strokeStyle = '#ffffff';
    bCtx.lineWidth = 10;
    bCtx.beginPath();
    bCtx.arc(0, 0, 52, 0, Math.PI * 2);
    bCtx.stroke();
    bCtx.restore();
  } else if (face === 'spring') {
    const grad = ctx.createRadialGradient(C, C, 8, C, C, 182);
    grad.addColorStop(0, '#5ae09e');
    grad.addColorStop(0.58, '#299d66');
    grad.addColorStop(1, '#125a39');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE, BASE);
    drawSymmetricMicroGrain(ctx, BASE, 303, 160, 0.045, 0.07);
    drawSymmetricMicroGrain(bCtx, BASE, 303, 150, 0.18, 0.22);

    ctx.strokeStyle = '#0c3f27';
    ctx.lineWidth = 12;
    drawRoundedRect(ctx, 8, 8, BASE - 16, BASE - 16, 18);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(205, 255, 228, 0.58)';
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, 21, 21, BASE - 42, BASE - 42, 13);
    ctx.stroke();

    // 极清晰立体模压弹簧同心环（暗沟 + 极亮白绿顶棱）
    for (const [radius, lw, bCol] of [
      [83, 8.5, '#d0d0d0'],
      [57, 9.5, '#ebebeb'],
      [31, 8, '#ffffff'],
    ] as const) {
      ctx.strokeStyle = 'rgba(8, 48, 28, 0.72)';
      ctx.lineWidth = lw + 5;
      ctx.beginPath();
      ctx.arc(C, C, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#e8fff3';
      ctx.lineWidth = lw - 1.5;
      ctx.beginPath();
      ctx.arc(C, C, radius, 0, Math.PI * 2);
      ctx.stroke();

      bCtx.strokeStyle = bCol;
      bCtx.lineWidth = lw + 1;
      bCtx.beginPath();
      bCtx.arc(C, C, radius, 0, Math.PI * 2);
      bCtx.stroke();
    }

    // 四向高对比白色弹射箭头 + 精钢中轴
    ctx.save();
    ctx.translate(C, C);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.strokeStyle = 'rgba(8, 45, 26, 0.72)';
      ctx.lineWidth = 11.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, -73);
      ctx.lineTo(0, -94);
      ctx.lineTo(18, -73);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.restore();
    }

    const hub = ctx.createRadialGradient(-4, -4, 2, 0, 0, 15);
    hub.addColorStop(0, '#ffffff');
    hub.addColorStop(0.55, '#c8e8d8');
    hub.addColorStop(1, '#366850');
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0e452a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  } else if (face === 'fire') {
    // 深色火山玄武岩基底，让高反差炽白-橙红熔岩裂纹极度锐利！
    const grad = ctx.createRadialGradient(C, C, 10, C, C, 184);
    grad.addColorStop(0, '#5a1e12');
    grad.addColorStop(0.52, '#351410');
    grad.addColorStop(1, '#1a0a09');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE, BASE);
    drawSymmetricMicroGrain(ctx, BASE, 404, 190, 0.05, 0.14);
    drawSymmetricMicroGrain(bCtx, BASE, 404, 170, 0.28, 0.34);

    // 灼热岩浆外框
    ctx.strokeStyle = '#e04a1e';
    ctx.lineWidth = 11;
    drawRoundedRect(ctx, 8, 8, BASE - 16, BASE - 16, 16);
    ctx.stroke();

    ctx.strokeStyle = '#ffb85c';
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, 18, 18, BASE - 36, BASE - 36, 12);
    ctx.stroke();

    // 8 向锐利折线熔岩裂纹 + 太阳炽焰核心（严格 90° 对称）
    ctx.save();
    ctx.translate(C, C);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      const len = i % 2 === 0 ? 98 : 74;

      // 外层赤红热晕
      ctx.strokeStyle = 'rgba(248, 78, 22, 0.8)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len);
      ctx.stroke();

      // 中层金橙岩浆
      ctx.strokeStyle = '#ff9a2e';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len * 0.94);
      ctx.stroke();

      // 极锐利白黄炽芯
      ctx.strokeStyle = '#fff9c4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len * 0.86);
      ctx.stroke();

      bCtx.save();
      bCtx.translate(C, C);
      bCtx.rotate((i * Math.PI) / 4);
      bCtx.strokeStyle = '#141414';
      bCtx.lineWidth = 9;
      bCtx.beginPath();
      bCtx.moveTo(0, 0);
      bCtx.lineTo(0, -len);
      bCtx.stroke();
      bCtx.restore();

      ctx.restore();
    }

    const core = ctx.createRadialGradient(0, 0, 3, 0, 0, 44);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.32, '#ffe078');
    core.addColorStop(0.68, '#f04e1a');
    core.addColorStop(1, 'rgba(180, 36, 12, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // ice 深邃冰川蓝晶 + 极锐利折面多边形 + 霜白雪花刻纹
    const grad = ctx.createRadialGradient(C, C, 8, C, C, 184);
    grad.addColorStop(0, '#c8f2ff');
    grad.addColorStop(0.46, '#48a9da');
    grad.addColorStop(1, '#175482');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE, BASE);

    // 清晰冰晶折射多面体切面
    ctx.save();
    ctx.translate(C, C);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(46, -98);
      ctx.lineTo(98, -36);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(10, 46, 82, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(98, -36);
      ctx.lineTo(84, 54);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    drawSymmetricMicroGrain(ctx, BASE, 505, 110, 0.08, 0.05);

    // 深蓝外框 + 亮霜双层晶框
    ctx.strokeStyle = '#0e426b';
    ctx.lineWidth = 10;
    drawRoundedRect(ctx, 7, 7, BASE - 14, BASE - 14, 16);
    ctx.stroke();

    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 4.5;
    drawRoundedRect(ctx, 17, 17, BASE - 34, BASE - 34, 12);
    ctx.stroke();

    // 极锐利 8 芒立体冰晶雪花（深蓝底描边 + 纯白高光芯）
    ctx.save();
    ctx.translate(C, C);
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      const len = i % 2 === 0 ? 82 : 60;
      const bY = -len * 0.62;

      ctx.strokeStyle = 'rgba(10, 56, 94, 0.62)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len);
      ctx.moveTo(-14, bY + 13);
      ctx.lineTo(0, bY);
      ctx.lineTo(14, bY + 13);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-14, bY + 13);
      ctx.lineTo(0, bY);
      ctx.lineTo(14, bY + 13);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#0e4b78';
    drawRoundedRect(ctx, -20, -20, 40, 40, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, -14, -14, 28, 28, 4);
    ctx.fill();
    ctx.restore();

    bCtx.save();
    bCtx.translate(C, C);
    bCtx.strokeStyle = '#ffffff';
    bCtx.lineWidth = 8;
    for (let i = 0; i < 8; i++) {
      bCtx.save();
      bCtx.rotate((i * Math.PI) / 4);
      bCtx.beginPath();
      bCtx.moveTo(0, 0);
      bCtx.lineTo(0, -80);
      bCtx.stroke();
      bCtx.restore();
    }
    bCtx.restore();
  }

  return {
    map: configureCrispTexture(canvas, true, anisotropy),
    bumpMap: configureCrispTexture(bCanvas, false, anisotropy),
  };
}

export interface FaceMaterialBank {
  readonly materials: Record<FaceType, THREE.MeshStandardMaterial>;
  setAnisotropy(anisotropy: number): void;
  dispose(): void;
}

export function createFaceMaterialBank(anisotropy = 8): FaceMaterialBank {
  const textures: THREE.CanvasTexture[] = [];
  const make = (
    face: FaceType,
    opts: Partial<THREE.MeshStandardMaterialParameters>,
  ): THREE.MeshStandardMaterial => {
    const { map, bumpMap } = buildFaceTextures(face, anisotropy);
    textures.push(map, bumpMap);
    return new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      envMapIntensity: 1.0,
      ...opts,
    });
  };

  const materials: Record<FaceType, THREE.MeshStandardMaterial> = {
    wood: make('wood', { roughness: 0.54, metalness: 0.04, bumpScale: 0.024, envMapIntensity: 0.6 }),
    iron: make('iron', { roughness: 0.24, metalness: 0.86, bumpScale: 0.032, envMapIntensity: 1.4 }),
    spring: make('spring', { roughness: 0.38, metalness: 0.12, bumpScale: 0.028, envMapIntensity: 0.88 }),
    fire: make('fire', {
      roughness: 0.44,
      metalness: 0.18,
      bumpScale: 0.034,
      emissive: new THREE.Color(0xa62c08),
      emissiveIntensity: 0.62,
      envMapIntensity: 0.72,
    }),
    ice: make('ice', {
      roughness: 0.08,
      metalness: 0.18,
      bumpScale: 0.028,
      emissive: new THREE.Color(0x124d78),
      emissiveIntensity: 0.26,
      envMapIntensity: 1.5,
    }),
  };

  return {
    materials,
    setAnisotropy(val: number) {
      for (const t of textures) {
        t.anisotropy = val;
        t.needsUpdate = true;
      }
    },
    dispose() {
      for (const m of Object.values(materials)) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

/** 高清 256×256 雕琢洞石地砖纹理（锐利石缝倒角 + 细孔浮雕 + 精致内框暗线，相邻格一清二楚） */
export function createStoneTileTextures(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 256;
  const [canvas, ctx] = createCanvas(S);
  const [bCanvas, bCtx] = createCanvas(S);

  // 温润微暖石砖底面 + 轻微中央提亮边缘压暗（自然倒角感）
  const bg = ctx.createRadialGradient(S / 2, S / 2, 16, S / 2, S / 2, S * 0.72);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.75, '#f5f1eb');
  bg.addColorStop(1, '#ddd4c8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, S, S);

  // 细腻沉积岩层理微斑
  let seed = 707;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 30; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rx = 18 + rand() * 38;
    const ry = 8 + rand() * 18;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(154, 134, 114, 0.08)' : 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  drawSymmetricMicroGrain(ctx, S, 709, 140, 0.045, 0.065);
  drawSymmetricMicroGrain(bCtx, S, 709, 140, 0.18, 0.24);

  // 清晰石缝暗边（让每一块石砖独立成型，绝不糊成一片）
  ctx.strokeStyle = 'rgba(72, 58, 46, 0.36)';
  ctx.lineWidth = 7;
  drawRoundedRect(ctx, 3.5, 3.5, S - 7, S - 7, 14);
  ctx.stroke();

  // 倒角内亮棱高光线
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 11, 11, S - 22, S - 22, 11);
  ctx.stroke();

  // 雕石浅刻细内框 + 四角微小石刻点
  ctx.strokeStyle = 'rgba(104, 86, 70, 0.24)';
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, 24, 24, S - 48, S - 48, 8);
  ctx.stroke();

  ctx.fillStyle = 'rgba(104, 86, 70, 0.26)';
  for (const [px, py] of [
    [35, 35],
    [S - 35, 35],
    [35, S - 35],
    [S - 35, S - 35],
  ] as const) {
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 凹凸图：外圈深槽 + 内棱隆起
  bCtx.strokeStyle = '#202020';
  bCtx.lineWidth = 10;
  drawRoundedRect(bCtx, 5, 5, S - 10, S - 10, 14);
  bCtx.stroke();

  bCtx.strokeStyle = '#c8c8c8';
  bCtx.lineWidth = 4;
  drawRoundedRect(bCtx, 13, 13, S - 26, S - 26, 11);
  bCtx.stroke();

  bCtx.strokeStyle = '#525252';
  bCtx.lineWidth = 3;
  drawRoundedRect(bCtx, 24, 24, S - 48, S - 48, 8);
  bCtx.stroke();

  return {
    map: configureCrispTexture(canvas, true, anisotropy),
    bumpMap: configureCrispTexture(bCanvas, false, anisotropy),
  };
}

/** 高清 256×256 易碎钢化玻璃纹理（深青边框 + 极锐利星形应力裂纹 + 斜向镜面反光，一眼识别“易碎禁重铁”） */
export function createGlassTexture(anisotropy = 8): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = createCanvas(S);
  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, 'rgba(218, 248, 255, 0.88)');
  grad.addColorStop(0.45, 'rgba(136, 212, 232, 0.56)');
  grad.addColorStop(1, 'rgba(182, 236, 248, 0.84)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // 锐利斜向玻璃反光光带
  ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
  for (const [a, b] of [
    [18, 66],
    [102, 124],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(b, 0);
    ctx.lineTo(0, b);
    ctx.lineTo(0, a);
    ctx.closePath();
    ctx.fill();
  }

  // 深青钢化金属镶边 + 内高光框
  ctx.strokeStyle = 'rgba(34, 102, 124, 0.96)';
  ctx.lineWidth = 11;
  drawRoundedRect(ctx, 6, 6, S - 12, S - 12, 12);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 252, 255, 0.92)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 16, 16, S - 32, S - 32, 8);
  ctx.stroke();

  // 双层高清应力裂纹（深青阴影 + 纯白折射锋线）
  const drawCracks = () => {
    ctx.beginPath();
    ctx.moveTo(42, 46);
    ctx.lineTo(116, 122);
    ctx.lineTo(210, 92);
    ctx.moveTo(116, 122);
    ctx.lineTo(86, 212);
    ctx.moveTo(116, 122);
    ctx.lineTo(188, 200);
    ctx.moveTo(116, 122);
    ctx.lineTo(148, 44);
    ctx.moveTo(76, 82);
    ctx.lineTo(44, 146);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20, 78, 100, 0.72)';
  ctx.lineWidth = 7;
  drawCracks();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.99)';
  ctx.lineWidth = 3.4;
  drawCracks();

  return configureCrispTexture(canvas, true, anisotropy);
}

/** 高清 256×256 光滑滑冰道纹理（亮冰镜面 + 霜白积雪边 + 高辨识双斜向溜冰划痕，与玻璃和水池彻底区分） */
export function createIceFloorTexture(anisotropy = 8): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = createCanvas(S);
  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#e8fbff');
  grad.addColorStop(0.5, '#8fdcf8');
  grad.addColorStop(1, '#58b4e3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // 锐利宽窄冰面镜面高光带
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  for (const [a, b] of [
    [22, 68],
    [116, 152],
    [192, 210],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(b, 0);
    ctx.lineTo(0, b);
    ctx.lineTo(0, a);
    ctx.closePath();
    ctx.fill();
  }

  // 冰刀细腻划痕（清晰传达“打滑直溜”的触感语义）
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const [x1, y1, x2, y2] of [
    [48, 86, 178, 52],
    [68, 178, 212, 136],
    [42, 206, 142, 184],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // 霜白厚冰外框 + 深青蓝边缘界线
  ctx.strokeStyle = '#3388b8';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, 4, 4, S - 8, S - 8, 14);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 7;
  drawRoundedRect(ctx, 13, 13, S - 26, S - 26, 11);
  ctx.stroke();

  // 中央低调冰凌菱星标记
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.strokeStyle = 'rgba(32, 118, 166, 0.36)';
  ctx.lineWidth = 3.2;
  ctx.rotate(Math.PI / 4);
  drawRoundedRect(ctx, -22, -22, 44, 44, 6);
  ctx.stroke();
  ctx.restore();

  return configureCrispTexture(canvas, true, anisotropy);
}

/** 高清 256×256 冻结冰桥纹理（深冰蓝边框 + 清晰 6 芒霜花，明显区别于液态深水） */
export function createFrozenBridgeTexture(anisotropy = 8): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = createCanvas(S);
  const grad = ctx.createRadialGradient(S / 2, S / 2, 12, S / 2, S / 2, 176);
  grad.addColorStop(0, '#ecfbff');
  grad.addColorStop(0.65, '#a8e0f6');
  grad.addColorStop(1, '#68b6dc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = '#2d76a6';
  ctx.lineWidth = 10;
  drawRoundedRect(ctx, 6, 6, S - 12, S - 12, 14);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 17, 17, S - 34, S - 34, 10);
  ctx.stroke();

  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.strokeStyle = 'rgba(32, 102, 148, 0.45)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -78);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -78);
    ctx.moveTo(-14, -46);
    ctx.lineTo(0, -60);
    ctx.lineTo(14, -46);
    ctx.stroke();
  }
  ctx.restore();

  return configureCrispTexture(canvas, true, anisotropy);
}

/** 高清 256×256 深邃水池焦散波纹纹理（钴蓝深水 + 明亮焦散光网 + 池壁暗影，与滑冰/玻璃截然不同） */
export function createWaterPoolTexture(anisotropy = 8): THREE.CanvasTexture {
  const S = 256;
  const C = S / 2;
  const [canvas, ctx] = createCanvas(S);

  // 深水池径向水深渐变（中央透亮青蓝，四周贴池壁呈深海蓝暗影）
  const grad = ctx.createRadialGradient(C, C, 14, C, C, 158);
  grad.addColorStop(0, '#3ab0dc');
  grad.addColorStop(0.6, '#1f7fb0');
  grad.addColorStop(1, '#0d4a72');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // 水底清晰焦散光网波纹
  ctx.strokeStyle = 'rgba(182, 244, 255, 0.45)';
  ctx.lineWidth = 3.2;
  for (const [cx, cy, r] of [
    [C, C, 38],
    [C, C, 74],
    [C - 48, C - 44, 34],
    [C + 50, C - 38, 30],
    [C - 42, C + 48, 32],
    [C + 46, C + 46, 36],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 池岸浅白浪沫微线
  ctx.strokeStyle = 'rgba(218, 250, 255, 0.52)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 14, 14, S - 28, S - 28, 12);
  ctx.stroke();

  return configureCrispTexture(canvas, true, anisotropy);
}

/** 高清 256×256 精工尖刺钢板纹理（深枪灰钢板 + 警示四角金橙括框 + 9 孔下沉刺座） */
export function createSpikePlateTexture(anisotropy = 8): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = createCanvas(S);

  const grad = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, 180);
  grad.addColorStop(0, '#3a444f');
  grad.addColorStop(1, '#1e242c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // 外缘钢框
  ctx.strokeStyle = '#101419';
  ctx.lineWidth = 10;
  drawRoundedRect(ctx, 5, 5, S - 10, S - 10, 10);
  ctx.stroke();

  // 四角高辨识度暖金警示括角（一眼识别“危险尖刺机关”）
  ctx.strokeStyle = '#e8963e';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  const m = 18;
  const arm = 30;
  const corners: readonly (readonly [number, number, number, number])[] = [
    [m, m, 1, 1],
    [S - m, m, -1, 1],
    [m, S - m, 1, -1],
    [S - m, S - m, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + dx * arm, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * arm);
    ctx.stroke();
  }

  // 3×3 下沉钢孔刺座
  for (const gx of [-0.285, 0, 0.285]) {
    for (const gy of [-0.285, 0, 0.285]) {
      const px = S / 2 + gx * S;
      const py = S / 2 + gy * S;
      ctx.fillStyle = '#0f1318';
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 198, 214, 0.48)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  return configureCrispTexture(canvas, true, anisotropy);
}

/** 写实柔羽云雾贴图（128×128 透明柔光云团，用于山谷云海与远景雾带） */
export function createCloudMistTexture(): THREE.CanvasTexture {
  const S = 128;
  const [canvas, ctx] = createCanvas(S);
  ctx.clearRect(0, 0, S, S);

  const puffs: readonly [number, number, number, number][] = [
    [64, 68, 42, 0.42],
    [40, 70, 32, 0.36],
    [88, 70, 34, 0.36],
    [54, 54, 28, 0.32],
    [76, 56, 26, 0.3],
  ];
  for (const [x, y, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(255, 255, 255, ${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}
