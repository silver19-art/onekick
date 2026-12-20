import type { Kick, Recent } from "@/lib/store";
import { conditionsFor, gameNumber, scenarioFor, scoreFor, kickerType, skyWords, windSpeed, windWords } from "@/lib/rules";

/** The streak as squares, oldest first: green made, red missed, black skipped. */
export const grid = (r: Recent = []) => r.map((m) => (m === null ? "⬛" : m ? "🟩" : "🟥")).join("");

/** A 1080 x 1350 picture of today's kick, for sharing where a picture gets more attention than text. */
export async function drawCard(k: Kick, streak: number, recent: Recent, headline: string, url: string): Promise<Blob> {
  const W = 1080, H = 1350, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!, cond = conditionsFor(k.day);
  const night = g.createLinearGradient(0, 0, 0, H);
  night.addColorStop(0, "#060a1a"); night.addColorStop(0.62, "#101a38"); night.addColorStop(0.63, "#2e5a2a"); night.addColorStop(1, "#1d3d1c");
  g.fillStyle = night; g.fillRect(0, 0, W, H);
  // Yard lines on the grass, and a goal post standing over them
  g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 6;
  for (let i = 0; i < 6; i++) { const y = 860 + i * i * 22 + i * 30; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.globalAlpha = 0.28; g.strokeStyle = "#f5c21b"; g.lineWidth = 16; g.lineCap = "round";
  g.beginPath(); g.moveTo(W / 2, 850); g.lineTo(W / 2, 700); g.moveTo(W / 2 - 170, 700); g.lineTo(W / 2 + 170, 700); g.moveTo(W / 2 - 170, 700); g.lineTo(W / 2 - 170, 420); g.moveTo(W / 2 + 170, 700); g.lineTo(W / 2 + 170, 420); g.stroke();
  g.globalAlpha = 1;
  g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 18;

  const t = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "center") => { g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(s, x, y, W - 120); };
  t(`ONE KICK  #${gameNumber(k.day)}`, W / 2, 130, "72px Graduate, serif", "#ffffff");
  t(`${k.yards}`, W / 2, 360, "800 230px 'Archivo Variable', sans-serif", k.made ? "#ffd23f" : "#ff6a55");
  t("YARDS", W / 2, 420, "800 44px 'Archivo Variable', sans-serif", "rgba(255,255,255,.7)");
  t(headline, W / 2, 560, "800 92px 'Archivo Variable', sans-serif", "#ffffff");
  t(`${scenarioFor(k.day).tag[0].toUpperCase()}${scenarioFor(k.day).tag.slice(1)}  ·  ${windSpeed(cond)} mph ${windWords(cond).toLowerCase()}${cond.sky === "clear" ? "" : `, ${skyWords[cond.sky].toLowerCase()}`}`, W / 2, 630, "600 38px 'Archivo Variable', sans-serif", "rgba(255,255,255,.8)");

  // A dark card with the streak and the last ten days
  g.shadowBlur = 0;
  g.fillStyle = "rgba(4,7,18,.82)"; g.beginPath(); g.roundRect(80, 900, W - 160, 330, 36); g.fill();
  t(k.made ? `Streak: ${streak}` : "Streak reset", W / 2, 990, "800 64px 'Archivo Variable', sans-serif", "#ffffff");
  t(`${scoreFor(k)}/1000  ·  ${kickerType(k)}`, W / 2, 1050, "600 40px 'Archivo Variable', sans-serif", "rgba(255,255,255,.75)");
  const cells = recent.slice(-10), size = 62, gap = 14, x0 = W / 2 - (cells.length * (size + gap) - gap) / 2;
  cells.forEach((m, i) => { g.fillStyle = m === null ? "#2a2f3c" : m ? "#3cc16a" : "#e5493a"; g.beginPath(); g.roundRect(x0 + i * (size + gap), 1100, size, size, 12); g.fill(); });
  if (url) t(url.replace(/^https?:\/\//, ""), W / 2, 1300, "700 40px 'Archivo Variable', sans-serif", "#ffd23f");
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no image"))), "image/png"));
}

/** Shares the picture where the phone allows it, otherwise saves it. */
export async function sharePicture(blob: Blob, text: string, say: (s: string) => void) {
  const file = new File([blob], "one-kick.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "one-kick.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  say("Saved"); setTimeout(() => say(""), 2000);
}
