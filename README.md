# The Peasant Game

A browser board game for 2 to 4 players: online rooms with a join code, or pass and play on one screen.

| I want to… | Read |
|---|---|
| Put it online for free | [docs/HOSTING.md](docs/HOSTING.md) |
| Replace the artwork, sounds or animations | [docs/ARTWORK.md](docs/ARTWORK.md) |
| Read or change the modes and house rules | [docs/RULES.md](docs/RULES.md) |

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
    public/js/effects.js    one animation per game event
    public/js/flavour.js    every joke, log line and the narration
    public/js/ui/       board, cards, dice, table, screens, sound
    public/js/net/      local game, online connection
    public/assets/      artwork (placeholder/ is what you replace)
    worker/worker.js    the online rooms (one Cloudflare Durable Object per room)

The server decides everything online. Browsers send intentions, the server checks them against `rules.js` and sends each player only what they may see.

## Tests

    npm test               rules, plus 60 complete simulated games
    npm run test:online    real rooms on Cloudflare's local runtime
    npm run test:browser   full games played by clicking (first: npm i --no-save playwright)
    npm run simulate       game length and seat fairness

## Rule decisions the brief left open

- If the bank cannot pay everyone owed a resource, nobody gets it. If only one player is owed, they get what is left.
- Any development card may be played before rolling. You can only win on your own turn.
- Longest Road: ties keep the holder. If the holder loses it and others tie, nobody has it.
- Every trade involves the player whose turn it is. Others may make them an offer. An open offer lets the offerer choose among those who accept.
- Online turn order is drawn by lot.
- If someone is offline for 15 seconds on their turn, others can play that step for them: the smallest legal move, never building or trading.

## Known limits

- **The beginner setup favours some colours.** In 300 simulated 4-player games with simple bots, ochre and red won about 32% each, white 21% and blue 15%. Turn order made little difference (23 to 28%). Colours are drawn at random every game, so nobody is stuck with the weak one, but a single game is not even. Knight mode came out at 22 to 27% per seat.
- The limit of 4 players is `MAX_PLAYERS` in `config.js`. Bank and deck sizes for 5 and 6 are still there, but the table layout is now tuned for 4.
- Anyone with the room code can claim the seat of a player who is offline by typing that name. That is what makes reconnecting from another device easy; it assumes friends.
- Offline play has sound effects but no music.
