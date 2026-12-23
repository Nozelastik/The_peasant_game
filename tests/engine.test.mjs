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

test('board: graph, exact terrain order, exact number order, robber on desert', () => {
  assert.deepEqual([GEO.hexes.length, GEO.vertices.length, GEO.edges.length, GEO.coast.length], [19, 54, 72, 30]);
  GEO.hexes.forEach(h => assert.equal(new Set(h.vertices).size, 6));
  assert.deepEqual(GEO.hexes[9].adj.sort((a, b) => a - b), [4, 5, 8, 10, 13, 14]);
  const s = newGame();
  assert.deepEqual(s.hexes.map(h => h.terrain), ['wood', 'sheep', 'wheat', 'brick', 'wood', 'ore', 'sheep', 'wood', 'wheat', 'brick', 'desert', 'ore', 'sheep', 'wheat', 'wood', 'ore', 'sheep', 'wheat', 'brick']);
  assert.deepEqual(s.hexes.filter(h => h.number).map(h => h.number), [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11]);
  assert.equal(s.hexes[10].number, null);
  assert.equal(s.robber, 10);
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
test('fortune: one wheat or one wood, resolved at once, every card works', () => {
  for (const [key, card] of Object.entries(FORTUNE)) {
    assert.ok(card.name && card.text && card.copies > 0);
    const s = blank(); s.buildings[20] = { p: 0, type: 'settlement' }; give(s, 0, { wheat: 2, ore: 2 }); s.fortune = [key];
    no(s, 0, { type: 'fortune', pay: 'ore' }); no(s, 0, { type: 'fortune', pay: 'wood' }, /no wood/);
    const { state, events } = R.apply(s, 0, { type: 'fortune', pay: 'wheat' }, seeded(2));
    assert.equal(events[0].card, key); assert.equal(state.fortune.length, 0); assert.ok(['main', 'robber', 'freeRoads'].includes(state.phase));
    for (const x of RESOURCES) assert.equal(total(state)[x], 19);
    if (state.phase === 'main') assert.ok(R.apply(state, 0, { type: 'fortune', pay: 'wheat' }, seeded(2)).state.fortune.length >= 0, 'the deck reshuffles');
  }
});
