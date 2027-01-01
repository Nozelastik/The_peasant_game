// Online rooms. One Durable Object per room code holds the only true copy of the
// game. Browsers send intentions ("build a road at 12"); this file checks them
// with the same rules.js the browser uses, then sends each player their own view.
// Hidden cards never leave the server except to their owner.

import { DurableObject } from 'cloudflare:workers';
import { MODES, coloursFor, minFor, maxFor, modeFor, drawnByLot, cleanOptions, SHEEP_NAME } from '../public/js/engine/config.js';
import { createGame, apply, viewFor, redact, shuffle, secureRandom, RuleError } from '../public/js/engine/rules.js';
import { autoAction, mustAct } from '../public/js/engine/auto.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COVER_AFTER = 15_000;                       // ms offline before others may play your turn
const KEEP_FOR = 14 * 24 * 3600 * 1000;           // abandoned rooms are deleted after 14 days
const json = (data, status = 200) => Response.json(data, { status });
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const makeCode = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(secureRandom() * CODE_CHARS.length)]).join('');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/flock') return json({ flock: await env.FLOCK.getByName('all').list() });
    if (url.pathname === '/api/health') return json({ ok: true });
    const post = request.method === 'POST';
    let body = {};
    if (post) { try { body = (await request.json()) || {}; } catch { return json({ error: 'Bad request.' }, 400); } }

    if (url.pathname === '/api/rooms' && post) {
      if (!text(body.name, 20)) return json({ error: 'Tell us your name first.' }, 400);
      for (let i = 0; i < 5; i++) {
        const code = makeCode();
        const out = await env.ROOMS.getByName(code).create(code, body);
        if (out) return json(out, 201);
      }
      return json({ error: 'Could not open a room. Try again.' }, 503);
    }
    const m = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/(join|socket)$/);
    if (m) {
      const room = env.ROOMS.getByName(m[1]);
      if (m[2] === 'socket') return room.fetch(request);
      if (post) { const out = await room.join(body); return json(out, out.error ? 409 : 200); }
    }
    return json({ error: 'Not found.' }, 404);
  },
};

