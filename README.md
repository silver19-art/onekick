# One Kick

One field goal a day. Make it and tomorrow's is a yard longer. Miss a kick, or miss a day, and you're back to 20.

Next.js, three.js, Postgres (Neon). Everything runs on free tiers.

| Want to change | File |
| --- | --- |
| Start distance, weather odds, unlocks | `src/lib/rules.ts` |
| Difficulty and ball flight | `src/lib/physics.ts` (power, loft, the 1.75 crosswind factor) |
| Stadiums, field, net, scoreboard frame | `src/game/stadium.ts` |
| Crowd and sideline people | `src/game/crowd.ts` |
| Players and referees | `src/game/player.ts`, `squad.ts`, `refs.ts` |
| Balls, camera, weather, scoreboard text | `src/game/stage.ts` |
| Screens and wording | `src/components/` |

## Modes

- **Daily:** one kick, same weather for everyone, a yard longer each day.
- **Endless:** random spots and angles until you miss. The server replays each run from its seed before it counts.
- **Practice:** any distance from 20 to 80.

## Run it

```
npm install
ONEKICK_DEV_DB=1 npm run dev   # with a throwaway in-memory database
npm test
```

## Go live

1. Import the repo on Vercel and deploy.
2. In the Vercel project, open Storage, add Neon (free plan) and connect it. That sets `DATABASE_URL`.
3. Redeploy. Tables are created on the first visit.
4. Once the domain is connected, set `NEXT_PUBLIC_SITE_URL` to `https://onekick.app` and redeploy.

Without `DATABASE_URL` the game still works, but streaks stay on each device and global stats and the leaderboard are off.

## Fair play

The browser sends only aim, power and curve. The server works out the distance and the result with the same physics, and allows one kick per player per day. A player is a random id in a cookie, so clearing cookies starts over at 20. A determined cheater could still script a perfect swipe.

## Career mode
`src/lib/career.ts` holds every rule as plain functions (walk-on tryout, seasons, draft, contracts, cuts, awards, legacy). `test/career.test.ts` simulates 900 careers to keep it balanced. Careers live in the player's browser and never touch the daily kick or the leaderboard. All teams are invented.
