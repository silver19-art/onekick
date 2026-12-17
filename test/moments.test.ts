import { expect, it } from "vitest";
import { MOMENTS } from "@/lib/moments";
import { simulate } from "@/lib/physics";
it("every famous kick can be made with a good swipe, and none is free", () => {
  for (const m of MOMENTS) {
    let made = 0;
    for (let a = -0.3; a <= 0.3; a += 0.005) for (const p of [0.6, 0.75, 0.9, 1]) made += +simulate({ aim: a, power: p, curve: 0 }, m.yards, m.cond, m.angle).made;
    expect(made, m.id).toBeGreaterThan(0);
    expect(made, m.id).toBeLessThan(120 * 4 * 0.5);
  }
  expect(new Set(MOMENTS.map((m) => m.id)).size).toBe(MOMENTS.length);
});
