# 翻面方块（FaceRoll v1.0.0）上架发布指南

本项目已完成核心解谜玩法、原创动态多层次 Web Audio 配乐、实时 3D 开始界面、完整上架必备 UI（暂停、音量混音、画质切档、新手引导、荣誉战绩、适龄提示 8+、隐私声明与健康游戏忠告）以及 PWA 清单配置。

---

## 1. 生产构建命令

```bash
npm test      # 运行全部单元测试与 24 关/无尽 BFS 验算
npm run build # 输出静态发布包至 dist/（相对路径 base: './'，开箱即部署）
```

构建产物位于 `dist/`（总 gzip 体积约 **170 KB**，远低于微信/抖音小游戏 4 MB 主包红线）。

---

## 2. 各平台快速上架路线

### A. Web / PWA / itch.io / 网页试玩（零改造）
1. 直接上传 `dist/` 目录至任意静态托管（Cloudflare Pages / Vercel / 阿里云 OSS / itch.io HTML5）。
2. 已内置 `public/manifest.json`、`public/icon.svg` 及 `apple-mobile-web-app-capable`，手机浏览器支持一键「添加到主屏幕」全屏竖屏运行。
3. 支持深度直链参数：`?level=1..24` 直达指定关卡，`?mode=endless&floor=1` 直达无尽试炼；根路径 `/` 默认呈现实时 3D 开始界面。

### B. TapTap / Android APK / iOS（Capacitor WebView 封装）
1. 在独立打包壳工程接入 Capacitor，将 `webDir` 指向本项目的 `dist/`。
2. 锁定竖屏方向（`android:screenOrientation="portrait"`），开启硬件 WebGL 加速与安全区 `viewport-fit=cover`。
3. 商店合规前置项已在游戏内完备：
   - 封面显眼处与关于面板内置 **CADPA 8+ 适龄提示**
   - 内置 **完整健康游戏忠告** 与 **本地离线隐私保护声明**
   - 内置 **设置 → 重置全部游戏进度（双步防误触）** 与 **高清 2x / 省电 1.5x 画质切换**

### C. 微信 / 抖音 / 小红书小游戏适配要点
1. **存档适配器**：[src/core/storage.ts](src/core/storage.ts) 已抽象平台无关的 `StorageAdapter` 接口，上架小游戏只需在启动处注入 `wx.getStorageSync / wx.setStorageSync`（或 `tt.*` / `xhs.*`），全部核心逻辑零改动。
2. **音频适配**：Web / H5 / WebView 端由 [src/audio/soundEngine.ts](src/audio/soundEngine.ts) 在首次用户点击时自动解锁 `AudioContext` 播放原创多层次动态配乐；若小游戏真机环境需要兼容 `wx.createWebAudioContext()`，可在 `ensureContext()` 中优先检测 `wx.createWebAudioContext`。
3. **包体与性能**：主包远小于 4 MB，第 24 关实测 Draw Calls = **53**、估算总显存 = **13.22 MB**，支持后台标签页自动暂停渲染与 BGM 调度。
