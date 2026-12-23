# Knight mode: provisional

The brief names this mode but gives no rules. These are assumptions, chosen to be small and easy to change:

1. Terrain, numbers and harbours are shuffled every game. A 6 and an 8 are never neighbours.
2. The deck holds six more Knights.
3. Everything else is Peasant mode.

They live in the `knight` entry of `public/js/engine/config.js`. Changing numbers, terrain, decks, limits or the winning score means editing that entry only. A brand new kind of card or action also needs a function in `rules.js`.

Questions to settle: should knights stand on the board? Can they fight? Do they cost upkeep? Is the winning score still 10?
