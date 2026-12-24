import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES } from '../public/js/engine/config.js';
import { FORTUNE } from '../public/js/engine/fortune.js';
import { newGame, total, give, skipSetup, mainPhase, playOut, seeded, RESOURCES, COSTS, GEO, R } from './helpers.mjs';

const act = (s, p, a, rng = seeded(3)) => R.apply(s, p, a, rng).state;
const no = (s, p, a, re) => assert.throws(() => R.apply(s, p, a, seeded(1)), e => e instanceof R.RuleError && (!re || re.test(e.message)));
const dice = (a, b) => { const q = [(a - 0.5) / 6, (b - 0.5) / 6]; return () => q.length ? q.shift() : 0; };
const res = o => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, ...o });
// a straight-ish path of n connected edges starting at vertex v
function path(v, n, seen = new Set([v])) {
  if (!n) return [];
  for (const e of GEO.vertices[v].edges) {
    const w = GEO.edges[e].a === v ? GEO.edges[e].b : GEO.edges[e].a;
    if (seen.has(w)) continue;
    const rest = path(w, n - 1, new Set([...seen, w]));
    if (rest) return [{ e, v: w }, ...rest];
  }
  return null;
}
const blank = (n = 3) => { const s = mainPhase(n); s.buildings = {}; s.roads = {}; s.players.forEach(p => { p.left = { road: 15, settlement: 5, city: 4 }; }); return s; };

