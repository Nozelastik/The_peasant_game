// Every number and list that defines a game mode lives here.
// To add a mode: copy an entry in MODES, change what you need, done.
// The rules (rules.js) never mention a mode by name.

export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
export const DEV_TYPES = ['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly', 'victoryPoint'];
export const MAX_PLAYERS = 4;      // the 5-6 player bank and deck sizes below are kept for later
export const COLOURS = ['red', 'blue', 'orange', 'green'];

export const COSTS = {
  road: { wood: 1, brick: 1 },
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
  twelveIsTwo: true,      // with a full table, 2 and 12 are the same number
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

const PEASANT = {
  name: 'Peasant',
  blurb: 'The beginner setup. Map, settlements and roads are laid out for you, and colours are drawn at random.',
  terrain: TERRAIN,           // row by row, 3-4-5-4-3
  numbers: NUMBERS,           // handed out in the same order, skipping desert
  shuffleBoard: false,
  start: START,               // null: players choose their own spots
  ports: ['any', 'sheep', 'any', 'any', 'brick', 'wood', 'any', 'wheat', 'ore'],   // clockwise from the top left
  limits: { road: 15, settlement: 5, city: 4 },
  victoryPoints: 12,
  house: HOUSE,
  handLimit: 7,               // more than this on a 7 and you discard half
  longestRoadMin: 5,
  largestArmyMin: 3,
  // [2-4 players, 5-6 players]
  bankPerResource: [19, 24],
  deck: [
    { knight: 14, roadBuilding: 2, yearOfPlenty: 2, monopoly: 2, victoryPoint: 5 },
    { knight: 20, roadBuilding: 3, yearOfPlenty: 3, monopoly: 3, victoryPoint: 5 },
  ],
};

export const MODES = {
  peasant: PEASANT,
  knight: {
    ...PEASANT,
    name: 'Knight',
    blurb: 'For experts. Land, numbers and harbours are shuffled every game.',
    shuffleBoard: true,
    start: null,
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
export const cleanOptions = o => ({ raid: o?.raid === true, fortune: o?.fortune !== false });
const made = {};
export function rulesFor(mode, options) {
  const o = cleanOptions(options), key = `${mode}.${o.raid}.${o.fortune}`;
  if (!made[key]) {
    const base = MODES[mode], over = o.raid ? REVENGE : {};
    made[key] = { ...base, ...over, house: { ...base.house, fortune: base.house.fortune && o.fortune } };
  }
  return made[key];
}
