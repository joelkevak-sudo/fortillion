// The daily run, Krillion-style: 3-2-1 countdown, prompt drops in, keep
// guessing until a valid answer or the clock runs out, then the builder
// builds block by block while the counter climbs through the rarities, and
// a result card waits for "Next prompt". The server owns the clock and the
// scoring; this file only shows it.

import { startRun, submitAnswer, type RunState, type PromptView, type AnswerResult } from "./api";
import * as world from "./world";
import { RARITIES, rarityOf, TIERS, tierIndex } from "./world";
import { iconStyle } from "./sprites";
import { sfx, unlock } from "./sfx";

const CATEGORY: Record<string, string> = {
  island: "The Island", food: "Food", animal: "Animals", place: "Places",
  sport: "Sport", music: "Music", screen: "Film & TV", science: "Science",
};
const BLURB: Record<string, string> = {
  Common: "Plenty of players built this.",
  Uncommon: "A fair few players built this.",
  Rare: "Not many players built this.",
  Epic: "Few players thought of this.",
  Legendary: "Hardly anyone built this.",
  Mythic: "Almost nobody built this.",
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

let state: RunState | null = null;
let prompt: PromptView | null = null;
let deadline = 0;
let raf = 0;
let busy = false;
let lastTick = 99;
let onNext: (() => void) | null = null;

export function chosenBuilder(): string {
  try { return localStorage.getItem("fortillion.builder") ?? "blond"; } catch { return "blond"; }
}
export function chooseBuilder(name: string): void {
  world.setBuilder(name);
  try { localStorage.setItem("fortillion.builder", name); } catch { /* fine */ }
}

export async function play(): Promise<void> {
  unlock();
  sfx.click();
  $("app").classList.add("leaving");
  try {
    const first = await startRun();
    $("app").hidden = true;
    $("play").hidden = false;
    world.setHeight(first.total_height);
    hud(first.total_height);
    state = first;
    if (first.finished || !first.prompt) return finish(first);
    void begin(first.prompt);
  } catch (e) {
    $("app").classList.remove("leaving");
    $("meta").textContent = e instanceof Error ? e.message : "Couldn't start. Try again.";
  }
}

// ---------- Prompt ----------

async function begin(p: PromptView): Promise<void> {
  const got = performance.now();
  prompt = p;
  deadline = got + p.starts_in_ms + p.ms_left;
  world.setFocus(0.6);
  $("prompt-card").classList.remove("in");
  $("answer-form").classList.remove("in");
  if (p.starts_in_ms > 250) await countdown(p.slot, p.starts_in_ms);
  showPrompt(p);
}

async function countdown(slot: number, ms: number): Promise<void> {
  const el = $("countdown");
  const num = $("count-num");
  $("count-label").textContent = `Prompt ${slot} of 7`;
  el.hidden = false;
  const steps = 3;
  const each = ms / steps;
  for (let i = steps; i >= 1; i--) {
    num.textContent = String(i);
    num.classList.remove("pop"); void num.offsetWidth; num.classList.add("pop");
    sfx.count(false);
    await wait(each);
  }
  el.hidden = true;
}

function showPrompt(p: PromptView): void {
  $("prompt-icon").setAttribute("style", iconStyle(p.icon));
  $("prompt-cat").textContent = CATEGORY[p.icon] ?? p.icon;
  $("prompt-num").textContent = `Prompt ${p.slot} of 7`;
  $("prompt-text").textContent = p.text;
  $("nope").textContent = "";
  const input = $<HTMLInputElement>("answer");
  input.value = "";
  input.disabled = false;
  $<HTMLButtonElement>("build").disabled = false;
  $("prompt-card").classList.add("in");
  $("answer-form").classList.add("in");
  sfx.count(true);
  input.focus({ preventScroll: true });
  lastTick = 99;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}

function tick(): void {
  const left = Math.max(0, (deadline - performance.now()) / 1000);
  const secs = Math.ceil(left);
  $("secs").textContent = String(secs);
  $("timer").classList.toggle("low", left <= 5);
  $("timer-fill").style.transform = `scaleX(${left / 25})`;
  if (secs <= 5 && secs < lastTick && secs > 0) sfx.tick();
  lastTick = secs;
  if (left <= 0) { void send(""); return; }
  raf = requestAnimationFrame(tick);
}

function hidePrompt(): void {
  cancelAnimationFrame(raf);
  $("prompt-card").classList.remove("in");
  $("answer-form").classList.remove("in");
  $<HTMLInputElement>("answer").blur();
}

async function send(text: string): Promise<void> {
  if (busy || !state || !prompt) return;
  busy = true;
  const slot = prompt.slot;
  const input = $<HTMLInputElement>("answer");
  try {
    const res = await submitAnswer(state.run_id, slot, text);
    if (res.keep_going && res.state.prompt) {
      // Not on the list: shake, clear, keep guessing on the same clock.
      sfx.wrong();
      $("nope").textContent = `✗ ${text}`;
      const nope = $("nope");
      nope.classList.remove("show"); void nope.offsetWidth; nope.classList.add("show");
      input.classList.remove("shake"); void input.offsetWidth; input.classList.add("shake");
      if (input.value.trim() === text) input.value = "";
      deadline = Math.min(deadline, performance.now() + res.state.prompt.ms_left);
      return;
    }
    hidePrompt();
    state = res.state;
    await reveal(res, text);
  } catch (e) {
    $("nope").textContent = e instanceof Error ? e.message : "Network hiccup";
    // Resync with the server (the clock kept running there).
    try {
      const s = await startRun();
      state = s;
      if (s.finished || !s.prompt) { hidePrompt(); finish(s); }
      else if (s.prompt.slot !== slot) { hidePrompt(); void begin(s.prompt); }
    } catch { /* leave the message up */ }
  } finally {
    busy = false;
  }
}

// ---------- Build + result ----------

async function reveal(res: AnswerResult, typed: string): Promise<void> {
  const p = prompt!;
  world.setFocus(0.5);
  if (res.correct && res.answer) {
    world.setLabel(pretty(res.answer));
    let level = 0;
    await world.build(res.height, {
      onBlock: (k) => { sfx.block(k); hud(world.getHeight()); },
      onRarity: () => sfx.rarity(++level),
    });
    sfx.land();
  } else {
    sfx.timeout();
    world.nope();
    await wait(450);
  }
  hud(res.state.total_height);
  await resultCard(p, res, typed);
  world.settle();
  $("result").classList.remove("in");
  await wait(160);
  $("result").hidden = true;
  if (res.state.finished) return finish(res.state);
  try {
    const s = await startRun();
    state = s;
    if (s.finished || !s.prompt) return finish(s);
    void begin(s.prompt);
  } catch (e) {
    $("nope").textContent = e instanceof Error ? e.message : "Network hiccup";
  }
}

function resultCard(p: PromptView, res: AnswerResult, typed: string): Promise<void> {
  const r = rarityOf(res.height);
  const card = $("result");
  card.style.setProperty("--rarity", res.correct ? r.color : "#ff5a5a");
  $("r-prompt").textContent = p.text;
  $("r-badge").setAttribute("style", res.correct ? iconStyle(p.icon, 48) : "");
  $("r-badge").classList.toggle("x", !res.correct);
  $("r-rarity").textContent = res.correct ? r.name : "No build";
  $("r-answer").textContent = res.correct ? pretty(res.answer!) : typed || "Time's up";
  const bits: string[] = [];
  if (res.correct) {
    if (norm(typed) !== norm(res.answer!)) bits.push(`"${typed}" counted as ${pretty(res.answer!)}.`);
    bits.push(BLURB[r.name]);
  } else {
    bits.push(typed ? "That came in too late." : "The clock ran out.");
  }
  if (res.top_answer && norm(res.top_answer) !== norm(res.answer ?? "")) bits.push(`Most said ${pretty(res.top_answer)}.`);
  $("r-detail").textContent = bits.join(" ");
  const pct = res.share * 100;
  $("r-blocks").innerHTML = res.correct
    ? `<b>+${res.height} blocks</b> · ${pct < 1 ? "under 1%" : `about ${Math.round(pct)}%`} picked this`
    : `<b>+0 blocks</b>`;
  $<HTMLButtonElement>("next").textContent = res.state.finished ? "See today's build" : "Next prompt";
  card.hidden = false;
  void card.offsetWidth;
  card.classList.add("in");
  $("next").focus({ preventScroll: true });
  return new Promise((resolve) => {
    onNext = () => { onNext = null; sfx.click(); resolve(); };
  });
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Answer lists are stored lowercase; show them as names.
const UPPER = new Set(["ufo", "smg", "ar", "rpg", "nfl", "nba", "dj", "ltm", "mvp", "ii", "iii", "iv", "tnt", "x-4", "kc", "bts", "dc"]);
const SMALL = new Set(["and", "of", "the", "a", "an", "in", "on", "to", "with"]);
export function pretty(name: string): string {
  return name
    .split(" ")
    .map((w, i) => {
      if (UPPER.has(w)) return w.toUpperCase();
      if (i > 0 && SMALL.has(w)) return w;
      return w.replace(/(^|[-'(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
    })
    .join(" ");
}

// ---------- HUD ----------

function hud(total: number): void {
  $("height").textContent = String(total);
  const mats = $("mats");
  const counts = TIERS.map((t, i) => {
    const next = TIERS[i + 1]?.from ?? Infinity;
    return Math.max(0, Math.min(total, next) - t.from);
  });
  mats.replaceChildren(
    ...counts.flatMap((c, i) => {
      if (!c) return [];
      const s = document.createElement("span");
      s.className = "mat";
      s.innerHTML = `<i style="background-position:${-i * 18}px -18px"></i>${c}`;
      return [s];
    }),
  );
}

// ---------- Finish ----------

function finish(s: RunState): void {
  hidePrompt();
  world.setFocus(0.42);
  $("play").classList.add("done");
  const list = $("results");
  list.replaceChildren(
    ...s.results.map((r) => {
      const li = document.createElement("li");
      const ic = document.createElement("span");
      ic.setAttribute("style", iconStyle(r.icon, 20));
      const txt = document.createElement("span");
      const rar = rarityOf(r.height);
      txt.innerHTML = r.answer
        ? `${escape(pretty(r.answer))} <b style="color:${rar.color}">+${r.height}</b>`
        : `<span style="color:#ff8a8a">no build</span>`;
      li.append(ic, txt);
      return li;
    }),
  );
  $("final-height").textContent = String(s.total_height);
  $("final-tier").textContent = TIERS[tierIndex(s.total_height)].name;
  $("finish").hidden = false;
}

const escape = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function wireInput(): void {
  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $<HTMLInputElement>("answer").value.trim();
    if (text) void send(text);
  });
  $("next").addEventListener("click", () => onNext?.());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && onNext && !$("result").hidden) { e.preventDefault(); onNext(); }
  });
}

