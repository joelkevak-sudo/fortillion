// One Google AdSense banner at the bottom of the start screen. The AdSense
// script itself is in index.html (Google checks for it there). The banner
// uses David's "banner" ad unit (VITE_ADSENSE_SLOT overrides it). It is kept
// to horizontal shapes so it never covers the game. `?adpreview` shows a
// placeholder for layout checks.

const CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined)?.trim() || "ca-pub-7867852228962200";
const SLOT = (import.meta.env.VITE_ADSENSE_SLOT as string | undefined)?.trim() || "9294448697"; // "banner" unit

declare global { interface Window { adsbygoogle?: unknown[] } }

export function startAds(): void {
  const box = document.getElementById("ad");
  if (!box) return;
  const preview = new URLSearchParams(location.search).has("adpreview");
  const ready = /^ca-pub-\d+$/.test(CLIENT) && /^\d+$/.test(SLOT);
  if (!ready && !preview) return;
  box.hidden = false;
  if (!ready) {
    box.querySelector(".ad-fill")!.classList.add("ad-dummy");
    return;
  }
  const ins = document.createElement("ins");
  ins.className = "adsbygoogle";
  ins.style.display = "block";
  ins.dataset.adClient = CLIENT;
  ins.dataset.adSlot = SLOT;
  ins.dataset.adFormat = "horizontal";
  ins.dataset.fullWidthResponsive = "true";
  box.querySelector(".ad-fill")!.append(ins);
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked */ }
}
