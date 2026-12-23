// Every number and list that defines a game mode lives here.
// To add a mode: copy an entry in MODES, change what you need, done.
// The rules (rules.js) never mention a mode by name.

export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
export const DEV_TYPES = ['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly', 'victoryPoint'];
export const COLOURS = ['red', 'blue', 'ochre', 'green', 'white', 'purple'];

export const COSTS = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { ore: 3, wheat: 2 },
  dev: { sheep: 1, wheat: 1, ore: 1 },
};

const TERRAIN = [
  'wood', 'sheep', 'wheat',
  'brick', 'wood', 'ore', 'sheep',
  'wood', 'wheat', 'brick', 'desert', 'ore',
  'sheep', 'wheat', 'wood', 'ore',
  'sheep', 'wheat', 'brick',
];
const NUMBERS = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];

const PEASANT = {
  name: 'Peasant',
  blurb: 'The classic scramble on the charted island. Same map every time.',
  terrain: TERRAIN,           // row by row, 3-4-5-4-3
  numbers: NUMBERS,           // handed out in the same order, skipping desert
  shuffleBoard: false,
  ports: ['any', 'wheat', 'ore', 'any', 'sheep', 'any', 'any', 'brick', 'wood'],
  limits: { road: 15, settlement: 5, city: 4 },
  victoryPoints: 10,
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
  // PROVISIONAL. See docs/KNIGHT-MODE.md: these are assumptions, not final rules.
  knight: {
    ...PEASANT,
    name: 'Knight',
    blurb: 'Provisional rules: the island is shuffled every game and the deck holds six more knights.',
    shuffleBoard: true,
    deck: PEASANT.deck.map(d => ({ ...d, knight: d.knight + 6 })),
  },
};
