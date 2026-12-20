import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { checkName } from "@/lib/names";
import { readSwipe, simulate, YARD, type KickInput } from "@/lib/physics";
import { BALLS, conditionsFor, dayKey, distanceFor, liveStreak, msToNextDay, scenarioFor, scoreFor, kickerType, conditionsFrom, spotFor, spotWords, unlockedBetween, windSpeed } from "@/lib/rules";
import { makeStore, type Store } from "@/lib/store";
import { weekKey, weeklyMoment } from "@/lib/moments";

const calm = { sky: "clear", windX: 0, windZ: 0 } as const;
const D0 = dayKey(Date.UTC(2026, 11, 17, 18));
/** Search for a kick that goes in, to play a perfect player. */
function solve(yards: number, day: number): KickInput | null {
  for (const power of [1, 0.85, 0.7]) for (let a = 0; a <= 0.5; a += 0.01) for (const aim of [a, -a]) {
    const k = { aim, power, curve: 0 };
    if (simulate(k, yards, conditionsFor(day)).made) return k;
  }
  return null;
}
function solveSpot(run: number, n: number): KickInput | null {
  const s = spotFor(run, n);
  for (const power of [1, 0.85, 0.7]) for (let a = 0; a <= 0.5; a += 0.01) for (const aim of [a, -a]) {
    const k = { aim, power, curve: 0 };
    if (simulate(k, s.yards, conditionsFrom(s.seed), s.angle).made) return k;
  }
  return null;
}
const miss: KickInput = { aim: 0.8, power: 1, curve: 0 };

describe("rules", () => {
  it("starts at 20, adds a yard a day, and stops at 70", () => {
    expect([0, 1, 33, 48, 49, 99].map(distanceFor)).toEqual([20, 21, 53, 68, 69, 70]);
  });
  it("ends a streak when a day is skipped", () => {
    const r = { streak: 5, best: 5, lastDay: 100 };
    expect([100, 101, 102].map((d) => liveStreak(r, d))).toEqual([5, 5, 0]);
  });
  it("flips at midnight Eastern", () => {
    expect(dayKey(Date.UTC(2026, 11, 18, 4, 59, 59))).toBe(D0);
    expect(dayKey(Date.UTC(2026, 11, 18, 5, 0, 0))).toBe(D0 + 1);
    expect(msToNextDay(Date.UTC(2026, 11, 18, 4, 59, 0))).toBe(60000);
  });
  it("writes scenarios that add up", () => {
    for (let d = D0; d < D0 + 400; d++) {
      const s = scenarioFor(d);
      expect(s.them - s.us).toBeGreaterThanOrEqual(0);
      expect(s.them - s.us).toBeLessThanOrEqual(3);
      if (s.good.startsWith("You win")) expect(s.us + 3).toBeGreaterThan(s.them); else expect(s.us + 3).toBe(s.them);
    }
  });
  it("scores 0 to 1,000 and always ranks a make over a miss", () => {
    const k = { yards: 20, made: true, reason: "good", feet: 0, hitPost: false };
    expect(scoreFor({ ...k, yards: 80, feet: 9 })).toBe(1000);
    expect(scoreFor(k)).toBeGreaterThan(scoreFor({ ...k, made: false, reason: "left" }));
    expect(scoreFor({ ...k, made: false, reason: "blocked" })).toBe(0);
    expect(scoreFor({ ...k, made: false, reason: "right", feet: 90 })).toBe(0);
    expect(kickerType({ ...k, feet: 8 })).toBe("Automatic");
  });
  it("unlocks each item once", () => {
    expect(unlockedBetween(2, 3).map((u) => u.id)).toEqual(["white"]);
    expect(unlockedBetween(3, 3)).toEqual([]);
    expect(BALLS.at(-1)!.need).toBe(50);
  });
  it("gives a fair, makeable kick from every distance for two years", () => {
    for (let d = D0; d < D0 + 730; d++) {
      expect(windSpeed(conditionsFor(d))).toBeLessThanOrEqual(21);
      for (const y of [20, 50]) expect(solve(y, d), `day ${d} from ${y}`).not.toBeNull();
    }
  }, 120000);
});

