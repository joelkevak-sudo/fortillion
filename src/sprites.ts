// Sprite helpers: tower tiles, category icons and the builders sheet.

export const ICONS = ["island", "food", "animal", "place", "sport", "music", "screen", "science"] as const;
export const TIERS = [
  { name: "Wood", from: 0 },
  { name: "Brick", from: 30 },
  { name: "Metal", from: 60 },
  { name: "Sky", from: 100 },
  { name: "Storm Eye", from: 150 },
] as const;

export function tierIndex(height: number): number {
  let t = 0;
  TIERS.forEach((tier, i) => { if (height >= tier.from) t = i; });
  return t;
}

export const PLATFORM = 5; // column of the starting platform in tiles.png

/** A tower tile (row 1) or cap (row 0) from tiles.png at `px` per art pixel. */
export function tile(tier: number, cap: boolean, px: number): HTMLDivElement {
  const el = document.createElement("div");
  el.className = cap ? "tw-cap" : "tw-block";
  const s = 16 * px;
  el.style.cssText = `width:${s}px;height:${s}px;background:url(/sprites/tiles.png) ${-tier * s}px ${cap ? 0 : -s}px / ${96 * px}px ${32 * px}px no-repeat;image-rendering:pixelated`;
  return el;
}

export function iconStyle(icon: string, size = 24): string {
  const i = Math.max(0, ICONS.indexOf(icon as (typeof ICONS)[number]));
  return `width:${size}px;height:${size}px;background:url(/sprites/icons.png) ${-i * size}px 0 / ${8 * size}px ${size}px no-repeat;image-rendering:pixelated`;
}

export interface BuilderAtlas { cell: { w: number; h: number }; characters: Record<string, Record<string, [number, number][]>> }
let atlas: Promise<BuilderAtlas> | null = null;
export const builders = () => (atlas ??= fetch("/sprites/builders.json").then((r) => r.json() as Promise<BuilderAtlas>));

/** Draws one frame of a builder into `el` at `scale`. */
export function drawBuilder(el: HTMLElement, a: BuilderAtlas, who: string, anim: string, frame: number, scale: number): void {
  const frames = a.characters[who]?.[anim] ?? a.characters[who]?.idle ?? [[0, 0]];
  const [x, y] = frames[frame % frames.length];
  const sheetW = 12 * a.cell.w, sheetH = Object.keys(a.characters).length * a.cell.h;
  el.style.width = `${a.cell.w * scale}px`;
  el.style.height = `${a.cell.h * scale}px`;
  el.style.background = `url(/sprites/builders.png) ${-x * scale}px ${-y * scale}px / ${sheetW * scale}px ${sheetH * scale}px no-repeat`;
}
