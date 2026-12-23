// Draws the island. A flat hex map, tilted: x stays, y is squashed, height goes up.
// That gives depth while every tile stays readable and every click lands true.
import { GEO } from '../engine/geometry.js';
import { RES_NAME } from '../flavour.js';
import { twoIsTwelve } from '../engine/rules.js';
import { url, has, pieceSVG, paint } from './assets.js';
import { reduced } from './dom.js';

const U = 100, TILT = 0.8, RAISE = 11, BASE = 20;          // hex radius, tilt, tile height, island height
const X = x => x * U, Y = y => y * U * TILT;
const NS = 'http://www.w3.org/2000/svg';
const pts = l => l.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const hexPts = (r, dy = 0) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 90); return [Math.cos(a) * r * U, Math.sin(a) * r * U * TILT + dy]; });
// silhouette of a slab: the hex top plus its sides going down by d
const slab = (r, d) => { const p = hexPts(r); return [p[0], p[1], p[2], [p[2][0], p[2][1] + d], [p[3][0], p[3][1] + d], [p[4][0], p[4][1] + d], p[4], p[5]]; };
const SIDE = { wood: '#1c2d19', sheep: '#566a2b', wheat: '#87611c', brick: '#5f2f1d', ore: '#383d3e', desert: '#94794a' };
const SPOT = { settlement: 'corner', city: 'settlement', road: 'edge', hex: 'land' };

