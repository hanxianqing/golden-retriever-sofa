import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// Deny Everything: the golden retriever sofa cushion contest.
// A program that draws one editorial cartoon — a golden retriever sitting
// proudly in exploded sofa cushion fluff, denying everything — as a
// 1024x1024 PNG, using only Node built-ins: a tiny rasterizer plus a
// hand-rolled PNG encoder (zlib deflate + CRC32). No network, no files
// read, fully deterministic: two runs produce byte-identical output.

const W = 1024;
const H = 1024;
const img = new Uint8Array(W * H * 4);

type RGB = [number, number, number];
const C = {
  wall: [243, 226, 199] as RGB,
  floor: [200, 155, 106] as RGB,
  floorLine: [178, 132, 84] as RGB,
  baseboard: [224, 201, 160] as RGB,
  frame: [122, 74, 33] as RGB,
  frameInner: [168, 200, 160] as RGB,
  sun: [242, 201, 90] as RGB,
  sofaDark: [23, 63, 59] as RGB,
  sofa: [47, 107, 102] as RGB,
  sofaArm: [53, 111, 105] as RGB,
  cushion: [62, 125, 118] as RGB,
  cushionDark: [44, 96, 90] as RGB,
  outline: [58, 36, 22] as RGB,
  gold: [226, 166, 63] as RGB,
  goldDark: [201, 138, 43] as RGB,
  goldLight: [242, 192, 99] as RGB,
  muzzle: [246, 212, 138] as RGB,
  nose: [42, 35, 32] as RGB,
  white: [255, 255, 255] as RGB,
  fluffShade: [216, 216, 216] as RGB,
  shadow: [0, 0, 0] as RGB,
};

function setPixel(x: number, y: number, c: RGB): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const i = (yi * W + xi) * 4;
  img[i] = c[0];
  img[i + 1] = c[1];
  img[i + 2] = c[2];
  img[i + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, Math.ceil(y + h)); yy++) {
    for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, Math.ceil(x + w)); xx++) {
      setPixel(xx, yy, c);
    }
  }
}

function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: RGB,
  outline?: RGB,
  outlineW = 5,
): void {
  if (outline) {
    ellipse(cx, cy, rx + outlineW, ry + outlineW, outline);
  }
  for (let yy = Math.floor(cy - ry); yy <= Math.ceil(cy + ry); yy++) {
    for (let xx = Math.floor(cx - rx); xx <= Math.ceil(cx + rx); xx++) {
      const dx = (xx - cx) / rx;
      const dy = (yy - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPixel(xx, yy, fill);
    }
  }
}

function circle(cx: number, cy: number, r: number, fill: RGB, outline?: RGB): void {
  ellipse(cx, cy, r, r, fill, outline);
}

function poly(points: [number, number][], fill: RGB, outline?: RGB): void {
  // Outline: draw a slightly expanded copy is hard for polygons; instead
  // stroke the edges with thick dots after filling.
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) {
        setPixel(x, y, fill);
      }
    }
  }
  if (outline) {
    for (let i = 0; i < points.length; i++) {
      line(points[i], points[(i + 1) % points.length], outline, 5);
    }
  }
}

function line(a: [number, number], b: [number, number], c: RGB, w = 5): void {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) * 2 + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    circle(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, w / 2, c);
  }
}

function roundRect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: RGB,
  outline?: RGB,
): void {
  if (outline) {
    roundRect(x - 5, y - 5, w + 10, h + 10, r + 5, outline);
  }
  fillRect(x + r, y, w - 2 * r, h, fill);
  fillRect(x, y + r, w, h - 2 * r, fill);
  circle(x + r, y + r, r, fill);
  circle(x + w - r, y + r, r, fill);
  circle(x + r, y + h - r, r, fill);
  circle(x + w - r, y + h - r, r, fill);
}

function fluff(x: number, y: number, r: number): void {
  // One cartoon fluff puff: white blob with a grey shade crescent.
  circle(x, y, r, C.white, C.fluffShade);
  circle(x - r * 0.35, y + r * 0.35, r * 0.45, C.fluffShade);
  circle(x + r * 0.3, y - r * 0.3, r * 0.4, C.white);
}

// ---------------- scene ----------------
// Wall and floor.
fillRect(0, 0, W, 660, C.wall);
fillRect(0, 660, W, H - 660, C.floor);
fillRect(0, 648, W, 24, C.baseboard);
line([0, 648], [W, 648], C.outline, 3);
line([0, 672], [W, 672], C.outline, 3);
for (const y of [730, 810, 900, 985]) line([0, y], [W, y], C.floorLine, 3);

// Framed picture on the wall, top left.
roundRect(88, 92, 168, 128, 10, C.frame, C.outline);
fillRect(104, 108, 136, 96, C.frameInner);
circle(200, 140, 22, C.sun);
poly([[120, 204], [160, 160], [200, 204]], [90, 120, 80] as RGB);
poly([[170, 204], [205, 168], [240, 204]], [110, 140, 95] as RGB);

