// Pixel-art backdrop in an early battle-royale cartoon style: a storm-purple
// lakeside with a swirling vortex, a rocky plateau, chunky trees and stone
// ruins, all with bold dark outlines and flat cel shading. Drawn
// procedurally at 320x180 and scaled up with nearest-neighbour.
// Original art: nothing is traced from any game.

const W = 320;
const H = 180;
const HORIZON = 120;

type RGB = [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const P = {
  ink: hex("#1b1530"),
  sky0: hex("#3f8ff0"),
  sky1: hex("#5aa6f7"),
  sky2: hex("#7dbcfb"),
  sky3: hex("#a6d4fd"),
  cloud: hex("#ffffff"),
  cloudShade: hex("#cfe3f7"),
  storm0: hex("#3c1a7a"),
  storm1: hex("#5a2aa6"),
  storm2: hex("#7c45d1"),
  storm3: hex("#b48af0"),
  farHill: hex("#6aa8a0"),
  farHillDark: hex("#548f8a"),
  town0: hex("#7f8fb3"),
  town1: hex("#97a6c6"),
  townWin: hex("#5b6a8f"),
  grass0: hex("#3e9a3a"),
  grass1: hex("#57b846"),
  grass2: hex("#7fd259"),
  grass3: hex("#a8e46c"),
  leaf0: hex("#2f8a3a"),
  leaf1: hex("#47aa45"),
  leaf2: hex("#73cc55"),
  bark0: hex("#6b4223"),
  bark1: hex("#93602f"),
  wood0: hex("#a8642e"),
  wood1: hex("#c98443"),
  wood2: hex("#e6a95e"),
  roof0: hex("#b8423a"),
  roof1: hex("#de5a4a"),
  wallBlue0: hex("#4f86b8"),
  wallBlue1: hex("#6aa3d3"),
  window: hex("#ffe28a"),
  windowDark: hex("#3a3156"),
  busYellow0: hex("#e0a21c"),
  busYellow1: hex("#ffc93b"),
  busBlue0: hex("#2c6fd1"),
  busBlue1: hex("#4f95f2"),
  balloon0: hex("#2b63c4"),
  balloon1: hex("#3f86ee"),
  balloon2: hex("#8cc2ff"),
  tire: hex("#2a2638"),
  rock0: hex("#8d8aa3"),
  rock1: hex("#b6b3c9"),
  chest0: hex("#8a5426"),
  chest1: hex("#b5753a"),
  gold0: hex("#e3a51a"),
  gold1: hex("#ffd447"),
  gold2: hex("#fff2a8"),
  dirt: hex("#a87a4a"),
};

/** A drawing surface with alpha, so each object can get its own outline. */
class Layer {
  readonly px: (RGB | null)[];
  constructor() {
    this.px = new Array(W * H).fill(null);
  }
  set(x: number, y: number, c: RGB): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.px[y * W + x] = c;
  }
  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < W && y < H && this.px[y * W + x] !== null;
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /** Filled polygon (even-odd scanline). `shade` can vary colour per pixel. */
  poly(pts: [number, number][], shade: RGB | ((x: number, y: number) => RGB)): void {
    const ys = pts.map((p) => p[1]);
    const y0 = Math.floor(Math.min(...ys));
    const y1 = Math.ceil(Math.max(...ys));
    for (let y = y0; y <= y1; y++) {
      const cy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) {
          this.set(x, y, typeof shade === "function" ? shade(x, y) : shade);
        }
      }
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, shade: RGB | ((nx: number, ny: number) => RGB)): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, typeof shade === "function" ? shade(nx, ny) : shade);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
}

/** Composite a layer onto the base, adding a 1px comic outline around it. */
function stamp(base: Layer, layer: Layer, outline: RGB | null = P.ink): void {
  if (outline) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (layer.has(x, y)) continue;
        if (layer.has(x - 1, y) || layer.has(x + 1, y) || layer.has(x, y - 1) || layer.has(x, y + 1)) base.set(x, y, outline);
      }
    }
  }
  for (let i = 0; i < W * H; i++) {
    const c = layer.px[i];
    if (c) base.px[i] = c;
  }
}

