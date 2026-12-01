// Pixel-art backdrop: a storm-purple lakeside in the style of an early-era
// battle royale island. Everything is drawn procedurally at a low internal
// resolution and scaled up with nearest-neighbour, so every pixel stays crisp.
// Original art: no shapes are traced from any game.

const W = 320;
const H = 180;
const HORIZON = 112; // where the far shore meets the sky
const WATER_TOP = 128; // top edge of the lake

type RGB = [number, number, number];

const P = {
  sky0: hex("#1d0b45"),
  sky1: hex("#2e1066"),
  sky2: hex("#45188a"),
  sky3: hex("#5e25a8"),
  sky4: hex("#7a3cc4"),
  sky5: hex("#9658d6"),
  swirl0: hex("#8f63e0"),
  swirl1: hex("#b393f0"),
  swirl2: hex("#e2d4ff"),
  core: hex("#ffd6f4"),
  coreGlow: hex("#f08ad8"),
  farHill: hex("#5b3f8e"),
  farHillLight: hex("#6c4fa0"),
  ruin: hex("#a79fb8"),
  ruinDark: hex("#7d7592"),
  ruinLight: hex("#c9c2d8"),
  grass0: hex("#2f6a2a"),
  grass1: hex("#3f8a34"),
  grass2: hex("#58a83f"),
  grass3: hex("#7cc24e"),
  leaf0: hex("#2c5e26"),
  leaf1: hex("#3f7f33"),
  leaf2: hex("#5c9f3f"),
  leaf3: hex("#86bf55"),
  leaf4: hex("#b0d873"),
  pine0: hex("#1f4a2c"),
  pine1: hex("#2d6a3c"),
  pine2: hex("#448a4c"),
  bark0: hex("#5a3a1e"),
  bark1: hex("#80552b"),
  bark2: hex("#a87538"),
  cliff0: hex("#4d2f1f"),
  cliff1: hex("#6e4329"),
  cliff2: hex("#8f5a35"),
  cliff3: hex("#b07a4c"),
  rock0: hex("#6d6a7c"),
  rock1: hex("#8f8ca0"),
  rock2: hex("#b4b1c4"),
  dirt: hex("#7a5a3a"),
  water0: hex("#2a1658"),
  shine: hex("#c7a6ff"),
};

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// Ordered 4x4 Bayer matrix for pixel-art dithering between two colours.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

class Pixels {
  readonly data: Uint8ClampedArray;
  constructor(readonly img: ImageData) {
    this.data = img.data;
  }
  set(x: number, y: number, c: RGB): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = 255;
  }
  get(x: number, y: number): RGB {
    const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /** Filled ellipse; `shade(dx, dy)` picks the colour per pixel (normalised -1..1). */
  blob(cx: number, cy: number, rx: number, ry: number, shade: (nx: number, ny: number, x: number, y: number) => RGB | null): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1) {
          const c = shade(nx, ny, x, y);
          if (c) this.set(x, y, c);
        }
      }
    }
  }
}

/** Pick between a ramp of colours with ordered dithering at the boundaries. */
function ramp(colors: RGB[], t: number, x: number, y: number): RGB {
  const f = Math.min(0.9999, Math.max(0, t)) * (colors.length - 1);
  const i = Math.floor(f);
  return f - i > bayer(x, y) ? colors[Math.min(colors.length - 1, i + 1)] : colors[i];
}

function sky(px: Pixels): void {
  const bands = [P.sky0, P.sky1, P.sky2, P.sky3, P.sky4, P.sky5];
  for (let y = 0; y < HORIZON; y++) {
    for (let x = 0; x < W; x++) {
      const t = y / HORIZON + 0.05 * Math.sin(x / 23 + y / 11);
      px.set(x, y, ramp(bands, t, x, y));
    }
  }

  // The storm vortex: broad, soft spiral bands of cloud around a bright rift.
  const cx = 212;
  const cy = 46;
  for (let y = 0; y < HORIZON - 4; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / 1.45;
      const dy = (y - cy) / 0.62;
      const r = Math.hypot(dx, dy);
      if (r < 6 || r > 150) continue;
      const a = Math.atan2(dy, dx);
      // Spiral coordinate: constant along each arm.
      const arm = Math.sin(a * 3 - Math.log(r) * 4.2);
      const fade = Math.max(0, 1 - r / 150) * (0.55 + 0.45 * Math.sin(r / 9));
      const v = (arm * 0.5 + 0.5) * fade * 1.25;
      if (v < 0.22) continue;
      const c = v > 0.72 ? P.swirl2 : v > 0.48 ? P.swirl1 : P.swirl0;
      // Dither the outer edge of each band so it reads as soft cloud.
      if (v < 0.3 && bayer(x, y) > 0.5) continue;
      px.set(x, y, c);
    }
  }
  const rand = rng(7);
  // Wispy streaks across the sky.
  for (let k = 0; k < 14; k++) {
    const sx = rand() * W;
    const sy = 6 + rand() * 70;
    const len = 18 + rand() * 40;
    for (let i = 0; i < len; i++) {
      const x = sx + i;
      const y = sy + Math.sin(i / 7 + k) * 2;
      if (bayer(Math.round(x), Math.round(y)) < 0.55) px.set(x, y, i % 9 < 6 ? P.swirl0 : P.sky5);
    }
  }
  // Rift glow.
  px.blob(cx, cy, 13, 6, (nx, ny, x, y) => {
    const d = nx * nx + ny * ny;
    if (d < 0.18) return P.core;
    if (d < 0.5) return bayer(x, y) < 0.7 ? P.coreGlow : P.core;
    return bayer(x, y) < 0.35 ? P.coreGlow : null;
  });
}

