// Placeholder pixel island. Drawn at a low internal resolution and scaled up
// with nearest-neighbour so every pixel stays crisp. Replaced by real sprites
// in the art pass (milestone 2).

const W = 240;
const H = 135;

const C = {
  skyTop: "#6fb7ff",
  skyBottom: "#bfe3ff",
  cloud: "#ffffff",
  storm: "#7b3fd1",
  stormLight: "#a46cf0",
  sea: "#2f7fd6",
  seaLight: "#5aa6f0",
  sand: "#f2d38b",
  grass: "#55b947",
  grassDark: "#3c8f35",
  dirt: "#8a5a32",
  wood: "#b7793f",
  woodDark: "#7d4f27",
};

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function drawScene(canvas: HTMLCanvasElement): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const rand = rng(42);

  // Sky in banded steps (pixel-art gradient).
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = mix(C.skyTop, C.skyBottom, i / (bands - 1));
    ctx.fillRect(0, Math.floor((i * 80) / bands), W, Math.ceil(80 / bands));
  }

  // Storm wall on the horizon.
  for (let x = 0; x < W; x++) {
    const h = 6 + Math.round(3 * Math.sin(x / 9) + 2 * Math.sin(x / 4));
    ctx.fillStyle = C.storm;
    ctx.fillRect(x, 80 - h, 1, h);
    if (x % 7 < 2) {
      ctx.fillStyle = C.stormLight;
      ctx.fillRect(x, 80 - h, 1, 1);
    }
  }

  // Clouds.
  ctx.fillStyle = C.cloud;
  for (let i = 0; i < 6; i++) {
    const cx = Math.floor(rand() * W);
    const cy = 8 + Math.floor(rand() * 40);
    ctx.fillRect(cx, cy, 14, 3);
    ctx.fillRect(cx + 3, cy - 2, 7, 2);
  }

  // Sea.
  ctx.fillStyle = C.sea;
  ctx.fillRect(0, 80, W, H - 80);
  ctx.fillStyle = C.seaLight;
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(Math.floor(rand() * W), 82 + Math.floor(rand() * 50), 3, 1);
  }

  // Island.
  const left = 30;
  const right = 210;
  for (let x = left; x < right; x++) {
    const t = (x - left) / (right - left);
    const top = 96 - Math.round(10 * Math.sin(Math.PI * t) + 2 * Math.sin(x / 6));
    ctx.fillStyle = C.sand;
    ctx.fillRect(x, top + 2, 1, 112 - top);
    ctx.fillStyle = C.grass;
    ctx.fillRect(x, top, 1, Math.max(0, 108 - top - Math.round(6 * Math.abs(t - 0.5))));
    ctx.fillStyle = C.grassDark;
    if (x % 5 === 0) ctx.fillRect(x, top, 1, 1);
  }
  ctx.fillStyle = C.dirt;
  ctx.fillRect(left + 6, 110, right - left - 12, 3);

  // A small wooden tower (the player's build) in the middle.
  const tx = 116;
  for (let level = 0; level < 4; level++) {
    const y = 84 - level * 6;
    ctx.fillStyle = C.wood;
    ctx.fillRect(tx, y, 10, 6);
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(tx, y, 10, 1);
    ctx.fillRect(tx, y, 1, 6);
    ctx.fillRect(tx + 9, y, 1, 6);
    ctx.fillRect(tx + 1, y + 5, 8, 1);
  }
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}
