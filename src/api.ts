export interface Today {
  day_number: number;
  date: string;
  next_reset_utc: string;
  prompts_ready: number;
  players_today: number;
}

export async function fetchToday(signal?: AbortSignal): Promise<Today> {
  const res = await fetch("/api/today", { signal, headers: { accept: "application/json" } });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* non-JSON error body */
    }
    throw new Error(message);
  }
  return (await res.json()) as Today;
}

// ---------- Daily run ----------

export interface PromptView { slot: number; text: string; tier: string; icon: string; seconds_left: number; ms_left: number; starts_in_ms: number }
export interface SlotResult { slot: number; prompt: string; icon: string; typed: string | null; answer: string | null; height: number }
export interface RunState {
  run_id: string;
  day_number: number;
  total_height: number;
  results: SlotResult[];
  prompt: PromptView | null;
  finished: boolean;
  stats: DayStats | null;
}
export interface DayStats { players: number; top_pct: number; buckets: number[]; bucket_size: number; your_bucket: number }
export interface AnswerResult { correct: boolean; keep_going: boolean; answer: string | null; share: number; height: number; top_answer: string | null; state: RunState }

const PLAYER_KEY = "fortillion.player";

/** Anonymous id kept in this browser so a run survives a refresh. */
export function playerId(): string {
  try {
    // ?newplayer starts over as a fresh player (handy for testing).
    if (new URLSearchParams(location.search).has("newplayer") && !sessionStorage.getItem("fortillion.fresh")) {
      sessionStorage.setItem("fortillion.fresh", "1");
      localStorage.removeItem(PLAYER_KEY);
    }
    const existing = localStorage.getItem(PLAYER_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(PLAYER_KEY, id);
    return id;
  } catch {
    return (window as unknown as { __pid?: string }).__pid ??= crypto.randomUUID();
  }
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-player-id": playerId() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const b = (await res.json()) as { error?: string };
      if (b.error) message = b.error;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const startRun = () => post<RunState>("/api/run");
export const submitAnswer = (run_id: string, slot: number, text: string) =>
  post<AnswerResult>("/api/answer", { run_id, slot, text });
