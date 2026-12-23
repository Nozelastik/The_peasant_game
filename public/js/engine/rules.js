// The rules of The Peasant Game. Pure logic: no DOM, no network, no artwork.
// The same file runs in the browser (local game) and on the server (online).
//
//   state = createGame({ mode, players: [{ name, colour }] }, rng)
//   { state, events } = apply(state, playerIndex, action, rng)   throws RuleError
//   viewFor(state, playerIndex)   what that player is allowed to see

import { RESOURCES, COSTS, MODES, MAX_PLAYERS, FORTUNE_COST } from './config.js';
import { FORTUNE } from './fortune.js';
import { GEO, otherEnd } from './geometry.js';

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

export function makeBoard(mode, rng) {
  const m = MODES[mode];
  for (let tries = 0; ; tries++) {
    const terrain = m.shuffleBoard ? shuffle(m.terrain, rng) : m.terrain;
    const numbers = m.shuffleBoard ? shuffle(m.numbers, rng) : m.numbers;
    let n = 0;
    const hexes = terrain.map(t => ({ terrain: t, number: t === 'desert' ? null : numbers[n++] }));
    const hot = i => hexes[i].number === 6 || hexes[i].number === 8;
    const clash = hexes.some((h, i) => hot(i) && GEO.hexes[i].adj.some(hot));
    if (m.shuffleBoard && clash && tries < 2000) continue;   // no two red numbers side by side
    const types = m.shuffleBoard ? shuffle(m.ports, rng) : m.ports;
    return { hexes, ports: GEO.portEdges.map((edge, i) => ({ edge, type: types[i] })) };
  }
}

export function createGame({ mode = 'peasant', players }, rng = secureRandom) {
  must(own(MODES, mode), 'Unknown game mode.');
  must(players.length >= 2 && players.length <= MAX_PLAYERS, `The game needs 2 to ${MAX_PLAYERS} players.`);
  const m = MODES[mode], big = players.length > 4 ? 1 : 0;
  const { hexes, ports } = makeBoard(mode, rng);
  const deck = shuffle(Object.entries(m.deck[big]).flatMap(([t, n]) => Array(n).fill(t)), rng);
  return {
    v: 2, mode, seq: 0, hexes, ports, deck, fortune: fortuneDeck(rng),
    robber: hexes.findIndex(h => h.terrain === 'desert'),
    bank: Object.fromEntries(RESOURCES.map(r => [r, m.bankPerResource[big]])),
    players: players.map(p => ({ name: p.name, colour: p.colour, res: zero(), dev: [], played: [], left: { ...m.limits } })),
    buildings: {}, roads: {},
    phase: 'setupSettlement', setupStep: 0, setupVertex: null,
    turn: 0, turnNo: 0, dice: null, rolled: false, devPlayed: false, freeRoads: 0,
    doubles: 0, friendlyUsed: false,          // house rules on dice
    extort: null, asked: [], spared: [],      // house rule: extortion, reset at every robber move
    discards: {}, afterDiscard: 'robber', offers: [], nextOffer: 1,
    longestRoad: { p: null, len: 0 }, largestArmy: { p: null, n: 0 },
    winner: null, log: [],
  };
}
const fortuneDeck = rng => shuffle(Object.entries(FORTUNE).flatMap(([k, c]) => Array(c.copies).fill(k)), rng);
export function setupOrder(n) {
  const up = [...Array(n).keys()];
  return [...up, ...up.slice().reverse()];
}

/* ---------- questions about the board (safe to ask of a view too) ---------- */

export const rulesOf = s => MODES[s.mode];
const house = (s, rule) => rulesOf(s).house[rule];
// Free corner, nobody next door. House rule "suburbs": your own cities do not count as neighbours.
const openVertex = (s, v, p) => !s.buildings[v] && GEO.vertices[v].adj.every(a => {
  const b = s.buildings[a];
  return !b || (house(s, 'suburbs') && b.p === p && b.type === 'city');
});
export const twoIsTwelve = s => house(s, 'twelveIsTwo') && s.players.length === MAX_PLAYERS;
const pays = (s, number, total) => number === total || (twoIsTwelve(s) && [2, 12].includes(number) && [2, 12].includes(total));

