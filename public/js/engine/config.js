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
};
export const FORTUNE_COST = ['wheat', 'wood'];      // one card, of either kind

// Switch any of these to false to play without it.
const HOUSE = {
  doubles: true,          // a double is rolled again; the third in one turn costs everyone half their cards
  friendlyRobber: true,   // the first 7 of the game is rolled again
  twelveIsTwo: true,      // with a full table, 2 and 12 are the same number
  roadAmendment: true,    // after placement, each player may move one road
  extortion: true,        // sell your mercy before moving the robber
  desertGift: true,       // robber sent to the desert: take a resource instead of stealing
  suburbs: true,          // you may settle right next to your own cities, unless two of them touch
  fortune: true,          // the fortune deck, see fortune.js
  fortunePerTurn: 2,
};

// The first-game setup of the 2025 French edition: land, numbers, harbours, and where each colour starts.
const TERRAIN = [
  'desert', 'wheat', 'sheep',
  'brick', 'sheep', 'wood', 'ore',
  'wood', 'wheat', 'brick', 'wood', 'sheep',
  'wheat', 'brick', 'ore', 'wood',
  'ore', 'wheat', 'sheep',
];
const NUMBERS = [8, 11, 6, 3, 4, 9, 10, 5, 12, 11, 5, 2, 9, 4, 8, 6, 3, 10];
// Every starting settlement sits on the top corner of a hex: [hex, road direction].
// The first of each pair pays the starting resources.
const START = {
  red: [[5, 'left'], [16, 'left']],
  blue: [[17, 'left'], [15, 'left']],
  orange: [[8, 'left'], [10, 'up']],
  green: [[13, 'left'], [18, 'left']],      // white in the rulebook; sits out when fewer than four play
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