test('beginner board: land, numbers and harbours of the 2025 French edition', () => {
  assert.deepEqual([GEO.hexes.length, GEO.vertices.length, GEO.edges.length, GEO.coast.length], [19, 54, 72, 30]);
  assert.deepEqual(GEO.hexes[9].adj.sort((a, b) => a - b), [4, 5, 8, 10, 13, 14]);
  const s = newGame(4, 1, 'peasant');
  assert.deepEqual(s.hexes.map(h => `${h.terrain}${h.number ?? ''}`), ['desert', 'wheat8', 'sheep11', 'brick6', 'sheep3', 'wood4', 'ore9', 'wood10', 'wheat5', 'brick12', 'wood11', 'sheep5', 'wheat2', 'brick9', 'ore4', 'wood8', 'ore6', 'wheat3', 'sheep10']);
  assert.equal(s.robber, 0);
  const at = (h, side) => s.ports.find(p => p.edge === GEO.hexes[h].edges[side])?.type;
  assert.deepEqual([at(0, 5), at(1, 0), at(6, 0), at(11, 1), at(15, 2), at(17, 2), at(16, 3), at(12, 4), at(3, 4)], ['any', 'sheep', 'any', 'any', 'brick', 'wood', 'any', 'wheat', 'ore']);
});
test('hidden points win the game the moment they reach 12 on your turn', () => {
  const s = blank(); [0, 5, 10, 25].forEach(v => { s.buildings[v] = { p: 0, type: 'city' }; }); s.buildings[30] = { p: 0, type: 'settlement' }; s.players[0].dev = [1, 1].map(turn => ({ type: 'victoryPoint', turn })); s.deck = ['victoryPoint']; give(s, 0, { sheep: 1, wheat: 1, ore: 1 });
  assert.equal(R.viewFor(s, 0).players[0].points, 9); assert.equal(R.viewFor(s, 1).players[0].hiddenPoints, undefined);
  const t = act(s, 0, { type: 'buyDev' }); assert.equal(t.winner, 0); assert.equal(R.viewFor(t, 1).players[0].points, 12);
});
test('beginner setup: everything is placed, colours are random, no placement and no amendment', () => {
  const seen = new Set(), firsts = new Set();
  for (let seed = 0; seed < 40; seed++) {
    const s = newGame(4, seed, 'peasant'); seen.add(s.players[0].colour); firsts.add(s.turn);
    assert.equal(s.phase, 'roll'); assert.deepEqual(s.players.map(p => p.colour).sort(), ['blue', 'green', 'orange', 'red']);
    s.players.forEach((p, i) => { assert.deepEqual(p.left, { road: 13, settlement: 3, city: 4 }); assert.equal(R.count(p.res), 3); assert.equal(R.publicPoints(s, i), 2); });
    const of = c => s.players.find(p => p.colour === c).res;
    assert.deepEqual(of('blue'), res({ brick: 1, ore: 1, wheat: 1 }));       // the rulebook's own example
    assert.deepEqual(of('red'), res({ wheat: 1, sheep: 1, wood: 1 })); assert.deepEqual(of('orange'), res({ brick: 1, sheep: 1, wheat: 1 })); assert.deepEqual(of('green'), res({ wheat: 1, brick: 2 }));
    for (const v of Object.keys(s.buildings)) assert.ok(GEO.vertices[v].adj.every(a => !s.buildings[a]));
    Object.entries(s.roads).forEach(([e, p]) => assert.ok([GEO.edges[e].a, GEO.edges[e].b].some(v => s.buildings[v]?.p === p)));
    assert.ok(!newGame(3, seed, 'peasant').players.some(p => p.colour === 'green'));
  }
  assert.equal(seen.size, 4); assert.equal(firsts.size, 4);
});
test('ports: 4 generic, 5 specific, on the coast, sharing no corner', () => {
  const s = newGame();
  assert.equal(s.ports.filter(p => p.type === 'any').length, 4);
  assert.deepEqual(s.ports.map(p => p.type).filter(t => t !== 'any').sort(), [...RESOURCES].sort());
  s.ports.forEach(p => assert.ok(GEO.coast.includes(p.edge)));
  assert.equal(new Set(s.ports.flatMap(p => [GEO.edges[p.edge].a, GEO.edges[p.edge].b])).size, 18);
});
test('player limit is 2 to 4', () => { assert.throws(() => newGame(5)); assert.throws(() => newGame(1)); });
test('knight mode shuffles, keeps the counts and separates 6s and 8s', () => {
  const a = newGame(4, 1, 'knight'), b = newGame(4, 2, 'knight');
  assert.notDeepEqual(a.hexes, b.hexes);
  assert.deepEqual(a.hexes.map(h => h.terrain).sort(), [...MODES.peasant.terrain].sort());
  for (const s of [a, b]) s.hexes.forEach((h, i) => { if ([6, 8].includes(h.number)) assert.ok(!GEO.hexes[i].adj.some(j => [6, 8].includes(s.hexes[j].number))); });
});
test('initial placement: snake order, free, distance rule, second settlement pays', () => {
  assert.deepEqual(R.setupOrder(3), [0, 1, 2, 2, 1, 0]);
  let s = newGame(3); const seen = [], v0 = 20;
  no(s, 1, { type: 'placeSettlement', at: v0 }, /not your turn/);
  s = act(s, 0, { type: 'placeSettlement', at: v0 });
  no(s, 0, { type: 'placeRoad', at: GEO.edges.findIndex((e, i) => !GEO.vertices[v0].edges.includes(i)) });
  s = act(s, 0, { type: 'placeRoad', at: GEO.vertices[v0].edges[0] });
  no(s, 1, { type: 'placeSettlement', at: v0 });
  no(s, 1, { type: 'placeSettlement', at: GEO.vertices[v0].adj[0] });
  assert.equal(R.count(s.players[0].res), 0);
  while (s.phase.startsWith('setup')) { if (s.phase === 'setupSettlement') seen.push(s.turn); const l = s.phase === 'setupRoad' ? R.legalRoads(s, s.turn) : R.legalSettlements(s, s.turn); s = act(s, s.turn, { type: s.phase === 'setupRoad' ? 'placeRoad' : 'placeSettlement', at: l[l.length >> 1] }); }
  assert.deepEqual(seen, [1, 2, 2, 1, 0]);
  for (const p of [0, 1, 2]) { assert.equal(s.turn, p); assert.equal(s.phase, 'amend'); s = act(s, p, { type: 'keepRoads' }); }
  assert.equal(s.turn, 0); assert.equal(s.phase, 'roll');
  s.players.forEach(p => { assert.ok(R.count(p.res) >= 1); assert.deepEqual(p.left, { road: 13, settlement: 3, city: 4 }); });
  assert.deepEqual(total(s), res({ wood: 19, brick: 19, sheep: 19, wheat: 19, ore: 19 }));
});
test('production: settlement 1, city 2, robber blocks, dice shown are the dice used', () => {
  let s = blank(); s.phase = 'roll'; s.rolled = false;
  const h = 4; // wood, 8
  s.buildings[GEO.hexes[h].vertices[0]] = { p: 0, type: 'settlement' };
  s.buildings[GEO.hexes[h].vertices[2]] = { p: 1, type: 'city' };
  const out = R.apply(s, 0, { type: 'roll' }, dice(3, 5));
  assert.deepEqual(out.state.dice, [3, 5]); assert.deepEqual(out.events[0].d, [3, 5]);
  assert.equal(out.state.players[0].res.wood, 1); assert.equal(out.state.players[1].res.wood, 2);
  no(out.state, 0, { type: 'roll' }, /already rolled/);
  s.robber = h;
  const blocked = R.apply(s, 0, { type: 'roll' }, dice(3, 5)).state;
  assert.equal(blocked.players[0].res.wood, 0); assert.equal(blocked.players[1].res.wood, 0);
});
test('production: an empty bank pays nobody if several are owed, or what is left to one', () => {
  const s = blank(); s.phase = 'roll'; const h = 4;
  s.buildings[GEO.hexes[h].vertices[0]] = { p: 0, type: 'city' };
  give(s, 2, { wood: 18 });
  assert.equal(R.apply(s, 0, { type: 'roll' }, dice(3, 5)).state.players[0].res.wood, 1);
  s.buildings[GEO.hexes[h].vertices[2]] = { p: 1, type: 'settlement' };
  const t = R.apply(s, 0, { type: 'roll' }, dice(3, 5)).state;
  assert.equal(t.players[0].res.wood + t.players[1].res.wood, 0);
});
test('seven: discard half rounded down, then robber, then steal', () => {
  let s = blank(); s.phase = 'roll'; s.rolled = false; s.friendlyUsed = true;
  give(s, 0, { wood: 7 }); give(s, 1, { ore: 9 });
  s.buildings[GEO.hexes[0].vertices[0]] = { p: 1, type: 'settlement' };
  s = R.apply(s, 0, { type: 'roll' }, dice(3, 4)).state;
  assert.equal(s.phase, 'discard'); assert.deepEqual(s.discards, { 1: 4 });   // 7 cards is safe, 9 loses 4
  no(s, 0, { type: 'moveRobber', at: 0 }, /discard/);
  no(s, 1, { type: 'discard', res: { ore: 3 } }, /exactly 4/);
  no(s, 1, { type: 'discard', res: { ore: 5, wood: -1 } });
  no(s, 1, { type: 'discard', res: { wood: 4 } });
  s = act(s, 1, { type: 'discard', res: { ore: 4 } });
  assert.equal(s.phase, 'robber');
  no(s, 0, { type: 'moveRobber', at: s.robber }, /different/);
  s = act(s, 0, { type: 'moveRobber', at: 0 });
  assert.equal(s.robber, 0); assert.equal(s.phase, 'steal');
  no(s, 0, { type: 'steal', from: 1, card: 5 }, /Pick one/); no(s, 0, { type: 'steal', from: 1 });
  s = act(s, 0, { type: 'steal', from: 1, card: 4 }); assert.equal(s.phase, 'main');
  assert.equal(s.players[0].res.ore, 1); assert.equal(s.players[1].res.ore, 4);
});
test('robber: with two victims the active player chooses', () => {
  let s = blank(); s.phase = 'robber'; const vs = GEO.hexes[4].vertices;
  s.buildings[vs[0]] = { p: 1, type: 'settlement' }; s.buildings[vs[2]] = { p: 2, type: 'settlement' };
  give(s, 1, { ore: 1 }); give(s, 2, { wheat: 1 });
  s = act(s, 0, { type: 'moveRobber', at: 4 }); assert.equal(s.phase, 'steal');
  no(s, 0, { type: 'steal', from: 0, card: 0 });
  s = act(s, 0, { type: 'steal', from: 2, card: 0 }); assert.equal(s.players[0].res.wheat, 1); assert.equal(s.phase, 'main');
});
test('building: costs, stock, connection, distance, opponents block roads', () => {
  let s = blank(); const v = 20, line = path(v, 3);
  s.buildings[v] = { p: 0, type: 'settlement' };
  no(s, 0, { type: 'build', what: 'road', at: line[0].e }, /afford/);
  give(s, 0, { wood: 4, brick: 4, sheep: 2, wheat: 4, ore: 3 });
  no(s, 0, { type: 'build', what: 'road', at: line[2].e }, /cannot go there/);
  s = act(s, 0, { type: 'build', what: 'road', at: line[0].e });
  assert.equal(s.players[0].res.wood, 3); assert.equal(s.players[0].left.road, 14);
  no(s, 0, { type: 'build', what: 'road', at: line[0].e });
  no(s, 0, { type: 'build', what: 'settlement', at: line[0].v }, /cannot go there/);   // too close
  const cut = structuredClone(s); cut.buildings[line[0].v] = { p: 1, type: 'settlement' };
  no(cut, 0, { type: 'build', what: 'road', at: line[1].e });                          // opponent in the way
  s = act(s, 0, { type: 'build', what: 'road', at: line[1].e });
  s = act(s, 0, { type: 'build', what: 'settlement', at: line[1].v });
  assert.deepEqual(s.players[0].res, res({ wood: 1, brick: 1, sheep: 1, wheat: 3, ore: 3 }));
  s = act(s, 0, { type: 'build', what: 'city', at: v });
  assert.deepEqual(s.players[0].res, res({ wood: 1, brick: 1, sheep: 1, wheat: 1 }));
  assert.deepEqual(s.players[0].left, { road: 13, settlement: 5, city: 3 });
  no(s, 0, { type: 'build', what: 'city', at: v });
  s.players[0].left.road = 0; no(s, 0, { type: 'build', what: 'road', at: line[2].e }, /no roads left/);
});
test('longest road: 5 needed, branches do not add up, loops count, opponents cut, ties keep the holder', () => {
  const s = blank(); const line = path(0, 6);
  line.slice(0, 5).forEach(x => { s.roads[x.e] = 0; }); assert.equal(R.roadLength(s, 0), 5);
  s.buildings[line[2].v] = { p: 1, type: 'settlement' }; assert.equal(R.roadLength(s, 0), 3);
  s.buildings[line[2].v] = { p: 0, type: 'settlement' }; assert.equal(R.roadLength(s, 0), 5);
  const loop = blank(); GEO.hexes[4].edges.forEach(e => { loop.roads[e] = 0; }); assert.equal(R.roadLength(loop, 0), 6);
  const v = GEO.hexes[4].vertices[0]; loop.roads[GEO.vertices[v].edges.find(e => !GEO.hexes[4].edges.includes(e))] = 0; assert.equal(R.roadLength(loop, 0), 7);
  const y = blank(); GEO.vertices[20].edges.forEach(e => { y.roads[e] = 0; }); assert.equal(R.roadLength(y, 0), 2);

  let g = blank(); const a = path(0, 5), b = path(53, 6);
  a.slice(0, 4).forEach(x => { g.roads[x.e] = 0; }); b.slice(0, 4).forEach(x => { g.roads[x.e] = 1; });
  give(g, 0, { wood: 1, brick: 1 }); give(g, 1, { wood: 2, brick: 2 });
  g = act(g, 0, { type: 'build', what: 'road', at: a[4].e }); assert.deepEqual(g.longestRoad, { p: 0, len: 5 });
  g.turn = 1;
  g = act(g, 1, { type: 'build', what: 'road', at: b[4].e }); assert.equal(g.longestRoad.p, 0);
  g = act(g, 1, { type: 'build', what: 'road', at: b[5].e }); assert.deepEqual(g.longestRoad, { p: 1, len: 6 });
  assert.equal(R.publicPoints(g, 1), 2); assert.equal(R.publicPoints(g, 0), 0);
});
test('development cards: cost, not on the turn drawn, one per turn, each effect', () => {
  let s = blank(); s.deck = ['knight'];
  no(s, 0, { type: 'buyDev' }, /afford/);
  give(s, 0, { sheep: 2, wheat: 2, ore: 2 });
  s = act(s, 0, { type: 'buyDev' }); assert.deepEqual(s.players[0].res, res({ sheep: 1, wheat: 1, ore: 1 }));
  no(s, 0, { type: 'buyDev' }, /empty/);
  no(s, 0, { type: 'playDev', card: 'knight' }, /this turn/);
  s.players[0].dev = ['knight', 'yearOfPlenty', 'monopoly', 'roadBuilding', 'victoryPoint'].map(type => ({ type, turn: 1 }));
  no(s, 0, { type: 'playDev', card: 'victoryPoint' });
  no(s, 0, { type: 'playDev', card: 'constructor' });
  const k = act(s, 0, { type: 'playDev', card: 'knight' }); assert.equal(k.phase, 'robber');
  const k2 = act(k, 0, { type: 'moveRobber', at: 0 }); assert.equal(k2.phase, 'main');
  no(k2, 0, { type: 'playDev', card: 'monopoly' }, /one development card/i);
  no(s, 0, { type: 'playDev', card: 'yearOfPlenty', res: { ore: 3 } });
  assert.equal(act(s, 0, { type: 'playDev', card: 'yearOfPlenty', res: { ore: 2 } }).players[0].res.ore, 3);
  give(s, 1, { wood: 3 }); give(s, 2, { wood: 2, ore: 1 });
  const m = act(s, 0, { type: 'playDev', card: 'monopoly', res: 'wood' });
  assert.equal(m.players[0].res.wood, 5); assert.equal(m.players[2].res.ore, 1); assert.equal(m.players[1].res.wood, 0);
  s.buildings[20] = { p: 0, type: 'settlement' }; const l = path(20, 2);
  let r = act(s, 0, { type: 'playDev', card: 'roadBuilding' }); assert.equal(r.freeRoads, 2);
  no(r, 0, { type: 'endTurn' });
  r = act(r, 0, { type: 'build', what: 'road', at: l[0].e }); r = act(r, 0, { type: 'build', what: 'road', at: l[1].e });
  assert.equal(r.phase, 'main'); assert.equal(r.players[0].res.wood, s.players[0].res.wood); assert.equal(r.players[0].left.road, 13);
  const before = structuredClone(s); before.phase = 'roll'; before.rolled = false;     // a knight may ride before the dice
  assert.equal(act(act(before, 0, { type: 'playDev', card: 'knight' }), 0, { type: 'moveRobber', at: 0 }).phase, 'roll');
});
test('largest army: 3 knights to claim, strictly more to take', () => {
  let s = blank();
  const ride = p => { s.turn = p; s.devPlayed = false; s.players[p].dev = [{ type: 'knight', turn: 0 }]; s = act(s, p, { type: 'playDev', card: 'knight' }); s = act(s, p, { type: 'moveRobber', at: s.robber ? 0 : 1 }); };
  ride(0); ride(0); assert.equal(s.largestArmy.p, null); ride(0); assert.equal(s.largestArmy.p, 0);
  ride(1); ride(1); ride(1); assert.equal(s.largestArmy.p, 0); ride(1); assert.deepEqual(s.largestArmy, { p: 1, n: 4 });
  assert.equal(R.publicPoints(s, 1), 2);
});
test('bank trading: 4:1, 3:1 and 2:1 ports', () => {
  let s = blank(); give(s, 0, { wood: 4 });
  assert.equal(R.tradeRate(s, 0, 'wood'), 4);
  const t = act(s, 0, { type: 'bankTrade', give: 'wood', get: 'ore' }); assert.deepEqual(t.players[0].res, res({ ore: 1 }));
  const at = type => GEO.edges[s.ports.find(p => p.type === type).edge].a;
  s.buildings[at('any')] = { p: 0, type: 'settlement' }; assert.equal(R.tradeRate(s, 0, 'wood'), 3); assert.equal(R.tradeRate(s, 1, 'wood'), 4);
  s.buildings[at('wood')] = { p: 0, type: 'city' }; assert.equal(R.tradeRate(s, 0, 'wood'), 2); assert.equal(R.tradeRate(s, 0, 'ore'), 3);
  no(blank(), 0, { type: 'bankTrade', give: 'wood', get: 'ore' });
});
test('player trading: direct, open, decline, cancel, and re-checked at the handshake', () => {
  const base = blank(4); give(base, 0, { wood: 2 }); give(base, 1, { ore: 1 }); give(base, 2, { ore: 1 });
  const o = { type: 'offer', give: { wood: 1 }, want: { ore: 1 } };
  no(base, 0, { ...o, give: { wood: 3 } }); no(base, 0, { ...o, want: {} }); no(base, 0, { ...o, want: { wood: 1 } }); no(base, 0, { ...o, to: 0 });
  let s = act(base, 0, { ...o, to: 1 }); const id = s.offers[0].id;
  no(s, 2, { type: 'accept', id }, /not for you/);
  const done = act(s, 1, { type: 'accept', id }); assert.equal(done.players[0].res.ore, 1); assert.equal(done.players[1].res.wood, 1); assert.equal(done.offers.length, 0);
  assert.equal(act(s, 1, { type: 'decline', id }).offers.length, 0);
  assert.equal(act(s, 0, { type: 'cancelOffer', id }).offers.length, 0); no(s, 1, { type: 'cancelOffer', id });
  s = act(base, 0, o); const open = s.offers[0].id;
  no(s, 3, { type: 'accept', id: open }, /cannot pay/);
  s = act(s, 1, { type: 'accept', id: open }); s = act(s, 2, { type: 'accept', id: open });
  assert.equal(s.players[0].res.ore, 0);
  const gone = structuredClone(s); gone.players[2].res.ore = 0; no(gone, 0, { type: 'confirmTrade', id: open, with: 2 }, /cannot pay/);
  s = act(s, 0, { type: 'confirmTrade', id: open, with: 2 }); assert.equal(s.players[2].res.wood, 1); assert.equal(s.players[1].res.ore, 1);
  assert.equal(act(base, 1, { type: 'offer', give: { ore: 1 }, want: { wood: 1 }, to: 2 }).offers[0].to, 0);   // off-turn offers go to the active player
});
test('turns rotate, and nobody acts out of turn', () => {
  let s = blank(4); for (const p of [1, 2, 3, 0]) { s = act(s, s.turn, { type: 'endTurn' }); assert.equal(s.turn, p); no(s, (p + 1) % 4, { type: 'roll' }, /not your turn/); s.phase = 'main'; }
});
test('victory at 12 with a hidden point; hidden until then', () => {
  let s = blank(); s.players[0].dev = [{ type: 'victoryPoint', turn: 1 }];
  [0, 5, 10, 25].forEach(v => { s.buildings[v] = { p: 0, type: 'city' }; }); s.players[0].left = { road: 15, settlement: 2, city: 0 };
  s.buildings[30] = s.buildings[37] = { p: 0, type: 'settlement' };
  assert.equal(R.viewFor(s, 1).players[0].points, 10); assert.equal(R.viewFor(s, 1).players[0].dev, undefined);
  s.buildings[45] = { p: 0, type: 'settlement' }; assert.equal(R.totalPoints(s, 0), 12);
  s = act(s, 0, { type: 'endTurn' }); assert.equal(s.phase, 'roll', 'ending the turn passes play on');
  s.phase = 'main'; s.turn = 0; give(s, 0, { wood: 1, brick: 1 });
  s = act(s, 0, { type: 'build', what: 'road', at: GEO.vertices[45].edges[0] });
  assert.equal(s.winner, 0); assert.equal(s.phase, 'over');
  assert.equal(R.viewFor(s, 1).players[0].points, 12); assert.ok(R.viewFor(s, 1).players[0].dev);
  no(s, 0, { type: 'endTurn' }, /over/);
});
test('views leak nothing private', () => {
  const s = playOut(4, 12, 'peasant', { maxTurns: 30 });
  for (const me of [0, 1, 2, 3, null]) {
    const v = R.viewFor(s, me); assert.equal(v.deck, undefined); assert.equal(v.fortune, undefined);
    v.players.forEach((p, i) => { if (i !== me) { assert.equal(p.res, undefined); assert.equal(p.dev, undefined); assert.equal(p.hiddenPoints, undefined); } });
    v.log.forEach(e => { if (e.t === 'buyDev' && e.p !== me) assert.equal(e.card, null); if (e.t === 'steal' && e.p !== me && e.from !== me) assert.equal(e.res, null); });
  }
});
test('saving: a game survives JSON and carries on identically', () => {
  const s = playOut(3, 5, 'peasant', { maxTurns: 20 }); const back = JSON.parse(JSON.stringify(s)); assert.deepEqual(back, s);
});
test('whole games: 2 to 4 players, both modes, no cards invented or lost, legal piece counts', () => {
  for (const mode of ['peasant', 'knight']) for (let n = 2; n <= 4; n++) for (let seed = 0; seed < 10; seed++) {
    const bank = 19;
    const s = playOut(n, seed * 31 + n, mode, { onStep: g => {
      for (const r of RESOURCES) { assert.equal(total(g)[r], bank); assert.ok(g.bank[r] >= 0); }
      g.players.forEach((p, i) => { assert.ok(RESOURCES.every(r => p.res[r] >= 0));
        const mine = Object.values(g.buildings).filter(b => b.p === i);
        assert.equal(Object.values(g.roads).filter(x => x === i).length + p.left.road, 15);
        assert.equal(mine.filter(b => b.type === 'settlement').length + p.left.settlement, 5);
        assert.equal(mine.filter(b => b.type === 'city').length + p.left.city, 4); });
      for (const v of Object.keys(g.buildings)) assert.ok(GEO.vertices[v].adj.every(a => !g.buildings[a] || g.buildings[a].p === g.buildings[v].p));
    } });
    if (s.phase === 'over') assert.ok(R.totalPoints(s, s.winner) >= 12);
  }
});

