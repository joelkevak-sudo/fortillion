import "./style.css";
import { fetchToday, type Today } from "./api";
import { drawScene } from "./scene";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const dayEl = document.getElementById("day") as HTMLParagraphElement;
const metaEl = document.getElementById("meta") as HTMLParagraphElement;
const startBtn = document.getElementById("start") as HTMLButtonElement;

drawScene(canvas);

function localResetTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function render(today: Today): void {
  dayEl.textContent = `Day ${today.day_number}`;
  const players =
    today.players_today === 1 ? "1 player so far" : `${today.players_today.toLocaleString()} players so far`;
  metaEl.textContent = `${players} · Day ${today.day_number + 1} starts at ${localResetTime(today.next_reset_utc)} your time`;
  // The daily loop arrives in milestone 3; until then Start stays disabled.
  startBtn.disabled = true;
  startBtn.textContent = today.prompts_ready === 7 ? "Start" : "Prompts coming soon";
}

fetchToday()
  .then(render)
  .catch((err: unknown) => {
    dayEl.textContent = "The island is offline";
    metaEl.textContent = err instanceof Error ? err.message : "Try again in a minute.";
    startBtn.textContent = "Start";
  });
