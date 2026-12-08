import * as THREE from 'three';
import type { GridPos, LevelDef, ThemeId, WorldState } from '../core/types';
import { BoardRenderer } from './boardRenderer';
import { CubeRenderer } from './cubeRenderer';
import { createCloudMistTexture, createFaceMaterialBank } from './textures';
import { THEMES } from './themes';

const MAX_PARTICLES = 96;
const MOTE_COUNT = 28;
const CLOUD_COUNT = 10;

/**
 * 写实低耗全景场景管理器：
 * - 实时程序化 PMREM 天空反射环境光（让锻铁/冰面/玻璃/水面具备真实天光反射）
 * - 远景分层写实山脊剪影（顶点雾色渐变）+ 石质渡槽古遗迹合批 + 柔羽云海雾带（仅 ~6 个 Draw Calls！）
 * - 零 GC 预分配 InstancedMesh 粒子池（1 个 Draw Call 替代 50+ 临时材质与网格分配）
 * - 1024×1024 紧贴棋盘自适应阴影视锥（阴影显存直降 75%，单位格阴影反而更锐利）
 * - 标签页后台自动休眠（零后台耗电）
 */
export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly boardRenderer = new BoardRenderer();
  readonly cubeRenderer: CubeRenderer;

  private container: HTMLElement;
  private materialBank = createFaceMaterialBank();
  private cloudTex = createCloudMistTexture();
  private pmremGenerator: THREE.PMREMGenerator;
  private envCache = new Map<ThemeId, THREE.WebGLRenderTarget>();

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;

  private sanctuaryRoot = new THREE.Group();
  private backdropGroup = new THREE.Group();

  // 零 GC 粒子池（单个 InstancedMesh + 扁平 TypedArray）
  private particleMesh: THREE.InstancedMesh;
  private pActive = new Uint8Array(MAX_PARTICLES);
  private pPos = new Float32Array(MAX_PARTICLES * 3);
  private pVel = new Float32Array(MAX_PARTICLES * 3);
  private pLife = new Float32Array(MAX_PARTICLES);
  private pMaxLife = new Float32Array(MAX_PARTICLES);
  private pGrav = new Float32Array(MAX_PARTICLES);
  private pScale = new Float32Array(MAX_PARTICLES);
  private pRot = new Float32Array(MAX_PARTICLES * 2);
  private pCursor = 0;

  // 空气光尘合批（1 个 Draw Call）
  private moteMesh: THREE.InstancedMesh;
  private moteBase = new Float32Array(MOTE_COUNT * 4); // bx, y, bz, phase
  private moteSpeed = new Float32Array(MOTE_COUNT);

  // 柔羽山谷云海合批（1 个 Draw Call）
  private cloudMesh: THREE.InstancedMesh;
  private cloudData = new Float32Array(CLOUD_COUNT * 5); // bx, by, bz, scaleX, phase

  private backdropDisposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  private tmpDummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  private baseCameraPos = new THREE.Vector3(2, 9, 8);
  private baseCameraLook = new THREE.Vector3(2, 0, 2);
  private shakeIntensity = 0;
  private introProgress = 1;
  private titleShowcase = false;
  private titleBlend = 0;
  private highDpi = true;

  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private currentLevel: LevelDef | null = null;
  private currentTheme: ThemeId | null = null;
  private paused = false;
  private frameMsSamples: number[] = [];

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(31, width / height, 0.2, 110);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    // 2x 原生 Retina 清晰度上限：杜绝高分屏双线性放大发虚，同时将硬件各向异性拉满
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.materialBank.setAnisotropy(maxAniso);
    this.boardRenderer.setAnisotropy(maxAniso);

    container.appendChild(this.renderer.domElement);
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    // 电影级自然日光：压低环境泛光，让方向光打出清晰立体的接触与落影，彻底告别灰白发平
    this.ambientLight = new THREE.AmbientLight(0xfff4e8, 0.3);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x99705e, 0.48);
    this.scene.add(this.hemiLight);

    // 1024×1024 紧贴视锥阴影图（清晰接触影 + 75% 显存削减）
    this.sunLight = new THREE.DirectionalLight(0xfff6e8, 1.58);
    this.sunLight.position.set(7.5, 14.5, 9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 36;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xffd2b8, 0.54);
    this.rimLight.position.set(-8, 7, -9);
    this.scene.add(this.rimLight);

    // 初始化零 GC 粒子池（单个 InstancedMesh）
    const pGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.08,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.tmpDummy.scale.setScalar(0);
    this.tmpDummy.updateMatrix();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, this.tmpDummy.matrix);
      this.particleMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    // 初始化合批空气光尘（1 Draw Call）
    const moteGeo = new THREE.OctahedronGeometry(0.048, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    this.moteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.moteMesh.frustumCulled = false;

    // 初始化合批柔羽山谷云海（1 Draw Call）
    const cloudGeo = new THREE.PlaneGeometry(5.6, 2.4);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: this.cloudTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
    this.cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cloudMesh.frustumCulled = false;

    this.cubeRenderer = new CubeRenderer(this.materialBank);
    this.sanctuaryRoot.add(this.boardRenderer.group);
    this.sanctuaryRoot.add(this.cubeRenderer.root);
    this.sanctuaryRoot.add(this.particleMesh);

    this.scene.add(this.backdropGroup);
    this.scene.add(this.cloudMesh);
    this.scene.add(this.moteMesh);
    this.scene.add(this.sanctuaryRoot);

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.startLoop();
  }

  /** 为每个主题生成紧凑的 PMREM 天空反射环境图并缓存（约 0.3MB，令金属/玻璃/冰面拥有真实天光反射） */
  private getOrCreateEnv(themeId: ThemeId): THREE.Texture {
    const cached = this.envCache.get(themeId);
    if (cached) return cached.texture;

    const palette = THEMES[themeId];
    const envScene = new THREE.Scene();

    const domeGeo = new THREE.SphereGeometry(20, 16, 12);
    const pos = domeGeo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(palette.skyTop);
    const midC = new THREE.Color(palette.skyMid);
    const botC = new THREE.Color(palette.hemiGround);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 20; // -1..1
      if (y >= 0) {
        c.copy(midC).lerp(topC, Math.pow(y, 0.7));
      } else {
        c.copy(midC).lerp(botC, Math.min(1, -y * 1.4));
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // 天空太阳亮斑（为高光金属和冰面提供真实太阳反射高光点）
    const sunOrbGeo = new THREE.SphereGeometry(2.6, 10, 10);
    const sunOrbMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
    const sunOrb = new THREE.Mesh(sunOrbGeo, sunOrbMat);
    sunOrb.position.set(10, 13, 8);
    envScene.add(sunOrb);

    const rt = this.pmremGenerator.fromScene(envScene, 0.04);
    domeGeo.dispose();
    domeMat.dispose();
    sunOrbGeo.dispose();
    sunOrbMat.dispose();

    // 控制缓存上限：只保留当前主题环境贴图，避免切 6 个章节后累积 6 份显存！
    for (const oldRt of this.envCache.values()) {
      oldRt.dispose();
    }
    this.envCache.clear();
    this.envCache.set(themeId, rt);
    return rt.texture;
  }

  loadLevel(level: LevelDef, state: WorldState, playIntro = true): void {
    this.currentLevel = level;
    const themeChanged = this.currentTheme !== level.theme;
    this.applyTheme(level.theme);
    this.boardRenderer.build(level, state);
    if (themeChanged || this.backdropGroup.children.length === 0) {
      this.buildRealisticBackdrop(level);
    } else {
      this.recenterBackdrop(level);
    }
    this.clearParticles();
    this.fitCameraToLevel(level);

    if (playIntro) {
      this.introProgress = 0;
      this.sanctuaryRoot.position.y = -0.58;
      this.cubeRenderer.playIntroDrop(state.pos, state.faces);
    } else {
      this.introProgress = 1;
      this.sanctuaryRoot.position.y = 0;
      this.cubeRenderer.snapTo(state.pos, state.faces);
    }
  }

  private applyTheme(themeId: ThemeId): void {
    this.currentTheme = themeId;
    const palette = THEMES[themeId];
    // 适中大气透视雾（0.011），让远山与云海清晰留出景深层次而不被洗成白雾
    this.scene.fog = new THREE.FogExp2(palette.fogColor, 0.011);
    this.scene.environment = this.getOrCreateEnv(themeId);

    this.sunLight.color.setHex(palette.sunColor);
    this.rimLight.color.setHex(palette.rimColor);
    this.ambientLight.color.setHex(palette.ambientColor);
    this.hemiLight.groundColor.setHex(palette.hemiGround);

    (this.moteMesh.material as THREE.MeshBasicMaterial).color.setHex(palette.moteColor);
    (this.cloudMesh.material as THREE.MeshBasicMaterial).color.setHex(palette.cloudColor);

    this.container.style.background = `
      radial-gradient(circle at 76% 18%, ${palette.sunOrbColor} 0%, rgba(255,255,255,0) 34%),
      linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyMid} 46%, ${palette.skyBottom} 100%)
    `;
  }

  private recenterBackdrop(level: LevelDef): void {
    const cx = (level.width - 1) / 2;
    const cz = (level.height - 1) / 2;
    this.backdropGroup.position.set(cx, 0, cz);
  }

  /**
   * 构建写实远山云海与风化石质遗迹远景（全场景合批，仅 4 个 Draw Calls！）：
   * 1. 近/远两层程序化自然山脉岭脊（带山体高程岩层与晨雾顶点着色）
   * 2. 远景石质古渡槽拱桥与风化阶梯岩塔（InstancedMesh 合批）
   * 3. 飘荡山谷的 10 层柔羽雾云（InstancedMesh 合批）
   */
  private buildRealisticBackdrop(level: LevelDef): void {
    while (this.backdropGroup.children.length > 0) {
      this.backdropGroup.remove(this.backdropGroup.children[0]!);
    }
    for (const d of this.backdropDisposables) d.dispose();
    this.backdropDisposables = [];

    const palette = THEMES[level.theme];
    const cx = (level.width - 1) / 2;
    const cz = (level.height - 1) / 2;
    this.backdropGroup.position.set(cx, 0, cz);

    // 1) 两层自然写实连绵远山岭脊（顶部锐利受光峰脊，底部柔羽雾隐消融进山谷云海，零硬切边）
    const fadeCanvas = document.createElement('canvas');
    fadeCanvas.width = 4;
    fadeCanvas.height = 64;
    const fCtx = fadeCanvas.getContext('2d')!;
    const fGrad = fCtx.createLinearGradient(0, 0, 0, 64);
    fGrad.addColorStop(0.0, '#ffffff');
    fGrad.addColorStop(0.46, '#ffffff');
    fGrad.addColorStop(0.76, '#585858');
    fGrad.addColorStop(1.0, '#000000');
    fCtx.fillStyle = fGrad;
    fCtx.fillRect(0, 0, 4, 64);
    const mountainAlphaTex = new THREE.CanvasTexture(fadeCanvas);
    mountainAlphaTex.needsUpdate = true;
    this.backdropDisposables.push(mountainAlphaTex);

    const buildMountainRange = (
      distZ: number,
      widthSpan: number,
      baseY: number,
      peakHeight: number,
      segments: number,
      seed: number,
      rangeHex: number,
      opacity: number,
      renderOrder: number,
    ) => {
      const geo = new THREE.PlaneGeometry(widthSpan, peakHeight, segments, 6);
      const pos = geo.attributes.position!;
      const colors = new Float32Array(pos.count * 3);
      const ridgeCol = new THREE.Color(rangeHex);
      const sunlitCol = new THREE.Color(palette.floorTop);
      const baseFogCol = new THREE.Color(palette.fogColor);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const tH = (vy + peakHeight / 2) / peakHeight;
        const normX = vx / (widthSpan * 0.5);
        const curveZ = -distZ + normX * normX * 4.5;
        // 中央略低形成“山谷山口”烘托浮空圣殿，两侧群峰自然舒展
        const valleyDip = 0.74 + Math.min(0.42, Math.abs(normX) * 0.52);
        const ridge =
          Math.sin(vx * 0.22 + seed) * 0.36 +
          Math.sin(vx * 0.54 + seed * 2.1) * 0.22 +
          Math.cos(vx * 1.12 + seed * 0.7) * 0.1;
        const shapedY = baseY + tH * peakHeight * valleyDip * (0.56 + ridge * 0.46);
        const jitterZ = Math.sin(vx * 0.8 + vy * 0.6) * 0.85 * tH;

        pos.setXYZ(i, vx, shapedY, curveZ + jitterZ);

        tmp.copy(baseFogCol).lerp(ridgeCol, Math.pow(tH, 0.5) * 0.92);
        if (tH > 0.74) {
          tmp.lerp(sunlitCol, (tH - 0.74) * 1.35);
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        alphaMap: mountainAlphaTex,
        transparent: true,
        opacity,
        depthWrite: false,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      });
      this.backdropDisposables.push(geo, mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = renderOrder;
      this.backdropGroup.add(mesh);
    };

    // 远近双层山脉：近景峰峦稳托棋盘后方、远景淡雾群峰轻隐天际，底部全部柔和融雾
    buildMountainRange(31, 66, -32.0, 13.0, 32, 4.7, palette.mountainFar, 0.78, -2);
    buildMountainRange(20, 50, -28.0, 10.0, 28, 1.3, palette.mountainNear, 0.94, -1);

    // 2) 深谷左右两翼风化石质方尖遗迹（仅点缀两侧山谷纵深，中央与顶部天际 100% 通透纯净）
    const rockColGeo = new THREE.CylinderGeometry(0.22, 0.44, 4.4, 7);
    const rockMat = new THREE.MeshStandardMaterial({
      color: palette.monumentColor,
      roughness: 0.88,
      flatShading: true,
    });
    const archBeamGeo = new THREE.BoxGeometry(2.1, 0.2, 0.32);
    const archMat = new THREE.MeshStandardMaterial({
      color: palette.wallTop,
      roughness: 0.82,
    });
    this.backdropDisposables.push(rockColGeo, rockMat, archBeamGeo, archMat);

    const cragSpecs: readonly [number, number, number, number, number][] = [
      [-9.6, -12.6, -7.8, 0.92, 0.4],
      [-7.8, -13.1, -8.1, 0.82, 1.2],
      [8.0, -12.4, -7.6, 0.92, 2.1],
      [9.8, -12.9, -8.0, 0.8, 0.7],
      [-11.2, -14.8, -12.2, 0.96, 0.9],
      [11.4, -14.5, -12.0, 0.94, 1.7],
    ];
    const cragInst = new THREE.InstancedMesh(rockColGeo, rockMat, cragSpecs.length);
    cragSpecs.forEach(([x, y, z, s, ry], idx) => {
      this.tmpDummy.position.set(x, y, z);
      this.tmpDummy.rotation.set(0, ry, 0);
      this.tmpDummy.scale.set(s, s, s);
      this.tmpDummy.updateMatrix();
      cragInst.setMatrixAt(idx, this.tmpDummy.matrix);
    });
    cragInst.instanceMatrix.needsUpdate = true;
    this.backdropGroup.add(cragInst);

    const bridges: readonly [number, number, number, number][] = [
      [-8.7, -10.8, -7.95, 0.08],
      [8.9, -10.65, -7.8, -0.09],
    ];
    const archInst = new THREE.InstancedMesh(archBeamGeo, archMat, bridges.length);
    bridges.forEach(([x, y, z, ry], idx) => {
      this.tmpDummy.position.set(x, y, z);
      this.tmpDummy.rotation.set(0, ry, 0);
      this.tmpDummy.scale.set(1, 1, 1);
      this.tmpDummy.updateMatrix();
      archInst.setMatrixAt(idx, this.tmpDummy.matrix);
    });
    archInst.instanceMatrix.needsUpdate = true;
    this.backdropGroup.add(archInst);

    // 3) 10 层漂浮在圣殿下方的山谷柔雾云海
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const idx = i * 5;
      this.cloudData[idx] = cx + ((i % 5) - 2) * 3.8 + (Math.random() - 0.5) * 1.4;
      this.cloudData[idx + 1] = -4.6 - (i % 3) * 1.45;
      this.cloudData[idx + 2] = cz - 3.6 - Math.floor(i / 2) * 2.4;
      this.cloudData[idx + 3] = 0.95 + (i % 4) * 0.34;
      this.cloudData[idx + 4] = i * 0.95;
    }

    // 4) 初始化 28 枚空气微光尘粒位置
    for (let i = 0; i < MOTE_COUNT; i++) {
      const idx = i * 4;
      this.moteBase[idx] = cx + (Math.random() - 0.5) * (level.width + 6.0);
      this.moteBase[idx + 1] = -1.4 + Math.random() * 4.8;
      this.moteBase[idx + 2] = cz + (Math.random() - 0.5) * (level.height + 6.0);
      this.moteBase[idx + 3] = Math.random() * Math.PI * 2;
      this.moteSpeed[i] = 0.22 + Math.random() * 0.34;
    }
  }

  fitCameraToLevel(level: LevelDef): void {
    const cx = (level.width - 1) / 2;
    const cz = (level.height - 1) / 2;

    const aspect = Math.max(0.4, this.camera.aspect);
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);

    const pitchRad = THREE.MathUtils.degToRad(55.5);
    // 透视补偿：最靠近镜头的前排格子距离比中心更近，按前排实际宽度留足左右安全留白（杜绝窄屏裁切）
    const frontAdvance = (level.height * 0.5) * Math.cos(pitchRad);
    const requiredDistW = (level.width + 1.55) / (2 * Math.tan(hFovRad / 2)) + frontAdvance;
    const requiredDistH = (level.height + 3.8) / (2 * Math.tan(vFovRad / 2));
    const dist = Math.max(13.2, requiredDistW, requiredDistH);

    const camY = Math.sin(pitchRad) * dist;
    const camZOffset = Math.cos(pitchRad) * dist;

    // 居中微偏下，为底部 Apple Liquid Glass 操控坞与顶部动态岛留出黄金视觉留白
    const lookZ = cz + 0.62;
    this.baseCameraLook.set(cx, 0, lookZ);
    this.baseCameraPos.set(cx, camY, lookZ + camZOffset);

    this.camera.position.copy(this.baseCameraPos);
    this.camera.lookAt(this.baseCameraLook);

    const halfSpan = Math.max(level.width, level.height) * 0.65 + 1.6;
    const sc = this.sunLight.shadow.camera;
    sc.left = -halfSpan;
    sc.right = halfSpan;
    sc.top = halfSpan;
    sc.bottom = -halfSpan;
    sc.updateProjectionMatrix();

    this.sunLight.position.set(cx + 6.8, 13.8, cz + 7.2);
    this.sunLight.target.position.set(cx, 0, cz);
    this.sunLight.target.updateMatrixWorld();
  }

  setTitleShowcase(active: boolean): void {
    this.titleShowcase = active;
  }

  setHighDpi(enabled: boolean): void {
    this.highDpi = enabled;
    const cap = enabled ? 2 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.handleResize();
  }

  triggerShake(intensity = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  /** 零 GC 粒子发射：直接写入预分配池与 InstancedMesh 实例颜色 */
  spawnBurst(
    pos: GridPos,
    colorHex: number,
    count = 14,
    options?: { spread?: number; upSpeed?: number; gravity?: number; yOffset?: number },
  ): void {
    const spread = options?.spread ?? 2.4;
    const upSpeed = options?.upSpeed ?? 3.6;
    const gravity = options?.gravity ?? 9.5;
    const yOffset = options?.yOffset ?? 0.25;
    this.tmpColor.setHex(colorHex);

    for (let k = 0; k < count; k++) {
      const i = this.pCursor;
      this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;

      this.pActive[i] = 1;
      const i3 = i * 3;
      this.pPos[i3] = pos.x + (Math.random() - 0.5) * 0.44;
      this.pPos[i3 + 1] = yOffset + Math.random() * 0.22;
      this.pPos[i3 + 2] = pos.y + (Math.random() - 0.5) * 0.44;

      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * spread;
      this.pVel[i3] = Math.cos(angle) * spd;
      this.pVel[i3 + 1] = upSpeed * (0.55 + Math.random() * 0.65);
      this.pVel[i3 + 2] = Math.sin(angle) * spd;

      this.pLife[i] = 0;
      this.pMaxLife[i] = 0.42 + Math.random() * 0.34;
      this.pGrav[i] = gravity;
      this.pScale[i] = 0.65 + Math.random() * 0.85;
      this.pRot[i * 2] = Math.random() * 3;
      this.pRot[i * 2 + 1] = Math.random() * 3;

      this.particleMesh.setColorAt(i, this.tmpColor);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private clearParticles(): void {
    this.pActive.fill(0);
    this.tmpDummy.scale.setScalar(0);
    this.tmpDummy.updateMatrix();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, this.tmpDummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  private handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.highDpi ? 2 : 1.5));
    this.renderer.setSize(width, height);
    if (this.currentLevel) this.fitCameraToLevel(this.currentLevel);
  };

  private handleVisibility = (): void => {
    this.paused = document.hidden;
    if (!this.paused) {
      this.lastTime = performance.now();
    }
  };

  private startLoop(): void {
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.paused) return;

      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;

      if (this.introProgress < 1) {
        this.introProgress = Math.min(1, this.introProgress + dt * 2.9);
        const eased = 1 - Math.pow(1 - this.introProgress, 3);
        this.sanctuaryRoot.position.y = -0.58 * (1 - eased);
      }

      this.boardRenderer.update(dt, this.elapsed);
      this.cubeRenderer.update(dt, this.elapsed);
      this.updateCloudsAndMotes(dt);
      this.updateParticles(dt);

      const targetBlend = this.titleShowcase ? 1 : 0;
      this.titleBlend += (targetBlend - this.titleBlend) * Math.min(1, dt * 4.2);

      const breathX = Math.sin(this.elapsed * 0.42) * 0.05;
      const breathY = Math.cos(this.elapsed * 0.34) * 0.035;

      if (this.titleBlend > 0.002) {
        // 开始界面活态 3D 展示：围绕圣殿中心缓慢轻摆，呈现纪念碑谷式立体封面
        const offX = this.baseCameraPos.x - this.baseCameraLook.x;
        const offZ = this.baseCameraPos.z - this.baseCameraLook.z;
        const radius = Math.hypot(offX, offZ);
        const baseAngle = Math.atan2(offX, offZ);
        const orbitAngle = baseAngle + Math.sin(this.elapsed * 0.28) * 0.24 * this.titleBlend;
        const zoomFactor = 1 + 0.08 * this.titleBlend;
        const camX = this.baseCameraLook.x + Math.sin(orbitAngle) * radius * zoomFactor + breathX;
        const camZ = this.baseCameraLook.z + Math.cos(orbitAngle) * radius * zoomFactor;
        const camY = this.baseCameraPos.y + 0.55 * this.titleBlend + breathY;
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(
          this.baseCameraLook.x,
          0.18 * this.titleBlend,
          this.baseCameraLook.z + 0.18 * this.titleBlend,
        );
      } else {
        if (this.shakeIntensity > 0.002) {
          this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.88);
          this.camera.position.set(
            this.baseCameraPos.x + breathX + (Math.random() - 0.5) * this.shakeIntensity,
            this.baseCameraPos.y + breathY + (Math.random() - 0.5) * this.shakeIntensity,
            this.baseCameraPos.z,
          );
        } else {
          this.camera.position.set(
            this.baseCameraPos.x + breathX,
            this.baseCameraPos.y + breathY,
            this.baseCameraPos.z,
          );
        }
        this.camera.lookAt(this.baseCameraLook);
      }

      const tRenderStart = performance.now();
      this.renderer.render(this.scene, this.camera);
      const frameCost = performance.now() - tRenderStart;
      this.frameMsSamples.push(frameCost);
      if (this.frameMsSamples.length > 60) this.frameMsSamples.shift();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateCloudsAndMotes(dt: number): void {
    // 柔雾云海面向摄像机平缓飘移
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const idx = i * 5;
      const bx = this.cloudData[idx]!;
      const by = this.cloudData[idx + 1]!;
      const bz = this.cloudData[idx + 2]!;
      const sc = this.cloudData[idx + 3]!;
      const ph = this.cloudData[idx + 4]!;
      this.tmpDummy.position.set(
        bx + Math.sin(this.elapsed * 0.12 + ph) * 1.6,
        by + Math.sin(this.elapsed * 0.3 + ph) * 0.14,
        bz,
      );
      this.tmpDummy.rotation.set(-0.55, 0, 0);
      this.tmpDummy.scale.set(sc, sc * 0.85, 1);
      this.tmpDummy.updateMatrix();
      this.cloudMesh.setMatrixAt(i, this.tmpDummy.matrix);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MOTE_COUNT; i++) {
      const idx = i * 4;
      let y = this.moteBase[idx + 1]! + this.moteSpeed[i]! * dt;
      if (y > 3.8) y = -1.5;
      this.moteBase[idx + 1] = y;
      const ph = this.moteBase[idx + 3]!;
      this.tmpDummy.position.set(
        this.moteBase[idx]! + Math.sin(this.elapsed * 0.65 + ph) * 0.34,
        y,
        this.moteBase[idx + 2]! + Math.cos(this.elapsed * 0.52 + ph) * 0.34,
      );
      this.tmpDummy.rotation.set(this.elapsed * 0.8 + ph, this.elapsed * 1.2 + ph, 0);
      this.tmpDummy.scale.setScalar(0.65 + Math.sin(this.elapsed * 2 + ph) * 0.25);
      this.tmpDummy.updateMatrix();
      this.moteMesh.setMatrixAt(i, this.tmpDummy.matrix);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pActive[i] === 0) continue;
      anyChanged = true;
      const life = this.pLife[i]! + dt;
      const maxL = this.pMaxLife[i]!;
      if (life >= maxL) {
        this.pActive[i] = 0;
        this.tmpDummy.scale.setScalar(0);
        this.tmpDummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.tmpDummy.matrix);
        continue;
      }
      this.pLife[i] = life;
      const i3 = i * 3;
      this.pVel[i3 + 1] = this.pVel[i3 + 1]! - this.pGrav[i]! * dt;
      this.pPos[i3] = this.pPos[i3]! + this.pVel[i3]! * dt;
      this.pPos[i3 + 1] = this.pPos[i3 + 1]! + this.pVel[i3 + 1]! * dt;
      this.pPos[i3 + 2] = this.pPos[i3 + 2]! + this.pVel[i3 + 2]! * dt;

      const r2 = i * 2;
      this.pRot[r2] = this.pRot[r2]! + dt * 5;
      this.pRot[r2 + 1] = this.pRot[r2 + 1]! + dt * 4;

      const ratio = 1 - life / maxL;
      this.tmpDummy.position.set(this.pPos[i3]!, this.pPos[i3 + 1]!, this.pPos[i3 + 2]!);
      this.tmpDummy.rotation.set(this.pRot[r2]!, this.pRot[r2 + 1]!, 0);
      this.tmpDummy.scale.setScalar(Math.max(0.01, ratio * this.pScale[i]!));
      this.tmpDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.tmpDummy.matrix);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  getPerfStats() {
    const info = this.renderer.info;
    const shadowPx = this.sunLight.shadow.mapSize.x * this.sunLight.shadow.mapSize.y;
    const seenTex = new Set<THREE.Texture>();
    this.scene.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        for (const tex of [std.map, std.bumpMap, std.roughnessMap, std.normalMap, std.alphaMap]) {
          if (tex) seenTex.add(tex);
        }
      }
    });
    if (this.scene.environment) seenTex.add(this.scene.environment);
    let texBytes = 0;
    for (const tex of seenTex) {
      const img = tex.image as { width?: number; height?: number } | undefined;
      const w = img?.width ?? 256;
      const h = img?.height ?? 256;
      texBytes += w * h * 4 * (tex.generateMipmaps ? 1.33 : 1);
    }
    const shadowBytes = shadowPx * 4;
    const avgFrameMs =
      this.frameMsSamples.length > 0
        ? this.frameMsSamples.reduce((a, b) => a + b, 0) / this.frameMsSamples.length
        : 0;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      activeTextures: seenTex.size,
      textureVramMB: +(texBytes / 1048576).toFixed(2),
      shadowVramMB: +(shadowBytes / 1048576).toFixed(2),
      totalEstVramMB: +((texBytes + shadowBytes) / 1048576).toFixed(2),
      shadowSize: `${this.sunLight.shadow.mapSize.x}x${this.sunLight.shadow.mapSize.y}`,
      pixelRatio: +this.renderer.getPixelRatio().toFixed(2),
      avgRenderCpuMs: +avgFrameMs.toFixed(3),
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    for (const d of this.backdropDisposables) d.dispose();
    for (const rt of this.envCache.values()) rt.dispose();
    this.envCache.clear();
    this.pmremGenerator.dispose();
    this.cloudTex.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.moteMesh.geometry.dispose();
    (this.moteMesh.material as THREE.Material).dispose();
    this.cloudMesh.geometry.dispose();
    (this.cloudMesh.material as THREE.Material).dispose();
    this.boardRenderer.dispose();
    this.cubeRenderer.dispose();
    this.materialBank.dispose();
    this.renderer.dispose();
  }
}
