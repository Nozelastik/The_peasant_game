// Physical cards: what they look like and how they fly.
import { h, $, reduced, uiScale } from './dom.js';
import { url, has } from './assets.js';
import { DEV } from '../flavour.js';
import { FORTUNE } from '../engine/fortune.js';

export const backOf = key => (key.startsWith('dev') || key === 'back-dev' ? 'cards/back-dev' : 'cards/back-resource');
const img = key => h('img', { src: url(key), alt: '', draggable: false });
export const isDev = k => k in DEV;

// card('wood') | card('knight') | card(null, 'dev') for a face-down one
export function card(face, back = 'resource') {
  if (!face) return h(`div.card.down.${back}`, img(`cards/back-${back}`));
  const pic = (key, cls) => has(key) && h('img.' + cls, { src: url(key), alt: '', draggable: false }), shine = has('cards/shine') && img('cards/shine');
  if (face.startsWith('fortune-')) {        // a blank card with your picture in the window and the words below it
    const { text } = FORTUNE[face.slice(8)], size = text.length > 175 ? 6.3 : text.length > 130 ? 7.2 : text.length > 90 ? 8.2 : 9.4;
    return h('div.card.fortune', { role: 'img', 'aria-label': text }, img('cards/fortune'), pic(`cards/${face}`, 'window'), h('div.words', h('span', { style: { fontSize: size + 'cqw' } }, text)), shine);
  }
  if (isDev(face)) {                        // the same idea in red, with a title
    const { name, note } = DEV[face];
    return h(`div.card.dev-${face}`, { role: 'img', 'aria-label': name }, img('cards/dev'), pic(`cards/dev-${face}`, 'window'), h('div.words', h('div', h(name.length > 12 ? 'strong.long' : 'strong', name), h('span', note))), shine);
  }
  // a resource: the frame carries the name, your picture goes in the middle
  return h(`div.card.${face}`, { role: 'img', 'aria-label': face }, img(`cards/frame-${face}`), pic(`cards/${face}`, 'art'), shine);
}
// A sheep somebody named after winning.
export const namedSheep = name => { const c = card('sheep'); c.append(h('span.sheepname', name)); c.setAttribute('aria-label', `Sheep named ${name}`); return c; };
// Little row of cards for popups, notices and costs.
export const miniCards = res => h('span.minis', Object.entries(res).filter(([, n]) => n > 0).map(([r, n]) => h('span.mini', { title: `${n} ${r}` }, card(r), n > 1 && h('b', String(n)))));

const centre = t => { const r = t instanceof Element ? t.getBoundingClientRect() : t; return r.width === undefined ? { x: r.x, y: r.y } : { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; };
// Send one card through the air. face null = stays face-down. flip = turns over on the way.
export function fly({ from, to, face = null, back = 'resource', flip = false, delay = 0, ms = 560, size = 64, endSize = size, spin = 0 }) {
  if (reduced() || document.hidden || !from || !to) return Promise.resolve();
  const a = centre(from), b = centre(to);
  if ([a.x, a.y, b.x, b.y].some(v => !Number.isFinite(v))) return Promise.resolve();
  const inner = h('div.flyer-in', face && h('div.side.front', card(face)), h('div.side.back', card(null, back)));
  const el = h('div.flyer', { style: { width: size * uiScale() + 'px' } }, inner);
  $('#fx').append(el);
  const r0 = -14 + Math.random() * 28 + spin, r1 = -5 + Math.random() * 10, k = endSize / size, lift = Math.min(130, 40 + Math.abs(a.x - b.x) * 0.16);
  const T = (p, dy, r, s) => `translate(${p.x}px,${p.y + dy}px) translate(-50%,-50%) rotate(${r}deg) scale(${s})`;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const move = el.animate([{ transform: T(a, 0, r0, 0.6), opacity: 0 }, { transform: T(a, -14, r0, 1), opacity: 1, offset: 0.14 }, { transform: T(mid, -lift, (r0 + r1) / 2, (1 + k) / 2 * 1.08), offset: 0.56 }, { transform: T(b, 0, r1, k), opacity: 1 }], { duration: ms, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
  const up = face && !flip ? 0 : 180;
  inner.style.transform = `rotateY(${up}deg)`;
  if (flip) inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.3 }, { transform: 'rotateY(0deg)' }], { duration: ms, delay, fill: 'both', easing: 'ease-in-out' });
  return move.finished.catch(() => {}).then(() => el.remove());
}
