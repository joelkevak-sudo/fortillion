// The game world, drawn on one canvas every frame: David's tall backdrop
// (parallax), the tower block by block on its 1x1 platform, the builder on
// top, the height ruler and landmarks, rarity lines while building, the live
// "+N" counter and particles. Everything eases, so the camera glides.

import { TIERS, tierIndex, builders, type BuilderAtlas } from "./sprites";

export const RARITIES = [
  { name: "Common", from: 1, color: "#c9c9c9" },
  { name: "Uncommon", from: 8, color: "#62d85a" },
  { name: "Rare", from: 12, color: "#45b4ff" },
  { name: "Epic", from: 16, color: "#c86bff" },
  { name: "Legendary", from: 20, color: "#ffa23a" },
  { name: "Mythic", from: 26, color: "#ffe14d" },
] as const;
export type Rarity = (typeof RARITIES)[number];

export function rarityOf(height: number): Rarity {
  let r: Rarity = RARITIES[0];
  for (const x of RARITIES) if (height >= x.from) r = x;
  return r;
}

const MATERIAL = ["#c8873f", "#c0563e", "#a9b3bf", "#9be2ff", "#c37bff"];
const LANDMARKS: [number, string][] = [
  [15, "tree line"],
  [30, "brick from here up"],
  [45, "glider height"],
  [60, "metal from here up"],
  [80, "Battle Bus flight path"],
  [100, "sky blocks: into the clouds"],
  [125, "lightning zone"],
  [150, "the Storm Eye"],
  [180, "comet orbit"],
  [210, "the very top"],
];

// Backdrop image (David's): drawn at least this many screens tall so the
// climb from the lake to the stars is a real journey.
const IMG_W = 1536;
const IMG_H = 2784;
const MIN_SCREENS_TALL = 1.8;
const SKY_TOP = 200; // tower height that shows the very top of the image

const canvas = document.getElementById("world") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const load = (src: string) => Object.assign(new Image(), { src, decoding: "async" as const });
const buildImg = load("/sprites/build90.png"); // 2-wide ramps/walls + 3-wide platform
const sheetImg = load("/sprites/builders.png");
// David's 7-frame zap strip (normal, strike, shocked, skeleton x2, crackle, singed).
const zapImg = load("/sprites/zap.png");
const ZAP = { cw: 227, ch: 368, feet: 362, body: 268 };
const bgImg = load(
  window.innerWidth * (window.devicePixelRatio || 1) > 1700 ? "/backdrop-climb-3072.jpg" : "/backdrop-climb.jpg",
);
let atlas: BuilderAtlas | null = null;
void builders().then((a) => (atlas = a));

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
interface Line { y: number; r: Rarity; crossed: boolean }

let vw = 0, vh = 0, dpr = 1, B = 32, U = 64; // B: text/effects scale, U: one floor of the 90s
let height = 0;              // blocks in the tower (excluding the platform)
let who = "jonesy";
let cam = 0;                 // world y at the focus line
let focus = 0.6, focusNow = 0.6;
let builderY = 1, builderVy = 0;
// Builder's drawn x (in U from the centre): follows the ramps while building,
// then walks back to the middle of the top floor.
let bx = 0, bxFacing = 1;
let anim: "idle" | "run" | "jump" = "idle";
let animUntil = 0;
const placedAt = new Map<number, number>();
let particles: Particle[] = [];
let lines: Line[] = [];
let linesAlpha = 0, linesTarget = 0;
let counter: { value: number; color: string; bump: number } | null = null;
let counterAlpha = 0;
let label: string | null = null;
let labelAlpha = 0;
let nopeAt = -1;
let flash = 0, flashColor = "#fff";
let last = performance.now();

function resize(): void {
  dpr = Math.min(3, window.devicePixelRatio || 1);
  vw = window.innerWidth;
  vh = window.innerHeight;
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  B = vh >= 820 && vw >= 900 ? 40 : 32;
  U = B * 2;
}
window.addEventListener("resize", resize);
resize();

