import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DIR_DELTA } from '../core/cubeMath';
import type { CubeFaces, Direction, FaceType, FailReason, GridPos, MoveSegment } from '../core/types';
import type { FaceMaterialBank } from './textures';
import { FACE_GLOW_COLORS } from './themes';

export interface CubeAnimCallbacks {
  onSegmentComplete?: (seg: MoveSegment) => void;
  onFailImpact?: (reason: FailReason, pos: GridPos) => void;
}

type FaceSlot = 'east' | 'west' | 'top' | 'bottom' | 'south' | 'north';

/**
 * 写实倒角积木正方体主角渲染器：
 * - 温润缎面陶瓷-原木倒角本体（低面数高效分段 2）配合 PMREM 天空反射
 * - 六面凹嵌写实 PBR 浮雕材质嵌片，严格零四元数漂移
 * - 贴地接触软阴影 + 底面属性微光环 + 局部氛围点光
 */
export class CubeRenderer {
  readonly root = new THREE.Group();
  private pivot = new THREE.Group();
  private cubeAssembly = new THREE.Group();
  private bodyMesh: THREE.Mesh;
  private plaques: Record<FaceSlot, THREE.Mesh>;
  private materialBank: FaceMaterialBank;
  private shadowDisc: THREE.Mesh;
  private auraRing: THREE.Mesh;
  private faceLight: THREE.PointLight;

  private isAnimating = false;
  private isVictoryFloating = false;
  private currentPos: GridPos = { x: 0, y: 0 };
  private currentFaces: CubeFaces = {
    top: 'wood',
    bottom: 'wood',
    north: 'wood',
    south: 'wood',
    east: 'wood',
    west: 'wood',
  };

  private squashTimer = 0;

