// The maps of "A Sailor's Tale", as printed in the 2025 French edition. Only data: the rules are in sea.js and rules.js.
//
// One string per row of tiles, top to bottom. A tile is a letter and its number:
//   w wood   b brick   s sheep   h wheat   o ore   g gold river   d desert   . sea   ? face down until somebody gets there
// A star marks the red zone of the book: land that lies apart, where nobody starts.
// ports: 'row,tile side type', both counted from 1. pirate: [row, half], the border hex he starts on: rows from 0 (the top row
// of tiles), half hexes from the left. robber: 'desert', or '12' for the tile with that number.

export const SEA = {
  name: 'A Sailor\'s Tale',
  blurb: 'Ships, a pirate, and islands to claim.',
  players: [3, 4],
  ships: 15,
};

export const SCENARIOS = {
  world: {
    name: 'The New World',
    blurb: 'The open world. A new archipelago every game: settle where you like, sail where you like.',
    // The rulebook: 1 VP per new island, first to 12. Here 2 VP, as on the other maps, and first to 13. With one island you
    // still need 11 VP from elsewhere, just like in the book, and those who stay at home need one more.
    points: 13, bonus: 2, robber: '12',
    note: 'The first settlement on each island where you did not start is worth 2 VP more.',
    // everything is drawn at random, and the players place the harbours
    // home: smallest and largest size of the biggest island. The smaller it is, the sooner people have to sail.
    // isles: how many islands. crumbs: how many of them may be a single tile.
    world: {
      home: [8, 12], isles: [3, 5], crumbs: 1,
      tiles: { '.': 19, b: 4, w: 5, s: 5, h: 5, o: 4 },
      tokens: [2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12],
      ports: ['wood', 'brick', 'sheep', 'wheat', 'ore', 'any', 'any', 'any', 'any', 'any'],
    },
  },
  shores: {
    name: 'New Shores',
    blurb: 'One big island to start on, small ones across the water. The best first voyage.',
    points: 14, bonus: 2, start: 'main', robber: 'desert',
    note: 'Everyone starts on the big island. The first settlement on each small island is worth 2 VP more.',
    3: {
      robber: '12', pirate: [3, 11],
      rows: ['b12* g5* .* .*', '. . . s4* o9*', '. h4 s6 . h3* .*', 's2 o5 w10 . g4*', 'b8 s10 s9 w8 . .*', 'h11 o3 b11 . o8*', 'h6 w5 . b10*'],
      ports: ['3,2 W wheat', '3,3 E any', '5,4 NE sheep', '5,1 NW ore', '5,1 SW any', '7,1 W brick', '7,2 SW wood', '7,2 E any'],
    },
    4: {
      pirate: [3, 13],
      rows: ['o8* s11* .* g4* .*', '. . . . b5* o2*', '. s5 w6 o4 . w9* .*', 'h12 b11 h3 s9 . g10*', 'b6 w10 d h11 w5 . .*', 'o3 s4 b9 s8 . b3*', 'h8 w2 o10 . h6*'],
      ports: ['3,2 W any', '3,4 NW ore', '4,4 NE any', '5,1 NW sheep', '5,1 SW brick', '7,1 W any', '7,2 SW wood', '7,3 E any', '5,5 SE wheat'],
    },
  },
  islands: {
    name: 'The Four Islands',
    blurb: 'Four islands and no mainland. Start on one or two, then go and bother the others.',
    points: 13, bonus: 2, robber: '12',
    note: 'Start on one or two islands. The first settlement on each of the others is worth 2 VP more.',
    3: {
      pirate: [7, 5],
      rows: ['. . h4 s3', 'o4 w9 . h9 b5', 's6 o10 . w8 b11 .', '. . . . .', 'h11 o8 w3 . b10 b6', 'w5 s9 . o2 h5', 's12 . . .'],
      ports: ['3,1 NW any', '2,2 SE ore', '2,5 NE any', '3,5 SW brick', '5,1 NE wood', '5,1 SW any', '6,2 SE sheep', '6,4 NW any', '5,6 SE wheat'],
    },
    4: {
      pirate: [7, 5],
      rows: ['s8 . w9 w11', 'b10 . o3 h12 s5', 'h5 w3 . b5 o10 .', '. . w6 . .', 'b4 s9 . . w9 s11', 'h6 o4 b2 . o8', 's10 h11 . h4'],
      ports: ['2,1 W wheat', '3,1 SE any', '4,3 NW any', '2,5 SE wood', '5,6 NW ore', '5,1 SW brick', '6,2 NE any', '7,1 W sheep', '5,6 SE any'],
    },
  },
  fog: {
    name: 'Into the Fog',
    blurb: 'Half the map lies face down. Sail there to find out whether it was worth it.',
    points: 12, bonus: 0, robber: '12', redsMayTouch: true,
    note: 'A ship or road that reaches a hidden tile turns it over. If it is land, you take one card of what it makes.',
    3: {
      pirate: [6, 12],
      rows: ['? ? . b6 w11', '? ? ? . w5 h3', '. . . ? . s8 s9', 'w6 s5 . ? . o4', '. b11 w9 . ? . .', '. o8 h10 . ? ?', '. s12 . ? ?'],
      ports: ['1,4 NE any', '1,5 E sheep', '3,7 NE wheat', '4,6 E any', '4,1 SW ore', '5,2 SW wood', '7,2 W any', '6,3 SE brick'],
      hidden: '. . g g b b w s h h o o', tokens: [3, 3, 4, 5, 6, 8, 9, 10, 11, 12],
    },
    4: {
      pirate: [7, 9],
      rows: ['? . b4 h10 o3', '? ? . s9 w6 b12', '. . ? . . s10 o8', 'o3 . ? ? . h11', 'h6 w4 . ? ? . w5', 'b9 s8 . ? ? .', 's2 w5 . ? ?'],
      ports: ['1,3 NE sheep', '1,5 NW wheat', '1,5 E any', '3,7 NE brick', '5,7 NE any', '4,1 W wood', '5,1 SW ore', '7,1 W any', '7,1 SE any'],
      hidden: '. . g g b b w s h h o o', tokens: [3, 4, 5, 6, 8, 9, 10, 11, 11, 12],
    },
  },
  desert: {
    name: 'Through the Desert',
    blurb: 'Rich land behind the desert, more across the sea. Go by road or by ship.',
    points: 14, bonus: 2, start: 'main', robber: 'desert', wall: true,
    note: 'Everyone starts south of the desert. The first settlement beyond it, and on each small island, is worth 2 VP more.',
    3: {
      pirate: [-1, 3],
      rows: ['g4* d . o8*', 'w3* d w4 . s12*', 'h6* d b5 s6 . .*', '. o3 w10 . g5*', 'w11 b6 h2 b9 . .*', 'o10 h9 w8 . h9*', 's8 s4 . o5*'],
      ports: ['2,3 NE wood', '5,4 NE any', '5,2 NW wheat', '5,1 SW sheep', '5,4 SE any', '7,1 W ore', '7,1 SE brick', '7,2 E any'],
    },
    4: {
      pirate: [-1, 3],
      rows: ['g10* d w5 . o9*', 'o11* d b3 s6 . h4*', 'h8* d o8 h10 w4 . b2*', '. w10 b11 s9 . .*', 'b12 b6 h5 w8 . g5* s3*', 's3 s11 o4 . . .*', '. w9 . o6* h12*'],
      ports: ['1,3 E brick', '3,5 NE any', '3,5 SE any', '4,2 W sheep', '5,4 SE any', '6,1 W wheat', '6,1 SE ore', '7,2 E wood', '7,2 SW any'],
    },
  },
};
export const isSea = id => Object.prototype.hasOwnProperty.call(SCENARIOS, id);
