// Draws the island. A flat hex map, tilted: x stays, y is squashed, height goes up.
// That gives depth while every tile stays readable and every click lands true.
import { geoOf } from '../engine/geometry.js';
import { RES_NAME } from '../flavour.js';
import { twoIsTwelve } from '../engine/rules.js';
import { isLand } from '../engine/sea.js';
import { url, has, pieceSVG, paint } from './assets.js';
import { reduced } from './dom.js';

const U = 100, TILT = 0.8, RAISE = 5, BASE = 20;          // hex radius, tilt, tile height, island height
const X = x => x * U, Y = y => y * U * TILT, top = y => Y(y) - RAISE;      // top: standing on the land tiles
const NS = 'http://www.w3.org/2000/svg';
const pts = l => l.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const hexPts = (r, dy = 0) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 90); return [Math.cos(a) * r * U, Math.sin(a) * r * U * TILT + dy]; });
// silhouette of a slab: the hex top plus its sides going down by d
const slab = (r, d) => { const p = hexPts(r); return [p[0], p[1], p[2], [p[2][0], p[2][1] + d], [p[3][0], p[3][1] + d], [p[4][0], p[4][1] + d], p[4], p[5]]; };
const SIDE = { wood: '#1c2d19', sheep: '#566a2b', wheat: '#87611c', brick: '#5f2f1d', ore: '#383d3e', desert: '#94794a', gold: '#6b4a22', fog: '#7d7459' };
const RANK = ['', 'I', 'II', 'III'];
const SPOT = { settlement: 'corner', city: 'settlement', road: 'edge', hex: 'land', knight: 'corner', wake: 'knight', move: 'corner', ship: 'water', port: 'coast', pirate: 'sea' };

// The wooden tray: half its height, half its width along the top, half its width in the middle.
const TRAYS = { base: [5.335, 3.08, 6.16], big: [6.85, 3.95, 7.9], sea35: [6.4, 4.75, 7.25], sea42: [6.4, 5.5, 8.15] };
const WATER = 11;           // how far below the land the ships float

