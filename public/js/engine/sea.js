// A Sailor's Tale: laying out the maps, and the questions about ships. Nothing here is used by the other games.
// What it adds to the state (see rules.js):
//   ships: side -> { p, turn }, turn being when it was put there      pirate: hex, always sea
//   zones: hex -> number of the island it belongs to, or null        bonus: corner -> VP tokens under that settlement
//   gold: player -> cards still to choose, resume: the phase to go back to after that
//   secret: { hex -> terrain } and tokens: what the hidden tiles are  portStack: harbours still to place (New World)

import { SCENARIOS } from './scenarios.js';
import { geoFor, geoOf, otherEnd } from './geometry.js';
import { shuffle, legalRoads } from './rules.js';

const LETTER = { w: 'wood', b: 'brick', s: 'sheep', h: 'wheat', o: 'ore', g: 'gold', d: 'desert', '.': 'sea', '?': 'fog' };
const SIDES = ['NE', 'E', 'SE', 'SW', 'W', 'NW'];
export const isLand = t => t !== 'sea' && t !== 'fog';
const red = n => n === 6 || n === 8;

// Numbers the islands: tiles that touch belong together. wall: the desert belongs to none and keeps its two sides apart.
export function islands(geo, hexes, wall) {
  const zone = hexes.map(() => null), part = i => !!hexes[i] && isLand(hexes[i].terrain) && !(wall && hexes[i].terrain === 'desert');      // the border may not be there yet
  let n = 0;
  hexes.forEach((_, i) => {
    if (!part(i) || zone[i] !== null) return;
    const todo = [i]; zone[i] = n;
    while (todo.length) for (const a of geo.hexes[todo.pop()].adj) if (part(a) && zone[a] === null) { zone[a] = n; todo.push(a); }
    n++;
  });
  return zone;
}
const redsApart = (geo, hexes) => !hexes.some((h, i) => red(h.number) && geo.hexes[i].adj.some(a => red(hexes[a]?.number)));
// Keep trying until the result is good enough; give up on the least important wish first.
function until(wishes, make) {
  for (let skip = 0; ; skip++) for (let i = 0; i < 1500; i++) { const x = make(); if (wishes.slice(0, Math.max(1, wishes.length - skip)).every(f => f(x))) return x; }
}

