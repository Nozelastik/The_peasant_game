// Every number and list that defines a game mode lives here. Only the maps of A Sailor's Tale have their own file, scenarios.js.
// To add a mode: copy an entry in MODES, change what you need, done.
// The rules (rules.js) never mention a mode by name.

import { SEA, SCENARIOS, isSea } from './scenarios.js';

export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
export const DEV_TYPES = ['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly', 'victoryPoint'];
export const MIN_PLAYERS = 3, MAX_PLAYERS = 6;
export const COLOURS = ['red', 'blue', 'orange', 'green', 'white', 'purple'];
export const coloursFor = max => COLOURS.slice(0, max > 4 ? 6 : 4);      // the last two only come out for 5 or 6 players

export const COSTS = {
  road: { wood: 1, brick: 1 },
  ship: { wood: 1, sheep: 1 },       // A Sailor's Tale
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { ore: 3, wheat: 2 },
  dev: { sheep: 1, wheat: 1, ore: 1 },
  knight: { sheep: 1, ore: 1 },      // expansion: recruit a knight, or train one
  wake: { wheat: 1 },                // expansion: feed a sleeping knight
};

// Switch any of these to false to play without it.
const HOUSE = {
  doubles: true,          // a double is rolled again; the third in one turn costs everyone half their cards
  friendlyRobber: true,   // the first 7 of the game is rolled again
  twelveIsTwo: true,      // with exactly 4 players, 2 and 12 are the same number (the 5-6 player map has two of each)
  roadAmendment: true,    // after placement, each player may move one road
  extortion: true,        // sell your mercy before moving the robber
  desertGift: true,       // robber sent to the desert: take a resource instead of stealing
  suburbs: true,          // you may settle right next to your own cities, unless two of them touch
  fortune: true,          // a double makes whoever rolled it draw a fortune card, see fortune.js. Also a choice at setup
};

// The first-game setup of the 2025 French edition: land, numbers, harbours, and where each colour starts.
// One change, to make the four colours more even: the 8 and the 11 at the top have changed places, and so have the 6 and the 9 at the bottom left.
// The rulebook has [8, 11, 6, 3, 4, 9, 10, 5, 12, 11, 5, 2, 9, 4, 8, 6, 3, 10], and leaves white (our green) out with three players.
const TERRAIN = [
  'desert', 'wheat', 'sheep',
  'brick', 'sheep', 'wood', 'ore',
  'wood', 'wheat', 'brick', 'wood', 'sheep',
  'wheat', 'brick', 'ore', 'wood',
  'ore', 'wheat', 'sheep',
];
const NUMBERS = [11, 8, 6, 3, 4, 9, 10, 5, 12, 11, 5, 2, 6, 4, 8, 9, 3, 10];
// Every starting settlement sits on the top corner of a hex: [hex, road direction].
// The first of each pair pays the starting resources. The last colour sits out when fewer than four play: without red, the other three are the most even.
const START = {
  blue: [[17, 'left'], [15, 'left']],
  orange: [[8, 'left'], [10, 'up']],
  green: [[13, 'left'], [18, 'left']],      // white in the rulebook
  red: [[5, 'left'], [16, 'left']],
};

// The first-game setup for 5 or 6 players, as printed in the 2025 French extension. One change here too, to make the colours
// more even: the 2 and 3 on two wheat hexes have changed places, and so have the 9 and the 8 at the bottom.
// The extension has [10, 6, 6, 2, 9, 11, 3, 11, 5, 10, 4, 5, 4, 6, 3, 8, 12, 10, 2, 4, 11, 8, 3, 9, 5, 9, 12, 8].
const BIG = {
  terrain: [
    'brick', 'sheep', 'desert',
    'brick', 'wheat', 'ore', 'brick',
    'wood', 'ore', 'wood', 'wheat', 'sheep',
    'desert', 'sheep', 'wheat', 'ore', 'sheep', 'wheat',
    'wood', 'ore', 'sheep', 'brick', 'wood',
    'wood', 'wheat', 'wood', 'wheat',
    'brick', 'sheep', 'ore',
  ],
  numbers: [10, 6, 6, 3, 9, 11, 3, 11, 5, 10, 4, 5, 4, 6, 3, 8, 12, 10, 2, 4, 11, 8, 2, 8, 5, 9, 12, 9],
  ports: ['any', 'sheep', 'any', 'any', 'brick', 'sheep', 'wood', 'any', 'wheat', 'any', 'ore'],
  portSpots: [[0, 5], [1, 0], [6, 0], [17, 1], [22, 2], [29, 1], [28, 2], [27, 3], [23, 4], [12, 3], [7, 4]],
  // [hex, corner, hex of the road, side of the road], numbered as in geometry.js. The first pays the starting resources.
  start: {
    red: [[19, 0, 19, 5], [7, 0, 7, 0]],
    blue: [[21, 0, 15, 1], [22, 1, 22, 0]],
    orange: [[20, 0, 20, 5], [23, 3, 23, 2]],
    green: [[8, 2, 8, 1], [0, 1, 0, 1]],
    white: [[15, 0, 9, 1], [6, 2, 6, 2]],
    purple: [[25, 0, 25, 0], [26, 3, 26, 3]],
  },
};

