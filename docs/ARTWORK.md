# Replacing the artwork

**Drop a file in `public/assets/`, with the name below. That is all.** Your file beats the placeholder. No code to edit.

- Accepted: `.png` `.webp` `.jpg` `.svg` (sounds: `.mp3` `.ogg` `.wav`). Use the name exactly; capitals do not matter.
- Leave `public/assets/placeholder/` alone. Delete your file and the placeholder comes back.
- The list is refreshed by `npm start` and on every deploy. If the game is already running, run `npm run assets` and reload. It also names every file it cannot use.
- The drawings still to be made, in French and with the text of each card: [DESSINS.md](DESSINS.md).
- Keep pictures under about 500 KB each so the game loads quickly.

## Terrain: `public/assets/tiles/`

| File | Notes |
|---|---|
| `wood` `sheep` `wheat` `brick` `ore` `desert` | 600 × 693 px. The game cuts the hexagon (point at the top), so fill the whole rectangle |
| `wood-2`, `sheep-2`, … | Optional second version, used on every other hex. **If you replace `wood`, replace `wood-2` as well**, or copy the same picture |
| `wood-overlay`, … | Optional transparent layer on top: mist, glow, an animated `.webp` |

The number sits in the middle, so keep the centre calm. The board is tilted, so pictures appear 20% shorter.

For A Sailor's Tale: `gold` and `gold-2` (the gold river), `fog` (the back of a tile nobody has seen yet). Open water uses `board/sea`.

## Cards: `public/assets/cards/` (300 × 420 px, or any 5:7)

| File | |
|---|---|
| `wood` `brick` `sheep` `wheat` `ore` | **Only the resource**, a `.png` with a transparent background, about 800 px on its longest side. The game centres it above the name. Crop it tight: empty margins make it look smaller |
| `dev-knight` `dev-roadBuilding` `dev-yearOfPlenty` `dev-monopoly` `dev-victoryPoint` | **Only the picture for the window at the top**, 1000 × 724 px. The game prints the title and the joke underneath |
| `fortune-ugly` `fortune-sewers` `fortune-affair` `fortune-lord` `fortune-taxes` `fortune-earthquake` `fortune-silos` `fortune-king` `fortune-riot` `fortune-daughter` `fortune-panhandler` `fortune-rocks` `fortune-rinderpest` `fortune-fire` `fortune-plague` `fortune-elNino` `fortune-sorcerer` `fortune-beach` `fortune-tipoff` `fortune-workers` `fortune-rats` | The same kind of window, 1000 × 724 px. The game prints the text underneath |
| `frame-wood` … `frame-ore`, `dev`, `fortune` | The blank cards themselves, 300 × 420, if you want another frame. A resource frame includes its name |
| `back-resource` `back-dev` `back-fortune` | The backs |
| `shine` | Optional transparent layer over every front: foil, dirt, stains |

The words on development cards are in `public/js/flavour.js`. To style one card, use its CSS class, for example `.card.dev-knight { box-shadow: 0 0 12px gold; }`.

## Pieces: `public/assets/pieces/`

| File | |
|---|---|
| `settlement` `city` `road` `robber` | One picture for everybody. On the shore the game adds a wooden deck on posts under a building (`deckMarkup` in `board.js`); if you draw a building with a different ground plan, adjust `FOOT` there. Settlement is square, city 156 × 136, robber 90 × 130, road is a flat horizontal strip 160 × 34 |
| `road-down` | A road pointing straight at you: its top and the cut end. Upright, 40 × 180 |
| `knight` `knight2` `knight3` | Expansion: a knight of rank 1, 2 and 3, upright, 240 × 348 (the shape matters more than the size). The game lays him down when he sleeps, and adds the badge with his rank |
| `ship` | A Sailor's Tale, about 6:5, for ships on open water. The sails take the player's colour. Shown about 35 px wide. On the shore the game draws a pier in the player's colour instead (`shipAt` in `board.js`) |
| `pirate` | A Sailor's Tale, no player colour. Shown about 50 px wide |
| `settlement-red`, `city-blue`, `knight-green`, … | One per player colour: `red` `blue` `green` `orange`, and `white` `purple` for 5 or 6 players |

An `.svg` can use `var(--c)`, `var(--c-lit)` and `var(--c-dark)` and be painted automatically. A `.png` cannot, so make all four colours or players will look alike.

## Everything else

| File | |
|---|---|
| `players/red` `blue` `green` `orange` `white` `purple` | One character per player colour, square, 512 × 512. **Shown 32 to 50 px wide during play** and 124 px for the winner, so draw head and shoulders and let the clothes carry the colour |
| `board/sea` `board/frame` `board/table` | Water, wooden border, tabletop |
| `board/token` | The disc under each number |
| `board/tile-border` | Optional transparent frame drawn over every hex, 600 × 693 |
| `ports/wake` | Ripples around each boat. The game draws the shadow itself, under everything that stands in the water |
| `ports/boat` | The trader at every harbour, 150 × 174, the sail in the upper half. Leave the sail empty: the game writes 3:1 on it, or puts your resource drawing (`cards/wood`…) there. The game adds a pennant at the top of the mast and the two walkways to the shore, and paints both in the colour of whoever lives at the harbour. Walkways, player piers and stilts are drawn in code (`platform` in `board.js`) |
| `dice/1` … `dice/6` | Dice faces, square |
| `dice/ship` `dice/calm` | Expansion: the two faces of the third die |
| `raid/ship` | Expansion: the King's ship on its track, about square |
| `ui/raft` `ui/paper` `ui/tray` | Player panels, notices, dice tray |
| `backgrounds/peasant game intro image` | Title background |
| `backgrounds/peasant game war` | Proclamation and setup background |

## Sounds: `public/assets/sfx/`

`dice` `card` `draw` `build` `coin` `robber` `steal` `turn` `offer` `award` `bad` `victory`, and `ship` `horn` for the expansion. Missing ones are synthesised, except `card` (cards moving, picking cards), which is silent unless you add a file.

The proclamation is `public/assets/narration/proclamation.mp3`. If you record it again, adjust the start of each line in `NARRATION_AT`, at the top of `public/js/flavour.js`.

Music is in `public/audio/`: `intro-music.mp3`, `angry-mob.mp3`, `Game-music.mp3`. Overwrite the file to change it. Cloudflare's limit is 25 MiB per file.

## Animations: `public/js/effects.js`

One short function per event (`gain`, `build`, `steal`, `buyDev`, `trade`…). The rules have already run when it is called, so a mistake here cannot break a game. Example, shaking the table on a robbery:

    steal(e, t) {
      sfx('steal');
      document.querySelector('.board').animate(
        [{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }],
        { duration: 90, iterations: 3 });
    }

The dice tumble is in `public/js/ui/dice.js`, the piece drop in `public/js/ui/board.js`.

## Words: `public/js/flavour.js`

Everything the expansion says, its name included, is in `RAID`.

## Rules and modes: `public/js/engine/config.js`
