// Moves between screens.
import { allUrls, loadAssets } from './ui/assets.js';
import { titleScreen, proclamation, setupScreen, lobbyScreen } from './ui/screens.js';
import { mountTable } from './ui/table.js';
import { music } from './ui/sound.js';
import { minFor } from './engine/config.js';
import { $, complain, closePopup, popup, h } from './ui/dom.js';

const app = $('#app');
let unmount = null;
const clear = () => { unmount?.(); unmount = null; closePopup(); };
const code = (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 6) || null;

const title = () => { clear(); titleScreen(app, () => proclamation(app, setup)); };
function setup() { clear(); setupScreen(app, { start: enter, back: title, code }); }
function enter(game) {
  clear();
  if (game.kind === 'local') return table(game);
  game.ongone = msg => { setup(); popup({ title: 'Your seat is gone', body: h('p', msg), actions: [{ label: 'Close', primary: true }] }); };
  lobby(game);
}
function lobby(game) { clear(); lobbyScreen(app, game, { play: () => table(game), leave: () => { game.leave(); setup(); } }); }
function table(game) {
  clear(); music('game');
  unmount = mountTable(app, game, { exit(how) {
    if (how === 'lobby') return lobby(game);
    if (how === 'restart' && game.setup.players.length >= minFor(game.setup.options)) return table(game.restart());
    if (how === 'restart') { game.abandon(); setup(); return complain(`You now need at least ${minFor(game.setup.options)} players.`); }      // saved when two could play
    if (how === 'pause') game.pause?.(); else if (game.kind === 'online') game.leave(); else game.abandon();
    how === 'leave' ? setup() : title();
  } });
}

// Laid out for a 1440 x 900 window. On anything bigger, everything grows with it.
const grow = () => document.documentElement.style.setProperty('--ui', Math.max(1, Math.min(2.2, innerWidth / 1440, innerHeight / 900)).toFixed(3));
addEventListener('resize', grow); grow();

try { await loadAssets(); await document.fonts?.ready; title(); } catch (e) { console.error(e); app.textContent = 'The game could not load its artwork list. Run "npm run assets", then reload.'; }
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // Keep a copy of everything this page loaded, so one visit is enough to play offline later.
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(async () => {
    await new Promise(r => setTimeout(r, 2500));
    const mine = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin) && !u.includes('/audio/') && !u.includes('/api/'));
    const cache = await caches.open('peasants-2'), had = (await cache.keys()).map(r => r.url), now = new Set(allUrls().map(u => new URL(u, document.baseURI).href));
    await Promise.allSettled(had.filter(u => u.includes('?v=') && !now.has(u)).map(u => cache.delete(u)));      // older versions of a drawing
    await Promise.allSettled([location.origin + location.pathname, ...new Set(mine)].filter(u => !u.includes('?v=') || !had.includes(u)).map(u => cache.add(u)));
  }).catch(() => {});
}
addEventListener('unhandledrejection', e => { console.error(e.reason); complain('Something went wrong. If the game looks stuck, reload: your progress is saved.'); });
