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
// Every word of the expansion. Rename the enemy here and nowhere else.
export const RAID = {
  name: "The King's Revenge", blurb: 'Build knights, feed them, fight with them. When the fleet lands, the weakest defender loses a city.',
  fleet: "The King's fleet", lands: "The King's fleet lands!", held: 'The King goes home empty-handed', lost: "The King's men break through",
  choose: 'You did the least to defend the island. Choose the city that falls.', nothing: 'They found nothing worth taking.', tired: 'Every knight goes to bed hungry. The fleet sails home, for now.',
  medal: 'Medal for defending the island', flee: 'Your knight was pushed off his corner. Choose where he goes.', waits: 'The robber waits for the fleet. He stays put.',
  cards: { knight: 'A knight joins you for free. Place him on the board, already fed, or train one you have for free.' },
  rules: r => [
    'The King wants his peasants back. Every throw includes a third die: on a ship, his fleet comes one step closer.',
    `After ${r.raid.steps} ships it lands, before anyone collects. It is as strong as there are cities on the island, whoever owns them.`,
    'Against it stand all knights who are awake. If they are at least as strong, the island holds. The best defender gets a medal worth 1 VP; if several are equal, each takes a development card.',
    'If they are weaker, whoever defended least loses a city: it shrinks to a settlement. Equals lose together. Players without a city are skipped.',
    'After a landing every knight falls asleep, and the fleet starts over.',
    `Recruit a knight on any free corner your roads reach, even right next to a building. He starts at rank 1. Train him once per turn, up to rank ${r.ranks.length}. His rank is his strength. You have ${r.ranks[0]} knights of each rank, and rank ${r.ranks.length} takes ${r.topRankCities} cities.`,
    'He sleeps, and counts for nothing, until you feed him 1 wheat. Training does not wake him.',
    'A knight you fed on an earlier turn can do one thing, after you have rolled. Then he falls asleep.',
    ['Move along your own roads to a free corner. He passes your own pieces, but nobody else\'s.', 'Push an opponent\'s knight of a lower rank off his corner. The owner moves him along their own roads. If there is no room, he goes home.', 'Chase the robber away, if he stands next to him. You move the robber and steal.'],
    'A knight blocks, even asleep. Opponents cannot build a road past him or a settlement on his corner, and he cuts their Longest Road. To get between two of their roads, one of yours must lead there.',
    'You cannot settle on your own knight either. Move him first.',
    'Nobody moves the robber until the fleet has landed once. A 7 still costs big hands half their cards.',
    'You start with a settlement and a city. A Knight card is a free knight, already fed, or a free lesson. There is no Largest Army.',
  ],
};
// The words of A Sailor's Tale.
export const SAIL = {
  gold: 'Take your pick from the gold river.', nowhere: 'A ship needs open water next to one of your buildings or ships, away from the pirate.',
  stuck: 'Only the last ship of a line that leads nowhere yet can move. Not one you built this turn, and not one next to the pirate.',
  tokens: 'VP for settling islands where you did not start',
  found: { sea: 'More water. Lots of it.', gold: 'Gold! There is gold in that river!' },
  cards: { knight: 'Move the robber or the pirate and steal a card from someone next to him. Counts toward the Largest Army.', roadBuilding: 'Build two roads, two ships, or one of each, for free.' },
  rules: [
    'A ship costs 1 wood and 1 sheep and lies on the edge of a sea hex, coasts included. It starts at one of your buildings or goes on from one of your ships.',
    'Roads and ships never join directly: there has to be a building of yours between them. Both count toward the Longest Road.',
    'Where a line of ships reaches land you can settle, and go on by road or by ship.',
    'Once per turn you may move one ship: the last of a line that does not yet link two of your buildings. Not one you built this turn.',
    'On a 7 or with a Knight, move the robber or the pirate. The pirate stays at sea. He steals from somebody with a ship on his hex, and no ship can be built there, or moved there or away, while he is around.',
    'The gold river pays cards of your choice: 1 for a settlement, 2 for a city.',
    'A ship on the shore shows as a port in your colour, a ship on open water as a boat. The rules are the same for both.',
  ],
  official: 'Official rules only. The house rules and fortune cards of the base game are not used here.',
};
// The house rules you can switch on or off in the New World: name, and what it does.
export const HOUSE_RULES = {
  doubles: ['Doubles', 'A double is rolled again. The third one in a turn pays nothing and costs everyone half their cards.'],
  friendlyRobber: ['Polite robber', 'The first 7 of the game does not count: roll again.'],
  twelveIsTwo: ['2 is also 12', 'Four players only: a 2 or a 12 pays both numbers.'],
  roadAmendment: ['Second thoughts', 'After placement, everyone may move one road.'],
  extortion: ['Extortion', 'Before moving the robber or the pirate, sell your mercy for a card.'],
  suburbs: ['Suburbs', 'You may settle right next to your own cities, unless two of them already touch. Leaves less reason to sail.'],
};
export const devText = (rules, type) => (rules.raid && RAID.cards[type]) || (rules.sea && SAIL.cards[type]) || DEV[type].text;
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
    ship: pick([`${n(e.p)} launches a ship. It floats, mostly.`, `${n(e.p)} launches a ship.`]),
    settlement: pick([`${n(e.p)} raises a settlement. The roof is optimistic.`, `${n(e.p)} raises a settlement.`]),
    city: pick([`${n(e.p)} builds a city. It has a second chicken.`, `${n(e.p)} upgrades to a city.`]),
  })[e.type],
  port: (e, n) => `${n(e.p)} puts up a harbour${e.type === 'any' ? '' : ` for ${RES_NAME[e.type]}`}.`,
  shipMoved: (e, n) => `${n(e.p)} moves a ship. The crew was not asked.`,
  pirate: (e, n) => `${n(e.p)} points the pirate at somebody.`,
  reveal: (e, n) => (e.terrain === 'sea' ? `${n(e.p)} sails into the fog and finds water.` : `${n(e.p)} sails into the fog and finds ${e.terrain === 'gold' ? 'gold' : RES_NAME[e.terrain]}.`),
  isle: (e, n) => `${n(e.p)} settles a new island: ${e.n} VP more.`,
  gold: (e, n) => `The river owes ${n(e.p)} ${e.n} card${e.n > 1 ? 's' : ''}.`,
  goldTaken: (e, n) => `${n(e.p)} fishes ${listRes(e.res)} out of the river.`,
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
  double: (e, n) => (e.fortune ? `A double! ${n(e.p)} tempts fortune, then rolls again.` : `A double! ${n(e.p)} rolls again.`),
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
  knight: (e, n) => (e.how === 'train' ? `${n(e.p)}'s knight learns which end of the sword to hold.` : `${n(e.p)} finds a knight. He brings his own bucket.`),
  wake: (e, n) => `${n(e.p)} feeds a knight. He is awake, and wants more.`,
  chase: (e, n) => `${n(e.p)}'s knight chases the robber off, then needs a lie-down.`,
  knightMoved: (e, n) => (e.pushed === null ? `${n(e.p)}'s knight goes for a walk. It takes it out of him.` : `${n(e.p)}'s knight pushes ${n(e.pushed)}'s off the corner. Nobody saw who started it.`),
  knightFled: (e, n) => (e.to === null ? `${n(e.p)}'s knight has nowhere left to stand and goes home.` : `${n(e.p)}'s knight finds another corner.`),
  robberWaits: () => 'The robber is waiting for the King\'s fleet. He stays put.',
  raid: (e, n) => { const l = x => x.map(n).join(' and '), odds = `${e.force} against ${e.each.reduce((a, b) => a + b, 0)}`; return e.held ? `The King's fleet lands, ${odds}. The island holds.${e.heroes.length === 1 ? ` ${l(e.heroes)} gets a medal.` : ''}` : `The King's fleet lands, ${odds}, and breaks through.${e.losers.length ? ` ${l(e.losers)} did the least.` : ''}`; },
  raidCard: (e, n) => `${n(e.p)} gets a development card for bravery.`,
  cityLost: (e, n) => `One of ${n(e.p)}'s cities falls. A settlement is left.`,
  drought: e => `${FORTUNE[e.card].name}. No ${RES_NAME[e.res]} for the next ${e.n} ${e.unit}.`,
  droughtOver: e => (e.res === 'sheep' ? 'The sheep are back on their feet.' : `The ${RES_NAME[e.res]} is back to normal.`),
  blackmail: (e, n) => `${n(e.p)} knows what the robber has been up to, and blackmails ${n(e.from)}.`,
  useKept: (e, n) => ({ lord: `${n(e.p)} calls in a favour. Cheap labor turns two settlements into cities.`, taxes: `${n(e.p)}'s knights sail home with the tax money.` })[e.card],
  take: (e, n) => `${n(e.p)} takes ${listRes(e.res)}.`,
  lose: (e, n) => `${n(e.p)} loses ${listRes(e.res)}.`,
  award: (e, n) => (e.p === null ? `Nobody holds the ${AWARD[e.award]} any more.` : `${n(e.p)} takes the ${AWARD[e.award]}${e.from === null ? '' : ` from ${n(e.from)}`}.`),
  win: (e, n) => `${n(e.p)} rules the island. Meet the new lord.`,
};