// Every sheep ever named on this site, newest last.
export class Flock extends DurableObject {
  async list() { return (await this.ctx.storage.get('flock')) || []; }
  async add(name, by) {
    const flock = await this.list();
    if (flock.some(x => x.name.toLowerCase() === name.toLowerCase())) return false;
    await this.ctx.storage.put('flock', [...flock, { name, by }].slice(-200));
    return true;
  }
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.data = (await ctx.storage.get('room')) || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));   // heartbeats cost nothing
  }

  /* ----- joining ----- */

  async create(code, b) {
    if (this.data) return null;
    this.data = {
      code, roomName: text(b.roomName, 30) || 'A Peasant Gathering',
      mode: modeFor(Object.hasOwn(MODES, b.mode) ? b.mode : 'peasant', cleanOptions(b.options)), options: cleanOptions(b.options),
      max: Math.min(maxFor(cleanOptions(b.options)), Math.max(minFor(cleanOptions(b.options)), Math.floor(Number(b.max)) || 4)),
      status: 'lobby', players: [], host: null, game: null,
    };
    return this.seat(text(b.name, 20));
  }
  async join(b) {
    const d = this.data, name = text(b.name, 20);
    if (!d) return { error: 'No room has that code. Check it with whoever sent it.' };
    if (!name) return { error: 'Tell us your name first.' };
    const same = d.players.find(p => p.name.toLowerCase() === name.toLowerCase());
    if (same) {
      // New phone or cleared browser: an empty chair can be taken back by name.
      if (this.online(same.id)) return { error: 'Someone at this table already has that name.' };
      same.token = crypto.randomUUID(); same.left = false;
      await this.save();
      this.sendRoom(`${same.name} is back, on a new device.`);
      return { code: d.code, token: same.token };
    }
    if (d.status !== 'lobby') return { error: 'That game has already started. To take back your seat, enter the same name you used before.' };
    if (d.players.length >= Math.max(d.max, minFor(d.options))) return { error: 'That room is full.' };
    return this.seat(name);
  }
  async seat(name) {
    const d = this.data, p = {
      id: crypto.randomUUID().slice(0, 8), token: crypto.randomUUID(), name,
      colour: coloursFor(d.max).find(c => !d.players.some(x => x.colour === c)), ready: false, left: false, gone: Date.now(),
    };
    d.players.push(p); d.host ??= p.id;
    await this.save();
    this.sendRoom();
    return { code: d.code, token: p.token };
  }

  /* ----- sockets ----- */

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'WebSocket expected.' }, 426);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4000) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (m.type === 'hello') return this.hello(ws, m);
      const me = this.data?.players.find(p => p.id === ws.deserializeAttachment()?.id);
      if (!me) return this.send(ws, { type: 'gone' });
      const handler = Object.hasOwn(MESSAGES, m.type) && MESSAGES[m.type];
      if (handler) await handler.call(this, me, m);
    } catch (e) {
      if (!(e instanceof RuleError)) { console.error(e); return this.send(ws, { type: 'error', message: 'Something broke on the server. Try again.' }); }
      this.send(ws, { type: 'error', message: e.message });
    }
  }
  hello(ws, m) {
    const p = this.data?.players.find(x => x.token === m.token);
    if (!p) return this.send(ws, { type: 'gone' });
    ws.serializeAttachment({ id: p.id });
    p.left = false;
    this.sendRoom();
    if (this.data.game) this.sendGame(ws, p, []);
  }
  webSocketClose(ws) { try { ws.close(1000); } catch { /* already closed */ } return this.dropped(ws); }
  webSocketError(ws) { return this.dropped(ws); }
  async dropped(ws) {
    const p = this.data?.players.find(x => x.id === ws.deserializeAttachment()?.id);
    if (!p || this.online(p.id, ws)) return;
    p.gone = Date.now();
    await this.save();
    this.sendRoom(undefined, ws);
  }

  /* ----- sending ----- */

  sockets(except) { return this.ctx.getWebSockets().filter(w => w !== except && w.readyState === WebSocket.OPEN); }
  online(id, except) { return this.sockets(except).some(w => w.deserializeAttachment()?.id === id); }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch { /* closing */ } }
  sendRoom(notice, except) {
    const { code, roomName, mode, options, max, status, host, players, sheepNamed } = this.data;
    const list = players.map(p => ({ id: p.id, name: p.name, colour: p.colour, ready: p.ready, left: p.left, online: this.online(p.id, except), gone: p.gone }));
    for (const ws of this.sockets(except)) {
      const id = ws.deserializeAttachment()?.id;
      if (id) this.send(ws, { type: 'room', room: { code, roomName, mode, options: cleanOptions(options), max, status, host, sheepNamed, players: list }, you: id, now: Date.now(), notice });
    }
  }
  sendGame(ws, p, events) {
    const i = this.data.players.indexOf(p);
    this.send(ws, { type: 'game', view: viewFor(this.data.game, i), events: events.map(e => redact(e, i)) });
  }
  async commit(events) {
    if (this.data.game.phase === 'over') this.data.status = 'over';
    await this.save();
    for (const ws of this.sockets()) {
      const p = this.data.players.find(x => x.id === ws.deserializeAttachment()?.id);
      if (p) this.sendGame(ws, p, events);
    }
  }
  async save() {
    await this.ctx.storage.put('room', this.data);
    if (!this.alarmAt || this.alarmAt < Date.now() + KEEP_FOR - 24 * 3600 * 1000) { this.alarmAt = Date.now() + KEEP_FOR; await this.ctx.storage.setAlarm(this.alarmAt); }
  }
  async alarm() { await this.wipe(); }
  async wipe() { this.data = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }

  /* ----- keeping the game moving ----- */

  step(i, action, events) {
    const out = apply(this.data.game, i, action);
    this.data.game = out.state; events.push(...out.events);
  }
  // Players who left for good are played by the village idiot straight away.
  drain(events) {
    const d = this.data;
    for (let n = 0; n < 200 && d.players.some(p => !p.left); n++) {
      const i = mustAct(d.game).find(x => d.players[x].left);
      if (i === undefined) return;
      this.step(i, autoAction(d.game, i, secureRandom), events);
    }
  }
}

