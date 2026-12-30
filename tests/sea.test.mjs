// A Sailor's Tale: maps, ships, the pirate, gold, fog and island points.
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, RESOURCES, COSTS, geoOf, seeded, names, give, total, playOut, mustAct, autoAction } from './helpers.mjs';
import { SCENARIOS } from '../public/js/engine/scenarios.js';
import { coast, islands, isLand } from '../public/js/engine/sea.js';
import { cleanOptions, rulesFor } from '../public/js/engine/config.js';

const ids = Object.keys(SCENARIOS), start = (sea, n = 3, mode = 'peasant', seed = 1) => R.createGame({ mode, options: { sea }, players: names(n) }, seeded(seed));
const act = (s, p, a, seed = 5) => R.apply(s, p, a, seeded(seed)).state;
const no = (s, p, a, msg) => assert.throws(() => R.apply(s, p, a, seeded(5)), msg);
// tile 'row,tile' counted from 1, as in the book; its corners clockwise from the top, its sides from the upper right
const hex = (s, r, c) => geoOf(s).hexes.findIndex(h => h.row === r - 1) + c - 1, corner = (s, r, c, i) => geoOf(s).hexes[hex(s, r, c)].vertices[i], side = (s, r, c, i) => geoOf(s).hexes[hex(s, r, c)].edges[i];
// New Shores for 3, in the middle of a turn, with nothing built. Player 0 is to move.
function sea(id = 'shores', n = 3) { const s = start(id, n); Object.assign(s, { phase: 'main', turnNo: 5, rolled: true }); return s; }
const town = (s, p, v, type = 'settlement') => { s.buildings[v] = { p, type }; s.players[p].left[type]--; };
const ship = (s, p, e, turn = 1) => { s.ships[e] = { p, turn }; s.players[p].left.ship--; };
const rich = (s, p, k = 5) => give(s, p, Object.fromEntries(RESOURCES.map(r => [r, k])));

