// Pixel-art backdrop in an early battle-royale cartoon style: bold dark
// outlines, flat two- and three-tone shading, crooked wooden buildings,
// player-built ramps, a balloon bus in a bright sky and the purple storm
// closing in. Drawn procedurally at 320x180 and scaled up with
// nearest-neighbour. Original art: nothing is traced from any game.

const W = 320;
const H = 180;
const HORIZON = 118;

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

function sky(b: Layer): void {
  const bands = [P.sky0, P.sky1, P.sky2, P.sky3];
  for (let y = 0; y < HORIZON; y++) {
    const c = bands[Math.min(bands.length - 1, Math.floor((y / HORIZON) * bands.length * 1.1))];
    for (let x = 0; x < W; x++) b.set(x, y, c);
  }
}

function cloud(b: Layer, x: number, y: number, s: number): void {
  draw(b, (l) => {
    const puffs: [number, number, number][] = [
      [0, 0, 1],
      [-0.9, 0.3, 0.7],
      [0.95, 0.25, 0.75],
      [0.35, -0.45, 0.7],
      [-0.4, -0.3, 0.6],
    ];
    for (const [dx, dy, r] of puffs) {
      l.ellipse(x + dx * s, y + dy * s, r * s * 1.2, r * s * 0.8, (_nx, ny) => (ny > 0.35 ? P.cloudShade : P.cloud));
    }
    l.rect(x - s * 1.6, y + s * 0.2, s * 3.3, s * 0.55, P.cloudShade);
  });
}

function storm(b: Layer): void {
  // The storm wall sweeping in from the right: a translucent purple curtain
  // with vertical swirling streaks and a bright leading edge, drawn over
  // whatever is behind it.
  const edge = (y: number) => 264 + Math.round(5 * Math.sin(y / 13) + 2 * Math.sin(y / 4));
  const mix = (a: RGB, c: RGB, t: number): RGB => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
  for (let y = 0; y < H; y++) {
    const e = edge(y);
    for (let x = e; x < W; x++) {
      const d = x - e;
      const under = b.px[y * W + x] ?? P.sky0;
      const streak = Math.sin(x / 3.2 + Math.sin(y / 17) * 3) + 0.6 * Math.sin(x / 9 - y / 23);
      const tone = streak > 0.9 ? P.storm2 : streak < -0.7 ? P.storm0 : P.storm1;
      let c = mix(under, tone, d < 10 ? 0.55 + d * 0.025 : 0.8);
      if (d < 2) c = P.storm3;
      else if (d < 4) c = mix(P.storm3, tone, 0.5);
      b.set(x, y, [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]);
    }
  }
}

function farTown(b: Layer): void {
  // Rolling hills.
  for (let x = 0; x < W; x++) {
    const h = 14 + Math.round(5 * Math.sin(x / 27) + 3 * Math.sin(x / 11 + 2));
    for (let y = HORIZON - h; y < HORIZON + 4; y++) b.set(x, y, y < HORIZON - h + 2 ? P.farHill : P.farHillDark);
  }
  // A crooked skyline of leaning towers in the distance.
  const towers: [number, number, number, number][] = [
    // x, width, height, lean (pixels the top shifts)
    [118, 9, 30, -2],
    [129, 7, 22, 2],
    [138, 11, 38, 3],
    [151, 8, 26, -3],
    [161, 10, 33, 1],
    [173, 7, 20, -2],
  ];
  for (const [x, w, h, lean] of towers) {
    draw(
      b,
      (l) => {
        const base = HORIZON - 6;
        l.poly(
          [
            [x, base],
            [x + w, base],
            [x + w + lean, base - h + (lean > 0 ? 2 : 0)],
            [x + lean, base - h + (lean < 0 ? 2 : 0)],
          ],
          (px) => (px < x + lean / 2 + w / 3 ? P.town1 : P.town0),
        );
        for (let wy = base - h + 5; wy < base - 3; wy += 5) {
          const off = Math.round((lean * (base - wy)) / h);
          for (let wx = x + 2; wx < x + w - 1; wx += 3) l.set(wx + off, wy, P.townWin);
        }
      },
      P.farHillDark,
    );
  }
}

