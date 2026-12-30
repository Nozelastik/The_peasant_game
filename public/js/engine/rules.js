// The rules of The Peasant Game. Pure logic: no DOM, no network, no artwork.
// The same file runs in the browser (local game) and on the server (online).
//
//   state = createGame({ mode, options: { raid, fortune, sea }, players: [{ name, colour }] }, rng)
//   { state, events } = apply(state, playerIndex, action, rng)   throws RuleError
//   viewFor(state, playerIndex)   what that player is allowed to see

import { RESOURCES, COSTS, MODES, minFor, maxFor, modeFor, rulesFor, cleanOptions } from './config.js';
import { FORTUNE, CHOICES } from './fortune.js';
import { geoFor, geoOf, otherEnd } from './geometry.js';
import { seaBoard, seaCorner, onLand, isLand, zoneAt, legalShips, movableShips, shipTargets, pirateSpots, shipOwnersAt, portSpots, canExtend, hiddenNear } from './sea.js';
export { legalShips, movableShips, shipTargets, pirateSpots, portSpots, canExtend, zoneAt };
export { coast as coastal } from './sea.js';

export class RuleError extends Error {}
const must = (ok, msg) => { if (!ok) throw new RuleError(msg); };
const zero = () => Object.fromEntries(RESOURCES.map(r => [r, 0]));
export const count = res => RESOURCES.reduce((s, r) => s + (res[r] || 0), 0);
export const canPay = (res, cost) => RESOURCES.every(r => (res[r] || 0) >= (cost[r] || 0));
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export function secureRandom() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}
const pick = (n, rng) => Math.floor(rng() * n);
export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1, rng); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- setup ---------- */

export function makeBoard(mode, rng, big = false) {
  const m = rulesFor(mode, undefined, big), geo = geoFor(big ? 'big' : 'base');
  for (let tries = 0; ; tries++) {
    const terrain = m.shuffleBoard ? shuffle(m.terrain, rng) : m.terrain;
    const numbers = m.shuffleBoard ? shuffle(m.numbers, rng) : m.numbers;
    let n = 0;
    const hexes = terrain.map(t => ({ terrain: t, number: t === 'desert' ? null : numbers[n++] }));
    const hot = i => hexes[i].number === 6 || hexes[i].number === 8;
    const clash = hexes.some((h, i) => hot(i) && geo.hexes[i].adj.some(hot));
    if (m.shuffleBoard && clash && tries < 2000) continue;   // no two red numbers side by side
    const types = m.shuffleBoard ? shuffle(m.ports, rng) : m.ports;
    return { hexes, ports: m.portSpots.map(([h, side], i) => ({ edge: geo.hexes[h].edges[side], type: types[i] })) };
  }
}

// flock: names given to sheep by past winners, see nameSheep in the screens.
export function createGame({ mode = 'peasant', options, players, flock = [] }, rng = secureRandom) {
  must(own(MODES, mode), 'Unknown game mode.');
  options = cleanOptions(options);
  must(players.length >= minFor(options) && players.length <= maxFor(options), `This game is for ${minFor(options)} to ${maxFor(options)} players.`);
  mode = modeFor(mode, options);
  const large = players.length > 4, m = rulesFor(mode, options, large), big = large ? 1 : 0;
  const sea = options.sea && seaBoard(options.sea, mode, players.length, rng), { hexes, ports } = sea || makeBoard(mode, rng, large);
  const deck = shuffle(Object.entries(m.deck[big]).flatMap(([t, n]) => Array(n).fill(t)), rng);
  const s = {
    v: 4, mode, options, ...(large && { map: 'big', pair: null }), seq: 0, hexes, ports, deck, fortune: fortuneDeck(rng), fortuneUsed: [],
    robber: hexes.findIndex(h => h.terrain === 'desert'),
    bank: Object.fromEntries(RESOURCES.map(r => [r, m.bankPerResource[big]])),
    players: players.map(p => ({ name: p.name, colour: p.colour, res: zero(), dev: [], played: [], kept: [], left: { ...m.limits } })),
    buildings: {}, roads: {},
    phase: 'setupSettlement', setupStep: 0, setupVertex: null,
    turn: 0, turnNo: 0, dice: null, rolled: false, devPlayed: false, freeRoads: 0,
    doubles: 0, friendlyUsed: false,          // house rules on dice
    extort: null, asked: [], spared: [],      // house rule: extortion, reset at every robber move
    mover: null,                              // who last moved the robber, for blackmail
    todo: [], picks: 0, why: null,            // steps of a fortune card still to do
    droughts: [],                             // things that do not produce: { res, card, rolls } or { res, card, until: turn number }
    flock: flock.slice(-m.bankPerResource[big]), sheepAt: Array(m.bankPerResource[big]).fill(-1),   // -1 = in the bank
    discards: {}, afterDiscard: 'robber', offers: [], nextOffer: 1,
    longestRoad: { p: null, len: 0 }, largestArmy: { p: null, n: 0 },
    winner: null, log: [],
    // The expansion. knights: corner -> { p, level, awake, since, trained }. raid.at: how far the fleet has come.
    // flee: a knight who was pushed off his corner and whose owner must find him another, { p, at, knight }.
    ...(m.raid && { knights: {}, raid: { at: 0, landings: 0 }, ship: false, fallen: {}, flee: null }),
  };
  if (m.raid) for (const pl of s.players) pl.medals = 0;
  // A Sailor's Tale: see sea.js. isles: the islands each player has a house on, tokens: the VP he was given for them.
  if (sea) {
    Object.assign(s, sea, { ships: {}, bonus: {}, gold: {}, resume: null, thief: 'robber', shipMoved: false });
    for (const pl of s.players) Object.assign(pl, { isles: [], tokens: 0 });
    if (s.portStack) s.phase = 'setupPort';
  }
  if (m.start) layOut(s, m.start, rng);
  return s;
}
// Beginner setup: colours are drawn at random, and each colour has its fixed place on the map.
function layOut(s, start, rng) {
  const geo = geoOf(s), n = s.players.length, colours = shuffle(Object.keys(start).slice(0, n > 4 ? 6 : Math.max(3, n)), rng);
  const place = spot => {                                     // the base map says 'left' or 'up', the big one names hex and side
    if (spot.length === 4) return [geo.hexes[spot[0]].vertices[spot[1]], geo.hexes[spot[2]].edges[spot[3]]];
    const [h, road] = spot, v = geo.hexes[h].vertices[0];
    return [v, road === 'left' ? geo.hexes[h].edges[5] : geo.vertices[v].edges.find(e => !geo.hexes[h].edges.includes(e))];
  };
  // Five players: the houses of the missing colour stay on the board, empty, so that nobody gets extra room. Their owner is -1.
  if (n === 5) { s.idle = colours[5]; for (const spot of start[s.idle]) s.buildings[place(spot)[0]] = { p: -1, type: 'settlement' }; }
  s.players.forEach((pl, p) => {
    pl.colour = colours[p];
    start[pl.colour].forEach((spot, k) => {
      const [v, e] = place(spot);
      const type = k === rulesOf(s).startCity?.[pl.colour] ? 'city' : 'settlement';
      s.buildings[v] = { p, type }; pl.left[type]--;
      s.roads[e] = p; pl.left.road--;
      if (k === 0) for (const x of geoOf(s).vertices[v].hexes) if (s.hexes[x].terrain !== 'desert') gain(s, pl, { [s.hexes[x].terrain]: 1 });
    });
  });
  herd(s, rng);
  startTurn(s, pick(s.players.length, rng), () => {});
}
const fortuneDeck = rng => shuffle(Object.entries(FORTUNE).flatMap(([k, c]) => Array(c.copies).fill(k)), rng);
export function setupOrder(n) {
  const up = [...Array(n).keys()];
  return [...up, ...up.slice().reverse()];
}

/* ---------- questions about the board (safe to ask of a view too) ---------- */

