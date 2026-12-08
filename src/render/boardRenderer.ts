import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { posKey } from '../core/cubeMath';
import type { GridPos, LevelDef, WorldState } from '../core/types';
import {
  createFrozenBridgeTexture,
  createGlassTexture,
  createIceFloorTexture,
  createSpikePlateTexture,
  createStoneTileTextures,
  createWaterPoolTexture,
} from './textures';
import { CHANNEL_COLORS, THEMES } from './themes';

interface GateVisual {
  channel: number;
  barMesh: THREE.Group;
  targetY: number;
}

interface BridgeVisual {
  channel: number;
  slabMesh: THREE.Group;
  targetY: number;
}

interface SwitchVisual {
  channel: number;
  padMesh: THREE.Mesh;
  targetY: number;
}

interface BrazierVisual {
  channel: number;
  flameGroup: THREE.Group;
  light: THREE.PointLight;
  lit: boolean;
}

interface WaterVisual {
  key: string;
  waterMesh: THREE.Mesh;
  rippleRing: THREE.Mesh;
  frozenMesh: THREE.Mesh;
  frozen: boolean;
  phase: number;
}

interface IceBlockVisual {
  key: string;
  crystalGroup: THREE.Group;
  melted: boolean;
}

interface ConduitVisual {
  channel: number;
  mat: THREE.MeshStandardMaterial;
  orb: THREE.Mesh;
  curve: THREE.QuadraticBezierCurve3;
  active: boolean;
}

/**
 * 极简几何体池 + 全 InstancedMesh 批处理棋盘渲染器：
 * - 整个棋盘仅用 11 个共享单位几何体（通过变换矩阵缩放复用），GPU 几何体数直接砍半以上
 * - 所有静态地形、石柱、尖刺、玻璃铆钉、水池边框全部 InstancedMesh 合批
 */
export class BoardRenderer {
  readonly group = new THREE.Group();
  private gates: GateVisual[] = [];
  private bridges: BridgeVisual[] = [];
  private switches: SwitchVisual[] = [];
  private braziers: BrazierVisual[] = [];
  private waters: WaterVisual[] = [];
  private iceBlocks: IceBlockVisual[] = [];
  private conduits: ConduitVisual[] = [];

  private goalPrism: THREE.Mesh | null = null;
  private goalOuterRing: THREE.Mesh | null = null;
  private goalInnerRing: THREE.Mesh | null = null;
  private goalBeam: THREE.Mesh | null = null;
  private goalLight: THREE.PointLight | null = null;
  private hintMarker: THREE.Group | null = null;
  private hintActive = false;

  private stoneTex = createStoneTileTextures();
  private glassTex = createGlassTexture();
  private iceTex = createIceFloorTexture();
  private frozenTex = createFrozenBridgeTexture();
  private waterTex = createWaterPoolTexture();
  private spikePlateTex = createSpikePlateTexture();

  // 仅 12 个高度复用的共享基础几何体（彻底消除冗余 GPU VBO）
  private readonly geos = {
    unitBox: new THREE.BoxGeometry(1, 1, 1),
    tileSlab: new RoundedBoxGeometry(0.935, 0.22, 0.935, 2, 0.026),
    roundedBlock: new RoundedBoxGeometry(1, 1, 1, 2, 0.036),
    unitOcta: new THREE.OctahedronGeometry(1, 0),
    cone4: new THREE.ConeGeometry(1, 1, 4),
    cyl16: new THREE.CylinderGeometry(1, 1, 1, 16),
    cyl6: new THREE.CylinderGeometry(0.62, 1, 1, 6),
    openCyl: new THREE.CylinderGeometry(0.7, 1, 1, 14, 1, true),
    torus: new THREE.TorusGeometry(0.36, 0.042, 8, 22),
    ring: new THREE.RingGeometry(0.72, 1, 18),
    diamondRing: new THREE.RingGeometry(0.26, 0.31, 4),
    sphere: new THREE.SphereGeometry(0.065, 8, 8),
  };

  private bridgeEdgeGeo: THREE.EdgesGeometry;
  private levelGeos: THREE.BufferGeometry[] = [];
  private levelMats: THREE.Material[] = [];

