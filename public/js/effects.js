// What each game event looks and sounds like. One function per event.
// This is the file to edit (or extend) for custom animations: the rules have
// already been applied by the time these run, so nothing here can break a game.
//
//   e  the event, e.g. { t: 'steal', p: 0, from: 2, res: 'ore' }
//   t  the table: t.me, t.name(i), t.place(i, 'res'|'dev'|'played', resource),
//      t.bank, t.pile, t.centre, t.hexPoint(i), t.board, t.toast(), t.banner(),
//      t.fresh(key) the next new card in my hand, t.left(key) where one of my cards lay before it went
// Return a promise to make the game wait for you. Keep it short.

import { deal, fly, land, lies, miniCards } from './ui/cards.js';
import { sfx } from './ui/sound.js';
import { sleep as rest, reduced, popup, h } from './ui/dom.js';
import { card } from './ui/cards.js';
import { AWARD, DEV, LOG, RAID, RES_NAME, SAIL } from './flavour.js';
import { CHOICES } from './engine/fortune.js';

const sleep = ms => rest(reduced() ? 40 : ms);      // no waiting for animations that do not play
const each = (res, max, f) => { let i = 0; for (const [r, n] of Object.entries(res)) for (let k = 0; k < Math.min(n, max); k++) f(r, i++); return i; };
const SMALL = 36;                                    // about the size of a card in somebody else's fan
// One card goes from somebody to somewhere, or from somewhere to somebody. In my own hand it leaves from where it lay, and lands exactly where it stays.
const leave = (t, p, r, o) => { const lay = p === t.me && t.left(r); return lay ? { ...o, from: lay, size: lay.size, lying: true } : { from: t.place(p, 'res', r), size: SMALL, ...o }; };
const reach = (t, p, r, o) => { const slot = p === t.me && t.fresh(r); return slot ? land(slot, { ...o, tilt: o.lying ? o.from.tilt : undefined }) : fly({ to: t.place(p, 'res', r), face: r, endSize: p === t.me ? t.cardSize : SMALL, ...o }); };
const pass = (t, a, b, r, o) => reach(t, b, r, leave(t, a, r, o));
const spend = (t, p, res) => { sfx('card'); each(res, 4, (r, i) => fly({ ...leave(t, p, r, { delay: i * 60, ms: 460 }), to: t.bank, face: r, endSize: 40 })); };

// A development or kept fortune card is played: mine leaves from my hand, somebody else's turns over on the way.
const show = (t, p, key, size) => { const lay = p === t.me && t.left(key); return lay ? { from: lay, size: lay.size, lying: true } : { from: t.place(p, 'dev'), flip: p !== t.me, size }; };

// Somebody takes a development card off the pile. Only the owner sees which.
async function newCard(e, t) {
  sfx('draw'); t.liftPile();
  if (e.p !== t.me) { t.toast(`${t.name(e.p)} draws a development card.`); await fly({ from: t.pile, to: t.place(e.p, 'dev'), back: 'dev', ms: 750, size: 74, endSize: 32, spin: 10 }); return; }
  let at; const dlg = popup({ title: 'A new card', kind: 'reveal', body: [card(e.card), h('p', t.cardText(e.card)), h('p.small', e.card === 'victoryPoint' ? 'Nobody else can see it.' : 'Nobody else can see it. You can play it from your next turn.')],
    actions: [{ label: 'Hide it in my hand', primary: true }], onclose: () => { sfx('card'); const slot = t.fresh(e.card); if (slot && at) land(slot, { from: at, size: at.size, tilt: at.tilt, ms: 480, lying: true }); } });
  at = lies(dlg); await deal(dlg, { from: t.pile });
}

// Runs before the board is redrawn.
export const BEFORE = {
  async dice(e, t) { sfx('dice'); await t.dice.roll(e.d, e.ship); t.showTotal(e.d); if (e.ship) { sfx('ship'); t.sail(); await sleep(420); } await sleep(180); },
  // the expansion: the fleet lands, before anything else happens
  async raid(e, t) { sfx('horn'); t.banner(RAID.lands, null); await sleep(1300); await t.raid(e); },
};