// Sofa shadow on the floor.
ellipse(512, 880, 430, 34, [120, 84, 52] as RGB);

// Sofa: backrest, seat base, armrests.
roundRect(108, 418, 808, 300, 26, C.sofa, C.outline);
roundRect(88, 656, 848, 200, 24, C.sofaDark, C.outline);
roundRect(88, 556, 104, 300, 22, C.sofaArm, C.outline);
roundRect(832, 556, 104, 300, 22, C.sofaArm, C.outline);

// Left cushion, intact.
roundRect(212, 560, 280, 132, 20, C.cushion, C.outline);
line([240, 596], [464, 596], C.cushionDark, 4);
line([240, 652], [464, 652], C.cushionDark, 4);

// Right cushion, burst open: tilted slab with a jagged torn edge.
poly(
  [
    [540, 560],
    [800, 548],
    [812, 640],
    [700, 700],
    [560, 690],
    [528, 620],
  ],
  C.cushion,
  C.outline,
);
poly(
  [
    [560, 560],
    [600, 600],
    [640, 556],
    [684, 596],
    [724, 552],
    [760, 590],
    [800, 548],
    [812, 640],
    [560, 640],
  ],
  C.cushionDark,
);

// Fluff burst above the torn cushion.
for (const [x, y, r] of [
  [660, 470, 46],
  [600, 500, 36],
  [730, 490, 40],
  [680, 420, 34],
  [620, 440, 28],
  [760, 440, 28],
  [560, 540, 26],
  [790, 530, 24],
  [700, 520, 30],
] as [number, number, number][]) {
  fluff(x, y, r);
}
// Fluff drifting across the sofa and floor.
for (const [x, y, r] of [
  [300, 700, 22],
  [420, 730, 18],
  [500, 690, 16],
  [860, 700, 20],
  [880, 780, 16],
  [240, 830, 18],
  [760, 900, 22],
  [180, 930, 20],
  [920, 940, 18],
  [420, 920, 16],
  [620, 950, 20],
  [340, 970, 16],
] as [number, number, number][]) {
  fluff(x, y, r);
}

// ---------------- the dog ----------------
// Tail curling up behind, wagging into the fluff.
for (const [x, y, r] of [
  [742, 780, 26],
  [772, 740, 24],
  [790, 690, 22],
  [792, 640, 20],
] as [number, number, number][]) {
  circle(x, y, r, C.gold, C.outline);
}
fluff(796, 612, 20);

// Body, haunch, chest.
ellipse(620, 770, 132, 148, C.gold, C.outline);
ellipse(516, 830, 74, 62, C.goldDark, C.outline);
ellipse(620, 806, 86, 108, C.goldLight);
// Front legs and paws planted in the fluff.
roundRect(556, 812, 44, 96, 18, C.gold, C.outline);
roundRect(640, 812, 44, 96, 18, C.gold, C.outline);
ellipse(578, 906, 32, 16, C.goldLight, C.outline);
ellipse(662, 906, 32, 16, C.goldLight, C.outline);

// Head, floppy ears, muzzle.
ellipse(520, 566, 40, 78, C.goldDark, C.outline);
ellipse(720, 566, 40, 78, C.goldDark, C.outline);
circle(620, 556, 106, C.gold, C.outline);
ellipse(620, 602, 56, 40, C.muzzle);
ellipse(620, 584, 27, 19, C.nose);
// Eyes glancing sideways — the look of a dog pretending nothing happened.
circle(580, 528, 17, C.white, C.outline);
circle(662, 528, 17, C.white, C.outline);
circle(588, 530, 8, C.nose);
circle(670, 530, 8, C.nose);
line([556, 496], [600, 488], C.outline, 5);
line([644, 488], [688, 496], C.outline, 5);
// Small smug smile.
line([600, 626], [612, 634], C.outline, 4);
line([612, 634], [628, 636], C.outline, 4);
line([628, 636], [642, 628], C.outline, 4);
// Fluff tufts stuck on the dog: crown, ear, paw — and one on the nose,
// the detail that gives the denial away.
fluff(620, 452, 18);
fluff(716, 500, 13);
fluff(664, 880, 13);
fluff(650, 596, 10);
// A torn fabric scrap on the seat, the last piece of evidence.
poly([[470, 860], [540, 846], [560, 872], [490, 884]], C.cushion, C.outline);
// A round rug in front of the sofa, catching the fallout.
ellipse(512, 968, 300, 30, [214, 170, 116] as RGB, C.outline);
ellipse(512, 968, 240, 20, [228, 188, 138] as RGB);

// ---------------- PNG encode ----------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0; // filter: none
  for (let x = 0; x < W; x++) {
    const si = (y * W + x) * 4;
    const di = y * (1 + W * 3) + 1 + x * 3;
    raw[di] = img[si];
    raw[di + 1] = img[si + 1];
    raw[di + 2] = img[si + 2];
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // color type: RGB
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
// Gate self-check: whole PNG, at most 1 MiB and 1024x1024.
if (png.length > 1048576) {
  throw new Error(`entry.png too large: ${png.length} bytes`);
}
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
