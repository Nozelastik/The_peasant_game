// The game screen: rafts around the board, cards in hand, dice and actions on the right.
// It shows a view and sends actions. It never changes the game itself.
import { RESOURCES, COSTS, SHEEP_NAME } from '../engine/config.js';
import * as R from '../engine/rules.js';
import { geoOf } from '../engine/geometry.js';
import { FORTUNE, CHOICES } from '../engine/fortune.js';
import { h, fill, $, popup, closePopup, popupKey, popupOpen, toast, complain, sleep, drawn, reduced, uiScale } from './dom.js';
import { url, pictures, pieceIcon, paint } from './assets.js';
import { card, deal, fly, lies, miniCards, namedSheep, spot } from './cards.js';
import { createBoard } from './board.js';
import { createDice } from './dice.js';
import { sfx, soundOn, setSound } from './sound.js';
import { BEFORE, AFTER } from '../effects.js';
import { DEV, AWARD, LOG, RES_NAME, RAID, SAIL, devText } from '../flavour.js';

const none = () => Object.fromEntries(RESOURCES.map(r => [r, 0]));

export function mountTable(app, game, { exit }) {
  let view = null, shown = null, mode = null, picked = null, busy = false, waiting = false, dead = false;
  const queue = [];
  const rules = R.rulesOf(game.kind === 'local' ? game.state : game.room), raids = !!rules.raid, sea = !!rules.sea;      // fixed for the whole game

  /* ---------- skeleton ---------- */
  const el = {
    others: h('section.others', { 'aria-label': 'Other peasants' }), mine: h('section.mine', { 'aria-label': 'Your raft' }), boardHost: h('div.board-host'),
    ribbon: h('div.ribbon', { role: 'status', 'aria-live': 'polite' }), banner: h('div.banner', { 'aria-hidden': 'true' }), confirm: h('div.confirm', { hidden: true }), offers: h('div.offers'), hold: h('div.hold', { 'aria-hidden': 'true' }),
    total: h('output.total', { 'aria-label': 'Dice total' }), roll: h('button.primary.roll', { type: 'button', onclick: () => act({ type: 'roll' }) }, 'Roll the dice'),
    pile: h('div.pile', { role: 'img' }), bank: h('div.pile.bankpile', { role: 'img' }), fortune: h('div.pile', { role: 'img' }), actions: h('div.actions'), drought: h('div.drought', { hidden: true }), raid: raids && h('section.raid', { 'aria-label': RAID.fleet }), link: h('div.linkdown', { hidden: true }, 'Connection lost. Getting back in…'),
  };
  const dice = createDice(raids);
  const crowd = (game.kind === 'local' ? game.state : game.room).players.length > 4, piles = h('div.piles', el.pile, rules.house.fortune && el.fortune, el.bank);      // five opponents, or three with ships and islands to show, need the whole left side
  const root = h('div.table' + (crowd ? '.crowd' : '') + (sea ? '.sea' : ''), h('div.left', el.others, !crowd && !sea && piles),
    h('section.middle', el.ribbon, el.boardHost, el.banner, el.confirm, el.drought, el.offers, el.link),
    h('aside.side', { 'aria-label': 'Dice and actions' }, h('div.tray', dice.el, el.total), el.roll, el.raid, (crowd || sea) && piles, el.actions,
      h('div.sidefoot', h('button.plain', { type: 'button', onclick: menu }, 'Menu'), h('button.plain.soundbtn', { type: 'button', onclick: () => setSound(!soundOn()) }))),
    el.mine, el.hold);
  app.replaceChildren(root);
  let board = null;
  const soundLabel = () => { $('.soundbtn', root).textContent = soundOn() ? 'Sound: on' : 'Sound: off'; };
  soundLabel(); document.addEventListener('soundchange', soundLabel);
  const onkey = e => { if (e.key === 'Escape' && !popupKey() && (picked !== null || (mode && !mode.forced))) cancel(); };
  document.addEventListener('keydown', onkey);
  document.addEventListener('popupclosed', openForced);        // discard, steal and the like cannot be closed away
  const onresize = () => { fitHand(); placeConfirm(); }; addEventListener('resize', onresize);

  /* ---------- helpers for effects.js ---------- */
  const name = i => (game.kind === 'online' && i === view?.me ? 'You' : view.players[i].name);
  const plain = i => (shown || view).players[i].name;
  const place = (i, what, r) => {
    const raft = root.querySelector(`[data-player="${i}"]`);
    return (raft && ((r && raft.querySelector(`[data-stack="${r}"]`)) || raft.querySelector(`[data-zone="${what}"]`))) || raft;
  };
  const t = {
    // cards of my own hand: the next new one that has not come in yet, and where one lay that is gone now
    fresh: key => el.mine.querySelector(`[data-stack="${key}"] .arriving, .arriving[data-stack="${key}"]`), left: key => before[key]?.pop(), get cardSize() { return $('.stack .slot', el.mine)?.offsetWidth || 74; },
    get me() { return view.me; }, get board() { return board; }, dice, name: plain, place, toast, bank: el.bank, pile: el.pile, fortunePile: el.fortune,
    get quietTurns() { return game.kind === 'local' && game.setup.hideHands; },
    get centre() { const r = el.boardHost.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.46 }; },
    // Everyone reads a fortune. Whoever drew it closes it; for the others it also closes by itself.
    cardText: type => devText(rules, type),
    sail: () => el.raid && moveFleet((view.raid.at + 1) / rules.raid.steps),
    raid: e => new Promise(done => { const timer = game.kind === 'online' ? setTimeout(() => closePopup(), 14000) : 0; popup({ title: e.held ? RAID.held : RAID.lost, kind: 'verdict.landing', body: landing(e), actions: [{ label: e.held ? 'Good riddance' : 'So be it', primary: true }], onclose: () => { clearTimeout(timer); done(); } }); }),
    outcome: (title, what) => new Promise(done => popup({ title, kind: 'reveal.verdict', body: h('p', what), actions: [{ label: 'So be it', primary: true }], onclose: done })),
    read: (title, face, mine) => new Promise(done => { let at; const timer = mine ? 0 : setTimeout(() => closePopup(), 5000 + FORTUNE[face.slice(8)].text.length * 35), dlg = popup({ title, kind: 'reveal.fortune-read', body: card(face), actions: [{ label: FORTUNE[face.slice(8)].keep ? 'Keep it' : 'So be it', primary: true }], onclose: () => { clearTimeout(timer); done(at); } }); at = lies(dlg); dealt(dlg); }),
    hexPoint: i => board.pointOf('hex', i),
    showTotal(d) { el.total.textContent = d[0] + d[1]; el.total.classList.toggle('seven', d[0] + d[1] === 7); el.total.animate([{ transform: 'scale(1.9)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, easing: 'ease-out' }); },
    banner(text, p) {
      if (document.hidden) return;
      el.banner.textContent = text; const c = p === null || p === undefined ? { '--c': '#6d1f1b', '--c-ink': '#fff3d6' } : paint(view.players[p].colour); for (const k in c) el.banner.style.setProperty(k, c[k]);
      el.banner.getAnimations().forEach(a => a.cancel());
      el.banner.animate(reduced() ? [{ opacity: 1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }] : [{ transform: 'translate(-50%,-50%) translateX(-70px) rotate(-3deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-2deg)', opacity: 1, offset: 0.18 }, { transform: 'translate(-50%,-50%) rotate(-2deg)', opacity: 1, offset: 0.78 }, { transform: 'translate(-50%,-50%) translateX(60px) rotate(-1deg)', opacity: 0 }], { duration: 1500, easing: 'ease-out' });
    },
    liftPile() { el.pile.lastElementChild?.previousElementSibling?.animate([{ transform: 'none' }, { transform: 'translate(-7px,-11px) rotate(-6deg)' }, { transform: 'none' }], { duration: 420 }); },
    async hold(face, ms) { if (reduced()) return; const c = card(face), { x, y } = t.centre; Object.assign(el.hold.style, { left: x + 'px', top: y + 'px' }); el.hold.replaceChildren(c); await sleep(ms); el.hold.replaceChildren(); },
  };

  const dealt = dlg => { if (t.dealing) deal(dlg, t.dealing); t.dealing = null; };        // a card that was just drawn flies into its popup

  /* ---------- incoming updates, one at a time ---------- */
  game.onupdate = u => { queue.push(u); pump(); };
  game.onerror = msg => { waiting = false; complain(msg); sfx('bad'); if (view) { renderControls(); openForced(); } };
  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length && !dead) { try { await present(queue.shift()); } catch (err) { console.error(err); } }
    busy = false;
    if (view && !dead) { renderControls(); openForced(); }
  }
  async function present(u) {
    if (!board) { root.classList.add('setting'); await pictures(); root.classList.remove('setting'); if (dead) return; }      // no bare tiles or empty cards
    const rushed = queue.length > 2 || document.hidden;      // we fell behind: skip the theatre
    if (u.handover) await handover(u.view);
    if (dead) return;
    if (!board || u.first) { board = createBoard(el.boardHost, u.view); board.onCamera(placeConfirm); board.onKnight(knightPopup); board.render(u.view, true); if (u.view.dice) { dice.set(u.view.dice, u.view.ship); el.total.textContent = u.view.dice[0] + u.view.dice[1]; } }
    if (!rushed && view) for (const e of u.events) await BEFORE[e.t]?.(e, t); else for (const e of u.events) if (e.t === 'dice') { dice.set(e.d, e.ship); el.total.textContent = e.d[0] + e.d[1]; }
    if (dead) return;
    const prev = view && view.me === u.view.me && !u.first ? view : null;
    view = u.view; waiting = false; mode = null; picked = null;
    if (popupKey()?.startsWith('turn')) { const [, k] = popupKey().split(':'); if (k !== `${view.turnNo}.${view.phase}`) closePopup(); }
    before = prev && !rushed ? handNow() : {};
    renderPanels(prev && !rushed ? prev : null);
    renderControls();
    board.render(view, rushed || u.first);
    if (!rushed) { await drawn(); if (dead) return; }
    try { if (!rushed) for (const e of u.events) await AFTER[e.t]?.(e, t); }
    finally { el.mine.querySelectorAll('.arriving').forEach(c => c.classList.remove('arriving')); }      // whatever came in without a flight of its own
    shown = view;
    if (view.phase === 'over') setTimeout(() => !dead && victory(), rushed || u.first ? 0 : 900);
  }
  function handover(v) {
    const p = v.players[v.me], why = v.phase === 'discard' ? `Too many cards: ${v.discards[v.me]} must go.` : v.phase === 'raid' ? RAID.choose : v.phase === 'flee' ? RAID.flee : v.phase === 'gold' ? SAIL.gold : 'No peeking, the rest of you.';
    return new Promise(done => popup({ title: `Pass the screen to ${p.name}`, locked: true, kind: 'handover', body: [h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('p', why)], actions: [{ label: `I am ${p.name}`, primary: true }], onclose: done }));
  }
  function act(action, as) { if (waiting) return; waiting = game.kind === 'online'; game.act(action, as); if (view) renderControls(); }

  /* ---------- rafts ---------- */
  const fan = (n, back, max) => h('div.fan', { style: { '--n': Math.min(n, max) } }, Array.from({ length: Math.min(n, max) }, (_, i) => h('div.slot', { style: { '--i': i } }, card(null, back))), n ? h('b.count', String(n)) : h('div.slot.none', { style: { '--i': 0 } }));
  const pieces = p => h('div.stock', (sea ? ['road', 'ship', 'settlement', 'city'] : ['road', 'settlement', 'city']).map(k => { const i = h('span.piece', { title: `${Math.max(0, p.left[k])} ${k === 'city' ? 'cities' : k + 's'} left to build`, style: paint(p.colour) }); i.innerHTML = pieceIcon(k, p.colour, k === 'road' ? 32 : 24, k === 'road' ? 9 : 24); i.append(h('b', String(Math.max(0, p.left[k])))); return i; }));
  const awards = i => [['longestRoad', 'len', 'Road'], ['largestArmy', 'n', 'Army']].filter(([k]) => view[k].p === i).map(([k, n, short]) => h('span.award', { title: `${AWARD[k]}, worth 2 points` }, `${i === view.me ? AWARD[k] : short} ${view[k][n]}`)).concat(view.players[i].medals ? h('span.award.medal', { title: `${RAID.medal}, 1 point each` }, `${i === view.me ? (view.players[i].medals > 1 ? 'Medals' : 'Medal') : '★'} ${view.players[i].medals}`) : []).concat(view.players[i].tokens ? h('span.award.isles', { title: SAIL.tokens }, `${i === view.me ? 'Islands' : 'Isles'} +${view.players[i].tokens}`) : []);
  const vp = (p, i) => h('div.vp', { title: 'Victory points everyone can see', role: 'img', 'aria-label': `${p.points} victory points` }, h('b', String(p.points)));
  const played = p => h('div.played', { 'data-zone': 'played' }, Object.entries(p.played.reduce((a, c) => ({ ...a, [c]: (a[c] || 0) + 1 }), {})).map(([c, n]) => h('span.mini.big', { title: `${DEV[c].name}, played ${n} time${n > 1 ? 's' : ''}` }, card(c), n > 1 && h('b', String(n)))));

  // 5 or 6 players: who rolls this turn, and who acts after them
  const marker = i => view.pair && [view.pair.first, view.pair.second].map((p, k) => p === i && h('i.marker' + (view.pair.half === k + 1 ? '.now' : ''), { title: k ? 'Acts second this turn: builds, and trades with the bank only' : 'Rolls the dice this turn', role: 'img', 'aria-label': k ? 'Second this turn' : 'First this turn' }, String(k + 1)));
  function renderPanels(prev) {
    const n = view.players.length;
    el.others.style.setProperty('--count', n - 1);
    el.others.replaceChildren(...Array.from({ length: n - 1 }, (_, k) => (view.me + 1 + k) % n).map(raft));
    renderMine(prev);
    const stack = (box, back, count, label) => { box.replaceChildren(...Array.from({ length: Math.min(4, count) }, (_, i) => { const c = card(null, back); c.style.setProperty('--i', i); return c; }), h('span', label)); box.setAttribute('aria-label', label); };
    stack(el.pile, 'dev', view.deckCount, `${view.deckCount} cards`);
    stack(el.fortune, 'fortune', view.fortuneCount || 1, 'Fortune');
    if (raids) renderRaid();
    stack(el.bank, 'resource', 4, 'Resources'); el.bank.title = 'Left in the pile: ' + RESOURCES.map(r => `${view.bank[r]} ${RES_NAME[r]}`).join(', ');
  }
  function raft(i) {
    const p = view.players[i], seat = game.room?.players[i], away = seat && (!seat.online || seat.left);
    return h('article.raft' + (acting().includes(i) ? '.active' : '') + (away ? '.away' : ''), { 'data-player': i, style: paint(p.colour) },
      h('header', h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('h3', p.name), marker(i), vp(p, i)),
      h('div.hold-cards', h('div', { 'data-zone': 'res', title: `${p.resCount} resource cards` }, fan(p.resCount, 'resource', p.keptCount && p.played.length ? 3 : p.keptCount || p.played.length ? 6 : 9)), h('div', { 'data-zone': 'dev', title: `${p.devCount} development cards` }, fan(p.devCount, 'dev', p.keptCount ? 2 : 4)), p.keptCount > 0 && h('div', { title: 'Kept fortune card' }, fan(p.keptCount, 'fortune', 3)), played(p)),
      h('div.stockrow', pieces(p), h('div.awards', awards(i))), away && awayNote(i, seat));
  }
  function awayNote(i, seat) {
    if (seat.left) return h('p.note', 'Gone for good. The village idiot plays on.');
    const wait = 15000 - (Date.now() + game.clock - seat.gone);
    if (!acting().includes(i)) return h('p.note', 'Wandered off.');
    if (wait > 0) { setTimeout(() => !dead && view && refresh(), wait + 200); return h('p.note', 'Wandered off. Give them a moment.'); }
    return h('p.note', 'Wandered off. ', h('button.link', { type: 'button', onclick: () => game.send({ type: 'cover', id: seat.id }) }, 'Play this step for them'));
  }
  /* ---------- the expansion: how close the fleet is, and who stands ready ---------- */
  const shields = each => h('span.shields', view.players.map((p, i) => h('i', { style: paint(p.colour), title: `${p.name}: ${each[i]}` }, String(each[i]))));
  const moveFleet = k => { const s = el.raid.querySelector('.fleet'); if (s) s.style.left = `${k * 100}%`; };
  function renderRaid() {
    const { steps } = rules.raid, at = view.raid.at, force = R.raidStrength(view), each = view.players.map((_, i) => R.defence(view, i)), sum = each.reduce((a, b) => a + b, 0);
    if (!el.raid.firstChild) el.raid.append(h('div.sealane', h('div.lane', Array.from({ length: steps + 1 }, (_, i) => h('i', { style: { left: `${(100 * i) / steps}%` } })), h('img.fleet', { src: url('raid/ship'), alt: '' }))), h('div.odds'));
    moveFleet(at / steps);
    el.raid.classList.toggle('near', at >= steps - 2); el.raid.title = `${RAID.fleet} lands after ${steps - at} more ship${steps - at > 1 ? 's' : ''} on the third die. It is as strong as there are cities. Only knights who are awake defend.`;
    fill(el.raid.querySelector('.odds'), h('span' + (sum < force ? '.losing' : ''), 'Attack ', h('b', String(force))), h('span', 'Defence ', h('b', String(sum))), shields(each));
  }
  function landing(e) {
    const names = l => l.map(i => view.players[i].name).join(l.length > 2 ? ', ' : ' and '), sum = e.each.reduce((a, b) => a + b, 0), one = e.held ? e.heroes : e.losers;
    const line = !e.force ? RAID.nothing : e.held ? (one.length === 1 ? `${names(one)} fought hardest and gets a medal: 1 VP.` : one.length ? `${names(one)} fought equally hard: a development card each.` : RAID.nothing)
      : !sum && one.length > 1 ? `Nobody lifted a finger. ${names(one)} each lose a city.` : one.length ? `${names(one)} did the least. ${one.length > 1 ? 'Each loses' : 'That costs'} a city.` : RAID.nothing;
    return [h('div.clash', h('img', { src: url('raid/ship'), alt: '' }), h('strong', String(e.force)), h('span', 'against'), h('strong', String(sum)), shields(e.each)), h('p', line), h('p.small', RAID.tired)];
  }
  const acting = () => (view.phase === 'over' ? [] : view.phase === 'raid' ? Object.keys(view.fallen).map(Number) : view.phase === 'flee' ? [view.flee.p] : view.phase === 'gold' ? Object.keys(view.gold).map(Number) : view.phase === 'discard' ? Object.keys(view.discards).map(Number) : [view.turn]);

  function renderMine(prev) {
    const p = view.players[view.me], old = prev?.players[view.me];
    const stacks = RESOURCES.filter(r => p.res[r]).map(r => {
      const n = p.res[r], names = r === 'sheep' ? view.mySheep.length : 0, vis = Math.min(n, Math.max(7, names)), fresh = old ? Math.min(vis, Math.max(0, n - old.res[r])) : 0;
      // two or more sheep with a name: under the mouse they move apart, so that every name can be read (see fitHand)
      return h('div.stack' + (names > 1 ? '.many' : ''), { 'data-stack': r, style: { '--n': vis, '--named': names }, title: names > 1 ? null : `${n} ${RES_NAME[r]}${names ? ': ' + view.mySheep[0] : ''}` }, Array.from({ length: vis }, (_, i) => h('div.slot' + (i >= vis - fresh ? '.arriving' : ''), { style: { '--i': i } }, r === 'sheep' && view.mySheep[vis - 1 - i] ? namedSheep(view.mySheep[vis - 1 - i]) : card(r))), h('b.count', String(n)));
    });
    const devs = [...p.dev].map((d, i, all) => {
      const ok = R.canPlayDev(view, d) && view.turn === view.me && (d.type !== 'roadBuilding' || R.canExtend(view, view.me)) && (d.type !== 'knight' || !raids || R.legalKnights(view, view.me).length > 0), fresh = old && i >= old.dev.length;
      return h('button.slot.devcard' + (fresh ? '.arriving' : '') + (ok ? '.ready' : ''), { type: 'button', 'data-stack': d.type, style: { '--i': i }, onclick: () => showDev(d), 'aria-label': `${DEV[d.type].name}. ${ok ? 'Can be played now.' : ''}` }, card(d.type));
    });
    for (const k of p.kept) {
      const no = R.whyNotKept(view, view.me, k), wait = R.turnsLeft(view, k);
      devs.push(h('button.slot.devcard' + (old && p.kept.length > old.kept.length && k === p.kept.at(-1) ? '.arriving' : '') + (no ? '' : '.ready'), { type: 'button', 'data-stack': 'fortune-' + k.card, style: { '--i': devs.length }, onclick: () => showKept(k), 'aria-label': `Kept fortune card: ${FORTUNE[k.card].name}. ${no || 'Can be used now.'}` }, card('fortune-' + k.card), wait > 0 && h('b.wait', `${wait} turn${wait > 1 ? 's' : ''}`)));
    }
    el.mine.replaceChildren(...(marker(view.me) || []).filter(Boolean), h('article.raft.own' + (acting().includes(view.me) ? '.active' : ''), { 'data-player': view.me, style: paint(p.colour) },
      h('div.ident', h('header', h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('h3', p.name), vp(p, view.me)), pieces(p), h('div.awards', awards(view.me))),
      h('div.hand', { 'data-zone': 'res' }, stacks.length ? stacks : h('p.empty', 'No resources. The land may yet provide.')),
      h('div.devs', { 'data-zone': 'dev', style: { '--n': devs.length } }, devs), played(p)));
    fitHand();
    for (const s of el.mine.querySelectorAll('.stack')) {                      // the other cards make room instead of jumping aside
      const was = before.x?.[s.dataset.stack], by = (was - s.getBoundingClientRect().x) / uiScale();
      if (Math.abs(by) > 1 && !reduced()) s.animate([{ transform: `translateX(${by}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }
  }
  // Where every card of my hand lies right now, by what it is, and where each stack begins.
  let before = {};
  function handNow() {
    const out = { x: {} };
    for (const s of el.mine.querySelectorAll('.stack')) { out[s.dataset.stack] = [...s.querySelectorAll('.slot')].map(spot); out.x[s.dataset.stack] = s.getBoundingClientRect().x; }
    for (const c of el.mine.querySelectorAll('.devcard')) (out[c.dataset.stack] ||= []).push(spot(c));
    return out;
  }
  // A big hand must never cover itself up: tighten the fans first, then shrink the cards.
  function fitHand() {
    const own = $('.own', el.mine); if (!own) return;
    for (const [size, step, tuck] of [[1, 13, 4], [1, 11, 26], [1, 7, 34], [1, 4, 40], [0.88, 4, 38], [0.78, 3, 36], [0.68, 3, 32], [0.58, 2, 30]]) {
      own.style.setProperty('--card', `calc(var(--card-base) * ${size})`); own.style.setProperty('--step', step + 'px'); own.style.setProperty('--tuck', tuck + 'px');
      const right = Math.max(...[...own.children].map(c => c.getBoundingClientRect().right));
      if (right <= own.getBoundingClientRect().right - 10) break;
    }
    const herd = $('.stack.many', own); if (!herd) return;
    // How far the named sheep move apart: side by side, or as far as there is room between my name and the cards on the right.
    const ui = uiScale(), at = herd.getBoundingClientRect(), devs = $('.devs', own), card = $('.slot', herd).offsetWidth, k = +herd.style.getPropertyValue('--named') - 1;
    const end = ((devs?.children.length ? devs.getBoundingClientRect().left : own.getBoundingClientRect().right) - 12 - at.left) / ui, room = end + (at.left - $('.hand', own).getBoundingClientRect().left) / ui, tucked = herd.offsetWidth;
    const reach = Math.max(0, Math.min(card + 3 - parseFloat(own.style.getPropertyValue('--step')), (room - tucked) / k));
    herd.style.setProperty('--reach', reach + 'px'); herd.style.setProperty('--back', Math.max(0, tucked + k * reach - end) + 'px');
  }
  const refresh = () => { renderPanels(null); renderControls(); };

  /* ---------- actions and hints ---------- */
  const myTurn = () => view.turn === view.me && view.phase !== 'over';
  const why = what => {          // the reason you cannot, or null if you can
    const p = view.players[view.me];
    if (view.phase === 'over') return 'The game is over.';
    if (!myTurn()) return `It is ${name(view.turn)}'s turn.`;
    if (view.phase === 'roll') return 'Roll the dice first.';
    if (view.phase !== 'main') return 'Finish what you are doing first.';
    if (what === 'end') return null;
    if (what === 'trade') return p.resCount ? null : 'You have nothing to trade.';
    if (what === 'sail') return R.movableShips(view, view.me).length ? null : view.shipMoved ? 'One ship per turn, and you have moved it.' : p.left.ship === rules.limits.ship ? 'You have no ships yet.' : SAIL.stuck;
    if (what === 'dev') { if (!view.deckCount) return 'The card pile is empty.'; }
    else if (what === 'wake') { if (!R.sleepers(view, view.me).length) return R.knightsOf(view, view.me).length ? 'All your knights are awake.' : 'You have no knights yet.'; }
    else if (what === 'knight') { if (!R.legalKnights(view, view.me).length) return R.ranksLeft(view, view.me)[0] ? 'A knight needs a free corner that your roads reach.' : `Your ${rules.ranks[0]} knights of rank 1 are out there already, and nobody can be trained right now.`; }
    else if (!(p.left[what] > 0)) return `You have no ${what === 'city' ? 'cities' : what + 's'} left.`;
    const short = RESOURCES.filter(r => p.res[r] < (COSTS[what][r] || 0)).map(r => `${COSTS[what][r] - p.res[r]} ${RES_NAME[r]}`);
    if (short.length) return `You still need ${short.join(', ')}.`;
    if (raids && what === 'settlement' && !R.legalSettlements(view, view.me).length && R.legalSettlements({ ...view, knights: {} }, view.me).length) return 'A knight is standing where you could settle. He has to go first.';
    if (what !== 'dev' && !R.legalSpots(view, view.me, what).length) return what === 'city' ? 'You have no settlement to upgrade.' : what === 'ship' ? SAIL.nowhere : `There is nowhere to put a ${what}.`;
    return null;
  };
  function renderControls() {
    if (!view) return;
    if (!mode) mode = forced();
    const locked = busy || waiting;
    const btn = (label, what, fn, cost) => { const no = why(what); return h('button.act' + (no || locked ? '.dim' : '') + ((mode?.sail ? 'sail' : mode?.what) === what && !mode.forced ? '.on' : ''), { type: 'button', title: no || '', 'aria-disabled': no ? 'true' : 'false', onclick: () => { if (no) return complain(no); if (!busy && !waiting) fn(); } }, h('span', label), cost && h('span.minis', RESOURCES.flatMap(r => Array.from({ length: cost[r] || 0 }, () => h('span.mini', card(r)))))); };
    el.roll.disabled = !(myTurn() && view.phase === 'roll') || locked;
    el.roll.classList.toggle('call', !el.roll.disabled);
    const canCounter = game.kind === 'online' && !R.secondHalf(view) && !myTurn() && view.phase === 'main' && view.players[view.me].resCount;
    fill(el.actions,
      btn('Road', 'road', () => toggle('road'), COSTS.road), sea && btn('Ship', 'ship', () => toggle('ship'), COSTS.ship), btn('Settlement', 'settlement', () => toggle('settlement'), COSTS.settlement),
      btn('City', 'city', () => toggle('city'), COSTS.city), btn('Draw a card', 'dev', confirmDev, COSTS.dev),
      raids && btn('Knight', 'knight', () => toggle('knight'), COSTS.knight), raids && btn('Feed a knight', 'wake', () => toggle('wake'), COSTS.wake),
      sea && btn('Move a ship', 'sail', () => { if (mode?.sail) return cancel(); mode = { what: 'ship', sail: true, ids: R.movableShips(view, view.me) }; picked = null; renderControls(); }),
      canCounter ? h('button.act', { type: 'button', onclick: tradePopup }, h('span', `Offer ${name(view.turn)} a trade`)) : btn('Trade', 'trade', tradePopup),
      h('button.act.end' + (why('end') || locked ? '.dim' : ''), { type: 'button', 'aria-disabled': why('end') ? 'true' : 'false', onclick: () => { const no = why('end'); if (no) return complain(no); if (!busy && !waiting) act({ type: 'endTurn' }); } }, h('span', 'End turn')));
    const [msg, ...extra] = hint();
    const who = view.phase === 'discard' || view.phase === 'raid' || view.phase === 'gold' ? view.me : view.phase === 'flee' ? view.flee.p : view.turn;
    el.ribbon.style.setProperty('--c', view.phase === 'over' ? '#6d1f1b' : paint(view.players[who].colour)['--c']);
    el.ribbon.classList.toggle('mineturn', myTurn());
    fill(el.ribbon, h('i.flag'), h('span', msg), extra);
    el.drought.hidden = !view.droughts.length;
    el.drought.replaceChildren(...view.droughts.map(d => h('div', `${FORTUNE[d.card].name}: no ${RES_NAME[d.res]} for ${R.droughtLeft(view, d)}`)));
    renderSpots(); renderOffers();
  }
  function hint() {
    const who = view.players[view.turn].name, me = myTurn(), local = game.kind === 'local', you = local ? `${who}, ` : '', cap = s => s[0].toUpperCase() + s.slice(1);
    const cancelBtn = h('button.link', { type: 'button', onclick: cancel }, 'Cancel');
    if (view.phase === 'over') return [`${view.players[view.winner].name} has won.`, h('button.link', { type: 'button', onclick: victory }, 'Show the result')];
    if (view.phase === 'discard') { const n = view.discards[view.me]; return n ? [`Discard ${n} card${n > 1 ? 's' : ''}.`] : [`Waiting for ${Object.keys(view.discards).map(i => view.players[i].name).join(' and ')} to discard.`]; }
    if (view.phase === 'raid') return view.fallen[view.me] ? [game.kind === 'local' ? `${view.players[view.me].name}, y${RAID.choose.slice(1)}` : RAID.choose] : [`Waiting for ${Object.keys(view.fallen).map(i => view.players[i].name).join(' and ')} to give up a city.`];
    if (view.phase === 'flee') return view.flee.p === view.me ? [local ? `${view.players[view.me].name}, y${RAID.flee.slice(1)}` : RAID.flee] : [`Waiting for ${name(view.flee.p)} to find his knight another corner.`];
    if (view.phase === 'gold') return view.gold[view.me] ? [`${local ? `${view.players[view.me].name}, t` : 'T'}${SAIL.gold.slice(1)}`] : [`Waiting for ${Object.keys(view.gold).map(i => view.players[i].name).join(' and ')} to choose from the gold river.`];
    if (!me) return [{ setupPort: `${who} is placing a harbour.`, setupSettlement: `${who} is choosing where to settle.`, setupRoad: sea ? `${who} is choosing a first road or ship.` : `${who} is laying a first road.`, roll: view.dice ? `${who} rolls again.` : `${who} is about to roll.`, robber: sea ? `${who} is moving the robber or the pirate.` : `${who} is moving the robber.`, steal: `${who} is choosing a card to steal.`, desertGift: `${who} is searching the desert.`, amend: `${who} may move a road.`, freeRoads: sea ? `${who} is building for free.` : `${who} is building free roads.`, pick: `${who} is choosing resources.`, loseRoad: `${who} is losing a road.`, loseTown: `${who} is counting the dead.`, choice: `${who} is thinking about it.`, promote: `${who} is promoting settlements.`, freeKnight: `${who} is placing a knight.` }[view.phase] || `${who} is scheming.`];
    if (mode?.sail) return [mode.from === undefined ? 'Choose the ship to move.' : 'Choose where she goes.', cancelBtn];
    if (mode && !mode.forced) return [mode.what === 'city' ? 'Choose a settlement to upgrade.' : mode.what === 'wake' ? 'Choose a knight to feed.' : mode.what === 'move' ? mode.ids.some(v => view.knights[v]) ? 'Choose a corner, or a knight to push away.' : 'Choose a corner for your knight.' : mode.what === 'knight' ? R.legalKnights(view, view.me).some(v => view.knights[v]) ? 'Choose a corner for a new knight, or a knight to train.' : 'Choose a corner for your knight.' : `Choose where to build a ${mode.what}.`, cancelBtn];
    const second = view.setupStep >= view.players.length;
    // the same step, done with the other thing: a ship for a road, the pirate for the robber
    const swap = (what, label) => h('button.link', { type: 'button', onclick: () => { prefer = what; mode = { forced: true, what, ids: OTHER[what]() }; picked = null; renderControls(); } }, label), can = what => sea && OTHER[what]().length > 0;
    const squeeze = R.extortTargets(view).length > 0 && h('button.link', { type: 'button', onclick: extortPopup }, 'Extort someone first');
    const either = (road, ship) => (mode?.what === 'ship' ? [ship, can('road') && swap('road', 'A road instead')] : [road, can('ship') && swap('ship', 'A ship instead')]);
    return {
      setupPort: [cap(`${you}place this harbour: ${view.nextPort === 'any' ? '3:1' : `2:1 ${RES_NAME[view.nextPort]}`} (${view.portsLeft} left).`)],
      setupSettlement: [cap(`${you}place your ${second ? (rules.startCity ? 'city' : 'second settlement') + '. It pays out at once' : 'first settlement'}.`)], freeKnight: [cap(`${you}place your free knight${R.legalKnights(view, view.me).some(v => view.knights[v]) ? ', or train one' : ''}.`)], setupRoad: either(cap(`${you}lay a road beside it.`), cap(`${you}launch a ship beside it.`)), roll: [cap(`${you}roll ${view.dice ? 'again' : 'the dice'}.`)],
      amend: [picked === null && mode?.from === undefined ? cap(`${you}you may move one of your roads.`) : 'Now choose where it goes.', mode?.from === undefined ? h('button.primary.skip', { type: 'button', onclick: () => act({ type: 'keepRoads' }) }, 'Skip, they are fine') : h('button.link', { type: 'button', onclick: () => { mode = null; picked = null; renderControls(); } }, 'Pick another road')],
      desertGift: [cap(`${you}take a resource from the desert.`)], pick: [cap(`${you}take ${view.picks} resources.`)], choice: [cap(`${you}yes or no?`)],
      loseRoad: [cap(`${you}choose the road you lose.`)], loseTown: [cap(`${you}choose what the plague takes.`)], promote: [cap(`${you}choose ${view.promotes > 1 ? 'two settlements' : 'one more settlement'} to promote.`)],
      robber: sea ? (mode?.what === 'pirate' ? [cap(`${you}move the pirate.`), swap('hex', 'The robber instead'), squeeze] : [cap(`${you}move the robber.`), swap('pirate', 'The pirate instead'), squeeze]) : [cap(`${you}move the robber.`), squeeze], steal: [cap(`${you}pick a card to steal.`)],
      freeRoads: [...either(`Place a free road (${view.freeRoads} left).`, `Place a free ship (${view.freeRoads} left).`), h('button.link', { type: 'button', onclick: () => act({ type: 'finishRoads' }) }, 'Stop building')], main: [R.secondHalf(view) ? cap(`${you}you act second: build, or trade with the bank.`) : cap(`${you}build, trade${raids && R.knightsOf(view, view.me).some(v => R.canAct(view, view.me, v)) ? ', use a knight' : ''} or end your turn.`), R.chasers(view, view.me).length > 0 && h('button.link', { type: 'button', onclick: () => chasePopup(R.chasers(view, view.me)[0]) }, 'Chase the robber away')],
    }[view.phase];
  }

  /* ---------- placing things ---------- */
  const OTHER = { road: () => R.legalRoads(view, view.me), ship: () => R.legalShips(view, view.me), hex: () => R.robberSpots(view), pirate: () => R.pirateSpots(view) };
  let prefer = 'road';                                   // whoever chose a ship for the first free road probably wants a second one
  function forced() {
    if (view.phase === 'raid') return view.fallen[view.me] ? { forced: true, what: 'city', fall: true, ids: R.fallSpots(view, view.me) } : null;
    if (view.phase === 'flee') return view.flee.p === view.me ? { forced: true, what: 'move', flee: true, rank: view.flee.knight.level, ids: R.fleeSpots(view) } : null;
    if (!myTurn()) return null;
    const spots = (what, kind = what) => ({ forced: true, what, ids: kind === 'hex' ? R.robberSpots(view) : R.legalSpots(view, view.me, what) });
    return { setupSettlement: () => ({ ...spots('settlement'), look: rules.startCity && view.setupStep >= view.players.length ? 'city' : 'settlement' }), freeKnight: () => spots('knight'), setupPort: () => ({ forced: true, what: 'port', ids: R.portSpots(view) }), setupRoad: () => spots('road'), freeRoads: () => spots(!sea || (R.legalRoads(view, view.me).length && (prefer !== 'ship' || !R.legalShips(view, view.me).length)) ? 'road' : 'ship'), robber: () => spots('hex', 'hex'),
      amend: () => ({ forced: true, what: 'road', amend: true, ids: Object.keys(view.roads).map(Number).filter(e => view.roads[e] === view.me && R.amendSpots(view, view.me, e).length) }),
      loseRoad: () => ({ forced: true, what: 'road', lose: true, ids: Object.keys(view.roads).map(Number).filter(e => view.roads[e] === view.me) }),
      promote: () => ({ forced: true, what: 'city', promote: true, ids: R.legalCities(view, view.me) }),
      loseTown: () => ({ forced: true, what: 'city', lose: true, ids: R.plagueSpots(view, view.me) }) }[view.phase]?.() || null;
  }
  function toggle(what) { if (mode?.what === what && !mode.forced) return cancel(); mode = { what, ids: R.legalSpots(view, view.me, what) }; picked = null; renderControls(); }
  function cancel() { const had = picked !== null || !mode?.forced; if (mode && !mode.forced) mode = null; picked = null; if (had) toast('Cancelled. Nothing was spent.', { toast: 1, ms: 1800 }); renderControls(); }
  function renderSpots() {
    if (!board) return;
    board.lift(mode?.from ?? null);
    const live = mode && !busy && !waiting, colour = view.players[view.me].colour;
    board.spots(mode?.what, live ? mode.ids : [], id => {
      sfx('card');
      if (mode.amend && mode.from === undefined) { mode = { ...mode, from: id, ids: R.amendSpots(view, view.me, id) }; picked = null; return renderControls(); }
      if (mode.sail && mode.from === undefined) { mode = { ...mode, from: id, ids: R.shipTargets(view, view.me, id) }; picked = null; return renderControls(); }
      picked = id; show();
    }, colour);
    const show = () => { board.ghost(picked === null ? null : mode.lose || mode.fall || mode.what === 'wake' || mode.what === 'port' ? 'none' : mode.look || mode.what, picked, ['hex', 'pirate'].includes(mode?.what) ? null : colour, mode?.rank || (view.knights?.[picked]?.level || 0) + 1); renderConfirm(); };
    if (!live) picked = null;
    show();
  }
  function renderConfirm() {
    el.confirm.hidden = picked === null;
    if (picked === null) return;
    const what = mode.what, id = picked, free = mode.forced;
    let text = `Build a ${what} here?`, extra = !free && COSTS[what] && miniCards(COSTS[what]), yes = 'Build', action = { type: 'build', what, at: id };
    if (what === 'city') text = 'Turn this into a city?';
    if (what === 'knight') { const pupil = !!view.knights[id]; text = pupil ? `Train this knight to rank ${view.knights[id].level + 1}?${free ? ' He wakes up too.' : ''}` : free ? 'Place your knight here, wide awake?' : 'Recruit a knight here? He sleeps until you feed him.'; yes = pupil ? 'Train him' : 'Recruit him'; }
    if (what === 'wake') { text = `Feed this knight? He will defend with ${view.knights[id].level}.`; yes = 'Feed him'; action = { type: 'wake', at: id }; }
    if (what === 'move') {
      const other = view.knights[id]; text = mode.flee ? 'Send your knight here?' : other ? `Push ${name(other.p)}'s knight away?` : 'Move your knight here?'; yes = other ? 'Push him' : mode.flee ? 'Send him' : 'Move him';
      action = mode.flee ? { type: 'fleeTo', at: id } : { type: 'moveKnight', from: mode.walker, to: id }; extra = !mode.flee && h('span.small', 'He falls asleep afterwards.');
    }
    if (mode.fall) { text = 'Let this city fall?'; yes = 'So be it'; action = { type: 'loseCity', at: id }; }
    if (view.phase === 'setupSettlement') { action = { type: 'placeSettlement', at: id }; text = mode.look === 'city' ? 'Found your city here?' : 'Settle here?'; yes = 'Settle'; }
    if (view.phase === 'setupRoad') { action = { type: 'placeRoad', at: id }; text = 'Lay a road here?'; }
    if (mode.amend) { action = { type: 'amendRoad', from: mode.from, to: id }; text = 'Move your road here?'; yes = 'Move it'; }
    if (mode.promote) { action = { type: 'promote', at: id }; yes = 'Promote it'; }
    if (mode.lose) { action = { type: view.phase, at: id }; text = what === 'road' ? 'Lose this road?' : view.buildings[id].type === 'city' ? 'Turn this city back into a settlement?' : 'Lose this settlement?'; yes = 'So be it'; }
    if (view.phase === 'setupRoad' && what === 'ship') { action.ship = true; text = 'Launch a ship here?'; }
    if (what === 'ship') { yes = 'Launch'; if (R.coastal(view, id)) { text = 'Build a port here? It counts as a ship.'; yes = 'Build it'; } }
    if (mode.sail) { action = { type: 'moveShip', from: mode.from, to: id }; text = 'Move your ship here?'; yes = 'Set sail'; extra = null; }
    if (what === 'port') { action = { type: 'placePort', at: id }; text = 'Put this harbour here?'; yes = 'Put it here'; }
    if (what === 'pirate') { const who = [...new Set(geoOf(view).hexes[id].edges.map(e => view.ships[e]?.p).filter(p => p !== undefined))].map(name); text = 'Send the pirate here?'; yes = 'Send him'; action = { type: 'movePirate', at: id }; extra = h('span.small', who.length ? `Ships here: ${who.join(', ')}` : 'No ships here.'); }
    if (what === 'hex') {
      const who = [...new Set(geoOf(view).hexes[id].vertices.map(v => view.buildings[v]?.p).filter(p => p >= 0))].map(name);
      text = 'Send the robber here?'; yes = 'Send him'; action = { type: 'moveRobber', at: id }; extra = view.hexes[id].terrain === 'desert' && rules.house.desertGift ? h('span.small', 'The desert: take any one resource instead of stealing.') : h('span.small', who.length ? `Living here: ${who.join(', ')}` : 'Nobody lives here.');
    }
    fill(el.confirm, h('p', text), extra, h('div', h('button.primary', { type: 'button', onclick: () => { el.confirm.hidden = true; mode = null; picked = null; act(action); } }, yes), h('button.plain', { type: 'button', onclick: cancel }, 'Cancel')));
    placeConfirm(); el.confirm.querySelector('button').focus({ preventScroll: true });
  }
  function placeConfirm() {
    if (picked === null || !mode) return;
    const host = el.boardHost.parentElement.getBoundingClientRect(), p = board.pointOf(mode.what, picked), ui = uiScale(), w = el.confirm.offsetWidth * ui, hh = el.confirm.offsetHeight * ui;
    const above = p.y - host.y > hh + 80, lift = ui * (['road', 'port'].includes(mode.what) ? 34 : 62);
    el.confirm.style.left = Math.max(6, Math.min(host.width - w - 6, p.x - host.x - w / 2)) / ui + 'px';
    el.confirm.style.top = Math.max(6, Math.min(host.height - hh - 6, above ? p.y - host.y - hh - lift : p.y - host.y + 46 * ui)) / ui + 'px';
  }

  /* ---------- popups ---------- */
  const turnKey = () => `turn:${view.turnNo}.${view.phase}`;
  function openForced() {
    if (!view || dead || busy || waiting || popupOpen() || view.phase === 'over') return;
    if (view.phase === 'discard' && view.discards[view.me]) return discardPopup();
    if (view.phase === 'steal' && myTurn()) return stealPopup();
    if (view.phase === 'gold' && view.gold[view.me]) return goldPopup();
    if (view.phase === 'desertGift' && myTurn()) return desertPopup();
    if (view.phase === 'pick' && myTurn()) return pickPopup();
    if (view.phase === 'choice' && myTurn()) return choicePopup();
  }
  // five cards with + and −. limit(r) = most you may pick of r, total = most in all
  function picker(value, limit, total, onchange) {
    const box = h('div.picker');
    const draw = () => {
      const sum = R.count(value);
      box.replaceChildren(...RESOURCES.map(r => {
        const max = limit(r), set = n => { value[r] = n; sfx('card'); draw(); onchange(); };
        const plus = value[r] < max && sum < total;
        return h('div.pick' + (value[r] ? '.has' : '') + (max ? '' : '.nothing'), h('button.pickcard', { type: 'button', disabled: !plus, 'aria-label': `One more ${r}`, onclick: () => set(value[r] + 1) }, card(r), h('b.count', String(value[r]))),
          h('div.steps', h('button', { type: 'button', disabled: !value[r], 'aria-label': `One fewer ${r}`, onclick: () => set(value[r] - 1) }, '−'), h('small', Number.isFinite(max) && max < 90 ? `of ${max}` : RES_NAME[r]), h('button', { type: 'button', disabled: !plus, 'aria-label': `One more ${r}`, onclick: () => set(value[r] + 1) }, '+')));
      }));
    };
    draw(); box.redraw = draw; return box;
  }
  // What came of a yes: the reason is the title, what to do about it is the small line.
  const verdict = () => { const [c, answer] = (view.why || '').split('-'); return CHOICES[c]?.[answer]; };
  function discardPopup() {
    const need = view.discards[view.me], res = none(), mine = view.players[view.me].res;
    const left = h('p.tally'), upd = () => { const n = need - R.count(res); left.textContent = n ? `${n} more to go.` : 'That will do.'; const b = $('.popup .primary'); if (b) b.disabled = n !== 0; };
    const said = verdict();
    popup({ title: said ? said.why : `Throw away ${need} card${need > 1 ? 's' : ''}`, kind: said ? 'verdict' : '', key: turnKey(), locked: true, body: [h('p', said ? said.what : view.why === 'doubles' ? 'The third double in one turn costs everyone half their cards.' : view.why ? FORTUNE[view.why].text : `You were holding ${R.count(mine)}. More than ${rules.handLimit} on a seven and half must go.`), picker(res, r => mine[r], need, upd), left], actions: [{ label: 'Discard them', primary: true, disabled: true, onclick: () => act({ type: 'discard', res }) }] });
    upd();
  }
  function confirmDev() {
    popup({ title: 'Draw a development card?', key: turnKey(), body: [h('p', 'You will not know what it is until you have paid.'), miniCards(COSTS.dev)], actions: [{ label: 'Pay and draw', primary: true, onclick: () => act({ type: 'buyDev' }) }, { label: 'Cancel', onclick: () => toast('Cancelled. Nothing was spent.', { toast: 1, ms: 1800 }) }] });
  }
  function showDev(d) {
    let no = null, extra = null, params = () => ({});
    if (d.type === 'victoryPoint') no = true;                       // it counts by itself
    else if (!myTurn()) no = 'You can play it on your turn.';
    else if (d.turn >= view.turnNo) no = 'You drew it this turn. Wait until your next one.';
    else if (view.devPlayed) no = 'You already played a card this turn.';
    else if (!['main', 'roll'].includes(view.phase)) no = 'Finish what you are doing first.';
    else if (d.type === 'roadBuilding' && !R.canExtend(view, view.me)) no = sea ? 'You have nowhere to put a road or a ship.' : 'You have nowhere to build a road.';
    else if (d.type === 'knight' && raids && !R.legalKnights(view, view.me).length) no = 'You have nowhere to put a knight, and nobody left to train.';
    let ready = true;
    const setReady = v => { ready = v; const b = $('.popup .primary'); if (b) b.disabled = !v; };
    if (!no && d.type === 'yearOfPlenty') { const res = none(), need = Math.min(2, R.count(view.bank)); ready = need === 0; extra = picker(res, r => Math.min(2, view.bank[r]), need, () => setReady(R.count(res) === need)); params = () => ({ res }); }
    if (!no && d.type === 'monopoly') { let choice = null; ready = false; extra = h('div.picker.one', RESOURCES.map(r => h('button.pickcard', { type: 'button', 'aria-label': r, 'aria-pressed': 'false', onclick: e => { choice = r; e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); setReady(true); } }, card(r)))); params = () => ({ res: choice }); }
    popup({ title: DEV[d.type].name, kind: 'devpopup', key: turnKey(), body: [h('div.devshow', card(d.type), h('div', h('p', devText(rules, d.type)), extra, no && no !== true && h('p.small', no)))],
      actions: no ? [{ label: 'Close', primary: true }] : [{ label: 'Play it', primary: true, disabled: !ready, onclick: () => act({ type: 'playDev', card: d.type, ...params() }) }, { label: 'Keep it' }] });
  }
  function tradePopup() {
    const me = view.players[view.me], active = myTurn(), alone = R.secondHalf(view);      // alone: only the bank trades with you
    let give = null, get = null, to = active ? null : view.turn;
    const rate = r => R.tradeRate(view, view.me, r);
    const bank = h('section'), others = h('section'), offerGive = none(), offerWant = none();
    const row = (sel, can, label, set) => h('div.picker.one', RESOURCES.map(r => h('button.pickcard', { type: 'button', disabled: !can(r), 'aria-pressed': String(sel === r), 'aria-label': r, onclick: () => { set(r); drawBank(); } }, card(r), h('small', label(r)))));
    const drawBank = () => {
      const ok = give && get && give !== get;
      bank.replaceChildren(h('h3', 'With the bank'), h('p.small', 'Give'), row(give, r => me.res[r] >= rate(r), r => `${rate(r)} for 1`, r => { give = r; if (get === r) get = null; }), h('p.small', 'Get'), row(get, r => view.bank[r] > 0 && r !== give, r => `${view.bank[r]} left`, r => { get = r; }),
        h('button.primary', { type: 'button', disabled: !ok, onclick: () => { closePopup(); act({ type: 'bankTrade', give, get }); } }, ok ? `Give ${rate(give)} ${RES_NAME[give]} for 1 ${RES_NAME[get]}` : 'Choose what to give and get'));
    };
    const send = h('button.primary', { type: 'button', onclick: () => { closePopup(); act({ type: 'offer', give: offerGive, want: offerWant, to }); } }, 'Send the offer');
    const upd = () => { send.disabled = !(R.count(offerGive) && R.count(offerWant)); gp.redraw(); wp.redraw(); };
    const gp = picker(offerGive, r => (offerWant[r] ? 0 : me.res[r]), 99, () => upd()), wp = picker(offerWant, r => (offerGive[r] ? 0 : 99), 12, () => upd());
    const people = () => h('div.people.row', { role: 'group', 'aria-label': 'Offer to' }, [active && [null, 'Everyone'], ...view.players.map((p, i) => i !== view.me && (active || i === view.turn) && [i, p.name])].filter(Boolean).map(([i, n]) => h('button.chip', { type: 'button', 'aria-pressed': String(to === i), onclick: e => { to = i; e.currentTarget.parentElement.replaceWith(people()); } }, n)));
    others.append(h('h3', active ? 'With the other peasants' : `With ${name(view.turn)}`), h('p.small', 'You give'), gp, h('p.small', 'You want'), wp, active ? people() : '', send);
    if (active) drawBank(); upd();
    popup({ title: 'Trade', kind: 'trade', key: turnKey(), body: h('div.trade-cols' + (active && !alone ? '' : '.single'), !alone && others, active && bank), actions: [{ label: 'Close' }] });
  }
  function renderOffers() {
    const me = view.me, local = game.kind === 'local';
    fill(el.offers, extortSlip(), blackmailSlips(), view.offers.filter(o => o.from === me || o.to === null || o.to === me).map(o => {
      const deal = (a, b) => h('div.deal', h('div', h('small', a), miniCards(o.give)), h('div', h('small', b), miniCards(o.want)));
      if (o.from === me) {
        const partners = view.players.map((_, i) => i).filter(i => i !== me && (o.to === null || o.to === i));
        return h('div.slip', h('h3', 'Your offer'), deal('You give', 'You get'), h('ul', partners.map(i => h('li', { style: paint(view.players[i].colour) }, h('b', view.players[i].name),
          o.willing.includes(i) ? h('button.primary', { type: 'button', onclick: () => act({ type: 'confirmTrade', id: o.id, with: i }) }, 'Shake hands') : o.declined.includes(i) ? h('span', 'No.') : local ? h('span', h('button.primary', { type: 'button', onclick: () => act({ type: 'accept', id: o.id }, i) }, 'Accept'), h('button.plain', { type: 'button', onclick: () => act({ type: 'decline', id: o.id }, i) }, 'Decline')) : h('span', 'Thinking…')))),
          h('button.plain', { type: 'button', onclick: () => act({ type: 'cancelOffer', id: o.id }) }, 'Withdraw the offer'));
      }
      const can = R.canPay(view.players[me].res, o.want), said = o.willing.includes(me), no = o.declined.includes(me);
      if (no) return null;
      return h('div.slip', h('h3', `${view.players[o.from].name} offers a trade`), deal('You get', 'You give'), said ? h('p.small', `You agreed. Waiting for ${view.players[o.from].name} to choose.`) : !can && h('p.small', 'You do not have what they want.'),
        h('div.row', !said && h('button.primary', { type: 'button', disabled: !can, onclick: () => act({ type: 'accept', id: o.id }) }, 'Accept'), h('button.plain', { type: 'button', onclick: () => act({ type: 'decline', id: o.id }) }, said ? 'Change my mind' : 'Decline')));
    }).filter(Boolean));
  }
  /* the expansion: tap a knight */
  function knightPopup(v) {
    if (!view || busy || (mode && !mode.forced)) return;
    const k = view.knights[v], mine = k?.p === view.me, me = view.players[view.me]; if (!k) return;
    const state = `Rank ${k.level}, ${k.awake ? 'awake' : 'asleep'}`;
    if (!mine || !myTurn() || view.phase !== 'main') return toast(`${view.players[k.p].name}'s knight. ${state}.`, { toast: 1, ms: 2200 });
    const row = (label, no, cost, fn) => h('button.act' + (no ? '.dim' : ''), { type: 'button', 'aria-disabled': no ? 'true' : 'false', title: no || '', onclick: () => { if (no) return complain(no); closePopup(); fn(); } }, h('span', label), cost && miniCards(cost));
    const poor = c => (R.canPay(me.res, c) ? null : 'You cannot afford that.'), moves = R.knightMoves(view, view.me, v), hunts = R.chasers(view, view.me).includes(v);
    const tired = R.canAct(view, view.me, v) ? null : k.awake ? 'You fed him this turn. He can act on your next one.' : 'He is asleep. Feed him now, and he can act on your next turn.';
    popup({ title: 'Your knight', kind: 'knightpop', key: turnKey(), body: [h('p', `${state}. ${k.awake ? `He defends the island with ${k.level}.` : 'He counts for nothing until he has eaten.'}`),
      h('div.menulist', row('Feed him', k.awake ? 'He has eaten.' : poor(COSTS.wake), COSTS.wake, () => act({ type: 'wake', at: v })),
        k.level < rules.ranks.length && row(`Train him to rank ${k.level + 1}`, R.whyNotTrain(view, view.me, v) || poor(COSTS.knight), COSTS.knight, () => act({ type: 'build', what: 'knight', at: v })),
        row(moves.some(x => view.knights[x]) ? 'Move him, or push someone away' : 'Move him', tired || (moves.length ? null : 'Every corner he can reach along your roads is taken.'), null, () => { mode = { what: 'move', walker: v, rank: k.level, ids: moves }; picked = null; renderControls(); }),
        row('Chase the robber away', tired || (hunts ? null : R.robberWaits(view) ? RAID.waits : 'He must stand right next to the robber.'), null, () => act({ type: 'chase', at: v }))),
      h('p.small', 'Moving, pushing and chasing each put him to sleep.')], actions: [{ label: 'Leave him be' }] });
  }
  function chasePopup(v) {
    popup({ title: 'Chase the robber away?', key: turnKey(), body: h('p', 'You move him, as with a 7, and nobody discards. Your knight will be tired afterwards and must be fed again before he can defend.'), actions: [{ label: 'After him', primary: true, onclick: () => act({ type: 'chase', at: v }) }, { label: 'Let him sleep in peace' }] });
  }
  function extortPopup() {
    let to = null, want = null;
    const targets = R.extortTargets(view), body = h('div.popup-body');
    const draw = () => {
      fill(body, h('p', sea ? 'Ask for one card. If they pay, neither the robber nor the pirate can go near their buildings and ships this time. If they refuse, do your worst. One demand per person.' : 'Ask for one card. If they pay, the robber cannot go on any hex they live on this time. If they refuse, do your worst. One demand per person, and once you have made one, the desert is closed to you this time.'),
        h('div.people', targets.map(i => h('button.person', { type: 'button', 'aria-pressed': String(to === i), style: paint(view.players[i].colour), onclick: () => { to = i; draw(); } }, h('img.face', { src: url(`players/${view.players[i].colour}`), alt: '' }), h('b', view.players[i].name), h('span', `${view.players[i].resCount} card${view.players[i].resCount > 1 ? 's' : ''}`)))),
        h('div.picker.one', RESOURCES.map(r => h('button.pickcard', { type: 'button', 'aria-label': r, 'aria-pressed': String(want === r), onclick: () => { want = r; draw(); } }, card(r)))));
      const b = $('.popup .primary'); if (b) b.disabled = to === null || !want;
    };
    if (targets.length === 1) to = targets[0];
    draw();
    popup({ title: 'Extortion', kind: 'extort', key: turnKey(), body, actions: [{ label: 'Make the demand', primary: true, disabled: true, onclick: () => act({ type: 'extort', to, want }) }, { label: 'Never mind' }] });
  }
  // Every victim's hand is laid out face down. Point at a card, and that is the one you get.
  function stealPopup() {
    popup({ title: 'Take a card', kind: 'steal', key: turnKey(), locked: true, body: R.robberVictims(view, view.me).map(i => { const p = view.players[i]; return h('section.victim', { style: paint(p.colour) }, h('header', h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('b', p.name)),
      h('div.spread', { style: { '--n': p.resCount } }, Array.from({ length: p.resCount }, (_, k) => h('button.stealcard', { type: 'button', style: { '--i': k }, 'aria-label': `Card ${k + 1} of ${p.resCount}, ${p.name}`, onclick: () => { closePopup(); act({ type: 'steal', from: i, card: k }); } }, card(null, 'resource'))))); }) });
  }
  function desertPopup() {
    popup({ title: 'Something in the sand', key: turnKey(), locked: true, body: [h('p', 'The robber is where he can do no harm. Take one resource.'), h('div.picker.one', RESOURCES.map(r => h('button.pickcard', { type: 'button', 'aria-label': r, disabled: !view.bank[r], onclick: () => { closePopup(); act({ type: 'desertGift', res: r }); } }, card(r))))] });
  }
  function pickPopup() {
    const need = view.picks, res = none(), left = h('p.tally'), upd = () => { const n = need - R.count(res); left.textContent = n ? `${n} more.` : 'That will do.'; const b = $('.popup .primary'); if (b) b.disabled = n !== 0; };
    const said = verdict();
    popup({ title: said ? said.why : `Take ${need} resources`, kind: said ? 'verdict' : '', key: turnKey(), locked: true, body: [view.why && h('p', said ? `Take ${need} resources of your choice.` : FORTUNE[view.why].text), picker(res, r => Math.min(need, view.bank[r]), need, upd), left], actions: [{ label: 'Take them', primary: true, disabled: true, onclick: () => act({ type: 'pickRes', res }) }] });
    upd();
  }
  function goldPopup() {
    const need = view.gold[view.me], res = none(), left = h('p.tally'), upd = () => { const n = need - R.count(res); left.textContent = n ? `${n} more.` : 'That will do.'; const b = $('.popup .primary'); if (b) b.disabled = n !== 0; };
    popup({ title: 'Gold in the river', key: turnKey(), locked: true, body: [h('p', `Take ${need} card${need > 1 ? 's' : ''} of your choice.`), picker(res, r => Math.min(need, view.bank[r]), need, upd), left], actions: [{ label: need > 1 ? 'Take them' : 'Take it', primary: true, disabled: true, onclick: () => act({ type: 'pickGold', res }) }] });
    upd();
  }
  function choicePopup() {
    const answer = yes => ({ type: 'button', onclick: () => { closePopup(); act({ type: 'choice', yes }); } });
    dealt(popup({ title: 'Your fortune', kind: 'reveal.fortune-read', key: turnKey(), locked: true, body: [card('fortune-' + view.why), h('div.popup-actions', h('button.primary', answer(true), 'Yes'), h('button.plain', answer(false), 'No'))] }));
  }
  // The affair. In pass and play, `as` is whoever holds it.
  function blackmailPopup(as) {
    const p = view.players[view.mover]; if (!p) return;                  // too late
    popup({ title: `Blackmail ${p.name}`, kind: 'steal', key: turnKey(), body: [h('p', 'Your wife, the robber, and somebody who would rather it stayed quiet. Take a card.'), h('section.victim', { style: paint(p.colour) }, h('div.spread', Array.from({ length: p.resCount }, (_, k) => h('button.stealcard', { type: 'button', style: { '--i': k }, 'aria-label': `Card ${k + 1} of ${p.resCount}`, onclick: () => { closePopup(); act({ type: 'blackmail', card: k }, as); } }, card(null, 'resource')))))], actions: [{ label: 'Not yet' }] });
  }
  function showKept(k) {
    const no = R.whyNotKept(view, view.me, k), { cost } = FORTUNE[k.card];
    const go = { affair: () => ({ label: `Blackmail ${view.players[view.mover].name}`, run: () => setTimeout(() => blackmailPopup(view.me)) }), lord: () => ({ label: 'Promote two settlements' }), taxes: () => ({ label: 'Welcome them home' }) };
    const { label, run = () => act({ type: 'useKept', card: k.card }) } = no ? {} : go[k.card]();
    popup({ title: 'Kept for later', kind: 'reveal.fortune-read', key: turnKey(), body: [card('fortune-' + k.card), cost && h('p.small', 'Price: ', miniCards(COSTS[cost])), no && h('p.small', no)], actions: no ? [{ label: 'Close', primary: true }] : [{ label, primary: true, onclick: run }, { label: 'Not yet' }] });
  }
  let hushed = null;                                     // "not now" for this robber move
  function blackmailSlips() {
    const when = `${view.mover}.${view.robber}.${view.pirate}`; if (hushed === when) return [];
    const who = game.kind === 'local' ? view.players.map((_, i) => i) : [view.me];
    // on a shared screen anyone may speak up, so look at everybody's kept cards; the rest comes from what is on screen
    const seen = game.kind === 'local' ? { ...view, players: view.players.map((p, i) => ({ ...p, kept: game.state.players[i].kept })) } : view;
    return who.filter(i => R.canBlackmail(seen, i)).map(i => h('div.slip', h('h3', game.kind === 'local' ? `${view.players[i].name} knows something` : 'You know something'), h('p.small', `${view.players[view.mover].name} moved the robber. The affair card can take one of their resources.`),
      h('div.row', h('button.primary', { type: 'button', onclick: () => blackmailPopup(i) }, 'Blackmail'), h('button.plain', { type: 'button', onclick: () => { hushed = when; renderOffers(); } }, 'Not now'))));
  }
  function extortSlip() {
    const x = view.extort, me = view.me, local = game.kind === 'local'; if (!x) return null;
    const thief = view.players[view.turn].name, target = view.players[x.to], mineToAnswer = x.to === me, one = miniCards({ [x.want]: 1 });
    const pays = h('button.primary', { type: 'button', disabled: mineToAnswer && !view.players[me].res[x.want], onclick: () => act({ type: 'answerExtort', pay: true }, x.to) }, 'Pay'), no = h('button.plain', { type: 'button', onclick: () => act({ type: 'answerExtort', pay: false }, x.to) }, 'Refuse');
    if (mineToAnswer) return h('div.slip', h('h3', `${thief} wants paying`), h('div.deal', h('div', h('small', 'You give'), one), h('div', h('small', 'You get'), sea ? 'No robber and no pirate this time' : 'No robber on your land this time')), !view.players[me].res[x.want] && h('p.small', `You have no ${RES_NAME[x.want]}.`), h('div.row', pays, no));
    if (view.turn === me) return h('div.slip', h('h3', 'Your demand'), h('div.deal', h('div', h('small', `From ${target.name}`), one)), local ? h('div.row', h('small', `${target.name}:`), pays, no) : h('p.small', `Waiting for ${target.name}…`), h('div.row', h('button.plain', { type: 'button', onclick: () => act({ type: 'dropExtort' }) }, 'Withdraw it')));
    return null;
  }
  function victory() {
    if (popupKey() === 'victory') return;
    const w = view.players[view.winner], online = game.kind === 'online';
    const rows = view.players.map((p, i) => ({ p, i })).sort((a, b) => (b.i === view.winner) - (a.i === view.winner) || b.p.points - a.p.points).map(({ p, i }) => {
      const mine = Object.values(view.buildings).filter(b => b.p === i), s = mine.filter(b => b.type === 'settlement').length, c = mine.length - s, v = p.dev.filter(d => d.type === 'victoryPoint').length;
      const bits = [s && `${s} settlement${s > 1 ? 's' : ''}`, c && `${c} cit${c > 1 ? 'ies' : 'y'}`, view.longestRoad.p === i && 'Longest Road', view.largestArmy.p === i && 'Largest Army', p.medals && `${p.medals} medal${p.medals > 1 ? 's' : ''}`, p.tokens && `islands +${p.tokens}`].filter(Boolean).join(', ');
      return h('li', { style: paint(p.colour) }, h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('div', h('b', p.name), h('small', bits)), h('span.reveals', Array.from({ length: v }, () => card('victoryPoint'))), h('strong', String(p.points)));
    });
    popup({ title: `${w.name} rules the ${sea ? 'seas' : 'island'}`, kind: 'victory', key: 'victory', body: [h('img.face.crowned', { src: url(`players/${w.colour}`), alt: '' }), h('p', 'Free from kings at last. Meet the new king.'), h('ol.standings', rows), sheepForm()],
      actions: [online ? { label: game.isHost ? 'Back to the lobby, play again' : 'Wait for the host', primary: true, disabled: !game.isHost, onclick: () => game.send({ type: 'toLobby' }) } : { label: 'Play again', primary: true, onclick: () => exit('restart') }, { label: 'Look at the board' }, { label: 'Leave', onclick: () => exit('intro') }] });
    if (!reduced()) for (let i = 0; i < 26; i++) { const x = innerWidth * Math.random(); fly({ from: { x, y: -80 }, to: { x: x + 80 * Math.random() - 40, y: innerHeight + 120 }, face: i % 3 ? RESOURCES[i % 5] : 'victoryPoint', delay: 90 * i, ms: 2100, size: 46 }); }
  }
  // The winner names a sheep card, for every game to come.
  function sheepForm() {
    if (game.kind === 'online' && view.me !== view.winner) return null;
    const box = h('form.sheepform'), done = name => fill(box, h('p', `${name} joins the flock. Look out for her in future games.`));
    if (game.sheepNamed) { done(game.sheepNamed); return box; }
    const input = h('input', { type: 'text', maxLength: SHEEP_NAME, placeholder: 'Name', 'aria-label': 'Name of the sheep' });
    box.onsubmit = e => { e.preventDefault(); const name = input.value.replace(/\s+/g, ' ').trim(); if (!name) return complain('A sheep needs a name.'); if (game.nameSheep(name) || game.kind === 'online') { if (game.kind === 'local') done(name); else { const wait = setInterval(() => { if (game.sheepNamed) { clearInterval(wait); done(game.sheepNamed); } }, 150); setTimeout(() => clearInterval(wait), 6000); } } };
    fill(box, h('div.sheeppic', card('sheep')), h('div', h('p', 'The winner names a sheep. She will turn up in future games.'), h('div.row', input, h('button.primary', { type: 'submit' }, 'Name her'))));
    return box;
  }
  async function flockPopup() {
    let flock = []; try { flock = await game.flock; } catch { return complain('Could not fetch the flock.'); }
    popup({ title: 'The flock', body: flock.length ? [h('p.small', view.flock.length < flock.length ? 'The newest 19 are in play. The rest are retired.' : 'Every one of them is somewhere in the sheep cards.'), h('ul.flock', flock.slice().reverse().map(x => h('li', h('b', x.name), h('small', `named by ${x.by}`))))] : h('p', 'No sheep has a name yet. Win a game to change that.'), actions: [{ label: 'Close', primary: true }] });
  }
  function recent() {
    popup({ title: 'What happened', kind: 'help', body: h('ol.recent', view.log.slice().reverse().map(e => LOG[e.t] && h('li', LOG[e.t](e, i => view.players[i].name)))), actions: [{ label: 'Close', primary: true }] });
  }
  function menu() {
    const online = game.kind === 'online';
    popup({ title: 'Menu', kind: 'menu', body: h('div.menulist',
      h('button.plain', { type: 'button', onclick: help }, 'How to play'), h('button.plain', { type: 'button', onclick: recent }, 'What happened'), h('button.plain', { type: 'button', onclick: flockPopup }, 'The flock'),
      online && h('p.small', `Room ${game.seat.code}. If someone loses their seat, they can rejoin with this code and the same name.`),
      online ? game.isHost && h('button.plain', { type: 'button', onclick: () => sure('Restart the game?', 'This game is thrown away and everyone returns to the lobby.', 'Restart', () => game.send({ type: 'toLobby' })) }, 'Restart from the lobby')
        : h('button.plain', { type: 'button', onclick: () => sure('Restart the game?', 'This game is thrown away. Same peasants, fresh island.', 'Restart', () => exit('restart')) }, 'Restart the game'),
      h('button.plain', { type: 'button', onclick: () => { closePopup(); exit('pause'); } }, online ? 'Back to the intro (keep my seat)' : 'Back to the intro (game is saved)'),
      online && h('button.plain', { type: 'button', onclick: () => sure('Leave the room?', 'The village idiot will play your turns: roll, then end turn.', 'Leave for good', () => exit('leave')) }, 'Leave the room')), actions: [{ label: 'Keep playing', primary: true }] });
  }
  const sure = (title, text, label, fn) => popup({ title, body: h('p', text), actions: [{ label, primary: true, onclick: fn }, { label: 'Cancel' }] });
  function help() {
    const line = (n, c) => h('li', h('b', n), miniCards(c));
    const on = rules.house, own = [on.doubles && 'A double is rolled again. The third double in one turn pays nothing and costs everyone half their cards.', on.friendlyRobber && 'The first 7 of the game does not count: roll again.', R.twoIsTwelve(view) && 'With four players, 2 and 12 are the same number.', on.roadAmendment && !rules.start && 'After placement, everyone may move one road, or leave them be.', on.extortion && (sea ? 'Before moving the robber or the pirate, you may extort: one card, and neither of them goes near that player.' : 'Before moving the robber, you may extort: one card, and he stays off that player\'s land. After that you cannot use the desert.'), on.desertGift && 'Send the robber to the desert and you take any one resource instead of stealing.', on.suburbs && 'You may settle right next to your own cities, unless two of your cities already touch.', on.fortune && 'Any double also makes you draw a fortune card, before you roll again. Not on the third double. Three kinds stay in your hand until you use them.', 'The winner names a sheep.'].filter(Boolean);
    popup({ title: 'How to play', kind: 'help', body: [h('p', `Be the first to ${rules.victoryPoints} VP on your own turn. A settlement is 1, a city 2, Longest Road ${raids ? '2, a medal 1' : 'and Largest Army 2 each'}, and some cards hide 1.`),
      sea && [h('h3', `A Sailor's Tale: ${rules.sea.name}`), h('p', rules.sea.note), h('ul.rules', SAIL.rules.map(x => h('li', x))), !rules.sea.world && h('p', SAIL.official)],
      raids && [h('h3', RAID.name), h('ul.rules', RAID.rules(rules).map(x => (Array.isArray(x) ? h('ul.rules', x.map(y => h('li', y))) : h('li', x))))],
      h('p', 'Roll. Every hex with that number pays the settlements (1) and cities (2) on its corners. Then build and trade as you like.'), h('ul.costs', line('Road', COSTS.road), sea && line('Ship', COSTS.ship), line('Settlement', COSTS.settlement), line('City', COSTS.city), line('Development card', COSTS.dev), raids && line('Recruit a knight, or train one', COSTS.knight), raids && line('Feed a knight', COSTS.wake)),
      h('p', 'Settlements must be at least two edges apart and touch your own road. On a 7, anyone holding more than 7 cards discards half, and the robber moves: he blocks his hex and steals a card.'),
      view.pair && [h('h3', 'Five or six players'), h('ul.rules', ['Two people act in every turn. The one marked 1 rolls and plays as usual. Then the one marked 2, the third to his left, takes his half.', 'In the second half there are no dice and no trades with others. The bank and the harbours still trade, and you may build, buy a card and play one.', 'Then both markers move one place to the left.', view.idle && `Nobody plays ${view.idle}. The two empty houses stay where they are: they block the corners around them, and earn nothing.`].filter(Boolean).map(x => h('li', x)))],
      h('p', 'The bank swaps 4 alike for 1. A building on a harbour gets you 3 for 1, or 2 for 1 of the resource named there.'), (!sea || rules.sea.world) && [h('h3', 'House rules'), h('ul.rules', own.map(x => h('li', x)))], h('p', 'Drag to move the map, scroll or pinch to zoom.')], actions: [{ label: 'Close', primary: true }] });
  }

  /* ---------- online extras ---------- */
  if (game.kind === 'online') {
    game.onroom = (room, notice) => { if (notice) toast(notice); if (room.status === 'lobby') return exit('lobby'); if (view && !busy) refresh(); };
    game.onlink = ok => { el.link.hidden = ok; if (ok) waiting = false; };
  }
  game.open();
  return () => { dead = true; closePopup(); document.removeEventListener('keydown', onkey); document.removeEventListener('popupclosed', openForced); document.removeEventListener('soundchange', soundLabel); removeEventListener('resize', onresize); $('#fx').replaceChildren(); game.onupdate = game.onroom = game.onlink = game.onerror = null; };
}