// ---------- ?demo=N plays builds without the server (for checking the feel) ----------

export async function demo(heights: number[]): Promise<void> {
  unlock();
  $("app").hidden = true;
  $("play").hidden = false;
  world.setHeight(0);
  hud(0);
  let total = 0;
  for (const [i, h] of heights.entries()) {
    const p: PromptView = { slot: i + 1, text: "Name a Fortnite emote", tier: "broad", icon: "music", seconds_left: 25, ms_left: 25000, starts_in_ms: 1200 };
    prompt = p;
    await countdown(p.slot, 1200);
    showPrompt(p);
    await wait(1200);
    hidePrompt();
    total += h;
    const res: AnswerResult = {
      correct: h > 0, keep_going: false, answer: h > 0 ? "Take the L" : null, share: Math.pow(2, -h / 5),
      height: h, top_answer: "Default Dance",
      state: { run_id: "", day_number: 0, total_height: total, results: [], prompt: null, finished: i === heights.length - 1 },
    };
    state = res.state;
    world.setFocus(0.5);
    if (h > 0) {
      world.setLabel("Take the L");
      let level = 0;
      await world.build(h, { onBlock: (k) => { sfx.block(k); hud(world.getHeight()); }, onRarity: () => sfx.rarity(++level) });
      sfx.land();
    } else { world.nope(); sfx.timeout(); await wait(450); }
    await resultCard(p, res, h > 0 ? "take the l" : "");
    world.settle();
    $("result").classList.remove("in");
    await wait(160);
    $("result").hidden = true;
  }
}

export { RARITIES };
