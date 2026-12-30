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
  const GEO = geoOf(view), [TH, TW, TM] = TRAYS[view.map || 'base'], W = TM * U, H = TH * U * TILT;
  host.innerHTML = `<svg class="board" data-map="${view.map || 'base'}" viewBox="${-W} ${-H - 43} ${2 * W} ${2 * H + 108}" role="group" aria-label="The island">
    <defs>
      <clipPath id="tileclip"><polygon points="${pts(hexPts(1))}"/></clipPath>
      <pattern id="seapat" width="900" height="560" patternUnits="userSpaceOnUse"><image href="${url('board/sea')}" width="900" height="560" preserveAspectRatio="none"/></pattern>
      <pattern id="framepat" width="380" height="300" patternUnits="userSpaceOnUse"><image href="${url('board/frame')}" width="380" height="300" preserveAspectRatio="none"/></pattern>
      <linearGradient id="bevel" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="#fff3cf" stop-opacity=".3"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#140d08" stop-opacity=".36"/></linearGradient>
      <filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="16"/></filter>
      <filter id="soft2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
    </defs>
    <g class="cam"><g class="static"></g><g class="land"></g><g class="piers"></g><g class="tiles"></g><g class="tokens"></g><g class="pieces"></g><g class="spots"></g><g class="ghost"></g></g></svg>
    <div class="zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Show the whole island">⌂</button></div>`;
  const svg = host.querySelector('svg'), cam = svg.querySelector('.cam'), L = n => svg.querySelector('.' + n);
  const g = (html, attrs = {}) => { const e = document.createElementNS(NS, 'g'); e.innerHTML = html; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  const sea = !!view.ships, wet = i => sea && !isLand(view.hexes[i]?.terrain || 'sea');      // A Sailor's Tale has open water and hidden tiles

  /* ----- things that never move ----- */
  // A thick wooden tray, filled with sea right up to the edge.
  const WALL = 44, frame = (g = 0) => [[TM + g, 0], [TW + g / 2, TH + g * 0.866], [-TW - g / 2, TH + g * 0.866], [-TM - g, 0], [-TW - g / 2, -TH - g * 0.866], [TW + g / 2, -TH - g * 0.866]].map(([x, y]) => [x * U, y * U * TILT]);
  const fo = frame(0.27), low = [fo[0], fo[1], fo[2], fo[3]].map(([x, y]) => [x, y + WALL]), P = l => `points="${pts(l)}"`;
  let s = `<clipPath id="tray"><polygon ${P(frame())}/></clipPath>
    <polygon ${P(fo.map(([x, y]) => [x + 8, y + WALL + 18]))} fill="#000" opacity=".55" filter="url(#soft)"/>
    <polygon ${P([fo[3], ...low.slice().reverse(), fo[0]])} fill="url(#framepat)" stroke="#1d1712" stroke-width="4" stroke-linejoin="round"/>
    <polygon ${P([fo[3], ...low.slice().reverse(), fo[0]])} fill="#1d0f06" opacity=".55"/>
    <polygon ${P([fo[0], fo[1], low[1], low[0]])} fill="#000" opacity=".28"/>
    <polyline ${P(low.map(([x, y]) => [x, y - WALL / 2]))} fill="none" stroke="#1d1712" stroke-width="2.5" opacity=".7"/>
    <polygon ${P(fo)} fill="url(#framepat)" stroke="#1d1712" stroke-width="4" stroke-linejoin="round"/>
    <polyline ${P([fo[3], fo[4], fo[5], fo[0]])} fill="none" stroke="#e0b27a" stroke-width="3.5" opacity=".55" stroke-linejoin="round" transform="translate(0 4)"/>
    <polyline ${P([fo[0], fo[1], fo[2], fo[3]])} fill="none" stroke="#e0b27a" stroke-width="3" opacity=".4" stroke-linejoin="round" transform="translate(0 -4)"/>
    ${fo.map((q, i) => { const n = fo[(i + 1) % 6], k = frame()[i]; return `<path d="M${q[0]} ${q[1]}L${k[0]} ${k[1]}" stroke="#1d1712" stroke-width="2.5" opacity=".75"/>` + [0.33, 0.67].map(m => { const x = q[0] + (n[0] - q[0]) * m, y = q[1] + (n[1] - q[1]) * m; return `<circle cx="${x * 0.979}" cy="${y * 0.979}" r="5" fill="#4c5254" stroke="#1d1712" stroke-width="2"/><circle cx="${x * 0.979 - 1.5}" cy="${y * 0.979 - 1.5}" r="1.5" fill="#c3c8c4"/>`; }).join(''); }).join('')}
    <g clip-path="url(#tray)"><polygon ${P(frame())} fill="url(#seapat)"/><polygon ${P(frame())} fill="none" stroke="#0a2226" stroke-width="26" opacity=".38" filter="url(#soft2)"/></g>
    <polygon ${P(frame())} fill="none" stroke="#1d1712" stroke-width="5" stroke-linejoin="round"/>`;
  L('static').innerHTML = s;
  const at = (i, inner, dy = 0) => `<g transform="translate(${X(GEO.hexes[i].x)} ${Y(GEO.hexes[i].y) + dy})">${inner}</g>`;

  /* ----- the land: redrawn only when a tile is turned over or a harbour is placed ----- */
  const landKey = v => v.ports.length + v.hexes.map(h => h.terrain).join();
  let landNow = null;
  function drawLand(view) {
  const wet = i => sea && !isLand(view.hexes[i].terrain), each = (inner, dy) => GEO.hexes.map((_, i) => (wet(i) ? '' : at(i, inner, dy))).join('');
  let s = '';
  if (sea) s += '<g clip-path="url(#tray)">' + GEO.hexes.map((g, i) => (view.hexes[i].terrain === 'sea' ? at(i, `<polygon points="${pts(hexPts(g.frame ? 0.93 : 0.96))}" fill="#a9cabb" fill-opacity="${g.frame ? 0.02 : 0.05}" stroke="#cfe6da" stroke-opacity="${g.frame ? 0.13 : 0.3}" stroke-width="2.5"/>`, WATER) : '')).join('') + '</g>';
  s += `<g filter="url(#soft2)" opacity=".5">${each(`<polygon points="${pts(hexPts(1.16))}" fill="#08191c"/>`, BASE + 12)}</g>`;
  s += `<g opacity=".5">${each(`<polygon points="${pts(hexPts(1.24))}" fill="#a9cabb"/>`, BASE)}</g>${each(`<polygon points="${pts(hexPts(1.2))}" fill="#3b777a"/>`, BASE)}`;
  s += each(`<polygon points="${pts(slab(1.1, BASE))}" fill="#8d7440" stroke="#1d1712" stroke-width="7" stroke-linejoin="round"/>`) + each(`<polygon points="${pts(slab(1.1, BASE))}" fill="#8d7440"/>`) + each(`<polygon points="${pts(hexPts(1.1))}" fill="#d3b878"/>`);
  // harbours lie on top of the sand and under the land tiles
  const pier = (x1, y1, x2, y2) => {
    const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d, w = 8, a = [x1 - uy * w, y1 + ux * w * TILT], b = [x2 - uy * w, y2 + ux * w * TILT], c = [x2 + uy * w, y2 - ux * w * TILT], e = [x1 + uy * w, y1 - ux * w * TILT];
    const near = a[1] + b[1] > c[1] + e[1] ? [a, b] : [e, c], end = [b, c], side = l => `<polygon points="${pts([l[0], l[1], [l[1][0], l[1][1] + 8], [l[0][0], l[0][1] + 8]])}" fill="#5a3b20" stroke="#1d1712" stroke-width="2" stroke-linejoin="round"/>`;
    const post = ([x, y]) => `<path d="M${x} ${y + 3}v19" stroke="#1d1712" stroke-width="8" stroke-linecap="round"/><path d="M${x} ${y + 3}v18" stroke="#7a5230" stroke-width="4.5" stroke-linecap="round"/>`;
    const at = (l, m, k) => [l[0] + (m[0] - l[0]) * k, l[1] + (m[1] - l[1]) * k];
    return [c, b, at(near[0], near[1], 0.55)].map(post).join('') + side(near) + (uy > -0.2 ? side(end) : '') + `<polygon points="${pts([a, b, c, e])}" fill="#b08a58" stroke="#1d1712" stroke-width="2.5" stroke-linejoin="round"/>`
      + Array.from({ length: Math.floor(d / 9) }, (_, k) => { const m = ((k + 0.7) * 9) / d, p = at(a, b, m), q = at(e, c, m); return `<path d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}" stroke="#1d1712" stroke-width="1.8" opacity=".8"/>`; }).join('');
  };
  // On the open map a harbour is a sign on a raft: a boat would look like somebody's ship.
  const raftport = ({ edge, type }) => {
    const e = GEO.edges[edge], h = GEO.hexes[e.hexes.find(x => !wet(x))], k = 0.6 / 0.866, any = type === 'any', bx = X(e.x + (e.x - h.x) * k), by = Y(e.y + (e.y - h.y) * k) + WATER;
    const m = [e.a, e.b].map(v => { const q = GEO.vertices[v], x1 = X(q.x), y1 = Y(q.y) + 2; return pier(x1, y1, bx + (x1 - bx) * 0.4, by + (y1 - by) * 0.4); }).join('');
    return { by: by + 30, wake: '', m: `${m}<g class="port" transform="translate(${bx} ${by})"><title>${any ? 'Harbour: trade any 3 alike for 1' : `Harbour: trade 2 ${RES_NAME[type]} for 1`}</title><ellipse cy="17" rx="47" ry="18" fill="#0c2428" opacity=".5"/><path d="M-40-15H40V17H-40Z" fill="#5a3b20" stroke="#1d1712" stroke-width="3" stroke-linejoin="round" transform="translate(0 7)"/><path d="M-40-19H40V15H-40Z" fill="#b08a58" stroke="#1d1712" stroke-width="3" stroke-linejoin="round"/>
      <rect x="-33" y="-27" width="66" height="${any ? 32 : 44}" rx="3" fill="#e6d5a4" stroke="#1d1712" stroke-width="2.5"/><text y="${any ? -3 : -7}" text-anchor="middle" class="port-label big">${any ? '3:1' : '2:1'}</text>${any ? '' : `<text y="11" text-anchor="middle" class="port-res big">${RES_NAME[type]}</text>`}</g>` };
  };
  const harbours = view.ports.map(port => {
    if (sea) return raftport(port);
    const { edge, type } = port;
    const e = GEO.edges[edge], h = GEO.hexes[e.hexes[0]], nx = (e.x - h.x) / 0.866, ny = (e.y - h.y) / 0.866, out = Math.sign(nx);
    const bx = X(e.x + nx * 0.72), by = Y(e.y + ny * 0.72) + 10, any = type === 'any', art = `ports/${type}`;
    let m = [e.a, e.b].map(v => { const q = GEO.vertices[v], x1 = X(q.x), y1 = Y(q.y) + 2; return pier(x1, y1, bx + (x1 - bx) * 0.36, by + (y1 - by) * 0.36); }).join('');
    const wake = `<g transform="translate(${bx} ${by}) scale(${out} 1)"><image href="${url('ports/wake')}" x="-42" y="-58" width="84" height="84"/></g>`;
    // the sign stands in open water, on the far side of the boat
    const lx = bx + out * 66, ly = by + ny * 24 - 4, w = any ? 40 : 50, hh = any ? 24 : 38;
    m += `<g class="port"><title>${any ? 'Harbour: trade any 3 alike for 1' : `Harbour: trade 2 ${RES_NAME[type]} for 1`}</title>
      <g transform="translate(${bx} ${by}) scale(${out} 1)"><image href="${url(has(art) ? art : 'ports/boat')}" x="-42" y="-58" width="84" height="84"/></g>
      <g transform="translate(${lx} ${ly})"><rect x="${-w / 2 + 2}" y="${-hh / 2 + 5}" width="${w}" height="${hh}" rx="3" fill="#0c2428" opacity=".55"/><rect x="${-w / 2}" y="${-hh / 2}" width="${w}" height="${hh}" rx="3" fill="#e6d5a4" stroke="#1d1712" stroke-width="2.5"/><text y="${any ? 6 : -1}" text-anchor="middle" class="port-label">${any ? '3:1' : '2:1'}</text>${any ? '' : `<text y="13" text-anchor="middle" class="port-res">${RES_NAME[type]}</text>`}</g></g>`;
    return { by, m, wake };
  }).sort((a, b) => a.by - b.by);
  s += harbours.map(x => x.wake).join('');                                          // all water first, then wood and sails
  L('piers').querySelectorAll('.harbour').forEach(e => e.remove());
  for (const x of harbours) insertPiece(g(x.m, { class: 'harbour' }), x.by, 'piers');
  L('land').innerHTML = s; s = '';                     // piers go between the beach and the land
  view.hexes.forEach((hx, i) => {
    if (hx.terrain === 'sea') return;
    const t = hx.terrain, art = i % 2 && has(`tiles/${t}-2`) ? `tiles/${t}-2` : `tiles/${t}`, w = 173.2, hgt = 200 * TILT;
    const img = k => `<image href="${url(k)}" x="${-w / 2}" y="${-hgt / 2}" width="${w}" height="${hgt}" preserveAspectRatio="none"/>`;
    const p = hexPts(1);
    s += at(i, `<g class="tile" data-hex="${i}" data-land="${t}"><polygon points="${pts(slab(1, RAISE + 2))}" fill="${SIDE[t]}" stroke="#1d1712" stroke-width="2.5" stroke-linejoin="round"/>
      <g clip-path="url(#tileclip)">${img(art)}<polygon points="${pts(p)}" fill="url(#bevel)"/></g>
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
  function roadMarkup(e, colour) {
    const a = GEO.vertices[GEO.edges[e].a], b = GEO.vertices[GEO.edges[e].b];
    let [x1, y1, x2, y2] = [X(a.x), top(a.y), X(b.x), top(b.y)]; if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const len = Math.hypot(x2 - x1, y2 - y1) * 0.72, ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    // straight up and down the screen: it points at you, so you see its top and the cut end nearest you
    if (Math.abs(x2 - x1) < 1) { const y0 = Math.min(y1, y2) + 5, l = Math.abs(y2 - y1) - 6; return `<g transform="translate(${x1} ${y0})"><rect x="-9" y="6" width="22" height="${l}" rx="5" fill="#1d1712" opacity=".35"/><g transform="translate(-9 0)">${pieceSVG('road-down', colour, 18, l, true)}</g></g>`; }
    return `<g transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2 - 3}) rotate(${ang})"><rect x="${-len / 2}" y="-3" width="${len}" height="15" rx="6" fill="#1d1712" opacity=".4"/><g transform="translate(${-len / 2} -10)">${pieceSVG('road', colour, len, 19, true)}</g></g>`;
  }
  // A building on the shore is wider than the land under it. What sticks out stands on a wooden deck, and the deck on posts
  // in the water. The deck follows the walls of the building (these are its corners on the ground: left, front, right, back),
  // and lies between the beach and the land, so it comes out from under the tiles.
  const FOOT = { settlement: [[-17, 4], [0, 11], [17.5, 3], [0.5, -4]], city: [[-40, 3], [-10, 17], [40, 5], [10, -9]] };
  const shore = v => (sea ? GEO.vertices[v].hexes.some(wet) : GEO.vertices[v].hexes.length < 3);
  const grown = (type, k) => { const f = FOOT[type], cx = (f[0][0] + f[2][0]) / 2, cy = (f[0][1] + f[2][1]) / 2; return f.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
  // how far a point on the ground lies inside the nearest land tile: 1 is its edge, 1.1 the end of the beach
  const reach = (x, y) => Math.min(...GEO.hexes.map((h, i) => { if (wet(i) || h.frame) return 9; const dx = Math.abs(x / U - h.x), dy = Math.abs(y / (U * TILT) - h.y); return Math.max(dx, dx / 2 + dy * 0.866) / 0.866; }));
  function deckMarkup(v, type) {
    const q = GEO.vertices[v], ox = X(q.x), oy = Y(q.y), big = type === 'city', [l, f, r, b] = grown(type, big ? 1.2 : 1.5), mix = (p, o, k) => [p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k];
    const seen = (p, dy = 0) => reach(ox + p[0], oy + p[1] + dy);
    const posts = [...(big ? [mix(b, l, 0.5), mix(b, r, 0.5)] : []), b, l, r, ...(big ? [mix(l, f, 0.5), mix(f, r, 0.34), mix(f, r, 0.67)] : []), f].map(p => {
      const at = seen(p); if (at < 1) return '';
      const [x, y] = p, foot = at < 1.09 ? 11 : 27;
      return (foot > 11 ? `<ellipse cx="${x}" cy="${y + foot}" rx="8.5" ry="3.4" fill="none" stroke="#a9cabb" stroke-width="1.8" opacity=".6"/>` : '') + `<path d="M${x} ${y + 3}V${y + foot}" stroke="#1d1712" stroke-width="7.6" stroke-linecap="round"/><path d="M${x} ${y + 3}V${y + foot - 0.6}" stroke="#7a5230" stroke-width="3.8" stroke-linecap="round"/>`;
    }).join('');
    const side = (p, o, fill) => `<polygon points="${pts([p, o, [o[0], o[1] + 7], [p[0], p[1] + 7]])}" fill="${fill}" stroke="#1d1712" stroke-width="2.4" stroke-linejoin="round"/>`, n = big ? 7 : 4;
    return `<g transform="translate(${ox} ${oy - 3})"><polygon points="${pts([l, f, r, b].map(([x, y]) => [x, y + 27]))}" fill="#0c2428" opacity=".42"/>${posts}${side(l, f, '#7d5733')}${side(f, r, '#573a20')}
      <polygon points="${pts([l, f, r, b])}" fill="#b98f5b" stroke="#1d1712" stroke-width="2.6" stroke-linejoin="round"/>${Array.from({ length: n - 1 }, (_, i) => { const p = mix(l, b, (i + 1) / n), o = mix(f, r, (i + 1) / n); return `<path d="M${p[0]} ${p[1]}L${o[0]} ${o[1]}" stroke="#1d1712" stroke-width="1.5" opacity=".6"/>`; }).join('')}<path d="M${l[0] + 2} ${l[1]}L${f[0]} ${f[1] - 1.4}L${r[0] - 2} ${r[1]}" fill="none" stroke="#e2bd86" stroke-width="1.6" opacity=".7"/></g>`;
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
  // Where a ship floats: on its side of the map, but clear of the beach.
  function berth(e) {
    const g = GEO.edges[e], land = g.hexes.find(h => !wet(h)), coastal = land !== undefined && g.hexes.some(wet), h = GEO.hexes[land], k = coastal ? 0.2 / 0.866 : 0;
    return [X(g.x + (coastal ? (g.x - h.x) * k : 0)), Y(g.y + (coastal ? (g.y - h.y) * k : 0)) + WATER];
  }
  // On the shore a ship is drawn as a pier in its owner's colour. It comes out from under the land and stands on posts in the
  // water, square to the coast. On open water it is a boat.
  function pierMarkup(e, from = -0.06) {
    const g = GEO.edges[e], h = GEO.hexes[g.hexes.find(x => !wet(x))], a = GEO.vertices[g.a], b = GEO.vertices[g.b], nx = (g.x - h.x) / 0.866, ny = (g.y - h.y) / 0.866, tx = b.x - a.x, ty = b.y - a.y;
    const far = view.ports.some(q => q.edge === e) ? 0.4 : 0.5, half = 0.17, p = (out, along, dy = 0) => [X(g.x + nx * out + tx * along), Y(g.y + ny * out + ty * along) + 3 + dy];
    const deck = [p(from, -half), p(far, -half), p(far, half), p(from, half)], ends = [p(far, -half), p(far, half)], line = (q, r, c, w, o = 1) => `<path d="M${q[0]} ${q[1]}L${r[0]} ${r[1]}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
    // the sides you can see: those that face down the screen
    const mid = deck.reduce((t, [, y]) => t + y / 4, 0), sides = deck.map((q, n) => [q, deck[(n + 1) % 4]]).slice(0, 3).filter(([q, r]) => (q[1] + r[1]) / 2 > mid + 1).map(([q, r]) => `<polygon points="${pts([q, r, [r[0], r[1] + 9], [q[0], q[1] + 9]])}" fill="var(--c-dark)" stroke="#1d1712" stroke-width="2.6" stroke-linejoin="round"/>`).join('');
    return `<polygon points="${pts([p(0.12, -half, 19), p(far + 0.03, -half, 19), p(far + 0.03, half, 19), p(0.12, half, 19)])}" fill="#0c2428" opacity=".45"/>${ends.map(([x, y]) => line([x, y + 2], [x, y + 20], '#1d1712', 9) + line([x, y + 2], [x, y + 19], '#6b4726', 4.6)).join('')}${sides}
      <polygon points="${pts(deck)}" fill="var(--c)" stroke="#1d1712" stroke-width="3" stroke-linejoin="round"/>${[0.13, 0.22, 0.31, 0.4].filter(o => o < far - 0.04).map(o => line(p(o, -half + 0.015), p(o, half - 0.015), 'var(--c-dark)', 2.6)).join('')}${ends.map(([x, y]) => line([x, y - 1], [x, y - 8], '#1d1712', 9.5) + line([x, y - 1], [x, y - 8], 'var(--c-lit)', 4.8)).join('')}`;
  }
  function shipMarkup(e, colour, from) {
    if (GEO.edges[e].hexes.some(h => !wet(h))) return pierMarkup(e, from);
    const [x, y] = berth(e);
    return `<g transform="translate(${x} ${y})"><ellipse cx="1" cy="9" rx="31" ry="9" fill="#0c2428" opacity=".55"/><g transform="translate(-31 -45)">${pieceSVG('ship', colour, 62, 58)}</g></g>`;
  }
  const pirateAt = i => [X(GEO.hexes[i].x), Y(GEO.hexes[i].y) + WATER];
  const pirateMarkup = `<ellipse cy="20" rx="44" ry="13" fill="#0c2428" opacity=".6"/><g transform="translate(-45 -60)">${pieceSVG('pirate', null, 90, 86)}</g>`;
  const robberAt = i => [X(GEO.hexes[i].x) - 46, top(GEO.hexes[i].y) + 6];
  function drop(el) {
    if (reduced()) return;
    el.animate([{ transform: 'translateY(-150px)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translateY(0)', opacity: 1, offset: 0.5, easing: 'ease-out' }, { transform: 'translateY(-16px)', offset: 0.7, easing: 'ease-in' }, { transform: 'translateY(0)', offset: 0.88 }, { transform: 'translateY(-3px)', offset: 0.94 }, { transform: 'none' }], { duration: 620 });
  }
  const hop = (el, dx, dy) => { if (!reduced()) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px)`, offset: 0.5 }, { transform: 'none' }], { duration: 560, easing: 'ease-in-out' }); };
  // back to front: whatever stands lower on the screen is nearer to you
  function insertPiece(el, y, layer = 'pieces') { el.dataset.y = y; const box = L(layer), after = [...box.children].find(c => +c.dataset.y > y); box.insertBefore(el, after || null); }

  function render(v, quiet) {
    if (landKey(v) !== landNow) { view = v; drawLand(v); }
    const colour = p => (p < 0 ? v.idle : v.players[p].colour);      // -1: an empty house, see layOut in rules.js
    svg.querySelectorAll('[data-land]').forEach(e => e.classList.toggle('dry', v.droughts.some(d => d.res === e.dataset.land)));
    for (const [at, b] of builds) if (!v.buildings[at]) { b.el.remove(); b.deck?.remove(); builds.delete(at); }        // taken by the plague
    for (const [e, el] of roads) if (v.roads[e] === undefined) { el.remove(); roads.delete(e); }      // moved, or lost
    // Roads and houses share one layer, back to front, so a road running toward you passes in front of its house.
    for (const [e, p] of Object.entries(v.roads)) if (!roads.has(e)) { const el = g(roadMarkup(+e, colour(p)), { style: vars(colour(p)), class: 'road' }); roads.set(e, el); insertPiece(el, Y(GEO.edges[e].y)); if (!quiet) drop(el); }
    for (const [at, b] of Object.entries(v.buildings)) {
      const old = builds.get(at);
      if (old?.type === b.type) continue;
      old?.el.remove(); old?.deck?.remove();
      const el = g(buildMarkup(+at, b.type, colour(b.p)), { style: vars(colour(b.p)), class: 'building' });
      const deck = shore(at) ? g(deckMarkup(+at, b.type), { class: 'building' }) : null; if (deck) { insertPiece(deck, Y(GEO.vertices[at].y), 'piers'); if (!quiet && !reduced()) deck.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }); }
      builds.set(at, { type: b.type, el, deck }); insertPiece(el, Y(GEO.vertices[at].y)); if (!quiet) drop(el);
    }
    if (sea) {
      const gone = [...ships].filter(([e, x]) => v.ships[e]?.p !== x.p); for (const [e, x] of gone) { x.el.remove(); ships.delete(e); }
      for (const [e, { p }] of Object.entries(v.ships)) if (!ships.has(e)) {
        const el = g(shipMarkup(+e, colour(p)), { style: vars(colour(p)), class: 'ship' }), [x, y] = berth(+e), from = gone.find(([, o]) => o.p === p); ships.set(e, { p, el }); if (GEO.edges[e].hexes.some(h => !wet(h))) insertPiece(el, Y(GEO.edges[e].y) + 1, 'piers'); else insertPiece(el, y - WATER + 2);
        if (!quiet && from) { const [fx, fy] = berth(+from[0]); if (!reduced()) el.animate([{ transform: `translate(${fx - x}px,${fy - y}px)` }, { transform: 'none' }], { duration: 900, easing: 'ease-in-out' }); } else if (!quiet) drop(el);
      }
      for (const [at, el] of gifts) if (!v.bonus[at]) { el.remove(); gifts.delete(at); }
      for (const [at, n] of Object.entries(v.bonus)) if (!gifts.has(at)) { const q = GEO.vertices[at], el = g(`<g transform="translate(${X(q.x) + 27} ${top(q.y) + 9})"><circle r="14.5" fill="#1d1712"/><circle r="12.5" fill="#d9a441"/><text y="6" text-anchor="middle" class="gift">+${n}</text></g>`, { class: 'building' }); gifts.set(at, el); insertPiece(el, Y(q.y) + 1); }
      if (pirate?.at !== v.pirate) {
        const [x, y] = pirateAt(v.pirate), from = pirate && pirateAt(pirate.at); pirate?.el.remove();
        const el = g(`<g>${pirateMarkup}</g>`, { class: 'robber', transform: `translate(${x} ${y})` }); pirate = { at: v.pirate, el }; insertPiece(el, y);
        if (from && !quiet && !reduced()) el.firstChild.animate([{ transform: `translate(${from[0] - x}px,${from[1] - y}px)` }, { transform: 'none' }], { duration: 1000, easing: 'ease-in-out' });
      }
    }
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
  function lift(e) { for (const [k, el] of roads) el.classList.toggle('lifted', +k === e); for (const [k, x] of ships) x.el.classList.toggle('lifted', +k === e); }      // the road being moved
  function flash(hexes) { for (const i of new Set(hexes)) svg.querySelector(`.tile[data-hex="${i}"]`)?.animate([{ transform: 'none' }, { transform: 'translateY(-9px)', filter: 'brightness(1.35)' }, { transform: 'none' }], { duration: 650, easing: 'ease-in-out' }); }

  /* ----- choosing a spot ----- */
  function spots(kind, ids, onpick, colour) {
    const box = L('spots'); box.innerHTML = ''; box.setAttribute('style', colour ? vars(colour) : '');
    svg.classList.toggle('choosing', ids.length > 0);
    ids.forEach((id, n) => {
      let inner;
      if (kind === 'hex') inner = `<g transform="translate(${X(GEO.hexes[id].x)} ${Y(GEO.hexes[id].y) - RAISE})"><polygon class="mark hexmark" points="${pts(hexPts(0.9))}"/></g>`;
      else if (kind === 'pirate') { const [x, y] = pirateAt(id); inner = `<g transform="translate(${x} ${y})"><polygon class="mark hexmark" points="${pts(hexPts(GEO.hexes[id].frame ? 0.6 : 0.86))}"/></g>`; }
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
    if (kind === 'pirate') { const [x, y] = pirateAt(id); m = `<g transform="translate(${x} ${y})">${pirateMarkup}</g>`; }
    else if (kind === 'ship') m = shipMarkup(id, colour, 0.02);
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
  const redraw = () => { clearTimeout(rest); cancelAnimationFrame(tick); tick = 0; held = null; svg.style.transform = svg.style.willChange = ''; clampCam(); drawn = { z, tx, ty }; cam.setAttribute('transform', `translate(${tx} ${ty}) scale(${z})`); onmove(); };
  const stretch = () => { tick = 0; const k = z / held.z, u = held.m.a; svg.style.transform = `translate(${(tx - held.tx * k) * u}px, ${(ty - held.ty * k) * u}px) scale(${k})`; onmove(); };
  const setCam = () => {
    if (!held) { const m = svg.getScreenCTM(), r = svg.getBoundingClientRect(); held = { ...drawn, m }; svg.style.willChange = 'transform'; svg.style.transformOrigin = `${m.e - r.x}px ${m.f - r.y}px`; }
    clampCam(); tick ||= requestAnimationFrame(stretch); clearTimeout(rest); rest = setTimeout(redraw, 160);
  };
  const toSvg = (x, y) => new DOMPoint(x, y).matrixTransform(screen().inverse());
  const zoomAt = (k, x, y, then = setCam) => { const p = toSvg(x, y), nz = Math.max(0.7, Math.min(3.2, z * k)); tx = p.x - ((p.x - tx) * nz) / z; ty = p.y - ((p.y - ty) * nz) / z; z = nz; then(); };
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
  const [zin, zout, home] = host.querySelectorAll('.zoom button');
  zin.onclick = () => zoomAt(1.3, ...mid(), redraw); zout.onclick = () => zoomAt(1 / 1.3, ...mid(), redraw); home.onclick = () => { z = 1; tx = ty = 0; redraw(); };

  return { render, lift, spots, ghost, pointOf, flash, onCamera: f => { onmove = f; }, onKnight: f => { onknight = f; } };
}