const focusY = () => vh * focusNow;
const sy = (y: number) => focusY() - (y - cam) * U;
const camFloor = () => (vh * 0.84 - focusY()) / U; // keeps the ground near the bottom

// ---------- Public API ----------

export function setBuilder(name: string): void { who = name; }

/** Jump straight to a tower height (resume, start screen). */
export function setHeight(h: number): void {
  height = h;
  builderY = h + 1;
  bx = 0;
  cam = Math.max(camFloor(), builderY);
}

export function getHeight(): number { return height; }

/** Where the builder should sit on screen, 0 = top, 1 = bottom. */
export function setFocus(frac: number): void { focus = frac; }

export function setLabel(text: string | null): void { label = text; }

export interface BuildHooks { onBlock?: (k: number) => void; onRarity?: (r: Rarity) => void }

/** Builds `n` blocks one by one, Krillion-style, with the camera following. */
export function build(n: number, hooks: BuildHooks = {}): Promise<void> {
  const base = height;
  lines = RARITIES.slice(1).map((r) => ({ y: base + 1 + r.from, r, crossed: false }));
  linesTarget = 1;
  counter = { value: 0, color: RARITIES[0].color, bump: 0 };
  return new Promise((resolve) => {
    let k = 0;
    const step = () => {
      if (k >= n) {
        anim = "jump"; animUntil = performance.now() + 380;
        builderVy = 7;
        return window.setTimeout(resolve, reduced ? 100 : 420);
      }
      k += 1;
      height = base + k;
      placedAt.set(height, performance.now());
      const r = rarityOf(k);
      if (counter) {
        if (r.color !== counter.color && k > 1) {
          counter.bump = 1;
          burst(r.color, 26, 1.4);
          flash = 0.35; flashColor = r.color;
          hooks.onRarity?.(r);
        }
        counter.value = k;
        counter.color = r.color;
      }
      for (const l of lines) if (k >= l.r.from) l.crossed = true;
      chips(height);
      hooks.onBlock?.(k);
      // Starts at ~9 blocks a second and speeds up to ~20.
      window.setTimeout(step, reduced ? 20 : Math.max(48, 112 - k * 4));
    };
    window.setTimeout(step, reduced ? 0 : 160);
  });
}

/** Time ran out: the builder shrugs, nothing is built. */
export function nope(): void { nopeAt = performance.now(); }

let zapAt = -1, boltAt = -1;
/** Out of time: a purple storm bolt strikes the builder (looks only). He stays
 * singed until settle(). */
export function zap(): void {
  zapAt = boltAt = performance.now();
  flash = reduced ? 0.3 : 0.75; flashColor = "#a23cff";
  burst("#c77dff", 28, 1.2);
  burst("#ffffff", 10, 0.8);
}

/** Fades out the rarity lines, counter and label (after the result card). */
let showLandmarks = true;
/** Hide the height landmarks (behind the end screen). */
export function setLandmarks(on: boolean): void { showLandmarks = on; }

export function settle(): void {
  zapAt = -1;
  linesTarget = 0;
  counter && (counter.bump = 0);
  label = null;
}

// ---------- Effects ----------

function chips(row: number): void {
  if (reduced) return;
  const color = MATERIAL[tierIndex(row - 1)];
  for (let i = 0; i < 7; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    particles.push({
      x: side * (0.9 + Math.random() * 0.2), y: row + Math.random() * 0.8,
      vx: side * (1.5 + Math.random() * 3), vy: 2 + Math.random() * 4,
      life: 0, max: 0.45 + Math.random() * 0.3, color, size: 0.09 + Math.random() * 0.07,
    });
  }
}

