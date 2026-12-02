// The daily run on the client: prompt card at the top, answer dock at the
// bottom, and the tower (with the player's builder on top) growing between.
// The server owns the clock and the scoring; this file only shows it.

import { startRun, submitAnswer, type RunState, type PromptView, type AnswerResult } from "./api";
import { setAltitude } from "./backdrop";
import { tile, tierIndex, TIERS, iconStyle, builders, drawBuilder, PLATFORM } from "./sprites";

const BLOCK_UNITS = 6; // one tower tile per 6 blocks built
const ALTITUDE_TOP = 180; // total blocks at which the camera reaches the stars
const MAX_VISIBLE_TILES = 9;
const CATEGORY: Record<string, string> = {
  island: "The Island", food: "Food", animal: "Animals", place: "Places",
  sport: "Sport", music: "Music", screen: "Film & TV", science: "Science",
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let state: RunState | null = null;
let timer = 0;
let deadline = 0;
let busy = false;
let builder = "blond";

export function chosenBuilder(): string {
  try { return localStorage.getItem("fortillion.builder") ?? "blond"; } catch { return "blond"; }
}
export function chooseBuilder(name: string): void {
  builder = name;
  try { localStorage.setItem("fortillion.builder", name); } catch { /* fine */ }
}

export async function play(): Promise<void> {
  builder = chosenBuilder();
  $("app").hidden = true;
  $("play").hidden = false;
  showToast("Loading today's build…", "info");
  try {
    const first = await startRun();
    $("toast").hidden = true;
    render(first, true);
  } catch (e) {
    showToast(e instanceof Error ? e.message : "Couldn't start. Try again.", "bad");
  }
}

function render(next: RunState, first = false): void {
  state = next;
  $("height").textContent = `Height: ${next.total_height}`;
  $("tier").textContent = TIERS[tierIndex(next.total_height)].name;
  drawTower(next.total_height, !first);
  setAltitude(Math.min(1, next.total_height / ALTITUDE_TOP));
  if (next.finished || !next.prompt) return finish(next);
  showPrompt(next.prompt);
}

function showPrompt(p: PromptView): void {
  $("prompt-icon").setAttribute("style", iconStyle(p.icon));
  $("prompt-cat").textContent = CATEGORY[p.icon] ?? p.icon;
  $("prompt-num").textContent = `Prompt ${p.slot} of 7`;
  $("prompt-text").textContent = p.text;
  const input = $<HTMLInputElement>("answer");
  input.value = "";
  input.disabled = false;
  $<HTMLButtonElement>("build").disabled = false;
  input.focus({ preventScroll: true });
  deadline = performance.now() + p.seconds_left * 1000;
  tick();
  window.clearInterval(timer);
  timer = window.setInterval(tick, 200);
}

function resume(secondsLeft: number): void {
  const input = $<HTMLInputElement>("answer");
  input.value = "";
  input.disabled = false;
  $<HTMLButtonElement>("build").disabled = false;
  input.focus({ preventScroll: true });
  // Keep whichever clock is stricter: ours or the server's.
  deadline = Math.min(deadline, performance.now() + secondsLeft * 1000);
  tick();
  timer = window.setInterval(tick, 200);
}

function tick(): void {
  const left = Math.max(0, (deadline - performance.now()) / 1000);
  const secs = Math.ceil(left);
  $("secs").textContent = String(secs);
  $("secs").classList.toggle("low", secs <= 5);
  $("timer").classList.toggle("low", secs <= 5);
  ($("timer").firstElementChild as HTMLElement).style.width = `calc(${(left / 25) * 100}% - 4px)`;
  if (left <= 0) void send("");
}

async function send(text: string): Promise<void> {
  if (busy || !state?.prompt) return;
  busy = true;
  window.clearInterval(timer);
  $<HTMLInputElement>("answer").disabled = true;
  $<HTMLButtonElement>("build").disabled = true;
  try {
    const res = await submitAnswer(state.run_id, state.prompt.slot, text);
    if (res.keep_going && res.state.prompt) {
      // Not on the list: shake, clear and keep guessing on the same clock.
      showToast(`"${text}" isn't on the list · keep guessing`, "bad");
      const input = $<HTMLInputElement>("answer");
      input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
      resume(res.state.prompt.seconds_left);
      return;
    }
    announce(res, text);
    render(res.state);
  } catch (e) {
    showToast(e instanceof Error ? e.message : "Network hiccup", "bad");
    // Resync with the server (the clock kept running there).
    try { render(await startRun()); } catch { /* leave the message up */ }
  } finally {
    busy = false;
  }
}

function announce(res: AnswerResult, typed: string): void {
  if (res.correct) {
    const pct = res.share * 100;
    const said = pct < 1 ? "under 1%" : `${Math.round(pct)}%`;
    showToast(`+${res.height} blocks · ${res.answer} · ${said} said it`, "good");
  } else {
    showToast(typed ? "Too late · 0 blocks" : "Time's up · 0 blocks", "bad");
  }
}

let toastTimer = 0;
function showToast(text: string, kind: "good" | "bad" | "info"): void {
  const el = $("toast");
  el.textContent = text;
  el.className = `toast ${kind}`;
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 1600);
}

// ---------- Tower ----------

let shownTiles = 0;
let anim = 0;
function drawTower(total: number, animate: boolean): void {
  const tower = $("tower");
  const px = window.innerWidth < 600 ? 2 : 3;
  const tiles = Math.ceil(total / BLOCK_UNITS);
  const first = Math.max(0, tiles - MAX_VISIBLE_TILES);
  tower.replaceChildren();
  const who = document.createElement("div");
  who.className = "tw-builder";
  tower.append(who);
  if (tiles > 0) tower.append(tile(tierIndex(total), true, px));
  for (let i = tiles - 1; i >= first; i--) {
    const t = tile(tierIndex(i * BLOCK_UNITS), false, px);
    if (animate && i >= shownTiles) t.classList.add("tw-new");
    tower.append(t);
  }
  // Everyone starts on a 1x1 platform; the tower rises from it.
  if (first === 0) tower.append(tile(PLATFORM, false, px));
  shownTiles = tiles;
  void builders().then((a) => {
    const scale = px === 2 ? 0.3 : 0.38;
    window.clearInterval(anim);
    if (animate) {
      let f = 0;
      anim = window.setInterval(() => {
        drawBuilder(who, a, builder, f < 6 ? "climb" : "idle", f, scale);
        if (++f > 6) window.clearInterval(anim);
      }, 70);
    } else {
      drawBuilder(who, a, builder, "idle", 0, scale);
    }
  });
}

// ---------- Finish ----------

function finish(s: RunState): void {
  window.clearInterval(timer);
  $("play").classList.add("done");
  const list = $("results");
  list.replaceChildren(
    ...s.results.map((r) => {
      const li = document.createElement("li");
      const ic = document.createElement("span");
      ic.setAttribute("style", iconStyle(r.icon, 20));
      const txt = document.createElement("span");
      txt.textContent = r.answer ? `${r.answer} (+${r.height})` : "time ran out";
      li.append(ic, txt);
      return li;
    }),
  );
  $("final-height").textContent = String(s.total_height);
  $("final-tier").textContent = TIERS[tierIndex(s.total_height)].name;
  $("finish").hidden = false;
}

export function wireInput(): void {
  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $<HTMLInputElement>("answer").value.trim();
    if (text) void send(text);
  });
}