// Runs after the board is redrawn.
export const AFTER = {
  start(e, t) { t.banner('Claim your ground', null); },
  turn(e, t) { if (!t.quietTurns) { t.banner(e.half === 2 ? (e.p === t.me ? 'You act second' : `${t.name(e.p)} acts second`) : e.p === t.me ? 'Your turn' : `${t.name(e.p)}'s turn`, e.p); if (e.p === t.me) sfx('turn'); } },
  setupTurn(e, t) { t.banner(e.p === t.me && !t.quietTurns ? 'Your placement' : `${t.name(e.p)} places next`, e.p); },

  gain(e, t) {
    t.board.flash(e.from.map(f => f.hex));
    let i = 0;
    for (const f of e.from) for (let k = 0; k < f.n; k++) reach(t, e.p, f.res, { from: t.hexPoint(f.hex), delay: 60 * i++ + e.p * 40, ms: 640, size: 46 });
    sfx('card');
    if (e.p === t.me) t.toast('You gather', miniCards(e.res));
  },
  nothing(e, t) { t.toast('The land gives nothing.', { toast: 1, ms: 1800 }); },
  bankEmpty(e, t) { t.toast(`The bank is out of ${RES_NAME[e.res]}.`); },

  build(e, t) {
    if (!e.free) spend(t, e.p, { road: { wood: 1, brick: 1 }, ship: { wood: 1, sheep: 1 }, settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 }, city: { ore: 3, wheat: 2 } }[e.type]);
    setTimeout(() => sfx('build'), 300);      // when the piece lands (the drop itself is in board.js)
  },
  discard(e, t) { spend(t, e.p, e.res); t.toast(e.p === t.me ? 'You discard' : `${t.name(e.p)} discards`, miniCards(e.res)); },
  robber(e, t) { sfx('robber'); if (e.p !== t.me) t.toast(`${t.name(e.p)} moves the robber.`); return sleep(500); },
  // A Sailor's Tale
  port(e, t) { setTimeout(() => sfx('build'), 200); if (e.p !== t.me) t.toast(LOG.port(e, t.name), { toast: 1, ms: 1800 }); },
  pirate(e, t) { sfx('ship'); if (e.p !== t.me) t.toast(`${t.name(e.p)} moves the pirate.`); return sleep(800); },
  shipMoved(e, t) { sfx('ship'); if (e.p !== t.me) t.toast(LOG.shipMoved(e, t.name)); },
  reveal(e, t) { sfx('draw'); t.board.flash([e.hex]); t.toast(SAIL.found[e.terrain] || `Land! It makes ${RES_NAME[e.terrain]}.`); return sleep(500); },
  isle(e, t) { sfx('award'); t.banner(e.p === t.me ? `A new island: +${e.n} VP` : `${t.name(e.p)} settles a new island: +${e.n} VP`, e.p); return sleep(900); },
  gold(e, t) { if (e.p !== t.me) t.toast(LOG.gold(e, t.name)); },
  goldTaken(e, t) { AFTER.plenty(e, t); },
  // house rules
  friendly(e, t) { sfx('award'); t.banner('Friendly robber: roll again', e.p); return sleep(700); },
  double(e, t) { sfx('award'); t.banner(e.fortune ? 'Double! Fortune calls' : 'Double! Roll again', e.p); return sleep(e.fortune ? 1100 : 500); },
  // the expansion
  knight(e, t) { if (!e.free) spend(t, e.p, { sheep: 1, ore: 1 }); setTimeout(() => sfx('build'), 300); if (e.p !== t.me) t.toast(LOG.knight(e, t.name)); },
  wake(e, t) { spend(t, e.p, { wheat: 1 }); if (e.p !== t.me) t.toast(LOG.wake(e, t.name)); },
  chase(e, t) { sfx('steal'); t.banner(`${t.name(e.p)}'s knight chases the robber`, e.p); return sleep(600); },
  knightMoved(e, t) { sfx(e.pushed === null ? 'card' : 'robber'); if (e.pushed !== null) { t.banner(`${t.name(e.p)} pushes ${t.name(e.pushed)}'s knight away`, e.p); return sleep(800); } if (e.p !== t.me) t.toast(LOG.knightMoved(e, t.name)); },
  knightFled(e, t) { t.toast(e.to === null && e.p === t.me ? 'Your knight has nowhere left to stand and goes home.' : LOG.knightFled(e, t.name), { toast: 1, bad: e.to === null && e.p === t.me }); },
  robberWaits(e, t) { t.toast(RAID.waits); },
  cityLost(e, t) { sfx('robber'); t.toast(e.p === t.me ? 'You lose a city. What is left is a settlement.' : LOG.cityLost(e, t.name), { toast: 1, bad: e.p === t.me }); return sleep(500); },
  raidCard(e, t) { return newCard(e, t); },
  tripleDouble(e, t) { sfx('robber'); t.banner('Third double: half your cards!', null); return sleep(900); },
  amendTurn(e, t) { t.banner(e.p === t.me && !t.quietTurns ? 'You may move a road' : `${t.name(e.p)} may move a road`, e.p); },
  amend() { setTimeout(() => sfx('build'), 300); },
  extort(e, t) { sfx('offer'); if (e.p !== t.me && e.to !== t.me) t.toast(`${t.name(e.p)} is threatening ${t.name(e.to)}.`); },
  extortPaid(e, t) { sfx('coin'); pass(t, e.p, e.to, e.want, { ms: 700 }); t.toast(`${t.name(e.p)} pays`, miniCards({ [e.want]: 1 }), 'to be left alone.'); },
  extortRefused(e, t) { sfx('bad'); t.toast(`${t.name(e.p)} refuses to pay.`); },
  desertGift(e, t) { AFTER.plenty(e, t); },
  take(e, t) { AFTER.plenty(e, t); },
  lose(e, t) { spend(t, e.p, e.res); t.toast(e.p === t.me ? 'You lose' : `${t.name(e.p)} loses`, miniCards(e.res), { toast: 1, bad: e.p === t.me }); },
  async fortune(e, t) {
    sfx('draw');
    if (!e.card) { t.toast(`${t.name(e.p)} draws a fortune card and keeps it.`); return fly({ from: t.fortunePile, to: t.place(e.p, 'dev'), back: 'fortune', ms: 750, size: 70, endSize: 32 }); }
    t.dealing = { from: t.fortunePile, back: 'fortune' };          // the popup that shows the card takes it from there
    if (CHOICES[e.card] && e.p === t.me) return;                 // the table asks yes or no right away
    const at = await t.read(e.p === t.me ? 'Your fortune' : `${t.name(e.p)}'s fortune`, 'fortune-' + e.card, e.p === t.me), slot = e.p === t.me && t.fresh('fortune-' + e.card);
    if (slot) { sfx('card'); land(slot, { from: at, size: at?.size, tilt: at?.tilt, ms: 480, lying: true }); }      // kept for later
  },
  choice(e, t) {
    sfx(e.answer === 'good' ? 'award' : e.answer === 'bad' ? 'robber' : 'card');
    if (e.p !== t.me || e.answer === 'no') return t.toast(LOG.choice(e, t.name));
    // the outcome, unless a window follows in which the player picks or discards: that one says it
    const { why, what, does } = CHOICES[e.card][e.answer], nothing = e.answer === 'bad' && e.empty;
    if (nothing || !does.some(([x]) => x === 'pick' || x === 'discard')) return t.outcome(why, nothing ? 'Luckily, you have nothing to lose.' : what);
  },
  roadLost(e, t) { sfx('robber'); t.toast(e.p === t.me ? 'The earth swallows your road.' : `${t.name(e.p)} loses a road.`); },
  townLost(e, t) { sfx('robber'); t.toast(`The plague takes ${e.was === 'city' ? 'the walls of a city' : 'a settlement'} from ${e.p === t.me ? 'you' : t.name(e.p)}.`); },
  droughtOver(e, t) { t.toast(LOG.droughtOver(e)); },
  blackmail(e, t) { sfx('award'); t.banner(`${t.name(e.p)} blackmails ${t.name(e.from)}`, e.p); fly({ ...show(t, e.p, 'fortune-affair', 60), to: t.centre, face: 'fortune-affair', back: 'fortune', ms: 600, endSize: 200 }); return sleep(900); },
  useKept(e, t) { sfx('award'); if (e.paid) spend(t, e.p, e.paid); t.banner(e.card === 'lord' ? 'Cheap labor arrives' : 'The knights return', e.p); fly({ ...show(t, e.p, 'fortune-' + e.card, 60), to: t.centre, face: 'fortune-' + e.card, back: 'fortune', ms: 600, endSize: 200 }); return sleep(900); },
  noSteal(e, t) { if (e.p === t.me) t.toast('Nobody there to rob.'); },
  steal(e, t) {
    sfx('steal');
    pass(t, e.from, e.p, e.res, { ms: 720 });
    if (e.p === t.me) t.toast(`You steal from ${t.name(e.from)}`, miniCards({ [e.res]: 1 }));
    else if (e.from === t.me) t.toast(`${t.name(e.p)} steals your`, miniCards({ [e.res]: 1 }), { toast: 1, bad: true, ms: 4500 });
    else t.toast(`${t.name(e.p)} steals a card from ${t.name(e.from)}.`);
  },

  buyDev(e, t) { spend(t, e.p, { sheep: 1, wheat: 1, ore: 1 }); return newCard(e, t); },
  async playDev(e, t) {
    sfx('draw');
    await fly({ ...show(t, e.p, e.card, 74), to: t.centre, face: e.card, back: 'dev', ms: 620, endSize: 200, level: true });
    t.toast(`${e.p === t.me ? 'You play' : `${t.name(e.p)} plays`} ${DEV[e.card].name}.`);
    await t.hold(e.card, 620);
    sfx('card'); fly({ from: t.centre, to: t.place(e.p, 'played'), face: e.card, ms: 460, size: 200, endSize: 36, lying: true });
  },
  plenty(e, t) { each(e.res, 2, (r, i) => reach(t, e.p, r, { from: t.bank, delay: i * 120, ms: 560, size: 56 })); sfx('card'); t.toast(e.p === t.me ? 'You take' : `${t.name(e.p)} takes`, miniCards(e.res)); },
  monopoly(e, t) {
    let i = 0; e.taken.forEach((n, from) => { for (let k = 0; k < Math.min(n, 5); k++) pass(t, from, e.p, e.res, { delay: 70 * i++, ms: 620 }); });
    sfx('steal');
    const n = e.taken.reduce((a, b) => a + b, 0), mine = e.taken[t.me];
    t.toast(e.p === t.me ? `You seize ${n} ${RES_NAME[e.res]}.` : mine ? `${t.name(e.p)} takes all your ${RES_NAME[e.res]}: ${mine}.` : `${t.name(e.p)} seizes ${n} ${RES_NAME[e.res]}.`, { toast: 1, bad: mine > 0 && e.p !== t.me });
  },

  bankTrade(e, t) { spend(t, e.p, { [e.give]: e.rate }); sfx('coin'); reach(t, e.p, e.get, { from: t.bank, delay: 260, ms: 560, size: 56 }); },
  trade(e, t) {
    sfx('coin');
    each(e.give, 4, (r, i) => pass(t, e.p, e.with, r, { delay: i * 70, ms: 700 }));
    each(e.want, 4, (r, i) => pass(t, e.with, e.p, r, { delay: 120 + i * 70, ms: 700 }));
    t.toast(`${t.name(e.p)} and ${t.name(e.with)} shake hands.`);
  },
  offer(e, t) { sfx('offer'); if (e.p !== t.me && e.to !== null && e.to !== t.me) t.toast(`${t.name(e.p)} makes ${t.name(e.to)} an offer.`); },
  willing(e, t) { if (e.from === t.me) { sfx('offer'); t.toast(`${t.name(e.p)} would take your deal.`); } },
  offerDead(e, t) { if (e.p === t.me) t.toast('Your offer was turned down.', { toast: 1, bad: true }); },
  cancelOffer(e, t) { if (e.p !== t.me) t.toast(`${t.name(e.p)} withdraws the offer.`); },

  award(e, t) { sfx('award'); t.banner(e.p === null ? `${AWARD[e.award]}: nobody` : `${t.name(e.p)} holds the ${AWARD[e.award]}`, e.p); return sleep(500); },
  win(e, t) { sfx('victory'); },
};