export const rulesOf = s => rulesFor(s.mode, s.options, s.players.length > 4);
const house = (s, rule) => rulesOf(s).house[rule];
// Free corner (a knight takes up room too), nobody next door. House rule "suburbs": your own city does not count as a
// neighbour, unless it already touches another of your cities.
const lonelyCity = (s, v, p) => s.buildings[v].type === 'city' && s.buildings[v].p === p && !geoOf(s).vertices[v].adj.some(a => s.buildings[a]?.p === p && s.buildings[a].type === 'city');
const openVertex = (s, v, p) => !s.buildings[v] && !s.knights?.[v] && (!s.ships || seaCorner(s, v, s.phase === 'setupSettlement')) && geoOf(s).vertices[v].adj.every(a => {
  const b = s.buildings[a];
  return !b || (house(s, 'suburbs') && lonelyCity(s, a, p));
});
export const twoIsTwelve = s => house(s, 'twelveIsTwo') && s.players.length === 4;
const pays = (s, number, total) => number === total || (twoIsTwelve(s) && [2, 12].includes(number) && [2, 12].includes(total));

export function legalSettlements(s, p) {
  const setup = s.phase === 'setupSettlement';
  if (!setup && s.players[p].left.settlement < 1) return [];
  return geoOf(s).vertices.map((_, i) => i).filter(v =>
    openVertex(s, v, p) && (setup || geoOf(s).vertices[v].edges.some(e => s.roads[e] === p || s.ships?.[e]?.p === p)));
}
export function legalRoads(s, p) {
  if (s.players[p].left.road < 1) return [];
  const free = e => s.roads[e] === undefined && (!s.ships || (s.ships[e] === undefined && onLand(s, e)));
  if (s.phase === 'setupRoad') return geoOf(s).vertices[s.setupVertex].edges.filter(free);
  // A road may leave a corner if your building is there, or if one of your roads
  // reaches it and no opponent's building or knight is sitting on it.
  const reaches = v => {
    const b = s.buildings[v];
    if (b) return b.p === p;
    if (blockedByKnight(s, v, p)) return false;
    return geoOf(s).vertices[v].edges.some(e => s.roads[e] === p);
  };
  return geoOf(s).edges.map((_, i) => i).filter(e => free(e) && (reaches(geoOf(s).edges[e].a) || reaches(geoOf(s).edges[e].b)));
}
// House rule "road amendment": where road `from` could go instead.
export function amendSpots(s, p, from) {
  if (s.roads[from] !== p) return [];
  const { [from]: _, ...roads } = s.roads;
  return legalRoads({ ...s, roads }, p).filter(e => e !== from);
}
// Where the robber may be sent: anywhere new, except the land of players who paid to be spared,
// and not the desert once you have tried to extort someone.
export function robberSpots(s, spared = s.spared, extorting = s.asked.length > 0) {
  return geoOf(s).hexes.map((_, i) => i).filter(i => i !== s.robber && (!s.ships || isLand(s.hexes[i].terrain)) && !(extorting && s.hexes[i].terrain === 'desert') && !geoOf(s).hexes[i].vertices.some(v => spared.includes(s.buildings[v]?.p)));
}
// Whom the active player may still extort during this robber move.
export function extortTargets(s) {
  if (s.phase !== 'robber' || !house(s, 'extortion') || s.extort) return [];
  return s.players.map((_, i) => i).filter(i => i !== s.turn && !s.asked.includes(i) && handSize(s.players[i]) > 0 && robberSpots(s, [...s.spared, i], true).length);
}
// House rules on the fortune cards: whom you can blackmail now, and what the plague can take.
const holds = (pl, card) => !!pl.kept?.some(k => k.card === card);
export const canBlackmail = (s, p) => holds(s.players[p], 'affair') && s.mover !== null && !s.discards[s.mover] && s.mover !== p && s.phase !== 'over' && handSize(s.players[s.mover]) > 0;
// A kept card (`k` = one entry of player.kept): why it cannot be used now, or null if it can.
export const turnsLeft = (s, k) => Math.max(0, Math.ceil((k.ready - s.turnNo) / s.players.length));
export function whyNotKept(s, p, k) {
  if (k.card === 'affair') return canBlackmail(s, p) ? null : 'Play it right after somebody else has moved the robber, before the next player rolls.';
  const me = s.players[p], wait = turnsLeft(s, k);
  if (wait) return wait === 1 ? 'They land on your next turn.' : `Still at sea. Back in ${wait} of your turns.`;
  if (s.turn !== p) return 'You can use it on your turn.';
  if (s.phase !== 'roll' && s.phase !== 'main') return 'Finish what you are doing first.';
  if (k.card === 'lord') {
    if (legalCities(s, p).length < 2) return 'You need two settlements to promote.';
    if (me.left.city < 2) return 'You need two cities left to build.';
    if (!canPay(me.res, COSTS.city)) return 'You need the price of one city: 2 wheat and 3 ore.';
  }
  return null;
}
export function plagueSpots(s, p) {
  const mine = Object.keys(s.buildings).map(Number).filter(v => s.buildings[v].p === p);
  const small = mine.filter(v => s.buildings[v].type === 'settlement');
  return mine.length < 2 && small.length ? [] : small.length ? small : mine;      // nobody is wiped off the map
}
export function legalCities(s, p) {
  if (s.players[p].left.city < 1) return [];
  return Object.keys(s.buildings).map(Number).filter(v => s.buildings[v].p === p && s.buildings[v].type === 'settlement');
}
export const legalSpots = (s, p, type) => ({ road: legalRoads, ship: legalShips, settlement: legalSettlements, city: legalCities, knight: legalKnights, wake: sleepers })[type](s, p);

/* ----- the expansion: knights and the fleet ----- */
export const hasRaid = s => !!rulesOf(s).raid;
const cornersOf = (list, p) => Object.keys(list || {}).map(Number).filter(v => list[v].p === p);
export const knightsOf = (s, p) => cornersOf(s.knights, p);
export const sleepers = (s, p) => knightsOf(s, p).filter(v => !s.knights[v].awake);
export const defence = (s, p) => knightsOf(s, p).reduce((n, v) => n + (s.knights[v].awake ? s.knights[v].level : 0), 0);      // only knights who have eaten fight
export const raidStrength = s => Object.values(s.buildings).filter(b => b.type === 'city').length;
const citiesOf = (s, p) => cornersOf(s.buildings, p).filter(v => s.buildings[v].type === 'city');
export const fallSpots = citiesOf;
// An opponent's knight, awake or asleep, closes his corner: no road goes on from there, no knight walks through, and it cuts the Longest Road.
function blockedByKnight(s, v, p) { const k = s.knights?.[v]; return !!k && k.p !== p; }
// Free corners where a new knight of p can stand: anywhere one of their roads leads. The distance rule does not apply to knights.
const posts = (s, p) => geoOf(s).vertices.map((_, i) => i).filter(v => !s.buildings[v] && !s.knights[v] && geoOf(s).vertices[v].edges.some(e => s.roads[e] === p));
// Where the same price recruits a new knight, or trains one you have.
export const legalKnights = (s, p) => !hasRaid(s) ? [] : [...(ranksLeft(s, p)[0] > 0 ? posts(s, p) : []), ...knightsOf(s, p).filter(v => !whyNotTrain(s, p, v))];
export const ranksLeft = (s, p) => (rulesOf(s).ranks || []).map((n, i) => n - knightsOf(s, p).filter(v => s.knights[v].level === i + 1).length);
export function whyNotTrain(s, p, v) {
  const { level, trained } = s.knights[v], { ranks, topRankCities } = rulesOf(s);
  if (level >= ranks.length) return 'He knows everything he will ever know.';
  if (trained === s.turnNo) return 'One lesson per turn is all he can take.';
  if (ranksLeft(s, p)[level] < 1) return `You already have ${ranks[level]} knights of rank ${level + 1}.`;
  if (level + 1 === ranks.length && citiesOf(s, p).length < topRankCities) return `Rank ${ranks.length} takes ${topRankCities} cities.`;
  return null;
}
// A knight acts (moves, pushes somebody away, chases the robber) if he was fed on an earlier turn. Acting puts him to sleep.
export const canAct = (s, p, v) => hasRaid(s) && s.phase === 'main' && s.turn === p && s.knights[v]?.p === p && s.knights[v].awake && s.knights[v].since < s.turnNo;
// Where a knight of p can walk from a corner, along p's own roads and past p's own pieces, but never past anybody else's.
// push: opponents' knights at the end of the way whose rank is lower than his.
function ways(s, p, from, level) {
  const free = [], push = [], seen = new Set([from]), todo = [from];
  while (todo.length) {
    const v = todo.shift();
    for (const e of geoOf(s).vertices[v].edges) {
      const w = otherEnd(geoOf(s), e, v), b = s.buildings[w], k = s.knights[w];
      if (s.roads[e] !== p || seen.has(w)) continue;
      seen.add(w);
      if (b ? b.p !== p : k && k.p !== p) { if (!b && k.level < level) push.push(w); continue; }
      todo.push(w); if (!b && !k) free.push(w);
    }
  }
  return { free, push };
}
export const knightMoves = (s, p, v) => (canAct(s, p, v) ? Object.values(ways(s, p, v, s.knights[v].level)).flat() : []);
export const fleeSpots = s => (s.flee ? ways(s, s.flee.p, s.flee.at, 0).free : []);
// Until the fleet has landed once, the robber stays in the desert: no 7, card or knight can move him.
export const robberWaits = s => !!rulesOf(s).raid?.robberWaits && !s.raid.landings;
// Knights who can chase the robber away: ready to act, and right next to him.
export const chasers = (s, p) => (hasRaid(s) && !robberWaits(s) ? knightsOf(s, p).filter(v => canAct(s, p, v) && geoOf(s).vertices[v].hexes.includes(s.robber)) : []);