  constructor(materialBank: FaceMaterialBank) {
    this.materialBank = materialBank;

    // 2 段锐利倒角（凸显方块硬朗工业雕琢感与极低顶点数）
    const bodyGeo = new RoundedBoxGeometry(0.92, 0.92, 0.92, 2, 0.062);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf6ede0,
      roughness: 0.34,
      metalness: 0.08,
      envMapIntensity: 0.95,
    });
    this.bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.cubeAssembly.add(this.bodyMesh);

    const plaqueGeo = new THREE.PlaneGeometry(0.815, 0.815);
    const offset = 0.463;
    const makePlaque = (
      px: number,
      py: number,
      pz: number,
      rx: number,
      ry: number,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(plaqueGeo, this.materialBank.materials.wood);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, 0);
      m.receiveShadow = true;
      this.cubeAssembly.add(m);
      return m;
    };

    this.plaques = {
      east: makePlaque(offset, 0, 0, 0, Math.PI / 2),
      west: makePlaque(-offset, 0, 0, 0, -Math.PI / 2),
      top: makePlaque(0, offset, 0, -Math.PI / 2, 0),
      bottom: makePlaque(0, -offset, 0, Math.PI / 2, 0),
      south: makePlaque(0, 0, offset, 0, 0),
      north: makePlaque(0, 0, -offset, 0, Math.PI),
    };

    this.faceLight = new THREE.PointLight(0xff9966, 0, 3.2, 2);
    this.faceLight.position.set(0, 0.25, 0);
    this.cubeAssembly.add(this.faceLight);

    this.pivot.add(this.cubeAssembly);
    this.root.add(this.pivot);

    const shadowGeo = new THREE.CircleGeometry(0.47, 20);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x302118,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.014;
    this.root.add(this.shadowDisc);

    const auraGeo = new THREE.RingGeometry(0.41, 0.49, 24);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xead2b2,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.auraRing = new THREE.Mesh(auraGeo, auraMat);
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.02;
    this.root.add(this.auraRing);
  }

  get busy(): boolean {
    return this.isAnimating;
  }

  private applyFaces(faces: CubeFaces): void {
    const slots: readonly FaceSlot[] = ['east', 'west', 'top', 'bottom', 'south', 'north'];
    for (const slot of slots) {
      this.plaques[slot].material = this.materialBank.materials[faces[slot]];
    }

    const glowHex = FACE_GLOW_COLORS[faces.bottom] ?? 0xead2b2;
    const auraMat = this.auraRing.material as THREE.MeshBasicMaterial;
    auraMat.color.setHex(glowHex);
    auraMat.opacity = faces.bottom === 'wood' ? 0.2 : 0.7;

    const activeGlowFace: FaceType | null =
      faces.bottom === 'fire' || faces.bottom === 'ice' || faces.bottom === 'spring'
        ? faces.bottom
        : faces.top === 'fire' || faces.top === 'ice'
          ? faces.top
          : null;

    if (activeGlowFace) {
      this.faceLight.color.setHex(FACE_GLOW_COLORS[activeGlowFace] ?? 0xffffff);
      this.faceLight.intensity = activeGlowFace === 'fire' ? 1.15 : 0.72;
    } else {
      this.faceLight.intensity = 0;
    }
  }

  snapTo(pos: GridPos, faces: CubeFaces): void {
    this.isVictoryFloating = false;
    this.currentPos = { ...pos };
    this.currentFaces = { ...faces };
    this.pivot.position.set(pos.x, 0.46, pos.y);
    this.pivot.rotation.set(0, 0, 0);
    this.cubeAssembly.position.set(0, 0, 0);
    this.cubeAssembly.rotation.set(0, 0, 0);
    this.cubeAssembly.scale.set(1, 1, 1);
    this.applyFaces(faces);
    this.shadowDisc.position.set(pos.x, 0.014, pos.y);
    this.shadowDisc.scale.setScalar(1);
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = 0.26;
    this.auraRing.position.set(pos.x, 0.02, pos.y);
    this.auraRing.scale.setScalar(1);
  }

  playIntroDrop(pos: GridPos, faces: CubeFaces): void {
    this.snapTo(pos, faces);
    this.pivot.position.y = 2.3;
    this.shadowDisc.scale.setScalar(0.45);
    const start = performance.now();
    const duration = 320;
    const tick = (now: number) => {
      if (this.isAnimating) return;
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.pivot.position.y = 0.46 + (1 - eased) * 1.84;
      this.shadowDisc.scale.setScalar(0.45 + 0.55 * eased);
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        this.pivot.position.y = 0.46;
        this.shadowDisc.scale.setScalar(1);
        this.squashTimer = 0.85;
      }
    };
    requestAnimationFrame(tick);
  }

  setVictoryFloat(enabled: boolean): void {
    this.isVictoryFloating = enabled;
  }

  async playBlockedBump(dir: Direction): Promise<void> {
    if (this.isAnimating) return;
    this.isAnimating = true;
    const d = DIR_DELTA[dir];
    const startX = this.currentPos.x;
    const startZ = this.currentPos.y;
    await this.animateDuration(140, (t) => {
      const kick = Math.sin(t * Math.PI) * 0.14;
      this.pivot.position.set(startX + d.x * kick, 0.46, startZ + d.y * kick);
      const tilt = Math.sin(t * Math.PI) * 0.12;
      if (dir === 'right') this.pivot.rotation.z = -tilt;
      if (dir === 'left') this.pivot.rotation.z = tilt;
      if (dir === 'down') this.pivot.rotation.x = tilt;
      if (dir === 'up') this.pivot.rotation.x = -tilt;
    });
    this.snapTo(this.currentPos, this.currentFaces);
    this.isAnimating = false;
  }

  async playSegments(
    segments: readonly MoveSegment[],
    safeFallback: { pos: GridPos; faces: CubeFaces },
    failInfo?: { reason: FailReason; pos: GridPos },
    callbacks?: CubeAnimCallbacks,
  ): Promise<void> {
    if (this.isAnimating) return;
    this.isAnimating = true;

    try {
      for (const seg of segments) {
        if (seg.type === 'roll') {
          await this.playRoll(seg.from, seg.to, seg.dir, seg.facesAfter);
        } else if (seg.type === 'slide') {
          await this.playSlide(seg.from, seg.to, seg.faces);
        } else if (seg.type === 'spring_leap') {
          await this.playSpringLeap(seg.from, seg.to, seg.dir, seg.faces, seg.bonked);
        }
        callbacks?.onSegmentComplete?.(seg);
      }

      if (failInfo) {
        callbacks?.onFailImpact?.(failInfo.reason, failInfo.pos);
        await this.playFailFeedback(failInfo.reason);
        await this.playRewindTo(safeFallback.pos, safeFallback.faces);
      } else {
        this.squashTimer = 1;
      }
    } finally {
      if (failInfo) {
        this.snapTo(safeFallback.pos, safeFallback.faces);
      }
      this.isAnimating = false;
    }
  }

  private async playRoll(
    from: GridPos,
    to: GridPos,
    dir: Direction,
    facesAfter: CubeFaces,
  ): Promise<void> {
    const half = 0.46;
    const d = DIR_DELTA[dir];
    const pivotX = from.x + d.x * 0.5;
    const pivotZ = from.y + d.y * 0.5;

    this.pivot.position.set(pivotX, 0, pivotZ);
    this.pivot.rotation.set(0, 0, 0);
    this.cubeAssembly.position.set(-d.x * 0.5, half, -d.y * 0.5);
    this.cubeAssembly.rotation.set(0, 0, 0);

    const axis: 'x' | 'z' = dir === 'left' || dir === 'right' ? 'z' : 'x';
    const targetAngle =
      dir === 'right'
        ? -Math.PI / 2
        : dir === 'left'
          ? Math.PI / 2
          : dir === 'down'
            ? Math.PI / 2
            : -Math.PI / 2;

    await this.animateDuration(155, (t) => {
      const eased = 1 - Math.pow(1 - t, 2.35);
      this.pivot.rotation[axis] = targetAngle * eased;
      const sx = from.x + (to.x - from.x) * eased;
      const sz = from.y + (to.y - from.y) * eased;
      this.shadowDisc.position.set(sx, 0.014, sz);
      this.auraRing.position.set(sx, 0.02, sz);
    });

    this.snapTo(to, facesAfter);
  }

  private async playSlide(from: GridPos, to: GridPos, faces: CubeFaces): Promise<void> {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = Math.max(95, Math.min(340, dist * 78));
    await this.animateDuration(duration, (t) => {
      const eased = 1 - Math.pow(1 - t, 1.8);
      const cx = from.x + (to.x - from.x) * eased;
      const cz = from.y + (to.y - from.y) * eased;
      this.pivot.position.set(cx, 0.46, cz);
      this.shadowDisc.position.set(cx, 0.014, cz);
      this.auraRing.position.set(cx, 0.02, cz);
    });
    this.snapTo(to, faces);
  }

  private async playSpringLeap(
    from: GridPos,
    to: GridPos,
    dir: Direction,
    faces: CubeFaces,
    bonked: boolean,
  ): Promise<void> {
    await this.animateDuration(75, (t) => {
      const s = 1 - Math.sin(t * Math.PI * 0.5) * 0.32;
      this.cubeAssembly.scale.set(1 + (1 - s) * 0.5, s, 1 + (1 - s) * 0.5);
      this.pivot.position.y = 0.46 * s;
    });

    const d = DIR_DELTA[dir];
    const axis: 'x' | 'z' = dir === 'left' || dir === 'right' ? 'z' : 'x';
    const spinDir = dir === 'right' || dir === 'up' ? -1 : 1;

    if (bonked) {
      await this.animateDuration(230, (t) => {
        const arc = Math.sin(t * Math.PI);
        const poke = Math.sin(t * Math.PI) * 0.35;
        this.pivot.position.set(from.x + d.x * poke, 0.46 + arc * 0.72, from.y + d.y * poke);
        this.cubeAssembly.scale.set(0.95, 1.08, 0.95);
        this.shadowDisc.position.set(from.x + d.x * poke, 0.014, from.y + d.y * poke);
        this.shadowDisc.scale.setScalar(1 - arc * 0.35);
      });
      this.snapTo(from, faces);
      return;
    }

    await this.animateDuration(300, (t) => {
      const cx = from.x + (to.x - from.x) * t;
      const cz = from.y + (to.y - from.y) * t;
      const arc = Math.sin(t * Math.PI);
      this.pivot.position.set(cx, 0.46 + arc * 1.56, cz);
      this.pivot.rotation[axis] = spinDir * Math.PI * 2 * t;
      const stretch = 1 + Math.sin(t * Math.PI) * 0.15;
      this.cubeAssembly.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
      this.shadowDisc.position.set(cx, 0.014, cz);
      this.shadowDisc.scale.setScalar(Math.max(0.4, 1 - arc * 0.54));
      (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(0.06, 0.26 - arc * 0.16);
      this.auraRing.position.set(cx, 0.02, cz);
      this.auraRing.scale.setScalar(1 + arc * 0.22);
    });

    this.snapTo(to, faces);
  }

  private async playFailFeedback(reason: FailReason): Promise<void> {
    const basePos = this.pivot.position.clone();
    if (reason === 'void' || reason === 'glass' || reason === 'water') {
      await this.animateDuration(265, (t) => {
        const drop = t * t * (reason === 'water' ? 0.65 : 1.25);
        this.pivot.position.set(basePos.x, basePos.y - drop, basePos.z);
        this.pivot.rotation.x = t * 0.48;
        this.pivot.rotation.z = t * 0.36;
        const shrink = Math.max(0.4, 1 - t * 0.45);
        this.cubeAssembly.scale.setScalar(shrink);
      });
    } else {
      await this.animateDuration(240, (t) => {
        const hop = Math.sin(t * Math.PI) * 0.45;
        const shake = Math.sin(t * Math.PI * 6) * 0.13 * (1 - t);
        this.pivot.position.set(basePos.x + shake, basePos.y + hop, basePos.z);
        this.pivot.rotation.z = shake * 2.2;
      });
    }
  }

  private async playRewindTo(pos: GridPos, faces: CubeFaces): Promise<void> {
    this.snapTo(pos, faces);
    await this.animateDuration(145, (t) => {
      const s = 0.62 + 0.38 * (1 - Math.pow(1 - t, 3));
      this.cubeAssembly.scale.setScalar(s);
    });
    this.cubeAssembly.scale.set(1, 1, 1);
  }

  private animateDuration(ms: number, onTick: (t: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        onTick(t);
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  update(dt: number, elapsed: number): void {
    if (this.isAnimating) return;

    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt * 7.2);
      const s = Math.sin(this.squashTimer * Math.PI);
      this.cubeAssembly.scale.set(1 + s * 0.09, 1 - s * 0.11, 1 + s * 0.09);
      this.pivot.position.y = 0.46 - s * 0.05;
      if (this.squashTimer === 0) {
        this.cubeAssembly.scale.set(1, 1, 1);
        this.pivot.position.y = 0.46;
      }
    }

    const auraPulse = 1 + Math.sin(elapsed * 3.1) * 0.045;
    this.auraRing.scale.setScalar(auraPulse);

    if (this.isVictoryFloating) {
      this.pivot.position.y = 0.78 + Math.sin(elapsed * 2.8) * 0.12;
      this.pivot.rotation.y = elapsed * 1.15;
      this.shadowDisc.scale.setScalar(0.72 + Math.sin(elapsed * 2.8) * 0.06);
    }
  }

  dispose(): void {
    this.bodyMesh.geometry.dispose();
    (this.bodyMesh.material as THREE.Material).dispose();
    this.plaques.east.geometry.dispose();
    this.shadowDisc.geometry.dispose();
    (this.shadowDisc.material as THREE.Material).dispose();
    this.auraRing.geometry.dispose();
    (this.auraRing.material as THREE.Material).dispose();
  }
}
