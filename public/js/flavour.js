// All the words. Change the jokes here; nothing else depends on them.

export const NARRATION = [
  'In the Year of Our Lord, Seventeen Hundred and Seventy-Four, the harvest failed. The fields withered, the granaries emptied, and the people starved.',
  'Their lords feasted while the peasants suffered. And so, the people rose.',
  'Across the sea, rumours spoke of an island: fertile, wealthy, and free from kings.',
  'The peasants fled to claim it. That island lies before thee.',
  'Build thy roads. Raise thy settlements. Claim thy fortune.',
  'This is thy island. This is thy conquest.',
];
// When each line starts in assets/narration/proclamation.mp3, in seconds, and when the recording ends.
export const NARRATION_AT = [0.3, 10.9, 17.05, 24.5, 29.6, 33.7, 37.5];
// Speed at which the words of each line appear, in ms per word. The last three hurry you along.
export const NARRATION_PACE = [330, 330, 330, 95, 95, 95];
export const DEFAULT_NAMES = ['Mudwick', 'Greta Turnip', 'Old Osric', 'Bellow Anne', 'Piers the Damp', 'Widow Crumb'];
export const DEFAULT_ROOM = 'The Damp Assembly';

import { FORTUNE } from './engine/fortune.js';
export const RES_NAME = { wood: 'wood', brick: 'brick', sheep: 'sheep', wheat: 'wheat', ore: 'ore' };
export const DEV = {
  knight: { name: 'Knight', note: 'He owns the bucket. The pig is on loan.', text: 'Move the robber and steal a card from someone next to him. Counts toward the Largest Army.' },
  roadBuilding: { name: 'Road Building', note: 'Two roads, no wages, one flattened toe.', text: 'Build up to two roads for free.' },
  yearOfPlenty: { name: 'Year of Plenty', note: 'Take two resources before anyone counts.', text: 'Take any two resources from the bank.' },
  monopoly: { name: 'Monopoly', note: 'Mine. Also yours. Especially yours.', text: 'Name a resource. Everyone else hands over all of theirs.' },
  victoryPoint: { name: 'Victory Point', note: 'The people have spoken. They chose a turnip.', text: 'Worth one point. Nobody sees it, and your VP count does not show it, until the game ends. It counts by itself.' },
};
export const AWARD = { longestRoad: 'Longest Road', largestArmy: 'Largest Army' };

const pick = l => l[Math.floor(Math.random() * l.length)];
export const listRes = res => Object.entries(res).filter(([, n]) => n).map(([r, n]) => `${n} ${RES_NAME[r]}`).join(', ');
const ROLL = { 2: ['Two. A pathetic number.'], 3: ['Three. The goat rolled better.'], 12: ['Twelve. Someone mark the calendar.'], 7: ['Seven. The robber stirs. Hide your turnips.', 'Seven. A cold wind, and a man with a sack.'] };