describe("flight", () => {
  it("calls the four results", () => {
    expect(simulate({ aim: 0, power: 0.8, curve: 0 }, 40, calm).reason).toBe("good");
    expect(simulate({ aim: -0.3, power: 0.8, curve: 0 }, 40, calm).reason).toBe("left");
    expect(simulate({ aim: 0.3, power: 0.8, curve: 0 }, 40, calm).reason).toBe("right");
    expect(simulate({ aim: 0, power: 0, curve: 0 }, 60, calm).reason).toBe("short");
  });
  it("is pushed by wind and bent by curve, the way the screen says", () => {
    const x = (c: number, w: number) => { const p = simulate({ aim: 0, power: 0.8, curve: c }, 40, { ...calm, windX: w }).path; return p[p.length - 3]; };
    expect(x(0, 10)).toBeGreaterThan(0.5);
    expect(x(0, -10)).toBeLessThan(-0.5);
    expect(x(0.5, 0)).toBeGreaterThan(0.5);
  });
  it("can hit the post", () => {
    let hit = 0;
    for (let a = 0; a < 0.2; a += 0.0005) hit += +simulate({ aim: a, power: 0.6, curve: 0 }, 40, calm).hitPost;
    expect(hit).toBeGreaterThan(0);
  });
  it("gives the same answer twice", () => {
    const k = { aim: 0.0312345, power: 0.77777, curve: 0.1 };
    expect(simulate(k, 55, conditionsFor(D0))).toEqual(simulate(k, 55, conditionsFor(D0)));
    expect(-55 * YARD).toBeLessThan(0);
  });
  it("handles kicks from an angle", () => {
    const go = (aim: number, angle: number) => simulate({ aim, power: 0.85, curve: 0 }, 35, calm, angle);
    expect(go(0, 0.5).made).toBe(true);
    expect(go(0.09, 0.5).reason).toBe("right");
    expect(go(-0.09, -0.5).reason).toBe("left");
    // Mirror images must match, and a sharper angle must leave a smaller gap.
    const gap = (angle: number) => { let n = 0; for (let a = -0.15; a < 0.15; a += 0.0005) n += +go(a, angle).made; return n; };
    expect(Math.abs(gap(0.5) - gap(-0.5))).toBeLessThanOrEqual(2);
    expect(gap(0.6)).toBeLessThan(gap(0.3));
    expect(gap(0.3)).toBeLessThan(gap(0));
  });
  it("gives makeable endless spots that stay on the field", () => {
    for (let run = 0; run < 25; run++) for (let n = 0; n < 40; n++) {
      const s = spotFor(run * 7717, n), side = Math.abs(Math.sin(s.angle)) * s.yards * YARD;
      expect(side).toBeLessThanOrEqual(21.2);
      expect(s.yards).toBeGreaterThanOrEqual(20);
      expect(s.yards).toBeLessThanOrEqual(56);
      expect(solveSpot(run * 7717, n), `run ${run} kick ${n}`).not.toBeNull();
    }
    expect(spotWords({ yards: 30, angle: 0.5, seed: 1 })).toBe("way off to the left");
  }, 60000);
  it("blocks a late kick from anywhere", () => {
    expect(simulate({ aim: 0, power: 1, curve: 0, late: true }, 20, calm)).toMatchObject({ made: false, reason: "blocked" });
  });
  it("ignores taps, sideways and downward swipes", () => {
    const go = (x: number, y: number) => readSwipe([{ x: 200, y: 600, t: 0 }, { x: 200 + x, y: 600 + y, t: 150 }], 800);
    expect(go(0, -5)).toBeNull();
    expect(go(300, -60)).toBeNull();
    expect(go(0, 300)).toBeNull();
    expect(go(10, -300)!.power).toBeGreaterThan(0.5);
  });
});