function burst(color: string, count: number, power: number): void {
  if (reduced) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (2 + Math.random() * 4) * power;
    particles.push({
      x: bx + Math.cos(a) * 0.2, y: builderY + 0.5 + Math.sin(a) * 0.2,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s + 2,
      life: 0, max: 0.6 + Math.random() * 0.4, color, size: 0.1 + Math.random() * 0.08,
    });
  }
}

// ---------- Frame ----------

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt, now);
  draw(now);
  requestAnimationFrame(frame);
}

function update(dt: number, now: number): void {
  const ease = (rate: number) => 1 - Math.exp(-dt * rate);
  focusNow += (focus - focusNow) * ease(6);
  // Builder: springs up to the top of the tower.
  const top = height + 1;
  if (builderY < top) {
    builderY += (top - builderY) * ease(22);
    if (top - builderY < 0.01) builderY = top;
  } else if (builderVy !== 0 || builderY > top) {
    builderY += builderVy * dt;
    builderVy -= 40 * dt;
    if (builderY <= top) { builderY = top; builderVy = 0; }
  }
  if (now > animUntil) anim = "idle";
  const climbing = builderY < top - 0.02;
  const bxTarget = climbing ? builderX(builderY) : 0;
  const step = (climbing ? 10 : 3.2) * dt;
  const gap = bxTarget - bx;
  if (Math.abs(gap) <= step) bx = bxTarget;
  else { bx += Math.sign(gap) * step; if (!climbing) bxFacing = Math.sign(gap); }
  if (climbing) bxFacing = dir(Math.floor(builderY));
  const target = Math.max(camFloor(), Math.min(builderY, height + 1));
  cam += (target - cam) * ease(reduced ? 30 : 7);
  linesAlpha += (linesTarget - linesAlpha) * ease(8);
  counterAlpha += ((counter && linesTarget ? 1 : 0) - counterAlpha) * ease(10);
  labelAlpha += ((label ? 1 : 0) - labelAlpha) * ease(10);
  if (counter) counter.bump = Math.max(0, counter.bump - dt * 3.5);
  flash = Math.max(0, flash - dt * 1.4);
  for (const p of particles) {
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy -= 22 * dt; p.vx *= 1 - dt * 1.5;
  }
  particles = particles.filter((p) => p.life < p.max);
}

function draw(now: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBackdrop();
  const cx = Math.round(vw / 2);
  drawRuler(now);
  if (showLandmarks) drawLandmarks();
  drawLines(cx);
  drawTower(cx, now);
  drawBuilder(cx, now);
  drawZap(cx, now);
  drawParticles(cx);
  drawCounter(cx);
  drawLabel(cx);
  if (flash > 0) {
    ctx.globalAlpha = flash * 0.35;
    ctx.fillStyle = flashColor;
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalAlpha = 1;
  }
}

/** Which frame of the zap strip to show `ms` after the strike. */
function zapFrame(ms: number): number {
  if (ms < 90) return 0;
  if (ms < 260) return 1;
  if (ms < 420) return 2;
  if (ms < 900) return 3 + (Math.floor((ms - 420) / 80) % 2);
  if (ms < 1100) return 5;
  return 6;
}

