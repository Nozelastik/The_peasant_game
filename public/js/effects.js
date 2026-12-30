// What each game event looks and sounds like. One function per event.
// This is the file to edit (or extend) for custom animations: the rules have
// already been applied by the time these run, so nothing here can break a game.
//
//   e  the event, e.g. { t: 'steal', p: 0, from: 2, res: 'ore' }
//   t  the table: t.me, t.name(i), t.place(i, 'res'|'dev'|'played', resource),
//      t.bank, t.pile, t.centre, t.hexPoint(i), t.board, t.toast(), t.banner()
// Return a promise to make the game wait for you. Keep it short.

import { fly, miniCards } from './ui/cards.js';
import { sfx } from './ui/sound.js';
import { sleep as rest, reduced, popup, h } from './ui/dom.js';
import { card } from './ui/cards.js';
import { AWARD, DEV, LOG, RAID, RES_NAME, SAIL } from './flavour.js';
import { CHOICES } from './engine/fortune.js';

const sleep = ms => rest(reduced() ? 40 : ms);      // no waiting for animations that do not play
const each = (res, max, f) => { let i = 0; for (const [r, n] of Object.entries(res)) for (let k = 0; k < Math.min(n, max); k++) f(r, i++); return i; };
const spend = (t, p, res) => { sfx('card'); each(res, 4, (r, i) => fly({ from: t.place(p, 'res', r), to: t.bank, face: r, delay: i * 60, ms: 460, size: 56, endSize: 40 })); };

