import type { Conditions, Scenario } from "./rules";

/** Famous real kicks, told by their facts and the kicker's name only: no team, league or game names. Our own made-up uniforms. */
export type Kind = "long" | "winner" | "miss" | "college";
export type Moment = {
  id: string; kind: Kind; when: string; title: string;
  /** Who really took the kick. */
  kicker: string; yards: number; angle: number; cond: Conditions; temp?: string;
  us: number; them: number; clock: string; period: string; stake: string;
  /** What really happened, in a few words. */
  real: string; realMade: boolean; after: { good: string; bad: string };
};
const calm: Conditions = { sky: "clear", windX: 0, windZ: 0 };
export const KINDS: { id: Kind; name: string }[] = [
  { id: "long", name: "Record kicks" }, { id: "winner", name: "Title winners" }, { id: "miss", name: "Famous misses" }, { id: "college", name: "College" },
];
export const MOMENTS: Moment[] = [
  { id: "68", kind: "long", when: "November 2025", title: "The longest ever", kicker: "Cam Little", yards: 68, angle: 0, cond: calm, us: 0, them: 6, clock: "0:04", period: "2nd", stake: "Last play of the half, under a roof. Nobody in pro history had made one this long.", real: "Good. A new pro record.", realMade: true, after: { good: "You matched the all-time record.", bad: "The record survives another day." } },
  { id: "66", kind: "long", when: "September 2021", title: "Off the crossbar", kicker: "Justin Tucker", yards: 66, angle: 0, cond: calm, us: 16, them: 17, clock: "0:03", period: "4th", stake: "Down 1 indoors. Make it and you win, from farther than anyone ever had.", real: "Good. It bounced off the crossbar and over, for the win and the record.", realMade: true, after: { good: "You win 19-17.", bad: "You lose 17-16." } },
  { id: "64", kind: "long", when: "December 2013", title: "Thin, frozen air", kicker: "Matt Prater", yards: 64, angle: -0.03, cond: { sky: "clear", windX: 0, windZ: 0, thin: true }, temp: "14°F, a mile above sea level", us: 17, them: 21, clock: "0:03", period: "2nd", stake: "End of the half in the mountains. The ball is cold and hard.", real: "Good, barely clearing the bar. A new record at the time.", realMade: true, after: { good: "You cut it to 21-20 at the half.", bad: "Still 21-17 at the half." } },
  { id: "63", kind: "long", when: "November 1970", title: "Sixty-three to win", kicker: "Tom Dempsey", yards: 63, angle: 0, cond: { sky: "clear", windX: 0, windZ: 0 }, us: 16, them: 17, clock: "0:02", period: "4th", stake: "Down 1, two seconds left. No one has ever made one from here.", real: "Good, as time ran out. It stood as the record for 43 years.", realMade: true, after: { good: "You win 19-17.", bad: "You lose 17-16." } },
  { id: "48", kind: "winner", when: "February 2002", title: "Last play of the title game", kicker: "Adam Vinatieri", yards: 48, angle: 0, cond: calm, us: 17, them: 17, clock: "0:07", period: "4th", stake: "Tied in the championship, indoors. Make it and you're champions.", real: "Good, on the final play. The first title game won on the last snap.", realMade: true, after: { good: "Champions, 20-17.", bad: "Still 17-17. Overtime." } },
  { id: "45", kind: "winner", when: "January 2002", title: "Through the blizzard", kicker: "Adam Vinatieri", yards: 45, angle: 0.02, cond: { sky: "snow", windX: -3, windZ: 9 }, temp: "Inches of snow on the field", us: 10, them: 13, clock: "0:27", period: "4th", stake: "Playoffs. Down 3, into the wind, in a snowstorm. Make it to force overtime.", real: "Good, low through the snow. They won in overtime.", realMade: true, after: { good: "Tied at 13. Overtime.", bad: "You lose 13-10." } },
  { id: "41", kind: "winner", when: "February 2004", title: "Four seconds left", kicker: "Adam Vinatieri", yards: 41, angle: 0, cond: calm, us: 29, them: 29, clock: "0:04", period: "4th", stake: "Tied in the championship. Make it and you win the title.", real: "Good. Champions again, two years later.", realMade: true, after: { good: "Champions, 32-29.", bad: "Still 29-29. Overtime." } },
  { id: "47", kind: "miss", when: "January 1991", title: "Wide right", kicker: "Scott Norwood", yards: 47, angle: -0.05, cond: { sky: "clear", windX: 0, windZ: 0 }, temp: "From the right hash, on grass", us: 19, them: 20, clock: "0:08", period: "4th", stake: "Down 1 in the championship. Longer than he'd ever made on grass.", real: "Missed, wide right. The only title game ever decided by one point.", realMade: false, after: { good: "Champions, 22-20.", bad: "You lose 20-19." } },
  { id: "43", kind: "miss", when: "January 2019", title: "The double doink", kicker: "Cody Parkey", yards: 43, angle: 0, cond: { sky: "clear", windX: -11, windZ: 4.6 }, temp: "39° and cloudy", us: 15, them: 16, clock: "0:10", period: "4th", stake: "Playoffs. Down 1, and the other side just iced you with a timeout.", real: "Missed. Tipped, off the left upright, off the crossbar, and out.", realMade: false, after: { good: "You win 18-16.", bad: "You lose 16-15." } },
  { id: "27", kind: "miss", when: "January 2016", title: "Six below zero", kicker: "Blair Walsh", yards: 27, angle: 0.04, cond: { sky: "clear", windX: -4, windZ: 8 }, temp: "-6°F, wind chill -25°F", us: 9, them: 10, clock: "0:26", period: "4th", stake: "Playoffs. Down 1, a chip shot into a frozen wind.", real: "Missed, hooked left. The shortest late playoff miss of its kind.", realMade: false, after: { good: "You win 12-10.", bad: "You lose 10-9." } },
  { id: "57", kind: "college", when: "November 2013", title: "One second, 57 yards", kicker: "Adam Griffith", yards: 57, angle: 0.03, cond: { sky: "clear", windX: 0, windZ: 0 }, us: 28, them: 28, clock: "0:01", period: "4th", stake: "Tied in a huge rivalry game, after review put one second back. A freshman lines up.", real: "Short. It was caught in the end zone and run back 109 yards for a touchdown.", realMade: false, after: { good: "You win 31-28.", bad: "Short, and here comes the return..." } },
  { id: "34", kind: "college", when: "November 1991", title: "No. 1 vs. No. 2", kicker: "Gerry Thomas", yards: 34, angle: -0.06, cond: { sky: "clear", windX: 0, windZ: 0 }, us: 16, them: 17, clock: "0:29", period: "4th", stake: "Top-ranked and down 1 to No. 2. He'd made all three earlier.", real: "Missed, wide right, and the No. 2 team won.", realMade: false, after: { good: "You win 19-17.", bad: "You lose 17-16." } },
];
export function sceneOf(m: Moment): Scenario {
  return { us: m.us, them: m.them, clock: m.clock, period: m.period, sub: m.period === "2nd" ? "2nd quarter" : "4th quarter", tag: "", line: m.stake, good: m.after.good, bad: m.after.bad, home: "Us", away: "Them" };
}
/** One star for a make, two for a clean one, three for room to spare. */
export const starsFor = (f: { made: boolean; hitPost: boolean; feet: number }) => (!f.made ? 0 : f.hitPost ? 1 : f.feet >= 4 ? 3 : 2);
