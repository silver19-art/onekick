import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAMES, cost, count, legacy, newCareer, nextKick, offseason, pct, proYears, reportToCamp, retire, settle, sign, giveUp, tune, upgrade, rating, type Career, type Skill } from "@/lib/career";
import { rng } from "@/lib/rules";
import { simulate } from "@/lib/physics";

/** Plays a whole career with a kicker who makes his kicks `skill` better or worse than usual. */
function live(seed: number, skill: number): Career {
  const r = rng(seed * 31 + 7);
  let c = newCareer("Test", seed);
  for (let i = 0; i < 4000 && c.phase !== "over"; i++) {
    for (const s of ["leg", "aim", "wind"] as Skill[]) c = upgrade(c, s);
    const before = JSON.stringify(c);
    if (c.phase === "season" || c.phase === "tryout") {
      const m = nextKick(c), p = 1.16 - m.yards * 0.0088 + skill, made = r() < p;
      expect(nextKick(c)).toEqual(m);
      expect(m.yards).toBeGreaterThanOrEqual(20); expect(m.yards).toBeLessThanOrEqual(58); expect(m.foe.id).not.toBe(c.team);
      expect(m.scene.us).toBeGreaterThanOrEqual(0);
      c = settle(c, { made, reason: made ? "good" : "left", hitPost: false, feet: 3 }).career;
    } else if (c.phase === "recap") c = c.stage === "pro" && c.age >= 41 ? retire(c) : offseason(c);
    else if (c.phase === "draft") c = reportToCamp(c);
    else c = c.offers.length ? sign(c, c.offers[0]) : giveUp(c);
    expect(JSON.stringify(c)).not.toBe(before);
    expect(c.trust).toBeGreaterThanOrEqual(0); expect(c.points).toBeGreaterThanOrEqual(0); expect(c.year.tried).toBeLessThanOrEqual(GAMES.pro + 2);
  }
  expect(c.phase).toBe("over");
  return c;
}
const group = (skill: number) => Array.from({ length: 300 }, (_, i) => live(i + 1, skill));
const share = (g: Career[], f: (c: Career) => boolean) => g.filter(f).length / g.length;

describe("career", () => {
  const good = group(0.06), okay = group(-0.05), bad = group(-0.4);
  it("always reaches an ending, and better kickers go further", () => {
    const row = (g: Career[]) => ({ pros: share(g, (c) => proYears(c) > 0), hall: share(g, (c) => legacy(c).hall), years: g.reduce((n, c) => n + proYears(c), 0) / g.length, titles: g.reduce((n, c) => n + count(c, "Champion"), 0) / g.length, allLeague: g.reduce((n, c) => n + count(c, "All-League"), 0) / g.length, score: g.map((c) => legacy(c).score).sort((a, b) => a - b)[150], fg: pct(g.reduce((l, c) => ({ ...l, made: l.made + c.pro.made, tried: l.tried + c.pro.tried }), { made: 0, tried: 0, long: 0, winners: 0, exp: 0 })), rec: g.reduce((n, c) => n + c.records.length, 0) / g.length });
    if (process.env.SHOW) writeFileSync("/tmp/career.json", JSON.stringify([row(good), row(okay), row(bad)], null, 1));
    expect(row(good).pros).toBeGreaterThan(0.9);
    expect(row(good).hall).toBeGreaterThan(0.2); expect(row(good).hall).toBeLessThan(0.85);
    expect(row(okay).hall).toBeLessThan(row(good).hall);
    expect(row(bad).pros).toBeLessThan(0.25);
  });
  it("makes every skill matter", () => {
    const c = newCareer("A", 1), calm = { sky: "clear" as const, windX: 0, windZ: 0 }, full = (s: Skill) => ({ ...c, skills: { leg: 5, aim: 0, wind: 0, [s]: 10 } });
    const go = (k: Career, aim: number, yards: number, windX: number) => { const [i, w] = tune(k, { aim, power: 1, curve: 0 }, { ...calm, windX }); return simulate(i, yards, w).made; };
    expect(go(c, 0, 58, 0)).toBe(false); expect(go(full("leg"), 0, 58, 0)).toBe(true);
    expect(go(full("wind"), 0.09, 45, 0)).toBe(false); expect(go(full("aim"), 0.09, 45, 0)).toBe(true);
  });
  it("charges more for higher levels and never overspends", () => {
    expect(cost(9)).toBeGreaterThan(cost(0));
    const broke = { ...newCareer("A", 1), points: 0 };
    expect(upgrade(broke, "leg")).toBe(broke);
    expect(rating(broke)).toBeGreaterThan(50);
  });
});
