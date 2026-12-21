# The Peasant Game — online room service

This directory contains the first Cloudflare Workers + Durable Objects room-service foundation.

## Deploy

1. Install Wrangler: `npm install --save-dev wrangler`
2. Authenticate: `npx wrangler login`
3. From this directory run: `npx wrangler deploy`

The worker exposes:
- `GET /api/health`
- `POST /api/rooms` with `{ playerName, roomName, maxPlayers, mode }`
- `POST /api/rooms/:code/join` with `{ playerName }`
- `GET /api/rooms/:code` for the public lobby summary
- `GET /api/rooms/:code/socket?playerId=...` for the WebSocket connection

Durable Objects keep each room's lobby and game snapshot in one strongly-consistent room instance.

## Important security boundary

This is an online-room foundation, not yet a production-secure authoritative game engine. The current WebSocket handler relays snapshots. Before real games are opened to friends, move every game action to validated server-side commands and split private player hands from the public game snapshot. Never rely on client-side hiding to protect resources or development cards.

The worker is intentionally separate from the existing Vite app so the current UI/game can be migrated and connected without replacing the existing game rules in one risky step.