export function tradeRate(s, p, give) {
  let rate = 4;
  for (const { edge, type } of s.ports) {
    const { a, b } = geoOf(s).edges[edge];
    if (s.buildings[a]?.p !== p && s.buildings[b]?.p !== p) continue;
    if (type === give) return 2;
    if (type === 'any') rate = 3;
  }
  return rate;
}
export function robberVictims(s, p) {
  if (s.thief === 'pirate') return shipOwnersAt(s, s.pirate).filter(o => o !== p && handSize(s.players[o]) > 0);
  const owners = new Set(geoOf(s).hexes[s.robber].vertices.map(v => s.buildings[v]?.p).filter(o => o >= 0 && o !== p));      // an empty house has nothing to steal
  return [...owners].filter(o => handSize(s.players[o]) > 0);
}
export const handSize = pl => pl.res ? count(pl.res) : pl.resCount;

export function roadLength(s, p) {
  // Ships count too, but a road and a ship only join at one of your own buildings.
  const kind = e => (s.roads[e] === p ? 'road' : s.ships?.[e]?.p === p ? 'ship' : null);
  const mine = geoOf(s).edges.map((_, i) => i).filter(kind);
  const blocked = v => (s.buildings[v] && s.buildings[v].p !== p) || blockedByKnight(s, v, p);
  const used = new Set();
  const walk = (v, came) => {
    let best = 0;
    for (const e of geoOf(s).vertices[v].edges) {
      const k = kind(e);
      if (!k || used.has(e) || (came && k !== came && s.buildings[v]?.p !== p)) continue;
      used.add(e);
      const w = otherEnd(geoOf(s), e, v);
      best = Math.max(best, 1 + (blocked(w) ? 0 : walk(w, k)));
      used.delete(e);
    }
    return best;
  };
  const ends = new Set(mine.flatMap(e => [geoOf(s).edges[e].a, geoOf(s).edges[e].b]));
  return Math.max(0, ...[...ends].map(v => walk(v)));
}
export function publicPoints(s, p) {
  let vp = 0;
  for (const b of Object.values(s.buildings)) if (b.p === p) vp += b.type === 'city' ? 2 : 1;
  if (s.longestRoad.p === p) vp += 2;
  if (s.largestArmy.p === p) vp += 2;
  return vp + (s.players[p].medals || 0) + (s.players[p].tokens || 0);
}
const hiddenPoints = pl => pl.dev.filter(d => d.type === 'victoryPoint').length;
export const totalPoints = (s, p) => publicPoints(s, p) + hiddenPoints(s.players[p]);
export const canPlayDev = (s, card) => card.type !== 'victoryPoint' && card.turn < s.turnNo && !s.devPlayed && (s.phase === 'main' || s.phase === 'roll');

/* ---------- playing ---------- */

export function apply(prev, p, action, rng = secureRandom) {
  const s = structuredClone(prev);
  const events = [];
  const ctx = { s, p, rng, me: s.players[p], emit: e => events.push(e) };
  must(s.phase !== 'over', 'The game is over.');
  must(ctx.me, 'You are not in this game.');
  must(action && own(ACTIONS, action.type), 'Unknown action.');
  const { phases, anyone, run } = ACTIONS[action.type];
  must(anyone || s.turn === p, 'It is not your turn.');
  must(phases.includes(s.phase), WRONG_PHASE[s.phase] || 'You cannot do that now.');
  run(ctx, action);
  if (s.ships) askGold(s);
  if (s.phase !== 'over') herd(s, rng);
  checkWinner(ctx);
  s.seq++;
  s.log = [...s.log, ...events].slice(-80);
  return { state: s, events };
}
const WRONG_PHASE = {
  roll: 'Roll the dice first.', discard: 'Waiting for players to discard.', robber: 'Move the robber first.',
  steal: 'Choose a card to steal first.', raid: 'Waiting for a city to fall.', flee: 'Waiting for a knight to find another corner.', freeKnight: 'Place your knight first.', desertGift: 'Take your resource from the desert first.', amend: 'Finish the road amendment first.',
  pick: 'Take your resources first.', loseRoad: 'Choose which road you lose first.', loseTown: 'Choose what the plague takes first.', choice: 'Answer yes or no first.', promote: 'Choose which settlements become cities first.', freeRoads: 'Place your free roads first.', main: 'You have already rolled.',
  gold: 'Waiting for somebody to choose from the gold river.', setupPort: 'Place the harbours first.',
  setupSettlement: 'Place a starting settlement first.', setupRoad: 'Place a road next to your new settlement first.',
};

function pay(s, pl, cost) { for (const r of RESOURCES) { pl.res[r] -= cost[r] || 0; s.bank[r] += cost[r] || 0; } }
function gain(s, pl, res) { for (const r of RESOURCES) { pl.res[r] += res[r] || 0; s.bank[r] -= res[r] || 0; } }
function readRes(raw) {        // never trust amounts that came over the network
  const out = zero();
  for (const r of RESOURCES) {
    const n = raw?.[r] ?? 0;
    must(Number.isInteger(n) && n >= 0 && n < 100, 'Those amounts make no sense.');
    out[r] = n;
  }
  return out;
}

function putRoad(ctx, e, free) {
  const { s, p, me, emit } = ctx;
  must(legalRoads(s, p).includes(e), 'A road cannot go there.');
  s.roads[e] = p; me.left.road--;
  emit({ t: 'build', p, type: 'road', at: e, free });
  if (s.ships) explore(ctx, e);
  updateLongestRoad(s, emit);
}