// Somebody takes a development card off the pile. Only the owner sees which.
async function newCard(e, t) {
  sfx('draw'); t.liftPile();
  if (e.p !== t.me) { t.toast(`${t.name(e.p)} draws a development card.`); await fly({ from: t.pile, to: t.place(e.p, 'dev'), back: 'dev', ms: 750, size: 74, endSize: 32, spin: 10 }); return; }
  await fly({ from: t.pile, to: t.centre, face: e.card, back: 'dev', flip: true, ms: 850, size: 82, endSize: 210, spin: 14 });
  popup({ title: 'A new card', kind: 'reveal', body: [card(e.card), h('p', t.cardText(e.card)), h('p.small', e.card === 'victoryPoint' ? 'Nobody else can see it.' : 'Nobody else can see it. You can play it from your next turn.')],
    actions: [{ label: 'Hide it in my hand', primary: true }], onclose: () => { sfx('card'); fly({ from: t.centre, to: t.place(e.p, 'dev'), face: e.card, ms: 480, size: 150, endSize: 74 }); } });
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
    for (const f of e.from) for (let k = 0; k < f.n; k++) fly({ from: t.hexPoint(f.hex), to: t.place(e.p, 'res', f.res), face: f.res, delay: 60 * i++ + e.p * 40, ms: 640, size: 46, endSize: e.p === t.me ? 74 : 30, spin: 12 });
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
  extortPaid(e, t) { sfx('coin'); fly({ from: t.place(e.p, 'res', e.want), to: t.place(e.to, 'res', e.want), face: e.want, ms: 700, size: 60 }); t.toast(`${t.name(e.p)} pays`, miniCards({ [e.want]: 1 }), 'to be left alone.'); },
  extortRefused(e, t) { sfx('bad'); t.toast(`${t.name(e.p)} refuses to pay.`); },
  desertGift(e, t) { AFTER.plenty(e, t); },
  take(e, t) { AFTER.plenty(e, t); },
  lose(e, t) { spend(t, e.p, e.res); t.toast(e.p === t.me ? 'You lose' : `${t.name(e.p)} loses`, miniCards(e.res), { toast: 1, bad: e.p === t.me }); },
  async fortune(e, t) {
    sfx('draw');
    if (!e.card) { t.toast(`${t.name(e.p)} draws a fortune card and keeps it.`); return fly({ from: t.fortunePile, to: t.place(e.p, 'dev'), back: 'fortune', ms: 750, size: 70, endSize: 32 }); }
    await fly({ from: t.fortunePile, to: t.centre, face: 'fortune-' + e.card, back: 'fortune', flip: true, ms: 850, size: 70, endSize: 260, spin: 14 });
    if (CHOICES[e.card] && e.p === t.me) return;                 // the table asks yes or no right away
    await t.read(e.p === t.me ? 'Your fortune' : `${t.name(e.p)}'s fortune`, 'fortune-' + e.card, e.p === t.me);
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
  blackmail(e, t) { sfx('award'); t.banner(`${t.name(e.p)} blackmails ${t.name(e.from)}`, e.p); fly({ from: t.place(e.p, 'dev'), to: t.centre, face: 'fortune-affair', back: 'fortune', flip: true, ms: 600, size: 60, endSize: 200 }); return sleep(900); },
  useKept(e, t) { sfx('award'); if (e.paid) spend(t, e.p, e.paid); t.banner(e.card === 'lord' ? 'Cheap labor arrives' : 'The knights return', e.p); fly({ from: t.place(e.p, 'dev'), to: t.centre, face: 'fortune-' + e.card, back: 'fortune', flip: true, ms: 600, size: 60, endSize: 200 }); return sleep(900); },
  noSteal(e, t) { if (e.p === t.me) t.toast('Nobody there to rob.'); },
  steal(e, t) {
    sfx('steal');
    fly({ from: t.place(e.from, 'res', e.res), to: t.place(e.p, 'res', e.res), face: e.res, ms: 720, size: 60 });
    if (e.p === t.me) t.toast(`You steal from ${t.name(e.from)}`, miniCards({ [e.res]: 1 }));
    else if (e.from === t.me) t.toast(`${t.name(e.p)} steals your`, miniCards({ [e.res]: 1 }), { toast: 1, bad: true, ms: 4500 });
    else t.toast(`${t.name(e.p)} steals a card from ${t.name(e.from)}.`);
  },

  buyDev(e, t) { spend(t, e.p, { sheep: 1, wheat: 1, ore: 1 }); return newCard(e, t); },
  async playDev(e, t) {
    sfx('draw');
    await fly({ from: t.place(e.p, 'dev'), to: t.centre, face: e.card, back: 'dev', flip: e.p !== t.me, ms: 620, size: 74, endSize: 200 });
    t.toast(`${e.p === t.me ? 'You play' : `${t.name(e.p)} plays`} ${DEV[e.card].name}.`);
    await t.hold(e.card, 620);
    sfx('card'); fly({ from: t.centre, to: t.place(e.p, 'played'), face: e.card, ms: 460, size: 200, endSize: 36 });
  },
  plenty(e, t) { each(e.res, 2, (r, i) => fly({ from: t.bank, to: t.place(e.p, 'res', r), face: r, delay: i * 120, size: 56, endSize: 70 })); sfx('card'); t.toast(e.p === t.me ? 'You take' : `${t.name(e.p)} takes`, miniCards(e.res)); },
  monopoly(e, t) {
    let i = 0; e.taken.forEach((n, from) => { for (let k = 0; k < Math.min(n, 5); k++) fly({ from: t.place(from, 'res', e.res), to: t.place(e.p, 'res', e.res), face: e.res, delay: 70 * i++, size: 56 }); });
    sfx('steal');
    const n = e.taken.reduce((a, b) => a + b, 0), mine = e.taken[t.me];
    t.toast(e.p === t.me ? `You seize ${n} ${RES_NAME[e.res]}.` : mine ? `${t.name(e.p)} takes all your ${RES_NAME[e.res]}: ${mine}.` : `${t.name(e.p)} seizes ${n} ${RES_NAME[e.res]}.`, { toast: 1, bad: mine > 0 && e.p !== t.me });
  },

  bankTrade(e, t) { spend(t, e.p, { [e.give]: e.rate }); sfx('coin'); fly({ from: t.bank, to: t.place(e.p, 'res', e.get), face: e.get, delay: 260, size: 56, endSize: 70 }); },
  trade(e, t) {
    sfx('coin');
    each(e.give, 4, (r, i) => fly({ from: t.place(e.p, 'res', r), to: t.place(e.with, 'res', r), face: r, delay: i * 70, ms: 700, size: 60 }));
    each(e.want, 4, (r, i) => fly({ from: t.place(e.with, 'res', r), to: t.place(e.p, 'res', r), face: r, delay: 120 + i * 70, ms: 700, size: 60 }));
    t.toast(`${t.name(e.p)} and ${t.name(e.with)} shake hands.`);
  },
  offer(e, t) { sfx('offer'); if (e.p !== t.me && e.to !== null && e.to !== t.me) t.toast(`${t.name(e.p)} makes ${t.name(e.to)} an offer.`); },
  willing(e, t) { if (e.from === t.me) { sfx('offer'); t.toast(`${t.name(e.p)} would take your deal.`); } },
  offerDead(e, t) { if (e.p === t.me) t.toast('Your offer was turned down.', { toast: 1, bad: true }); },
  cancelOffer(e, t) { if (e.p !== t.me) t.toast(`${t.name(e.p)} withdraws the offer.`); },

  award(e, t) { sfx('award'); t.banner(e.p === null ? `${AWARD[e.award]}: nobody` : `${t.name(e.p)} holds the ${AWARD[e.award]}`, e.p); return sleep(500); },
  win(e, t) { sfx('victory'); },
};
