// Tiny Robot Coffee Buddy — one square PNG of the cutest tiny robot holding coffee.
// Procedural flat illustration, rendered pixel by pixel with Node stdlib only.
// Deterministic: fixed-seed PRNG, no network, no clock, no environment input.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const W = 1024, H = 1024;
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// ---- deterministic PRNG (mulberry32, fixed seed) ----
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261201);

// ---- palette (warm cozy) ----
const INK = [107, 66, 38];        // warm dark brown outline
const CREAM = [255, 248, 238];    // robot body
const CREAM_SH = [244, 226, 198]; // robot shading
const ORANGE = [242, 140, 40];    // robot accent
const ORANGE_D = [224, 110, 30];
const TERRA = [217, 108, 63];     // mug
const TERRA_D = [190, 84, 44];
const COFFEE = [74, 44, 26];
const LATTE = [245, 230, 208];
const PINK = [247, 168, 160];     // blush
const LEAF = [127, 169, 107];
const LEAF_D = [96, 138, 80];
const WOOD = [201, 138, 75];
const WOOD_D = [172, 112, 56];

// ---- pixel buffer (RGBA, opaque) ----
const buf = Buffer.alloc(W * H * 4);
function setPx(x, y, r, g, b, a) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  if (a === undefined || a >= 255) { buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255; return; }
  const s = a / 255, d = 1 - s;
  buf[i] = Math.round(r * s + buf[i] * d);
  buf[i + 1] = Math.round(g * s + buf[i + 1] * d);
  buf[i + 2] = Math.round(b * s + buf[i + 2] * d);
  buf[i + 3] = 255;
}
function px(c) { return c; }
function ellipse(cx, cy, rx, ry, c, a) {
  const r = c[0], g = c[1], b = c[2];
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      if (dx * dx + dy * dy <= 1) setPx(x, y, r, g, b, a);
    }
  }
}
function circle(cx, cy, rad, c, a) { ellipse(cx, cy, rad, rad, c, a); }
function distSeg(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = x0 + t * dx, qy = y0 + t * dy;
  return Math.hypot(px - qx, py - qy);
}
function thickLine(x0, y0, x1, y1, w, c, a) {
  const r = c[0], g = c[1], b = c[2];
  const x0i = Math.max(0, Math.floor(Math.min(x0, x1) - w)), x1i = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + w));
  const y0i = Math.max(0, Math.floor(Math.min(y0, y1) - w)), y1i = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + w));
  const hw = w / 2;
  for (let y = y0i; y <= y1i; y++)
    for (let x = x0i; x <= x1i; x++)
      if (distSeg(x, y, x0, y0, x1, y1) <= hw) setPx(x, y, r, g, b, a);
}
function wavyLine(x0, x1, yBase, amp, waveLen, phase, w, c, a) {
  let px = x0, py = yBase + Math.sin((x0 / waveLen) * Math.PI * 2 + phase) * amp;
  for (let x = x0 + 6; x <= x1; x += 6) {
    const y = yBase + Math.sin((x / waveLen) * Math.PI * 2 + phase) * amp;
    thickLine(px, py, x, y, w, c, a);
    px = x; py = y;
  }
}
function rect(x0, y0, x1, y1, c, a) {
  const r = c[0], g = c[1], b = c[2];
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) setPx(x, y, r, g, b, a);
}
// rounded rect via signed-distance function; outline drawn by calling with bigger size first
function roundRect(cx, cy, w, h, rad, c, a) {
  const r = c[0], g = c[1], b = c[2];
  const hw = w / 2, hh = h / 2;
  const x0 = Math.max(0, Math.floor(cx - hw)), x1 = Math.min(W - 1, Math.ceil(cx + hw));
  const y0 = Math.max(0, Math.floor(cy - hh)), y1 = Math.min(H - 1, Math.ceil(cy + hh));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const qx = Math.abs(x - cx) - (hw - rad);
      const qy = Math.abs(y - cy) - (hh - rad);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
      if (d <= 0) setPx(x, y, r, g, b, a);
    }
  }
}
// stroke along an elliptical arc (angles in radians)
function arcStroke(cx, cy, rx, ry, a0, a1, w, c, a) {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * 40));
  let px = cx + Math.cos(a0) * rx, py = cy + Math.sin(a0) * ry;
  for (let i = 1; i <= steps; i++) {
    const t = a0 + (a1 - a0) * (i / steps);
    const x = cx + Math.cos(t) * rx, y = cy + Math.sin(t) * ry;
    thickLine(px, py, x, y, w, c, a);
    px = x; py = y;
  }
}
function triangle(x0, y0, x1, y1, x2, y2, c, a) {
  const r = c[0], g = c[1], b = c[2];
  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const s = ((x - x0) * (y2 - y0) - (y - y0) * (x2 - x0)) / d;
      const t = ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / d;
      if (s >= 0 && t >= 0 && s + t <= 1) setPx(x, y, r, g, b, a);
    }
  }
}
function heart(cx, cy, s, c, a) {
  circle(cx - s * 0.36, cy - s * 0.18, s * 0.38, c, a);
  circle(cx + s * 0.36, cy - s * 0.18, s * 0.38, c, a);
  triangle(cx - s * 0.72, cy - s * 0.05, cx + s * 0.72, cy - s * 0.05, cx, cy + s * 0.85, c, a);
}
// outlined circle / ellipse: outline color slightly larger, then fill
function oCircle(cx, cy, rad, fill, ow) {
  circle(cx, cy, rad + ow, INK, 255);
  circle(cx, cy, rad, fill, 255);
}
function oEllipse(cx, cy, rx, ry, fill, ow) {
  ellipse(cx, cy, rx + ow, ry + ow, INK, 255);
  ellipse(cx, cy, rx, ry, fill, 255);
}
function oRoundRect(cx, cy, w, h, rad, fill, ow) {
  roundRect(cx, cy, w + ow * 2, h + ow * 2, rad + ow, INK, 255);
  roundRect(cx, cy, w, h, rad, fill, 255);
}