export function seaBoard(id, mode, players, rng) {
  const sc = SCENARIOS[id], map = sc.world ? openWorld(sc, rng) : printed(sc, sc[players], mode === 'knight', rng), { geo, hexes } = map;
  const all = [...hexes.keys()], border = geo.hexes.flatMap((h, i) => (h.frame ? [i] : [])), at = sc[players]?.robber || sc.robber;
  const robbers = all.filter(i => (at === 'desert' ? hexes[i].terrain === 'desert' : hexes[i].number === +at));
  while (hexes.length < geo.hexes.length) hexes.push({ terrain: 'sea', number: null });
  const [row, half] = sc[players]?.pirate || [];
  return {
    map: map.name, hexes, ports: map.ports, robber: shuffle(robbers, rng)[0],
    pirate: sc.world ? shuffle(border, rng)[0] : border.find(i => geo.hexes[i].row === row && geo.hexes[i].half === half),
    zones: islands(geo, hexes, sc.wall), main: sc.start ? map.main : null,
    ...(map.secret && { secret: map.secret }), ...(map.portStack && { portStack: map.portStack }),
  };
}
function printed(sc, m, mix, rng) {
  const cells = m.rows.flatMap(r => r.split(' ')), name = `sea${cells.length}`, geo = geoFor(name), first = []; m.rows.reduce((n, r, i) => { first[i] = n; return n + r.split(' ').length; }, 0);
  const read = c => ({ terrain: LETTER[c[0]], number: parseInt(c.slice(1)) || null }), star = cells.map(c => c.endsWith('*'));
  let hexes = cells.map(read);
  const spots = m.ports.map(t => { const [, r, c, side, type] = t.match(/(\d),(\d) (\w+) (\w+)/), hex = first[r - 1] + (c - 1); return { hex, edge: geo.hexes[hex].edges[SIDES.indexOf(side)], type }; });
  const isle = islands(geo, hexes), of = i => cells.flatMap((_, k) => (isle[k] === i ? [k] : [])), main = cells.findIndex((_, i) => !star[i] && isLand(hexes[i].terrain) && hexes[i].terrain !== 'desert');
  if (mix) {
    // The book's own ways to vary a map. The land keeps its shape, except in the red zone across the water, which is mixed with its sea.
    const land = i => isLand(hexes[i].terrain) && !(sc.wall && hexes[i].terrain === 'desert'), stars = cells.map((_, i) => i).filter(i => star[i]);
    const groups = sc.start ? [cells.map((_, i) => i).filter(i => !star[i] && land(i)), stars.filter(land), stars.filter(i => !sc.wall || !joins(geo, i, hexes))] : [...new Set(isle)].filter(i => i !== null).map(of);
    const start = hexes, dull = n => t => !t.some(h => ['wood', 'sheep'].includes(h.terrain) && n.includes(h.number));
    hexes = until([t => sc.redsMayTouch || redsApart(geo, t), t => !sc.wall || !t.some(h => h.terrain === 'gold' && red(h.number)), ...(sc.start || sc.redsMayTouch ? [] : [dull([2, 12]), dull([2, 3, 11, 12])])], () => {
      const t = start.map(h => ({ ...h }));
      for (const g of groups) {
        const ground = shuffle(g.map(i => t[i].terrain), rng), tokens = shuffle(g.flatMap(i => t[i].number || []), rng);
        g.forEach((i, k) => { t[i] = { terrain: ground[k], number: isLand(ground[k]) && ground[k] !== 'desert' ? tokens.pop() : null }; });
      }
      return t;
    });
    for (const i of new Set(spots.map(p => isle[p.hex]))) { const mine = spots.filter(p => isle[p.hex] === i), types = shuffle(mine.map(p => p.type), rng); mine.forEach((p, k) => { p.type = types[k]; }); }
  }
  let secret = null;
  if (m.hidden) { const deck = shuffle(m.hidden.split(' '), rng); secret = { tiles: {}, tokens: shuffle(m.tokens, rng) }; cells.forEach((c, i) => { if (c === '?') secret.tiles[i] = LETTER[deck.pop()]; }); }
  const zones = islands(geo, hexes, sc.wall);
  return { name, geo, hexes, ports: spots.map(({ edge, type }) => ({ edge, type })), secret, main: zones[main] };
}
// the strip behind the desert touches it; the small islands across the water do not
const joins = (geo, i, hexes) => isLand(hexes[i].terrain) && geo.hexes[i].adj.some(a => hexes[a]?.terrain === 'desert');
// The open world. The book: draw everything at random, and move things around if the islands do not please you.
// What has to please here: a proper home island, something to discover, and not too many crumbs.
function openWorld(sc, rng) {
  const w = sc.world, geo = geoFor('sea42'), bag = Object.entries(w.tiles).flatMap(([t, n]) => Array(n).fill(LETTER[t]));
  const land = until([t => { const z = islands(geo, t).filter(i => i !== null), size = [...new Set(z)].map(i => z.filter(k => k === i).length).sort((a, b) => b - a); return size[0] >= w.home[0] && size[0] <= w.home[1] && size.length >= w.isles[0] && size.length <= w.isles[1] && size.filter(n => n === 1).length <= w.crumbs; }], () => shuffle(bag, rng).map(terrain => ({ terrain, number: null })));
  const hexes = until([t => redsApart(geo, t)], () => { const tokens = shuffle(w.tokens, rng); return land.map(h => ({ terrain: h.terrain, number: h.terrain === 'sea' ? null : tokens.pop() })); });
  return { name: 'sea42', geo, hexes, ports: [], portStack: shuffle(w.ports, rng) };
}

/* ---------- questions (safe to ask of a view too) ---------- */

