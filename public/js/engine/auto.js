// The smallest legal move for someone who has wandered off, so that one lost
// connection cannot freeze everyone's evening. It never builds or trades.
import { RESOURCES } from './config.js';
import { geoOf } from './geometry.js';
import { legalSettlements, legalRoads, robberVictims, robberSpots, plagueSpots, legalCities, legalKnights, fallSpots, fleeSpots, portSpots, shuffle } from './rules.js';

const pips = n => (n ? 6 - Math.abs(7 - n) : 0);
export const cornerValue = (s, v) => geoOf(s).vertices[v].hexes.reduce((t, h) => t + pips(s.hexes[h].number), 0);

export function mustAct(s) {
  if (s.phase === 'over') return [];
  if (s.phase === 'raid') return Object.keys(s.fallen).map(Number);
  if (s.phase === 'flee') return [s.flee.p];
  if (s.phase === 'gold') return Object.keys(s.gold).map(Number);
  return s.phase === 'discard' ? Object.keys(s.discards).map(Number) : [s.turn];
}
export function autoAction(s, p, rng) {
  const some = n => { const all = shuffle(RESOURCES.flatMap(r => Array(Math.min(n, s.bank[r])).fill(r)), rng).slice(0, n); return Object.fromEntries(RESOURCES.map(r => [r, all.filter(x => x === r).length])); };
  switch (s.phase) {
    case 'setupPort': return { type: 'placePort', at: shuffle(portSpots(s), rng)[0] };
    case 'gold': return { type: 'pickGold', res: some(s.gold[p]) };
    case 'setupSettlement': return { type: 'placeSettlement', at: legalSettlements(s, p).sort((a, b) => cornerValue(s, b) - cornerValue(s, a))[0] };
    case 'setupRoad': return { type: 'placeRoad', at: shuffle(legalRoads(s, p), rng)[0] };
    case 'roll': return { type: 'roll' };
    case 'discard': {
      const cards = shuffle(RESOURCES.flatMap(r => Array(s.players[p].res[r]).fill(r)), rng).slice(0, s.discards[p]);
      return { type: 'discard', res: Object.fromEntries(RESOURCES.map(r => [r, cards.filter(c => c === r).length])) };
    }
    case 'robber': {
      const spots = shuffle(robberSpots(s), rng);
      return { type: 'moveRobber', at: spots.find(i => !geoOf(s).hexes[i].vertices.some(v => s.buildings[v]?.p === p)) ?? spots[0] };
    }
    case 'steal': return { type: 'steal', from: robberVictims(s, p)[0], card: 0 };
    case 'desertGift': return { type: 'desertGift', res: shuffle(RESOURCES.filter(r => s.bank[r] > 0), rng)[0] };
    case 'pick': return { type: 'pickRes', res: some(s.picks) };
    case 'loseRoad': return { type: 'loseRoad', at: shuffle(Object.keys(s.roads).map(Number).filter(e => s.roads[e] === p), rng)[0] };
    case 'loseTown': return { type: 'loseTown', at: plagueSpots(s, p).sort((a, b) => cornerValue(s, a) - cornerValue(s, b))[0] };
    case 'raid': return { type: 'loseCity', at: fallSpots(s, p).sort((a, b) => cornerValue(s, a) - cornerValue(s, b))[0] };
    case 'flee': return { type: 'fleeTo', at: shuffle(fleeSpots(s), rng)[0] };
    case 'freeKnight': return { type: 'build', what: 'knight', at: shuffle(legalKnights(s, p), rng)[0] };
    case 'promote': return { type: 'promote', at: legalCities(s, p).sort((a, b) => cornerValue(s, b) - cornerValue(s, a))[0] };
    case 'choice': return { type: 'choice', yes: false };
    case 'amend': return { type: 'keepRoads' };
    case 'freeRoads': return { type: 'finishRoads' };
    default: return { type: 'endTurn' };
  }
}
