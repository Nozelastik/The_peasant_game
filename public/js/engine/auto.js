// The smallest legal move for someone who has wandered off, so that one lost
// connection cannot freeze everyone's evening. It never builds or trades.
import { RESOURCES } from './config.js';
import { GEO } from './geometry.js';
import { legalSettlements, legalRoads, robberVictims, shuffle } from './rules.js';

const pips = n => (n ? 6 - Math.abs(7 - n) : 0);
export const cornerValue = (s, v) => GEO.vertices[v].hexes.reduce((t, h) => t + pips(s.hexes[h].number), 0);

export function mustAct(s) {
  if (s.phase === 'over') return [];
  return s.phase === 'discard' ? Object.keys(s.discards).map(Number) : [s.turn];
}
export function autoAction(s, p, rng) {
  switch (s.phase) {
    case 'setupSettlement': return { type: 'placeSettlement', at: legalSettlements(s, p).sort((a, b) => cornerValue(s, b) - cornerValue(s, a))[0] };
    case 'setupRoad': return { type: 'placeRoad', at: shuffle(legalRoads(s, p), rng)[0] };
    case 'roll': return { type: 'roll' };
    case 'discard': {
      const cards = shuffle(RESOURCES.flatMap(r => Array(s.players[p].res[r]).fill(r)), rng).slice(0, s.discards[p]);
      return { type: 'discard', res: Object.fromEntries(RESOURCES.map(r => [r, cards.filter(c => c === r).length])) };
    }
    case 'robber': {
      const calm = GEO.hexes.map((_, i) => i).filter(i => i !== s.robber && !GEO.hexes[i].vertices.some(v => s.buildings[v]?.p === p));
      return { type: 'moveRobber', at: shuffle(calm, rng)[0] };
    }
    case 'steal': return { type: 'steal', from: robberVictims(s, p)[0] };
    case 'freeRoads': return { type: 'finishRoads' };
    default: return { type: 'endTurn' };
  }
}
