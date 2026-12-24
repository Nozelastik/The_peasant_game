// The island as a graph: 19 hexes, 54 corners (vertices), 72 sides (edges).
// Coordinates are in "hex radius = 1" units. IDs are stable array indexes.

const ROWS = [3, 4, 5, 4, 3];
const S3 = Math.sqrt(3);
const key = (x, y) => `${Math.round(x * 100)},${Math.round(y * 100)}`;

function build() {
  const hexes = [];
  ROWS.forEach((n, r) => {
    for (let c = 0; c < n; c++) hexes.push({ x: (c - (n - 1) / 2) * S3, y: (r - 2) * 1.5, row: r, vertices: [], edges: [], adj: [] });
  });

  const corner = (h, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return [h.x + Math.cos(a), h.y + Math.sin(a)];
  };
  const found = new Map();
  for (const h of hexes) for (let i = 0; i < 6; i++) { const [x, y] = corner(h, i); if (!found.has(key(x, y))) found.set(key(x, y), { x, y }); }
  const vertices = [...found.values()].sort((a, b) => Math.abs(a.y - b.y) > 0.01 ? a.y - b.y : a.x - b.x)
    .map(v => ({ ...v, hexes: [], edges: [], adj: [] }));
  const vId = new Map(vertices.map((v, i) => [key(v.x, v.y), i]));

  const edges = [], eId = new Map();
  hexes.forEach((h, hi) => {
    for (let i = 0; i < 6; i++) h.vertices.push(vId.get(key(...corner(h, i))));
    h.vertices.forEach(v => vertices[v].hexes.push(hi));
    for (let i = 0; i < 6; i++) {
      const a = Math.min(h.vertices[i], h.vertices[(i + 1) % 6]), b = Math.max(h.vertices[i], h.vertices[(i + 1) % 6]);
      const k = `${a}-${b}`;
      if (!eId.has(k)) { eId.set(k, edges.length); edges.push({ a, b, x: (vertices[a].x + vertices[b].x) / 2, y: (vertices[a].y + vertices[b].y) / 2, hexes: [] }); }
      const e = eId.get(k);
      edges[e].hexes.push(hi); h.edges.push(e);
    }
  });
  edges.forEach((e, i) => {
    vertices[e.a].edges.push(i); vertices[e.b].edges.push(i);
    vertices[e.a].adj.push(e.b); vertices[e.b].adj.push(e.a);
    if (e.hexes.length === 2) { hexes[e.hexes[0]].adj.push(e.hexes[1]); hexes[e.hexes[1]].adj.push(e.hexes[0]); }
  });

  // The 30 coastal edges, walked clockwise.
  const coast = edges.map((e, i) => i).filter(i => edges[i].hexes.length === 1)
    .sort((a, b) => Math.atan2(edges[a].y, edges[a].x) - Math.atan2(edges[b].y, edges[b].x));
  // Nine harbours, as [hex, side]. Sides run clockwise: 0 upper right, 1 right, 2 lower right, 3 lower left, 4 left, 5 upper left.
  const portEdges = [[0, 5], [1, 0], [6, 0], [11, 1], [15, 2], [17, 2], [16, 3], [12, 4], [3, 4]].map(([h, side]) => hexes[h].edges[side]);

  return { hexes, vertices, edges, coast, portEdges };
}

export const GEO = build();
export const otherEnd = (e, v) => (GEO.edges[e].a === v ? GEO.edges[e].b : GEO.edges[e].a);
