// A seat in an online room. The server decides everything; this only relays.
import { store } from '../ui/dom.js';
const KEY = 'tpg.online';
export const savedOnline = () => store.get(KEY);

async function post(path, body) {
  let r;
  try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error('Cannot reach the game server. Check your connection.'); }
  let data; try { data = await r.json(); } catch { throw new Error('There is no game server at this address. Online rooms need the published game; pass and play works here.'); }
  if (data.error) throw new Error(data.error);
  return data;
}
export const createRoom = body => post('/api/rooms', body).then(OnlineGame.from);
export const joinRoom = (code, name) => post(`/api/rooms/${encodeURIComponent(code)}/join`, { name }).then(OnlineGame.from);

export class OnlineGame {
  static from(seat) { store.set(KEY, seat); return new OnlineGame(seat); }
  constructor(seat) { this.kind = 'online'; this.seat = seat; this.room = null; this.tries = 0; this.clock = 0; this.connect(); }
  connect() {
    if (this.over) return;
    const ws = (this.ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/rooms/${this.seat.code}/socket`));
    ws.onopen = () => { this.send({ type: 'hello', token: this.seat.token }); this.beat(); };
    ws.onmessage = e => { if (ws !== this.ws || ws.lost) return; this.heard = Date.now(); if (e.data !== 'pong') this.receive(JSON.parse(e.data)); };
    ws.onclose = () => this.lost(ws);
  }
  // Do not wait for the browser to finish closing a dead connection: that can take a while.
  lost(ws) {
    if (this.over || ws !== this.ws || ws.lost) return;
    ws.lost = true; clearInterval(this.timer); this.setLink(false); setTimeout(() => this.connect(), Math.min(8000, 600 * 2 ** this.tries++));
  }
  beat() {
    clearInterval(this.timer); this.heard = Date.now();
    this.timer = setInterval(() => { if (Date.now() - this.heard > 32000) { const ws = this.ws; ws.close(); return this.lost(ws); } if (this.ws.readyState === 1) this.ws.send('ping'); }, 12000);
  }
  setLink(ok) { if (this.linked !== ok) { this.linked = ok; this.onlink?.(ok); } }
  receive(m) {
    if (m.type === 'gone') { this.finish(); this.ongone?.('That seat no longer exists. The room was closed, or your seat was taken back on another device.'); return; }
    if (m.type === 'room') { this.tries = 0; this.setLink(true); this.clock = m.now - Date.now(); const was = this.room?.status; this.room = m.room; this.you = m.you; if (m.room.status === 'lobby') this.last = null; this.onroom?.(m.room, m.notice, was); }
    if (m.type === 'game') { const first = !this.last; this.last = m.view; this.onupdate?.({ view: m.view, events: m.events, first }); }
    if (m.type === 'error') this.onerror?.(m.message);
  }
  send(m) {
    if (this.ws.readyState === 1) return this.ws.send(JSON.stringify(m));
    if (this.ws.readyState > 1) this.lost(this.ws);
    this.onerror?.('Not connected. Trying to get back in…');
  }
  open() { if (this.last) this.onupdate({ view: this.last, events: [], first: true }); }
  act(action) { this.send({ type: 'act', action }); }
  get flock() { return fetch('/api/flock').then(r => r.json()).then(d => d.flock); }
  get sheepNamed() { return this.room?.sheepNamed; }
  nameSheep(name) { this.send({ type: 'nameSheep', name }); }
  get isHost() { return this.room?.host === this.you; }
  finish() { this.over = true; clearInterval(this.timer); store.del(KEY); }
  pause() { this.over = true; clearInterval(this.timer); this.ws.close(); }     // keep the seat, stop talking
  leave() { this.send({ type: 'leave' }); this.finish(); setTimeout(() => this.ws.close(), 300); }
}