const landAt = (s, h) => isLand(s.hexes[h].terrain);
export const onLand = (s, e) => geoOf(s).edges[e].hexes.some(h => landAt(s, h));
const atSea = (s, e) => geoOf(s).edges[e].hexes.some(h => s.hexes[h].terrain === 'sea');
export const coast = (s, e) => onLand(s, e) && atSea(s, e);
export const zoneAt = (s, v) => geoOf(s).vertices[v].hexes.map(h => s.zones[h]).find(z => z !== null) ?? null;
// Where a settlement can stand at all. At the start some maps keep everybody on the big island.
export const seaCorner = (s, v, setup) => geoOf(s).vertices[v].hexes.some(h => landAt(s, h)) && (!setup || s.main === null || zoneAt(s, v) === s.main);
const pirateAt = (s, e) => geoOf(s).edges[e].hexes.includes(s.pirate);
const sails = (s, e, p) => s.ships[e]?.p === p;

export function legalShips(s, p) {
  const geo = geoOf(s), free = e => s.ships[e] === undefined && s.roads[e] === undefined && atSea(s, e) && !pirateAt(s, e);
  if (s.players[p].left.ship < 1) return [];
  if (s.phase === 'setupRoad') return geo.vertices[s.setupVertex].edges.filter(free);
  // from your own building, or on from your own ship if nobody else has built there
  const reaches = v => (s.buildings[v] ? s.buildings[v].p === p : geo.vertices[v].edges.some(e => sails(s, e, p)));
  return geo.edges.map((_, i) => i).filter(e => free(e) && (reaches(geo.edges[e].a) || reaches(geo.edges[e].b)));
}
const without = (s, e) => { const { [e]: _, ...ships } = s.ships; return { ...s, ships, players: s.players.map(pl => ({ ...pl, left: { ...pl.left, ship: 1 } })) }; };
export const shipTargets = (s, p, from) => (sails(s, from, p) ? legalShips(without(s, from), p).filter(e => e !== from) : []);
// The last ship of a line that leads nowhere yet may be moved, once per turn, but not one built this turn, and not past the pirate.
const loose = (s, p, e) => { const geo = geoOf(s); return [geo.edges[e].a, geo.edges[e].b].some(v => s.buildings[v]?.p !== p && !geo.vertices[v].edges.some(x => x !== e && sails(s, x, p))); };
export function movableShips(s, p) {
  if (!s.ships || s.phase !== 'main' || s.turn !== p || s.shipMoved) return [];
  return Object.keys(s.ships).map(Number).filter(e => sails(s, e, p) && s.ships[e].turn < s.turnNo && !pirateAt(s, e) && loose(s, p, e) && shipTargets(s, p, e).length);
}
export const shipOwnersAt = (s, hex) => [...new Set(geoOf(s).hexes[hex].edges.map(e => s.ships[e]?.p).filter(p => p !== undefined))];
// Any other sea hex, except where somebody has a ship who paid to be spared (house rule "extortion").
export const pirateSpots = s => s.hexes.flatMap((h, i) => (h.terrain === 'sea' && i !== s.pirate && !shipOwnersAt(s, i).some(p => s.spared.includes(p)) ? [i] : []));
// New World: a harbour goes on any stretch of coast, one per corner. And, as on all the printed maps, one per hex of sea, as long
// as there is a choice.
export const portSpots = s => { const free = openCoast(s), busy = s.ports.map(({ edge }) => seaBy(s, edge)), own = free.filter(e => !busy.includes(seaBy(s, e))); return own.length ? own : free; };
const seaBy = (s, e) => geoOf(s).edges[e].hexes.find(h => s.hexes[h].terrain === 'sea');
const openCoast = s => { const geo = geoOf(s), used = new Set(s.ports.flatMap(({ edge }) => [geo.edges[edge].a, geo.edges[edge].b])); return geo.edges.map((_, i) => i).filter(e => coast(s, e) && !used.has(geo.edges[e].a) && !used.has(geo.edges[e].b)); };
export const canExtend = (s, p) => legalRoads(s, p).length > 0 || (!!s.ships && legalShips(s, p).length > 0);
export const hiddenNear = (s, e) => { const geo = geoOf(s); return [...new Set([geo.edges[e].a, geo.edges[e].b].flatMap(v => geo.vertices[v].hexes))].filter(h => s.hexes[h].terrain === 'fog'); };
export { otherEnd };