function ground(b: Layer): void {
  for (let x = 0; x < W; x++) {
    const top = HORIZON + Math.round(3 * Math.sin(x / 19) + 2 * Math.sin(x / 7));
    for (let y = top; y < H; y++) {
      const d = y - top;
      const c = d < 2 ? P.grass3 : d < 18 ? P.grass2 : d < 40 ? P.grass1 : P.grass0;
      b.set(x, y, c);
    }
    b.set(x, top - 1, P.ink);
  }
  // A dirt path winding forward.
  for (let y = HORIZON + 6; y < H; y++) {
    const t = (y - HORIZON) / (H - HORIZON);
    const cx = 186 - t * 40 + Math.sin(t * 5) * 8;
    const half = 2 + t * 12;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const edge = x === Math.round(cx - half) || x === Math.round(cx + half);
      b.set(x, y, edge ? P.bark1 : P.dirt);
    }
  }
  // Grass tufts.
  const rand = rng(5);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rand() * W);
    const y = HORIZON + 8 + Math.floor(rand() * (H - HORIZON - 8));
    b.set(x, y, P.grass3);
    b.set(x - 1, y - 1, P.grass3);
    b.set(x + 1, y - 1, P.grass3);
  }
}

function tree(b: Layer, x: number, gy: number, s: number): void {
  draw(b, (l) => {
    l.poly(
      [
        [x - s * 0.18, gy],
        [x + s * 0.18, gy],
        [x + s * 0.1, gy - s * 1.2],
        [x - s * 0.1, gy - s * 1.2],
      ],
      (px) => (px < x ? P.bark1 : P.bark0),
    );
    const cy = gy - s * 1.55;
    l.ellipse(x, cy, s * 0.95, s * 0.78, (nx, ny) => (nx + ny > 0.55 ? P.leaf0 : nx + ny < -0.6 ? P.leaf2 : P.leaf1));
    l.ellipse(x - s * 0.55, cy + s * 0.3, s * 0.55, s * 0.45, (nx, ny) => (nx + ny > 0.4 ? P.leaf0 : P.leaf1));
    l.ellipse(x + s * 0.6, cy + s * 0.25, s * 0.5, s * 0.42, (nx, ny) => (nx + ny > 0.2 ? P.leaf0 : P.leaf1));
  });
}

function crookedHouse(b: Layer, x: number, gy: number): void {
  // Two wonky storeys, each leaning a different way, under a lopsided roof.
  draw(b, (l) => {
    // Ground floor: planks.
    l.poly(
      [
        [x, gy],
        [x + 34, gy],
        [x + 35, gy - 18],
        [x + 1, gy - 19],
      ],
      (px, py) => ((py - gy) % 4 === 0 ? P.wood0 : px < x + 8 ? P.wood2 : P.wood1),
    );
    // Upper floor: blue siding, leaning right.
    l.poly(
      [
        [x + 2, gy - 19],
        [x + 34, gy - 18],
        [x + 37, gy - 34],
        [x + 5, gy - 36],
      ],
      (px, py) => ((py - gy) % 3 === 0 ? P.wallBlue0 : px < x + 10 ? P.wallBlue1 : P.wallBlue0),
    );
    // Lopsided roof with an overhang.
    l.poly(
      [
        [x - 3, gy - 35],
        [x + 41, gy - 33],
        [x + 25, gy - 50],
      ],
      (px, py) => (px + py * 0.6 < x + 25 + (gy - 50) * 0.6 ? P.roof1 : P.roof0),
    );
    // Chimney, slightly bent.
    l.poly(
      [
        [x + 30, gy - 42],
        [x + 34, gy - 41],
        [x + 35, gy - 49],
        [x + 31, gy - 50],
      ],
      P.wood0,
    );
    // Door and windows, none quite square.
    l.poly(
      [
        [x + 14, gy],
        [x + 21, gy],
        [x + 21, gy - 11],
        [x + 14, gy - 12],
      ],
      P.windowDark,
    );
    l.poly(
      [
        [x + 4, gy - 8],
        [x + 10, gy - 8],
        [x + 10, gy - 14],
        [x + 4, gy - 13],
      ],
      P.window,
    );
    l.poly(
      [
        [x + 25, gy - 7],
        [x + 31, gy - 8],
        [x + 31, gy - 14],
        [x + 25, gy - 13],
      ],
      P.window,
    );
    l.poly(
      [
        [x + 10, gy - 23],
        [x + 18, gy - 23],
        [x + 19, gy - 31],
        [x + 11, gy - 30],
      ],
      P.window,
    );
    l.poly(
      [
        [x + 24, gy - 22],
        [x + 31, gy - 22],
        [x + 32, gy - 29],
        [x + 25, gy - 29],
      ],
      P.windowDark,
    );
  });
}