function draw(base: Layer, fn: (l: Layer) => void, outline: RGB | null = P.ink): void {
  const l = new Layer();
  fn(l);
  stamp(base, l, outline);
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// ---------------------------------------------------------------- scenery

const Q = {
  sky0: hex("#2a0f66"),
  sky1: hex("#3b1784"),
  sky2: hex("#4e21a0"),
  sky3: hex("#6430bb"),
  sky4: hex("#7c44cf"),
  swirl0: hex("#8f5fe0"),
  swirl1: hex("#b08cf0"),
  swirl2: hex("#dccbff"),
  core: hex("#fff0fb"),
  coreGlow: hex("#ff9ce6"),
  far: hex("#6a4fa3"),
  pine0: hex("#1f5a3a"),
  pine1: hex("#2e7a48"),
  pine2: hex("#47995a"),
  cliff0: hex("#5c3622"),
  cliff1: hex("#7f4e2e"),
  cliff2: hex("#a26a3e"),
  cliff3: hex("#c78d58"),
  water0: hex("#3a1c80"),
  water1: hex("#4f2aa0"),
  water2: hex("#6c45c4"),
  shine: hex("#d6c2ff"),
  stone0: hex("#8f8aa6"),
  stone1: hex("#b5b0c9"),
  stone2: hex("#d4d0e2"),
};

const WATER_TOP = 136;

function sky(b: Layer): void {
  const bands = [Q.sky0, Q.sky1, Q.sky2, Q.sky3, Q.sky4];
  for (let y = 0; y < HORIZON; y++) {
    for (let x = 0; x < W; x++) {
      const t = y / HORIZON + 0.04 * Math.sin(x / 29 + y / 13);
      b.set(x, y, bands[Math.max(0, Math.min(bands.length - 1, Math.floor(t * bands.length)))]);
    }
  }
  // Storm vortex: broad flat spiral bands of cloud around a bright rift.
  const cx = 206;
  const cy = 44;
  for (let y = 0; y < HORIZON - 2; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / 1.5;
      const dy = (y - cy) / 0.6;
      const r = Math.hypot(dx, dy);
      if (r < 5 || r > 160) continue;
      const a = Math.atan2(dy, dx);
      const arm = Math.sin(a * 3 - Math.log(r) * 4.2);
      const fade = Math.max(0, 1 - r / 160) * (0.6 + 0.4 * Math.sin(r / 10));
      const v = (arm * 0.5 + 0.5) * fade * 1.3;
      if (v < 0.25) continue;
      b.set(x, y, v > 0.75 ? Q.swirl2 : v > 0.5 ? Q.swirl1 : Q.swirl0);
    }
  }
  // Rift.
  b.ellipse(cx, cy, 12, 5, (nx, ny) => (nx * nx + ny * ny < 0.3 ? Q.core : Q.coreGlow));
}

function stoneWall(b: Layer, x: number, gy: number, w: number, h: number): void {
  draw(b, (l) => {
    for (let y = 0; y < h; y++) {
      for (let i = 0; i < w; i++) {
        const mortar = y % 5 === 4 || (i + (Math.floor(y / 5) % 2) * 4) % 8 === 0;
        l.set(x + i, gy - h + y, y === 0 ? Q.stone2 : mortar ? Q.stone0 : Q.stone1);
      }
    }
  });
}

function pine(b: Layer, x: number, gy: number, h: number): void {
  draw(b, (l) => {
    l.rect(x - 1, gy - 3, 2, 3, P.bark0);
    // Three stacked tiers, each a flat-shaded triangle.
    for (let k = 0; k < 3; k++) {
      const by = gy - 3 - k * h * 0.28;
      const half = h * (0.34 - k * 0.08);
      const top = by - h * 0.45;
      l.poly(
        [
          [x - half, by],
          [x + half, by],
          [x, top],
        ],
        (px) => (px < x - half * 0.25 ? Q.pine2 : px > x + half * 0.3 ? Q.pine0 : Q.pine1),
      );
    }
  });
}

/** A chunky "broccoli" tree: twisting trunk, clustered canopy puffs,
 * each puff inked separately so the clusters read like a comic. */