function drawZap(cx: number, now: number): void {
  if (boltAt < 0) return;
  const t = (now - boltAt) / 450;
  if (t >= 1) { boltAt = -1; return; }
  // Flickers: solid at first, then blinking out.
  if (t > 0.25 && Math.floor(now / 55) % 2) return;
  const x0 = cx + bx * U, yEnd = sy(builderY) - U * 1.25;
  const seed = Math.floor(now / 60);
  const rnd = (i: number) => { const v = Math.sin(seed * 91.7 + i * 12.9898) * 43758.5453; return v - Math.floor(v) - 0.5; };
  const pts: [number, number][] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const sway = i === steps ? 0 : rnd(i) * U * 1.1 * (1 - f * 0.6);
    pts.push([x0 + sway, -20 + (yEnd + 20) * f]);
  }
  const fork = (from: number, dir: number): [number, number][] => {
    const [fx, fy] = pts[from];
    return [[fx, fy], [fx + dir * U * 0.6, fy + U * 0.5], [fx + dir * U * 0.9 + rnd(from + 40) * U * 0.3, fy + U * 1.1]];
  };
  const a = 1 - Math.max(0, t - 0.5) * 2;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [w, color, alpha] of [[U * 0.45, "#7b2cff", 0.35], [U * 0.2, "#c77dff", 0.8], [U * 0.07, "#ffffff", 1]] as const) {
    ctx.globalAlpha = alpha * a;
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    for (const line of [pts, fork(4, 1), fork(7, -1)]) {
      ctx.beginPath();
      line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
  // Glow where it hits.
  const g = ctx.createRadialGradient(x0, yEnd + U * 0.6, 0, x0, yEnd + U * 0.6, U * 1.6);
  g.addColorStop(0, "rgba(220,170,255,0.9)");
  g.addColorStop(1, "rgba(120,40,255,0)");
  ctx.globalAlpha = a;
  ctx.fillStyle = g;
  ctx.fillRect(x0 - U * 1.6, yEnd - U, U * 3.2, U * 3.2);
  ctx.restore();
}

function drawBackdrop(): void {
  ctx.fillStyle = "#2a1460";
  ctx.fillRect(0, 0, vw, vh);
  if (!bgImg.complete || !bgImg.naturalWidth) return;
  const scale = Math.max(vw / IMG_W, (vh * MIN_SCREENS_TALL) / IMG_H);
  const w = IMG_W * scale, h = IMG_H * scale;
  // Altitude follows the camera, eased so typical days still climb a lot.
  const alt = Math.min(1, Math.pow(Math.max(0, cam - camFloor()) / SKY_TOP, 0.75));
  const y = -(h - vh) * (1 - alt);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bgImg, (vw - w) / 2, y, w, h);
}

/** Ramps rise left-to-right on odd floors and right-to-left on even ones: 90s. */
const dir = (row: number) => (row % 2 ? 1 : -1);
const CELL_W = 2; // a floor is 2 wide and 1 tall (in U)

/** Builder's x (in floors, from the tower's centre) for a given height: it runs
 * up each ramp and turns at the top, so x zigzags as it climbs. */
function builderX(y: number): number {
  if (height === 0) return 0; // centred on the starting platform
  const r = Math.floor(y);
  return dir(r) * (y - r - 0.5) * (CELL_W - 0.5);
}

function piece(sx: number, sy0: number, sw: number, x: number, y: number, w: number, h: number, flip = false): void {
  if (!buildImg.complete) return;
  ctx.imageSmoothingEnabled = false;
  if (!flip) return ctx.drawImage(buildImg, sx, sy0, sw, 16, x, y, w, h);
  ctx.save();
  ctx.translate(x + w, y);
  ctx.scale(-1, 1);
  ctx.drawImage(buildImg, sx, sy0, sw, 16, 0, 0, w, h);
  ctx.restore();
}

function drawTower(cx: number, now: number): void {
  // Starting platform (row 0), 3 wide, with a soft shadow.
  const py = sy(1);
  if (py < vh + U) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(cx - U * 1.5 - 4, py + U, U * 3 + 8, 5);
    piece(0, 32, 48, cx - U * 1.5, py, U * 3, U);
  }
  const lo = Math.max(1, Math.floor(cam - (vh - focusY()) / U) - 1);
  const hi = Math.min(height, Math.ceil(cam + focusY() / U) + 1);
  for (let r = lo; r <= hi; r++) {
    let y = sy(r + 1);
    let s = U;
    const t0 = placedAt.get(r);
    if (t0 !== undefined) {
      const t = Math.min(1, (now - t0) / 150);
      if (t >= 1) placedAt.delete(r);
      const e = 1 - Math.pow(1 - t, 3);
      y -= (1 - e) * U * 0.35;
      s = U * (1.12 - 0.12 * e);
      ctx.globalAlpha = 0.4 + 0.6 * e;
    }
    const col = tierIndex(r - 1);
    const w = s * CELL_W;
    piece(col * 32, 16, 32, cx - w / 2, y - (s - U), w, s);
    piece(col * 32, 0, 32, cx - w / 2, y - (s - U), w, s, dir(r) < 0);
    ctx.globalAlpha = 1;
  }
}

