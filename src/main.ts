import "./style.css";
import { fetchToday, type Today } from "./api";
import { play, wireInput, demo } from "./game";
import * as world from "./world";
import { isMuted, setMuted, unlock } from "./sfx";
import { startAnalytics } from "./analytics";
import { startAds } from "./ads";

startAnalytics();
startAds();

world.setBuilder("jonesy");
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