/* ----- A Sailor's Tale ----- */
function putShip(ctx, e, free) {
  const { s, p, me, emit } = ctx;
  must(legalShips(s, p).includes(e), 'A ship cannot go there.');
  s.ships[e] = { p, turn: s.turnNo }; me.left.ship--;
  emit({ t: 'build', p, type: 'ship', at: e, free });
  explore(ctx, e); updateLongestRoad(s, emit);
}
// Whatever is hidden at either end of this side is turned over. Land gets a number, and pays the discoverer one card.
function explore({ s, p, me, emit }, e) {
  if (!s.secret) return;
  for (const h of hiddenNear(s, e)) {
    const terrain = s.secret.tiles[h], number = isLand(terrain) ? s.secret.tokens.pop() : null;
    delete s.secret.tiles[h]; s.hexes[h] = { terrain, number };
    emit({ t: 'reveal', p, hex: h, terrain, number });
    if (terrain === 'gold') s.gold[p] = (s.gold[p] || 0) + 1;
    else if (RESOURCES.includes(terrain) && s.bank[terrain]) { gain(s, me, { [terrain]: 1 }); emit({ t: 'gain', p, res: { [terrain]: 1 }, from: [{ hex: h, res: terrain, n: 1 }] }); }
  }
}
// The gold river pays cards of your choice: everyone concerned chooses before the game goes on.
function askGold(s) {
  const bank = count(s.bank);
  for (const i in s.gold) { s.gold[i] = Math.min(s.gold[i], bank); if (!s.gold[i]) delete s.gold[i]; }
  const waiting = Object.keys(s.gold).length > 0;
  if (waiting && s.phase !== 'gold') { s.resume = s.phase; s.phase = 'gold'; }
  if (!waiting && s.phase === 'gold') { s.phase = s.resume; s.resume = null; }
}
// The first settlement on an island where you did not start.
function claimIsle({ s, p, me, emit }, v, setup) {
  const isle = zoneAt(s, v), n = rulesOf(s).sea.bonus;
  if (isle === null || me.isles.includes(isle)) return;
  me.isles.push(isle);
  if (!setup && n) { me.tokens += n; s.bonus[v] = n; emit({ t: 'isle', p, at: v, n }); }
}
function updateLongestRoad(s, emit) {
  const lens = s.players.map((_, i) => roadLength(s, i));
  const max = Math.max(...lens), holder = s.longestRoad.p;
  let next = null;
  if (max >= rulesOf(s).longestRoadMin) {
    const best = lens.flatMap((l, i) => (l === max ? [i] : []));
    if (best.includes(holder)) next = holder;            // ties keep the current holder
    else if (best.length === 1) next = best[0];          // a tie between others: nobody
  }
  s.longestRoad = { p: next, len: next === null ? 0 : max };
  if (next !== holder) emit({ t: 'award', award: 'longestRoad', p: next, from: holder });
}
function updateLargestArmy(s, p, emit) {
  const n = s.players[p].played.filter(c => c === 'knight').length, holder = s.largestArmy.p, min = rulesOf(s).largestArmyMin;
  if (!min || n < min || n <= s.largestArmy.n) return;
  s.largestArmy = { p, n };
  if (holder !== p) emit({ t: 'award', award: 'largestArmy', p, from: holder });
}

function produce(s, total, emit) {
  const due = s.players.map(zero), sources = s.players.map(() => []);
  s.hexes.forEach((h, i) => {
    if (!pays(s, h.number, total) || i === s.robber || s.droughts.some(d => d.res === h.terrain)) return;
    for (const v of geoOf(s).hexes[i].vertices) {
      const b = s.buildings[v];
      if (!b || b.p < 0) continue;
      const n = b.type === 'city' ? 2 : 1;
      if (h.terrain === 'gold') { s.gold[b.p] = (s.gold[b.p] || 0) + n; continue; }
      due[b.p][h.terrain] += n;
      sources[b.p].push({ hex: i, res: h.terrain, n });
    }
  });
  for (const r of RESOURCES) {
    const takers = due.flatMap((d, i) => (d[r] ? [i] : []));
    const need = takers.reduce((t, i) => t + due[i][r], 0);
    if (need <= s.bank[r]) continue;
    // Bank runs dry: a single taker gets what is left, otherwise nobody gets any.
    if (takers.length === 1) due[takers[0]][r] = s.bank[r]; else takers.forEach(i => { due[i][r] = 0; });
    emit({ t: 'bankEmpty', res: r });
  }
  let any = false;
  due.forEach((d, i) => {
    if (!count(d)) return;
    any = true; gain(s, s.players[i], d);
    emit({ t: 'gain', p: i, res: d, from: sources[i].filter(x => d[x.res] > 0) });
  });
  if (s.ships) for (const i in s.gold) { any = true; emit({ t: 'gold', p: +i, n: s.gold[i] }); }
  if (!any) emit({ t: 'nothing', total });
}
function callRobber({ s, emit }) {
  if (robberWaits(s)) { emit({ t: 'robberWaits' }); return afterRobber({ s }); }
  Object.assign(s, { phase: 'robber', extort: null, asked: [], spared: [] });
}
function halveHands(s, over) {
  s.discards = {};
  s.players.forEach((pl, i) => { const n = count(pl.res); if (n > over && n > 1) s.discards[i] = Math.floor(n / 2); });
  return Object.keys(s.discards).length > 0;
}
function afterRobber({ s }) { s.phase = s.rolled ? 'main' : 'roll'; }
// The victim's cards lie face down in a freshly shuffled row, and the thief points at one.
function steal({ s, p, rng, me, emit }, victim, card) {
  const v = s.players[victim];
  const cards = shuffle(RESOURCES.flatMap(r => Array(v.res[r]).fill(r)), rng);
  must(Number.isInteger(card) && card >= 0 && card < cards.length, 'Pick one of their cards.');
  const res = cards[card];
  v.res[res]--; me.res[res]++;
  emit({ t: 'steal', p, from: victim, res });
}
// With 5 or 6 players two people act in every turn: after the first, the third to his left gets a second half without dice
// and without trading with others.
const paired = s => s.players.length > 4;
const next = (s, p, by = 1) => (p + by) % s.players.length;
export const secondHalf = s => s.pair?.half === 2;
function startSecondHalf(s, emit) {
  s.pair.half = 2;
  Object.assign(s, { turn: s.pair.second, phase: 'main', rolled: true, devPlayed: false, freeRoads: 0, offers: [] });
  emit({ t: 'turn', p: s.turn, half: 2 });
}
function startTurn(s, p, emit) {
  if (s.ships) s.shipMoved = false;
  if (paired(s)) s.pair = { first: p, second: next(s, p, 3), half: 1 };
  Object.assign(s, { turn: p, turnNo: s.turnNo + 1, phase: 'roll', rolled: false, devPlayed: false, freeRoads: 0, doubles: 0, offers: [], dice: null });
  emit({ t: 'turn', p });
  endDroughts(s, emit, d => d.until < s.turnNo);
}
function endDroughts(s, emit, over) {
  s.droughts = s.droughts.filter(d => { if (over(d)) emit({ t: 'droughtOver', res: d.res }); return !over(d); });
}
// How long a drought still lasts, the current turn included.
export const droughtLeft = (s, d) => (d.rolls ? `${d.rolls} more roll${d.rolls > 1 ? 's' : ''}` : (n => `${n} more turn${n > 1 ? 's' : ''}`)(Math.min(d.until - s.turnNo + 1, d.turns)));
function checkWinner({ s, emit }) {
  if (s.phase === 'over' || s.phase.startsWith('setup')) return;
  if (totalPoints(s, s.turn) < rulesOf(s).victoryPoints) return;   // you win on your own turn
  s.winner = s.turn; s.phase = 'over'; s.offers = [];
  emit({ t: 'win', p: s.turn });
}
function trade(s, offer, partner, emit) {
  const a = s.players[offer.from], b = s.players[partner];
  must(canPay(a.res, offer.give), `${a.name} no longer has those cards.`);
  must(canPay(b.res, offer.want), `${b.name} cannot pay that.`);
  for (const r of RESOURCES) { const d = offer.give[r] - offer.want[r]; a.res[r] -= d; b.res[r] += d; }
  s.offers = [];      // hands changed, so every standing offer is void
  emit({ t: 'trade', p: offer.from, with: partner, give: offer.give, want: offer.want });
}
const findOffer = (s, id) => { const o = s.offers.find(x => x.id === id); must(o, 'That offer is gone.'); return o; };

const DEV = {
  knight(ctx) {
    const { s, p, emit } = ctx;
    if (!hasRaid(s)) { callRobber(ctx); return updateLargestArmy(s, p, emit); }
    must(legalKnights(s, p).length, 'You have nowhere to put a knight, and nobody left to train.');
    s.phase = 'freeKnight';                                     // expansion: the card is a free knight, wide awake
  },
  roadBuilding({ s, p, me }) {
    must(canExtend(s, p), 'You have nowhere to build a road.');
    s.freeRoads = Math.min(2, me.left.road + (me.left.ship || 0)); s.phase = 'freeRoads';
  },
  yearOfPlenty({ s, me, p, emit }, a) {
    const res = readRes(a.res);
    must(count(res) === Math.min(2, count(s.bank)), 'Choose exactly two resources.');
    must(canPay(s.bank, res), 'The bank does not have that.');
    gain(s, me, res); emit({ t: 'plenty', p, res });
  },
  monopoly({ s, me, p, emit }, a) {
    must(RESOURCES.includes(a.res), 'Choose a resource.');
    const taken = s.players.map((o, i) => { if (i === p) return 0; const n = o.res[a.res]; o.res[a.res] = 0; me.res[a.res] += n; return n; });
    emit({ t: 'monopoly', p, res: a.res, taken });
  },
};