// Log lines. n(i) gives a player's name.
export const LOG = {
  start: () => 'Lots are drawn. The boats scrape ashore.',
  setupTurn: (e, n) => `${n(e.p)} looks for somewhere dry.`,
  turn: (e, n) => pick([`${n(e.p)}'s turn.`, `${n(e.p)} shuffles forward.`, `All eyes on ${n(e.p)}.`]),
  dice: (e, n) => { const t = e.d[0] + e.d[1]; return `${n(e.p)} rolls ${t}. ${ROLL[t] ? pick(ROLL[t]).replace(/^\w+\. /, '') : ''}`.trim(); },
  gain: (e, n) => `${n(e.p)} gathers ${listRes(e.res)}.`,
  nothing: () => pick(['Nobody gets anything. As usual.', 'The land provides nothing. Typical.']),
  bankEmpty: e => `The bank is out of ${RES_NAME[e.res]}. Complaints may be addressed to the sea.`,
  discard: (e, n) => `${n(e.p)} throws away ${listRes(e.res)}.`,
  robber: (e, n) => `${n(e.p)} sends the robber elsewhere.`,
  steal: (e, n) => `${n(e.p)} steals ${e.res ? RES_NAME[e.res] : 'a card'} from ${n(e.from)}.`,
  noSteal: () => 'The robber finds nobody worth robbing.',
  build: (e, n) => ({
    road: pick([`${n(e.p)} builds a road. It mostly goes somewhere.`, `${n(e.p)} builds a road.`]),
    settlement: pick([`${n(e.p)} raises a settlement. The roof is optimistic.`, `${n(e.p)} raises a settlement.`]),
    city: pick([`${n(e.p)} builds a city. It has a second chicken.`, `${n(e.p)} upgrades to a city.`]),
  })[e.type],
  buyDev: (e, n) => `${n(e.p)} draws a development card.`,
  playDev: (e, n) => `${n(e.p)} plays ${DEV[e.card].name}.`,
  plenty: (e, n) => `${n(e.p)} takes ${listRes(e.res)} from the bank.`,
  monopoly: (e, n) => { const t = e.taken.reduce((a, b) => a + b, 0); return t ? `${n(e.p)} seizes all the ${RES_NAME[e.res]}: ${t} in total.` : `${n(e.p)} demands ${RES_NAME[e.res]}. Nobody has any. Awkward.`; },
  bankTrade: (e, n) => `${n(e.p)} gives the bank ${e.rate} ${RES_NAME[e.give]} for 1 ${RES_NAME[e.get]}.`,
  offer: (e, n) => `${n(e.p)} offers ${listRes(e.give)} for ${listRes(e.want)}${e.to === null ? '' : ` to ${n(e.to)}`}.`,
  willing: (e, n) => `${n(e.p)} would take that deal.`,
  decline: (e, n) => `${n(e.p)} declines ${n(e.from)}'s offer.`,
  offerDead: (e, n) => `Nobody wants ${n(e.p)}'s offer.`,
  cancelOffer: (e, n) => `${n(e.p)} withdraws the offer.`,
  trade: (e, n) => `${n(e.p)} and ${n(e.with)} trade ${listRes(e.give)} for ${listRes(e.want)}.`,
  friendly: (e, n) => `The robber is still being polite: the first 7 of the game does not count. ${n(e.p)} rolls again.`,
  double: (e, n) => `A double! ${n(e.p)} rolls again.`,
  tripleDouble: (e, n) => `Three doubles in one turn. ${n(e.p)} has angered something. Everyone loses half their cards.`,
  amendTurn: (e, n) => `${n(e.p)} may move one road.`,
  amend: (e, n) => `${n(e.p)} moves a road and denies it was ever there.`,
  extort: (e, n) => `${n(e.p)} to ${n(e.to)}: “Nice land. One ${RES_NAME[e.want]} and the robber stays off it.”`,
  extortPaid: (e, n) => `${n(e.p)} pays ${n(e.to)} 1 ${RES_NAME[e.want]} to be left alone.`,
  extortRefused: (e, n) => `${n(e.p)} tells ${n(e.to)} where to put the robber.`,
  extortDropped: (e, n) => `${n(e.p)} thinks better of extorting ${n(e.to)}.`,
  desertGift: (e, n) => `${n(e.p)} sends the robber to the desert and finds ${listRes(e.res)} there.`,
  fortune: (e, n) => (!e.card || FORTUNE[e.card].keep ? `${n(e.p)} draws a fortune card and keeps it.` : `${n(e.p)} draws a fortune card. ${FORTUNE[e.card].text}`),
  choice: (e, n) => ({
    sorcerer: { no: `${n(e.p)} walks past the sorcerer.`, bad: `${n(e.p)} trusts the sorcerer. It was a bad spell.`, good: `${n(e.p)} trusts the sorcerer. Good call.` },
    beach: { no: `${n(e.p)} stays home and hates the sun.`, bad: `${n(e.p)} goes to the beach with the door unlocked.`, good: `${n(e.p)} goes to the beach and comes back with a stray sheep.` },
  })[e.card][e.answer],
  roadLost: (e, n) => `The earth swallows one of ${n(e.p)}'s roads.`,
  townLost: (e, n) => (e.was === 'city' ? `The plague shrinks one of ${n(e.p)}'s cities to a settlement.` : `The plague empties one of ${n(e.p)}'s settlements.`),
  drought: e => `${FORTUNE[e.card].name}. No ${RES_NAME[e.res]} for the next ${e.n} ${e.unit}.`,
  droughtOver: e => (e.res === 'sheep' ? 'The sheep are back on their feet.' : `The ${RES_NAME[e.res]} is back to normal.`),
  blackmail: (e, n) => `${n(e.p)} knows what the robber has been up to, and blackmails ${n(e.from)}.`,
  useKept: (e, n) => ({ lord: `${n(e.p)} calls in a favour. Cheap labor turns two settlements into cities.`, taxes: `${n(e.p)}'s knights sail home with the tax money.` })[e.card],
  take: (e, n) => `${n(e.p)} takes ${listRes(e.res)}.`,
  lose: (e, n) => `${n(e.p)} loses ${listRes(e.res)}.`,
  award: (e, n) => (e.p === null ? `Nobody holds the ${AWARD[e.award]} any more.` : `${n(e.p)} takes the ${AWARD[e.award]}${e.from === null ? '' : ` from ${n(e.from)}`}.`),
  win: (e, n) => `${n(e.p)} rules the island. Meet the new lord.`,
};
