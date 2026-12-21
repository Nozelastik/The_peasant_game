# The Peasant Game — Offline HTML foundation

This is a clean, framework-free HTML/CSS/JavaScript rebuild intended for Cloudflare Pages. It does not reuse the old React/Vite app or its local-only server.

## Run offline

1. Keep `index.html`, `styles.css`, `game.js`, the two background JPGs, and `public/audio/` together.
2. Open `index.html` in a modern browser. For the most reliable audio behavior, serve the folder with any static local server (for example `python3 -m http.server 8080`) and open `http://localhost:8080`.

## Current foundation

- Intro screen and proclamation sequence.
- Separate intro and narration background image paths: `peasant game intro image.jpg` and `peasant game war.jpg`.
- Sound toggle and intro / mob / game music.
- 2–4 player local pass-and-play setup.
- 19-tile board, dice roll, basic resource collection, turn rotation, and prototype build-cost checks.
- No accounts, server, or internet connection required for the offline prototype.

## Important limitations

This is an early playable interface foundation, not a complete Catan rules implementation. Board placement is currently a simplified tile selection; settlement/road adjacency, ports, robber/discard rules, development cards, trading, victory scoring, and online multiplayer still need implementation. Some UI actions are intentionally marked as prototype behavior. The two requested JPG backgrounds must be present at the root with the exact filenames above. Audio files are under `public/audio/`.

## Cloudflare Pages

Deploy the folder as a static site with the repository root as the build output directory and no build command. Multiplayer will require a separate Cloudflare Worker with Durable Objects; it is not part of this offline-only foundation.