function nextAmend({ s, p, emit }) {
  const at = s.players.findIndex((_, i) => i > p && Object.values(s.roads).includes(i));      // at sea somebody may have started with ships only
  if (at < 0) return startTurn(s, 0, emit);
  s.turn = at; s.phase = 'amend'; emit({ t: 'amendTurn', p: at });
}
// Works through the steps of a fortune card (see fortune.js), stopping whenever the player must choose.
function proceed(ctx) {
  const { s, p, me, rng, emit } = ctx;
  const take = (i, res) => { for (const r of RESOURCES) res[r] = Math.min(res[r] || 0, s.bank[r]); if (count(res)) { gain(s, s.players[i], res); emit({ t: 'take', p: i, res }); } };
  const lose = res => { if (count(res)) { pay(s, me, res); emit({ t: 'lose', p, res }); } };
  while (s.todo.length) {
    const [what, x, n, unit] = s.todo.shift();
    if (what === 'gain') take(p, { [x]: n });
    if (what === 'gainRandom') { const res = zero(); shuffle(RESOURCES.flatMap(r => Array(s.bank[r] ? x : 0).fill(r)), rng).slice(0, x).forEach(r => res[r]++); take(p, res); }
    if (what === 'everyone') s.players.forEach((_, i) => take(i, { [x]: n }));
    if (what === 'loseAll') lose(x ? { ...zero(), [x]: me.res[x] } : { ...me.res });
    if (what === 'loseRandom') { const res = zero(); shuffle(RESOURCES.flatMap(r => Array(me.res[r]).fill(r)), rng).slice(0, x).forEach(r => res[r]++); lose(res); }
    if (what === 'noProduction') {
      s.droughts = s.droughts.filter(d => d.res !== x);
      s.droughts.push({ res: x, card: s.why, ...(unit === 'turns' ? { turns: n, until: s.turnNo + n } : { rolls: n }) }); emit({ t: 'drought', p, res: x, card: s.why, n, unit });
    }
    if (what === 'discard') { const k = Math.min(x, count(me.res)); if (k) { s.discards = { [p]: k }; s.afterDiscard = 'todo'; s.phase = 'discard'; return; } }
    if (what === 'pick') { s.picks = Math.min(x, count(s.bank)); if (s.picks) { s.phase = 'pick'; return; } }
    if (what === 'loseRoad' && Object.values(s.roads).includes(p)) { s.phase = 'loseRoad'; return; }
    if (what === 'loseTown' && plagueSpots(s, p).length) { s.phase = 'loseTown'; return; }
    if (what === 'freeRoad' && canExtend(s, p)) { s.freeRoads = x; s.phase = 'freeRoads'; return; }
    if (what === 'choice') { s.phase = 'choice'; return; }
    if (what === 'promote') { s.promotes = x; s.phase = 'promote'; return; }
    if (what === 'robber') { callRobber(ctx); return; }
  }
  s.why = null; afterRobber(ctx);                             // kept cards may be used before the roll
}
// Sheep cards are individuals, because winners name them. After every action, make sure the
// right number stands with each player, moving the very same animals that changed hands.
function herd(s, rng) {
  const at = s.sheepAt, freed = [];
  s.players.forEach((pl, p) => { const mine = shuffle(at.flatMap((h, i) => (h === p ? [i] : [])), rng); while (mine.length > pl.res.sheep) { const i = mine.pop(); at[i] = -1; freed.push(i); } });
  s.players.forEach((pl, p) => { let have = at.filter(h => h === p).length; const bank = shuffle(at.flatMap((h, i) => (h === -1 && !freed.includes(i) ? [i] : [])), rng); while (have < pl.res.sheep) { at[freed.length ? freed.shift() : bank.pop()] = p; have++; } });
}

function rollDice(ctx) {
  const { s, p, rng, emit } = ctx, fleet = rulesOf(s).raid;
  const d = [1 + pick(6, rng), 1 + pick(6, rng)], friendly = d[0] + d[1] === 7 && house(s, 'friendlyRobber') && !s.friendlyUsed;
  const ship = !!fleet && pick(6, rng) < fleet.ships && !friendly;
  s.dice = d; s.why = null; if (fleet) s.ship = ship;
  if (s.mover !== p) s.mover = null;                          // too late for blackmail
  emit({ t: 'dice', p, d, ...(fleet && { ship }) });
  if (friendly) {
    s.friendlyUsed = true; ageDroughts(s, emit);
    return emit({ t: 'friendly', p });                        // still in the roll phase: roll again
  }
  if (ship && ++s.raid.at >= fleet.steps) { land(ctx); if (s.phase === 'raid') return; }      // the fleet comes before the harvest
  settleRoll(ctx);
}
function ageDroughts(s, emit) { for (const d of s.droughts) if (d.rolls) d.rolls--; endDroughts(s, emit, d => d.rolls === 0); }
// What the two number dice bring.
function settleRoll(ctx) {
  const { s, p, emit } = ctx, d = s.dice, total = d[0] + d[1];
  const double = d[0] === d[1] && house(s, 'doubles');
  if (double && ++s.doubles === 3) {                          // the third double pays nobody
    s.rolled = true; s.afterDiscard = 'main'; s.why = 'doubles'; ageDroughts(s, emit);
    emit({ t: 'tripleDouble', p });
    s.phase = halveHands(s, 1) ? 'discard' : 'main';
    return;
  }
  s.rolled = !double;
  if (total !== 7) {
    produce(s, total, emit); ageDroughts(s, emit);
    s.phase = double ? 'roll' : 'main';                       // a double: roll again,
    if (!double) return;
    const card = house(s, 'fortune'); emit({ t: 'double', p, n: s.doubles, fortune: card });
    if (card) drawFortune(ctx);                               // but first a fortune card for whoever rolled it
    return;
  }
  ageDroughts(s, emit);
  s.afterDiscard = 'robber';
  if (halveHands(s, rulesOf(s).handLimit)) s.phase = 'discard'; else callRobber(ctx);
}
function drawFortune(ctx) {
  const { s, p, me, rng, emit } = ctx;
  if (!s.fortune.length) { s.fortune = shuffle(s.fortuneUsed, rng); s.fortuneUsed = []; }
  const card = s.fortune.pop(); if (!card) return;            // every last card is in somebody's hand
  const { keep, does, wait = 0 } = FORTUNE[card];
  emit({ t: 'fortune', p, card });
  if (keep) { me.kept.push({ card, ready: s.turnNo + wait * s.players.length }); return; }
  s.fortuneUsed.push(card);
  s.why = card; s.todo = structuredClone(does);
  proceed(ctx);
}

/* ----- the expansion ----- */
// The fleet lands: as strong as there are cities, against every knight who is awake.
function land(ctx) {
  const { s, emit } = ctx, force = raidStrength(s), each = s.players.map((_, i) => defence(s, i)), all = s.players.map((_, i) => i);
  const held = each.reduce((a, b) => a + b, 0) >= force, towns = all.filter(i => citiesOf(s, i).length);
  const best = Math.max(...each), least = Math.min(...towns.map(i => each[i]));
  const heroes = held && force && best ? all.filter(i => each[i] === best) : [], losers = held ? [] : towns.filter(i => each[i] === least);
  for (const v in s.knights) s.knights[v].awake = false;      // whatever happens, everyone goes to bed hungry
  s.raid.at = 0; s.raid.landings++;
  emit({ t: 'raid', force, each, held, heroes, losers });
  if (heroes.length === 1) s.players[heroes[0]].medals++;     // one best defender: a medal. Several: a card each
  else for (const i of heroes) if (s.deck.length) { const card = { type: s.deck.pop(), turn: s.turnNo }; s.players[i].dev.push(card); emit({ t: 'raidCard', p: i, card: card.type }); }
  for (const i of losers) { const mine = citiesOf(s, i); if (mine.length === 1) fall(s, i, mine[0], emit); else s.fallen[i] = true; }
  if (Object.keys(s.fallen).length) s.phase = 'raid';         // somebody must choose which city
}
// A city is sacked. It lives on as a settlement, even if the player has no settlement piece left (then the stock reads -1 until one is used up).
function fall(s, p, v, emit) { s.buildings[v].type = 'settlement'; s.players[p].left.city++; s.players[p].left.settlement--; emit({ t: 'cityLost', p, at: v }); }
function putKnight({ s, p, emit }, at, awake) {
  const old = s.knights[at];
  must(legalKnights(s, p).includes(at), (old?.p === p && whyNotTrain(s, p, at)) || 'A knight cannot stand there.');
  if (old) { old.level++; old.trained = s.turnNo; if (awake && !old.awake) Object.assign(old, { awake, since: s.turnNo }); } else s.knights[at] = { p, level: 1, awake, since: s.turnNo };
  emit({ t: 'knight', p, at, how: old ? 'train' : 'recruit', level: s.knights[at].level, free: awake });
  updateLongestRoad(s, emit);                                 // he may be standing on somebody's road
}
// A knight who was pushed away lands on another corner of his own road network, awake or asleep as he was. With nowhere to go he leaves the board.
function flee(s, to, emit) {
  const { p, at, knight } = s.flee; s.flee = null;
  if (to !== undefined) s.knights[to] = knight;
  emit({ t: 'knightFled', p, from: at, to: to ?? null });
}

