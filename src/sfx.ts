// Tiny synthesized sound effects (no audio files): a rising blip per block,
// a chime when the build reaches a new rarity, countdown beeps, a buzz for a
// wrong guess and ticks in the last seconds. Muting is remembered.

let ac: AudioContext | null = null;
let muted = false;
try { muted = localStorage.getItem("fortillion.muted") === "1"; } catch { /* fine */ }

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  try { localStorage.setItem("fortillion.muted", m ? "1" : "0"); } catch { /* fine */ }
}

/** Call from a click or key press so browsers allow audio. */
export function unlock(): void {
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
  } catch { ac = null; }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slide = 0): void {
  if (muted || !ac) return;
  const t = ac.currentTime + when;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  block(k: number) { tone(180 * Math.pow(2, Math.min(k, 30) / 14), 0.07, "square", 0.05); },
  rarity(level: number) {
    const base = 440 * Math.pow(2, level / 6);
    [1, 1.25, 1.5, 2].forEach((m, i) => tone(base * m, 0.16, "triangle", 0.09, i * 0.055));
  },
  land() { tone(140, 0.12, "triangle", 0.12, 0, 0.6); },
  count(last: boolean) { tone(last ? 880 : 520, last ? 0.2 : 0.09, "square", 0.06); },
  wrong() { tone(150, 0.16, "sawtooth", 0.06, 0, 0.7); },
  tick() { tone(1200, 0.03, "square", 0.03); },
  timeout() { tone(300, 0.35, "sawtooth", 0.07, 0, 0.4); },
  click() { tone(660, 0.04, "square", 0.04); },
};