const PEASANT = {
  name: 'Peasant',
  blurb: 'The beginner setup. Map, settlements and roads are laid out for you, and colours are drawn at random.',
  terrain: TERRAIN,           // row by row, 3-4-5-4-3
  numbers: NUMBERS,           // handed out in the same order, skipping desert
  shuffleBoard: false,
  start: START,               // null: players choose their own spots
  ports: ['any', 'sheep', 'any', 'any', 'brick', 'wood', 'any', 'wheat', 'ore'],   // clockwise from the top left
  portSpots: [[0, 5], [1, 0], [6, 0], [11, 1], [15, 2], [17, 2], [16, 3], [12, 4], [3, 4]],   // [hex, side], as in geometry.js
  limits: { road: 15, settlement: 5, city: 4 },
  victoryPoints: 12,
  house: HOUSE,
  handLimit: 7,               // more than this on a 7 and you discard half
  longestRoadMin: 5,
  largestArmyMin: 3,
  // [3-4 players, 5-6 players]
  bankPerResource: [19, 24],
  deck: [
    { knight: 14, roadBuilding: 2, yearOfPlenty: 2, monopoly: 2, victoryPoint: 5 },
    { knight: 20, roadBuilding: 3, yearOfPlenty: 3, monopoly: 3, victoryPoint: 5 },
  ],
  big: BIG,                   // what replaces the lines above for 5 or 6 players
};

export const MODES = {
  peasant: PEASANT,
  knight: {
    ...PEASANT,
    name: 'Knight',
    blurb: 'For experts. Land, numbers and harbours are shuffled every game.',
    shuffleBoard: true,
    start: null,
    big: { ...BIG, start: null },
  },
};

// The expansion "The King's Revenge": the knights and the attack of Cities & Knights, without its commodities and progress cards.
// It can be laid over either mode. Only what differs from the base game is listed here.
const REVENGE = {
  victoryPoints: 13,
  // One of your two starting settlements is a city, so there is something to defend. When you place them yourself it is
  // the second; on the fixed map, it is this one of the pairs in START.
  startCity: { red: 0, blue: 0, orange: 1, green: 1 },      // chosen by simulation: the fairest of the 16 combinations
  largestArmyMin: null,       // no Largest Army: knights are pieces now, and medals take its place
  ranks: [2, 2, 2],           // each player's knights of rank 1, 2 and 3
  topRankCities: 2,           // cities you need to train a knight to rank 3 (Cities & Knights asks for a Fortress, which needs commodities)
  // The fleet lands after 7 ships; 3 of the 6 sides of its die show one. Until it has landed once, nobody can move the robber.
  raid: { steps: 7, ships: 3, robberWaits: true },
};

// What was chosen when the game was set up. Older saved games have no options: these are theirs.
export const OPTIONS = { raid: false, fortune: true };
// sea: which map of A Sailor's Tale is played. It is a game of its own: the four printed maps have official rules only, no
// expansion anywhere. In the open world each of these house rules is a choice (house: { doubles: true, … }), and so are fortune
// cards, which need the doubles. The desert rule is missing because that world has no desert.
export const SEA_HOUSE = ['doubles', 'friendlyRobber', 'twelveIsTwo', 'roadAmendment', 'extortion', 'suburbs'];
export const cleanOptions = o => {
  if (typeof o?.sea !== 'string' || !isSea(o.sea)) return { raid: o?.raid === true, fortune: o?.fortune !== false };
  if (!SCENARIOS[o.sea].world) return { raid: false, fortune: false, sea: o.sea };
  const house = Object.fromEntries(SEA_HOUSE.map(k => [k, o.house?.[k] === true]));
  return { raid: false, fortune: o.fortune === true && house.doubles, sea: o.sea, house };
};
// How many can play what was chosen.
export const maxFor = o => (o?.sea ? SEA.players[1] : o?.raid ? 4 : MAX_PLAYERS);
export const minFor = o => (o?.sea ? SEA.players[0] : MIN_PLAYERS);
export const modeFor = (mode, o) => (o?.sea && SCENARIOS[o.sea].world ? 'knight' : mode);      // the open world is never printed anywhere
const seaRules = (mode, { sea: id, house, fortune }) => ({
  ...MODES[mode], start: null, terrain: null, numbers: null, ports: null, portSpots: null, big: null,
  limits: { ...PEASANT.limits, ship: SEA.ships }, victoryPoints: SCENARIOS[id].points, house: { ...Object.fromEntries(Object.keys(HOUSE).map(k => [k, false])), ...house, fortune }, sea: SCENARIOS[id],
});
// Whether colours and houses are laid out by the map itself.
export const drawnByLot = (mode, options) => !!rulesFor(mode, options).start;
const made = {};
export function rulesFor(mode, options, big = false) {
  const o = cleanOptions(options), key = `${mode}.${o.raid}.${o.fortune}.${big}.${o.sea || ''}.${SEA_HOUSE.map(k => +!!o.house?.[k]).join('')}`;
  if (!made[key] && o.sea) made[key] = seaRules(mode, o);
  if (!made[key]) {
    const base = { ...MODES[mode], ...(big && MODES[mode].big) }, over = o.raid ? REVENGE : {};
    made[key] = { ...base, ...over, house: { ...base.house, fortune: base.house.fortune && o.fortune } };
  }
  return made[key];
}

// The longest name a winner may give a sheep. It has to fit on the tag on her card.
export const SHEEP_NAME = 12;
