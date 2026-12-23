// The game screen: rafts around the board, cards in hand, dice and actions on the right.
// It shows a view and sends actions. It never changes the game itself.
import { RESOURCES, COSTS, MODES, FORTUNE_COST } from '../engine/config.js';
import * as R from '../engine/rules.js';
import { GEO } from '../engine/geometry.js';
import { h, fill, $, popup, closePopup, popupKey, toast, complain, sleep, reduced } from './dom.js';
import { url, pieceIcon, paint } from './assets.js';
import { card, miniCards, fly } from './cards.js';
import { createBoard } from './board.js';
import { createDice } from './dice.js';
import { sfx, soundOn, setSound } from './sound.js';
import { BEFORE, AFTER } from '../effects.js';
import { DEV, AWARD, LOG, RES_NAME } from '../flavour.js';

const none = () => Object.fromEntries(RESOURCES.map(r => [r, 0]));
const THING = { road: 'road', settlement: 'settlement', city: 'city' };

export function mountTable(app, game, { exit }) {
  let view = null, shown = null, mode = null, picked = null, busy = false, waiting = false, dead = false;
  const queue = [];

  /* ---------- skeleton ---------- */
  const el = {
    others: h('section.others', { 'aria-label': 'Other peasants' }), mine: h('section.mine', { 'aria-label': 'Your raft' }), boardHost: h('div.board-host'),
    ribbon: h('div.ribbon', { role: 'status', 'aria-live': 'polite' }), banner: h('div.banner', { 'aria-hidden': 'true' }), confirm: h('div.confirm', { hidden: true }), offers: h('div.offers'), hold: h('div.hold', { 'aria-hidden': 'true' }),
    total: h('output.total', { 'aria-label': 'Dice total' }), roll: h('button.primary.roll', { type: 'button', onclick: () => act({ type: 'roll' }) }, 'Roll the dice'),
    pile: h('div.pile', { role: 'img' }), bank: h('div.pile.bankpile', { role: 'img' }), fortune: h('div.pile', { role: 'img' }), actions: h('div.actions'), log: h('ol.log', { 'aria-label': 'What happened', tabindex: 0 }), link: h('div.linkdown', { hidden: true }, 'Connection lost. Getting back in…'),
  };
  const dice = createDice();
  const root = h('div.table', el.others,
    h('section.middle', el.ribbon, el.boardHost, el.banner, el.confirm, el.offers, el.link),
    h('aside.side', { 'aria-label': 'Dice and actions' }, h('div.tray', dice.el, el.total), el.roll, h('div.piles', el.pile, el.fortune, el.bank), el.actions, el.log,
      h('div.sidefoot', h('button.plain', { type: 'button', onclick: menu }, 'Menu'), h('button.plain.soundbtn', { type: 'button', onclick: () => setSound(!soundOn()) }))),
    el.mine, el.hold);
  app.replaceChildren(root);
  let board = null;
  const soundLabel = () => { $('.soundbtn', root).textContent = soundOn() ? 'Sound: on' : 'Sound: off'; };
  soundLabel(); document.addEventListener('soundchange', soundLabel);
  const onkey = e => { if (e.key === 'Escape' && !popupKey() && (picked !== null || (mode && !mode.forced))) cancel(); };
  document.addEventListener('keydown', onkey);
  const onresize = () => { fitHand(); placeConfirm(); }; addEventListener('resize', onresize);

  /* ---------- helpers for effects.js ---------- */
  const name = i => (game.kind === 'online' && i === view?.me ? 'You' : view.players[i].name);
  const plain = i => (shown || view).players[i].name;
  const place = (i, what, r) => {
    const raft = root.querySelector(`[data-player="${i}"]`);
    return (raft && ((r && raft.querySelector(`[data-stack="${r}"]`)) || raft.querySelector(`[data-zone="${what}"]`))) || raft;
  };
  const t = {
    get me() { return view.me; }, get board() { return board; }, dice, name: plain, place, toast, bank: el.bank, pile: el.pile, fortunePile: el.fortune,
    get quietTurns() { return game.kind === 'local' && game.setup.hideHands; },
    get centre() { const r = el.boardHost.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.46 }; },
    // Everyone reads a fortune. The game waits until it is closed, or 6 seconds.
    read: (title, face) => new Promise(done => { const timer = setTimeout(() => closePopup(), 6000); popup({ title, kind: 'reveal', body: card(face), actions: [{ label: 'So be it', primary: true }], onclose: () => { clearTimeout(timer); done(); } }); }),
    hexPoint: i => board.pointOf('hex', i),
    showTotal(d) { el.total.textContent = d[0] + d[1]; el.total.classList.toggle('seven', d[0] + d[1] === 7); el.total.animate([{ transform: 'scale(1.9)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, easing: 'ease-out' }); },
    banner(text, p) {
      if (document.hidden) return;
      el.banner.textContent = text; el.banner.style.setProperty('--c', p === null || p === undefined ? '#6d1f1b' : paint(view.players[p].colour)['--c']);
      el.banner.classList.toggle('pale', p !== null && p !== undefined && ['white', 'ochre'].includes(view.players[p].colour));
      el.banner.getAnimations().forEach(a => a.cancel());
      el.banner.animate(reduced() ? [{ opacity: 1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }] : [{ transform: 'translate(-50%,-50%) translateX(-70px) rotate(-3deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-2deg)', opacity: 1, offset: 0.18 }, { transform: 'translate(-50%,-50%) rotate(-2deg)', opacity: 1, offset: 0.78 }, { transform: 'translate(-50%,-50%) translateX(60px) rotate(-1deg)', opacity: 0 }], { duration: 1500, easing: 'ease-out' });
    },
    liftPile() { el.pile.lastElementChild?.previousElementSibling?.animate([{ transform: 'none' }, { transform: 'translate(-7px,-11px) rotate(-6deg)' }, { transform: 'none' }], { duration: 420 }); },
    async hold(face, ms) { if (reduced()) return; const c = card(face), { x, y } = t.centre; Object.assign(el.hold.style, { left: x + 'px', top: y + 'px' }); el.hold.replaceChildren(c); await sleep(ms); el.hold.replaceChildren(); },
  };

  /* ---------- incoming updates, one at a time ---------- */
  game.onupdate = u => { queue.push(u); pump(); };
  game.onerror = msg => { waiting = false; complain(msg); sfx('bad'); if (view) renderControls(); };
  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length && !dead) { try { await present(queue.shift()); } catch (err) { console.error(err); } }
    busy = false;
    if (view && !dead) { renderControls(); openForced(); }
  }
  async function present(u) {
    const rushed = queue.length > 2 || document.hidden;      // we fell behind: skip the theatre
    if (u.handover) await handover(u.view);
    if (dead) return;
    if (!board || u.first) { board = createBoard(el.boardHost, u.view); board.onCamera(placeConfirm); board.render(u.view, true); if (u.view.dice) { dice.set(u.view.dice); el.total.textContent = u.view.dice[0] + u.view.dice[1]; } }
    if (!rushed && view) for (const e of u.events) await BEFORE[e.t]?.(e, t); else for (const e of u.events) if (e.t === 'dice') { dice.set(e.d); el.total.textContent = e.d[0] + e.d[1]; }
    if (dead) return;
    const prev = view && view.me === u.view.me && !u.first ? view : null;
    view = u.view; waiting = false; mode = null; picked = null;
    if (popupKey()?.startsWith('turn')) { const [, k] = popupKey().split(':'); if (k !== `${view.turnNo}.${view.phase}`) closePopup(); }
    renderPanels(prev && !rushed ? prev : null);
    writeLog(u);
    renderControls();
    board.render(view, rushed || u.first);
    if (!rushed) for (const e of u.events) await AFTER[e.t]?.(e, t);
    shown = view;
    if (view.phase === 'over') setTimeout(() => !dead && victory(), rushed || u.first ? 0 : 900);
  }
  function handover(v) {
    const p = v.players[v.me], why = v.phase === 'discard' ? `Too many cards: ${v.discards[v.me]} must go.` : 'No peeking, the rest of you.';
    return new Promise(done => popup({ title: `Pass the screen to ${p.name}`, locked: true, kind: 'handover', body: [h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('p', why)], actions: [{ label: `I am ${p.name}`, primary: true }], onclose: done }));
  }
  function act(action, as) { if (waiting) return; waiting = game.kind === 'online'; game.act(action, as); if (view) renderControls(); }

  /* ---------- rafts ---------- */
  const fan = (n, back, max = 9) => h('div.fan', { style: { '--n': Math.min(n, max) } }, Array.from({ length: Math.min(n, max) }, (_, i) => h('div.slot', { style: { '--i': i } }, card(null, back))), n ? h('b.count', String(n)) : h('div.slot.none', { style: { '--i': 0 } }));
  const pieces = p => h('div.stock', ['road', 'settlement', 'city'].map(k => { const i = h('span.piece', { title: `${p.left[k]} ${k === 'city' ? 'cities' : k + 's'} left to build`, style: paint(p.colour) }); i.innerHTML = pieceIcon(k, p.colour, k === 'road' ? 32 : 24, k === 'road' ? 9 : 24); i.append(h('b', String(p.left[k]))); return i; }));
  const awards = i => [['longestRoad', 'len', 'Road'], ['largestArmy', 'n', 'Army']].filter(([k]) => view[k].p === i).map(([k, n, short]) => h('span.award', { title: `${AWARD[k]}, worth 2 points` }, `${i === view.me ? AWARD[k] : short} ${view[k][n]}`));
  const vp = (p, i) => h('div.vp', { title: 'Victory points' }, h('b', String(p.points + (i === view.me && view.phase !== 'over' ? p.hiddenPoints : 0))), h('small', 'VP'));
  const played = p => h('div.played', { 'data-zone': 'played' }, Object.entries(p.played.reduce((a, c) => ({ ...a, [c]: (a[c] || 0) + 1 }), {})).map(([c, n]) => h('span.mini.big', { title: `${DEV[c].name}, played ${n} time${n > 1 ? 's' : ''}` }, card(c), n > 1 && h('b', String(n)))));

  function renderPanels(prev) {
    const n = view.players.length;
    el.others.style.setProperty('--count', n - 1);
    el.others.replaceChildren(...Array.from({ length: n - 1 }, (_, k) => (view.me + 1 + k) % n).map(raft));
    renderMine(prev);
    const stack = (box, back, count, label) => { box.replaceChildren(...Array.from({ length: Math.min(4, count) }, (_, i) => { const c = card(null, back); c.style.setProperty('--i', i); return c; }), h('span', label)); box.setAttribute('aria-label', label); };
    stack(el.pile, 'dev', view.deckCount, `${view.deckCount} cards`);
    stack(el.fortune, 'fortune', view.fortuneCount || 1, 'Fortune');
    stack(el.bank, 'resource', 4, 'The bank'); el.bank.title = 'Left in the bank: ' + RESOURCES.map(r => `${view.bank[r]} ${RES_NAME[r]}`).join(', ');
  }
  function raft(i) {
    const p = view.players[i], seat = game.room?.players[i], away = seat && (!seat.online || seat.left);
    return h('article.raft' + (acting().includes(i) ? '.active' : '') + (away ? '.away' : ''), { 'data-player': i, style: paint(p.colour) },
      h('header', h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('h3', p.name), vp(p, i)),
      h('div.hold-cards', h('div', { 'data-zone': 'res', title: `${p.resCount} resource cards` }, fan(p.resCount, 'resource')), h('div', { 'data-zone': 'dev', title: `${p.devCount} development cards` }, fan(p.devCount, 'dev', 5)), played(p)),
      h('div.stockrow', pieces(p), h('div.awards', awards(i))), away && awayNote(i, seat));
  }
  function awayNote(i, seat) {
    if (seat.left) return h('p.note', 'Gone for good. The village idiot plays on.');
    const wait = 15000 - (Date.now() + game.clock - seat.gone);
    if (!acting().includes(i)) return h('p.note', 'Wandered off.');
    if (wait > 0) { setTimeout(() => !dead && view && refresh(), wait + 200); return h('p.note', 'Wandered off. Give them a moment.'); }
    return h('p.note', 'Wandered off. ', h('button.link', { type: 'button', onclick: () => game.send({ type: 'cover', id: seat.id }) }, 'Play this step for them'));
  }
  const acting = () => (view.phase === 'over' ? [] : view.phase === 'discard' ? Object.keys(view.discards).map(Number) : [view.turn]);

  function renderMine(prev) {
    const p = view.players[view.me], old = prev?.players[view.me];
    const stacks = RESOURCES.filter(r => p.res[r]).map(r => {
      const n = p.res[r], vis = Math.min(n, 7), fresh = old ? Math.min(vis, Math.max(0, n - old.res[r])) : 0;
      return h('div.stack', { 'data-stack': r, style: { '--n': vis }, title: `${n} ${RES_NAME[r]}` }, Array.from({ length: vis }, (_, i) => h('div.slot' + (i >= vis - fresh ? '.arriving' : ''), { style: { '--i': i } }, card(r))), h('b.count', String(n)));
    });
    const devs = [...p.dev].map((d, i, all) => {
      const ok = R.canPlayDev(view, d) && view.turn === view.me, fresh = old && i >= old.dev.length && all.length > old.dev.length;
      return h('button.slot.devcard' + (fresh ? '.arriving' : '') + (ok ? '.ready' : ''), { type: 'button', style: { '--i': i }, onclick: () => showDev(d), 'aria-label': `${DEV[d.type].name}. ${ok ? 'Can be played now.' : ''}` }, card(d.type));
    });
    el.mine.replaceChildren(h('article.raft.own' + (acting().includes(view.me) ? '.active' : ''), { 'data-player': view.me, style: paint(p.colour) },
      h('div.ident', h('header', h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('h3', p.name), vp(p, view.me)), pieces(p), h('div.awards', awards(view.me))),
      h('div.hand', { 'data-zone': 'res' }, stacks.length ? stacks : h('p.empty', 'No resources. The land may yet provide.')),
      h('div.devs', { 'data-zone': 'dev', style: { '--n': devs.length } }, devs), played(p)));
    fitHand();
    setTimeout(() => el.mine.querySelectorAll('.arriving').forEach(c => c.classList.remove('arriving')), reduced() ? 0 : 620);
  }
  // A big hand must never cover itself up: tighten the fans first, then shrink the cards.
  function fitHand() {
    const own = $('.own', el.mine); if (!own) return;
    for (const [size, step, tuck] of [[1, 13, 4], [1, 11, 26], [1, 7, 34], [1, 4, 40], [0.88, 4, 38], [0.78, 3, 36], [0.68, 3, 32], [0.58, 2, 30]]) {
      own.style.setProperty('--card', `calc(var(--card-base) * ${size})`); own.style.setProperty('--step', step + 'px'); own.style.setProperty('--tuck', tuck + 'px');
      const right = Math.max(...[...own.children].map(c => c.getBoundingClientRect().right));
      if (right <= own.getBoundingClientRect().right - 10) break;
    }
  }
  const refresh = () => { renderPanels(null); renderControls(); };

  /* ---------- log ---------- */
  function writeLog(u) {
    const src = u.first ? [...view.log, ...u.events.filter(e => e.t === 'start')] : u.events;
    if (u.first) el.log.replaceChildren();
    for (const e of src) { const f = LOG[e.t]; if (!f) continue; const li = h('li', f(e, plain0)); if (e.t === 'turn') li.className = 'newturn'; el.log.prepend(li); }
    while (el.log.children.length > 80) el.log.lastChild.remove();
  }
  const plain0 = i => view.players[i].name;

  /* ---------- actions and hints ---------- */
  const myTurn = () => view.turn === view.me && view.phase !== 'over';
  const why = what => {          // the reason you cannot, or null if you can
    const p = view.players[view.me];
    if (view.phase === 'over') return 'The game is over.';
    if (!myTurn()) return `It is ${name(view.turn)}'s turn.`;
    if (view.phase === 'roll') return 'Roll the dice first.';
    if (view.phase !== 'main') return 'Finish what you are doing first.';
    if (what === 'end') return null;
    if (what === 'fortune') return FORTUNE_COST.some(r => p.res[r]) ? null : `You need 1 ${FORTUNE_COST.map(r => RES_NAME[r]).join(' or 1 ')}.`;
    if (what === 'trade') return p.resCount ? null : 'You have nothing to trade.';
    if (what === 'dev') { if (!view.deckCount) return 'The card pile is empty.'; }
    else if (!p.left[what]) return `You have no ${what === 'city' ? 'cities' : what + 's'} left.`;
    const short = RESOURCES.filter(r => p.res[r] < (COSTS[what][r] || 0)).map(r => `${COSTS[what][r] - p.res[r]} ${RES_NAME[r]}`);
    if (short.length) return `You still need ${short.join(', ')}.`;
    if (what !== 'dev' && !R.legalSpots(view, view.me, what).length) return what === 'city' ? 'You have no settlement to upgrade.' : `There is nowhere to put a ${what}.`;
    return null;
  };
  function renderControls() {
    if (!view) return;
    if (!mode) mode = forced();
    const locked = busy || waiting;
    const btn = (label, what, fn, cost) => { const no = why(what); return h('button.act' + (no || locked ? '.dim' : '') + (mode?.what === what && !mode.forced ? '.on' : ''), { type: 'button', title: no || '', 'aria-disabled': no ? 'true' : 'false', onclick: () => { if (no) return complain(no); if (!busy && !waiting) fn(); } }, h('span', label), cost === 'or' ? h('span.minis', FORTUNE_COST.flatMap((r, i) => [i > 0 && h('i.or', 'or'), h('span.mini', card(r))])) : cost && miniCards(cost)); };
    el.roll.disabled = !(myTurn() && view.phase === 'roll') || locked;
    el.roll.classList.toggle('call', !el.roll.disabled);
    const canCounter = game.kind === 'online' && !myTurn() && view.phase === 'main' && view.players[view.me].resCount;
    el.actions.replaceChildren(
      btn('Road', 'road', () => toggle('road'), COSTS.road), btn('Settlement', 'settlement', () => toggle('settlement'), COSTS.settlement),
      btn('City', 'city', () => toggle('city'), COSTS.city), btn('Draw a card', 'dev', confirmDev, COSTS.dev),
      btn('Fortune', 'fortune', fortunePopup, 'or'),
      canCounter ? h('button.act', { type: 'button', onclick: tradePopup }, h('span', `Offer ${name(view.turn)} a trade`)) : btn('Trade', 'trade', tradePopup),
      h('button.act.end' + (why('end') || locked ? '.dim' : ''), { type: 'button', 'aria-disabled': why('end') ? 'true' : 'false', onclick: () => { const no = why('end'); if (no) return complain(no); if (!busy && !waiting) act({ type: 'endTurn' }); } }, h('span', 'End turn')));
    const [msg, extra] = hint();
    const who = view.phase === 'discard' ? view.me : view.turn;
    el.ribbon.style.setProperty('--c', view.phase === 'over' ? '#6d1f1b' : paint(view.players[who].colour)['--c']);
    el.ribbon.classList.toggle('mineturn', myTurn());
    fill(el.ribbon, h('i.flag'), h('span', msg), extra);
    renderSpots(); renderOffers();
  }
  function hint() {
    const who = view.players[view.turn].name, me = myTurn(), local = game.kind === 'local', you = local ? `${who}, ` : '', cap = s => s[0].toUpperCase() + s.slice(1);
    const cancelBtn = h('button.link', { type: 'button', onclick: cancel }, 'Cancel');
    if (view.phase === 'over') return [`${view.players[view.winner].name} has won.`, h('button.link', { type: 'button', onclick: victory }, 'Show the result')];
    if (view.phase === 'discard') { const n = view.discards[view.me]; return n ? [`Discard ${n} cards.`] : [`Waiting for ${Object.keys(view.discards).map(i => view.players[i].name).join(' and ')} to discard.`]; }
    if (!me) return [{ setupSettlement: `${who} is choosing where to settle.`, setupRoad: `${who} is laying a first road.`, roll: view.dice ? `${who} rolls again.` : `${who} is about to roll.`, robber: `${who} is moving the robber.`, steal: `${who} is choosing a card to steal.`, desertGift: `${who} is searching the desert.`, amend: `${who} may move a road.`, freeRoads: `${who} is building free roads.` }[view.phase] || `${who} is scheming.`];
    if (mode && !mode.forced) return [mode.what === 'city' ? 'Choose a settlement to upgrade.' : `Choose where to build a ${mode.what}.`, cancelBtn];
    const second = view.setupStep >= view.players.length;
    return {
      setupSettlement: [cap(`${you}place your ${second ? 'second settlement. It pays out at once' : 'first settlement'}.`)], setupRoad: [cap(`${you}lay a road beside it.`)], roll: [cap(`${you}roll ${view.dice ? 'again' : 'the dice'}.`)],
      amend: [picked === null && mode?.from === undefined ? cap(`${you}you may move one of your roads.`) : 'Now choose where it goes.', mode?.from === undefined ? h('button.link', { type: 'button', onclick: () => act({ type: 'keepRoads' }) }, 'Keep my roads') : h('button.link', { type: 'button', onclick: () => { mode = null; picked = null; renderControls(); } }, 'Pick another road')],
      desertGift: [cap(`${you}take a resource from the desert.`)],
      robber: [cap(`${you}move the robber.`), R.extortTargets(view).length > 0 && h('button.link', { type: 'button', onclick: extortPopup }, 'Extort someone first')], steal: [cap(`${you}pick a card to steal.`)],
      freeRoads: [`Place a free road (${view.freeRoads} left).`, h('button.link', { type: 'button', onclick: () => act({ type: 'finishRoads' }) }, 'Stop building')], main: [cap(`${you}build, trade or end your turn.`)],
    }[view.phase];
  }

  /* ---------- placing things ---------- */
  function forced() {
    if (!myTurn()) return null;
    const spots = (what, kind = what) => ({ forced: true, what, ids: kind === 'hex' ? R.robberSpots(view) : R.legalSpots(view, view.me, what) });
    return { setupSettlement: () => spots('settlement'), setupRoad: () => spots('road'), freeRoads: () => spots('road'), robber: () => spots('hex', 'hex'),
      amend: () => ({ forced: true, what: 'road', amend: true, ids: Object.keys(view.roads).map(Number).filter(e => view.roads[e] === view.me && R.amendSpots(view, view.me, e).length) }) }[view.phase]?.() || null;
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
      picked = id; show();
    }, colour);
    const show = () => { board.ghost(picked === null ? null : mode.what, picked, mode?.what === 'hex' ? null : colour); renderConfirm(); };
    if (!live) picked = null;
    show();
  }
  function renderConfirm() {
    el.confirm.hidden = picked === null;
    if (picked === null) return;
    const what = mode.what, id = picked, free = mode.forced;
    let text = `Build a ${THING[what]} here?`, extra = !free && miniCards(COSTS[what]), yes = 'Build', action = { type: 'build', what, at: id };
    if (what === 'city') text = 'Turn this into a city?';
    if (view.phase === 'setupSettlement') { action = { type: 'placeSettlement', at: id }; text = 'Settle here?'; yes = 'Settle'; }
    if (view.phase === 'setupRoad') { action = { type: 'placeRoad', at: id }; text = 'Lay a road here?'; }
    if (mode.amend) { action = { type: 'amendRoad', from: mode.from, to: id }; text = 'Move your road here?'; yes = 'Move it'; }
    if (what === 'hex') {
      const who = [...new Set(GEO.hexes[id].vertices.map(v => view.buildings[v]?.p).filter(p => p !== undefined))].map(name);
      text = 'Send the robber here?'; yes = 'Send him'; action = { type: 'moveRobber', at: id }; extra = view.hexes[id].terrain === 'desert' ? h('span.small', 'The desert: take any one resource instead of stealing.') : h('span.small', who.length ? `Living here: ${who.join(', ')}` : 'Nobody lives here.');
    }
    fill(el.confirm, h('p', text), extra, h('div', h('button.primary', { type: 'button', onclick: () => { el.confirm.hidden = true; mode = null; picked = null; act(action); } }, yes), h('button.plain', { type: 'button', onclick: cancel }, 'Cancel')));
    placeConfirm(); el.confirm.querySelector('button').focus({ preventScroll: true });
  }
  function placeConfirm() {
    if (picked === null || !mode) return;
    const host = el.boardHost.parentElement.getBoundingClientRect(), p = board.pointOf(mode.what, picked), w = el.confirm.offsetWidth, hh = el.confirm.offsetHeight;
    const above = p.y - host.y > hh + 80, lift = mode.what === 'road' ? 34 : 62;
    el.confirm.style.left = Math.max(6, Math.min(host.width - w - 6, p.x - host.x - w / 2)) + 'px';
    el.confirm.style.top = Math.max(6, Math.min(host.height - hh - 6, above ? p.y - host.y - hh - lift : p.y - host.y + 46)) + 'px';
  }

  /* ---------- popups ---------- */
  const turnKey = () => `turn:${view.turnNo}.${view.phase}`;
  function openForced() {
    if (busy || popupKey() || view.phase === 'over') return;
    if (view.phase === 'discard' && view.discards[view.me]) return discardPopup();
    if (view.phase === 'steal' && myTurn()) return stealPopup();
    if (view.phase === 'desertGift' && myTurn()) return desertPopup();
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
  function discardPopup() {
    const need = view.discards[view.me], res = none(), mine = view.players[view.me].res;
    const left = h('p.tally'), upd = () => { const n = need - R.count(res); left.textContent = n ? `${n} more to go.` : 'That will do.'; const b = $('.popup .primary'); if (b) b.disabled = n !== 0; };
    popup({ title: `Throw away ${need} cards`, key: turnKey(), locked: true, body: [h('p', view.afterDiscard === 'main' ? 'The third double in one turn costs everyone half their cards.' : `You were holding ${R.count(mine)}. More than ${MODES[view.mode].handLimit} on a seven and half must go.`), picker(res, r => mine[r], need, upd), left], actions: [{ label: 'Discard them', primary: true, disabled: true, onclick: () => act({ type: 'discard', res }) }] });
    upd();
  }
  function confirmDev() {
    popup({ title: 'Draw a development card?', key: turnKey(), body: [h('p', 'You will not know what it is until you have paid.'), miniCards(COSTS.dev)], actions: [{ label: 'Pay and draw', primary: true, onclick: () => act({ type: 'buyDev' }) }, { label: 'Cancel', onclick: () => toast('Cancelled. Nothing was spent.', { toast: 1, ms: 1800 }) }] });
  }
  function showDev(d) {
    let no = null, extra = null, params = () => ({});
    if (d.type === 'victoryPoint') no = 'Nothing to do. It already counts.';
    else if (!myTurn()) no = 'You can play it on your turn.';
    else if (d.turn >= view.turnNo) no = 'You drew it this turn. Wait until your next one.';
    else if (view.devPlayed) no = 'You already played a card this turn.';
    else if (!['main', 'roll'].includes(view.phase)) no = 'Finish what you are doing first.';
    else if (d.type === 'roadBuilding' && !R.legalRoads(view, view.me).length) no = 'You have nowhere to build a road.';
    let ready = true;
    const setReady = v => { ready = v; const b = $('.popup .primary'); if (b) b.disabled = !v; };
    if (!no && d.type === 'yearOfPlenty') { const res = none(), need = Math.min(2, R.count(view.bank)); ready = need === 0; extra = picker(res, r => Math.min(2, view.bank[r]), need, () => setReady(R.count(res) === need)); params = () => ({ res }); }
    if (!no && d.type === 'monopoly') { let choice = null; ready = false; extra = h('div.picker.one', RESOURCES.map(r => h('button.pickcard', { type: 'button', 'aria-label': r, 'aria-pressed': 'false', onclick: e => { choice = r; e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); setReady(true); } }, card(r)))); params = () => ({ res: choice }); }
    popup({ title: DEV[d.type].name, kind: 'devpopup', key: turnKey(), body: [h('div.devshow', card(d.type), h('div', h('p', DEV[d.type].text), extra, no && h('p.small', no)))],
      actions: no ? [{ label: 'Close', primary: true }] : [{ label: 'Play it', primary: true, disabled: !ready, onclick: () => act({ type: 'playDev', card: d.type, ...params() }) }, { label: 'Keep it' }] });
  }
  function tradePopup() {
    const me = view.players[view.me], active = myTurn();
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
    popup({ title: 'Trade', kind: 'trade', key: turnKey(), body: h('div.trade-cols' + (active ? '' : '.single'), others, active && bank), actions: [{ label: 'Close' }] });
  }
  function renderOffers() {
    const me = view.me, local = game.kind === 'local';
    fill(el.offers, extortSlip(), view.offers.filter(o => o.from === me || o.to === null || o.to === me).map(o => {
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
  function fortunePopup() {
    popup({ title: 'Tempt fortune?', key: turnKey(), body: [h('p', 'One card, good or bad, resolved on the spot for all to see. Pay with:'), h('div.picker.one', FORTUNE_COST.map(r => h('button.pickcard', { type: 'button', disabled: !view.players[view.me].res[r], 'aria-label': `Pay 1 ${r}`, onclick: () => { closePopup(); act({ type: 'fortune', pay: r }); } }, card(r), h('small', `You have ${view.players[view.me].res[r]}`))))], actions: [{ label: 'Leave it' }] });
  }
  function extortPopup() {
    let to = null, want = null;
    const targets = R.extortTargets(view), body = h('div.popup-body');
    const draw = () => {
      fill(body, h('p', 'Ask for one card. If they pay, the robber cannot go on any hex they live on this time. If they refuse, do your worst. You get one demand per person.'),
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
  function extortSlip() {
    const x = view.extort, me = view.me, local = game.kind === 'local'; if (!x) return null;
    const thief = view.players[view.turn].name, target = view.players[x.to], mineToAnswer = x.to === me, one = miniCards({ [x.want]: 1 });
    const pays = h('button.primary', { type: 'button', disabled: mineToAnswer && !view.players[me].res[x.want], onclick: () => act({ type: 'answerExtort', pay: true }, x.to) }, 'Pay'), no = h('button.plain', { type: 'button', onclick: () => act({ type: 'answerExtort', pay: false }, x.to) }, 'Refuse');
    if (mineToAnswer) return h('div.slip', h('h3', `${thief} wants paying`), h('div.deal', h('div', h('small', 'You give'), one), h('div', h('small', 'You get'), 'No robber on your land this time')), !view.players[me].res[x.want] && h('p.small', `You have no ${RES_NAME[x.want]}.`), h('div.row', pays, no));
    if (view.turn === me) return h('div.slip', h('h3', 'Your demand'), h('div.deal', h('div', h('small', `From ${target.name}`), one)), local ? h('div.row', h('small', `${target.name}:`), pays, no) : h('p.small', `Waiting for ${target.name}…`), h('div.row', h('button.plain', { type: 'button', onclick: () => act({ type: 'dropExtort' }) }, 'Withdraw it')));
    return null;
  }
  function victory() {
    if (popupKey() === 'victory') return;
    const w = view.players[view.winner], online = game.kind === 'online';
    const rows = view.players.map((p, i) => ({ p, i })).sort((a, b) => (b.i === view.winner) - (a.i === view.winner) || b.p.points - a.p.points).map(({ p, i }) => {
      const mine = Object.values(view.buildings).filter(b => b.p === i), s = mine.filter(b => b.type === 'settlement').length, c = mine.length - s, v = p.dev.filter(d => d.type === 'victoryPoint').length;
      const bits = [s && `${s} settlement${s > 1 ? 's' : ''}`, c && `${c} cit${c > 1 ? 'ies' : 'y'}`, view.longestRoad.p === i && 'Longest Road', view.largestArmy.p === i && 'Largest Army'].filter(Boolean).join(', ');
      return h('li', { style: paint(p.colour) }, h('img.face', { src: url(`players/${p.colour}`), alt: '' }), h('div', h('b', p.name), h('small', bits)), h('span.reveals', Array.from({ length: v }, () => card('victoryPoint'))), h('strong', String(p.points)));
    });
    popup({ title: `${w.name} rules the island`, kind: 'victory', key: 'victory', body: [h('img.face.crowned', { src: url(`players/${w.colour}`), alt: '' }), h('p', 'Free from kings at last. Meet the new king.'), h('ol.standings', rows)],
      actions: [online ? { label: game.isHost ? 'Back to the lobby, play again' : 'Wait for the host', primary: true, disabled: !game.isHost, onclick: () => game.send({ type: 'toLobby' }) } : { label: 'Play again', primary: true, onclick: () => exit('restart') }, { label: 'Look at the board' }, { label: 'Leave', onclick: () => exit('intro') }] });
    if (!reduced()) for (let i = 0; i < 26; i++) { const x = innerWidth * Math.random(); fly({ from: { x, y: -80 }, to: { x: x + 80 * Math.random() - 40, y: innerHeight + 120 }, face: i % 3 ? RESOURCES[i % 5] : 'victoryPoint', delay: 90 * i, ms: 2100, size: 46 }); }
  }
  function menu() {
    const online = game.kind === 'online';
    popup({ title: 'Menu', kind: 'menu', body: h('div.menulist',
      h('button.plain', { type: 'button', onclick: help }, 'How to play'),
      online && h('p.small', `Room ${game.seat.code}. If someone loses their seat, they can rejoin with this code and the same name.`),
      online ? game.isHost && h('button.plain', { type: 'button', onclick: () => sure('Restart the game?', 'This game is thrown away and everyone returns to the lobby.', 'Restart', () => game.send({ type: 'toLobby' })) }, 'Restart from the lobby')
        : h('button.plain', { type: 'button', onclick: () => sure('Restart the game?', 'This game is thrown away. Same peasants, fresh island.', 'Restart', () => exit('restart')) }, 'Restart the game'),
      h('button.plain', { type: 'button', onclick: () => { closePopup(); exit('pause'); } }, online ? 'Back to the intro (keep my seat)' : 'Back to the intro (game is saved)'),
      online && h('button.plain', { type: 'button', onclick: () => sure('Leave the room?', 'The village idiot will play your turns: roll, then end turn.', 'Leave for good', () => exit('leave')) }, 'Leave the room')), actions: [{ label: 'Keep playing', primary: true }] });
  }
  const sure = (title, text, label, fn) => popup({ title, body: h('p', text), actions: [{ label, primary: true, onclick: fn }, { label: 'Cancel' }] });
  function help() {
    const line = (n, c) => h('li', h('b', n), miniCards(c));
    const own = ['A double is rolled again. The third double in one turn pays nothing and costs everyone half their cards.', 'The first 7 of the game does not count: roll again.', view.players.length === 4 && 'With four players, 2 and 12 are the same number.', 'After placement, everyone may move one road.', 'Before moving the robber, you may extort: one card, and he stays off that player\'s land.', 'Send the robber to the desert and you take any one resource instead of stealing.', 'You may settle right next to your own cities.', 'A fortune card costs 1 wheat or 1 wood and takes effect at once.'].filter(Boolean);
    popup({ title: 'How to play', kind: 'help', body: [h('p', `Be the first to ${MODES[view.mode].victoryPoints} VP. A settlement is 1, a city 2, Longest Road and Largest Army 2 each, and some cards hide 1.`),
      h('p', 'Roll. Every hex with that number pays the settlements (1) and cities (2) on its corners. Then build and trade as you like.'), h('ul.costs', line('Road', COSTS.road), line('Settlement', COSTS.settlement), line('City', COSTS.city), line('Development card', COSTS.dev)),
      h('p', 'Settlements must be at least two edges apart and touch your own road. On a 7, anyone holding more than 7 cards discards half, and the robber moves: he blocks his hex and steals a card.'),
      h('p', 'The bank swaps 4 alike for 1. A building on a harbour gets you 3 for 1, or 2 for 1 of the resource named there.'), h('h3', 'House rules'), h('ul.rules', own.map(x => h('li', x))), h('p', 'Drag to move the map, scroll or pinch to zoom.')], actions: [{ label: 'Close', primary: true }] });
  }

  /* ---------- online extras ---------- */
  if (game.kind === 'online') {
    game.onroom = (room, notice) => { if (notice) toast(notice); if (room.status === 'lobby') return exit('lobby'); if (view && !busy) refresh(); };
    game.onlink = ok => { el.link.hidden = ok; if (ok) waiting = false; };
  }
  game.open();
  return () => { dead = true; closePopup(); document.removeEventListener('keydown', onkey); document.removeEventListener('soundchange', soundLabel); removeEventListener('resize', onresize); $('#fx').replaceChildren(); game.onupdate = game.onroom = game.onlink = game.onerror = null; };
}
