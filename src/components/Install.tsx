"use client";
import { Sheet } from "./Sheets";

/** The browser's own install prompt, on Android Chrome; iPhone has none, so it gets steps. */
type Deferred = Event & { prompt(): Promise<void> };
let deferred: Deferred | null = null;
if (typeof window !== "undefined") window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as Deferred; });

const KEY = "onekick:tip";
type Kind = "ios" | "ios-other" | "android";

/** Which phone the player is on, or null when the tip shouldn't show (desktop, or already opened from the Home Screen). */
export function installKind(): Kind | null {
  if (typeof window === "undefined") return null;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone || matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches) return null;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Twitter|Instagram|FBAN|FBAV|Snapchat|TikTok/.test(ua) ? "ios" : "ios-other";
  if (/Android/.test(ua)) return "android";
  return null;
}

/** Shown on a phone's first visit, then at most twice more, a week apart. */
export function shouldTip(): boolean {
  if (!installKind()) return false;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "{}") as { n?: number; at?: number };
    return (s.n ?? 0) < 3 && Date.now() - (s.at ?? 0) > 7 * 864e5;
  } catch { return true; }
}

export function Install({ onClose }: { onClose: () => void }) {
  const kind = installKind() ?? "ios";
  const done = () => {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ n: (s.n ?? 0) + 1, at: Date.now() })); } catch {}
    onClose();
  };
  const install = async () => { if (!deferred) return; await deferred.prompt(); deferred = null; done(); };
  return (
    <Sheet title="Play it like an app" onClose={done}>
      <p>Add One Kick to your Home Screen. It opens full screen, with no browser bar in the way of your swipe.</p>
      {kind === "android" && deferred
        ? <button className="main wide" onClick={install}>Add to Home Screen</button>
        : <ol className="steps">
            {kind === "ios-other" && <li>Open this page in <b>Safari</b>.</li>}
            {kind === "android"
              ? <><li>Tap the <b>⋮</b> menu at the top right.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li></>
              : <><li>Tap the <b>Share</b> button. On newer iPhones it&apos;s under the <b>•••</b> next to the address.</li><li>Tap <b>Add to Home Screen</b>.</li><li>Keep <b>Open as Web App</b> on and tap <b>Add</b>.</li></>}
            <li>Play from the One Kick icon.</li>
          </ol>}
      <button className="link" onClick={done}>Not now</button>
    </Sheet>
  );
}