function farLand(px: Pixels): void {
  // Distant rolling hills.
  for (let x = 0; x < W; x++) {
    const h = 8 + Math.round(4 * Math.sin(x / 31) + 3 * Math.sin(x / 13 + 1) + 2 * Math.sin(x / 5));
    for (let y = HORIZON - h; y < HORIZON + 2; y++) {
      px.set(x, y, y === HORIZON - h || (y < HORIZON - h + 3 && bayer(x, y) < 0.5) ? P.farHillLight : P.farHill);
    }
  }
  // Ruined stone walls and a mesa on the far shore.
  const wall = (x0: number, y0: number, w: number, h: number) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const brick = (y % 4 === 3) || ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 0);
        let c = brick ? P.ruinDark : P.ruin;
        if (y === 0) c = P.ruinLight;
        px.set(x0 + x, y0 + y, c);
      }
    }
  };
  wall(70, HORIZON - 14, 26, 14);
  wall(78, HORIZON - 20, 10, 6);
  wall(150, HORIZON - 9, 34, 9);
  wall(196, HORIZON - 7, 18, 7);
  // Ground line of the far shore.
  for (let x = 0; x < W; x++) {
    for (let y = HORIZON; y < WATER_TOP + 2; y++) {
      const t = (y - HORIZON) / (WATER_TOP - HORIZON);
      px.set(x, y, ramp([P.grass0, P.grass1, P.grass2], t, x, y));
    }
  }
}

function roundTree(px: Pixels, x: number, ground: number, size: number, seed: number): void {
  const rand = rng(seed);
  const trunkH = Math.round(size * 1.7);
  // Twisting trunk.
  for (let y = 0; y < trunkH; y++) {
    const sway = Math.round(Math.sin(y / (size * 0.35)) * size * 0.12);
    const w = Math.max(2, Math.round(size * 0.22 * (1 - y / trunkH) + 2));
    for (let i = 0; i < w; i++) {
      const c = i === 0 ? P.bark2 : i === w - 1 ? P.bark0 : P.bark1;
      px.set(x + sway - Math.floor(w / 2) + i, ground - y, c);
    }
  }
  // Canopy: overlapping puffs, lit from the upper left.
  const top = ground - trunkH;
  const puffs: [number, number, number][] = [[0, -size * 0.5, size * 1.0], [-size * 0.2, -size * 1.1, size * 0.6]];
  for (let k = 0; k < 6; k++) {
    const a = rand() * Math.PI * 2;
    puffs.push([Math.cos(a) * size * 0.7, -size * 0.55 + Math.sin(a) * size * 0.5, size * (0.45 + rand() * 0.25)]);
  }
  puffs.sort((p, q) => p[1] - q[1]);
  for (const [dx, dy, r] of puffs) {
    px.blob(x + dx, top + dy, r, r * 0.8, (nx, ny, gx, gy) => {
      const light = -nx * 0.55 - ny * 0.8; // -1..1
      const edge = nx * nx + ny * ny > 0.82;
      if (edge) return ny > 0 ? P.leaf0 : P.leaf1;
      return ramp([P.leaf0, P.leaf1, P.leaf2, P.leaf3, P.leaf4], 0.5 + light * 0.5, gx, gy);
    });
  }
}

function pine(px: Pixels, x: number, ground: number, h: number): void {
  for (let y = 0; y < 3; y++) px.set(x, ground - y, P.bark1);
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const half = Math.round((1 - t) * h * 0.32 + (y % 4 === 0 ? 1 : 0));
    for (let i = -half; i <= half; i++) {
      const c = i < -half / 3 ? P.pine2 : i > half / 2 ? P.pine0 : P.pine1;
      px.set(x + i, ground - 3 - y, c);
    }
  }
}

function rock(px: Pixels, x: number, y: number, r: number): void {
  px.blob(x, y, r, r * 0.65, (nx, ny, gx, gy) => {
    if (ny > 0.55) return null;
    const light = -nx * 0.6 - ny * 0.8;
    return ramp([P.rock0, P.rock1, P.rock2], 0.45 + light * 0.5, gx, gy);
  });
}