const ACTIONS = {
  // New World: before anything else, the harbours. Each player in turn puts the next one on a coast.
  placePort: { phases: ['setupPort'], run({ s, p, emit }, a) {
    must(portSpots(s).includes(a.at), 'A harbour needs a coast, no other harbour at either corner, and a hex of sea to itself.');
    const type = s.portStack.pop();
    s.ports.push({ edge: a.at, type }); emit({ t: 'port', p, at: a.at, type });
    if (s.portStack.length && portSpots(s).length) { s.turn = next(s, p); return; }
    Object.assign(s, { portStack: [], turn: 0, phase: 'setupSettlement' }); emit({ t: 'setupTurn', p: 0 });
  } },
  placeSettlement: { phases: ['setupSettlement'], run({ s, p, me, emit }, a) {
    must(legalSettlements(s, p).includes(a.at), 'A settlement cannot go there.');
    const type = rulesOf(s).startCity && s.setupStep >= s.players.length ? 'city' : 'settlement';
    s.buildings[a.at] = { p, type }; me.left[type]--;
    s.setupVertex = a.at; s.phase = 'setupRoad';
    emit({ t: 'build', p, type, at: a.at, free: true });
    if (s.ships) claimIsle({ s, p, me, emit }, a.at, true);
    if (s.setupStep < s.players.length) return;
    const res = zero(), from = [];
    for (const h of geoOf(s).vertices[a.at].hexes) { const t = s.hexes[h].terrain; if (RESOURCES.includes(t)) { res[t]++; from.push({ hex: h, res: t, n: 1 }); } }
    gain(s, me, res);
    if (count(res)) emit({ t: 'gain', p, res, from });
  } },
  placeRoad: { phases: ['setupRoad'], run(ctx, a) {
    const { s, emit } = ctx;
    if (a.ship && s.ships) putShip(ctx, a.at, true); else putRoad(ctx, a.at, true);
    s.setupVertex = null; s.setupStep++;
    const order = setupOrder(s.players.length);
    if (s.setupStep === order.length) {
      if (!house(s, 'roadAmendment')) return startTurn(s, 0, emit);
      return nextAmend({ s, p: -1, emit });
    }
    s.turn = order[s.setupStep]; s.phase = 'setupSettlement';
    emit({ t: 'setupTurn', p: s.turn });
  } },
  // House rule "road amendment", once around the table before the first turn.
  amendRoad: { phases: ['amend'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(s.roads[a.from] === p, 'That is not your road.');
    must(amendSpots(s, p, a.from).includes(a.to), 'The road cannot be moved there.');
    delete s.roads[a.from]; s.roads[a.to] = p;
    emit({ t: 'amend', p, from: a.from, to: a.to });
    nextAmend(ctx);
  } },
  keepRoads: { phases: ['amend'], run(ctx) { nextAmend(ctx); } },
  roll: { phases: ['roll'], run: rollDice },
  // Expansion: the weakest defenders each choose the city they lose, then the roll goes on.
  loseCity: { phases: ['raid'], anyone: true, run(ctx, a) {
    const { s, p, emit } = ctx;
    must(s.fallen[p], 'Your cities are safe. For now.');
    must(citiesOf(s, p).includes(a.at), 'Choose one of your cities.');
    delete s.fallen[p]; fall(s, p, a.at, emit);
    if (!Object.keys(s.fallen).length) settleRoll({ ...ctx, p: s.turn, me: s.players[s.turn] });
  } },
  // Expansion: feed a knight, and he will defend until he has fought or chased somebody.
  wake: { phases: ['main'], run({ s, p, me, emit }, a) {
    must(hasRaid(s), 'There are no knights in this game.');
    must(sleepers(s, p).includes(a.at), 'Choose one of your sleeping knights.');
    must(canPay(me.res, COSTS.wake), 'You need 1 wheat to feed him.');
    pay(s, me, COSTS.wake); Object.assign(s.knights[a.at], { awake: true, since: s.turnNo });
    emit({ t: 'wake', p, at: a.at });
  } },
  // Expansion, the three things a knight can do. Each one puts him to sleep.
  chase: { phases: ['main'], run(ctx, a) {
    const { s, p, emit } = ctx;
    must(hasRaid(s), 'There are no knights in this game.');
    must(chasers(s, p).includes(a.at), robberWaits(s) ? 'The robber stays where he is until the fleet has landed once.' : 'He needs to be awake since an earlier turn, and right next to the robber.');
    s.knights[a.at].awake = false;
    emit({ t: 'chase', p, at: a.at }); callRobber(ctx);
  } },
  // Walk along your roads to a free corner, or onto a weaker opponent, who must then find another corner.
  moveKnight: { phases: ['main'], run({ s, p, emit }, a) {
    must(hasRaid(s), 'There are no knights in this game.');
    must(canAct(s, p, a.from), 'He needs to be awake since an earlier turn.');
    must(knightMoves(s, p, a.from).includes(a.to), 'He cannot get there along your roads.');
    const knight = s.knights[a.from], other = s.knights[a.to];
    delete s.knights[a.from]; s.knights[a.to] = knight; knight.awake = false;
    emit({ t: 'knightMoved', p, from: a.from, to: a.to, pushed: other ? other.p : null });
    if (other) {
      s.flee = { p: other.p, at: a.to, knight: other };
      const spots = fleeSpots(s); if (spots.length > 1) s.phase = 'flee'; else flee(s, spots[0], emit);      // his owner chooses, if there is a choice
    }
    updateLongestRoad(s, emit);
  } },
  fleeTo: { phases: ['flee'], anyone: true, run({ s, p, emit }, a) {
    must(s.flee.p === p, 'It is not your knight who has to go.');
    must(fleeSpots(s).includes(a.at), 'He cannot get there along your roads.');
    flee(s, a.at, emit); s.phase = 'main'; updateLongestRoad(s, emit);
  } },
  discard: { phases: ['discard'], anyone: true, run(ctx, a) {
    const { s, p, me, emit } = ctx, n = s.discards[p];
    must(n, 'You do not have to discard.');
    const res = readRes(a.res);
    must(count(res) === n, `Choose exactly ${n} cards.`);
    must(canPay(me.res, res), 'You do not have those cards.');
    pay(s, me, res); delete s.discards[p];
    emit({ t: 'discard', p, res });
    if (Object.keys(s.discards).length) return;
    if (s.afterDiscard === 'main') s.phase = 'main'; else if (s.afterDiscard === 'todo') proceed(ctx); else callRobber(ctx);
  } },
  moveRobber: { phases: ['robber'], run(ctx, a) {
    const { s, p, emit } = ctx;
    must(Number.isInteger(a.at) && s.hexes[a.at], 'Choose a hex.');
    must(a.at !== s.robber, 'The robber must move to a different hex.');
    must(robberSpots(s).includes(a.at), s.hexes[a.at].terrain === 'desert' ? 'No desert for extortionists.' : 'Somebody there paid you to stay away.');
    emit({ t: 'robber', p, from: s.robber, to: a.at });
    s.robber = a.at; s.extort = null; s.mover = p; if (s.ships) s.thief = 'robber';
    if (s.hexes[a.at].terrain === 'desert' && house(s, 'desertGift') && count(s.bank)) { s.phase = 'desertGift'; return; }
    if (robberVictims(s, p).length) { s.phase = 'steal'; return; }
    emit({ t: 'noSteal', p }); afterRobber(ctx);
  } },
  // Instead of the robber. He lives at sea, and robs whoever has a ship next to him.
  movePirate: { phases: ['robber'], run(ctx, a) {
    const { s, p, emit } = ctx;
    must(s.ships, 'There is no pirate in this game.');
    must(a.at !== s.pirate && s.hexes[a.at]?.terrain === 'sea', 'The pirate must move to a different hex of sea.');
    must(pirateSpots(s).includes(a.at), 'Somebody there paid you to stay away.');
    emit({ t: 'pirate', p, from: s.pirate, to: a.at });
    s.pirate = a.at; s.thief = 'pirate'; s.extort = null; s.mover = p;
    if (robberVictims(s, p).length) { s.phase = 'steal'; return; }
    emit({ t: 'noSteal', p }); afterRobber(ctx);
  } },
  moveShip: { phases: ['main'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(s.ships, 'There are no ships in this game.');
    must(!s.shipMoved, 'You may move one ship per turn.');
    must(movableShips(s, p).includes(a.from), 'Only the last ship of an open line can be moved, not one you built this turn, and not past the pirate.');
    must(shipTargets(s, p, a.from).includes(a.to), 'The ship cannot go there.');
    s.ships[a.to] = { p, turn: s.ships[a.from].turn }; delete s.ships[a.from]; s.shipMoved = true;
    emit({ t: 'shipMoved', p, from: a.from, to: a.to });
    explore({ s, p, me, emit }, a.to); updateLongestRoad(s, emit);
  } },
  pickGold: { phases: ['gold'], anyone: true, run({ s, p, me, emit }, a) {
    const n = s.gold[p], res = readRes(a.res);
    must(n, 'The river owes you nothing.');
    must(count(res) === n, `Choose exactly ${n}.`);
    must(canPay(s.bank, res), 'The bank does not have that.');
    delete s.gold[p]; gain(s, me, res); emit({ t: 'goldTaken', p, res });
  } },
  steal: { phases: ['steal'], run(ctx, a) {
    must(robberVictims(ctx.s, ctx.p).includes(a.from), 'You cannot steal from them.');
    steal(ctx, a.from, a.card); afterRobber(ctx);
  } },
  desertGift: { phases: ['desertGift'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(RESOURCES.includes(a.res), 'Choose a resource.');
    must(s.bank[a.res] > 0, `The bank has no ${a.res} left.`);
    gain(s, me, { [a.res]: 1 });
    emit({ t: 'desertGift', p, res: { [a.res]: 1 } });
    afterRobber(ctx);
  } },
  // House rule "extortion": "one ore, and the robber stays off your land." One demand per player per robber move.
  extort: { phases: ['robber'], run({ s, p, emit }, a) {
    must(house(s, 'extortion'), 'No extortion in this mode.');
    must(!s.extort, 'Wait for an answer to your first demand.');
    must(RESOURCES.includes(a.want), 'Choose a resource.');
    must(extortTargets(s).includes(a.to), 'You cannot extort them now.');
    s.extort = { to: a.to, want: a.want }; s.asked.push(a.to);
    emit({ t: 'extort', p, to: a.to, want: a.want });
  } },
  answerExtort: { phases: ['robber'], anyone: true, run({ s, p, me, emit }, a) {
    must(s.extort?.to === p, 'Nobody is extorting you.');
    const { want } = s.extort;
    if (a.pay) {
      must(me.res[want] > 0, `${me.name} has no ${want}.`);
      me.res[want]--; s.players[s.turn].res[want]++; s.spared.push(p);
    }
    s.extort = null;
    emit({ t: a.pay ? 'extortPaid' : 'extortRefused', p, to: s.turn, want });
  } },
  dropExtort: { phases: ['robber'], run({ s, p, emit }) {
    must(s.extort, 'There is no demand to withdraw.');
    emit({ t: 'extortDropped', p, to: s.extort.to }); s.extort = null;
  } },
  pickRes: { phases: ['pick'], run(ctx, a) {
    const { s, p, me, emit } = ctx, res = readRes(a.res);
    must(count(res) === s.picks, `Choose exactly ${s.picks}.`);
    must(canPay(s.bank, res), 'The bank does not have that.');
    s.picks = 0; gain(s, me, res); emit({ t: 'take', p, res });
    proceed(ctx);
  } },
  loseRoad: { phases: ['loseRoad'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(Number.isInteger(a.at) && s.roads[a.at] === p, 'Choose one of your roads.');
    delete s.roads[a.at]; me.left.road++;
    emit({ t: 'roadLost', p, at: a.at }); updateLongestRoad(s, emit);
    proceed(ctx);
  } },
  loseTown: { phases: ['loseTown'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(plagueSpots(s, p).includes(a.at), 'Choose one of the marked buildings.');
    const was = s.buildings[a.at].type; me.left[was]++;
    if (was === 'city') { s.buildings[a.at] = { p, type: 'settlement' }; me.left.settlement--; } else { delete s.buildings[a.at]; if (s.bonus) delete s.bonus[a.at]; }      // VP for discovering an island are yours to keep
    emit({ t: 'townLost', p, at: a.at, was }); updateLongestRoad(s, emit);
    proceed(ctx);
  } },
  // The yes or no cards. s.why is the card, and then for example 'beach-good'.
  choice: { phases: ['choice'], run(ctx, a) {
    const { s, p, me, rng, emit } = ctx, card = s.why;
    const answer = !a.yes ? 'no' : rng() < CHOICES[card].goodChance ? 'good' : 'bad';
    emit({ t: 'choice', p, card, answer, empty: !count(me.res) });
    if (a.yes) { s.why = `${card}-${answer}`; s.todo = structuredClone(CHOICES[card][answer].does); }
    proceed(ctx);
  } },
  // Kept fortune cards that you use on your own turn.
  useKept: { phases: ['roll', 'main'], run(ctx, a) {
    const { s, p, me, emit } = ctx, mine = me.kept.filter(k => k.card === a.card && k.card !== 'affair').sort((x, y) => x.ready - y.ready)[0];
    must(mine, 'You do not have that card.');
    const no = whyNotKept(s, p, mine); must(!no, no);
    const { cost, does } = FORTUNE[mine.card];
    me.kept.splice(me.kept.indexOf(mine), 1); s.fortuneUsed.push(mine.card);
    if (cost) pay(s, me, COSTS[cost]);
    s.offers = [];
    emit({ t: 'useKept', p, card: mine.card, paid: cost ? COSTS[cost] : null });
    s.why = mine.card; s.todo = structuredClone(does);
    proceed(ctx);
  } },
  promote: { phases: ['promote'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(legalCities(s, p).includes(a.at), 'Choose one of your settlements.');
    s.buildings[a.at] = { p, type: 'city' }; me.left.city--; me.left.settlement++;
    emit({ t: 'build', p, type: 'city', at: a.at, free: true });
    if (--s.promotes < 1) proceed(ctx);
  } },
  // The affair: take a card from whoever just moved the robber, until the next player rolls.
  blackmail: { phases: ['roll', 'main', 'discard', 'robber', 'steal', 'desertGift', 'freeRoads', 'pick', 'loseRoad', 'loseTown', 'choice', 'promote', 'raid', 'flee', 'freeKnight'], anyone: true, run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(holds(me, 'affair'), 'You have nothing on the robber.');
    must(canBlackmail(s, p), 'Wait until somebody else moves the robber and has cards to take.');
    me.kept.splice(me.kept.findIndex(k => k.card === 'affair'), 1); s.fortuneUsed.push('affair');
    emit({ t: 'blackmail', p, from: s.mover });
    steal(ctx, s.mover, a.card);
    s.offers = [];
  } },
  build: { phases: ['main', 'freeRoads', 'freeKnight'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    if (s.phase === 'freeKnight') { must(a.what === 'knight', 'Place your knight first.'); putKnight(ctx, a.at, true); return afterRobber(ctx); }
    if (s.phase === 'freeRoads') {
      must(a.what === 'road' || (a.what === 'ship' && s.ships), 'Place your free roads first.');
      if (a.what === 'ship') putShip(ctx, a.at, true); else putRoad(ctx, a.at, true);
      s.freeRoads--;
      if (!s.freeRoads || !canExtend(s, p)) { s.freeRoads = 0; afterRobber(ctx); }
      return;
    }
    if (a.what === 'knight' && hasRaid(s)) { must(canPay(me.res, COSTS.knight), 'You cannot afford that.'); putKnight(ctx, a.at, false); return pay(s, me, COSTS.knight); }
    must(['road', 'settlement', 'city'].includes(a.what) || (a.what === 'ship' && s.ships), 'You cannot build that.');
    must(me.left[a.what] > 0, `You have no ${a.what === 'city' ? 'cities' : a.what + 's'} left.`);
    must(canPay(me.res, COSTS[a.what]), 'You cannot afford that.');
    if (a.what === 'road') { pay(s, me, COSTS.road); return putRoad(ctx, a.at, false); }
    if (a.what === 'ship') { pay(s, me, COSTS.ship); return putShip(ctx, a.at, false); }
    must(legalSpots(s, p, a.what).includes(a.at), s.knights?.[a.at] && a.what === 'settlement' ? 'A knight is standing there. He has to go first.' : `A ${a.what} cannot go there.`);
    pay(s, me, COSTS[a.what]);
    s.buildings[a.at] = { p, type: a.what }; me.left[a.what]--;
    if (a.what === 'city') me.left.settlement++;
    emit({ t: 'build', p, type: a.what, at: a.at });
    if (a.what === 'settlement') updateLongestRoad(s, emit);     // may cut someone's road
    if (a.what === 'settlement' && s.ships) claimIsle(ctx, a.at);
  } },
  finishRoads: { phases: ['freeRoads'], run(ctx) { ctx.s.freeRoads = 0; afterRobber(ctx); } },
  buyDev: { phases: ['main'], run({ s, p, me, emit }) {
    must(s.deck.length, 'The card pile is empty.');
    must(canPay(me.res, COSTS.dev), 'You cannot afford that.');
    pay(s, me, COSTS.dev);
    const card = { type: s.deck.pop(), turn: s.turnNo };
    me.dev.push(card);
    emit({ t: 'buyDev', p, card: card.type });
  } },
  playDev: { phases: ['roll', 'main'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    must(!s.devPlayed, 'Only one development card per turn.');
    must(typeof a.card === 'string' && own(DEV, a.card), 'That card cannot be played.');
    const i = me.dev.findIndex(d => d.type === a.card && d.turn < s.turnNo);
    must(i >= 0, me.dev.some(d => d.type === a.card) ? 'You drew that card this turn. Wait until your next turn.' : 'You do not have that card.');
    me.dev.splice(i, 1); me.played.push(a.card); s.devPlayed = true;
    emit({ t: 'playDev', p, card: a.card });
    DEV[a.card](ctx, a);
  } },
  bankTrade: { phases: ['main'], run({ s, p, me, emit }, a) {
    must(RESOURCES.includes(a.give) && RESOURCES.includes(a.get) && a.give !== a.get, 'Choose two different resources.');
    const rate = tradeRate(s, p, a.give);
    must(me.res[a.give] >= rate, `You need ${rate} ${a.give} for that.`);
    must(s.bank[a.get] > 0, `The bank has no ${a.get} left.`);
    pay(s, me, { [a.give]: rate }); gain(s, me, { [a.get]: 1 });
    emit({ t: 'bankTrade', p, give: a.give, rate, get: a.get });
  } },
  // Every trade must involve the player whose turn it is. Others may only offer to them.
  offer: { phases: ['main'], anyone: true, run({ s, p, me, emit }, a) {
    must(!secondHalf(s), 'In the second half of a turn, only the bank trades.');
    const give = readRes(a.give), want = readRes(a.want);
    let to = a.to ?? null;
    if (p !== s.turn) to = s.turn;
    must(to === null || (Number.isInteger(to) && s.players[to] && to !== p), 'Choose someone else to trade with.');
    must(count(give) && count(want), 'Both sides must give something.');
    must(!RESOURCES.some(r => give[r] && want[r]), 'You cannot trade a resource for itself.');
    must(canPay(me.res, give), 'You do not have those cards.');
    s.offers = s.offers.filter(o => o.from !== p);      // one standing offer each
    s.offers.push({ id: s.nextOffer++, from: p, to, give, want, willing: [], declined: [] });
    emit({ t: 'offer', p, to, give, want });
  } },
  accept: { phases: ['main'], anyone: true, run({ s, p, me, emit }, a) {
    const o = findOffer(s, a.id);
    must(o.from !== p && (o.to === null || o.to === p), 'That offer is not for you.');
    must(canPay(me.res, o.want), `${me.name} cannot pay that.`);
    if (o.to === p) return trade(s, o, p, emit);
    // Open offer: raise your hand, and the offerer picks whom to deal with.
    if (!o.willing.includes(p)) o.willing.push(p);
    o.declined = o.declined.filter(x => x !== p);
    emit({ t: 'willing', p, from: o.from });
  } },
  confirmTrade: { phases: ['main'], anyone: true, run({ s, p, emit }, a) {
    const o = findOffer(s, a.id);
    must(o.from === p, 'That is not your offer.');
    must(o.willing.includes(a.with), 'They have not accepted.');
    trade(s, o, a.with, emit);
  } },
  decline: { phases: ['main'], anyone: true, run({ s, p, emit }, a) {
    const o = findOffer(s, a.id);
    must(o.from !== p && (o.to === null || o.to === p), 'That offer is not for you.');
    o.willing = o.willing.filter(x => x !== p);
    if (!o.declined.includes(p)) o.declined.push(p);
    emit({ t: 'decline', p, from: o.from });
    if (o.declined.length >= (o.to === null ? s.players.length - 1 : 1)) { s.offers = s.offers.filter(x => x !== o); emit({ t: 'offerDead', p: o.from }); }
  } },
  cancelOffer: { phases: ['main'], anyone: true, run({ s, p, emit }, a) {
    const o = findOffer(s, a.id);
    must(o.from === p, 'That is not your offer.');
    s.offers = s.offers.filter(x => x !== o);
    emit({ t: 'cancelOffer', p });
  } },
  endTurn: { phases: ['main'], run({ s, p, emit }) { if (s.pair?.half === 1) startSecondHalf(s, emit); else startTurn(s, next(s, s.pair ? s.pair.first : p), emit); } },
};

