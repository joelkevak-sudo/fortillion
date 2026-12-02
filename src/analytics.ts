// Page visits and a few game events, sent to Vercel Web Analytics (turned on
// in the Vercel dashboard) and to Google Analytics 4 when VITE_GA_ID is set
// at build time (Vercel > Settings > Environment Variables, e.g. G-ABC123).
import { inject, track as vercelTrack } from "@vercel/analytics";

type Props = Record<string, string | number | boolean>;

const GA_ID = (import.meta.env.VITE_GA_ID as string | undefined)?.trim() ?? "";
const off = new URLSearchParams(location.search).has("demo") || location.hostname === "localhost";

declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
}

export function startAnalytics(): void {
  if (off) return;
  inject();
  if (/^G-[A-Z0-9]+$/.test(GA_ID)) {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.append(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer!.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA_ID);
  }
}

/** Records a game event in both tools; never throws. */
export function track(name: string, props: Props = {}): void {
  if (off) return;
  try { vercelTrack(name, props); } catch { /* fine */ }
  try { window.gtag?.("event", name, props); } catch { /* fine */ }
}