/** A player-built wooden structure: two ramps and a wall, plank-gridded. */
function playerBuild(b: Layer, x: number, gy: number): void {
  const tile = 14;
  const plank = (l: Layer, pts: [number, number][]) =>
    l.poly(pts, (px, py) => {
      const gx = (((px - x) % 7) + 7) % 7;
      const gyy = (((py - gy) % 5) + 5) % 5;
      return gx === 0 || gyy === 0 ? P.wood0 : (px + py) % 9 === 0 ? P.wood2 : P.wood1;
    });
  draw(b, (l) => {
    // Wall piece.
    plank(l, [
      [x + tile * 2, gy],
      [x + tile * 3, gy],
      [x + tile * 3, gy - tile],
      [x + tile * 2, gy - tile],
    ]);
    // Lower ramp.
    plank(l, [
      [x, gy],
      [x + tile * 2, gy],
      [x + tile * 2, gy - tile],
    ]);
    // Upper ramp on top of the wall.
    plank(l, [
      [x + tile * 2, gy - tile],
      [x + tile * 3, gy - tile],
      [x + tile * 4, gy - tile * 2],
      [x + tile * 3, gy - tile * 2],
    ]);
    // Frame posts.
    l.line(x + tile * 2, gy, x + tile * 2, gy - tile, P.bark0);
    l.line(x + tile * 3, gy, x + tile * 3, gy - tile, P.bark0);
  });
}

function balloonBus(b: Layer, x: number, y: number): void {
  draw(b, (l) => {
    // Balloon.
    l.ellipse(x + 14, y - 16, 13, 12, (nx, ny) => (nx < -0.35 && ny < 0.2 ? P.balloon2 : nx > 0.3 || ny > 0.55 ? P.balloon0 : P.balloon1));
    // Ropes.
    l.line(x + 4, y - 7, x + 3, y + 1, P.ink);
    l.line(x + 24, y - 7, x + 25, y + 1, P.ink);
    // Bus body.
    l.poly(
      [
        [x, y + 1],
        [x + 30, y + 1],
        [x + 31, y + 12],
        [x - 1, y + 12],
      ],
      (_px, py) => (py < y + 3 ? P.busBlue1 : py < y + 9 ? P.busBlue0 : P.busYellow0),
    );
    // Windows strip.
    for (let wx = x + 3; wx < x + 27; wx += 5) l.rect(wx, y + 3, 3, 3, P.window);
    // Yellow stripe and wheels.
    l.rect(x, y + 8, 31, 2, P.busYellow1);
    l.ellipse(x + 6, y + 13, 2.5, 2.5, P.tire);
    l.ellipse(x + 24, y + 13, 2.5, 2.5, P.tire);
  });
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

function rock(b: Layer, x: number, gy: number, s: number): void {
  draw(b, (l) =>
    l.poly(
      [
        [x - s, gy],
        [x + s, gy],
        [x + s * 0.7, gy - s * 0.7],
        [x - s * 0.1, gy - s],
        [x - s * 0.8, gy - s * 0.6],
      ],
      (px, py) => (px - x + (py - gy) < -s * 0.3 ? P.rock1 : P.rock0),
    ),
  );
}

export function drawScene(canvas: HTMLCanvasElement): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const b = new Layer();
  sky(b);
  cloud(b, 46, 26, 9);
  cloud(b, 150, 16, 7);
  cloud(b, 216, 40, 6);
  farTown(b);
  balloonBus(b, 186, 30);
  ground(b);
  tree(b, 16, HORIZON + 10, 12);
  crookedHouse(b, 34, HORIZON + 12);
  tree(b, 98, HORIZON + 8, 9);
  playerBuild(b, 196, HORIZON + 22);
  tree(b, 296, HORIZON + 14, 11);
  rock(b, 120, HORIZON + 30, 6);
  chest(b, 132, HORIZON + 44);
  tree(b, 62, H + 2, 20);
  rock(b, 254, H - 8, 9);
  storm(b);

  const img = ctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const c = b.px[i] ?? P.sky0;
    img.data[i * 4] = c[0];
    img.data[i * 4 + 1] = c[1];
    img.data[i * 4 + 2] = c[2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