test('every printed map: harbours on the coast, none share a corner, robber and pirate where the book puts them', () => {
  for (const id of ids.filter(i => i !== 'world')) for (const n of [3, 4]) {
    const s = start(id, n), g = geoOf(s), ends = s.ports.flatMap(p => [g.edges[p.edge].a, g.edges[p.edge].b]);
    assert.ok(s.ports.every(p => coast(s, p.edge)), id); assert.equal(new Set(ends).size, ends.length); assert.deepEqual(s.ports.map(p => p.type).filter(t => t !== 'any').sort(), [...RESOURCES].sort());
    assert.equal(s.hexes.length, g.hexes.length); assert.ok(g.hexes[s.pirate].frame && s.hexes[s.pirate].terrain === 'sea');
    const r = s.hexes[s.robber]; assert.ok(id === 'desert' || (id === 'shores' && n === 4) ? r.terrain === 'desert' : r.number === 12, id);
    assert.equal(s.players[0].left.ship, 15); assert.equal(R.rulesOf(s).victoryPoints, SCENARIOS[id].points);
  }
});
test('Knight mode shuffles inside the islands: same shapes, same tiles, same numbers, no two reds side by side', () => {
  for (const id of ids.filter(i => i !== 'world')) for (const n of [3, 4]) {
    const a = start(id, n), g = geoOf(a), tally = s => [s.hexes.map(h => h.terrain).sort().join(), s.hexes.map(h => h.number || 0).sort().join()];
    for (let seed = 1; seed < 25; seed++) {
      const b = start(id, n, 'knight', seed); assert.deepEqual(tally(b), tally(a)); assert.ok(b.ports.every(p => coast(b, p.edge)));
      if (id !== 'fog') assert.ok(!b.hexes.some((h, i) => [6, 8].includes(h.number) && g.hexes[i].adj.some(x => [6, 8].includes(b.hexes[x].number))), id);
      if (id === 'desert') assert.ok(!b.hexes.some(h => h.terrain === 'gold' && [6, 8].includes(h.number)));
      if (id === 'islands' || id === 'fog') assert.deepEqual(b.hexes.map(h => isLand(h.terrain)), a.hexes.map(h => isLand(h.terrain)));
      if (id === 'desert') assert.deepEqual(b.hexes.map(h => h.terrain === 'desert'), a.hexes.map(h => h.terrain === 'desert'));
      if (b.main !== null) assert.equal(b.zones.filter(z => z === b.main).length, a.zones.filter(z => z === a.main).length);
    }
  }
});
test('the New World: always shuffled, a home island and at least two more, harbours placed in turn', () => {
  for (let seed = 1; seed < 40; seed++) {
    let s = start('world', 3 + seed % 2, 'peasant', seed); const g = geoOf(s), n = s.players.length; assert.equal(s.mode, 'knight');
    const size = Object.values(s.zones.reduce((o, z) => (z === null ? o : { ...o, [z]: (o[z] || 0) + 1 }), {})).sort((a, b) => b - a); assert.ok(size[0] >= 8 && size[0] <= 12 && size.length >= 3); assert.equal(size.reduce((a, b) => a + b), 23);
    assert.equal(s.hexes[s.robber].number, 12); assert.ok(g.hexes[s.pirate].frame); assert.equal(s.phase, 'setupPort'); assert.equal(s.ports.length, 0);
    for (let k = 0; k < 10; k++) { assert.equal(s.turn, k % n); const v = R.viewFor(s, 0); assert.ok(v.nextPort && !v.portStack && v.portsLeft === 10 - k); const taken = s.ports[0]?.edge; if (k) no(s, s.turn, { type: 'placePort', at: taken }, /coast/); s = act(s, s.turn, autoAction(s, s.turn, seeded(k)), k); }
    assert.equal(s.phase, 'setupSettlement'); assert.equal(s.turn, 0); const ends = s.ports.flatMap(p => [g.edges[p.edge].a, g.edges[p.edge].b]); assert.equal(new Set(ends).size, 20); assert.equal(s.ports.filter(p => p.type === 'any').length, 5);
  }
});
test('3 or 4 players, official rules only on the printed maps', () => {
  assert.throws(() => start('shores', 2), /3 to 4/); assert.throws(() => start('shores', 5), /3 to 4/);
  assert.deepEqual(cleanOptions({ sea: 'shores', raid: true, fortune: true }), { raid: false, fortune: false, sea: 'shores' }); assert.deepEqual(cleanOptions({ sea: 'toString' }), { raid: false, fortune: true });
  assert.ok(Object.values(rulesFor('knight', { sea: 'world' }).house).every(x => x === false)); assert.ok(rulesFor('knight', {}).house.doubles);
});
const ALL = { doubles: true, friendlyRobber: true, twelveIsTwo: true, roadAmendment: true, extortion: true, suburbs: true };
test('the New World: every house rule and the fortune cards can be switched on and off, the printed maps ignore them', () => {
  const h = o => rulesFor('knight', { sea: 'world', ...o }).house;
  assert.deepEqual(cleanOptions({ sea: 'world', raid: true, house: { doubles: true, desertGift: true, nonsense: 1 } }), { raid: false, fortune: false, sea: 'world', house: { ...Object.fromEntries(Object.keys(ALL).map(k => [k, false])), doubles: true } });
  for (const k in ALL) { const on = h({ house: { [k]: true } }); assert.deepEqual(Object.keys(on).filter(x => on[x]), [k]); }
  assert.ok(h({ fortune: true, house: ALL }).fortune); assert.ok(!h({ fortune: true, house: { ...ALL, doubles: false } }).fortune, 'fortune cards come from doubles'); assert.ok(!h({ house: ALL }).desertGift, 'there is no desert');
  assert.ok(Object.values(rulesFor('knight', { sea: 'fog', fortune: true, house: ALL }).house).every(x => !x));
});
test('house rules at sea: paying buys off the robber and the pirate, the affair knows about both, the plague leaves island VP alone', () => {
  let s = R.createGame({ mode: 'knight', options: { sea: 'world', fortune: true, house: ALL }, players: names(3) }, seeded(2)); const rng = seeded(3);
  while (s.phase.startsWith('setup')) s = R.apply(s, s.turn, autoAction(s, s.turn, rng), rng).state; assert.equal(s.phase, 'amend'); while (s.phase === 'amend') s = act(s, s.turn, { type: 'keepRoads' });
  Object.assign(s, { phase: 'robber', rolled: true, turn: 0 }); rich(s, 1, 1); const e = Object.keys(geoOf(s).edges).map(Number).find(x => coast(s, x) && s.roads[x] === undefined); s.ships = { [e]: { p: 1, turn: 1 } }; const wet = geoOf(s).edges[e].hexes.find(x => s.hexes[x].terrain === 'sea'); if (s.pirate === wet) s.pirate = s.hexes.length - 1;
  assert.ok(R.pirateSpots(s).includes(wet)); s = act(s, 0, { type: 'extort', to: 1, want: 'ore' }); s = act(s, 1, { type: 'answerExtort', pay: true }); assert.ok(!R.pirateSpots(s).includes(wet)); no(s, 0, { type: 'movePirate', at: wet }, /paid you/);
  s = act(s, 0, { type: 'movePirate', at: R.pirateSpots(s)[0] }); assert.equal(s.mover, 0); s.players[2].kept = [{ card: 'affair', ready: 0 }]; assert.ok(R.canBlackmail(s, 2));
  const v = +Object.keys(s.buildings).find(x => s.buildings[x].p === 0); Object.assign(s, { phase: 'loseTown', todo: [], why: 'plague' }); s.players[0].tokens = 1; s.bonus[v] = 1; s = act(s, 0, { type: 'loseTown', at: v }); assert.equal(s.players[0].tokens, 1); assert.equal(s.bonus[v], undefined);
});
test('second thoughts: whoever only launched ships has no road to move and is skipped', () => {
  for (let seed = 1; seed < 12; seed++) {
    let s = R.createGame({ mode: 'knight', options: { sea: 'world', house: { roadAmendment: true } }, players: names(3) }, seeded(seed)); const rng = seeded(seed);
    while (s.phase.startsWith('setup')) { const ships = s.phase === 'setupRoad' && s.turn !== 1 ? R.legalShips(s, s.turn) : []; s = R.apply(s, s.turn, ships.length ? { type: 'placeRoad', at: ships[0], ship: true } : autoAction(s, s.turn, rng), rng).state; }
    const roads = [0, 1, 2].filter(p => Object.values(s.roads).includes(p)); for (const p of roads) { assert.equal(s.phase, 'amend'); assert.equal(s.turn, p); s = act(s, p, { type: 'keepRoads' }); } assert.equal(s.phase, 'roll'); assert.equal(s.turn, 0);
  }
});
test('whole New Worlds with every house rule and fortune cards', () => {
  for (const n of [3, 4]) for (let seed = 1; seed <= 12; seed++) { const s = playOut(n, seed, 'knight', { options: { sea: 'world', fortune: true, house: ALL }, onStep: t => { for (const r of RESOURCES) assert.equal(total(t)[r], 19); t.players.forEach((p, i) => { assert.equal(p.left.ship + Object.values(t.ships).filter(x => x.p === i).length, 15); assert.equal(p.left.road + Object.values(t.roads).filter(x => x === i).length, 15); }); } }); assert.equal(s.phase, 'over'); }
});
test('the start: on the big island where the book says so, and a coastal house may take a ship instead of a road', () => {
  let s = start('shores'); const away = corner(s, 1, 1, 0), coastal = corner(s, 3, 2, 5);
  assert.ok(!R.legalSettlements(s, 0).includes(away)); assert.ok(R.legalSettlements(s, 0).every(v => R.zoneAt(s, v) === s.main));
  s = act(s, 0, { type: 'placeSettlement', at: coastal }); const e = side(s, 3, 2, 4);      // west side of the first tile: water on its left
  assert.ok(R.legalShips(s, 0).includes(e) && R.legalRoads(s, 0).includes(e)); s = act(s, 0, { type: 'placeRoad', at: e, ship: true });
  assert.equal(s.ships[e].p, 0); assert.equal(s.roads[e], undefined); assert.equal(s.players[0].left.ship, 14); assert.equal(s.turn, 1);
  assert.ok(R.legalSettlements(start('islands'), 0).length > R.legalSettlements(start('shores'), 0).length); assert.ok(R.legalSettlements(start('fog'), 0).every(v => geoOf(s) && v >= 0));
  const d = start('desert', 4); for (const v of R.legalSettlements(d, 0)) assert.equal(R.zoneAt(d, v), d.main);
});
test('ships: only on water, only from your own house or ship, never two pieces on one side', () => {
  let s = sea(); const v = corner(s, 3, 2, 5), w = side(s, 3, 2, 4), inland = side(s, 5, 2, 0); town(s, 0, v); rich(s, 0);
  no(s, 0, { type: 'build', what: 'ship', at: inland }, /ship cannot/); s = act(s, 0, { type: 'build', what: 'ship', at: w });
  assert.equal(s.players[0].res.wood, 4); assert.equal(s.players[0].res.sheep, 4); assert.equal(s.players[0].res.brick, 5);
  assert.ok(!R.legalRoads(s, 0).includes(w)); const end = [geoOf(s).edges[w].a, geoOf(s).edges[w].b].find(x => x !== v), on = geoOf(s).vertices[end].edges.filter(e => e !== w);
  assert.ok(on.some(e => R.legalShips(s, 0).includes(e)), 'the line goes on'); assert.ok(!on.some(e => R.legalRoads(s, 0).includes(e)), 'but not as a road');
  assert.ok(!R.legalRoads(s, 0).some(e => !geoOf(s).edges[e].hexes.some(h => isLand(s.hexes[h].terrain))), 'no road over open water');
  const t = structuredClone(s); town(t, 0, end); assert.ok(on.some(e => R.legalRoads(t, 0).includes(e)), 'a house of yours joins them');
  const o = structuredClone(s); town(o, 1, end); assert.ok(!on.some(e => R.legalShips(o, 0).includes(e)), 'somebody else\'s house stops the line');
  const p = structuredClone(s); p.pirate = geoOf(s).edges[on.find(e => R.legalShips(s, 0).includes(e))].hexes.find(h => s.hexes[h].terrain === 'sea'); assert.ok(R.legalShips(p, 0).every(e => !geoOf(p).edges[e].hexes.includes(p.pirate)), 'nothing sails next to the pirate');
});
// a line of ships around the west of the big island, from corner to corner
function line(s, p, from, n) { const g = geoOf(s), out = []; let v = from, last = -1; for (let i = 0; i < n; i++) { const e = g.vertices[v].edges.find(x => x !== last && !s.ships[x] && coast(s, x) && !out.includes(x)); out.push(e); ship(s, p, e); last = e; v = g.edges[e].a === v ? g.edges[e].b : g.edges[e].a; } return { ships: out, end: v }; }
test('moving a ship: the open end only, not this turn\'s, one per turn, not past the pirate', () => {
  let s = sea(); const v = corner(s, 3, 2, 5); town(s, 0, v); const { ships: [a, b, c], end } = line(s, 0, v, 3);
  assert.deepEqual(R.movableShips(s, 0), [c]); assert.deepEqual(R.movableShips(s, 1), []);
  no(s, 0, { type: 'moveShip', from: a, to: R.shipTargets(s, 0, a)[0] }, /open line/);
  const near = structuredClone(s); near.pirate = geoOf(s).edges[c].hexes.find(h => s.hexes[h].terrain === 'sea'); assert.ok(!R.movableShips(near, 0).includes(c));
  const fresh = structuredClone(s); fresh.ships[c].turn = fresh.turnNo; assert.deepEqual(R.movableShips(fresh, 0), []);
  const closed = structuredClone(s); town(closed, 0, end); assert.deepEqual(R.movableShips(closed, 0), [], 'a line between two of your houses stays'); const theirs = structuredClone(s); town(theirs, 1, end); assert.deepEqual(R.movableShips(theirs, 0), [c]);
  const to = R.shipTargets(s, 0, c).find(e => geoOf(s).vertices[v].edges.includes(e)); s = act(s, 0, { type: 'moveShip', from: c, to }); assert.ok(s.ships[to] && !s.ships[c]); assert.equal(s.players[0].left.ship, 12);
  no(s, 0, { type: 'moveShip', from: b, to: c }, /one ship per turn/); s = act(s, 0, { type: 'endTurn' }); assert.equal(s.shipMoved, false);
});
test('longest route: roads and ships join only at your own house', () => {
  const s = sea(), v = corner(s, 3, 2, 5), g = geoOf(s); town(s, 0, v); line(s, 0, v, 3); assert.equal(R.roadLength(s, 0), 3);
  const land = g.vertices[v].edges.find(e => R.legalRoads(s, 0).includes(e)); s.roads[land] = 0; const w = g.edges[land].a === v ? g.edges[land].b : g.edges[land].a, more = g.vertices[w].edges.find(e => e !== land && R.legalRoads(s, 0).includes(e)); s.roads[more] = 0;
  assert.equal(R.roadLength(s, 0), 5); delete s.buildings[v]; assert.equal(R.roadLength(s, 0), 3, 'without the house they do not touch'); town(s, 1, v); assert.equal(R.roadLength(s, 0), 3);
});
test('a 7: the robber or the pirate. The robber stays ashore, the pirate at sea, and he robs ships', () => {
  const s = sea(), v = corner(s, 3, 2, 5), e = side(s, 3, 2, 4); town(s, 1, v); ship(s, 1, e); give(s, 1, { ore: 1 }); s.phase = 'robber';
  assert.ok(R.robberSpots(s).every(h => isLand(s.hexes[h].terrain))); no(s, 0, { type: 'moveRobber', at: hex(s, 3, 1) }); no(s, 0, { type: 'movePirate', at: hex(s, 3, 2) }, /sea/); no(s, 0, { type: 'movePirate', at: s.pirate }, /different/);
  let t = act(s, 0, { type: 'movePirate', at: hex(s, 3, 1) }); assert.equal(t.phase, 'steal'); assert.equal(t.robber, s.robber); assert.deepEqual(R.robberVictims(t, 0), [1]); t = act(t, 0, { type: 'steal', from: 1, card: 0 }); assert.equal(t.players[0].res.ore, 1); assert.equal(t.phase, 'main');
  const u = act(s, 0, { type: 'movePirate', at: hex(s, 1, 4) }); assert.equal(u.phase, 'main', 'nobody there to rob');
  const w = act(s, 0, { type: 'moveRobber', at: hex(s, 3, 2) }); assert.equal(w.phase, 'steal'); assert.deepEqual(R.robberVictims(w, 0), [1]);
});
test('the gold river: 1 card of your choice for a settlement, 2 for a city, everybody at once', () => {
  let s = sea(); const at = hex(s, 1, 2), [a, , c] = geoOf(s).hexes[at].vertices; assert.equal(s.hexes[at].terrain, 'gold'); town(s, 0, a, 'city'); town(s, 2, c); s.phase = 'roll'; s.turn = 1;
  let seed = 0, t; do { t = R.apply(s, 1, { type: 'roll' }, seeded(++seed)).state; } while (t.dice[0] + t.dice[1] !== 5); assert.equal(t.phase, 'gold'); assert.deepEqual(t.gold, { 0: 2, 2: 1 }); assert.deepEqual(mustAct(t), [0, 2]);
  no(t, 1, { type: 'endTurn' }, /gold river/); no(t, 1, { type: 'pickGold', res: { ore: 1 } }, /owes you nothing/); no(t, 0, { type: 'pickGold', res: { ore: 1 } }, /exactly 2/);
  t = act(t, 2, { type: 'pickGold', res: { brick: 1 } }); t = act(t, 0, { type: 'pickGold', res: { ore: 1, wheat: 1 } }); assert.equal(t.phase, 'main'); assert.equal(t.turn, 1); assert.equal(t.players[0].res.ore, 1); assert.equal(t.players[2].res.brick, 1);
  s.robber = at; do { t = R.apply(s, 1, { type: 'roll' }, seeded(++seed)).state; } while (t.dice[0] + t.dice[1] !== 5); assert.equal(t.phase, 'main', 'the robber sits on the gold too');
});
test('the first house on each foreign island is worth 2 VP more, even when others came first', () => {
  let s = sea(); for (const p of [0, 1]) { rich(s, p, 4); s.players[p].isles = [s.main]; } const isle = hex(s, 1, 1), vs = geoOf(s).hexes[isle].vertices; ship(s, 0, geoOf(s).hexes[isle].edges[5]);
  s = act(s, 0, { type: 'build', what: 'settlement', at: vs[0] }); assert.equal(R.publicPoints(s, 0), 3); assert.equal(s.bonus[vs[0]], 2); assert.deepEqual(s.players[0].isles, [s.main, s.zones[isle]]);
  s.ships[geoOf(s).hexes[isle].edges[3]] = { p: 0, turn: 1 }; s = act(s, 0, { type: 'build', what: 'settlement', at: vs[4] }); assert.equal(R.publicPoints(s, 0), 4, 'the second one only counts as itself');
  s.turn = 1; s.ships[geoOf(s).hexes[isle].edges[1]] = { p: 1, turn: 1 }; s = act(s, 1, { type: 'build', what: 'settlement', at: vs[2] }); assert.equal(R.publicPoints(s, 1), 3);
  const home = sea(); rich(home, 0, 1); const v = corner(home, 5, 2, 0); home.players[0].isles = [home.main]; home.roads[geoOf(home).vertices[v].edges[0]] = 0; assert.equal(R.publicPoints(act(home, 0, { type: 'build', what: 'settlement', at: v }), 0), 1);
});
test('fog: reaching a corner of a hidden tile turns it over, land pays one card, and nobody can look ahead', () => {
  for (let seed = 1; seed < 30; seed++) {
    const s = start('fog', 3, 'peasant', seed); Object.assign(s, { phase: 'main', turnNo: 5, rolled: true }); const h = hex(s, 1, 2), g = geoOf(s); assert.equal(s.hexes[h].terrain, 'fog'); rich(s, 0, 2);
    for (const p of [0, 1, 2]) { const v = JSON.stringify(R.viewFor(s, p)); assert.ok(!v.includes('secret') && !v.includes('"tokens":[')); }
    const v = corner(s, 1, 2, 1), out = g.vertices[v].edges.find(e => !g.edges[e].hexes.includes(h) ); town(s, 0, g.edges[out].a === v ? g.edges[out].b : g.edges[out].a); if (!R.legalShips(s, 0).includes(out)) continue;
    const was = s.secret.tiles[h], cards = R.count(s.players[0].res), o = R.apply(s, 0, { type: 'build', what: 'ship', at: out }, seeded(1)), t = o.state; assert.equal(t.hexes[h].terrain, was); assert.ok(o.events.some(e => e.t === 'reveal' && e.hex === h)); assert.equal(t.secret.tiles[h], undefined);
    const spent = 2, got = R.count(t.players[0].res) - cards + spent; if (was === 'sea') { assert.equal(t.hexes[h].number, null); assert.equal(got, 0); } else { assert.ok(t.hexes[h].number); assert.equal(got, was === 'gold' ? 0 : 1); if (was === 'gold') { assert.equal(t.phase, 'gold'); assert.deepEqual(t.gold, { 0: 1 }); assert.equal(act(t, 0, { type: 'pickGold', res: { ore: 1 } }).phase, 'main'); } }
  }
});
test('the road building card pays for two roads, two ships, or one of each', () => {
  let s = sea(); const v = corner(s, 3, 2, 5); town(s, 0, v); s.players[0].dev = [{ type: 'roadBuilding', turn: 1 }]; s = act(s, 0, { type: 'playDev', card: 'roadBuilding' });
  s = act(s, 0, { type: 'build', what: 'ship', at: R.legalShips(s, 0)[0] }); assert.equal(s.phase, 'freeRoads'); s = act(s, 0, { type: 'build', what: 'road', at: R.legalRoads(s, 0)[0] }); assert.equal(s.phase, 'main'); assert.equal(R.count(s.players[0].res), 0);
});
test('whole games on every map: nothing is lost, every piece stands where it may, and somebody wins', () => {
  for (const id of ids) for (const n of [3, 4]) for (const mode of ['peasant', 'knight']) for (let seed = 1; seed <= 3; seed++) {
    const s = playOut(n, seed, mode, { options: { sea: id }, onStep: t => {
      for (const r of RESOURCES) assert.equal(total(t)[r], 19); const g = geoOf(t);
      for (const e in t.ships) { assert.equal(t.roads[e], undefined); assert.ok(g.edges[e].hexes.some(h => t.hexes[h].terrain === 'sea')); } for (const e in t.roads) assert.ok(g.edges[e].hexes.some(h => isLand(t.hexes[h].terrain)));
      for (const v in t.buildings) assert.ok(g.vertices[v].hexes.some(h => isLand(t.hexes[h].terrain))); assert.ok(isLand(t.hexes[t.robber].terrain) && t.hexes[t.pirate].terrain === 'sea');
      t.players.forEach((p, i) => { assert.equal(p.left.ship + Object.values(t.ships).filter(x => x.p === i).length, 15); assert.equal(p.tokens, Object.entries(t.bonus).filter(([v]) => t.buildings[v].p === i).reduce((a, [, k]) => a + k, 0)); });
    } });
    assert.equal(s.phase, 'over', `${id} ${n} ${seed}`); assert.ok(R.totalPoints(s, s.winner) >= SCENARIOS[id].points);
  }
});
test('somebody who wandered off is covered in every phase of the sea game', () => {
  for (const id of ids) { let s = start(id, 4, 'knight', 3); const rng = seeded(4); for (let i = 0; i < 300 && s.phase !== 'over'; i++) { const p = mustAct(s)[0]; s = R.apply(s, p, autoAction(s, p, rng), rng).state; } assert.ok(s.turnNo > 20, id); }
});
