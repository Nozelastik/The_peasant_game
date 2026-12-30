import { RESOURCES, COSTS, COLOURS } from '../public/js/engine/config.js';
import { GEO, geoOf } from '../public/js/engine/geometry.js';
import * as R from '../public/js/engine/rules.js';
import { autoAction, mustAct, cornerValue } from '../public/js/engine/auto.js';

export function seeded(seed) {           // mulberry32: repeatable dice for tests
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const names = n => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, colour: COLOURS[i] }));
// Rule tests run on one known island, with players placing their own pieces. Pass a mode for the real thing.
const LAND = ['wood5', 'sheep2', 'wheat6', 'brick3', 'wood8', 'ore10', 'sheep9', 'wood12', 'wheat11', 'brick4', 'desert', 'ore8', 'sheep10', 'wheat9', 'wood4', 'ore5', 'sheep6', 'wheat3', 'brick11'];
export function newGame(n = 3, seed = 1, mode, options) {
  const s = R.createGame({ mode: mode || 'knight', options, players: names(n) }, seeded(seed));
  if (!mode) { s.hexes = LAND.map(x => ({ terrain: x.replace(/\d/g, ''), number: parseInt(x.replace(/\D/g, '')) || null })); s.robber = 10; }
  return s;
}
export const total = s => Object.fromEntries(RESOURCES.map(r => [r, s.bank[r] + s.players.reduce((t, p) => t + p.res[r], 0)]));
export const give = (s, p, res) => { for (const r in res) { s.players[p].res[r] += res[r]; s.bank[r] -= res[r]; } };
export function skipSetup(s, rng = seeded(9)) { while (s.phase.startsWith('setup')) s = R.apply(s, s.turn, autoAction(s, s.turn, rng), rng).state; return s; }
export function mainPhase(n = 3, seed = 1, options) { const s = skipSetup(newGame(n, seed, undefined, options)); s.phase = 'main'; s.rolled = true; s.turnNo = 5; for (const p of s.players) give(s, s.players.indexOf(p), Object.fromEntries(RESOURCES.map(r => [r, -p.res[r]]))); return s; }