const hostOnly = (room, me) => { if (room.data.host !== me.id) throw new RuleError('Only the host can do that.'); };
const MESSAGES = {
  async ready(me, m) { me.ready = !!m.ready; await this.save(); this.sendRoom(); },
  async colour(me, m) {
    if (this.data.status !== 'lobby' || drawnByLot(this.data.mode, this.data.options) || !coloursFor(this.data.max).includes(m.colour)) return;
    if (this.data.players.some(p => p !== me && p.colour === m.colour)) throw new RuleError('That colour is taken.');
    me.colour = m.colour; await this.save(); this.sendRoom();
  },
  async start(me) {
    const d = this.data;
    hostOnly(this, me);
    if (d.status !== 'lobby') return;
    if (d.players.length < minFor(d.options)) throw new RuleError(`You need at least ${minFor(d.options)} peasants.`);
    if (d.players.some(p => !p.ready)) throw new RuleError('Not everyone is ready.');
    d.players = shuffle(d.players, secureRandom);          // draw lots for turn order
    const flock = (await this.env.FLOCK.getByName('all').list()).map(x => x.name);
    d.game = createGame({ mode: d.mode, options: d.options, players: d.players.map(p => ({ name: p.name, colour: p.colour })), flock });
    d.players.forEach((p, i) => { p.colour = d.game.players[i].colour; });      // the beginner setup draws colours at random
    d.sheepNamed = null;
    d.status = 'playing';
    this.sendRoom();
    await this.commit([{ t: 'start' }]);
  },
  async act(me, m) {
    const d = this.data;
    if (d.status !== 'playing') throw new RuleError('There is no game in progress.');
    const events = [];
    this.step(d.players.indexOf(me), m.action, events);
    this.drain(events);
    await this.commit(events);
    if (d.status === 'over') this.sendRoom();
  },
  async cover(me, m) {                                      // play on for someone who dropped out
    const d = this.data, i = d.players.findIndex(p => p.id === m.id), p = d.players[i];
    if (d.status !== 'playing' || !p) return;
    if (this.online(p.id) || Date.now() - p.gone < COVER_AFTER) throw new RuleError(`Give ${p.name} a moment to come back.`);
    const events = [], turn = d.game.turnNo, step = d.game.setupStep;
    for (let n = 0; n < 12 && mustAct(d.game).includes(i) && d.game.turnNo === turn && d.game.setupStep === step; n++) this.step(i, autoAction(d.game, i, secureRandom), events);
    this.drain(events);
    await this.commit(events);
  },
  async toLobby(me) {                                       // restart, or play again
    const d = this.data; hostOnly(this, me);
    d.players = d.players.filter(p => !p.left); d.players.forEach(p => { p.ready = false; });
    d.status = 'lobby'; d.game = null;
    await this.save(); this.sendRoom(`${me.name} called everyone back to the lobby.`);
  },
  async nameSheep(me, m) {                                   // the winner's privilege, once per game
    const d = this.data, name = text(m.name, SHEEP_NAME);
    if (d.status !== 'over' || d.players.indexOf(me) !== d.game.winner) throw new RuleError('Only the winner names a sheep.');
    if (d.sheepNamed) throw new RuleError(`You already named ${d.sheepNamed}.`);
    if (!name) throw new RuleError('A sheep needs a name.');
    if (!(await this.env.FLOCK.getByName('all').add(name, me.name))) throw new RuleError('There is already a sheep with that name.');
    d.sheepNamed = name; await this.save(); this.sendRoom(`${me.name} names a sheep: ${name}.`);
  },
  async leave(me) {
    const d = this.data;
    if (d.status === 'playing') me.left = true; else d.players = d.players.filter(p => p !== me);
    const here = d.players.filter(p => !p.left);
    if (!here.length) return this.wipe();
    if (d.host === me.id) d.host = (here.find(p => this.online(p.id)) || here[0]).id;
    for (const ws of this.sockets()) if (ws.deserializeAttachment()?.id === me.id) { ws.serializeAttachment(null); ws.close(1000, 'left'); }
    if (d.status === 'playing') { const events = []; this.drain(events); await this.commit(events); } else await this.save();
    this.sendRoom(`${me.name} has left the island.`);
  },
};