function bigTree(b: Layer, x: number, gy: number, s: number, seed: number): void {
  const rand = rng(seed);
  const trunkH = s * 1.6;
  draw(b, (l) => {
    for (let y = 0; y < trunkH + s * 0.3; y++) {
      const sway = Math.sin(y / (s * 0.45)) * s * 0.14;
      const w = Math.max(2, s * 0.26 * (1 - (y / trunkH) * 0.5));
      for (let i = 0; i < w; i++) l.set(x + sway - w / 2 + i, gy - y, i < w * 0.4 ? P.bark1 : P.bark0);
    }
  });
  const cy = gy - trunkH - s * 0.35;
  const puffs: [number, number, number][] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rand() * 0.6;
    puffs.push([Math.cos(a) * 0.7, Math.sin(a) * 0.42 - 0.05, 0.5 + rand() * 0.18]);
  }
  puffs.push([0, -0.2, 0.75]);
  puffs.push([-0.15, -0.55, 0.5]);
  // Back puffs first (higher on screen), front puffs last.
  puffs.sort((p, q) => p[1] - q[1]);
  for (const [dx, dy, r] of puffs) {
    draw(b, (l) =>
      l.ellipse(x + dx * s, cy + dy * s, r * s, r * s * 0.8, (nx, ny) =>
        nx + ny * 1.2 > 0.55 ? P.leaf0 : nx + ny * 1.2 < -0.5 ? P.leaf2 : P.leaf1,
      ),
    );
  }
}

function farShore(b: Layer): void {
  for (let x = 0; x < W; x++) {
    const h = 6 + Math.round(3 * Math.sin(x / 23) + 2 * Math.sin(x / 9));
    for (let y = HORIZON - h; y < HORIZON; y++) b.set(x, y, Q.far);
  }
  for (let x = 0; x < W; x++) {
    for (let y = HORIZON; y < WATER_TOP; y++) {
      const d = y - HORIZON;
      b.set(x, y, d < 2 ? P.grass3 : d < 8 ? P.grass2 : P.grass1);
    }
    b.set(x, HORIZON - 1, P.ink);
  }
  stoneWall(b, 98, HORIZON + 2, 30, 16);
  stoneWall(b, 106, HORIZON - 14, 12, 6);
  stoneWall(b, 140, HORIZON + 4, 40, 9);
  pine(b, 138, HORIZON + 4, 26);
  pine(b, 128, HORIZON + 6, 16);
  bigTree(b, 166, HORIZON + 10, 8, 3);
  bigTree(b, 190, HORIZON + 12, 9, 9);
  pine(b, 214, HORIZON + 8, 20);
}

function plateau(b: Layer): void {
  const x0 = 222;
  const x1 = 312;
  const topY = 86;
  draw(b, (l) => {
    for (let x = x0; x < x1; x++) {
      const t = (x - x0) / (x1 - x0);
      const slope = t < 0.16 ? (0.16 - t) * 170 : t > 0.86 ? (t - 0.86) * 200 : 0;
      const top = Math.round(topY + 3 * Math.sin(t * 13) + slope);
      for (let y = top; y < WATER_TOP + 4; y++) {
        const strata = Math.floor((y + Math.sin(x / 7) * 2.5) / 6) % 3;
        const face = t < 0.16 ? 3 : t > 0.86 ? 0 : strata === 0 ? 2 : 1;
        let c = [Q.cliff0, Q.cliff1, Q.cliff2, Q.cliff3][face];
        if (y - top < 3) c = y - top === 0 ? P.grass3 : P.grass2;
        else if (strata !== Math.floor((y - 1 + Math.sin(x / 7) * 2.5) / 6) % 3) c = Q.cliff0;
        l.set(x, y, c);
      }
    }
  });
  pine(b, 238, topY + 2, 26);
  bigTree(b, 258, topY + 2, 10, 21);
  bigTree(b, 288, topY + 1, 9, 27);
  pine(b, 304, topY + 6, 18);
}