describe("server", () => {
  let s: Store;
  beforeAll(async () => { const db = new PGlite(); s = await makeStore(async (t, p = []) => (await db.query(t, p)).rows as never); }, 60000);
  const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";

  it("counts one kick a day, even when sent twice at once", async () => {
    const k = solve(20, D0)!;
    const [a, b] = await Promise.all([s.kick(A, D0, k), s.kick(A, D0, miss)]);
    expect(a.kick).toEqual(b.kick);
    expect((await s.stats(D0)).kicks).toBe(1);
    const again = await s.kick(A, D0, miss);
    expect(again.kick.made).toBe(true);
    expect(again.player).toMatchObject({ streak: 1, best: 1 });
  });
  it("moves back a yard a day, then resets on a miss and keeps the best", async () => {
    for (let i = 1; i < 6; i++) expect((await s.kick(A, D0 + i, solve(20 + i, D0 + i)!)).kick).toMatchObject({ yards: 20 + i, made: true });
    const m = await s.kick(A, D0 + 6, miss);
    expect(m.kick).toMatchObject({ yards: 26, made: false });
    expect(m.player).toMatchObject({ streak: 0, best: 6 });
    expect((await s.kick(A, D0 + 7, solve(20, D0 + 7)!)).kick.yards).toBe(20);
  });
  it("resets after a skipped day", async () => {
    await s.kick(B, D0, solve(20, D0)!);
    await s.kick(B, D0 + 1, solve(21, D0 + 1)!);
    expect((await s.kick(B, D0 + 3, solve(20, D0 + 3)!)).kick.yards).toBe(20);
  });
  it("lists only named players whose streak is alive", async () => {
    expect((await s.leaders(A, D0 + 7)).now).toEqual([]);
    expect(await s.rename(A, "Aidan")).toBe(true);
    await s.rename(B, "Buddy");
    const l = await s.leaders(A, D0 + 7);
    expect(l.now).toEqual([{ name: "Aidan", n: 1, you: true }]);
    expect(l.ever.map((x) => [x.name, x.n, x.you])).toEqual([["Aidan", 6, true], ["Buddy", 2, false]]);
  });
  it("replays endless runs and only keeps what really happened", async () => {
    const good = [0, 1, 2, 3].map((n) => solveSpot(42, n)!);
    expect(await s.endless(A, 42, [...good, miss])).toMatchObject({ made: 4, player: { endless: 4, best: 6 } });
    expect((await s.endless(A, 42, [miss, ...good])).player.endless).toBe(4);
    const C = "33333333-3333-4333-8333-333333333333";
    expect((await s.endless(C, 42, good)).made).toBe(4);
    await s.rename(C, "Cass");
    expect((await s.leaders(A, D0 + 7)).endless.map((l) => [l.name, l.n])).toEqual([["Aidan", 4], ["Cass", 4]]);
  });
  it("screens names", () => {
    expect(checkName("  Big  Leg ")).toEqual({ name: "Big Leg" });
    for (const n of ["a", "x".repeat(15), "<b>hi</b>", "fuck", "f u c k", null]) expect(checkName(n)).toHaveProperty("error");
  });
});

describe("friends, streak history and the weekly moment", () => {
  let s: Store;
  const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222";
  beforeAll(async () => { const db = new PGlite(); s = await makeStore(async (t, p = []) => (await db.query(t, p)).rows as never); }, 60000);

  it("starts a board, lets a friend join by code, and leaves", async () => {
    const code = await s.createCrew(a);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(await s.joinCrew(b, code!)).toBe(true);
    expect(await s.joinCrew(b, "ZZZZZZ")).toBe(false);
    const [c] = await s.crews(a, 100);
    expect(c.members.length).toBe(2);
    await s.leaveCrew(b, code!);
    expect((await s.crews(b, 100)).length).toBe(0);
  });

  it("shows skipped days in the streak grid, but not today before the kick", async () => {
    const good = { aim: 0, power: 0.7, curve: 0 };
    await s.kick(a, 100, good);
    await s.kick(a, 102, good);
    expect(await s.recent(a, 102)).toEqual([true, null, true]);
    expect(await s.recent(a, 103)).toEqual([true, null, true]);
  });

  it("counts only the first try at this week's moment, scored on the server", async () => {
    const day = 20000, m = weeklyMoment(day);
    const r1 = await s.momentKick(a, day, { aim: 0, power: 1, curve: 0 });
    await s.momentKick(a, day + 1 - (weekKey(day + 1) === weekKey(day) ? 0 : 1), { aim: 0.5, power: 0.2, curve: 0 });
    expect(r1.stats.kicks).toBe(1);
    expect(r1.made).toBe(simulate({ aim: 0, power: 1, curve: 0 }, m.yards, m.cond, m.angle).made);
  });
});
