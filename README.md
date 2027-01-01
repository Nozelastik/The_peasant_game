# The Peasant Game

A browser board game for 3 to 6 players: online rooms with a join code, or pass and play on one screen. With an optional expansion, The King's Revenge: knights defend the island together, block roads and push each other around, and the weakest defender loses a city.

| I want to… | Read |
|---|---|
| Put it online for free | [docs/HOSTING.md](docs/HOSTING.md) |
| Replace the artwork, sounds or animations | [docs/ARTWORK.md](docs/ARTWORK.md) |
| Read or change the modes and house rules | [docs/RULES.md](docs/RULES.md) |

A second game, A Sailor's Tale, adds ships, a pirate and islands to claim, for 3 or 4 players. All modes are described in [docs/RULES.md](docs/RULES.md).

## Run it on your computer

Needs [Node.js](https://nodejs.org) 22 or newer.

    npm install
    npm start          # then open http://localhost:8787

This runs the website and the online rooms together. Open it in two browser windows to play against yourself.

## Where things are

    public/js/engine/   the rules. No graphics, no network. Shared by browser and server
      config.js         costs, limits, terrain, decks, game modes
      fortune.js        the fortune cards: text, copies, effects
      rules.js          every rule, and what each player is allowed to see
      sea.js            A Sailor's Tale: laying out its maps, questions about ships
      scenarios.js      A Sailor's Tale: the printed maps
    public/js/effects.js    one animation per game event
    public/js/flavour.js    every joke, log line and the narration
    public/js/ui/       board, cards, dice, table, screens, sound
    public/js/net/      local game, online connection
    public/assets/      artwork (placeholder/ is what you replace)
    worker/worker.js    the online rooms (one Cloudflare Durable Object per room)

The server decides everything online. Browsers send intentions, the server checks them against `rules.js` and sends each player only what they may see.

## Tests

    npm test               rules, plus a few hundred complete simulated games
    npm run test:online    real rooms on Cloudflare's local runtime
    npm run test:browser   full games played by clicking (first: npm i --no-save playwright). About ten minutes; PART=sea runs one part
    npm run simulate       game length and seat fairness

## Rule decisions the brief left open

- If the bank cannot pay everyone owed a resource, nobody gets it. If only one player is owed, they get what is left.
- Any development card may be played before rolling. You can only win on your own turn.
- Longest Road: ties keep the holder. If the holder loses it and others tie, nobody has it.
- Every trade involves the player whose turn it is. Others may make them an offer. An open offer lets the offerer choose among those who accept.
- Online turn order is drawn by lot.
- If someone is offline for 15 seconds on their turn, others can play that step for them: the smallest legal move, never building or trading.

## Known limits

- **The beginner setup is even, but only as far as bots can tell.** The rulebook's numbers favoured red (32 to 36% of 4-player games), so two pairs were swapped, see [docs/RULES.md](docs/RULES.md). Since then, over 3,000 games with each of two kinds of bot: red 24 and 27%, orange 25 and 28%, green 24 and 25%, blue 27 and 20%. With three players, where red sits out, every colour wins 29 to 38%. Knight mode came out at 23 to 27% per seat.
- **The expansion was balanced with bots, not people.** With them a game takes about as long as without it (18 to 20 rounds with four on the beginner map), the island holds about 8 attacks in 10, and a player who never defends wins less often than the others (18 to 20% against about 27%). A bot that picks fights all the time wins 11 to 14%. When everybody does, a game takes about 5 rounds longer. Bots hardly use knights to block and never bluff or gang up; people will. The dials are in `REVENGE` in `config.js`.
- **The Peasant map for 5 and 6 is more even than the printed one, not perfectly even.** Two pairs of numbers were swapped after trying every single swap and 68 pairs of swaps. Averaged over two kinds of bot, 1,500 games each, with six players (17% would be fair): red 13, blue 16, orange 16, green 15, white 19, purple 20%. As printed: 11, 16, 20, 11, 17, 25%. The two bots disagree about white (14 and 25%), so watch that one.
- Anyone with the room code can claim the seat of a player who is offline by typing that name. That is what makes reconnecting from another device easy; it assumes friends.
- Offline play has sound effects but no music.