function drawBuilder(cx: number, now: number): void {
  if (!atlas || !sheetImg.complete) return;
  if (zapAt >= 0 && zapImg.complete && zapImg.naturalWidth) {
    const k = (U * 1.6 * (180 / 222)) / ZAP.body; // match Jonesy's height in builders.png
    const f = zapFrame(now - zapAt);
    let ox = bx * U;
    if (now - zapAt > 420 && now - zapAt < 1100) ox += Math.sin(now / 18) * 2; // jitter while frying
    const w = ZAP.cw * k, h = ZAP.ch * k;
    const top = sy(builderY) - ZAP.feet * k - U * 0.02;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(zapImg, f * ZAP.cw, 0, ZAP.cw, ZAP.ch, cx + ox - w / 2, top, w, h);
    return;
  }
  const moving = builderY < height + 1 - 0.02 || Math.abs(bx) > 0.01;
  const a = moving ? "run" : anim;
  const frames = atlas.characters[who]?.[a] ?? atlas.characters[who]?.idle;
  if (!frames) return;
  const fps = a === "idle" ? 4 : 16;
  const [fx, fy] = frames[Math.floor((now / 1000) * fps) % frames.length];
  const h = U * 1.6; // Jonesy stands about 1.3 floors tall (the sheet has headroom above him)
  const w = h * (atlas.cell.w / atlas.cell.h);
  let ox = bx * U;
  if (nopeAt > 0) {
    const t = (now - nopeAt) / 600;
    if (t < 1) ox += Math.sin(t * Math.PI * 6) * 5 * (1 - t);
    else nopeAt = -1;
  }
  const facing = bxFacing;
  const left = cx + ox - w / 2;
  const top = sy(builderY) - h;
  ctx.imageSmoothingEnabled = true;
  if (facing > 0) {
    ctx.drawImage(sheetImg, fx, fy, atlas.cell.w, atlas.cell.h, left, top, w, h);
  } else {
    ctx.save();
    ctx.translate(left + w, top);
    ctx.scale(-1, 1);
    ctx.drawImage(sheetImg, fx, fy, atlas.cell.w, atlas.cell.h, 0, 0, w, h);
    ctx.restore();
  }
}

function drawParticles(cx: number): void {
  for (const p of particles) {
    const a = 1 - p.life / p.max;
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = p.color;
    const s = Math.max(2, Math.round(p.size * B));
    ctx.fillRect(Math.round(cx + p.x * U - s / 2), Math.round(sy(p.y) - s / 2), s, s);
  }
  ctx.globalAlpha = 1;
}