  constructor() {
    this.bridgeEdgeGeo = new THREE.EdgesGeometry(this.geos.unitBox);
  }

  /** 应用硬件最大各向异性过滤，彻底消除 55.5° 俯视角下棋盘地砖与特殊格的纹理发糊 */
  setAnisotropy(val: number): void {
    for (const tex of [
      this.stoneTex.map,
      this.stoneTex.bumpMap,
      this.glassTex,
      this.iceTex,
      this.frozenTex,
      this.waterTex,
      this.spikePlateTex,
    ]) {
      tex.anisotropy = val;
      tex.needsUpdate = true;
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.levelGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.levelMats.push(m);
    return m;
  }

  clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]!);
    }
    for (const g of this.levelGeos) g.dispose();
    for (const m of this.levelMats) m.dispose();
    this.levelGeos = [];
    this.levelMats = [];
    this.gates = [];
    this.bridges = [];
    this.switches = [];
    this.braziers = [];
    this.waters = [];
    this.iceBlocks = [];
    this.conduits = [];
    this.goalPrism = null;
    this.goalOuterRing = null;
    this.goalInnerRing = null;
    this.goalBeam = null;
    this.goalLight = null;
    this.hintMarker = null;
    this.hintActive = false;
  }

  build(level: LevelDef, state: WorldState): void {
    this.clear();
    const palette = THEMES[level.theme];

    const floorMatA = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.floorTop,
        map: this.stoneTex.map,
        bumpMap: this.stoneTex.bumpMap,
        bumpScale: 0.026,
        roughness: 0.72,
        metalness: 0.03,
        envMapIntensity: 0.65,
      }),
    );
    const floorMatB = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.floorAlt,
        map: this.stoneTex.map,
        bumpMap: this.stoneTex.bumpMap,
        bumpScale: 0.026,
        roughness: 0.76,
        metalness: 0.03,
        envMapIntensity: 0.62,
      }),
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: palette.trimColor, roughness: 0.78, envMapIntensity: 0.5 }),
    );
    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.pillarColor,
        bumpMap: this.stoneTex.bumpMap,
        bumpScale: 0.018,
        roughness: 0.86,
        envMapIntensity: 0.45,
      }),
    );
    const wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.wallSide,
        map: this.stoneTex.map,
        bumpMap: this.stoneTex.bumpMap,
        bumpScale: 0.028,
        roughness: 0.68,
        envMapIntensity: 0.6,
      }),
    );
    const wallCapMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.wallTop,
        map: this.stoneTex.map,
        bumpMap: this.stoneTex.bumpMap,
        bumpScale: 0.024,
        roughness: 0.62,
        envMapIntensity: 0.7,
      }),
    );
    const spikePlateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.spikePlateTex,
        roughness: 0.36,
        metalness: 0.58,
        envMapIntensity: 1.05,
      }),
    );
    const spikeMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeef4fa,
        roughness: 0.14,
        metalness: 0.92,
        flatShading: true,
        envMapIntensity: 1.5,
      }),
    );
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.glassTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.84,
        roughness: 0.06,
        metalness: 0.24,
        emissive: new THREE.Color(0x1e667a),
        emissiveIntensity: 0.12,
        envMapIntensity: 1.6,
      }),
    );
    const brassPinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6be6a, roughness: 0.24, metalness: 0.82, envMapIntensity: 1.3 }),
    );
    const iceFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.iceTex,
        roughness: 0.06,
        metalness: 0.16,
        envMapIntensity: 1.5,
      }),
    );
    const waterMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.waterTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        roughness: 0.07,
        metalness: 0.18,
        emissive: new THREE.Color(0x0c3d5e),
        emissiveIntensity: 0.2,
        envMapIntensity: 1.55,
      }),
    );
    const frozenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.frozenTex,
        roughness: 0.16,
        metalness: 0.1,
        envMapIntensity: 1.2,
      }),
    );

    const floorAMats: THREE.Matrix4[] = [];
    const floorBMats: THREE.Matrix4[] = [];
    const iceSlabMats: THREE.Matrix4[] = [];
    const corniceMats: THREE.Matrix4[] = [];
    const pillarUpperMats: THREE.Matrix4[] = [];
    const pillarLowerMats: THREE.Matrix4[] = [];
    const wallBodyMats: THREE.Matrix4[] = [];
    const wallCapMats: THREE.Matrix4[] = [];
    const wallFinialMats: THREE.Matrix4[] = [];
    const spikePlateMats: THREE.Matrix4[] = [];
    const spikeConeMats: THREE.Matrix4[] = [];
    const glassSlabMats: THREE.Matrix4[] = [];
    const brassPinMats: THREE.Matrix4[] = [];
    const waterRimMats: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();
    const pushM = (
      arr: THREE.Matrix4[],
      x: number,
      y: number,
      z: number,
      sx = 1,
      sy = 1,
      sz = 1,
      ry = 0,
    ) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      arr.push(dummy.matrix.clone());
    };

    const pushPedestal = (x: number, y: number) => {
      pushM(corniceMats, x, -0.28, y, 0.89, 0.14, 0.89);
      pushM(pillarUpperMats, x, -1.02, y, 0.78, 1.35, 0.78);
      if ((x + y) % 2 === 0) {
        // 倒置细长收束尖碑底柱（复用 unitBox 或 cone4，这里用倒立锥体）
        dummy.position.set(x, -2.55 - ((x * 7 + y * 3) % 3) * 0.22, y);
        dummy.rotation.set(Math.PI, Math.PI / 4, 0);
        dummy.scale.set(0.5, 1.95, 0.5);
        dummy.updateMatrix();
        pillarLowerMats.push(dummy.matrix.clone());
      }
    };

    const triggerPositions = new Map<number, GridPos[]>();
    const targetPositions = new Map<number, GridPos[]>();

    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.tiles[y]?.[x];
        if (!tile || tile.kind === 'void') continue;

        if ((tile.kind === 'switch' || tile.kind === 'brazier') && tile.channel !== undefined) {
          const list = triggerPositions.get(tile.channel) ?? [];
          list.push({ x, y });
          triggerPositions.set(tile.channel, list);
        }
        if ((tile.kind === 'gate' || tile.kind === 'bridge') && tile.channel !== undefined) {
          const list = targetPositions.get(tile.channel) ?? [];
          list.push({ x, y });
          targetPositions.set(tile.channel, list);
        }

        const isAlt = (x + y) % 2 === 1;

        if (tile.kind === 'bridge') {
          const ch = tile.channel ?? 3;
          const color = CHANNEL_COLORS[ch] ?? 0xf06d46;
          const bridgeGroup = new THREE.Group();

          const slab = new THREE.Mesh(
            this.geos.tileSlab,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0xf9e5d1,
                map: this.stoneTex.map,
                bumpMap: this.stoneTex.bumpMap,
                bumpScale: 0.014,
                roughness: 0.48,
                emissive: new THREE.Color(color),
                emissiveIntensity: 0.18,
              }),
            ),
          );
          slab.receiveShadow = true;
          slab.castShadow = true;
          bridgeGroup.add(slab);

          const trim = new THREE.Mesh(
            this.geos.unitBox,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color,
                emissive: new THREE.Color(color),
                emissiveIntensity: 0.55,
              }),
            ),
          );
          trim.scale.set(0.97, 0.075, 0.97);
          trim.position.y = -0.11;
          bridgeGroup.add(trim);

          const frame = new THREE.LineSegments(
            this.bridgeEdgeGeo,
            this.trackMat(new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 })),
          );
          frame.scale.set(0.84, 0.04, 0.84);
          frame.position.set(x, -0.04, y);
          this.group.add(frame);

          bridgeGroup.position.set(x, -2.2, y);
          this.group.add(bridgeGroup);
          this.bridges.push({ channel: ch, slabMesh: bridgeGroup, targetY: -2.2 });
          continue;
        }

        if (tile.kind === 'glass') {
          pushM(glassSlabMats, x, -0.08, y, 0.93, 0.13, 0.93);
          for (const ox of [-0.405, 0.405]) {
            for (const oz of [-0.405, 0.405]) {
              pushM(brassPinMats, x + ox, -0.072, y + oz, 0.046, 0.16, 0.046);
            }
          }
          continue;
        }

        if (tile.kind === 'water') {
          pushPedestal(x, y);
          pushM(waterRimMats, x, -0.1, y - 0.44, 0.95, 0.2, 0.07);
          pushM(waterRimMats, x, -0.1, y + 0.44, 0.95, 0.2, 0.07);
          pushM(waterRimMats, x - 0.44, -0.1, y, 0.07, 0.2, 0.84);
          pushM(waterRimMats, x + 0.44, -0.1, y, 0.07, 0.2, 0.84);

          const waterMesh = new THREE.Mesh(this.geos.unitBox, waterMat);
          waterMesh.scale.set(0.84, 0.12, 0.84);
          waterMesh.position.set(x, -0.14, y);
          waterMesh.receiveShadow = true;
          this.group.add(waterMesh);

          const rippleRing = new THREE.Mesh(
            this.geos.ring,
            this.trackMat(
              new THREE.MeshBasicMaterial({
                color: 0xdaf6ff,
                transparent: true,
                opacity: 0.45,
                side: THREE.DoubleSide,
              }),
            ),
          );
          rippleRing.rotation.x = -Math.PI / 2;
          rippleRing.position.set(x, -0.07, y);
          rippleRing.scale.setScalar(0.18);
          this.group.add(rippleRing);

          const frozenMesh = new THREE.Mesh(this.geos.tileSlab, frozenMat);
          frozenMesh.position.set(x, -0.11, y);
          frozenMesh.receiveShadow = true;
          frozenMesh.visible = false;
          this.group.add(frozenMesh);

          this.waters.push({
            key: posKey({ x, y }),
            waterMesh,
            rippleRing,
            frozenMesh,
            frozen: false,
            phase: x * 1.1 + y * 0.7,
          });
          continue;
        }

        pushPedestal(x, y);
        if (tile.kind === 'ice') {
          pushM(iceSlabMats, x, -0.11, y);
        } else if (isAlt) {
          pushM(floorBMats, x, -0.11, y);
        } else {
          pushM(floorAMats, x, -0.11, y);
        }

        if (x === level.start.x && y === level.start.y) {
          const compass = new THREE.Mesh(
            this.geos.diamondRing,
            this.trackMat(
              new THREE.MeshBasicMaterial({
                color: palette.accent,
                transparent: true,
                opacity: 0.48,
                side: THREE.DoubleSide,
              }),
            ),
          );
          compass.rotation.x = -Math.PI / 2;
          compass.position.set(x, 0.008, y);
          this.group.add(compass);
        }

        if (tile.kind === 'wall') {
          pushM(wallBodyMats, x, 0.47, y, 0.9, 0.94, 0.9);
          pushM(wallCapMats, x, 0.98, y, 0.98, 0.15, 0.98);
          pushM(wallFinialMats, x, 1.15, y, 0.11, 0.11, 0.11);
        } else if (tile.kind === 'spikes') {
          pushM(spikePlateMats, x, 0.028, y, 0.85, 0.056, 0.85);
          for (const ox of [-0.24, 0, 0.24]) {
            for (const oz of [-0.24, 0, 0.24]) {
              pushM(spikeConeMats, x + ox, 0.185, y + oz, 0.104, 0.31, 0.104, Math.PI / 4);
            }
          }
        } else if (tile.kind === 'switch') {
          const ch = tile.channel ?? 1;
          const color = CHANNEL_COLORS[ch] ?? 0xeab548;
          const ring = new THREE.Mesh(
            this.geos.torus,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color,
                roughness: 0.28,
                metalness: 0.55,
                emissive: new THREE.Color(color),
                emissiveIntensity: 0.32,
              }),
            ),
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.set(x, 0.022, y);
          this.group.add(ring);

          const pad = new THREE.Mesh(
            this.geos.cyl16,
            this.trackMat(
              new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.62 }),
            ),
          );
          pad.scale.set(0.29, 0.12, 0.29);
          pad.position.set(x, 0.065, y);
          pad.castShadow = true;
          pad.receiveShadow = true;
          this.group.add(pad);
          this.switches.push({ channel: ch, padMesh: pad, targetY: 0.065 });
        } else if (tile.kind === 'gate') {
          const ch = tile.channel ?? 1;
          const color = CHANNEL_COLORS[ch] ?? 0xeab548;
          const barGroup = new THREE.Group();

          const body = new THREE.Mesh(
            this.geos.roundedBlock,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0x4b5663,
                bumpMap: this.stoneTex.bumpMap,
                bumpScale: 0.018,
                roughness: 0.42,
                metalness: 0.45,
              }),
            ),
          );
          body.scale.set(0.86, 0.94, 0.86);
          body.position.y = 0.47;
          body.castShadow = true;
          body.receiveShadow = true;
          barGroup.add(body);

          const band = new THREE.Mesh(
            this.geos.unitBox,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color,
                emissive: new THREE.Color(color),
                emissiveIntensity: 0.48,
                roughness: 0.25,
              }),
            ),
          );
          band.scale.set(0.91, 0.15, 0.91);
          band.position.y = 0.56;
          barGroup.add(band);

          barGroup.position.set(x, 0, y);
          this.group.add(barGroup);
          this.gates.push({ channel: ch, barMesh: barGroup, targetY: 0 });
        } else if (tile.kind === 'brazier') {
          const ch = tile.channel ?? 3;
          const color = CHANNEL_COLORS[ch] ?? 0xf06d46;

          const bowl = new THREE.Mesh(
            this.geos.cyl6,
            this.trackMat(
              new THREE.MeshStandardMaterial({ color: 0x4e403a, roughness: 0.42, metalness: 0.6 }),
            ),
          );
          bowl.rotation.x = Math.PI;
          bowl.scale.set(0.33, 0.2, 0.33);
          bowl.position.set(x, 0.1, y);
          bowl.castShadow = true;
          this.group.add(bowl);

          const rimRing = new THREE.Mesh(
            this.geos.torus,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color,
                emissive: new THREE.Color(color),
                emissiveIntensity: 0.35,
              }),
            ),
          );
          rimRing.rotation.x = Math.PI / 2;
          rimRing.scale.setScalar(0.88);
          rimRing.position.set(x, 0.2, y);
          this.group.add(rimRing);

          const flameGroup = new THREE.Group();
          const outerFlame = new THREE.Mesh(
            this.geos.unitOcta,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0xff7b3d,
                emissive: new THREE.Color(0xff5a1f),
                emissiveIntensity: 1.15,
                roughness: 0.2,
              }),
            ),
          );
          outerFlame.scale.set(0.19, 0.33, 0.19);
          outerFlame.position.y = 0.42;
          flameGroup.add(outerFlame);

          const innerFlame = new THREE.Mesh(
            this.geos.unitOcta,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0xfff3b0,
                emissive: new THREE.Color(0xffd24c),
                emissiveIntensity: 1.2,
              }),
            ),
          );
          innerFlame.scale.set(0.11, 0.19, 0.11);
          innerFlame.position.y = 0.38;
          flameGroup.add(innerFlame);

          const flameLight = new THREE.PointLight(0xff8442, 0, 4.2, 2);
          flameLight.position.set(0, 0.65, 0);
          flameGroup.add(flameLight);

          flameGroup.position.set(x, 0, y);
          flameGroup.visible = false;
          this.group.add(flameGroup);
          this.braziers.push({ channel: ch, flameGroup, light: flameLight, lit: false });
        } else if (tile.kind === 'ice_block') {
          const crystalGroup = new THREE.Group();
          const crystalMat = this.trackMat(
            new THREE.MeshStandardMaterial({
              color: 0x7fd8fa,
              transparent: true,
              opacity: 0.88,
              roughness: 0.05,
              metalness: 0.22,
              flatShading: true,
              emissive: new THREE.Color(0x166a9e),
              emissiveIntensity: 0.34,
              envMapIntensity: 1.6,
            }),
          );

          const main = new THREE.Mesh(this.geos.cyl6, crystalMat);
          main.scale.set(0.39, 0.86, 0.39);
          main.position.y = 0.43;
          main.castShadow = true;
          crystalGroup.add(main);

          const shard = new THREE.Mesh(this.geos.cone4, crystalMat);
          shard.scale.set(0.18, 0.58, 0.18);
          shard.position.set(0.21, 0.3, 0.14);
          shard.rotation.z = -0.24;
          crystalGroup.add(shard);

          const shard2 = new THREE.Mesh(this.geos.cone4, crystalMat);
          shard2.scale.set(0.15, 0.46, 0.15);
          shard2.position.set(-0.21, 0.25, -0.15);
          shard2.rotation.z = 0.26;
          crystalGroup.add(shard2);

          crystalGroup.position.set(x, 0, y);
          this.group.add(crystalGroup);
          this.iceBlocks.push({ key: posKey({ x, y }), crystalGroup, melted: false });
        } else if (tile.kind === 'goal') {
          const goldMat = this.trackMat(
            new THREE.MeshStandardMaterial({
              color: 0xf7cf6d,
              emissive: new THREE.Color(0xe6a628),
              emissiveIntensity: 0.56,
              roughness: 0.2,
              metalness: 0.72,
              envMapIntensity: 1.4,
            }),
          );
          const outerRing = new THREE.Mesh(this.geos.torus, goldMat);
          outerRing.rotation.x = Math.PI / 2;
          outerRing.scale.setScalar(1.05);
          outerRing.position.set(x, 0.026, y);
          this.group.add(outerRing);
          this.goalOuterRing = outerRing;

          const innerRing = new THREE.Mesh(this.geos.torus, goldMat);
          innerRing.rotation.x = Math.PI / 2;
          innerRing.scale.setScalar(0.68);
          innerRing.position.set(x, 0.036, y);
          this.group.add(innerRing);
          this.goalInnerRing = innerRing;

          const innerDisc = new THREE.Mesh(
            this.geos.cyl16,
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0xfff8de,
                emissive: new THREE.Color(0xf7cc60),
                emissiveIntensity: 0.72,
              }),
            ),
          );
          innerDisc.scale.set(0.21, 0.025, 0.21);
          innerDisc.position.set(x, 0.014, y);
          this.group.add(innerDisc);

          const beam = new THREE.Mesh(
            this.geos.openCyl,
            this.trackMat(
              new THREE.MeshBasicMaterial({
                color: 0xffe494,
                transparent: true,
                opacity: 0.14,
                side: THREE.DoubleSide,
                depthWrite: false,
              }),
            ),
          );
          beam.scale.set(0.34, 1.85, 0.34);
          beam.position.set(x, 0.94, y);
          this.group.add(beam);
          this.goalBeam = beam;

          const prism = new THREE.Mesh(this.geos.unitOcta, goldMat);
          prism.scale.set(0.16, 0.27, 0.16);
          prism.position.set(x, 0.88, y);
          prism.castShadow = true;
          this.group.add(prism);
          this.goalPrism = prism;

          const gLight = new THREE.PointLight(0xffd978, 1.1, 4.4, 2);
          gLight.position.set(x, 0.95, y);
          this.group.add(gLight);
          this.goalLight = gLight;
        }
      }
    }

    const addBatch = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      mats: readonly THREE.Matrix4[],
      castShadow: boolean,
      receiveShadow: boolean,
    ) => {
      if (mats.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      for (let i = 0; i < mats.length; i++) {
        im.setMatrixAt(i, mats[i]!);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = castShadow;
      im.receiveShadow = receiveShadow;
      this.group.add(im);
    };

    addBatch(this.geos.tileSlab, floorMatA, floorAMats, true, true);
    addBatch(this.geos.tileSlab, floorMatB, floorBMats, true, true);
    addBatch(this.geos.tileSlab, iceFloorMat, iceSlabMats, true, true);
    addBatch(this.geos.unitBox, trimMat, corniceMats, false, true);
    addBatch(this.geos.unitBox, pillarMat, pillarUpperMats, false, true);
    addBatch(this.geos.cone4, pillarMat, pillarLowerMats, false, false);
    addBatch(this.geos.roundedBlock, wallMat, wallBodyMats, true, true);
    addBatch(this.geos.roundedBlock, wallCapMat, wallCapMats, true, true);
    addBatch(this.geos.unitOcta, trimMat, wallFinialMats, true, false);
    addBatch(this.geos.unitBox, spikePlateMat, spikePlateMats, false, true);
    addBatch(this.geos.cone4, spikeMetalMat, spikeConeMats, true, false);
    addBatch(this.geos.unitBox, glassMat, glassSlabMats, false, true);
    addBatch(this.geos.cyl16, brassPinMat, brassPinMats, false, false);
    addBatch(this.geos.unitBox, floorMatA, waterRimMats, false, true);

    for (const [channel, sources] of triggerPositions.entries()) {
      const targets = targetPositions.get(channel) ?? [];
      const color = CHANNEL_COLORS[channel] ?? 0xeab548;
      for (const src of sources) {
        for (const dst of targets) {
          const p0 = new THREE.Vector3(src.x, -0.02, src.y);
          const p2 = new THREE.Vector3(dst.x, -0.02, dst.y);
          const mid = p0.clone().lerp(p2, 0.5);
          mid.y = -0.58;
          const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
          const tubeGeo = this.trackGeo(new THREE.TubeGeometry(curve, 14, 0.036, 5, false));
          const mat = this.trackMat(
            new THREE.MeshStandardMaterial({
              color,
              emissive: new THREE.Color(color),
              emissiveIntensity: 0.55,
              transparent: true,
              opacity: 0.72,
              roughness: 0.25,
            }),
          );
          this.group.add(new THREE.Mesh(tubeGeo, mat));

          const orb = new THREE.Mesh(
            this.geos.sphere,
            this.trackMat(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })),
          );
          this.group.add(orb);
          this.conduits.push({ channel, mat, orb, curve, active: false });
        }
      }
    }

    const hintGroup = new THREE.Group();
    const hRing = new THREE.Mesh(
      this.geos.ring,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffd15c,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        }),
      ),
    );
    hRing.rotation.x = -Math.PI / 2;
    hRing.scale.setScalar(0.36);
    hRing.position.y = 0.05;
    hintGroup.add(hRing);

    const arrow = new THREE.Mesh(
      this.geos.cone4,
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffd15c,
          emissive: new THREE.Color(0xf5a623),
          emissiveIntensity: 0.9,
        }),
      ),
    );
    arrow.scale.set(0.16, 0.35, 0.16);
    arrow.position.y = 0.58;
    arrow.rotation.x = Math.PI;
    hintGroup.add(arrow);
    hintGroup.visible = false;
    this.group.add(hintGroup);
    this.hintMarker = hintGroup;

    this.syncState(state, true);
  }

  syncState(state: WorldState, immediate = false): void {
    for (const g of this.gates) {
      const opened = state.activatedChannels.includes(g.channel);
      g.targetY = opened ? -0.96 : 0;
      if (immediate) {
        g.barMesh.position.y = g.targetY;
        g.barMesh.visible = !opened;
      } else if (!opened) {
        g.barMesh.visible = true;
      }
    }

    for (const b of this.bridges) {
      const raised = state.activatedChannels.includes(b.channel);
      b.targetY = raised ? -0.11 : -2.2;
      if (immediate) {
        b.slabMesh.position.y = b.targetY;
        b.slabMesh.visible = raised;
      } else if (raised) {
        b.slabMesh.visible = true;
      }
    }

    for (const sw of this.switches) {
      const active = state.activatedChannels.includes(sw.channel);
      sw.targetY = active ? 0.01 : 0.065;
      if (immediate) sw.padMesh.position.y = sw.targetY;
    }

    for (const br of this.braziers) {
      br.lit = state.activatedChannels.includes(br.channel);
      br.flameGroup.visible = br.lit;
      br.light.intensity = br.lit ? 1.55 : 0;
    }

    for (const w of this.waters) {
      w.frozen = state.frozenWaterKeys.includes(w.key);
      w.waterMesh.visible = !w.frozen;
      w.rippleRing.visible = !w.frozen;
      w.frozenMesh.visible = w.frozen;
    }

    for (const ib of this.iceBlocks) {
      ib.melted = state.meltedBlockKeys.includes(ib.key);
      if (immediate) {
        ib.crystalGroup.visible = !ib.melted;
        ib.crystalGroup.scale.setScalar(ib.melted ? 0.01 : 1);
      }
    }

    for (const c of this.conduits) {
      c.active = state.activatedChannels.includes(c.channel);
      c.mat.opacity = c.active ? 0.96 : 0.62;
      c.mat.emissiveIntensity = c.active ? 1.05 : 0.45;
    }
  }

  showHint(targetPos: GridPos | null): void {
    if (!this.hintMarker) return;
    if (!targetPos) {
      this.hintMarker.visible = false;
      this.hintActive = false;
      return;
    }
    this.hintMarker.position.set(targetPos.x, 0, targetPos.y);
    this.hintMarker.visible = true;
    this.hintActive = true;
  }

  update(dt: number, elapsed: number): void {
    const lerpSpeed = Math.min(1, dt * 10);

    for (const g of this.gates) {
      g.barMesh.position.y += (g.targetY - g.barMesh.position.y) * lerpSpeed;
      if (g.targetY < -0.5 && g.barMesh.position.y < -0.9) g.barMesh.visible = false;
    }

    for (const b of this.bridges) {
      b.slabMesh.position.y += (b.targetY - b.slabMesh.position.y) * lerpSpeed;
      if (b.targetY < -1.5 && b.slabMesh.position.y < -1.95) b.slabMesh.visible = false;
    }

    for (const sw of this.switches) {
      sw.padMesh.position.y += (sw.targetY - sw.padMesh.position.y) * lerpSpeed;
    }

    for (const br of this.braziers) {
      if (br.lit) {
        br.flameGroup.rotation.y = elapsed * 2.5;
        const pulse = 0.9 + Math.sin(elapsed * 10.5) * 0.13;
        br.flameGroup.scale.set(pulse, 0.96 + Math.cos(elapsed * 12.2) * 0.16, pulse);
        br.light.intensity = 1.45 + Math.sin(elapsed * 14) * 0.25;
      }
    }

    for (const ib of this.iceBlocks) {
      const targetScale = ib.melted ? 0.001 : 1;
      const cur = ib.crystalGroup.scale.x;
      const next = cur + (targetScale - cur) * Math.min(1, dt * 12);
      ib.crystalGroup.scale.setScalar(next);
      ib.crystalGroup.visible = next > 0.04;
    }

    for (const w of this.waters) {
      if (!w.frozen) {
        w.waterMesh.position.y = -0.145 + Math.sin(elapsed * 2.2 + w.phase) * 0.015;
        const rPhase = (elapsed * 0.55 + w.phase) % 1;
        w.rippleRing.scale.setScalar(0.11 + rPhase * 0.26);
        (w.rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - rPhase) * 0.48;
      }
    }

    for (const c of this.conduits) {
      const speed = c.active ? 0.85 : 0.28;
      const u = (elapsed * speed) % 1;
      c.curve.getPoint(u, c.orb.position);
      c.orb.scale.setScalar(c.active ? 1.25 : 0.72);
    }

    if (this.goalPrism) {
      this.goalPrism.rotation.y = elapsed * 1.35;
      this.goalPrism.position.y = 0.86 + Math.sin(elapsed * 2.6) * 0.1;
    }
    if (this.goalOuterRing) {
      this.goalOuterRing.rotation.z = elapsed * 0.5;
      const s = 1.05 + Math.sin(elapsed * 2.6) * 0.04;
      this.goalOuterRing.scale.set(s, s, 1);
    }
    if (this.goalInnerRing) {
      this.goalInnerRing.rotation.z = -elapsed * 0.85;
    }
    if (this.goalBeam) {
      (this.goalBeam.material as THREE.MeshBasicMaterial).opacity =
        0.11 + Math.sin(elapsed * 2.4) * 0.045;
    }
    if (this.goalLight) {
      this.goalLight.intensity = 1.05 + Math.sin(elapsed * 2.6) * 0.22;
    }

    if (this.hintMarker && this.hintMarker.visible && this.hintActive) {
      const bob = Math.sin(elapsed * 6.5) * 0.1;
      this.hintMarker.children[1]!.position.y = 0.58 + bob;
      const ringScale = 0.34 + Math.sin(elapsed * 5.2) * 0.05;
      this.hintMarker.children[0]!.scale.setScalar(ringScale);
    }
  }

  dispose(): void {
    this.clear();
    for (const g of Object.values(this.geos)) g.dispose();
    this.bridgeEdgeGeo.dispose();
    this.stoneTex.map.dispose();
    this.stoneTex.bumpMap.dispose();
    this.glassTex.dispose();
    this.iceTex.dispose();
    this.frozenTex.dispose();
    this.waterTex.dispose();
    this.spikePlateTex.dispose();
  }
}
