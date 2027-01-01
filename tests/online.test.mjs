// Runs the real Worker locally (Cloudflare's own runtime) and plays against it.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { botAction, mustAct, seeded, R } from './helpers.mjs';

const PORT = 8799, BASE = `http://127.0.0.1:${PORT}`;
let srv;
async function boot() {
  srv = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--persist-to', '/tmp/tpg-test-state', '--show-interactive-dev-session=false'], { detached: true, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/api/health')).ok) return; } catch { /* not up yet */ } await wait(500); }
  throw new Error('server did not start');
}
const halt = async () => { try { process.kill(-srv.pid, 'SIGTERM'); } catch { /* gone */ } await wait(1500); };
before(async () => { rmSync('/tmp/tpg-test-state', { recursive: true, force: true }); await boot(); });
after(halt);

const post = async (path, body) => (await fetch(BASE + path, { method: 'POST', body: JSON.stringify(body) })).json();
class Client {
  constructor(seat) { this.seat = seat; this.events = []; this.errors = []; this.raw = []; }
  async connect() {
    this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/rooms/${this.seat.code}/socket`);
    this.ws.onmessage = e => { if (e.data === 'pong') return; this.raw.push(e.data); const m = JSON.parse(e.data); if (m.type === 'room') { this.room = m.room; this.you = m.you; } if (m.type === 'game') { this.view = m.view; this.events.push(...m.events); } if (m.type === 'error') this.errors.push(m.message); if (m.type === 'gone') this.gone = true; };
    await new Promise((ok, no) => { this.ws.onopen = ok; this.ws.onerror = no; });
    this.send({ type: 'hello', token: this.seat.token }); return this;
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  act(action) { this.send({ type: 'act', action }); }
  close() { this.ws.close(); }
}
const until = async (f, what = 'condition') => { for (let i = 0; i < 400; i++) { const v = f(); if (v) return v; await wait(15); } throw new Error('timed out: ' + what); };
async function table(n, mode = 'knight', options) {
  const first = await post('/api/rooms', { name: 'P0', roomName: 'Test', mode, options, max: n });
  const seats = [first]; for (let i = 1; i < n; i++) seats.push(await post(`/api/rooms/${first.code}/join`, { name: 'P' + i }));
  const cs = []; for (const s of seats) cs.push(await new Client(s).connect());
  await until(() => cs[0].room?.players.filter(p => p.online).length === n, 'all online');
  return cs;
}
async function begin(cs) { cs.forEach(c => c.send({ type: 'ready', ready: true })); await until(() => cs[0].room.players.every(p => p.ready), 'ready'); cs[0].send({ type: 'start' }); await until(() => cs.every(c => c.view), 'start'); return cs.sort((a, b) => a.view.me - b.view.me); }
// a client only has its own view, so let the bot think with that
const think = (c, rng, style) => { const v = c.view, s = { ...v, deck: Array(v.deckCount).fill(0) }; return botAction(s, v.me, rng, style); };
async function play(cs, rng, stop, style) {
  for (let n = 0; n < 6000; n++) {
    const v = cs[0].view; if (v.phase === 'over' || stop?.(v)) return;
    const who = v.extort ? v.extort.to : mustAct(v)[0], c = cs[who], seq = v.seq, errs = c.errors.length;
    c.act(think(c, rng, style));
    await until(() => cs.every(x => x.view.seq > seq) || c.errors.length > errs, 'step ' + v.phase);
    assert.equal(c.errors.length, errs, c.errors.at(-1));
  }
}

test('rooms: bad codes, full rooms, duplicate names, ready check, host only', async () => {
  assert.match((await post('/api/rooms/ZZZZZZ/join', { name: 'x' })).error, /No room/);
  const cs = await table(3);
  assert.match((await post(`/api/rooms/${cs[0].seat.code}/join`, { name: 'Late' })).error, /full/);
  assert.match((await post(`/api/rooms/${cs[0].seat.code}/join`, { name: 'p1' })).error, /already has that name/);
  cs[1].send({ type: 'start' }); await until(() => cs[1].errors.length); assert.match(cs[1].errors[0], /host/);
  cs[0].send({ type: 'start' }); await until(() => cs[0].errors.length); assert.match(cs[0].errors[0], /ready/);
  cs[1].send({ type: 'colour', colour: cs[0].room.players[0].colour }); await until(() => cs[1].errors.length > 1);
  cs.forEach(c => c.close());
});
test('a full 4-player online game: everyone in sync, cheating refused, nothing leaked', async () => {
  const cs = await begin(await table(4)), rng = seeded(4);
  await play(cs, rng, v => v.phase === 'main' && v.turnNo > 3);
  const v = cs[0].view, other = cs[(v.turn + 1) % 4];
  other.act({ type: 'endTurn' }); await until(() => other.errors.length); assert.match(other.errors.at(-1), /not your turn/); other.errors = [];
  other.send({ type: 'game:state', state: {} }); other.ws.send('{{{'); other.act(null); await until(() => other.errors.length); other.errors = [];
  await play(cs, rng);
  assert.equal(new Set(cs.map(c => c.view.winner)).size, 1); assert.ok(cs[0].view.players[cs[0].view.winner].points >= 12);
  cs.forEach((c, i) => c.raw.filter(r => r.includes('"type":"game"')).map(JSON.parse).forEach(({ view, events }) => {
    assert.equal(view.deck, undefined); assert.equal(view.fortune, undefined);
    if (view.phase !== 'over') view.players.forEach((p, j) => { if (i !== j) { assert.equal(p.res, undefined); assert.equal(p.dev, undefined); } });
    events.forEach(e => { if (e.t === 'buyDev' && e.p !== i) assert.equal(e.card, null); if (e.t === 'steal' && e.p !== i && e.from !== i) assert.equal(e.res, null); });
    assert.ok(!JSON.stringify(view).includes(cs[(i + 1) % 4].seat.token));
  }));
  await until(() => cs[0].room.status === 'over');
  const champ = cs[cs[0].view.winner], loser = cs[(cs[0].view.winner + 1) % 4], sheep = 'Baaarbara' + String(Date.now() % 1000).padStart(3, '0');
  loser.errors = []; loser.send({ type: 'nameSheep', name: 'x' }); await until(() => loser.errors.length); assert.match(loser.errors[0], /winner/);
  champ.send({ type: 'nameSheep', name: sheep + 'too long' }); await until(() => cs[0].room.sheepNamed === sheep, 'sheep named');
  assert.ok((await (await fetch(BASE + '/api/flock')).json()).flock.some(x => x.name === sheep));
  const host = cs.find(c => c.you === c.room.host); host.send({ type: 'toLobby' }); await until(() => cs.every(c => c.room.status === 'lobby'), 'rematch');
  cs.forEach(c => c.close());
});
test('the expansion online: options reach everybody, several players lose a city at once, cards stay secret', async () => {
  const cs = await begin(await table(3, 'knight', { raid: true, fortune: false, junk: 1 })), rng = seeded(12); let landings = 0, together = 0, fled = 0;
  assert.deepEqual(cs[1].room.options, { raid: true, fortune: false }); assert.deepEqual(cs[2].view.options, { raid: true, fortune: false });
  await play(cs, rng, v => { if (v.phase === 'raid' && Object.keys(v.fallen).length > 1) together++; if (v.phase === 'flee') fled++; landings = Math.max(landings, v.raid.landings); return false; }, 'brawler');
  assert.ok(landings > 1); assert.equal(cs[0].view.phase, 'over'); assert.ok(cs[0].view.players[cs[0].view.winner].points >= 13); assert.ok(!cs[0].events.some(e => e.t === 'fortune'));
  cs.forEach((c, i) => c.events.forEach(e => { if (e.t === 'raidCard' && e.p !== i) assert.equal(e.card, null); })); assert.ok(cs[0].events.some(e => e.t === 'raid')); assert.ok(cs[2].events.some(e => e.t === 'knightMoved')); console.log(`${landings} landings, ${together} with several losers, ${fled} knights sent looking for a corner`); cs.forEach(c => c.close());
});
test('six players online: two new colours, two of them act in every turn; the expansion stays at four', async () => {
  const cs = await begin(await table(6, 'peasant', { fortune: true })), r = cs[0].room;
  assert.deepEqual(r.players.map(p => p.colour).sort(), ['blue', 'green', 'orange', 'purple', 'red', 'white']); assert.deepEqual(cs[5].view.players.map(p => p.colour), r.players.map(p => p.colour));
  const seen = new Set(); await play(cs, seeded(4), v => { if (v.pair) seen.add(v.pair.half + ':' + v.turn); return seen.size === 12; }); assert.equal(seen.size, 12, 'everybody acted first once and second once');
  await play(cs, seeded(12)); assert.equal(cs[0].view.phase, 'over'); cs.forEach(c => c.close());
  const five = await begin(await table(5, 'peasant')); assert.ok(five[0].view.idle); assert.ok(!five[0].room.players.some(p => p.colour === five[0].view.idle)); five.forEach(c => c.close());
  const small = await post('/api/rooms', { name: 'x', max: 6, options: { raid: true } }), c = await new Client(small).connect(); await until(() => c.room); assert.equal(c.room.max, 4);
  c.send({ type: 'colour', colour: 'purple' }); await wait(200); assert.notEqual(c.room.players[0].colour, 'purple'); c.close();
});
test('A Sailor\'s Tale online: three to start, hidden tiles stay hidden, whole games', async () => {
  const two = await table(2, 'peasant', { sea: 'shores' }); two.forEach(c => c.send({ type: 'ready', ready: true })); await until(() => two[0].room.players.every(p => p.ready)); two[0].send({ type: 'start' }); await until(() => two[0].errors.length); assert.match(two[0].errors[0], /at least 3/); two.forEach(c => c.close());
  const pair = await table(2, 'peasant', {}); pair.forEach(c => c.send({ type: 'ready', ready: true })); await until(() => pair[0].room.players.every(p => p.ready)); pair[0].send({ type: 'start' }); await until(() => pair[0].errors.length); assert.match(pair[0].errors[0], /at least 3/); pair.forEach(c => c.close());      // the base game too
  const cs = await begin(await table(3, 'peasant', { sea: 'fog', raid: true })); assert.deepEqual(cs[0].room.options, { raid: false, fortune: false, sea: 'fog' }); assert.equal(cs[0].room.max, 3); const spy = () => cs.forEach(c => { const v = JSON.stringify(c.view); assert.ok(!v.includes('secret')); });
  await play(cs, seeded(5), v => { spy(); return false; }); assert.equal(cs[0].view.phase, 'over'); assert.deepEqual(cs[0].view.hexes, cs[1].view.hexes); cs.forEach(c => c.close());
  const nw = await begin(await table(4, 'peasant', { sea: 'world', fortune: true, house: { doubles: true, extortion: true, roadAmendment: true } })); assert.equal(nw[0].room.mode, 'knight'); assert.deepEqual(Object.values(nw[0].room.options.house).filter(Boolean).length, 3); assert.ok(nw[0].room.options.fortune); assert.equal(nw[0].view.phase, 'setupPort'); assert.ok(nw[0].view.nextPort && !nw[0].view.portStack); await play(nw, seeded(6), v => v.turnNo > 60); assert.equal(nw[0].view.ports.length, 10); nw.forEach(c => c.close());
});
test('four players: beginner setup draws colours', async () => { const cs = await begin(await table(4, 'peasant')); assert.deepEqual(cs[0].room.players.map(p => p.colour), cs[0].view.players.map(p => p.colour)); assert.equal(cs[0].room.max, 4); await play(cs, seeded(6), v => v.turnNo > 8); assert.equal(cs[3].view.players.length, 4); cs.forEach(c => c.close()); });
test('disconnect, reconnect with the same hand, survive a server restart, reclaim by name', async () => {
  const cs = await begin(await table(3)), rng = seeded(8);
  await play(cs, rng, v => v.phase === 'main' && v.turnNo > 6);
  const hand = structuredClone(cs[1].view.players[cs[1].view.me]), seq = cs[1].view.seq;
  cs[1].close(); await until(() => cs[0].room.players[1].online === false, 'seen offline');
  cs[1] = await new Client(cs[1].seat).connect(); await until(() => cs[1].view); assert.deepEqual(cs[1].view.players[1], hand); assert.equal(cs[1].view.seq, seq);
  await halt(); await boot();
  for (let i = 0; i < 3; i++) cs[i] = await new Client(cs[i].seat).connect();
  await until(() => cs.every(c => c.view), 'restored'); assert.equal(cs[0].view.seq, seq); assert.deepEqual(cs[1].view.players[1], hand);
  const old = cs[2]; old.close(); await until(() => !cs[0].room.players[2].online);
  const again = await post(`/api/rooms/${old.seat.code}/join`, { name: cs[0].view.players[2].name }); assert.ok(again.token && again.token !== old.seat.token);
  cs[2] = await new Client(again).connect(); await until(() => cs[2].view); assert.equal(cs[2].view.me, 2);
  const stale = await new Client(old.seat).connect(); await until(() => stale.gone, 'old key refused'); stale.close();
  await play(cs, rng); assert.equal(cs[0].view.phase, 'over'); cs.forEach(c => c.close());
});
test('someone vanishes or leaves: the others can carry on', async () => {
  const cs = await begin(await table(3)), rng = seeded(3);
  await play(cs, rng, v => v.phase === 'roll' && v.turn === 1);
  const id = cs[1].you; cs[1].close(); await until(() => !cs[0].room.players[1].online);
  cs[0].send({ type: 'cover', id }); await until(() => cs[0].errors.length); assert.match(cs[0].errors.at(-1), /moment/);
  await wait(15300); cs[0].send({ type: 'cover', id }); await until(() => cs[0].view.turn === 2, 'covered');
  const was = cs[0].view.seq; cs[2].send({ type: 'leave' }); await until(() => cs[0].view.turn === 0 && cs[0].view.seq > was, 'left player skipped');
  cs[0].close();
});