export function createBoard(host, view) {
  const GEO = geoOf(view), [TH, TW, TM] = TRAYS[view.map || 'base'], W = TM * U, H = TH * U * TILT, AIR = view.map === 'big' || view.ships ? 34 : 0;      // AIR: room for the ribbon above the highest boats
  host.innerHTML = `<svg class="board" data-map="${view.map || 'base'}" viewBox="${-W} ${-H - 43 - AIR} ${2 * W} ${2 * H + 108 + AIR}" role="group" aria-label="The island">
    <defs>
      <clipPath id="tileclip"><polygon points="${pts(hexPts(1))}"/></clipPath>
      <pattern id="seapat" width="900" height="560" patternUnits="userSpaceOnUse"><image href="${url('board/sea')}" width="900" height="560" preserveAspectRatio="none"/></pattern>
      <pattern id="framepat" width="380" height="300" patternUnits="userSpaceOnUse"><image href="${url('board/frame')}" width="380" height="300" preserveAspectRatio="none"/></pattern>
      <linearGradient id="bevel" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="#fff3cf" stop-opacity=".3"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#140d08" stop-opacity=".36"/></linearGradient>
    </defs>
    <g class="cam"><g class="static"></g><g class="shoals"></g><g class="shade"></g><g class="rings"></g><g class="land"></g><g class="water"></g><g class="tiles"></g><g class="tokens"></g><g class="pieces"></g><g class="spots"></g><g class="ghost"></g></g></svg>
    <div class="zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button>${document.fullscreenEnabled ? '<button type="button"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path/></svg></button>' : ''}</div>`;
  const svg = host.querySelector('svg'), cam = svg.querySelector('.cam'), L = n => svg.querySelector('.' + n);
  const g = (html, attrs = {}) => { const e = document.createElementNS(NS, 'g'); e.innerHTML = html; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  const sea = !!view.ships, wet = i => sea && !isLand(view.hexes[i]?.terrain || 'sea');      // A Sailor's Tale has open water and hidden tiles

  // Blurred and see-through groups are still pictures of their own. In the board itself they made the browser split it into some
  // fifty layers and put those together again, blur included, for every frame of any animation on the page.
  const still = inner => { const b = [-W - 90, -H - 130, 2 * W + 180, 2 * H + 290]; return `<image x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="${NS}" viewBox="${b.join(' ')}" width="${b[2]}" height="${b[3]}">${inner}</svg>`)}"/>`; };
  const blur = (inner, by) => `<filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${by}"/></filter><g filter="url(#b)">${inner}</g>`;

  /* ----- things that never move ----- */
  // A thick wooden tray, filled with sea right up to the edge.
  const WALL = 44, frame = (g = 0) => [[TM + g, 0], [TW + g / 2, TH + g * 0.866], [-TW - g / 2, TH + g * 0.866], [-TM - g, 0], [-TW - g / 2, -TH - g * 0.866], [TW + g / 2, -TH - g * 0.866]].map(([x, y]) => [x * U, y * U * TILT]);
  const fo = frame(0.27), low = [fo[0], fo[1], fo[2], fo[3]].map(([x, y]) => [x, y + WALL]), P = l => `points="${pts(l)}"`;
  let s = `<clipPath id="tray"><polygon ${P(frame())}/></clipPath>
    ${still(blur(`<polygon ${P(fo.map(([x, y]) => [x + 8, y + WALL + 18]))} fill="#000" opacity=".55"/>`, 16))}
    <polygon ${P([fo[3], ...low.slice().reverse(), fo[0]])} fill="url(#framepat)" stroke="#1d1712" stroke-width="4" stroke-linejoin="round"/>
    <polygon ${P([fo[3], ...low.slice().reverse(), fo[0]])} fill="#1d0f06" opacity=".55"/>
    <polygon ${P([fo[0], fo[1], low[1], low[0]])} fill="#000" opacity=".28"/>
    <polyline ${P(low.map(([x, y]) => [x, y - WALL / 2]))} fill="none" stroke="#1d1712" stroke-width="2.5" opacity=".7"/>
    <polygon ${P(fo)} fill="url(#framepat)" stroke="#1d1712" stroke-width="4" stroke-linejoin="round"/>
    <polyline ${P([fo[3], fo[4], fo[5], fo[0]])} fill="none" stroke="#e0b27a" stroke-width="3.5" opacity=".55" stroke-linejoin="round" transform="translate(0 4)"/>
    <polyline ${P([fo[0], fo[1], fo[2], fo[3]])} fill="none" stroke="#e0b27a" stroke-width="3" opacity=".4" stroke-linejoin="round" transform="translate(0 -4)"/>
    ${fo.map((q, i) => { const n = fo[(i + 1) % 6], k = frame()[i]; return `<path d="M${q[0]} ${q[1]}L${k[0]} ${k[1]}" stroke="#1d1712" stroke-width="2.5" opacity=".75"/>` + [0.33, 0.67].map(m => { const x = q[0] + (n[0] - q[0]) * m, y = q[1] + (n[1] - q[1]) * m; return `<circle cx="${x * 0.979}" cy="${y * 0.979}" r="5" fill="#4c5254" stroke="#1d1712" stroke-width="2"/><circle cx="${x * 0.979 - 1.5}" cy="${y * 0.979 - 1.5}" r="1.5" fill="#c3c8c4"/>`; }).join(''); }).join('')}
    <g clip-path="url(#tray)"><polygon ${P(frame())} fill="url(#seapat)"/>${still(blur(`<polygon ${P(frame())} fill="none" stroke="#0a2226" stroke-width="26" opacity=".38"/>`, 7))}</g>
    <polygon ${P(frame())} fill="none" stroke="#1d1712" stroke-width="5" stroke-linejoin="round"/>`;
  L('static').innerHTML = s;
  const at = (i, inner, dy = 0) => `<g transform="translate(${X(GEO.hexes[i].x)} ${Y(GEO.hexes[i].y) + dy})">${inner}</g>`;

  /* ----- everything that stands in or floats on the water -----
     One layer, sorted from far to near. A thing at sea is a list of parts, each with the place on the ground it stands on:
     a post, a boat, a floor. A floor counts from its nearest edge, because it is higher than any post under it. All shadows
     lie on the water, in a layer below the land, so they never fall on something that stands in front of them. */
  const mix = (p, o, k) => [p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k], DROP = BASE + RAISE, UP = RAISE + 2;
  // How far a point on the ground lies from the nearest land: 1 is the edge of a tile, 1.1 the end of its beach.
  const reach = (x, y) => Math.min(...GEO.hexes.map((h, i) => { if (h.frame || wet(i)) return 9; const dx = Math.abs(x / U - h.x), dy = Math.abs(y / (U * TILT) - h.y); return Math.max(dx, dx / 2 + dy * 0.866) / 0.866; }));
  // How much you see of a post that starts here: nothing above the beach, and only the top if land in front hides the rest.
  const leg = (x, y) => { if (reach(x, y) < 1.12) return 0; for (let t = 3; t < DROP; t++) if (reach(x, y + t) < 1.1) return t < 9 ? 0 : t; return DROP; };
  // Points along one side of a tile: `out` over the water, `along` the coast (-0.5 to 0.5 is corner to corner).
  const side = e => { const g = GEO.edges[e], h = GEO.hexes[g.hexes.find(x => !wet(x))], a = GEO.vertices[g.a], b = GEO.vertices[g.b]; return (out, along) => [X(g.x + ((g.x - h.x) / 0.866) * out + (b.x - a.x) * along), Y(g.y + ((g.y - h.y) / 0.866) * out + (b.y - a.y) * along) + 2]; };
  // Which way a coast looks: -1 away from you, up the screen, 1 toward you, 0 to the left or right.
  const facing = e => { const g = GEO.edges[e], d = g.y - GEO.hexes[g.hexes.find(x => !wet(x))].y; return Math.abs(d) < 0.1 ? 0 : Math.sign(d); };
  const coastal = e => { const h = GEO.edges[e].hexes; return h.some(x => !wet(x)) && h.some(wet); };
  // A wooden floor, as high as the land tiles (UP), with its edge against theirs. All points are places on the ground below it.
  // paint: the part that takes the owner's colour.
  function platform(ground, { posts, boards, paint, slim }) {
    const lift = l => l.map(([x, y]) => [x, y - UP]), floor = lift(ground); boards = boards.map(lift); paint &&= lift(paint);
    const area = floor.reduce((t, [x, y], i) => { const [u, v] = floor[(i + 1) % floor.length]; return t + x * v - u * y; }, 0), T = 6.5;
    const sides = floor.map((q, i) => [q, floor[(i + 1) % floor.length]]).filter(([q, r]) => (area > 0 ? q[0] - r[0] : r[0] - q[0]) > 0.5).sort((m, n) => m[0][1] + m[1][1] - n[0][1] - n[1][1]);
    const face = ([q, r]) => { const [m, n] = q[0] < r[0] ? [q, r] : [r, q]; return `<polygon points="${pts([m, n, [n[0], n[1] + T], [m[0], m[1] + T]])}" fill="${n[1] > m[1] + 2 ? '#8a6138' : n[1] < m[1] - 2 ? '#553820' : '#6d4a29'}" stroke="#1d1712" stroke-width="2.2" stroke-linejoin="round"/>`; };
    const post = ([x, y]) => { const l = leg(x, y); return l && { y, m: `<path d="M${x} ${y + 2 - UP}V${y + l}" stroke="#1d1712" stroke-width="${slim ? 6 : 7.2}" stroke-linecap="round"/><path d="M${x - 0.6} ${y + 2 - UP}V${y + l - 0.6}" stroke="#87603a" stroke-width="${slim ? 2.8 : 3.6}" stroke-linecap="round"/><path d="M${x + 1.3} ${y + 4 - UP}V${y + l - 1}" stroke="#4c321b" stroke-width="1.3"/>` }; };
    const line = ([p, q], c, w, o = 1) => `<path d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
    const lid = `<polygon points="${pts(floor)}" fill="#b98f5b" stroke="#1d1712" stroke-width="2.4" stroke-linejoin="round"/>${paint ? `<polygon points="${pts(paint)}" fill="var(--c)"/><polygon points="${pts(paint)}" fill="none" stroke="var(--c-dark)" stroke-width="1.6"/>` : ''}${boards.map(b => line(b, paint ? 'var(--c-dark)' : '#1d1712', paint ? 2.2 : 1.5, paint ? 1 : 0.5)).join('')}${sides.map(m => line(m, '#ecca94', 1.5, 0.65)).join('')}`;
    // front and wide: the sides and the floor, a little larger than drawn, for joining walkways to it without a seam
    return { front: sides.map(l => l.toSorted((m, n) => m[0] - n[0])).map(([[a, b], [c, d]]) => { const t = ((d - b) / (c - a)) * 2; return [[a - 2, b - t - 1.4], [c + 2, d + t - 1.4], [c + 2, d + t + T + 2], [a - 2, b - t + T + 2]]; }), shade: `<polygon points="${pts(ground.map(([x, y]) => [x + 4, y + DROP]))}"/>`, rings: posts.filter(q => leg(...q) === DROP).map(([x, y]) => `<ellipse cx="${x}" cy="${y + DROP}" rx="8" ry="3.2"/>`).join(''), parts: [...posts.map(post).filter(Boolean), { y: Math.max(...ground.map(q => q[1])), top: true, m: `${sides.map(face).join('')}${lid}`, lid }], wide: floor.map((q, i) => mix(floor[(i + 2) % 4], q, 1.1)) };
  }
  // A straight walkway between two points on the ground, `w` to each side.
  function walkway(p, q, w, painted, slim) {
    const dx = q[0] - p[0], dy = (q[1] - p[1]) / TILT, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, at = (k, a) => [p[0] + (q[0] - p[0]) * k + nx * a, p[1] + (q[1] - p[1]) * k + ny * a * TILT], n = Math.round(len / 8), rim = painted ? 2.7 : 0, end = 1 - rim / len;
    return platform([at(0, -w), at(1, -w), at(1, w), at(0, w)], { slim, posts: [0.52, 0.97].flatMap(k => [at(k, -w + 0.8), at(k, w - 0.8)]), boards: Array.from({ length: n - 1 }, (_, i) => (i + 1) / n).filter(k => k < end - 0.02).map(k => [at(k, rim - w), at(k, w - rim)]), paint: painted && [at(0, rim - w), at(end, rim - w), at(end, w - rim), at(0, w - rim)] });
  }

  // A trading harbour: two walkways, one from each corner that may use it, to a trader who lies straight in front. What he takes
  // is on his sail: 3:1, or the one resource he gives 2 for 1 for. Whoever lives on one of the corners sees it in his colour.
  const moored = e => side(e)(sea ? 0.866 : facing(e) > 0 ? 0.92 : 0.8, 0);
  function harbour({ edge, type }, owned) {
    const b = moored(edge), k = sea ? 0.84 : 0.94, x = b[0], y = b[1] + WATER + (sea ? 1 : -2), any = type === 'any';
    const ways = [-0.34, 0.34].map(k => { const c = side(edge)(0, k); return walkway(mix(c, b, -0.05), mix(c, b, sea ? 0.58 : 0.6), 8, owned); });
    return { shade: ways.map(w => w.shade).join('') + `<ellipse cx="${x + 2}" cy="${y + 13 * k}" rx="${41 * k}" ry="${8.5 * k}"/>`, rings: ways.map(w => w.rings).join('') + `<image href="${url('ports/wake')}" x="-46" y="-66" width="92" height="92" transform="translate(${x} ${y}) scale(${k})"/>`, parts: [...ways.flatMap(w => w.parts), { y: b[1] + 2, m: `<g class="port" transform="translate(${x} ${y}) scale(${k})"><title>${any ? 'Harbour: trade any 3 alike for 1' : `Harbour: trade 2 ${RES_NAME[type]} for 1`}</title><image href="${url('ports/boat')}" x="-46" y="-80.7" width="92" height="106.7"/><path d="M76-15L102-9L93-3.5L101 2.5L76 0Z" transform="translate(-46 -66) scale(.6133)" fill="${owned ? 'var(--c)' : '#a32a22'}" stroke="#1d1712" stroke-width="3" stroke-linejoin="round"/>
      <g transform="translate(-1.5 -40) matrix(.92 .02 0 1 0 0)">${any ? '<text y="8" text-anchor="middle" class="port-label">3:1</text>' : `<image href="${url('cards/' + type)}" x="-22" y="-18" width="44" height="36"/>`}</g></g>` }] };
  }

  /* ----- the land: redrawn only when a tile is turned over ----- */
  const landKey = v => v.hexes.map(h => h.terrain).join();
  let landNow = null;
  function drawLand(view) {
  const wet = i => sea && !isLand(view.hexes[i].terrain), each = (inner, dy) => GEO.hexes.map((_, i) => (wet(i) ? '' : at(i, inner, dy))).join('');
  let s = '';
  if (sea) s += '<g clip-path="url(#tray)">' + GEO.hexes.map((g, i) => (view.hexes[i].terrain === 'sea' ? at(i, `<polygon points="${pts(hexPts(g.frame ? 0.93 : 0.96))}" fill="#a9cabb" fill-opacity="${g.frame ? 0.02 : 0.05}" stroke="#cfe6da" stroke-opacity="${g.frame ? 0.13 : 0.3}" stroke-width="2.5"/>`, WATER) : '')).join('') + '</g>';
  s += still(blur(`<g opacity=".5">${each(`<polygon points="${pts(hexPts(1.16))}" fill="#08191c"/>`, BASE + 12)}</g>`, 7) + `<g opacity=".5">${each(`<polygon points="${pts(hexPts(1.24))}" fill="#a9cabb"/>`, BASE)}</g>${each(`<polygon points="${pts(hexPts(1.2))}" fill="#3b777a"/>`, BASE)}`);
  L('shoals').innerHTML = s;
  s = each(`<polygon points="${pts(slab(1.1, BASE))}" fill="#8d7440" stroke="#1d1712" stroke-width="7" stroke-linejoin="round"/>`) + each(`<polygon points="${pts(slab(1.1, BASE))}" fill="#8d7440"/>`) + each(`<polygon points="${pts(hexPts(1.1))}" fill="#d3b878"/>`);
  // The sides of the tiles belong here, below the woodwork: a jetty starts at the edge of a tile and lies in front of its side.
  GEO.hexes.forEach((_, i) => { const t = view.hexes[i].terrain; if (t !== 'sea') s += at(i, `<g class="tile-side" data-land="${t}"><polygon points="${pts(slab(1, RAISE + 2))}" fill="${SIDE[t]}" stroke="#1d1712" stroke-width="2.5" stroke-linejoin="round"/></g>`, -RAISE); });
  L('land').innerHTML = s; s = '';
  view.hexes.forEach((hx, i) => {
    if (hx.terrain === 'sea') return;
    const t = hx.terrain, art = i % 2 && has(`tiles/${t}-2`) ? `tiles/${t}-2` : `tiles/${t}`, w = 173.2, hgt = 200 * TILT;
    const img = k => `<image href="${url(k)}" x="${-w / 2}" y="${-hgt / 2}" width="${w}" height="${hgt}" preserveAspectRatio="none"/>`;
    const p = hexPts(1);
    s += at(i, `<g class="tile" data-hex="${i}" data-land="${t}"><g clip-path="url(#tileclip)">${img(art)}<polygon points="${pts(p)}" fill="url(#bevel)"/></g>
      <polyline points="${pts([p[4], p[5], p[0], p[1]])}" fill="none" stroke="#fff1c8" stroke-width="2.5" opacity=".3" stroke-linejoin="round"/>
      <polygon points="${pts(p)}" fill="none" stroke="#1d1712" stroke-width="2.2" stroke-linejoin="round"/>
      ${has('board/tile-border') ? img('board/tile-border') : ''}${has(`tiles/${t}-overlay`) ? img(`tiles/${t}-overlay`) : ''}</g>`, -RAISE);
  });
  L('tiles').innerHTML = s;
  L('tokens').innerHTML = view.hexes.map((hx, i) => {
    if (!hx.number) return '';
    const hot = hx.number === 6 || hx.number === 8, both = twoIsTwelve(view) && (hx.number === 2 || hx.number === 12), n = both ? 2 : 6 - Math.abs(7 - hx.number);
    return at(i, `<g class="token" data-hex="${i}" data-land="${hx.terrain}"><ellipse cy="7" rx="28" ry="23" fill="#1d1712" opacity=".55"/><ellipse cy="2" rx="27" ry="22.5" fill="#9c8450" stroke="#1d1712" stroke-width="2"/>
      <image href="${url('board/token')}" x="-28" y="-24" width="56" height="46" preserveAspectRatio="none"/>
      <text y="6" text-anchor="middle" class="${hot ? 'hot' : both ? 'both' : ''}">${both ? '2/12' : hx.number}</text><g fill="${hot ? '#a32a22' : '#1d1712'}">${Array.from({ length: n }, (_, k) => `<circle cx="${(k - (n - 1) / 2) * 6}" cy="13" r="1.9"/>`).join('')}</g></g>`, -RAISE);
  }).join('');
  landNow = landKey(view);
  }
  drawLand(view);

  /* ----- pieces ----- */
  const roads = new Map(), builds = new Map(), knights = new Map(), ships = new Map(), gifts = new Map();
  let onknight = () => {};
  let robber = null, pirate = null;
  const vars = c => Object.entries(paint(c)).map(([k, v]) => `${k}:${v}`).join(';');
  // A road that runs toward you from a city starts further down, clear of its walls.
  const cityAbove = (e, v = view) => { const { a, b } = GEO.edges[e], up = GEO.vertices[a].y < GEO.vertices[b].y ? a : b; return v.buildings[up]?.type === 'city'; };
  function roadMarkup(e, colour) {
    const a = GEO.vertices[GEO.edges[e].a], b = GEO.vertices[GEO.edges[e].b], cut = cityAbove(e);
    let [x1, y1, x2, y2] = [X(a.x), top(a.y), X(b.x), top(b.y)]; if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const len = Math.hypot(x2 - x1, y2 - y1) * (cut ? 0.56 : 0.72), mid = cut ? (y1 < y2 ? 0.59 : 0.41) : 0.5, ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    // straight up and down the screen: it points at you, so you see its top and the cut end nearest you
    if (Math.abs(x2 - x1) < 1) { const y0 = Math.min(y1, y2) + (cut ? 14 : 5), l = Math.abs(y2 - y1) - (cut ? 15 : 6); return `<g transform="translate(${x1} ${y0})"><rect x="-9" y="6" width="22" height="${l}" rx="5" fill="#1d1712" opacity=".35"/><g transform="translate(-9 0)">${pieceSVG('road-down', colour, 18, l, true)}</g></g>`; }
    return `<g transform="translate(${x1 + (x2 - x1) * mid} ${y1 + (y2 - y1) * mid - 3}) rotate(${ang})"><rect x="${-len / 2}" y="-3" width="${len}" height="15" rx="6" fill="#1d1712" opacity=".4"/><g transform="translate(${-len / 2} -10)">${pieceSVG('road', colour, len, 19, true)}</g></g>`;
  }
  // A building on the shore is wider than the land under it. What sticks out stands on a wooden deck, and the deck on posts
  // in the water. The deck follows the walls of the building (these are its corners on the ground: left, front, right, back),
  // and is level with the tiles.
  const FOOT = { settlement: [[-17, 4], [0, 11], [17.5, 3], [0.5, -4]], city: [[-40, 3], [-10, 17], [40, 5], [10, -9]] };
  const shore = v => (sea ? GEO.vertices[v].hexes.some(wet) : GEO.vertices[v].hexes.length < 3);
  const grown = (type, k) => { const f = FOOT[type], cx = (f[0][0] + f[2][0]) / 2, cy = (f[0][1] + f[2][1]) / 2; return f.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
  function deck(v, type) {
    const q = GEO.vertices[v], big = type === 'city', [l, f, r, b] = grown(type, big ? 1.2 : 1.5).map(([x, y]) => [X(q.x) + x, Y(q.y) + 2 + y]), n = big ? 7 : 4;
    return platform([l, f, r, b], { posts: big ? [b, l, r, mix(f, r, 0.5), f] : [b, l, r, f], boards: Array.from({ length: n - 1 }, (_, i) => [mix(l, b, (i + 1) / n), mix(f, r, (i + 1) / n)]) });
  }
  function buildMarkup(v, type, colour) {
    const q = GEO.vertices[v], [w, hh] = type === 'city' ? [86, 75] : [46, 46];
    return `<g transform="translate(${X(q.x)} ${top(q.y)})">${shore(v) ? `<polygon points="${pts(grown(type, 1.14).map(([x, y]) => [x + 2, y + 2]))}" fill="#1d1712" opacity=".42"/>` : `<ellipse cx="3" cy="5" rx="${w * 0.52}" ry="${w * 0.22}" fill="#1d1712" opacity=".45"/>`}<g transform="translate(${-w / 2} ${-hh + 13})">${pieceSVG(type, colour, w, hh)}</g></g>`;
  }
  // Expansion. Awake: on his feet. Asleep: flat on his back, snoring. The badge at his feet is his rank.
  function knightMarkup(v, colour, level, awake) {
    const q = GEO.vertices[v], w = [0, 45, 50, 55][level], hh = w * 1.45, art = pieceSVG(level > 1 ? 'knight' + level : 'knight', colour, w, hh);
    const badge = `<g class="rank" transform="translate(${awake ? 24 : 34} ${awake ? 6 : 10})"><circle r="12.5"/><text y="6">${RANK[level]}</text></g>`;
    return `<g transform="translate(${X(q.x)} ${top(q.y)})">${awake ? `<ellipse cx="2" cy="6" rx="24" ry="10.5" fill="#1d1712" opacity=".5"/><ellipse class="halo" cy="5" rx="23" ry="10"/><g transform="translate(${-w / 2 - 1} ${-hh + 9})">${art}</g>`
      : `<ellipse cx="2" cy="11" rx="36" ry="10" fill="#1d1712" opacity=".5"/><g class="snorer" transform="translate(-34 13) rotate(-86) scale(1 .98)"><g transform="translate(${-w * 0.12} 0)">${art}</g></g><text class="zzz" x="17" y="-26">z<tspan dx="1" dy="-8" font-size="15">z</tspan></text>`}${badge}<rect class="hit" x="-${awake ? 26 : 36}" y="${awake ? -62 : -32}" width="${awake ? 52 : 74}" height="${awake ? 78 : 50}"/></g>`;
  }
  // Where a ship floats: on its side of the map, but clear of the beach. A building right below it on the screen would hide
  // it, so there it lies a bit higher up, or a bit to the right where the strait is too narrow for that.
  function berth(e) {
    const g = GEO.edges[e], h = coastal(e) && GEO.hexes[g.hexes.find(x => !wet(x))], k = 0.2 / 0.866; if (h) return [X(g.x + (g.x - h.x) * k), Y(g.y + (g.y - h.y) * k) + WATER];
    const [up, down] = [g.a, g.b].sort((a, b) => GEO.vertices[a].y - GEO.vertices[b].y), roof = Math.abs(GEO.vertices[up].x - GEO.vertices[down].x) < 0.01 && view.buildings[down], big = roof?.type === 'city', strait = GEO.vertices[up].hexes.some(x => !wet(x));
    return [X(g.x) + (roof && strait ? (big ? 38 : 24) : 0), Y(g.y) + WATER - (!roof ? 0 : strait ? -4 : big ? 26 : 10)];
  }
  // On the shore a ship is a pier with planks in its owner's colour, in the middle of its coast. It is shorter where a trader
  // lies below it on the screen. On open water it is a boat.
  function shipAt(e, colour) {
    if (coastal(e)) { const a = side(e), low = facing(e), trader = view.ports.some(q => GEO.edges[q.edge].hexes.some(h => wet(h) && GEO.edges[e].hexes.includes(h))); return walkway(a(-0.06, 0), a(low < 0 ? 0.46 : low && trader ? 0.26 : 0.42, 0), 9.5, true, true); }
    const [x, y] = berth(e); return { shade: `<ellipse cx="${x + 1}" cy="${y + 9}" rx="31" ry="9"/>`, parts: [{ y: y - WATER - 1, top: true, m: `<g transform="translate(${x - 31} ${y - 45})">${pieceSVG('ship', colour, 62, 58)}</g>` }] };
  }
  // where a trader is moored, the pirate leaves room so that you can still read the sail
  const pirateAt = i => { const e = view.ports.map(q => q.edge).find(x => GEO.hexes[i].edges.includes(x) && wet(i)), g = GEO.edges[e], [x, y] = [GEO.hexes[i].x, GEO.hexes[i].y]; return g ? [X(x + (x - g.x) * 0.72), Y(y + (y - g.y) * 0.72) + WATER, 0.76] : [X(x), Y(y) + WATER, 1]; };
  const pirateMarkup = `<g transform="translate(-45 -60)">${pieceSVG('pirate', null, 90, 86)}</g>`;
  const robberAt = i => [X(GEO.hexes[i].x) - 46, top(GEO.hexes[i].y) + 6];
  function drop(el) {
    if (reduced()) return;
    el.animate([{ transform: 'translateY(-150px)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translateY(0)', opacity: 1, offset: 0.5, easing: 'ease-out' }, { transform: 'translateY(-16px)', offset: 0.7, easing: 'ease-in' }, { transform: 'translateY(0)', offset: 0.88 }, { transform: 'translateY(-3px)', offset: 0.94 }, { transform: 'none' }], { duration: 620 });
  }
  const hop = (el, dx, dy) => { if (!reduced()) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px)`, offset: 0.5 }, { transform: 'none' }], { duration: 560, easing: 'ease-in-out' }); };
  // Puts the things at sea on the board and replaces only what looks different from last time.
  const afloat = new Map();
  function stage(things, quiet) {
    const keys = new Set(things.map(t => t.key));
    for (const [k, t] of afloat) if (!keys.has(k)) { t.els.forEach(e => e.remove()); afloat.delete(k); }
    for (const t of things) {
      const look = [t.style, t.shade, ...t.parts.map(p => p.y + p.m)].join(), old = afloat.get(t.key); if (old?.look === look) continue;
      old?.els.forEach(e => e.remove());
      const els = t.parts.map(p => { const el = g(p.m, { class: p.top && t.cls ? `afloat ${t.cls}` : 'afloat', style: t.style || '' }); insertPiece(el, p.y, 'water'); return el; }), shade = g(t.shade), rings = g(t.rings || ''); L('shade').append(shade); L('rings').append(rings);
      afloat.set(t.key, { look, els: [...els, shade, rings] }); if (!quiet) t.enter?.(els, !!old);
    }
  }
  // back to front: whatever stands lower on the screen is nearer to you
  function insertPiece(el, y, layer = 'pieces') { el.dataset.y = y; const box = L(layer), after = [...box.children].find(c => +c.dataset.y > y); box.insertBefore(el, after || null); }

  function renderSea(v, quiet, colour) {
    const things = [], glide = (dx, dy, ms) => els => { if (!reduced()) for (const el of els) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' }); };
    const owner = q => [GEO.edges[q.edge].a, GEO.edges[q.edge].b].map(x => v.buildings[x]?.p).find(p => p >= 0);
    for (const q of v.ports) { const p = owner(q); things.push({ key: `port ${q.edge}`, cls: 'harbour', style: p === undefined ? '' : vars(colour(p)), ...harbour(q, p !== undefined) }); }
    const moved = [...ships].filter(([e, p]) => v.ships?.[e]?.p !== p); ships.clear();
    for (const [e, { p }] of Object.entries(v.ships || {})) {
      const from = !afloat.has(`ship ${e}`) && moved.find(([, o]) => o === p), [x, y] = berth(+e), [fx, fy] = from ? berth(+from[0]) : []; ships.set(e, p);
      things.push({ key: `ship ${e}`, cls: 'ship', style: vars(colour(p)), ...shipAt(+e, colour(p)), enter: (els, old) => { if (old) return; if (from) glide(fx - x, fy - y, 900)(els); else els.forEach(drop); } });
    }
    // The floor under a building joins the walkways that begin there without a step: all lie at the same height, so where
    // they meet you see the boards of the walkway, and not the side of the floor or the edge of the walkway.
    for (const [at, b] of Object.entries(v.buildings)) if (shore(at)) {
      const t = deck(+at, b.type), mine = GEO.vertices[at].edges, near = things.filter(o => mine.some(e => o.key === `port ${e}` || o.key === `ship ${e}`)).flatMap(o => o.parts.filter(q => q.lid && q.y < Y(GEO.vertices[at].y) + 45).map(q => ({ ...q, style: o.style }))).sort((a, b) => a.y - b.y), top = t.parts.at(-1); top.y = Math.max(top.y, ...near.map(q => q.y)) + 0.1;
      const join = (id, areas, what) => `<clipPath id="${id}${at}">${areas.map(l => `<polygon points="${pts(l)}"/>`).join('')}</clipPath><g clip-path="url(#${id}${at})">${near.map(q => `<g style="${q.style}">${q[what]}</g>`).join('')}</g>`;
      if (near.length) t.parts.push({ y: top.y + 0.1, m: join('side', t.front, 'm') + join('floor', [t.wide], 'lid') });
      things.push({ key: `deck ${at}`, cls: 'deck', ...t, enter: (els, old) => { if (!old && !reduced()) for (const el of els) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }); } });
    }
    if (sea) {
      const [x, y, k] = pirateAt(v.pirate), from = pirate !== null && pirate !== v.pirate && pirateAt(pirate); pirate = v.pirate;
      things.push({ key: 'pirate', cls: 'robber', shade: `<ellipse cx="${x}" cy="${y + 20 * k}" rx="${44 * k}" ry="${13 * k}"/>`, parts: [{ y: y - 3, top: true, m: `<g transform="translate(${x} ${y}) scale(${k})">${pirateMarkup}</g>` }], enter: from ? glide(from[0] - x, from[1] - y, 1000) : undefined });
    }
    stage(things, quiet);
  }
  function render(v, quiet) {
    view = v; if (landKey(v) !== landNow) drawLand(v);
    const colour = p => (p < 0 ? v.idle : v.players[p].colour);      // -1: an empty house, see layOut in rules.js
    svg.querySelectorAll('[data-land]').forEach(e => e.classList.toggle('dry', v.droughts.some(d => d.res === e.dataset.land)));
    for (const [at, b] of builds) if (!v.buildings[at]) { b.el.remove(); builds.delete(at); }        // taken by the plague
    for (const [e, el] of roads) if (v.roads[e] === undefined) { el.remove(); roads.delete(e); }      // moved, or lost
    // Roads and houses share one layer, back to front, so a road running toward you passes in front of its house.
    for (const [e, p] of Object.entries(v.roads)) {
      const cut = String(cityAbove(+e)), old = roads.get(e); if (old?.dataset.cut === cut) continue;      // redrawn when a city goes up, or falls, at its upper end
      old?.remove(); const el = g(roadMarkup(+e, colour(p)), { style: vars(colour(p)), class: 'road', 'data-cut': cut }); roads.set(e, el); insertPiece(el, Y(GEO.edges[e].y)); if (!quiet && !old) drop(el);
    }
    for (const [at, b] of Object.entries(v.buildings)) {
      const old = builds.get(at);
      if (old?.type === b.type) continue;
      old?.el.remove();
      const el = g(buildMarkup(+at, b.type, colour(b.p)), { style: vars(colour(b.p)), class: 'building' });
      builds.set(at, { type: b.type, el }); insertPiece(el, Y(GEO.vertices[at].y)); if (!quiet) drop(el);
    }
    if (sea) {
      for (const [at, el] of gifts) if (!v.bonus[at]) { el.remove(); gifts.delete(at); }
      for (const [at, n] of Object.entries(v.bonus)) if (!gifts.has(at)) { const q = GEO.vertices[at], el = g(`<g transform="translate(${X(q.x) + 27} ${top(q.y) + 9})"><circle r="14.5" fill="#1d1712"/><circle r="12.5" fill="#d9a441"/><text y="6" text-anchor="middle" class="gift">+${n}</text></g>`, { class: 'building' }); gifts.set(at, el); insertPiece(el, Y(q.y) + 1); }
    }
    renderSea(v, quiet, colour);
    const men = v.knights || {}, left = [...knights].filter(([at, k]) => men[at]?.p !== k.p).map(([at, k]) => ({ at: +at, p: k.p }));
    for (const [at, k] of knights) { const now = men[at]; if (!now || k.look !== `${now.p}.${now.level}.${now.awake}`) { k.el.remove(); if (!now) knights.delete(at); } }
    for (const [at, k] of Object.entries(men)) {
      const old = knights.get(at), look = `${k.p}.${k.level}.${k.awake}`;
      if (old?.look === look) continue;
      const el = g(knightMarkup(+at, colour(k.p), k.level, k.awake), { style: vars(colour(k.p)), class: 'knight', role: 'button', tabindex: 0, 'data-knight': at, 'aria-label': `${v.players[k.p].name}'s knight, rank ${k.level}, ${k.awake ? 'awake' : 'asleep'}` });
      el.addEventListener('click', () => { if (!dragged) onknight(+at); }); el.addEventListener('keydown', e => { if (e.key === 'Enter') onknight(+at); });
      knights.set(at, { look, el, p: k.p }); insertPiece(el, Y(GEO.vertices[at].y) + 0.5); if (quiet || old?.p === k.p) continue;
      const came = left.findIndex(x => x.p === k.p), from = came >= 0 && GEO.vertices[left.splice(came, 1)[0].at]; if (from) hop(el, X(from.x) - X(GEO.vertices[at].x), top(from.y) - top(GEO.vertices[at].y)); else drop(el);
    }
    // a thick ring: he is yours, and he can act right now
    for (const [at, k] of knights) { const m = men[at]; k.el.classList.toggle('ready', v.turn === v.me && v.phase === 'main' && m.p === v.me && m.awake && m.since < v.turnNo); }
    if (robber === null || robber.at !== v.robber) {
      const [x, y] = robberAt(v.robber), from = robber && robberAt(robber.at);
      robber?.el.remove();
      const el = g(`<g class="robber-in"><g transform="translate(-24 -58)">${pieceSVG('robber', null, 48, 69)}</g></g>`, { class: 'robber', transform: `translate(${x} ${y})` });
      robber = { at: v.robber, el }; insertPiece(el, y + 1);
      if (from && !quiet && !reduced()) {
        const dx = from[0] - x, dy = from[1] - y;
        el.firstChild.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 120}px) rotate(9deg)`, offset: 0.5, easing: 'ease-in' }, { transform: 'translate(0,0) rotate(-4deg)', offset: 0.88 }, { transform: 'none' }], { duration: 750, easing: 'ease-out' });
      }
    }
    svg.querySelectorAll('.token').forEach(t => { t.classList.toggle('blocked', +t.dataset.hex === v.robber); });
  }
  function lift(e) { for (const [k, el] of roads) el.classList.toggle('lifted', +k === e); for (const [k, t] of afloat) t.els.forEach(el => el.classList.toggle('lifted', k === `ship ${e}`)); }      // the road being moved
  function flash(hexes) { for (const i of new Set(hexes)) svg.querySelector(`.tile[data-hex="${i}"]`)?.animate([{ transform: 'none' }, { transform: 'translateY(-9px)', filter: 'brightness(1.35)' }, { transform: 'none' }], { duration: 650, easing: 'ease-in-out' }); }

  /* ----- choosing a spot ----- */
  function spots(kind, ids, onpick, colour) {
    const box = L('spots'); box.innerHTML = ''; box.setAttribute('style', colour ? vars(colour) : '');
    svg.classList.toggle('choosing', ids.length > 0);
    ids.forEach((id, n) => {
      let inner;
      if (kind === 'hex') inner = `<g transform="translate(${X(GEO.hexes[id].x)} ${Y(GEO.hexes[id].y) - RAISE})"><polygon class="mark hexmark" points="${pts(hexPts(0.9))}"/></g>`;
      else if (kind === 'pirate') { const h = GEO.hexes[id]; inner = `<g transform="translate(${X(h.x)} ${Y(h.y) + WATER})"><polygon class="mark hexmark" points="${pts(hexPts(GEO.hexes[id].frame ? 0.6 : 0.86))}"/></g>`; }
      else if (kind === 'ship' || kind === 'port') { const [x, y] = berth(id), a = GEO.vertices[GEO.edges[id].a], b = GEO.vertices[GEO.edges[id].b], m = (k, l) => k + (l - k) * 0.24, ox = x - X(GEO.edges[id].x), oy = y - Y(GEO.edges[id].y), d = `M${X(m(a.x, b.x)) + ox} ${Y(m(a.y, b.y)) + oy}L${X(m(b.x, a.x)) + ox} ${Y(m(b.y, a.y)) + oy}`; inner = `<path d="${d}" class="hit" stroke-width="40"/><path d="${d}" class="rim water"/><path d="${d}" class="mark roadmark"/>`; }
      else if (kind === 'road') { const a = GEO.vertices[GEO.edges[id].a], b = GEO.vertices[GEO.edges[id].b], m = (k, l) => k + (l - k) * 0.2, d = `M${X(m(a.x, b.x))} ${top(m(a.y, b.y))}L${X(m(b.x, a.x))} ${top(m(b.y, a.y))}`; inner = `<path d="${d}" class="hit" stroke-width="40"/><path d="${d}" class="rim"/><path d="${d}" class="mark roadmark"/>`; }
      else { const q = GEO.vertices[id], ring = kind === 'city' || knights.has(String(id)); inner = `<g transform="translate(${X(q.x)} ${top(q.y) - (ring ? 12 : 0)})"><circle r="${ring ? 34 : 29}" class="hit"/><ellipse rx="${ring ? 34 : 17}" ry="${ring ? 30 : 14}" class="mark ${ring ? 'ring' : 'dot'}"/></g>`; }
      const el = g(inner, { class: 'spot', tabindex: 0, role: 'button', 'data-id': id, 'aria-label': `${(kind === 'knight' || kind === 'move') && knights.has(String(id)) ? 'knight' : SPOT[kind]} ${n + 1} of ${ids.length}` });
      el.addEventListener('click', () => { if (!dragged) onpick(id); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onpick(id); } });
      box.append(el);
    });
  }
  function ghost(kind, id, colour, rank = 1) {
    const box = L('ghost'); box.innerHTML = '';
    svg.querySelectorAll('.spot').forEach(e => e.classList.toggle('picked', kind !== null && +e.dataset.id === id));
    if (kind === null || kind === 'none') return;          // 'none': mark the choice, but draw no new piece
    let m;
    if (kind === 'pirate') { const [x, y, k] = pirateAt(id); m = `<g transform="translate(${x} ${y}) scale(${k})">${pirateMarkup}</g>`; }
    else if (kind === 'ship') m = shipAt(id, colour).parts.sort((a, b) => a.y - b.y).map(q => q.m).join('');
    else if (kind === 'hex') { const [x, y] = robberAt(id); m = `<g transform="translate(${x - 24} ${y - 58})">${pieceSVG('robber', null, 48, 69)}</g>`; } else m = kind === 'knight' || kind === 'move' ? knightMarkup(id, colour, rank, true) : kind === 'road' ? roadMarkup(id, colour) : buildMarkup(id, kind, colour);
    box.append(g(m, { class: 'floating', style: colour ? vars(colour) : '' }));
  }
  // where something is on the screen, in page pixels
  function pointOf(kind, id) {
    const q = kind === 'hex' || kind === 'pirate' ? GEO.hexes[id] : ['road', 'ship', 'port'].includes(kind) ? GEO.edges[id] : GEO.vertices[id];
    const p = new DOMPoint(X(q.x) * z + tx, (top(q.y) - (kind === 'hex' ? 0 : 8)) * z + ty).matrixTransform(screen());
    return { x: p.x, y: p.y };
  }

  /* ----- zoom and pan ----- */
  // Redrawing the whole board for every step is far too slow. While your fingers move, the finished
  // picture is stretched and slid by the graphics card; when they rest, the board is redrawn sharp.
  let z = 1, tx = 0, ty = 0, dragged = false, onmove = () => {};
  let drawn = { z, tx, ty }, held = null, tick = 0, rest = 0;    // drawn = camera of the finished picture, held = the same plus its place on the screen
  const fingers = new Map(); let pinch = 0;
  const screen = () => held?.m || svg.getScreenCTM();
  const clampCam = () => { const m = (W + 24) * z, n = (H + 53) * z; tx = Math.max(-m, Math.min(m, tx)); ty = Math.max(-n, Math.min(n, ty)); };
  const redraw = () => { clearTimeout(rest); cancelAnimationFrame(tick); tick = 0; held = null; svg.style.transform = ''; clampCam(); drawn = { z, tx, ty }; cam.setAttribute('transform', `translate(${tx} ${ty}) scale(${z})`); onmove(); };
  const stretch = () => { tick = 0; const k = z / held.z, u = held.m.a; svg.style.transform = `translate(${(tx - held.tx * k) * u}px, ${(ty - held.ty * k) * u}px) scale(${k})`; onmove(); };
  const setCam = () => {
    if (!held) { const m = svg.getScreenCTM(), r = svg.getBoundingClientRect(); held = { ...drawn, m }; svg.style.transformOrigin = `${m.e - r.x}px ${m.f - r.y}px`; }
    clampCam(); tick ||= requestAnimationFrame(stretch); clearTimeout(rest); rest = setTimeout(redraw, 160);
  };
  const toSvg = (x, y) => new DOMPoint(x, y).matrixTransform(screen().inverse());
  // Zooming out also draws the map back to the middle: at its normal size or smaller it sits there. The buttons stop at that size.
  const zoomAt = (k, x, y, then = setCam) => {
    const p = toSvg(x, y), button = then === redraw; let nz = Math.max(0.7, Math.min(3.2, z * k)); if (button && (z - 1) * (nz - 1) < -1e-6) nz = 1;
    const back = nz < z ? Math.max(z > 1 && nz > 1 ? (nz - 1) / (z - 1) : 0, button ? 0 : 0.8) : 1;
    tx = back < 1 ? tx * back : p.x - ((p.x - tx) * nz) / z; ty = back < 1 ? ty * back : p.y - ((p.y - ty) * nz) / z; z = nz; then();
  };
  const mid = () => { const r = svg.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  // A trackpad pinch arrives as many tiny wheel steps with ctrlKey set; a mouse wheel as a few big ones.
  host.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(e.ctrlKey ? -Math.max(-25, Math.min(25, e.deltaY)) * 0.01 : -e.deltaY * (e.deltaMode ? 0.05 : 0.0014)), e.clientX, e.clientY); }, { passive: false });
  svg.addEventListener('pointerdown', e => { if (!fingers.size) dragged = false; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); pinch = 0; });
  svg.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const ox = f.x, oy = f.y; f.x = e.clientX; f.y = e.clientY;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; dragged = true; return; }
    if (!dragged && Math.hypot(f.x - f.sx, f.y - f.sy) < 7) return;
    if (!dragged) { dragged = true; try { svg.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }
    const k = 1 / screen().a; tx += (f.x - ox) * k; ty += (f.y - oy) * k; setCam();
  });
  const up = e => { fingers.delete(e.pointerId); pinch = 0; };
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) svg.addEventListener(ev, up);
  const [zin, zout, full] = host.querySelectorAll('.zoom button');
  zin.onclick = () => zoomAt(1.3, ...mid(), redraw); zout.onclick = () => zoomAt(1 / 1.3, ...mid(), redraw);
  // The whole screen, not just the window. Esc leaves it too: the browser sees to that, so the button follows what it does.
  const showFull = () => { const on = !!document.fullscreenElement; full.title = on ? 'Leave full screen (Esc)' : 'Full screen'; full.setAttribute('aria-label', full.title); full.querySelector('path').setAttribute('d', on ? 'M6.5 1V6.5H1M11.5 1V6.5H17M6.5 17V11.5H1M11.5 17V11.5H17' : 'M1.5 7V1.5H7M11 1.5H16.5V7M1.5 11V16.5H7M11 16.5H16.5V11'); };
  if (full) { full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); document.onfullscreenchange = showFull; showFull(); }

  return { render, lift, spots, ghost, pointOf, flash, onCamera: f => { onmove = f; }, onKnight: f => { onknight = f; } };
}