function cliff(px: Pixels): void {
  // A rocky plateau rising out of the lake on the right.
  const x0 = 228;
  const x1 = 306;
  const topY = 82;
  for (let x = x0; x < x1; x++) {
    const t = (x - x0) / (x1 - x0);
    const slope = t < 0.2 ? (0.2 - t) * 150 : t > 0.82 ? (t - 0.82) * 170 : 0;
    const top = topY + Math.round(3 * Math.sin(t * 11) + 2 * Math.sin(t * 29) + slope);
    for (let y = top; y < WATER_TOP + 6; y++) {
      const strata = Math.floor((y + Math.sin(x / 6) * 2) / 5) % 3;
      const shade = t < 0.2 ? 3 - (strata === 2 ? 1 : 0) : t > 0.82 ? 0 : 1 + (strata === 1 ? 1 : 0);
      let c = [P.cliff0, P.cliff1, P.cliff2, P.cliff3][shade];
      if (y - top < 3) c = y - top === 0 ? P.grass3 : P.grass2;
      else if ((x * 7 + y * 3) % 23 === 0) c = P.cliff0;
      px.set(x, y, c);
    }
  }
  pine(px, 244, topY - 2, 22);
  pine(px, 296, topY + 2, 16);
  roundTree(px, 262, topY + 1, 9, 31);
  roundTree(px, 285, topY + 1, 8, 41);
}

function lake(px: Pixels): void {
  // Reflection: mirror the scene above the waterline, darkened and rippled.
  for (let y = WATER_TOP; y < H; y++) {
    const depth = (y - WATER_TOP) / (H - WATER_TOP);
    const srcY = WATER_TOP - (y - WATER_TOP) * 1.6 - 1;
    const ripple = Math.round(Math.sin(y * 1.3) * (1 + depth * 2));
    for (let x = 0; x < W; x++) {
      const src = px.get(x + ripple, Math.round(srcY));
      const k = 0.58 - depth * 0.18;
      const c: RGB = [
        src[0] * k + P.water0[0] * (1 - k),
        src[1] * k + P.water0[1] * (1 - k),
        src[2] * k + P.water0[2] * (1 - k) + 10,
      ];
      px.set(x, y, c);
    }
  }
  // Highlights on the water.
  const rand = rng(99);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rand() * W);
    const y = WATER_TOP + 3 + Math.floor(rand() * (H - WATER_TOP - 4));
    const len = 2 + Math.floor(rand() * 5);
    for (let k = 0; k < len; k++) px.set(x + k, y, P.shine);
  }
  // Shoreline lip.
  for (let x = 0; x < W; x++) px.set(x, WATER_TOP, P.grass0);
}

function foreground(px: Pixels): void {
  // Grassy bank sweeping in from the bottom left.
  for (let x = 0; x < 190; x++) {
    const t = x / 190;
    const top = Math.round(WATER_TOP - 6 + t * t * 58 + 2 * Math.sin(x / 9));
    for (let y = top; y < H; y++) {
      const d = (y - top) / 20;
      let c = ramp([P.grass3, P.grass2, P.grass1, P.grass0], d, x, y);
      if (y === top) c = P.grass3;
      px.set(x, y, c);
    }
    // Earth edge where the bank meets the water.
    const edge = top + 1;
    if (t > 0.55) for (let k = 0; k < 3; k++) px.set(x, edge + k, P.dirt);
  }
  // Grass tufts.
  const rand = rng(5);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rand() * 170);
    const t = x / 190;
    const top = Math.round(WATER_TOP - 6 + t * t * 58 + 2 * Math.sin(x / 9));
    const y = top + 2 + Math.floor(rand() * Math.max(1, H - top - 2));
    px.set(x, y, P.grass3);
    px.set(x + 1, y - 1, P.grass3);
    px.set(x - 1, y - 1, P.grass2);
  }
}

export function drawScene(canvas: HTMLCanvasElement): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const px = new Pixels(ctx.createImageData(W, H));

  sky(px);
  farLand(px);
  // Far-shore trees.
  pine(px, 118, HORIZON + 3, 20);
  pine(px, 132, HORIZON + 4, 14);
  pine(px, 312, HORIZON + 2, 18);
  roundTree(px, 102, HORIZON + 6, 7, 11);
  roundTree(px, 175, HORIZON + 10, 9, 13);
  roundTree(px, 204, HORIZON + 12, 8, 17);
  cliff(px);
  rock(px, 140, WATER_TOP - 2, 5);
  rock(px, 224, WATER_TOP + 1, 4);
  lake(px);
  foreground(px);
  // Hero tree on the near bank, plus a bush and rocks.
  roundTree(px, 60, 162, 22, 3);
  px.blob(30, 158, 13, 9, (nx, ny, gx, gy) => ramp([P.leaf0, P.leaf1, P.leaf2, P.leaf3], 0.5 - nx * 0.3 - ny * 0.45, gx, gy));
  rock(px, 12, 150, 9);
  rock(px, 112, 156, 6);

  ctx.putImageData(px.img, 0, 0);
}
