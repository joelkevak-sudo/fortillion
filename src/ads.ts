// One Google AdSense banner under the start card. It only appears once the
// publisher and slot IDs are set (VITE_ADSENSE_CLIENT = ca-pub-..., and
// VITE_ADSENSE_SLOT = the ad unit's number), so nothing empty shows before
// then. `?adpreview` shows a grey placeholder to check the layout.

const CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined)?.trim() ?? "";
const SLOT = (import.meta.env.VITE_ADSENSE_SLOT as string | undefined)?.trim() ?? "";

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
  const s = document.createElement("script");
  s.async = true;
  s.crossOrigin = "anonymous";
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
  document.head.append(s);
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
