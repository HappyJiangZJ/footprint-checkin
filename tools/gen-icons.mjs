// 生成 PWA 图标（纯 Node 实现，无第三方依赖）
// 重新生成：node tools/gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------- PNG 编码（RGBA8） ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(px, w, h) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    px.copy ? px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
      : raw.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- 图标绘制（512 坐标系，4x4 超采样抗锯齿） ----------
const BG = [15, 160, 140];     // #0fa08c
const INNER = [9, 106, 93];    // 深青绿
const HEAD = { x: 256, y: 222, r: 120 };
const TRI = [{ x: 168, y: 302 }, { x: 344, y: 302 }, { x: 256, y: 476 }];
const HOLE = { x: 256, y: 222, r: 55 };

const inCircle = (p, c) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= c.r ** 2;

function inTri(p, [a, b, c]) {
  const s1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const s2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
  const s3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

function sampleIcon(x, y) {
  const p = { x, y };
  const isPin = inCircle(p, HEAD) || inTri(p, TRI);
  if (!isPin) return 0; // 背景
  return inCircle(p, HOLE) ? 2 : 1; // 2 = 内孔
}

function makeIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const N = 4; // 每像素 4x4 子采样
  for (let iy = 0; iy < size; iy++) {
    for (let ix = 0; ix < size; ix++) {
      let covPin = 0;
      let covHole = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const v = sampleIcon(((ix + (sx + 0.5) / N) / size) * 512, ((iy + (sy + 0.5) / N) / size) * 512);
          if (v === 1) covPin++;
          else if (v === 2) covHole++;
        }
      }
      const total = N * N;
      const aPin = covPin / total;
      const aHole = covHole / total;
      const mix = (base, over, a) => base.map((b, i) => Math.round(b * (1 - a) + over[i] * a));
      let c = mix(BG, [255, 255, 255], aPin);
      c = mix(c, INNER, aHole);
      const o = (iy * size + ix) * 4;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
  }
  return px;
}

// ---------- 输出 ----------
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(outDir, { recursive: true });
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  const file = join(outDir, name);
  writeFileSync(file, encodePNG(makeIcon(size), size, size));
  console.log(`generated: ${file} (${size}x${size})`);
}