export function legalSettlements(s, p) {
  const setup = s.phase === 'setupSettlement';
  if (!setup && s.players[p].left.settlement < 1) return [];
  return GEO.vertices.map((_, i) => i).filter(v =>
    openVertex(s, v, p) && (setup || GEO.vertices[v].edges.some(e => s.roads[e] === p)));
}
export function legalRoads(s, p) {
  if (s.players[p].left.road < 1) return [];
  if (s.phase === 'setupRoad') return GEO.vertices[s.setupVertex].edges.filter(e => s.roads[e] === undefined);
  // A road may leave a corner if your building is there, or if one of your roads
  // reaches it and no opponent's building is sitting on it.
  const reaches = v => {
    const b = s.buildings[v];
    if (b) return b.p === p;
    return GEO.vertices[v].edges.some(e => s.roads[e] === p);
  };
  return GEO.edges.map((_, i) => i).filter(e => s.roads[e] === undefined && (reaches(GEO.edges[e].a) || reaches(GEO.edges[e].b)));
}
// House rule "road amendment": where road `from` could go instead.
export function amendSpots(s, p, from) {
  if (s.roads[from] !== p) return [];
  const { [from]: _, ...roads } = s.roads;
  return legalRoads({ ...s, roads }, p).filter(e => e !== from);
}
// Where the robber may be sent: anywhere new, except the land of players who paid to be spared.
export function robberSpots(s, spared = s.spared) {
  return GEO.hexes.map((_, i) => i).filter(i => i !== s.robber && !GEO.hexes[i].vertices.some(v => spared.includes(s.buildings[v]?.p)));
}
// Whom the active player may still extort during this robber move.
export function extortTargets(s) {
  if (s.phase !== 'robber' || !house(s, 'extortion') || s.extort) return [];
  return s.players.map((_, i) => i).filter(i => i !== s.turn && !s.asked.includes(i) && handSize(s.players[i]) > 0 && robberSpots(s, [...s.spared, i]).length);
}
export function legalCities(s, p) {
  if (s.players[p].left.city < 1) return [];
  return Object.keys(s.buildings).map(Number).filter(v => s.buildings[v].p === p && s.buildings[v].type === 'settlement');
}
export const legalSpots = (s, p, type) => ({ road: legalRoads, settlement: legalSettlements, city: legalCities })[type](s, p);

export function tradeRate(s, p, give) {
  let rate = 4;
  for (const { edge, type } of s.ports) {
    const { a, b } = GEO.edges[edge];
    if (s.buildings[a]?.p !== p && s.buildings[b]?.p !== p) continue;
    if (type === give) return 2;
    if (type === 'any') rate = 3;
  }
  return rate;
}
export function robberVictims(s, p) {
  const owners = new Set(GEO.hexes[s.robber].vertices.map(v => s.buildings[v]?.p).filter(o => o !== undefined && o !== p));
  return [...owners].filter(o => handSize(s.players[o]) > 0);
}
export const handSize = pl => pl.res ? count(pl.res) : pl.resCount;