export function createBoard(host, view) {
  host.innerHTML = `<svg class="board" viewBox="-604 -462 1208 936" role="group" aria-label="The island">
    <defs>
      <clipPath id="tileclip"><polygon points="${pts(hexPts(0.955))}"/></clipPath>
      <pattern id="seapat" width="900" height="560" patternUnits="userSpaceOnUse"><image href="${url('board/sea')}" width="900" height="560" preserveAspectRatio="none"/></pattern>
      <pattern id="framepat" width="380" height="300" patternUnits="userSpaceOnUse"><image href="${url('board/frame')}" width="380" height="300" preserveAspectRatio="none"/></pattern>
      <linearGradient id="bevel" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="#fff3cf" stop-opacity=".3"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#140d08" stop-opacity=".36"/></linearGradient>
      <filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="16"/></filter>
      <filter id="soft2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
    </defs>
    <g class="cam"><g class="static"></g><g class="tokens"></g><g class="pieces"></g><g class="spots"></g><g class="ghost"></g></g></svg>
    <div class="zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Show the whole island">⌂</button></div>`;
  const svg = host.querySelector('svg'), cam = svg.querySelector('.cam'), L = n => svg.querySelector('.' + n);
  const g = (html, attrs = {}) => { const e = document.createElementNS(NS, 'g'); e.innerHTML = html; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  /* ----- things that never move ----- */
  const R6 = 6.02, frame = r => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return [Math.cos(a) * r * U, Math.sin(a) * r * U * TILT]; });
  const fo = frame(R6 + 0.26), low = [fo[0], fo[1], fo[2], fo[3]].map(([x, y]) => [x, y + 26]);
  let s = `<polygon points="${pts(fo.map(([x, y]) => [x + 8, y + 44]))}" fill="#000" opacity=".55" filter="url(#soft)"/>
    <polygon points="${pts([fo[3], ...low.slice().reverse(), fo[0]])}" fill="#3a2614" stroke="#1d1712" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="${pts(fo)}" fill="url(#framepat)" stroke="#1d1712" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="${pts(frame(R6))}" fill="url(#seapat)" stroke="#1d1712" stroke-width="5" stroke-linejoin="round"/>
    <polygon points="${pts(frame(R6 - 0.06))}" fill="none" stroke="#0d2529" stroke-width="12" opacity=".45" stroke-linejoin="round"/>`;
  const at = (i, inner, dy = 0) => `<g transform="translate(${X(GEO.hexes[i].x)} ${Y(GEO.hexes[i].y) + dy})">${inner}</g>`;
  const each = (inner, dy) => GEO.hexes.map((_, i) => at(i, inner, dy)).join('');
  s += `<g filter="url(#soft2)" opacity=".5">${each(`<polygon points="${pts(hexPts(1.16))}" fill="#08191c"/>`, BASE + 12)}</g>`;
  s += `<g opacity=".5">${each(`<polygon points="${pts(hexPts(1.24))}" fill="#a9cabb"/>`, BASE)}</g>${each(`<polygon points="${pts(hexPts(1.2))}" fill="#3b777a"/>`, BASE)}`;
  s += each(`<polygon points="${pts(slab(1.1, BASE))}" fill="#8d7440" stroke="#1d1712" stroke-width="7" stroke-linejoin="round"/>`) + each(`<polygon points="${pts(slab(1.1, BASE))}" fill="#8d7440"/>`) + each(`<polygon points="${pts(hexPts(1.1))}" fill="#d3b878"/>`);
  // harbours lie on top of the sand and under the land tiles
  view.ports.forEach(({ edge, type }) => {
    const e = GEO.edges[edge], h = GEO.hexes[e.hexes[0]], nx = (e.x - h.x) / 0.866, ny = (e.y - h.y) / 0.866;
    const bx = X(e.x + nx * 0.68), by = Y(e.y + ny * 0.68) + 8, any = type === 'any', art = any ? 'ports/any' : `ports/${type}`;
    for (const v of [e.a, e.b]) { const q = GEO.vertices[v], x1 = X(q.x), y1 = Y(q.y) + 6, x2 = bx + (x1 - bx) * 0.3, y2 = by + (y1 - by) * 0.3; s += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#1d1712" stroke-width="17"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#94724a" stroke-width="11"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#1d1712" stroke-width="11" stroke-dasharray="2.5 9"/>`; }
    s += `<g class="port" transform="translate(${bx} ${by})"><title>${any ? 'Harbour: trade any 3 alike for 1' : `Harbour: trade 2 ${RES_NAME[type]} for 1`}</title>
      <image href="${url(has(art) ? art : 'ports/boat')}" x="-39" y="-50" width="78" height="66"/>
      <g transform="translate(0 20)"><rect x="-39" y="-12" width="78" height="25" rx="3" fill="#e6d5a4" stroke="#1d1712" stroke-width="2.5" transform="rotate(${(edge % 5) - 2})"/><text y="7" text-anchor="middle" class="port-label">${any ? '3:1 any' : `2:1 ${RES_NAME[type]}`}</text></g></g>`;
  });
  view.hexes.forEach((hx, i) => {
    const t = hx.terrain, art = i % 2 && has(`tiles/${t}-2`) ? `tiles/${t}-2` : `tiles/${t}`, w = 173.2, hgt = 200 * TILT;
    const img = k => `<image href="${url(k)}" x="${-w / 2}" y="${-hgt / 2}" width="${w}" height="${hgt}" preserveAspectRatio="none"/>`;
    const p = hexPts(0.955);
    s += at(i, `<g class="tile" data-hex="${i}"><polygon points="${pts(slab(0.955, RAISE + 3))}" fill="${SIDE[t]}" stroke="#1d1712" stroke-width="2.5" stroke-linejoin="round"/>
      <g clip-path="url(#tileclip)">${img(art)}<polygon points="${pts(p)}" fill="url(#bevel)"/></g>
      <polyline points="${pts([p[4], p[5], p[0], p[1]])}" fill="none" stroke="#fff1c8" stroke-width="3" opacity=".5" stroke-linejoin="round"/>
      <polygon points="${pts(p)}" fill="none" stroke="#1d1712" stroke-width="2.5" stroke-linejoin="round"/>
      ${has('board/tile-border') ? img('board/tile-border') : ''}${has(`tiles/${t}-overlay`) ? img(`tiles/${t}-overlay`) : ''}</g>`, -RAISE);
  });
  L('static').innerHTML = s;
  L('tokens').innerHTML = view.hexes.map((hx, i) => {
    if (!hx.number) return '';
    const hot = hx.number === 6 || hx.number === 8, both = twoIsTwelve(view) && (hx.number === 2 || hx.number === 12), n = both ? 2 : 6 - Math.abs(7 - hx.number);
    return at(i, `<g class="token" data-hex="${i}"><ellipse cy="9" rx="28" ry="23" fill="#1d1712" opacity=".55"/><ellipse cy="4" rx="27" ry="22.5" fill="#9c8450" stroke="#1d1712" stroke-width="2"/>
      <image href="${url('board/token')}" x="-28" y="-24" width="56" height="46" preserveAspectRatio="none"/>
      <text y="6" text-anchor="middle" class="${hot ? 'hot' : both ? 'both' : ''}">${both ? '2/12' : hx.number}</text><g fill="${hot ? '#a32a22' : '#1d1712'}">${Array.from({ length: n }, (_, k) => `<circle cx="${(k - (n - 1) / 2) * 6}" cy="13" r="1.9"/>`).join('')}</g></g>`, -RAISE);
  }).join('');

  /* ----- pieces ----- */
  const roads = new Map(), builds = new Map();
  let robber = null;
  const vars = c => Object.entries(paint(c)).map(([k, v]) => `${k}:${v}`).join(';');
  function roadMarkup(e, colour) {
    const a = GEO.vertices[GEO.edges[e].a], b = GEO.vertices[GEO.edges[e].b];
    let [x1, y1, x2, y2] = [X(a.x), Y(a.y), X(b.x), Y(b.y)]; if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const len = Math.hypot(x2 - x1, y2 - y1) * 0.72, ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    return `<g transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2 - 3}) rotate(${ang})"><rect x="${-len / 2}" y="-3" width="${len}" height="15" rx="6" fill="#1d1712" opacity=".4"/><g transform="translate(${-len / 2} -10)">${pieceSVG('road', colour, len, 19, true)}</g></g>`;
  }
  function buildMarkup(v, type, colour) {
    const q = GEO.vertices[v], [w, hh] = type === 'city' ? [64, 70] : [46, 46];
    return `<g transform="translate(${X(q.x)} ${Y(q.y)})"><ellipse cx="3" cy="4" rx="${w * 0.52}" ry="${w * 0.24}" fill="#1d1712" opacity=".45"/><g transform="translate(${-w / 2} ${-hh + 13})">${pieceSVG(type, colour, w, hh)}</g></g>`;
  }
  const robberAt = i => [X(GEO.hexes[i].x) - 46, Y(GEO.hexes[i].y) + 6];
  function drop(el) {
    if (reduced()) return;
    el.animate([{ transform: 'translateY(-150px)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translateY(0)', opacity: 1, offset: 0.5, easing: 'ease-out' }, { transform: 'translateY(-16px)', offset: 0.7, easing: 'ease-in' }, { transform: 'translateY(0)', offset: 0.88 }, { transform: 'translateY(-3px)', offset: 0.94 }, { transform: 'none' }], { duration: 620 });
  }
  function insertPiece(el, y) { el.dataset.y = y; const after = [...L('pieces').children].find(c => +c.dataset.y > y); L('pieces').insertBefore(el, after || null); }

  function render(v, quiet) {
    const colour = p => v.players[p].colour;
    for (const [e, el] of roads) if (v.roads[e] === undefined) { el.remove(); roads.delete(e); }      // moved by a road amendment
    // Roads and houses share one layer, back to front, so a road running toward you passes in front of its house.
    for (const [e, p] of Object.entries(v.roads)) if (!roads.has(e)) { const el = g(roadMarkup(+e, colour(p)), { style: vars(colour(p)), class: 'road' }); roads.set(e, el); insertPiece(el, Y(GEO.edges[e].y)); if (!quiet) drop(el); }
    for (const [at, b] of Object.entries(v.buildings)) {
      const old = builds.get(at);
      if (old?.type === b.type) continue;
      old?.el.remove();
      const el = g(buildMarkup(+at, b.type, colour(b.p)), { style: vars(colour(b.p)), class: 'building' });
      builds.set(at, { type: b.type, el }); insertPiece(el, Y(GEO.vertices[at].y)); if (!quiet) drop(el);
    }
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
  function lift(e) { for (const [k, el] of roads) el.classList.toggle('lifted', +k === e); }      // the road being moved
  function flash(hexes) { for (const i of new Set(hexes)) svg.querySelector(`.tile[data-hex="${i}"]`)?.animate([{ transform: 'none' }, { transform: 'translateY(-9px)', filter: 'brightness(1.35)' }, { transform: 'none' }], { duration: 650, easing: 'ease-in-out' }); }

  /* ----- choosing a spot ----- */
  function spots(kind, ids, onpick, colour) {
    const box = L('spots'); box.innerHTML = ''; box.setAttribute('style', colour ? vars(colour) : '');
    svg.classList.toggle('choosing', ids.length > 0);
    ids.forEach((id, n) => {
      let inner;
      if (kind === 'hex') inner = `<g transform="translate(${X(GEO.hexes[id].x)} ${Y(GEO.hexes[id].y) - RAISE})"><polygon class="mark hexmark" points="${pts(hexPts(0.9))}"/></g>`;
      else if (kind === 'road') { const a = GEO.vertices[GEO.edges[id].a], b = GEO.vertices[GEO.edges[id].b], m = (k, l) => k + (l - k) * 0.2, d = `M${X(m(a.x, b.x))} ${Y(m(a.y, b.y))}L${X(m(b.x, a.x))} ${Y(m(b.y, a.y))}`; inner = `<path d="${d}" class="hit" stroke-width="40"/><path d="${d}" class="rim"/><path d="${d}" class="mark roadmark"/>`; }
      else { const q = GEO.vertices[id]; inner = `<g transform="translate(${X(q.x)} ${Y(q.y) - (kind === 'city' ? 12 : 0)})"><circle r="${kind === 'city' ? 34 : 29}" class="hit"/><ellipse rx="${kind === 'city' ? 34 : 17}" ry="${kind === 'city' ? 30 : 14}" class="mark ${kind === 'city' ? 'ring' : 'dot'}"/></g>`; }
      const el = g(inner, { class: 'spot', tabindex: 0, role: 'button', 'data-id': id, 'aria-label': `${SPOT[kind]} ${n + 1} of ${ids.length}` });
      el.addEventListener('click', () => { if (!dragged) onpick(id); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onpick(id); } });
      box.append(el);
    });
  }
  function ghost(kind, id, colour) {
    const box = L('ghost'); box.innerHTML = '';
    svg.querySelectorAll('.spot').forEach(e => e.classList.toggle('picked', kind !== null && +e.dataset.id === id));
    if (kind === null) return;
    let m;
    if (kind === 'hex') { const [x, y] = robberAt(id); m = `<g transform="translate(${x - 24} ${y - 58})">${pieceSVG('robber', null, 48, 69)}</g>`; } else m = kind === 'road' ? roadMarkup(id, colour) : buildMarkup(id, kind, colour);
    box.append(g(m, { class: 'floating', style: colour ? vars(colour) : '' }));
  }
  // where something is on the screen, in page pixels
  function pointOf(kind, id) {
    const q = kind === 'hex' ? GEO.hexes[id] : kind === 'road' ? GEO.edges[id] : GEO.vertices[id];
    const p = new DOMPoint(X(q.x), Y(q.y) - (kind === 'hex' ? RAISE : 8)).matrixTransform(cam.getScreenCTM());
    return { x: p.x, y: p.y };
  }

  /* ----- zoom and pan ----- */
  let z = 1, tx = 0, ty = 0, dragged = false, onmove = () => {};
  const fingers = new Map(); let pinch = 0;
  const setCam = () => { const m = 640 * z, n = 480 * z; tx = Math.max(-m, Math.min(m, tx)); ty = Math.max(-n, Math.min(n, ty)); cam.setAttribute('transform', `translate(${tx} ${ty}) scale(${z})`); onmove(); };
  const toSvg = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  const zoomAt = (k, x, y) => { const p = toSvg(x, y), nz = Math.max(0.7, Math.min(3.2, z * k)); tx = p.x - ((p.x - tx) * nz) / z; ty = p.y - ((p.y - ty) * nz) / z; z = nz; setCam(); };
  const mid = () => { const r = svg.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0014)), e.clientX, e.clientY); }, { passive: false });
  svg.addEventListener('pointerdown', e => { if (!fingers.size) dragged = false; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); pinch = 0; });
  svg.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const ox = f.x, oy = f.y; f.x = e.clientX; f.y = e.clientY;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; dragged = true; return; }
    if (!dragged && Math.hypot(f.x - f.sx, f.y - f.sy) < 7) return;
    if (!dragged) { dragged = true; try { svg.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }
    const k = 1 / svg.getScreenCTM().a; tx += (f.x - ox) * k; ty += (f.y - oy) * k; setCam();
  });
  const up = e => { fingers.delete(e.pointerId); pinch = 0; };
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) svg.addEventListener(ev, up);
  const [zin, zout, home] = host.querySelectorAll('.zoom button');
  zin.onclick = () => zoomAt(1.3, ...mid()); zout.onclick = () => zoomAt(1 / 1.3, ...mid()); home.onclick = () => { z = 1; tx = ty = 0; setCam(); };

  return { render, lift, spots, ghost, pointOf, flash, onCamera: f => { onmove = f; } };
}
