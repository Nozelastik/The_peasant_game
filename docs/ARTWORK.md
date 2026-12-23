# Replacing the artwork

**Drop a file in `public/assets/`, with the name below. That is all.** Your file beats the placeholder. No code to edit.

- Accepted: `.png` `.webp` `.jpg` `.svg` (sounds: `.mp3` `.ogg` `.wav`). Use the name exactly, capitals included.
- Leave `public/assets/placeholder/` alone. Delete your file and the placeholder comes back.
- The list is refreshed by `npm start` and on every deploy. If the game is already running, run `npm run assets` and reload.
- Keep pictures under about 500 KB each so phones load quickly.

## Terrain: `public/assets/tiles/`

| File | Notes |
|---|---|
| `wood` `sheep` `wheat` `brick` `ore` `desert` | 600 × 693 px. The game cuts the hexagon (point at the top), so fill the whole rectangle |
| `wood-2`, `sheep-2`, … | Optional second version, used on every other hex. **If you replace `wood`, replace `wood-2` as well**, or copy the same picture |
| `wood-overlay`, … | Optional transparent layer on top: mist, glow, an animated `.webp` |

The number sits in the middle, so keep the centre calm. The board is tilted, so pictures appear 20% shorter.

## Cards: `public/assets/cards/` (300 × 420 px, or any 5:7)

| File | |
|---|---|
| `wood` `brick` `sheep` `wheat` `ore` | Resource fronts |
| `dev-knight` `dev-roadBuilding` `dev-yearOfPlenty` `dev-monopoly` `dev-victoryPoint` | Development fronts |
| `fortune-turnip` `fortune-clerk` `fortune-harvest` `fortune-rats` `fortune-tipoff` `fortune-crew` | Fortune fronts. The names follow the keys in `public/js/engine/fortune.js`. Until a card has art, the game prints its name and text on a blank front (`fortune`) |
| `back-resource` `back-dev` `back-fortune` | The backs |
| `shine` | Optional transparent layer over every front: foil, dirt, stains |

Draw the title into the picture: the game does not print one. To style one card, use its CSS class, for example `.card.dev-knight { box-shadow: 0 0 12px gold; }`.

## Pieces: `public/assets/pieces/`

| File | |
|---|---|
| `settlement` `city` `road` `robber` | One picture for everybody. Settlement is square, city 120 × 130, robber 90 × 130, road is a flat horizontal strip 160 × 34 |
| `settlement-red`, `city-blue`, `road-green`, … | One per player colour: `red` `blue` `ochre` `green` `white` `purple` |

An `.svg` can use `var(--c)`, `var(--c-lit)` and `var(--c-dark)` and be painted automatically. A `.png` cannot, so make all six colours or players will look alike.

## Everything else

| File | |
|---|---|
| `players/red` … `players/purple` | Portraits, square |
| `board/sea` `board/frame` `board/table` | Water, wooden border, tabletop |
| `board/token` | The disc under each number |
| `board/tile-border` | Optional transparent frame drawn over every hex, 600 × 693 |
| `ports/boat` | The boat at every harbour. `ports/wood`, `ports/any`… replace single ones |
| `dice/1` … `dice/6` | Dice faces, square |
| `ui/raft` `ui/paper` `ui/tray` | Player panels, notices, dice tray |
| `backgrounds/peasant game intro image` | Title background |
| `backgrounds/peasant game war` | Proclamation and setup background |

## Sounds: `public/assets/sfx/`

`dice` `card` `draw` `build` `coin` `robber` `steal` `turn` `offer` `award` `bad` `victory`. Missing ones are synthesised.

Recorded narration: `public/assets/narration/line-1` to `line-6` replaces the browser's voice.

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

## Rules and modes: `public/js/engine/config.js`