function pixelText(text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign): void {
  ctx.font = `italic ${size}px "Anton", Impact, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  // Fortnite-style damage number: bold, outlined, slight drop shadow.
  const o = Math.max(2, Math.round(size / 14));
  ctx.lineJoin = "round";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText(text, x + o, y + o * 1.5);
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = "#0a1230";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawCounter(cx: number): void {
  if (!counter || counterAlpha < 0.02) return;
  ctx.globalAlpha = counterAlpha;
  const size = Math.round(B * (0.95 + counter.bump * 0.6));
  pixelText(`+${counter.value}`, cx - U * 1.2, sy(builderY) - U * 0.95, size, counter.color, "right");
  ctx.globalAlpha = 1;
}

function drawLabel(cx: number): void {
  if (labelAlpha < 0.02) return;
  const text = label ?? lastLabel;
  if (label) lastLabel = label;
  ctx.globalAlpha = labelAlpha;
  ctx.font = `700 ${Math.round(B * 0.72)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  const w = ctx.measureText(text).width + 16;
  const h = Math.round(B * 0.8);
  const x = Math.min(cx + U * 1.2, vw - w - 40);
  const y = sy(builderY) - U * 0.95 - h / 2;
  ctx.fillStyle = "rgba(7,26,61,0.88)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#f4f0ff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 8, y + h / 2 + 1);
  ctx.globalAlpha = 1;
}
let lastLabel = "";

function drawLines(cx: number): void {
  if (linesAlpha < 0.02) return;
  const half = Math.min(vw / 2 - 44, B * 7);
  for (const l of lines) {
    const y = Math.round(sy(l.y)) + 0.5;
    if (y < -20 || y > vh + 20) continue;
    ctx.globalAlpha = linesAlpha * (l.crossed ? 1 : 0.75);
    ctx.strokeStyle = l.r.color;
    ctx.lineWidth = l.crossed ? 3 : 2;
    ctx.setLineDash(l.crossed ? [] : [8, 6]);
    ctx.beginPath();
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx + half, y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (y < 70) continue; // the label would sit under the mute button
    ctx.font = `700 ${Math.round(B * 0.62)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#0d0718";
    ctx.fillText(`${l.r.name.toUpperCase()} ${l.r.from}+`, cx + half + 2, y - 2);
    ctx.fillStyle = l.r.color;
    ctx.fillText(`${l.r.name.toUpperCase()} ${l.r.from}+`, cx + half, y - 4);
  }
  ctx.globalAlpha = 1;
}

function drawRuler(now: number): void {
  const x = vw - 6;
  ctx.font = `700 ${Math.round(B * 0.55)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const lo = Math.floor(cam - (vh - focusY()) / U) - 1;
  const hi = Math.ceil(cam + focusY() / U) + 1;
  for (let v = Math.max(0, lo); v <= hi; v++) {
    const y = Math.round(sy(v + 1));
    const big = v % 5 === 0;
    ctx.fillStyle = "rgba(13,7,24,0.55)";
    ctx.fillRect(x - (big ? 12 : 6), y - 1, big ? 12 : 6, 2);
    if (big) {
      ctx.fillStyle = "rgba(244,240,255,0.85)";
      ctx.fillText(String(v), x - 16, y);
    }
  }
  // Marker at the builder's height.
  const y = sy(builderY);
  const pulse = 1 + Math.sin(now / 180) * 0.08;
  ctx.fillStyle = "#ffd84a";
  ctx.beginPath();
  ctx.moveTo(vw - 1, y);
  ctx.lineTo(vw - 1 - 10 * pulse, y - 7 * pulse);
  ctx.lineTo(vw - 1 - 10 * pulse, y + 7 * pulse);
  ctx.fill();
}

function drawLandmarks(): void {
  ctx.font = `700 ${Math.round(B * 0.6)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  // The tower is drawn over these, so long names can run behind it.
  const maxW = vw - 60;
  for (const [h, text] of LANDMARKS) {
    const y = Math.round(sy(h + 1));
    if (y < 76 || y > vh + 20) continue; // stay clear of the HUD in the corner
    let t = `${h}  ${text}`;
    while (t.length > 4 && ctx.measureText(t).width + 14 > maxW) t = t.slice(0, -2).trimEnd() + "…";
    const w = ctx.measureText(t).width + 14;
    const hh = Math.round(B * 0.72);
    ctx.fillStyle = "rgba(7,26,61,0.8)";
    ctx.fillRect(12, y - hh / 2, w, hh);
    ctx.strokeStyle = "#ffe23b";
    ctx.lineWidth = 2;
    ctx.strokeRect(12, y - hh / 2, w, hh);
    ctx.fillStyle = "#e9e2ff";
    ctx.fillText(t, 19, y + 1);
  }
}

requestAnimationFrame(frame);

// Tiers re-exported for the HUD.
export { TIERS, tierIndex };
