// Tall scrolling backdrop: altitude 0 shows the ground (bottom of the image),
// altitude 1 shows the storm and the stars (top). The daily loop will call
// setAltitude() as the tower grows, Krillion-style but upward.

const IMG_W = 1536;
const IMG_H = 2784;
// The scene is drawn at least this many viewports tall, so even a wide desktop
// screen has a real climb from the ground to the sky.
const MIN_SCREENS_TALL = 1.8;

const el = document.getElementById("backdrop") as HTMLDivElement;
const img = document.createElement("img");
img.src = "/backdrop-climb.jpg";
img.srcset = "/backdrop-climb.jpg 1536w, /backdrop-climb-3072.jpg 3072w";
img.alt = "";
img.decoding = "async";
el.appendChild(img);

let altitude = 0;

function layout(): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.max(vw / IMG_W, (vh * MIN_SCREENS_TALL) / IMG_H);
  const w = IMG_W * scale;
  const h = IMG_H * scale;
  const x = (vw - w) / 2;
  const y = -(h - vh) * (1 - altitude);
  img.sizes = `${Math.round(w)}px`;
  img.style.width = `${w}px`;
  img.style.height = `${h}px`;
  img.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

/** 0 = ground, 1 = top of the sky. */
export function setAltitude(value: number): void {
  altitude = Math.min(1, Math.max(0, value));
  layout();
}

window.addEventListener("resize", layout);
layout();

// Preview until the daily loop exists: ?alt=0.5 jumps to a height,
// ?climb plays the full climb from the ground to the stars.
const params = new URLSearchParams(location.search);
if (params.has("alt")) setAltitude(Number(params.get("alt")));
if (params.has("climb")) {
  let step = 0;
  const steps = 7;
  const timer = window.setInterval(() => {
    step += 1;
    setAltitude(step / steps);
    if (step >= steps) window.clearInterval(timer);
  }, 1600);
}
