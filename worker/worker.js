const MAX_PLAYERS = 4;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" },
  });
}
function makeCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" } });
    if (url.pathname === "/api/health") return json({ ok: true, service: "the-peasant-game-room-service" });
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
      const playerName = String(body.playerName || "").trim().slice(0, 24);
      const roomName = String(body.roomName || "A Peasant Gathering").trim().slice(0, 40);
      const maxPlayers = Math.min(MAX_PLAYERS, Math.max(2, Number(body.maxPlayers) || 4));
      if (!playerName) return json({ error: "A player name is required." }, 400);
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = makeCode();
        const id = env.GAME_ROOMS.idFromName(code);
        const stub = env.GAME_ROOMS.get(id);
        const response = await stub.fetch("https://room.internal/create", { method: "POST", body: JSON.stringify({ code, roomName, playerName, maxPlayers, mode: body.mode === "knight" ? "knight" : "peasant" }) });
        if (response.status !== 409) return response;
      }
      return json({ error: "Could not allocate a room. Try again." }, 503);
    }
    const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(join|socket))?$/);
    if (match) {
      const [, code, action] = match;
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(code));
      if (action === "socket") return stub.fetch(new Request("https://room.internal/socket" + url.search, request));
      if (action === "join" && request.method === "POST") return stub.fetch(new Request("https://room.internal/join", request));
      return stub.fetch("https://room.internal/summary");
    }
    return json({ error: "Not found." }, 404);
  },
};

export class GameRoom {
  constructor(state) {
    this.state = state;
    this.sessions = new Map();
    this.data = null;
    this.ready = state.blockConcurrencyWhile(async () => { this.data = await state.storage.get("room") || null; });
  }
  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    if (url.pathname === "/create" && request.method === "POST") {
      const input = await request.json();
      if (this.data) return json({ error: "Room code already exists." }, 409);
      const player = { id: crypto.randomUUID(), name: input.playerName, isHost: true, connected: true };
      this.data = { code: input.code, roomName: input.roomName, mode: input.mode, maxPlayers: input.maxPlayers, status: "lobby", players: [player], gameState: null, createdAt: Date.now() };
      await this.save();
      return json({ code: input.code, playerId: player.id, room: this.publicRoom() }, 201);
    }
    if (!this.data) return json({ error: "Room not found." }, 404);
    if (url.pathname === "/summary") return json({ room: this.publicRoom() });
    if (url.pathname === "/join" && request.method === "POST") {
      const input = await request.json();
      const name = String(input.playerName || "").trim().slice(0, 24);
      if (!name) return json({ error: "A player name is required." }, 400);
      if (this.data.status !== "lobby") return json({ error: "This game has already started." }, 409);
      if (this.data.players.length >= this.data.maxPlayers) return json({ error: "This room is full." }, 409);
      const player = { id: crypto.randomUUID(), name, isHost: false, connected: true };
      this.data.players.push(player);
      await this.save();
      this.broadcast({ type: "room:update", room: this.publicRoom() });
      return json({ code: this.data.code, playerId: player.id, room: this.publicRoom() }, 201);
    }
    if (url.pathname === "/socket") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket upgrade required.", { status: 426 });
      const playerId = url.searchParams.get("playerId");
      const player = this.data.players.find(p => p.id === playerId);
      if (!player) return json({ error: "Unknown player. Join the room first." }, 403);
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      this.sessions.set(playerId, server);
      player.connected = true;
      server.addEventListener("message", event => this.onMessage(playerId, event.data));
      server.addEventListener("close", () => this.onClose(playerId));
      server.addEventListener("error", () => this.onClose(playerId));
      server.send(JSON.stringify({ type: "room:welcome", room: this.publicRoom(), gameState: this.data.gameState }));
      this.broadcast({ type: "room:update", room: this.publicRoom() }, playerId);
      await this.save();
      return new Response(null, { status: 101, webSocket: client });
    }
    return json({ error: "Not found." }, 404);
  }
  async onMessage(playerId, raw) {
    let message;
    try { message = JSON.parse(raw); } catch { return; }
    const player = this.data?.players.find(p => p.id === playerId);
    if (!player) return;
    // This first pass relays game snapshots. Before public release, replace this
    // with validated game commands and owner-only private-hand messages.
    if (message.type === "game:state" && player.isHost && this.data.status === "lobby") {
      this.data.gameState = message.state ?? null;
      this.data.status = "playing";
      await this.save();
      this.broadcast({ type: "game:state", state: this.data.gameState, room: this.publicRoom() });
    } else if (message.type === "game:state" && this.data.status === "playing") {
      this.data.gameState = message.state ?? null;
      await this.save();
      this.broadcast({ type: "game:state", state: this.data.gameState, room: this.publicRoom() });
    } else if (message.type === "room:start" && player.isHost) {
      this.data.status = "playing";
      await this.save();
      this.broadcast({ type: "room:update", room: this.publicRoom() });
    } else if (message.type === "room:chat") {
      this.broadcast({ type: "room:chat", playerId, playerName: player.name, text: String(message.text || "").slice(0, 300), sentAt: Date.now() });
    }
  }
  async onClose(playerId) {
    this.sessions.delete(playerId);
    const player = this.data?.players.find(p => p.id === playerId);
    if (player) { player.connected = false; await this.save(); this.broadcast({ type: "room:update", room: this.publicRoom() }); }
  }
  publicRoom() {
    const { code, roomName, mode, maxPlayers, status, players } = this.data;
    return { code, roomName, mode, maxPlayers, status, players, playerCount: players.length };
  }
  async save() { await this.state.storage.put("room", this.data); }
  broadcast(message, exceptId) {
    const payload = JSON.stringify(message);
    for (const [id, socket] of this.sessions) {
      if (id === exceptId) continue;
      try { socket.send(payload); } catch { this.sessions.delete(id); }
    }
  }
}
