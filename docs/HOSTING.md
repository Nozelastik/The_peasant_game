# Putting it online for free

**Recommendation: one Cloudflare Worker on the free plan.** It serves the website and the rooms from the same address, sleeps without losing games, and needs no database to look after.

## Comparison (checked December 2026)

For fewer than 10 friends, 2 to 4 at a time.

| | Cloudflare Workers + Durable Objects | Render free web service | Firebase Realtime Database (Spark) | Supabase free |
|---|---|---|---|---|
| Real time | WebSockets, one object per room | WebSockets | Yes | Yes |
| Free limits | 100,000 requests a day (20 socket messages count as 1), 13,000 GB-s a day | 750 hours a month | 100 connections, 360 MB a day | 200 connections, 100 messages a second, 5 GB a month |
| Rooms at once | Far more than you need | Limited by one small server | About 25 full rooms | About 50 full rooms |
| Saved games | 5 GB, survives restarts | Local files lost when it sleeps, free database expires after 30 days | Yes | 500 MB |
| When nobody plays | Nothing to wake | Sleeps after 15 minutes, about a minute to wake | Stays up | Paused after a week, restored by hand |
| Can hide cards from cheats | Yes, the server is the referee | Yes | Not without paid server code | Yes, with extra work |
| Setup | One command, or connect GitHub | Easy | Medium | Medium |
| Enough for you? | Yes | Yes, with annoying waits | Yes, but no referee | Yes, but it falls asleep between game nights |

If a free limit is ever reached, Cloudflare returns errors until midnight UTC. It does not send a bill.

**How close would you get?** A 4-player evening is roughly 1,000 actions: 50 counted requests and about 1,000 saved rows out of 100,000 a day. Under 2%.

Sources: Cloudflare [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Render free](https://render.com/docs/free), [Firebase pricing](https://firebase.google.com/pricing) and [limits](https://firebase.google.com/docs/database/usage/limits), [Supabase pricing](https://supabase.com/pricing) and [realtime limits](https://supabase.com/docs/guides/realtime/limits). Free plans change, so check again before relying on a number.

## Publish from your computer

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). No card needed.
2. In the project folder:

       npm install
       npx wrangler login      # opens the browser, click Allow
       npm run deploy

3. The first time, it asks you to choose a `workers.dev` name. It then prints your address, like `https://the-peasant-game.YOURNAME.workers.dev`. Send that to your friends.

Run `npm run deploy` again after changing artwork.

## Or publish from GitHub

In the Cloudflare dashboard: **Workers & Pages → Create application → GitHub**, choose `The_peasant_game`, then:

- Project name: `the-peasant-game`. It must be the `name` in `wrangler.toml`, or the build fails.
- Build command: empty. Deploy command: `npx wrangler deploy`.
- Branch: Cloudflare builds the default branch of the repository, normally `main`. To build another one: **Settings → Build → Branch control**. The branch must contain `wrangler.toml`.

Every push to that branch then publishes itself. If builds for other branches are switched on, a push to one of those makes a separate test site with its own rooms (the `previews` blocks in `wrangler.toml`).

Take a **Worker**, not a **Pages** project. Pages would show the site, but this repository has no online rooms for it.

Deploying in the middle of a game disconnects everybody for a few seconds. They reconnect and carry on.

## Which browsers

Whole games, on one screen and online, have been played by an automatic player in Chrome and in Firefox 136. Safari has not been tried.

## Cost and housekeeping

Rooms untouched for 14 days delete themselves. Nothing else to maintain.