function lake(b: Layer): void {
  for (let y = WATER_TOP; y < H; y++) {
    const depth = (y - WATER_TOP) / (H - WATER_TOP);
    const srcY = Math.round(WATER_TOP - (y - WATER_TOP) * 1.5 - 1);
    const ripple = Math.round(Math.sin(y * 1.1) * (1 + depth * 2));
    for (let x = 0; x < W; x++) {
      const src = b.px[Math.max(0, srcY) * W + Math.min(W - 1, Math.max(0, x + ripple))] ?? Q.sky2;
      // Posterise the reflection into the water palette for a flat look.
      const lum = (src[0] * 0.3 + src[1] * 0.5 + src[2] * 0.2) / 255;
      b.set(x, y, lum > 0.5 ? Q.water2 : lum > 0.33 ? Q.water1 : Q.water0);
    }
  }
  const rand = rng(99);
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(rand() * W);
    const y = WATER_TOP + 3 + Math.floor(rand() * (H - WATER_TOP - 4));
    const len = 3 + Math.floor(rand() * 6);
    for (let k = 0; k < len; k++) b.set(x + k, y, Q.shine);
  }
  for (let x = 0; x < W; x++) b.set(x, WATER_TOP, P.ink);
}

function nearBank(b: Layer): void {
  draw(b, (l) => {
    for (let x = 0; x < 200; x++) {
      const t = x / 200;
      const top = Math.round(WATER_TOP - 8 + t * t * 56 + 2 * Math.sin(x / 9));
      for (let y = top; y < H; y++) {
        const d = y - top;
        let c = d < 2 ? P.grass3 : d < 14 ? P.grass2 : d < 30 ? P.grass1 : P.grass0;
        if (t > 0.5 && d >= 2 && d < 5) c = P.dirt;
        l.set(x, y, c);
      }
    }
  });
  const rand = rng(5);
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(rand() * 170);
    const t = x / 200;
    const top = Math.round(WATER_TOP - 8 + t * t * 56);
    const y = top + 5 + Math.floor(rand() * Math.max(1, H - top - 5));
    b.set(x, y, P.grass3);
    b.set(x - 1, y - 1, P.grass3);
    b.set(x + 1, y - 1, P.grass3);
  }
}

function boulder(b: Layer, x: number, gy: number, s: number): void {
  draw(b, (l) =>
    l.poly(
      [
        [x - s, gy],
        [x + s, gy],
        [x + s * 0.8, gy - s * 0.6],
        [x + s * 0.1, gy - s * 1.05],
        [x - s * 0.7, gy - s * 0.75],
      ],
      (px, py) => (px - x + (py - gy) * 1.2 < -s * 0.4 ? Q.stone2 : px - x > s * 0.35 ? Q.stone0 : Q.stone1),
    ),
  );
}

function chest(b: Layer, x: number, gy: number): void {
  // Glow rays behind the chest.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (let r = 9; r < 15; r++) {
      if ((r + k) % 2 === 0) b.set(x + 7 + Math.cos(a) * r, gy - 5 + Math.sin(a) * r * 0.7, P.gold2);
    }
  }
  draw(b, (l) => {
    l.rect(x, gy - 8, 14, 8, P.chest0);
    l.rect(x, gy - 8, 14, 3, P.chest1);
    l.poly(
      [
        [x - 1, gy - 8],
        [x + 15, gy - 8],
        [x + 13, gy - 12],
        [x + 1, gy - 12],
      ],
      P.chest1,
    );
    l.rect(x, gy - 9, 14, 1, P.gold0);
    l.rect(x + 6, gy - 10, 2, 4, P.gold1);
    l.rect(x, gy - 4, 1, 4, P.gold0);
    l.rect(x + 13, gy - 4, 1, 4, P.gold0);
  });
  b.set(x + 3, gy - 14, P.gold2);
  b.set(x + 12, gy - 15, P.gold2);
}

export function drawScene(canvas: HTMLCanvasElement): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const b = new Layer();
  sky(b);
  farShore(b);
  plateau(b);
  boulder(b, 132, WATER_TOP - 1, 5);
  lake(b);
  nearBank(b);
  bigTree(b, 62, 160, 22, 7);
  draw(b, (l) => l.ellipse(28, 160, 14, 9, (nx, ny) => (nx + ny > 0.4 ? P.leaf0 : nx + ny < -0.5 ? P.leaf2 : P.leaf1)));
  boulder(b, 10, 152, 9);
  boulder(b, 118, 164, 7);
  chest(b, 92, 162);

  const img = ctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const c = b.px[i] ?? Q.sky0;
    img.data[i * 4] = c[0];
    img.data[i * 4 + 1] = c[1];
    img.data[i * 4 + 2] = c[2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
