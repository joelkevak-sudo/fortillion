import "./style.css";
import { fetchToday, type Today } from "./api";
import { play, wireInput, chooseBuilder, chosenBuilder, demo } from "./game";
import { builders, drawBuilder } from "./sprites";
import * as world from "./world";
import { isMuted, setMuted, unlock } from "./sfx";

world.setBuilder(chosenBuilder());
world.setHeight(0);
world.setFocus(0.72);

// Sound toggle (top right), remembered per browser.
const mute = document.getElementById("mute") as HTMLButtonElement;
const showMute = () => {
  mute.setAttribute("aria-pressed", String(isMuted()));
  mute.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on");
  mute.textContent = isMuted() ? "🔇" : "🔊";
};
mute.addEventListener("click", () => { unlock(); setMuted(!isMuted()); showMute(); });
showMute();

const demoParam = new URLSearchParams(location.search).get("demo");
if (demoParam !== null) {
  const hs = demoParam ? demoParam.split(",").map(Number) : [6, 14, 0, 23, 9, 30, 11];
  document.addEventListener("click", () => void demo(hs), { once: true });
}

const dayEl = document.getElementById("day") as HTMLParagraphElement;
const metaEl = document.getElementById("meta") as HTMLParagraphElement;
const startBtn = document.getElementById("start") as HTMLButtonElement;

function localResetTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function render(today: Today): void {
  dayEl.textContent = `Day ${today.day_number}`;
  const players =
    today.players_today === 1 ? "1 player so far" : `${today.players_today.toLocaleString()} players so far`;
  metaEl.textContent = `${players} · Day ${today.day_number + 1} starts at ${localResetTime(today.next_reset_utc)} your time`;
  const ready = today.prompts_ready === 7;
  startBtn.disabled = !ready;
  startBtn.textContent = ready ? "Start building" : "Prompts coming soon";
}

fetchToday()
  .then(render)
  .catch((err: unknown) => {
    dayEl.textContent = "The island is offline";
    metaEl.textContent = err instanceof Error ? err.message : "Try again in a minute.";
    startBtn.textContent = "Start";
  });

wireInput();
startBtn.addEventListener("click", () => void play());

// Builder picker: one idle frame per character from the sprite sheet.
const picker = document.getElementById("picker") as HTMLDivElement;
void builders().then((atlas) => {
  const names = Object.keys(atlas.characters);
  const render = () => {
    const current = chosenBuilder();
    picker.replaceChildren(
      ...names.map((name) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pick";
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(name === current));
        b.setAttribute("aria-label", name);
        const fig = document.createElement("span");
        drawBuilder(fig, atlas, name, "idle", 0, 0.3);
        b.append(fig);
        b.addEventListener("click", () => { chooseBuilder(name); render(); });
        return b;
      }),
    );
  };
  render();
});
