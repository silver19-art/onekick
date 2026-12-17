import { simulate, cleanInput, type KickInput, type Reason } from "./physics";
import { ENDLESS_MAX, conditionsFor, conditionsFrom, distanceFor, liveStreak, spotFor } from "./rules";

export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;
export type Kick = { day: number; yards: number; made: boolean; reason: Reason; feet: number; hitPost: boolean };
export type Player = { streak: number; best: number; lastDay: number | null; name: string | null; endless: number };
export type Stats = { kicks: number; makes: number };
export type Leader = { name: string; n: number; you: boolean };
export type Store = Awaited<ReturnType<typeof makeStore>>;

const SCHEMA = [
  `create table if not exists players (
    id uuid primary key, name text, streak int not null default 0, best int not null default 0,
    last_day int, created_at timestamptz not null default now())`,
  `create table if not exists kicks (
    player uuid not null references players(id), day int not null, yards int not null, made boolean not null,
    reason text not null, feet real not null, hit_post boolean not null,
    aim real not null, power real not null, curve real not null, created_at timestamptz not null default now(),
    primary key (player, day))`,
  `alter table players add column if not exists endless int not null default 0`,
  `create index if not exists players_endless on players(endless desc)`,
  `create index if not exists kicks_day on kicks(day)`,
  `create index if not exists players_streak on players(streak desc)`,
  `create index if not exists players_best on players(best desc)`,
];

export async function makeStore(q: Query) {
  for (const s of SCHEMA) await q(s);

  const player = async (id: string): Promise<Player | null> => {
    const [p] = await q<{ streak: number; best: number; last_day: number | null; name: string | null; endless: number }>("select streak, best, last_day, name, endless from players where id = $1", [id]);
    return p ? { streak: p.streak, best: p.best, lastDay: p.last_day, name: p.name, endless: p.endless } : null;
  };
  const kickOn = async (id: string, day: number): Promise<Kick | null> => {
    const [k] = await q<{ yards: number; made: boolean; reason: Reason; feet: number; hit_post: boolean }>("select yards, made, reason, feet, hit_post from kicks where player = $1 and day = $2", [id, day]);
    return k ? { day, yards: k.yards, made: k.made, reason: k.reason, feet: k.feet, hitPost: k.hit_post } : null;
  };
  const stats = async (day: number): Promise<Stats> => {
    const [s] = await q<{ kicks: number; makes: number }>("select count(*)::int as kicks, (count(*) filter (where made))::int as makes from kicks where day = $1", [day]);
    return s;
  };

  return {
    player, kickOn, stats,
    /** One kick per player per day. The distance and result are worked out here, never taken from the browser. */
    async kick(id: string, day: number, raw: KickInput) {
      await q("insert into players (id) values ($1) on conflict do nothing", [id]);
      const before = (await player(id))!;
      if (before.lastDay !== day) {
        const input = cleanInput(raw);
        const alive = liveStreak(before, day);
        const yards = distanceFor(alive);
        const f = simulate(input, yards, conditionsFor(day));
        const streak = f.made ? alive + 1 : 0;
        // One statement, so two taps at once can never count twice.
        await q(
          `with k as (
             insert into kicks (player, day, yards, made, reason, feet, hit_post, aim, power, curve)
             values ($1::uuid, $2::int, $3::int, $4::boolean, $5::text, $6::real, $7::boolean, $8::real, $9::real, $10::real)
             on conflict do nothing returning player)
           update players set streak = $11::int, best = greatest(best, $11::int), last_day = $2::int
           where id = $1::uuid and exists (select 1 from k)`,
          [id, day, yards, f.made, f.reason, f.feet, f.hitPost, input.aim, input.power, input.curve, streak],
        );
      }
      return { kick: (await kickOn(id, day))!, player: (await player(id))!, stats: await stats(day) };
    },
    /** Replays the whole run from its seed, so only a streak that really happened can count. */
    async endless(id: string, run: number, kicks: KickInput[]) {
      let made = 0;
      for (const raw of kicks.slice(0, ENDLESS_MAX)) {
        const s = spotFor(run, made);
        if (!simulate(raw, s.yards, conditionsFrom(s.seed), s.angle).made) break;
        made++;
      }
      await q("insert into players (id, endless) values ($1::uuid, $2::int) on conflict (id) do update set endless = greatest(players.endless, $2::int)", [id, made]);
      return { made, player: (await player(id))! };
    },
    async rename(id: string, name: string): Promise<boolean> {
      return (await q("update players set name = $2 where id = $1 returning id", [id, name])).length > 0;
    },
    async leaders(id: string | null, day: number) {
      const me = id ?? "00000000-0000-0000-0000-000000000000";
      const now = await q<Leader>(`select name, streak as n, id = $1::uuid as you from players where name is not null and streak > 0 and last_day >= $2::int - 1 order by streak desc, created_at limit 25`, [me, day]);
      const ever = await q<Leader>(`select name, best as n, id = $1::uuid as you from players where name is not null and best > 0 order by best desc, created_at limit 25`, [me]);
      const endless = await q<Leader>(`select name, endless as n, id = $1::uuid as you from players where name is not null and endless > 0 order by endless desc, created_at limit 25`, [me]);
      return { now, ever, endless };
    },
  };
}