// ================= BACKGROUND =================
// warm cream vertical gradient
for (let y = 0; y < H; y++) {
  const t = y / H;
  const r = Math.round(255 - 18 * t), g = Math.round(243 - 42 * t), b = Math.round(224 - 74 * t);
  for (let x = 0; x < W; x++) setPx(x, y, r, g, b, 255);
}
// soft warm glow behind the robot
for (let k = 0; k < 30; k++) {
  const rad = 470 - k * 13;
  ellipse(512, 540, rad, rad * 0.94, [255, 214, 150], 6);
}

// ---- window, top left: warm sunset sky, sun, tiny hills ----
oRoundRect(200, 235, 270, 300, 26, [255, 226, 178], 7);
// sky inside window
roundRect(200, 235, 252, 282, 18, [255, 196, 120], 255);
circle(248, 180, 42, [255, 176, 66], 255);           // sun
circle(248, 180, 42, [255, 214, 130], 60);
ellipse(200, 366, 130, 28, [232, 150, 84], 255);     // low horizon hills
ellipse(200, 374, 130, 20, [214, 128, 66], 255);
rect(188, 222, 212, 248, [255, 248, 238], 255);       // mullions
rect(62, 222, 338, 248, [255, 248, 238], 255);
// window frame cross (drawn over sky)
thickLine(200, 96, 200, 374, 14, [255, 248, 238], 255);
thickLine(72, 235, 328, 235, 14, [255, 248, 238], 255);

// ---- bookshelf, right side: shelf + books ----
oRoundRect(856, 560, 210, 470, 18, [232, 196, 150], 7);
rect(766, 540, 946, 556, WOOD_D, 255);               // shelf plank
rect(766, 700, 946, 716, WOOD_D, 255);
// books row 1 (standing, muted warm colors)
const bookCols = [[196, 90, 66], [84, 130, 150], [150, 120, 70], [110, 150, 90], [180, 110, 140]];
let bx = 776;
for (let i = 0; i < 5; i++) {
  const bw = 28 + rand() * 10;
  rect(bx, 470 + (i % 2) * 8, bx + bw, 540, bookCols[i], 255);
  rect(bx, 470 + (i % 2) * 8, bx + bw, 482 + (i % 2) * 8, [255, 248, 238], 90);
  bx += bw + 5;
}
// books row 2 (stacked horizontally)
rect(780, 640, 900, 662, [84, 130, 150], 255);
rect(786, 662, 906, 684, [196, 90, 66], 255);
rect(780, 684, 894, 700, [150, 120, 70], 255);
// tiny plant on shelf
circle(892, 520, 16, TERRA, 255);
ellipse(892, 500, 8, 22, LEAF, 255);
ellipse(880, 506, 16, 8, LEAF_D, 255);
ellipse(904, 506, 16, 8, LEAF, 255);

// ---- table ----
rect(0, 830, W - 1, H - 1, WOOD, 255);
rect(0, 830, W - 1, 838, WOOD_D, 255);
for (let i = 0; i < 5; i++) {                        // wood grain
  const gy = 870 + i * 26 + rand() * 8;
  wavyLine(0, W - 1, gy, 3, 260, i * 1.7, 5, WOOD_D, 70);
}
// soft shadow under robot
ellipse(512, 872, 250, 30, [120, 70, 30], 70);

// ---- potted plant, left on table ----
oEllipse(150, 878, 62, 46, TERRA, 6);                // pot
ellipse(150, 862, 62, 18, TERRA_D, 255);
ellipse(118, 812, 26, 62, LEAF, 255);                // leaves
ellipse(150, 796, 28, 72, LEAF_D, 255);
ellipse(184, 812, 26, 62, LEAF, 255);
ellipse(150, 830, 20, 44, LEAF, 255);
// coffee beans on the table
function bean(cx, cy, s) {
  ellipse(cx, cy, s, s * 0.72, COFFEE, 255);
  arcStroke(cx, cy, s * 0.55, s * 0.4, -1.2, 1.2, 5, [30, 18, 10], 255);
}
bean(320, 920, 26);
bean(716, 930, 22);
bean(790, 896, 18);

