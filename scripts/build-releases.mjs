import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const RELEASE = path.join(ROOT, 'release');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;

const TARGETS = [
  {
    id: 'web-itch',
    zipName: `faceroll-v${VERSION}-web-itch.zip`,
    defaultEnglish: false,
    headInject: '',
    note: '纯净 Web / PWA / itch.io / Cloudflare Pages / GitHub Pages 通用版（中英自适应，无第三方广告脚本）',
  },
  {
    id: 'crazygames',
    zipName: `faceroll-v${VERSION}-crazygames.zip`,
    defaultEnglish: true,
    headInject:
      '    <script>globalThis.__FACEROLL_DEFAULT_LOCALE__="en";</script>\n' +
      '    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n',
    note: 'CrazyGames 专版（强制默认英文 + 官方 SDK v3，自动启用激励视频与 3 分钟防打扰插屏）',
  },
  {
    id: 'poki',
    zipName: `faceroll-v${VERSION}-poki.zip`,
    defaultEnglish: true,
    headInject:
      '    <script>globalThis.__FACEROLL_DEFAULT_LOCALE__="en";</script>\n' +
      '    <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n',
    note: 'Poki 专版（强制默认英文 + 官方 SDK v2，自动对接 rewardedBreak 与 commercialBreak）',
  },
];

// 标准 IEEE 802.3 CRC32 表（零依赖生成符合 ZIP APPNOTE 4.4.17.1 正斜杠规范的跨平台压缩包，适配 Linux CDN）
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir, baseDir = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, baseDir));
    } else {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      out.push({ rel, full });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function createPosixZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

console.log(`[pack:all] Building FaceRoll v${VERSION}...`);
execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });

fs.mkdirSync(RELEASE, { recursive: true });
const distFiles = collectFiles(DIST);

for (const t of TARGETS) {
  const zipEntries = distFiles.map(({ rel, full }) => {
    let data = fs.readFileSync(full);
    if (rel === 'index.html' && t.headInject) {
      let html = data.toString('utf8');
      if (!html.includes('</head>')) {
        throw new Error(`index.html missing </head> in ${t.id}`);
      }
      if (t.defaultEnglish) {
        html = html
          .replace('<html lang="zh-CN">', '<html lang="en">')
          .replace('<title>翻面方块 · 立体属性解谜</title>', '<title>FaceRoll · 3D Elemental Cube Puzzle</title>');
      }
      data = Buffer.from(html.replace('</head>', `${t.headInject}  </head>`), 'utf8');
    }
    return { name: rel, data };
  });

  const zipPath = path.join(RELEASE, t.zipName);
  fs.writeFileSync(zipPath, createPosixZipBuffer(zipEntries));

  const sizeKb = (fs.statSync(zipPath).size / 1024).toFixed(1);
  console.log(`[pack:all] ✓ ${t.zipName} (${sizeKb} KB) — ${t.note}`);
}

console.log('[pack:all] Done!');