// Expansion: when a player bothers to defend. 'normal' keeps up with the others, 'idle' never lifts a finger, 'warlord' lives for medals, 'brawler' picks fights.
function knightAction(s, p, me, rng, style) {
  if (style === 'idle') return null;
  const away = R.rulesOf(s).raid.steps - s.raid.at, force = R.raidStrength(s), each = s.players.map((_, i) => R.defence(s, i)), total = each.reduce((a, b) => a + b, 0), mine = each[p];
  const towns = s.players.map((_, i) => i).filter(i => R.fallSpots(s, i).length), least = towns.includes(p) && mine <= Math.min(...towns.map(i => each[i])), rivals = Math.max(...each.filter((_, i) => i !== p));
  const strength = R.knightsOf(s, p).reduce((n, v) => n + s.knights[v].level, 0), share = Math.ceil(force / s.players.length), war = style === 'warlord', brawl = style === 'brawler';
  const asleep = R.sleepers(s, p).sort((a, b) => s.knights[b].level - s.knights[a].level), all = R.legalKnights(s, p), sett = R.legalSettlements(s, p), good = all.filter(v => !sett.includes(v)), spots = good.length ? good : all, pay = c => R.canPay(me.res, COSTS[c]);
  if (brawl && asleep.length && pay('wake') && rng() < 0.5) return { type: 'wake', at: asleep[0] };
  if (asleep.length && pay('wake') && away <= (war ? 5 : 3) && (war || (least && total < force + 1) || total < force || (mine + s.knights[asleep[0]].level > rivals && total >= force - 2))) return { type: 'wake', at: asleep[0] };
  if (spots.length && pay('knight') && strength < (war || brawl ? 6 : share + (away <= 3 && total < force ? 1 : 0))) return { type: 'build', what: 'knight', at: spots[Math.floor(rng() * spots.length)] };
  const hunt = R.chasers(s, p); if (hunt.length && away > 3) return { type: 'chase', at: hunt[0] };
  // far from a landing, idle knights go looking for trouble: push someone away, cut a road, or make room for a house
  if (away > (brawl ? 1 : 3)) for (const from of R.knightsOf(s, p)) {
    const to = R.knightMoves(s, p, from), push = to.filter(v => s.knights[v]); if (!to.length) continue;
    if (push.length && rng() < (brawl ? 1 : 0.5)) return { type: 'moveKnight', from, to: push[0] };
    const cut = to.find(v => !s.knights[v] && s.players.some((_, i) => i !== p && geoOf(s).vertices[v].edges.filter(e => s.roads[e] === i).length === 2)); if (cut !== undefined && rng() < 0.5) return { type: 'moveKnight', from, to: cut };
    if (rng() < (brawl ? 0.4 : 0.05)) return { type: 'moveKnight', from, to: to[Math.floor(rng() * to.length)] };
  }
  return null;
}
// A Sailor's Tale: heads for the best free corner it can reach, by road or by ship.
const fits = (s, v) => R.zoneAt(s, v) !== null && !s.buildings[v] && geoOf(s).vertices[v].adj.every(a => !s.buildings[a]);
function route(s, p) {
  const geo = geoOf(s), me = s.players[p], bonus = R.rulesOf(s).sea.bonus, steps = [...R.legalRoads(s, p).map(at => ({ what: 'road', at })), ...R.legalShips(s, p).map(at => ({ what: 'ship', at }))];
  const far = new Map(), worth = v => (fits(s, v) ? cornerValue(s, v) + (me.isles.includes(R.zoneAt(s, v)) ? 0 : bonus * 4) : geo.vertices[v].hexes.some(h => s.hexes[h].terrain === 'fog') ? 8 : 0);
  let best = null;
  for (const st of steps) {
    const { a, b } = geo.edges[st.at], mine = v => geo.vertices[v].edges.some(e => (st.what === 'road' ? s.roads[e] === p : s.ships[e]?.p === p)) || s.buildings[v]?.p === p;
    for (const from of [a, b].filter(v => !mine(v))) {
      const seen = new Map([[from, 0]]), todo = [from];
      while (todo.length) {
        const v = todo.shift(), d = seen.get(v), w = worth(v); if (w) { const score = w - 3.2 * d; if (!best || score > best.score) best = { ...st, score, goal: v, d: d + 1 }; }
        if (d < 6) for (const e of geo.vertices[v].edges) { const n = geo.edges[e].a === v ? geo.edges[e].b : geo.edges[e].a, sea = geo.edges[e].hexes.some(h => s.hexes[h].terrain === 'sea'), land = geo.edges[e].hexes.some(h => !['sea', 'fog'].includes(s.hexes[h].terrain)); if (!seen.has(n) && s.roads[e] === undefined && !s.ships[e] && (st.what === 'road' ? land : sea)) { seen.set(n, d + 1); todo.push(n); } }
      }
    }
  }
  return best;
}
// A greedy but legal player, used to run whole games from start to finish.
export function botAction(s, p, rng, style = 'normal') {
  const me = s.players[p];
  if (s.extort?.to === p) return { type: 'answerExtort', pay: me.res[s.extort.want] > 0 && rng() < 0.6 };
  if (s.phase === 'robber' && rng() < 0.4) { const t = R.extortTargets(s); if (t.length) return { type: 'extort', to: t[Math.floor(rng() * t.length)], want: RESOURCES[Math.floor(rng() * 5)] }; }
  if (s.phase === 'choice') return { type: 'choice', yes: rng() < 0.7 };
  if (s.phase === 'steal') { const from = R.robberVictims(s, p)[0]; return { type: 'steal', from, card: Math.floor(rng() * R.handSize(s.players[from])) }; }
  if (s.phase === 'amend' && rng() < 0.3) { const from = +Object.keys(s.roads).find(e => s.roads[e] === p), to = R.amendSpots(s, p, from); if (to.length) return { type: 'amendRoad', from, to: to[Math.floor(rng() * to.length)] }; }
  if (s.phase === 'main' || s.phase === 'roll') {
    const kept = me.kept.find(k => k.card !== 'affair' && !R.whyNotKept(s, p, k)); if (kept) return { type: 'useKept', card: kept.card };
    const card = me.dev.find(d => R.canPlayDev(s, d) && (d.type !== 'roadBuilding' || R.legalRoads(s, p).length) && (d.type !== 'knight' || !R.hasRaid(s) || R.legalKnights(s, p).length));
    if (card) {
      const a = { type: 'playDev', card: card.type };
      if (card.type === 'monopoly') a.res = RESOURCES[Math.floor(rng() * 5)];
      if (card.type === 'yearOfPlenty') { let n = Math.min(2, R.count(s.bank)); a.res = {}; for (const r of ['ore', 'wheat', 'brick', 'wood', 'sheep']) while (n && s.bank[r] > (a.res[r] || 0) && (a.res[r] || 0) < 1) { a.res[r] = (a.res[r] || 0) + 1; n--; } if (n) return autoAction(s, p, rng); }
      return a;
    }
  }
  if (s.ships) {
    if (s.phase === 'setupRoad') { const ships = R.legalShips(s, p); if (ships.length && rng() < 0.5) return { type: 'placeRoad', at: ships[Math.floor(rng() * ships.length)], ship: true }; }
    if (s.phase === 'robber' && rng() < 0.5) { const at = R.pirateSpots(s), hit = at.filter(h => geoOf(s).hexes[h].edges.some(e => s.ships[e] && s.ships[e].p !== p)), l = hit.length ? hit : at; return { type: 'movePirate', at: l[Math.floor(rng() * l.length)] }; }
    if (s.phase === 'freeRoads') { const go = route(s, p); if (go) return { type: 'build', what: go.what, at: go.at }; const e = R.legalRoads(s, p), f = R.legalShips(s, p); return e.length ? { type: 'build', what: 'road', at: e[0] } : { type: 'build', what: 'ship', at: f[0] }; }
  }
  if (s.phase === 'freeRoads') { const e = R.legalRoads(s, p); return { type: 'build', what: 'road', at: e[Math.floor(rng() * e.length)] }; }
  if (s.phase !== 'main') return autoAction(s, p, rng);
  const guard = R.hasRaid(s) && knightAction(s, p, me, rng, style); if (guard) return guard;
  if (s.ships && rng() < 0.15) { const m = R.movableShips(s, p); if (m.length) { const from = m[Math.floor(rng() * m.length)], to = R.shipTargets(s, p, from); return { type: 'moveShip', from, to: to[Math.floor(rng() * to.length)] }; } }
  const best = l => l.sort((a, b) => cornerValue(s, b) - cornerValue(s, a))[0];
  const cities = R.legalCities(s, p), sett = R.legalSettlements(s, p), roads = R.legalRoads(s, p);
  if (cities.length && R.canPay(me.res, COSTS.city)) return { type: 'build', what: 'city', at: best(cities) };
  if (sett.length && R.canPay(me.res, COSTS.settlement)) return { type: 'build', what: 'settlement', at: best(sett) };
  const go = s.ships && !sett.length && me.left.settlement > 0 && route(s, p);
  if (go && R.canPay(me.res, COSTS[go.what])) return { type: 'build', what: go.what, at: go.at };
  if (!s.ships && !sett.length && roads.length && R.canPay(me.res, COSTS.road)) return { type: 'build', what: 'road', at: roads[Math.floor(rng() * roads.length)] };
  if (s.deck.length && R.canPay(me.res, COSTS.dev) && (rng() < 0.5 || !sett.length)) return { type: 'buyDev' };
  const goal = go && (go.d < 5 || !cities.length) ? COSTS[go.what] : cities.length ? COSTS.city : sett.length ? COSTS.settlement : s.deck.length ? COSTS.dev : COSTS.road;
  const lack = RESOURCES.find(r => (goal[r] || 0) > me.res[r] && s.bank[r] > 0);
  const spare = lack && RESOURCES.find(r => r !== lack && me.res[r] - (goal[r] || 0) >= R.tradeRate(s, p, r));
  if (spare) return { type: 'bankTrade', give: spare, get: lack };
  return { type: 'endTurn' };
}
export function playOut(n, seed, mode, { onStep, maxTurns = 1000, options, styles = [] } = {}) {
  const rng = seeded(seed);
  let s = R.createGame({ mode, options, players: names(n) }, rng);
  while (s.phase !== 'over' && s.turnNo < maxTurns) {
    const spy = rng() < 0.3 ? s.players.findIndex((_, i) => R.canBlackmail(s, i)) : -1;
    if (spy >= 0) { const o = R.apply(s, spy, { type: 'blackmail', card: 0 }, rng); s = o.state; onStep?.(s, o.events); continue; }
    const p = s.extort ? s.extort.to : mustAct(s)[0];
    const out = R.apply(s, p, botAction(s, p, rng, styles[p]), rng);
    s = out.state; onStep?.(s, out.events);
  }
  return s;
}
export { RESOURCES, COSTS, GEO, geoOf, R, mustAct, autoAction };
