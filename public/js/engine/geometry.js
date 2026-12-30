// Boards as graphs: hexes, corners (vertices) and sides (edges).
// Coordinates are in "hex radius = 1" units. IDs are stable array indexes.
//
// A shape lists its rows from top to bottom as [indent, tiles], the indent counted in half hexes.
// ring: true puts a border of open sea around it, one hex wide. Only the pirate goes there.
// Corners of a hex run clockwise from the top: 0 top, 1 upper right, 2 lower right, 3 bottom, 4 lower left, 5 upper left.
// Sides too: 0 upper right, 1 right, 2 lower right, 3 lower left, 4 left, 5 upper left.

const SHAPES = {
  base: { rows: [[2, 3], [1, 4], [0, 5], [1, 4], [2, 3]] },
  big: { rows: [[3, 3], [2, 4], [1, 5], [0, 6], [1, 5], [2, 4], [3, 3]] },              // 5 or 6 players
  // A Sailor's Tale
  sea35: { rows: [[2, 4], [1, 5], [0, 6], [1, 5], [0, 6], [1, 5], [2, 4]], ring: true },
  sea42: { rows: [[2, 5], [1, 6], [0, 7], [1, 6], [0, 7], [1, 6], [2, 5]], ring: true },
  sea49: { rows: [[2, 6], [1, 7], [0, 8], [1, 7], [0, 8], [1, 7], [2, 6]], ring: true },
};
const S3 = Math.sqrt(3);
const key = (x, y) => `${Math.round(x * 100)},${Math.round(y * 100)}`;

function build({ rows, ring }) {
  const hexes = [], wide = Math.max(...rows.map(([i, n]) => i / 2 + n)), midRow = (rows.length - 1) / 2;
  const add = (row, half, frame) => hexes.push({ x: (half / 2 - (wide - 1) / 2) * S3, y: (row - midRow) * 1.5, row, half, vertices: [], edges: [], adj: [], ...(frame && { frame }) });
  rows.forEach(([indent, n], row) => { for (let c = 0; c < n; c++) add(row, indent + 2 * c); });
  const tiles = hexes.length;
  if (ring) {
    const taken = new Set(hexes.map(h => `${h.row},${h.half}`));
    for (const h of hexes.slice()) for (const [r, d] of [[-1, 1], [0, 2], [1, 1], [1, -1], [0, -2], [-1, -1]]) {
      const k = `${h.row + r},${h.half + d}`;
      if (!taken.has(k)) { taken.add(k); add(h.row + r, h.half + d, true); }
    }
  }

  const corner = (h, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return [h.x + Math.cos(a), h.y + Math.sin(a)];
  };
  // Corners and sides belong to the tiles. The border only gets to know the ones it touches.
  const found = new Map(), land = hexes.slice(0, tiles);
  for (const h of land) for (let i = 0; i < 6; i++) { const [x, y] = corner(h, i); if (!found.has(key(x, y))) found.set(key(x, y), { x, y }); }
  const vertices = [...found.values()].sort((a, b) => Math.abs(a.y - b.y) > 0.01 ? a.y - b.y : a.x - b.x)
    .map(v => ({ ...v, hexes: [], edges: [], adj: [] }));
  const vId = new Map(vertices.map((v, i) => [key(v.x, v.y), i]));

  const edges = [], eId = new Map();
  hexes.forEach((h, hi) => {
    const around = Array.from({ length: 6 }, (_, i) => vId.get(key(...corner(h, i))));
    h.vertices.push(...around.filter(v => v !== undefined));
    h.vertices.forEach(v => vertices[v].hexes.push(hi));
    for (let i = 0; i < 6; i++) {
      const p = around[i], q = around[(i + 1) % 6]; if (p === undefined || q === undefined) continue;
      const a = Math.min(p, q), b = Math.max(p, q), k = `${a}-${b}`;
      if (!eId.has(k)) { if (h.frame) continue; eId.set(k, edges.length); edges.push({ a, b, x: (vertices[a].x + vertices[b].x) / 2, y: (vertices[a].y + vertices[b].y) / 2, hexes: [] }); }
      const e = eId.get(k);
      edges[e].hexes.push(hi); h.edges.push(e);
    }
  });
  edges.forEach((e, i) => {
    vertices[e.a].edges.push(i); vertices[e.b].edges.push(i);
    vertices[e.a].adj.push(e.b); vertices[e.b].adj.push(e.a);
    if (e.hexes.length === 2) { hexes[e.hexes[0]].adj.push(e.hexes[1]); hexes[e.hexes[1]].adj.push(e.hexes[0]); }
  });
  return { hexes, vertices, edges, tiles, width: wide * S3, height: rows.length * 1.5 + 0.5 };
}

const made = {};
export const geoFor = name => (made[name] ||= build(SHAPES[name]));
export const GEO = geoFor('base');
// The board a game is played on. Older saved games do not name theirs: it is the base island.
export const geoOf = s => (s.map ? geoFor(s.map) : GEO);
export const otherEnd = (geo, e, v) => (geo.edges[e].a === v ? geo.edges[e].b : geo.edges[e].a);
