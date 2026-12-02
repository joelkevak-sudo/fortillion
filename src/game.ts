// The daily run, Krillion-style: 3-2-1 countdown, prompt drops in, keep
// guessing until a valid answer or the clock runs out, then the builder
// builds block by block while the counter climbs through the rarities, and
// a result card waits for "Next prompt". The server owns the clock and the
// scoring; this file only shows it.

import { startRun, submitAnswer, type RunState, type PromptView, type AnswerResult } from "./api";
import * as world from "./world";
import { RARITIES, rarityOf, TIERS, tierIndex } from "./world";
import { iconStyle, builders, drawBuilder } from "./sprites";
import { itemIcon, itemStyle } from "./itemicon";
import { track } from "./analytics";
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
    track(first.finished ? "return_visit" : "game_start", { day: first.day_number });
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
  track("prompt_answered", { slot: p.slot, correct: res.correct, floors: res.height, rarity: res.correct ? rarityOf(res.height).name : "none" });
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
  $("r-icon").setAttribute("style", res.correct ? itemStyle(itemIcon(res.answer!, p.text), 64) : "");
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
    ? `<b>+${res.height} floors</b> · ${pct < 1 ? "under 1%" : `about ${Math.round(pct)}%`} picked this`
    : `<b>+0 floors</b>`;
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

const EMOJI: Record<string, string> = { Common: "⬜", Uncommon: "🟩", Rare: "🟦", Epic: "🟪", Legendary: "🟧", Mythic: "🟨" };
let shareText = "";

function finish(s: RunState): void {
  hidePrompt();
  world.setFocus(0.3);
  world.settle();
  world.setLandmarks(false);
  track("game_finish", { day: s.day_number, floors: s.total_height, top_pct: s.stats?.top_pct ?? 0 });
  $("play").classList.add("done");
  $("f-day").textContent = `Day ${s.day_number} complete`;
  $("final-height").textContent = String(s.total_height);
  const tier = TIERS[tierIndex(s.total_height)];
  $("final-tier").textContent = `Height ${s.total_height} · ${tier.name}`;

  // Bell curve of today's totals, your bar in gold with Jonesy on top.
  const hist = $("hist");
  hist.replaceChildren();
  const st = s.stats;
  if (st) {
    const max = Math.max(...st.buckets, 1);
    st.buckets.forEach((v, i) => {
      const bar = document.createElement("div");
      bar.className = "bar" + (i === st.your_bucket ? " you" : "");
      bar.style.setProperty("--h", `${Math.max(2, (v / max) * 100)}%`);
      bar.style.transitionDelay = `${i * 25}ms`;
      if (i === st.your_bucket) {
        const me = document.createElement("span");
        me.className = "me";
        void builders().then((a) => drawBuilder(me, a, "jonesy", "idle", 0, 0.16));
        bar.append(me);
      }
      hist.append(bar);
    });
    requestAnimationFrame(() => requestAnimationFrame(() => hist.classList.add("grow")));
    const players = st.players === 1 ? "1 player" : `${st.players.toLocaleString()} players`;
    $("f-top-big").textContent = `Top ${st.top_pct}%`;
    $("f-top").textContent = `of today's ${players}`;
  } else {
    $("f-top-big").textContent = "";
    $("f-top").textContent = "";
  }
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  $("f-next").textContent = `Day ${s.day_number + 1} starts at ${reset.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} your time`;

  // One little 90s column per prompt, as tall as what you built.
  const cols = $("cols");
  cols.replaceChildren(
    ...s.results.map((r, i) => {
      const col = document.createElement("div");
      col.className = "col";
      const rar = rarityOf(r.height);
      const track = document.createElement("div");
      track.className = "track";
      const fill = document.createElement("div");
      fill.className = "fill";
      fill.style.setProperty("--h", `${(r.height / 30) * 100}%`);
      fill.style.setProperty("--c", rar.color);
      fill.style.transitionDelay = `${300 + i * 70}ms`;
      const top = document.createElement("span");
      top.className = r.answer ? "cap" : "cap x";
      if (r.answer) top.setAttribute("style", itemStyle(itemIcon(r.answer, r.prompt), 28));
      fill.append(top);
      track.append(fill);
      const lab = document.createElement("span");
      lab.className = "lab";
      lab.innerHTML = r.answer ? `<b style="color:${rar.color}">+${r.height}</b>` : `<b class="none">0</b>`;
      col.title = r.answer ? `${r.prompt}: ${pretty(r.answer)} (+${r.height}, ${rar.name})` : `${r.prompt}: no build`;
      col.append(track, lab);
      return col;
    }),
  );
  requestAnimationFrame(() => requestAnimationFrame(() => cols.classList.add("grow")));

  const squares = s.results.map((r) => (r.answer ? EMOJI[rarityOf(r.height).name] : "🟥")).join("");
  shareText = [
    `FortKrillion · Day ${s.day_number}`,
    `🏗️ ${s.total_height} floors${st ? ` · Top ${st.top_pct}%` : ""}`,
    squares,
    location.origin,
  ].join("\n");
  $("finish").hidden = false;
}

async function copyResult(btn: HTMLElement, share: boolean): Promise<void> {
  sfx.click();
  track("share", { method: share && "share" in navigator ? "share" : "copy" });
  try {
    if (share && navigator.share) { await navigator.share({ text: shareText }); return; }
    await navigator.clipboard.writeText(shareText);
    const was = btn.textContent;
    btn.textContent = "Copied!";
    window.setTimeout(() => (btn.textContent = was), 1400);
  } catch { /* cancelled */ }
}


export function wireInput(): void {
  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $<HTMLInputElement>("answer").value.trim();
    if (text) void send(text);
  });
  $("next").addEventListener("click", () => onNext?.());
  $("copy").addEventListener("click", (e) => void copyResult(e.currentTarget as HTMLElement, false));
  $("share").addEventListener("click", (e) => void copyResult(e.currentTarget as HTMLElement, true));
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
      state: { run_id: "", day_number: 0, total_height: total, results: [], prompt: null, finished: i === heights.length - 1, stats: null },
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
