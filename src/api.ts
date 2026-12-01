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
