// One screen, several peasants. The full game lives in this browser.
import { createGame, apply, viewFor, redact, RuleError } from '../engine/rules.js';
import { mustAct } from '../engine/auto.js';
import { store } from '../ui/dom.js';
const KEY = 'tpg.local';

export const savedLocal = () => { const s = store.get(KEY); return s?.state?.v === 4 && s.state.phase !== 'over' ? s : null; };

// Sheep named by winners on this device.
export const localFlock = () => store.get('tpg.flock') || [];

export class LocalGame {
  constructor({ setup, saved }) {
    this.kind = 'local';
    this.setup = setup || saved.setup;
    for (const p of saved?.state.players || []) p.kept = p.kept.map(k => (k.card ? k : { card: k, ready: 0 }));      // games saved when there was one kind of kept card
    if (saved?.state && !saved.state.droughts) { const s = saved.state; s.droughts = s.drought ? [{ ...s.drought, card: 'rinderpest' }] : []; if (s.phase === 'sorcerer') s.phase = 'choice'; if (s.todo) s.todo = s.todo.map(t => (t[0] === 'sorcerer' ? ['choice'] : t)); }      // and before there were two droughts
    this.state = saved?.state || createGame({ ...this.setup, flock: localFlock().map(x => x.name) });
    this.viewer = mustAct(this.state)[0] ?? this.state.winner ?? 0;
    this.save();
  }
  save() { store.set(KEY, { setup: this.setup, state: this.state }); }
  open() { this.onupdate({ view: viewFor(this.state, this.viewer), events: this.state.log.length ? [] : [{ t: 'start' }], first: true, handover: this.secret() }); }
  secret() { return this.setup.hideHands && !this.state.phase.startsWith('setup') && this.state.phase !== 'over'; }
  act(action, as = this.viewer) {
    let out;
    try { out = apply(this.state, as, action); } catch (e) { if (e instanceof RuleError) return this.onerror(e.message); throw e; }
    this.state = out.state; this.save();
    this.onupdate({ view: viewFor(this.state, this.viewer), events: out.events.map(e => redact(e, this.viewer)) });
    const next = mustAct(this.state)[0];
    if (next !== undefined && next !== this.viewer) { this.viewer = next; this.onupdate({ view: viewFor(this.state, next), events: [], handover: this.secret() }); }
  }
  get flock() { return Promise.resolve(localFlock()); }
  nameSheep(name) {
    const flock = localFlock();
    if (flock.some(x => x.name.toLowerCase() === name.toLowerCase())) return this.onerror('There is already a sheep with that name.');
    store.set('tpg.flock', [...flock, { name, by: this.state.players[this.state.winner].name }]); this.sheepNamed = name;
    return true;
  }
  restart() { return new LocalGame({ setup: this.setup }); }
  leave() { /* the save stays, so it can be resumed */ }
  abandon() { store.del(KEY); }
}
