// Generates PWA / iOS icons without any dependency (pure JS rasterizer + zlib PNG encoder).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// geometry in unit square [0,1]
const nodes = [[0.5, 0.28], [0.27, 0.70], [0.73, 0.70]];
const hub = [0.5, 0.5];
const segs = [[nodes[0], hub], [hub, nodes[1]], [hub, nodes[2]], [nodes[1], nodes[2]]];
function distSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function shade(x, y, rounded) {
  // background gradient #2f6bff -> #5b3df5
  const t = (x + y) / 2;
  let r = 0x2f + (0x5b - 0x2f) * t, g = 0x6b + (0x3d - 0x6b) * t, b = 0xff + (0xf5 - 0xff) * t, a = 255;
  if (rounded) {
    const R = 0.22, cx = Math.min(Math.max(x, R), 1 - R), cy = Math.min(Math.max(y, R), 1 - R);
    if (Math.hypot(x - cx, y - cy) > R) a = 0;
  }
  const p = [x, y];
  let white = 0;
  for (const [a1, b1] of segs) if (distSeg(p, a1, b1) < (a1 === nodes[1] ? 0.018 : 0.034)) white = a1 === nodes[1] ? 0.55 : 1;
  for (const n of nodes) if (Math.hypot(x - n[0], y - n[1]) < 0.105) white = 1;
  if (Math.hypot(x - hub[0], y - hub[1]) < 0.055) white = 1;
  // inner dots
  for (const n of nodes) if (Math.hypot(x - n[0], y - n[1]) < 0.045) { r = 0x2f + 20; g = 0x6b; b = 0xff; white = 0; }
  if (white) { r = r + (255 - r) * white; g = g + (255 - g) * white; b = b + (255 - b) * white; }
  return [r, g, b, a];
}
function render(size, rounded = false) {
  const px = Buffer.alloc(size * size * 4);
  const S = 4;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0, 0];
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const c = shade((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size, rounded);
          acc[0] += c[0] * c[3]; acc[1] += c[1] * c[3]; acc[2] += c[2] * c[3]; acc[3] += c[3];
        }
      const i = (y * size + x) * 4;
      const A = acc[3] / (S * S);
      px[i] = acc[3] ? acc[0] / acc[3] : 0; px[i + 1] = acc[3] ? acc[1] / acc[3] : 0; px[i + 2] = acc[3] ? acc[2] / acc[3] : 0; px[i + 3] = A;
    }
  return png(size, px);
}
writeFileSync('public/apple-touch-icon.png', render(180));
writeFileSync('public/icon-192.png', render(192));
writeFileSync('public/icon-512.png', render(512));
writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6bff"/><stop offset="1" stop-color="#5b3df5"/></linearGradient></defs><rect width="32" height="32" rx="7" fill="url(#g)"/><g stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M16 9v7M16 16l-7 6M16 16l7 6"/></g><g fill="#fff"><circle cx="16" cy="9" r="3.2"/><circle cx="9" cy="22.4" r="3.2"/><circle cx="23" cy="22.4" r="3.2"/></g></svg>`);
console.log('icons written');
