// Physical cards: what they look like and how they fly.
import { h, $, reduced, sleep, uiScale } from './dom.js';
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
// A sheep somebody named after winning. A long name is written smaller, so that it always fits on the tag (--fit: letter size, in card widths).
const ruler = document.createElement('canvas').getContext('2d');
const fit = name => { ruler.font = '700 100px "Grenze Gotisch"'; return Math.min(0.167, 0.86 / (ruler.measureText(name).width / 100 + 0.7)); };
export const namedSheep = name => { const c = card('sheep'); c.append(h('span.sheepname', { style: { '--fit': fit(name).toFixed(3) } }, name)); c.setAttribute('aria-label', `Sheep named ${name}`); return c; };
// Little row of cards for popups, notices and costs.
export const miniCards = res => h('span.minis', Object.entries(res).filter(([, n]) => n > 0).map(([r, n]) => h('span.mini', { title: `${n} ${r}` }, card(r), n > 1 && h('b', String(n)))));

// Where a card of the hand lies: its middle on the screen, its width and its angle.
export const spot = slot => { const { x, y } = centre(slot), m = new DOMMatrix(getComputedStyle(slot).transform); return { x, y, size: slot.offsetWidth, tilt: (Math.atan2(m.b, m.a) * 180) / Math.PI }; };
const centre = t => { const r = t instanceof Element ? t.getBoundingClientRect() : t; return r.width === undefined ? { x: r.x, y: r.y } : { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; };
// Send one card through the air. face null = stays face-down. flip = turns over on the way. from: a card that lies there already,
// at its full size, leaves without fading in. to: `level` makes it arrive straight.
export function fly({ from, to, face = null, back = 'resource', flip = false, delay = 0, ms = 560, size = 64, endSize = size, spin = 0, lying = false, level = false }) {
  if (reduced() || document.hidden || !from || !to) return Promise.resolve();
  const a = centre(from), b = centre(to);
  if ([a.x, a.y, b.x, b.y].some(v => !Number.isFinite(v))) return Promise.resolve();
  const inner = h('div.flyer-in', face && h('div.side.front', card(face)), h('div.side.back', card(null, back)));
  const full = Math.max(size, endSize), el = h('div.flyer', { style: { width: full * uiScale() + 'px' } }, inner);      // drawn once, at its largest
  $('#fx').append(el);
  const r0 = lying ? from.tilt || 0 : -14 + Math.random() * 28 + spin, r1 = level ? 0 : -5 + Math.random() * 10, k0 = size / full, k1 = endSize / full, lift = Math.min(130, 40 + Math.abs(a.x - b.x) * 0.16);
  const T = (p, dy, r, s) => `translate(${p.x}px,${p.y + dy}px) translate(-50%,-50%) rotate(${r}deg) scale(${s})`;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const move = el.animate([...(lying ? [{ transform: T(a, 0, r0, k0), opacity: 1 }] : [{ transform: T(a, 0, r0, k0 * 0.6), opacity: 0 }, { transform: T(a, -14, r0, k0), opacity: 1, offset: 0.14 }]), { transform: T(mid, -lift, (r0 + r1) / 2, Math.min(1, (k0 + k1) / 2 * 1.08)), offset: 0.56 }, { transform: T(b, 0, r1, k1), opacity: 1 }], { duration: ms, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
  const up = face && !flip ? 0 : 180;
  inner.style.transform = `rotateY(${up}deg)`;
  if (flip) inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.3 }, { transform: 'rotateY(0deg)' }], { duration: ms, delay, fill: 'both', easing: 'ease-in-out' });
  return move.finished.catch(() => {}).then(() => el.remove());
}

// A card that is new in the hand makes the journey itself, from wherever it came from to its place. No copy that is swapped for the
// real one at the end, so nothing can jump, and whatever happens to the animation, the card is there.
export function land(slot, { from, size = 60, tilt, delay = 0, ms = 640, lying = false }) {
  slot.classList.remove('arriving');
  if (reduced() || document.hidden || !from) return Promise.resolve();
  const a = centre(from), b = spot(slot), ui = uiScale(), x = (a.x - b.x) / ui, y = (a.y - b.y) / ui, k = size / b.size, r = tilt ?? -14 + Math.random() * 28, lift = Math.min(130, 40 + Math.abs(a.x - b.x) * 0.16) / ui;
  if (![x, y, k].every(Number.isFinite)) return Promise.resolve();
  const T = (x, y, r, s) => `translate(${x}px,${y}px) rotate(${r}deg) scale(${s})`;
  slot.classList.add('landing');
  const move = slot.animate([...(lying ? [{ transform: T(x, y, r, k), opacity: 1 }] : [{ transform: T(x, y, r, k * 0.6), opacity: 0 }, { transform: T(x, y - 14 / ui, r, k), opacity: 1, offset: 0.14 }]),
    { transform: T(x / 2, y / 2 - lift, (r + b.tilt) / 2, ((k + 1) / 2) * 1.04), offset: 0.56 }, { transform: T(0, 0, b.tilt, 1), opacity: 1 }], { duration: ms, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' });
  return move.finished.catch(() => {}).then(() => slot.classList.remove('landing'));
}

// A card flies from a pile straight to its place in a popup, turning over on the way, while the popup appears around it. One
// movement, and the popup is drawn before it starts. Returns when the card lies still.
export function deal(dlg, { from, back = 'dev', ms = 820 }) {
  const slot = dlg.querySelector('.card'), sheet = dlg.querySelector('.sheet');
  if (reduced() || document.hidden || !from || !slot) return Promise.resolve();
  dlg.classList.add('dealt');
  const a = centre(from), b = centre(slot), ui = uiScale(), w = slot.offsetWidth * ui, m = new DOMMatrix(getComputedStyle(slot).transform), tilt = (Math.atan2(m.b, m.a) * 180) / Math.PI, k = Math.min(1, (a.w || 80) / w);
  const face = slot.cloneNode(true), inner = h('div.flyer-in', h('div.side.front', face), h('div.side.back', card(null, back))), el = h('div.flyer.dealing', { style: { width: w + 'px' } }, inner);
  face.style.cssText = 'width: 100%; margin: 0; transform: none'; slot.style.visibility = 'hidden'; dlg.append(el);
  const T = (p, dy, r, s) => `translate(${p.x}px,${p.y + dy}px) translate(-50%,-50%) rotate(${r}deg) scale(${s})`, all = { duration: ms, fill: 'both' };
  const move = el.animate([{ transform: T(a, 0, 0, k) }, { transform: T({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, -60, tilt + 9, (1 + k) / 2), offset: 0.5 }, { transform: T(b, 0, tilt, 1) }], { ...all, easing: 'cubic-bezier(.35,.05,.25,1)' });
  inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.15 }, { transform: 'rotateY(0deg)', offset: 0.85 }, { transform: 'rotateY(0deg)' }], { ...all, easing: 'ease-in-out' });
  sheet.animate([{ opacity: 0, transform: 'translateY(18px) scale(.97)' }, { opacity: 0, transform: 'translateY(18px) scale(.97)', offset: 0.45 }, { opacity: 1, transform: 'none' }], { duration: ms, easing: 'ease-out', fill: 'backwards' });
  return Promise.race([move.finished.catch(() => {}), sleep(ms + 400)]).then(() => { slot.style.visibility = ''; el.remove(); });      // the card shows even if the browser never finishes the flight
}
// Where a popup's card lies, for a flight that goes on from there.
export const lies = dlg => { const slot = dlg?.querySelector('.card'); return slot && spot(slot); };