export function roadLength(s, p) {
  const mine = GEO.edges.map((_, i) => i).filter(e => s.roads[e] === p);
  const blocked = v => s.buildings[v] && s.buildings[v].p !== p;
  const used = new Set();
  const walk = v => {
    let best = 0;
    for (const e of GEO.vertices[v].edges) {
      if (s.roads[e] !== p || used.has(e)) continue;
      used.add(e);
      const w = otherEnd(e, v);
      best = Math.max(best, 1 + (blocked(w) ? 0 : walk(w)));
      used.delete(e);
    }
    return best;
  };
  const ends = new Set(mine.flatMap(e => [GEO.edges[e].a, GEO.edges[e].b]));
  return Math.max(0, ...[...ends].map(walk));
}
export function publicPoints(s, p) {
  let vp = 0;
  for (const b of Object.values(s.buildings)) if (b.p === p) vp += b.type === 'city' ? 2 : 1;
  if (s.longestRoad.p === p) vp += 2;
  if (s.largestArmy.p === p) vp += 2;
  return vp;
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
  checkWinner(ctx);
  s.seq++;
  s.log = [...s.log, ...events].slice(-80);
  return { state: s, events };
}
const WRONG_PHASE = {
  roll: 'Roll the dice first.', discard: 'Waiting for players to discard.', robber: 'Move the robber first.',
  steal: 'Choose a card to steal first.', desertGift: 'Take your resource from the desert first.', amend: 'Finish the road amendment first.', freeRoads: 'Place your free roads first.', main: 'You have already rolled.',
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

function putRoad({ s, p, me, emit }, e, free) {
  must(legalRoads(s, p).includes(e), 'A road cannot go there.');
  s.roads[e] = p; me.left.road--;
  emit({ t: 'build', p, type: 'road', at: e, free });
  updateLongestRoad(s, emit);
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
  const n = s.players[p].played.filter(c => c === 'knight').length, holder = s.largestArmy.p;
  if (n < rulesOf(s).largestArmyMin || n <= s.largestArmy.n) return;
  s.largestArmy = { p, n };
  if (holder !== p) emit({ t: 'award', award: 'largestArmy', p, from: holder });
}

function produce(s, total, emit) {
  const due = s.players.map(zero), sources = s.players.map(() => []);
  s.hexes.forEach((h, i) => {
    if (!pays(s, h.number, total) || i === s.robber) return;
    for (const v of GEO.hexes[i].vertices) {
      const b = s.buildings[v];
      if (!b) continue;
      const n = b.type === 'city' ? 2 : 1;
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
  if (!any) emit({ t: 'nothing', total });
}
function callRobber(s) { Object.assign(s, { phase: 'robber', extort: null, asked: [], spared: [] }); }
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
function startTurn(s, p, emit) {
  Object.assign(s, { turn: p, turnNo: s.turnNo + 1, phase: 'roll', rolled: false, devPlayed: false, freeRoads: 0, doubles: 0, offers: [], dice: null });
  emit({ t: 'turn', p });
}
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
  knight(ctx) { callRobber(ctx.s); updateLargestArmy(ctx.s, ctx.p, ctx.emit); },
  roadBuilding({ s, p, me }) {
    must(legalRoads(s, p).length, 'You have nowhere to build a road.');
    s.freeRoads = Math.min(2, me.left.road); s.phase = 'freeRoads';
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
  if (p + 1 === s.players.length) return startTurn(s, 0, emit);
  s.turn = p + 1; emit({ t: 'amendTurn', p: s.turn });
}
// What fortune cards are allowed to do. See fortune.js.
function fortuneTools(ctx) {
  const { s, p, rng, emit } = ctx, everyone = s.players.map((_, i) => i);
  const randomCards = (from, n) => { const out = zero(); shuffle(RESOURCES.flatMap(r => Array(from[r]).fill(r)), rng).slice(0, n).forEach(r => out[r]++); return out; };
  const lose = (i, n) => { const res = randomCards(s.players[i].res, n); if (count(res)) { pay(s, s.players[i], res); emit({ t: 'lose', p: i, res }); } };
  return {
    me: p, everyone, others: everyone.filter(i => i !== p), lose,
    loseHalf: i => lose(i, Math.floor(count(s.players[i].res) / 2)),
    take(i, what, n) {
      const res = what === 'any' ? randomCards(Object.fromEntries(RESOURCES.map(r => [r, s.bank[r] ? n : 0])), n) : { ...zero(), [what]: n };
      for (const r of RESOURCES) res[r] = Math.min(res[r], s.bank[r]);
      if (count(res)) { gain(s, s.players[i], res); emit({ t: 'take', p: i, res }); }
    },
    give(from, to, n) { const res = randomCards(s.players[from].res, n); if (count(res)) { for (const r of RESOURCES) { s.players[from].res[r] -= res[r]; s.players[to].res[r] += res[r]; } emit({ t: 'trade', p: from, with: to, give: res, want: zero() }); } },
    moveRobber() { callRobber(s); },
    freeRoad(n) { const k = Math.min(n, s.players[p].left.road); if (!k || !legalRoads(s, p).length) return false; s.freeRoads = k; s.phase = 'freeRoads'; return true; },
  };
}

const ACTIONS = {
  placeSettlement: { phases: ['setupSettlement'], run({ s, p, me, emit }, a) {
    must(legalSettlements(s, p).includes(a.at), 'A settlement cannot go there.');
    s.buildings[a.at] = { p, type: 'settlement' }; me.left.settlement--;
    s.setupVertex = a.at; s.phase = 'setupRoad';
    emit({ t: 'build', p, type: 'settlement', at: a.at, free: true });
    if (s.setupStep < s.players.length) return;
    const res = zero(), from = [];
    for (const h of GEO.vertices[a.at].hexes) { const t = s.hexes[h].terrain; if (t !== 'desert') { res[t]++; from.push({ hex: h, res: t, n: 1 }); } }
    gain(s, me, res);
    if (count(res)) emit({ t: 'gain', p, res, from });
  } },
  placeRoad: { phases: ['setupRoad'], run(ctx, a) {
    const { s, emit } = ctx;
    putRoad(ctx, a.at, true);
    s.setupVertex = null; s.setupStep++;
    const order = setupOrder(s.players.length);
    if (s.setupStep === order.length) {
      if (!house(s, 'roadAmendment')) return startTurn(s, 0, emit);
      s.turn = 0; s.phase = 'amend';
      return emit({ t: 'amendTurn', p: 0 });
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
  roll: { phases: ['roll'], run({ s, p, rng, emit }) {
    const d = [1 + pick(6, rng), 1 + pick(6, rng)], total = d[0] + d[1];
    s.dice = d;
    emit({ t: 'dice', p, d });
    if (total === 7 && house(s, 'friendlyRobber') && !s.friendlyUsed) {
      s.friendlyUsed = true;
      return emit({ t: 'friendly', p });                        // still in the roll phase: roll again
    }
    const double = d[0] === d[1] && house(s, 'doubles');
    if (double && ++s.doubles === 3) {                          // the third double pays nobody
      s.rolled = true; s.afterDiscard = 'main';
      emit({ t: 'tripleDouble', p });
      s.phase = halveHands(s, 1) ? 'discard' : 'main';
      return;
    }
    s.rolled = !double;
    if (total !== 7) {
      produce(s, total, emit);
      if (double) return emit({ t: 'double', p, n: s.doubles });   // roll again
      s.phase = 'main'; return;
    }
    s.afterDiscard = 'robber';
    if (halveHands(s, rulesOf(s).handLimit)) s.phase = 'discard'; else callRobber(s);
  } },
  discard: { phases: ['discard'], anyone: true, run({ s, p, me, emit }, a) {
    const n = s.discards[p];
    must(n, 'You do not have to discard.');
    const res = readRes(a.res);
    must(count(res) === n, `Choose exactly ${n} cards.`);
    must(canPay(me.res, res), 'You do not have those cards.');
    pay(s, me, res); delete s.discards[p];
    emit({ t: 'discard', p, res });
    if (Object.keys(s.discards).length) return;
    if (s.afterDiscard === 'main') s.phase = 'main'; else callRobber(s);
  } },
  moveRobber: { phases: ['robber'], run(ctx, a) {
    const { s, p, emit } = ctx;
    must(Number.isInteger(a.at) && s.hexes[a.at], 'Choose a hex.');
    must(a.at !== s.robber, 'The robber must move to a different hex.');
    must(robberSpots(s).includes(a.at), 'Somebody there paid you to stay away.');
    emit({ t: 'robber', p, from: s.robber, to: a.at });
    s.robber = a.at; s.extort = null;
    if (s.hexes[a.at].terrain === 'desert' && house(s, 'desertGift') && count(s.bank)) { s.phase = 'desertGift'; return; }
    if (robberVictims(s, p).length) { s.phase = 'steal'; return; }
    emit({ t: 'noSteal', p }); afterRobber(ctx);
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
  // The fortune deck: pay one wheat or one wood, resolve at once.
  fortune: { phases: ['main'], run(ctx, a) {
    const { s, p, me, rng, emit } = ctx;
    must(house(s, 'fortune'), 'No fortune deck in this mode.');
    must(FORTUNE_COST.includes(a.pay), 'Pay with one wheat or one wood.');
    must(me.res[a.pay] > 0, `You have no ${a.pay}.`);
    pay(s, me, { [a.pay]: 1 });
    if (!s.fortune.length) s.fortune = fortuneDeck(rng);
    const card = s.fortune.pop();
    emit({ t: 'fortune', p, card, paid: a.pay });
    FORTUNE[card].play(fortuneTools(ctx));
  } },
  build: { phases: ['main', 'freeRoads'], run(ctx, a) {
    const { s, p, me, emit } = ctx;
    if (s.phase === 'freeRoads') {
      must(a.what === 'road', 'Place your free roads first.');
      putRoad(ctx, a.at, true);
      s.freeRoads--;
      if (!s.freeRoads || !legalRoads(s, p).length) { s.freeRoads = 0; afterRobber(ctx); }
      return;
    }
    must(['road', 'settlement', 'city'].includes(a.what), 'You cannot build that.');
    must(me.left[a.what] > 0, `You have no ${a.what === 'city' ? 'cities' : a.what + 's'} left.`);
    must(canPay(me.res, COSTS[a.what]), 'You cannot afford that.');
    if (a.what === 'road') { pay(s, me, COSTS.road); return putRoad(ctx, a.at, false); }
    must(legalSpots(s, p, a.what).includes(a.at), `A ${a.what} cannot go there.`);
    pay(s, me, COSTS[a.what]);
    s.buildings[a.at] = { p, type: a.what }; me.left[a.what]--;
    if (a.what === 'city') me.left.settlement++;
    emit({ t: 'build', p, type: a.what, at: a.at });
    if (a.what === 'settlement') updateLongestRoad(s, emit);     // may cut someone's road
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
  endTurn: { phases: ['main'], run({ s, p, emit }) { startTurn(s, (p + 1) % s.players.length, emit); } },
};

/* ---------- who may see what ---------- */

export function viewFor(state, me) {
  const s = structuredClone(state), over = s.phase === 'over';
  s.deckCount = s.deck.length; delete s.deck;
  s.fortuneCount = s.fortune.length; delete s.fortune;
  s.me = me;
  s.players.forEach((pl, i) => {
    pl.points = over ? totalPoints(state, i) : publicPoints(state, i);
    pl.resCount = count(pl.res); pl.devCount = pl.dev.length;
    pl.roadLength = roadLength(state, i);
    if (i === me) pl.hiddenPoints = hiddenPoints(pl);
    else if (!over) { delete pl.res; delete pl.dev; }
  });
  s.log = s.log.map(e => redact(e, me));
  return s;
}
export function redact(e, me) {
  if (e.t === 'steal' && me !== e.p && me !== e.from) return { ...e, res: null };
  if (e.t === 'buyDev' && me !== e.p) return { ...e, card: null };
  return e;
}