/* ---------- house rules ---------- */
const rolling = (n = 3) => { const s = blank(n); s.phase = 'roll'; s.rolled = false; s.friendlyUsed = true; return s; };
test('doubles: produce, roll again, and the third in a turn halves every hand', () => {
  let s = rolling(); s.buildings[GEO.hexes[4].vertices[0]] = { p: 0, type: 'settlement' };       // wood 8
  s = R.apply(s, 0, { type: 'roll' }, dice(4, 4)).state; assert.equal(s.players[0].res.wood, 1); assert.equal(s.phase, 'roll'); assert.equal(s.turn, 0);
  no(s, 0, { type: 'endTurn' });
  const plain = R.apply(s, 0, { type: 'roll' }, dice(3, 5)).state; assert.equal(plain.players[0].res.wood, 2); assert.equal(plain.phase, 'main');
  s = R.apply(s, 0, { type: 'roll' }, dice(4, 4)).state; assert.equal(s.players[0].res.wood, 2);
  give(s, 0, { wood: 3 }); give(s, 1, { ore: 1 }); give(s, 2, { ore: 4 });
  s = R.apply(s, 0, { type: 'roll' }, dice(4, 4)).state;
  assert.equal(s.players[0].res.wood, 5, 'no production on the third'); assert.deepEqual(s.discards, { 0: 2, 2: 2 });
  s = act(s, 0, { type: 'discard', res: { wood: 2 } }); s = act(s, 2, { type: 'discard', res: { ore: 2 } });
  assert.equal(s.phase, 'main', 'no robber afterwards');
  s = act(s, 0, { type: 'endTurn' }); assert.equal(s.doubles, 0);
});
test('friendly robber: only the first 7 of the game is rolled again', () => {
  let s = rolling(); s.friendlyUsed = false; give(s, 1, { ore: 10 });
  s = R.apply(s, 0, { type: 'roll' }, dice(3, 4)).state; assert.equal(s.phase, 'roll'); assert.equal(s.players[1].res.ore, 10);
  s = R.apply(s, 0, { type: 'roll' }, dice(3, 4)).state; assert.equal(s.phase, 'discard');
});
test('2 and 12 are one number at a full table only', () => {
  for (const [n, want] of [[4, 1], [3, 0]]) { const s = rolling(n); s.buildings[GEO.hexes[7].vertices[5]] = { p: 0, type: 'settlement' };   // wood 12
    assert.equal(R.apply(s, 0, { type: 'roll' }, dice(1, 1)).state.players[0].res.wood, want); assert.equal(R.apply(s, 0, { type: 'roll' }, dice(6, 6)).state.players[0].res.wood, 1); }
});
test('road amendment: one own road, to a connected free edge', () => {
  let s = skipSetup(newGame(3)); s.phase = 'amend'; s.turn = 0;
  const mine = Object.keys(s.roads).map(Number).filter(e => s.roads[e] === 0), theirs = Object.keys(s.roads).map(Number).find(e => s.roads[e] === 1), to = R.amendSpots(s, 0, mine[0]);
  no(s, 0, { type: 'amendRoad', from: theirs, to: to[0] }); no(s, 0, { type: 'amendRoad', from: mine[0], to: theirs }); no(s, 1, { type: 'keepRoads' });
  s = act(s, 0, { type: 'amendRoad', from: mine[0], to: to[0] });
  assert.equal(s.roads[mine[0]], undefined); assert.equal(s.roads[to[0]], 0); assert.equal(s.players[0].left.road, 13); assert.equal(s.turn, 1);
});
test('extortion: pay and be spared, refuse and risk it, one demand each', () => {
  const s = blank(); s.phase = 'robber'; give(s, 1, { ore: 1 }); give(s, 2, { wheat: 1 });
  s.buildings[GEO.hexes[4].vertices[0]] = { p: 1, type: 'settlement' }; const ask = { type: 'extort', to: 1, want: 'ore' };
  no(s, 0, { ...ask, to: 0 }); no(s, 1, ask, /not your turn/); no(s, 0, { ...ask, want: 'gold' });
  const asked = act(s, 0, ask); no(asked, 2, { type: 'answerExtort', pay: true }); no(asked, 0, { ...ask, to: 2 }, /Wait/);
  const paid = act(asked, 1, { type: 'answerExtort', pay: true });
  assert.equal(paid.players[0].res.ore, 1); assert.equal(paid.players[1].res.ore, 0); no(paid, 0, { type: 'moveRobber', at: 4 }, /paid/); no(paid, 0, ask);
  const refused = act(asked, 1, { type: 'answerExtort', pay: false }); no(refused, 0, ask); assert.equal(act(refused, 0, { type: 'moveRobber', at: 4 }).phase, 'steal');
  no(act(s, 0, { ...ask, want: 'wood' }), 1, { type: 'answerExtort', pay: true }, /has no wood/);
  assert.equal(act(asked, 0, { type: 'moveRobber', at: 4 }).extort, null, 'moving on voids the demand');
});
test('desert: sending the robber there pays one chosen resource instead of a theft', () => {
  let s = blank(); s.phase = 'robber'; s.robber = 0; give(s, 1, { ore: 3 }); s.buildings[GEO.hexes[10].vertices[0]] = { p: 1, type: 'settlement' };
  s = act(s, 0, { type: 'moveRobber', at: 10 }); assert.equal(s.phase, 'desertGift');
  s = act(s, 0, { type: 'desertGift', res: 'wheat' }); assert.equal(s.players[0].res.wheat, 1); assert.equal(s.players[1].res.ore, 3); assert.equal(s.phase, 'main');
});
test('suburbs: next to your own city, never next to a settlement or anyone else', () => {
  const v = 20, [a, b] = GEO.vertices[v].adj, s = blank(); s.roads[GEO.vertices[v].edges[0]] = 0; const ok = () => R.legalSettlements(s, 0).includes(v);
  s.buildings[a] = { p: 0, type: 'settlement' }; assert.ok(!ok());
  s.buildings[a] = { p: 0, type: 'city' }; assert.ok(ok());
  s.buildings[b] = { p: 0, type: 'city' }; assert.ok(ok(), 'between two cities');
  s.buildings[b] = { p: 1, type: 'city' }; assert.ok(!ok());
});
test('suburbs end when two cities touch', () => {
  const s = blank(), v = 20, [a, b, c] = GEO.vertices[v].adj; assert.ok(c !== undefined);
  s.buildings[a] = { p: 0, type: 'city' }; s.buildings[v] = { p: 0, type: 'settlement' };
  const next = GEO.vertices[a].adj.find(x => x !== v); s.roads[GEO.vertices[next].edges[0]] = 0;
  const free = () => R.legalSettlements(s, 0).includes(next); assert.ok(free(), 'a city may have two suburbs');
  s.buildings[v].type = 'city'; assert.ok(!free(), 'linked cities follow the normal rule');
});
test('extorting closes the desert for that robber move', () => {
  const s = blank(); s.phase = 'robber'; const d = s.hexes.findIndex(h => h.terrain === 'desert'); s.robber = (d + 1) % 19; give(s, 1, { ore: 1 }); s.buildings[GEO.hexes[(d + 9) % 19].vertices[0]] = { p: 1, type: 'settlement' };
  assert.ok(R.robberSpots(s).includes(d));
  let t = act(s, 0, { type: 'extort', to: 1, want: 'ore' }); t = act(t, 1, { type: 'answerExtort', pay: false });
  no(t, 0, { type: 'moveRobber', at: d }, /extortionists/);
});
/* ---------- fortune cards ---------- */
const COPIES = { ugly: 5, sewers: 3, affair: 3, lord: 2, taxes: 3, earthquake: 2, silos: 2, king: 5, riot: 2, daughter: 3, panhandler: 3, rocks: 2, rinderpest: 1, fire: 1, plague: 1, elNino: 1, sorcerer: 5, beach: 3, tipoff: 3, workers: 3, rats: 3 };
const draw = (card, hand = {}, seed = 2) => { const s = blank(); s.buildings[20] = { p: 0, type: 'settlement' }; s.buildings[45] = { p: 0, type: 'settlement' }; give(s, 0, { wheat: 1, ...hand }); if (hand.wheat) give(s, 0, { wheat: 1 }); s.fortune = [card]; return act(s, 0, { type: 'fortune', pay: 'wheat' }, seeded(seed)); };
test('fortune: copies, cost, two per turn, used cards come back', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(FORTUNE).map(([k, c]) => [k, c.copies])), COPIES); assert.equal(newGame().fortune.length, 56);
  const s = blank(); give(s, 0, { wheat: 1, wood: 3 }); s.fortune = ['rocks', 'rocks']; s.fortuneUsed = ['king'];
  no(s, 0, { type: 'fortune', pay: 'ore' });
  let t = act(s, 0, { type: 'fortune', pay: 'wheat' }); no(t, 0, { type: 'fortune', pay: 'wheat' }, /no wheat/); t = act(t, 0, { type: 'fortune', pay: 'wood' });
  assert.equal(t.players[0].res.ore, 4); no(t, 0, { type: 'fortune', pay: 'wood' }, /Only 2/);
  t.fortunesDrawn = 0; t = act(t, 0, { type: 'fortune', pay: 'wood' }); assert.equal(t.fortune.length + t.fortuneUsed.length, 3);
});
test('fortune: cards that take', () => {
  let s = draw('ugly', { ore: 2 }); assert.deepEqual(s.discards, { 0: 1 }); s = act(s, 0, { type: 'discard', res: { ore: 1 } }); assert.equal(s.phase, 'main'); assert.equal(s.players[0].res.ore, 1);
  assert.equal(draw('ugly').phase, 'main', 'nothing to discard');
  assert.equal(R.count(draw('sewers', { ore: 3, wood: 2 }).players[0].res), 0);
  assert.deepEqual(draw('silos', { ore: 1, wheat: 3 }).players[0].res, res({ ore: 1 }));
  assert.equal(R.count(draw('rats', { ore: 3 }).players[0].res), 2);
  s = draw('riot', { ore: 5 }); assert.deepEqual(s.discards, { 0: 3 }); s = act(s, 0, { type: 'discard', res: { ore: 3 } }); assert.deepEqual(s.players[0].res, res({ ore: 2, brick: 1 }));
  s = draw('riot', { ore: 2 }); assert.deepEqual(s.discards, { 0: 2 });
});
test('fortune: cards that give', () => {
  for (const k of ['king', 'daughter']) { let s = draw(k); assert.equal(s.phase, 'pick'); no(s, 0, { type: 'endTurn' }); no(s, 0, { type: 'pickRes', res: { ore: 2 } }, /exactly 3/); s = act(s, 0, { type: 'pickRes', res: { ore: 2, wood: 1 } }); assert.deepEqual(s.players[0].res, res({ ore: 2, wood: 1 })); assert.equal(s.phase, 'main'); }
  assert.equal(draw('rocks').players[0].res.ore, 2);
  assert.equal(R.count(draw('panhandler').players[0].res), 2);
  draw('elNino').players.forEach(p => assert.deepEqual(p.res, res({ wheat: 1, sheep: 1 })));
  let s = draw('workers'); assert.equal(s.phase, 'freeRoads'); s = act(s, 0, { type: 'build', what: 'road', at: GEO.vertices[20].edges[0] }); assert.equal(s.phase, 'main'); assert.equal(s.players[0].left.road, 14);
  s = draw('tipoff'); assert.equal(s.phase, 'robber');
});
test('fortune: earthquake and plague', () => {
  const s = blank(); s.fortune = ['earthquake']; give(s, 0, { wood: 1 }); const line = path(20, 5); line.forEach(x => { s.roads[x.e] = 0; }); s.players[0].left.road = 10; s.longestRoad = { p: 0, len: 5 };
  let t = act(s, 0, { type: 'fortune', pay: 'wood' }); assert.equal(t.phase, 'loseRoad'); no(t, 0, { type: 'loseRoad', at: GEO.vertices[53].edges[0] });
  t = act(t, 0, { type: 'loseRoad', at: line[2].e }); assert.equal(t.longestRoad.p, null); assert.equal(t.players[0].left.road, 11); assert.equal(t.phase, 'main');
  t = draw('plague'); assert.equal(t.phase, 'loseTown'); t = act(t, 0, { type: 'loseTown', at: 20 }); assert.equal(t.buildings[20], undefined); assert.equal(R.publicPoints(t, 0), 1);
  t.fortune = ['plague']; t.fortunesDrawn = 0; give(t, 0, { wood: 1 }); t = act(t, 0, { type: 'fortune', pay: 'wood' }); assert.equal(t.phase, 'main', 'the last settlement is spared');
  t.buildings[45].type = 'city'; t.fortune = ['plague']; give(t, 0, { wood: 1 }); t = act(t, 0, { type: 'fortune', pay: 'wood' }); t = act(t, 0, { type: 'loseTown', at: 45 }); assert.equal(t.buildings[45].type, 'settlement');
});
test('fortune: rinderpest stops sheep for exactly four rolls', () => {
  let s = draw('rinderpest'); const h = s.hexes.findIndex(x => x.terrain === 'sheep' && x.number > 3 && x.number < 11), n = s.hexes[h].number, a = Math.max(1, n - 6), b = n - a; const [x, y] = a === b ? [a - 1, b + 1] : [a, b];
  s.buildings = { [GEO.hexes[h].vertices[0]]: { p: 0, type: 'settlement' } }; s.robber = (h + 1) % 19; s.friendlyUsed = true;
  for (let i = 0; i < 5; i++) { const before = s.players[0].res.sheep; s.phase = 'roll'; s.rolled = false; s = R.apply(s, s.turn, { type: 'roll' }, dice(x, y)).state; assert.equal(s.players[0].res.sheep - before, i < 4 ? 0 : 1, 'roll ' + (i + 1)); }
});
test('fortune: the sorcerer is bad two times out of three, and free to refuse', () => {
  let s = draw('sorcerer', { ore: 2 }); assert.equal(s.phase, 'choice'); assert.equal(R.count(act(s, 0, { type: 'choice', yes: false }).players[0].res), 2);
  const bad = R.apply(s, 0, { type: 'choice', yes: true }, () => 0.5).state; assert.deepEqual(bad.discards, { 0: 1 }); assert.equal(act(bad, 0, { type: 'discard', res: { ore: 1 } }).phase, 'main');
  let good = R.apply(s, 0, { type: 'choice', yes: true }, () => 0.1).state; good = act(good, 0, { type: 'discard', res: { ore: 1 } }); assert.equal(good.phase, 'pick'); assert.equal(good.picks, 3);
  const rng = seeded(77); let lucky = 0; for (let i = 0; i < 3000; i++) if (R.apply(s, 0, { type: 'choice', yes: true }, rng).events[0].answer === 'good') lucky++; assert.ok(Math.abs(lucky / 3000 - 1 / 3) < 0.03);
});
test('fortune: the beach gives a sheep two times out of three, otherwise takes two random cards', () => {
  const s = draw('beach', { ore: 2 }); assert.equal(s.phase, 'choice'); no(s, 0, { type: 'endTurn' }, /yes or no/);
  const stay = act(s, 0, { type: 'choice', yes: false }); assert.deepEqual(stay.players[0].res, s.players[0].res); assert.equal(stay.phase, 'main');
  const good = R.apply(s, 0, { type: 'choice', yes: true }, () => 0.5).state; assert.deepEqual(good.players[0].res, res({ ore: 2, sheep: 1 })); assert.equal(good.phase, 'main');
  const bad = h => { const t = R.apply(draw('beach', h), 0, { type: 'choice', yes: true }, () => 0.9).state; assert.equal(t.phase, 'main'); return t.players[0].res; };
  assert.deepEqual(bad({ ore: 5 }), res({ ore: 3 })); assert.deepEqual(bad({ ore: 1 }), res({}), 'only one card to lose');
  assert.equal(R.count(R.apply(draw('beach'), 0, { type: 'choice', yes: true }, () => 0.9).state.players[0].res), 0, 'nothing to lose');
  const rng = seeded(78); let lucky = 0; for (let i = 0; i < 3000; i++) if (R.apply(s, 0, { type: 'choice', yes: true }, rng).events[0].answer === 'good') lucky++; assert.ok(Math.abs(lucky / 3000 - 2 / 3) < 0.03);
});
test("fortune: St. Anthony's fire stops wheat for four turns, doubles included, next to a rinderpest", () => {
  let s = draw('fire'); s.droughts.push({ res: 'sheep', card: 'rinderpest', rolls: 2 }); s.friendlyUsed = true;
  const h = s.hexes.findIndex(x => x.terrain === 'wheat' && x.number === 9 || x.terrain === 'wheat' && x.number > 3 && x.number < 11 && x.number !== 7), n = s.hexes[h].number;
  s.buildings = { [GEO.hexes[h].vertices[0]]: { p: 0, type: 'settlement' } }; s.robber = (h + 1) % 19;
  const pair = n % 2 ? [Math.max(1, n - 6), n - Math.max(1, n - 6)] : [n / 2 - 1, n / 2 + 1];
  for (let turn = 1; turn <= 5; turn++) {
    s.phase = 'main'; s.rolled = true; s = act(s, s.turn, { type: 'endTurn' });
    if (turn <= 4) assert.match(R.droughtLeft(s, s.droughts.find(d => d.res === 'wheat')), new RegExp(`^${5 - turn} more turn`));
    for (let again = 0; again < 2; again++) { const had = s.players[0].res.wheat; s.phase = 'roll'; s.rolled = false; s = R.apply(s, s.turn, { type: 'roll' }, dice(...pair)).state; assert.equal(s.players[0].res.wheat - had, turn <= 4 ? 0 : 1, `turn ${turn}`); }
    if (turn === 1) assert.deepEqual(s.droughts.map(d => d.res), ['wheat'], 'the rinderpest ended by itself');
  }
  assert.deepEqual(s.droughts, []);
});
test('fortune: blackmail is kept, secret, and only works on whoever just moved the robber', () => {
  let s = draw('affair'); assert.deepEqual(s.players[0].kept.map(k => k.card), ['affair']); assert.equal(s.phase, 'main');
  assert.equal(R.redact({ t: 'fortune', p: 0, card: 'affair' }, 1).card, null); assert.equal(R.viewFor(s, 1).players[0].kept, undefined); assert.equal(R.viewFor(s, 1).players[0].keptCount, 1);
  no(s, 0, { type: 'blackmail', card: 0 }, /Wait/);
  s.turn = 1; s.phase = 'robber'; give(s, 1, { ore: 2 }); s.buildings = {}; const to = [0, 1, 2].find(h => h !== s.robber && s.hexes[h].terrain !== 'desert'); s = act(s, 1, { type: 'moveRobber', at: to });
  assert.ok(R.canBlackmail(s, 0)); no(s, 2, { type: 'blackmail', card: 0 });
  const t = act(s, 0, { type: 'blackmail', card: 1 }); assert.equal(t.players[0].res.ore, 1); assert.equal(t.players[0].kept.length, 0); no(t, 0, { type: 'blackmail', card: 0 });
  let u = act(s, 1, { type: 'endTurn' }); assert.ok(R.canBlackmail(u, 0)); u = R.apply(u, 2, { type: 'roll' }, dice(1, 2)).state; assert.ok(!R.canBlackmail(u, 0), 'too late once the next player rolls');
});
test('fortune: cheap labor promotes two settlements for the price of one city', () => {
  let s = draw('lord'); assert.equal(s.phase, 'main'); assert.equal(R.viewFor(s, 1).players[0].kept, undefined, 'opponents see a card back'); assert.equal(R.redact({ t: 'fortune', p: 0, card: 'lord' }, 1).card, null);
  no(s, 0, { type: 'useKept', card: 'lord' }, /2 wheat and 3 ore/); no(s, 0, { type: 'useKept', card: 'taxes' }, /do not have/); no(s, 1, { type: 'useKept', card: 'lord' }, /not your turn/);
  give(s, 0, { wheat: 2, ore: 3 }); const one = structuredClone(s); delete one.buildings[45]; no(one, 0, { type: 'useKept', card: 'lord' }, /two settlements/);
  const early = { ...structuredClone(s), phase: 'roll', rolled: false };
  for (const [from, after] of [[s, 'main'], [early, 'roll']]) {
    let t = act(from, 0, { type: 'useKept', card: 'lord' }); assert.equal(t.phase, 'promote'); assert.equal(R.count(t.players[0].res), 0); no(t, 0, { type: 'endTurn' }, /which settlements/); no(t, 0, { type: 'promote', at: 3 });
    t = act(t, 0, { type: 'promote', at: 20 }); no(t, 0, { type: 'promote', at: 20 }); t = act(t, 0, { type: 'promote', at: 45 });
    assert.equal(t.phase, after); assert.equal(t.players[0].left.city, from.players[0].left.city - 2); assert.equal(t.players[0].left.settlement, from.players[0].left.settlement + 2); assert.equal(R.publicPoints(t, 0), 4); assert.deepEqual(t.players[0].kept, []); assert.ok(t.fortuneUsed.includes('lord'));
  }
});
test('fortune: the tax knights come back on your third turn after drawing, not before', () => {
  let s = draw('taxes'); const n = s.players.length; let turns = 0;
  no(s, 0, { type: 'useKept', card: 'taxes' }, /3 of your turns/);
  while (turns < 3) { s.phase = 'main'; s.rolled = true; s = act(s, s.turn, { type: 'endTurn' }); if (s.turn === 0 && ++turns < 3) no(s, 0, { type: 'useKept', card: 'taxes' }, /at sea|next turn/); }
  assert.equal(n, s.players.length); assert.equal(s.phase, 'roll'); const had = R.count(s.players[0].res);
  s = act(s, 0, { type: 'useKept', card: 'taxes' }); assert.equal(s.phase, 'pick'); s = act(s, 0, { type: 'pickRes', res: { ore: 1, sheep: 1 } });
  assert.equal(s.phase, 'roll', 'you still have to roll'); assert.equal(R.count(s.players[0].res), had + 2); assert.equal(s.players[0].kept.length, 0);
});
test('a rolled 7: 8 cards or more lose half, rounded down; 7 are safe; a knight costs nobody cards', () => {
  const hands = [7, 8, 9, 13], owes = { 1: 4, 2: 4, 3: 6 };
  const s = mainPhase(4); hands.forEach((k, i) => give(s, i, { wood: Math.min(k, 3), ore: k - Math.min(k, 3) })); s.friendlyUsed = true;
  const roll = { ...structuredClone(s), phase: 'roll', rolled: false };
  let t = R.apply(roll, 0, { type: 'roll' }, dice(3, 4)).state; assert.equal(t.phase, 'discard'); assert.deepEqual(t.discards, owes); no(t, 0, { type: 'moveRobber', at: 3 }, /Waiting/);
  no(t, 2, { type: 'discard', res: { ore: 3 } }, /exactly 4/); for (const i of [1, 2, 3]) t = act(t, i, { type: 'discard', res: { ore: owes[i] } });
  assert.equal(t.phase, 'robber'); assert.deepEqual(t.players.map(p => R.count(p.res)), [7, 4, 5, 7]);
  s.players[0].dev = [{ type: 'knight', turn: 0 }]; const k = act(s, 0, { type: 'playDev', card: 'knight' }); assert.equal(k.phase, 'robber'); assert.deepEqual(k.players.map(p => R.count(p.res)), hands);
});
test('named sheep are single cards that travel, and only their holder sees them', () => {
  const s0 = R.createGame({ mode: 'knight', players: [{ name: 'a', colour: 'red' }, { name: 'b', colour: 'blue' }], flock: Array.from({ length: 19 }, (_, i) => 'S' + i) }, seeded(1)); let s = skipSetup(s0); s.phase = 'main'; s.rolled = true;
  for (const p of [0, 1]) give(s, p, Object.fromEntries(RESOURCES.map(r => [r, -s.players[p].res[r]]))); give(s, 0, { sheep: 3 }); give(s, 1, { ore: 1 });
  s = act(s, 0, { type: 'offer', give: { sheep: 1 }, want: { ore: 1 }, to: 1 }); const mine = R.viewFor(s, 0).mySheep; assert.equal(mine.length, 3); assert.equal(R.viewFor(s, 1).mySheep.length, 0); assert.equal(R.viewFor(s, 1).sheepAt, undefined);
  s = act(s, 1, { type: 'accept', id: s.offers[0].id }); const [gone] = R.viewFor(s, 1).mySheep; assert.ok(mine.includes(gone)); assert.equal(R.viewFor(s, 0).mySheep.length, 2);
});

test('the dice are fair: real generator, every total at its expected rate, and no memory of the last roll', () => {
  const s = skipSetup(newGame(2, 3)); s.phase = 'roll'; s.friendlyUsed = true;
  const N = 60000, seen = Array(13).fill(0); let sevens = 0, again = 0, last = 0;
  for (let i = 0; i < N; i++) {
    const [a, b] = R.apply(s, s.turn, { type: 'roll' }).state.dice, t = a + b;       // no seed: what players get
    seen[t]++; if (last === 7) { sevens++; if (t === 7) again++; } last = t;
  }
  for (let t = 2; t <= 12; t++) { const p = (6 - Math.abs(7 - t)) / 36; assert.ok(Math.abs(seen[t] / N - p) < 5 * Math.sqrt(p * (1 - p) / N), `total ${t}: ${seen[t]}`); }
  assert.ok(Math.abs(again / sevens - 1 / 6) < 5 * Math.sqrt(5 / 36 / sevens), `a 7 after a 7: ${again} of ${sevens}`);
});