// ================= ROBOT =================
// antenna
thickLine(512, 268, 512, 208, 14, INK, 255);
thickLine(512, 268, 512, 208, 8, ORANGE, 255);
oCircle(512, 192, 20, [255, 214, 90], 6);
circle(506, 186, 6, [255, 244, 190], 255);           // antenna bulb shine

// ears (headphone-like side discs)
oCircle(348, 400, 36, ORANGE, 7);
oCircle(676, 400, 36, ORANGE, 7);
circle(348, 400, 14, ORANGE_D, 255);
circle(676, 400, 14, ORANGE_D, 255);

// head: big rounded square, cream
oRoundRect(512, 400, 330, 290, 96, CREAM, 8);
// head side shading
ellipse(620, 520, 90, 40, CREAM_SH, 90);
// face plate: soft inner panel
roundRect(512, 408, 268, 220, 70, [255, 252, 246], 255);

// eyes: big, dark, happy (slightly upturned), with shine
oEllipse(452, 402, 36, 46, [58, 42, 32], 6);
oEllipse(572, 402, 36, 46, [58, 42, 32], 6);
circle(440, 386, 12, [255, 255, 255], 255);          // eye shine
circle(560, 386, 12, [255, 255, 255], 255);
circle(464, 420, 5, [255, 255, 255], 220);
circle(584, 420, 5, [255, 255, 255], 220);
// happy eyebrows (gentle arcs)
arcStroke(452, 348, 34, 16, Math.PI * 1.15, Math.PI * 1.85, 9, INK, 255);
arcStroke(572, 348, 34, 16, Math.PI * 1.15, Math.PI * 1.85, 9, INK, 255);
// blush cheeks
ellipse(398, 468, 32, 18, PINK, 200);
ellipse(626, 468, 32, 18, PINK, 200);
// smile: open happy mouth
arcStroke(512, 452, 46, 34, Math.PI * 0.15, Math.PI * 0.85, 10, INK, 255);
// tiny tongue inside smile
ellipse(512, 488, 20, 10, [240, 120, 110], 255);

// body: rounded, cream (kept clean — the mug covers the chest)
oRoundRect(512, 668, 350, 300, 92, CREAM, 8);
// body side shading
ellipse(630, 780, 70, 46, CREAM_SH, 80);

// arms: short stubs from the body sides to the hands, hugging the mug
thickLine(398, 692, 430, 736, 58, INK, 255);
thickLine(398, 692, 430, 736, 44, CREAM, 255);
thickLine(626, 692, 594, 736, 58, INK, 255);
thickLine(626, 692, 594, 736, 44, CREAM, 255);

// feet
oEllipse(438, 824, 58, 28, ORANGE, 7);
oEllipse(586, 824, 58, 28, ORANGE, 7);

// ================= COFFEE MUG (held with both hands) =================
// mug handle (right side): dark outline arc, then terracotta arc
arcStroke(636, 742, 44, 40, -Math.PI * 0.55, Math.PI * 0.55, 26, INK, 255);
arcStroke(636, 742, 44, 40, -Math.PI * 0.55, Math.PI * 0.55, 14, TERRA, 255);
// mug body
oRoundRect(512, 742, 210, 150, 34, TERRA, 8);
// mug cream band (inset so the mug outline stays intact)
rect(415, 720, 609, 764, LATTE, 255);
thickLine(411, 720, 411, 764, 8, INK, 255);          // restore side outlines
thickLine(613, 720, 613, 764, 8, INK, 255);
// mug shading + shine
ellipse(588, 800, 46, 22, TERRA_D, 110);
ellipse(452, 700, 26, 14, [255, 220, 180], 120);
// coffee surface
ellipse(512, 682, 82, 20, COFFEE, 255);
ellipse(512, 680, 82, 18, [96, 58, 34], 255);
// latte heart on the coffee
heart(512, 680, 16, LATTE, 255);

// hands: mitten circles gripping the mug sides
oCircle(424, 742, 34, CREAM, 7);
oCircle(600, 742, 34, CREAM, 7);
circle(416, 734, 8, CREAM_SH, 160);
circle(592, 734, 8, CREAM_SH, 160);

// ================= STEAM (thin soft wisps above the mug) =================
for (const sx of [478, 512, 546]) {
  for (let y = 664; y > 480; y -= 5) {
    const t = (664 - y) / 184;
    const cx = sx + Math.sin(y / 46 + sx) * (8 + t * 18);
    const alpha = Math.round(38 * (1 - t) + 6);
    circle(cx, y, 8 + t * 12, [255, 250, 240], alpha);
  }
}

// ================= FLOATING HEARTS (tiny, warm) =================
heart(782, 190, 20, [240, 120, 110], 230);
heart(836, 268, 14, [240, 120, 110], 200);
heart(180, 470, 13, [240, 120, 110], 180);

// ================= PNG encode: filter-0 rows, zlib deflate, CRC32 =================
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(b) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0;
  buf.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'entry.png'), png);
console.log('wrote entry.png', png.length, 'bytes');