/* ---------- who may see what ---------- */

export function viewFor(state, me) {
  const s = structuredClone(state), over = s.phase === 'over';
  s.deckCount = s.deck.length; delete s.deck;
  s.fortuneCount = s.fortune.length; delete s.fortune; delete s.fortuneUsed;
  if (s.portStack) { s.nextPort = s.portStack.at(-1) ?? null; s.portsLeft = s.portStack.length; delete s.portStack; }
  delete s.secret;
  // You only recognise the named sheep in your own hand.
  s.mySheep = s.sheepAt.flatMap((at, i) => (at === me && s.flock[i] ? [s.flock[i]] : [])); delete s.sheepAt;
  s.me = me;
  s.players.forEach((pl, i) => {
    pl.points = over ? totalPoints(state, i) : publicPoints(state, i);
    pl.resCount = count(pl.res); pl.devCount = pl.dev.length;
    pl.roadLength = roadLength(state, i);
    pl.keptCount = pl.kept.length; if (i !== me) delete pl.kept;
    if (i === me) pl.hiddenPoints = hiddenPoints(pl);
    else if (!over) { delete pl.res; delete pl.dev; }
  });
  s.log = s.log.map(e => redact(e, me));
  return s;
}
export function redact(e, me) {
  if (e.t === 'steal' && me !== e.p && me !== e.from) return { ...e, res: null };
  if ((e.t === 'buyDev' || e.t === 'raidCard') && me !== e.p) return { ...e, card: null };
  if (e.t === 'fortune' && me !== e.p && FORTUNE[e.card]?.keep) return { ...e, card: null };
  return e;
}
