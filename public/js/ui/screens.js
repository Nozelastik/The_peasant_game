// Everything before the game: title, proclamation, setup, lobby.
import { h, fill, $, sleep, reduced, store, complain, toast, popup } from './dom.js';
import { url, paint } from './assets.js';
import { MODES, MAX_PLAYERS, SEA_HOUSE, coloursFor, minFor, maxFor, modeFor, drawnByLot, cleanOptions } from '../engine/config.js';
import { SEA, SCENARIOS } from '../engine/scenarios.js';
import { NARRATION, NARRATION_AT, NARRATION_PACE, DEFAULT_NAMES, DEFAULT_ROOM, RAID, HOUSE_RULES } from '../flavour.js';
import { music, stopNow, proclaim, duck, soundOn, setSound } from './sound.js';
import { LocalGame, savedLocal } from '../net/local.js';
import { OnlineGame, savedOnline, createRoom, joinRoom } from '../net/online.js';

const backdrop = k => h('div.backdrop', { style: { backgroundImage: `url("${url(k)}")` } });
const soundButton = () => { const b = h('button.plain.corner', { type: 'button', onclick: () => { setSound(!soundOn()); b.textContent = soundOn() ? 'Sound: on' : 'Sound: off'; } }, soundOn() ? 'Sound: on' : 'Sound: off'); return b; };

export function titleScreen(app, next) {
  music();
  app.replaceChildren(h('section.title-screen', backdrop('backgrounds/peasant game intro image'), h('div.title-copy', h('div', h('p', '1774. The harvest failed. The lords did not notice.'), h('h1', 'THE PEASANT GAME')), h('button.primary.huge', { type: 'button', onclick: next }, 'Hear the proclamation')), soundButton()));
}

export function proclamation(app, next) {
  const lines = h('div.lines', { 'aria-live': 'polite' }), foot = h('div.proc-foot');
  let over = false, stop = () => {};
  const play = h('button.primary.huge', { type: 'button', onclick: () => { stopNow('mob'); music('intro'); next(); } }, 'PLAY');
  const finish = () => { if (over) return; over = true; stop(); duck(false); foot.replaceChildren(play); play.focus(); };
  const skip = h('button.plain', { type: 'button', onclick: () => { finish(); lines.replaceChildren(h('p.now', NARRATION.at(-1))); } }, 'SKIP');
  foot.append(skip);
  app.replaceChildren(h('section.proclamation', backdrop('backgrounds/peasant game war'), lines, foot, soundButton()));
  music('intro', 'mob'); duck(true);
  stop = proclaim(NARRATION_AT, i => {
    const words = NARRATION[i].split(' ');
    lines.replaceChildren(h('p.now', { style: { '--pace': NARRATION_PACE[i] + 'ms' } }, words.map((w, k) => [h('span', { style: { '--k': k } }, w), ' '])));
  }, finish);
}

/* ---------- setup ---------- */
// What a mode means on the map that was chosen.
const blurb = (mode, o) => (!o.sea ? MODES[mode].blurb : SCENARIOS[o.sea].world ? 'Everything is shuffled every game, and you place the harbours yourselves.' : mode === 'peasant' ? 'The map as printed in the rulebook. You choose where to settle.' : 'The rulebook\'s own way to vary this map: the islands keep their shape, the rest is shuffled.');

export function setupScreen(app, { start, back, code }) {
  music('intro');
  const memo = store.get('tpg.setup') || {};
  let tab = code ? 'join' : 'create', where = memo.where || 'online', count = Math.min(memo.count || 4, MAX_PLAYERS);
  const names = Array.from({ length: MAX_PLAYERS }, (_, i) => memo.names?.[i] || DEFAULT_NAMES[i]);
  let online = { name: memo.name || '', room: memo.room || DEFAULT_ROOM, max: Math.min(memo.max || 4, MAX_PLAYERS), mode: memo.mode || 'peasant', hide: memo.hide !== false, ...cleanOptions(memo) };
  const fit = n => Math.max(minFor(online), Math.min(n, maxFor(online)));
  count = fit(count); online.max = fit(online.max);
  const save = () => store.set('tpg.setup', { ...online, where, count, names });
  const body = h('div.sheet-body');
  const field = (label, input, note) => h('label.field', h('span', label), input, note && h('small', note));
  const input = (key, max, props = {}) => h('input', { type: 'text', maxLength: max, value: online[key], oninput: e => { online[key] = e.target.value; }, ...props });
  const choice = (name, value, opts, set) => h('div.choices', { role: 'radiogroup', 'aria-label': name, style: { '--cols': opts.length < 3 ? 2 : 3 } }, opts.map(([v, title, note]) => h('label.choice', h('input', { type: 'radio', name, checked: v === value, onchange: () => { set(v); save(); draw(); } }), h('span', h('b', title), note && h('small', note)))));
  const busyRun = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { complain(e.message); btn.disabled = false; } };

  const heading = text => h('h3.pickhead', text);
  function draw() {
    const kids = [];
    if (tab === 'create') {
      kids.push(choice('Where', where, [['online', 'Online', 'Friends join with a code'], ['local', 'One screen', 'Pass and play, works offline']], v => { where = v; }));
      if (where === 'online') kids.push(field('Your name', input('name', 20, { placeholder: DEFAULT_NAMES[0], autocomplete: 'nickname' })), field('Room name', input('room', 30)));
      kids.push(heading('The game'), choice('Game', online.sea ? 'sea' : online.raid ? 'raid' : 'base', [['base', 'Base game', 'Roads, settlements, cities, a robber. 2 to 6 players.'], ['raid', RAID.name, `${RAID.blurb} 2 to 4 players.`], ['sea', SEA.name, `${SEA.blurb} 3 or 4 players.`]],
        v => { online.sea = v === 'sea' ? 'world' : undefined; online.raid = v === 'raid'; online.fortune = v === 'base'; online.house ||= Object.fromEntries(SEA_HOUSE.map(k => [k, k !== 'suburbs'])); online.max = fit(online.max); count = fit(count); }));
      if (online.sea) kids.push(heading('Where to?'), choice('Voyage', online.sea, Object.entries(SCENARIOS).map(([k, x]) => [k, x.name, `${x.blurb} ${x.points} VP.`]), v => { online.sea = v; }));
      const many = where === 'online' ? online.max : count, faces = coloursFor(many);
      kids.push(field(where === 'online' ? 'Maximum number of players' : 'Number of players', h('div.numbers', { role: 'radiogroup', 'aria-label': 'Players' }, Array.from({ length: maxFor(online) - minFor(online) + 1 }, (_, i) => i + minFor(online)).map(n => h('label', h('input', { type: 'radio', name: 'n', checked: n === many, onchange: () => { if (where === 'online') online.max = n; else count = n; save(); draw(); } }), h('span', String(n))))), many > 4 && 'A bigger island, and two people act in every turn: the second builds and trades with the bank only.'));
      if (where === 'local') kids.push(h('div.names', Array.from({ length: count }, (_, i) => h('label', drawnByLot(online.mode, online) ? h('span.anyface', String(i + 1)) : h('img', { src: url(`players/${faces[i]}`), alt: '' }), h('input', { type: 'text', maxLength: 20, value: names[i], 'aria-label': `Name of player ${i + 1}`, oninput: e => { names[i] = e.target.value; } })))));
      // the expansion is easier to learn without fortune cards, so choosing it switches them off; you can switch them back on
      if (modeFor('peasant', online) === 'peasant') kids.push(heading('The map'), choice('Game mode', online.mode, Object.entries(MODES).map(([k, m]) => [k, m.name, blurb(k, online)]), v => { online.mode = v; }));
      const world = online.sea && SCENARIOS[online.sea].world, toggle = k => h('label.choice', h('input', { type: 'checkbox', checked: online.house[k], onchange: e => { online.house[k] = e.target.checked; if (k === 'doubles' && !e.target.checked) online.fortune = false; save(); draw(); } }), h('span', h('b', HOUSE_RULES[k][0]), h('small', HOUSE_RULES[k][1])));
      if (world) kids.push(heading('House rules'), h('p.small.under', 'The rules of the base game. Dark means on.'), h('div.choices', { role: 'group', 'aria-label': 'House rules', style: { '--cols': 3 } }, SEA_HOUSE.map(toggle)));
      if (world || !online.sea) kids.push(heading('Fortune cards'), choice('Fortune cards', online.fortune, [[true, 'With fortune cards', 'Roll a double, draw a card: good or bad.'], [false, 'Without', world ? 'Easier for your first games at sea.' : online.raid ? 'Easier for your first games with the expansion.' : 'Doubles are simply rolled again.']], v => { online.fortune = v; if (v && world) online.house.doubles = true; }));
      if (where === 'local') kids.push(h('label.check', h('input', { type: 'checkbox', checked: online.hide, onchange: e => { online.hide = e.target.checked; save(); } }), 'Hide the cards when the screen changes hands'));
      const go = h('button.primary.huge', { type: 'button', onclick: () => busyRun(go, async () => {
        save();
        if (where === 'online') { const g = await createRoom({ name: online.name.trim() || DEFAULT_NAMES[0], roomName: online.room, mode: online.mode, options: cleanOptions(online), max: online.max }); return start(g); }
        const list = names.slice(0, count).map((n, i) => ({ name: n.trim() || DEFAULT_NAMES[i], colour: faces[i] }));
        if (new Set(list.map(p => p.name.toLowerCase())).size < count) throw new Error('Two peasants share a name. Change one.');
        const begin = () => start(new LocalGame({ setup: { mode: online.mode, options: cleanOptions(online), players: list, hideHands: online.hide } }));
        if (!savedLocal()) return begin();
        go.disabled = false;
        popup({ title: 'Replace the saved game?', body: h('p', 'You have an unfinished game on this screen. Starting a new one throws it away.'), actions: [{ label: 'Start a new game', primary: true, onclick: begin }, { label: 'Keep the old one' }] });
      }) }, where === 'online' ? 'Open the room' : 'Claim the island');
      kids.push(go);
    } else {
      const codeInput = h('input.code', { type: 'text', maxLength: 6, value: code || '', autocomplete: 'off', spellcheck: false, placeholder: 'ABC123', oninput: e => { code = e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); } });
      const go = h('button.primary.huge', { type: 'submit' }, 'Join the game');
      kids.push(h('form.stackform', { onsubmit: e => { e.preventDefault(); busyRun(go, async () => { if ((code || '').length !== 6) throw new Error('A join code has 6 letters and numbers.'); if (!online.name.trim()) throw new Error('Tell us your name first.'); save(); start(await joinRoom(code, online.name.trim())); }); } },
        field('Join code', codeInput, 'Ask whoever opened the room.'), field('Your name', input('name', 20, { placeholder: DEFAULT_NAMES[1], autocomplete: 'nickname' }), 'Coming back to a game? Use the same name as before.'), go));
    }
    fill(body, kids);
    tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  }
  const tabs = h('div.tabs', { role: 'tablist' }, [['create', 'CREATE GAME'], ['join', 'JOIN GAME']].map(([k, label]) => h('button', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => { tab = k; draw(); } }, label)));
  const sl = savedLocal(), so = savedOnline();
  const resume = (sl || so) && h('div.resume', h('span', 'Unfinished business:'), so && h('button.plain', { type: 'button', onclick: () => start(new OnlineGame(so)) }, `Return to room ${so.code}`), sl && h('button.plain', { type: 'button', onclick: () => start(new LocalGame({ saved: sl })) }, `Resume: ${sl.setup.players.map(p => p.name).join(', ')}`));
  app.replaceChildren(h('section.setup-screen', backdrop('backgrounds/peasant game war'), h('div.notice.wide', tabs, h('div.sheet', resume, body)), h('button.plain.corner.west', { type: 'button', onclick: back }, 'Back to the intro'), soundButton()));
  draw();
}

/* ---------- lobby ---------- */
export function lobbyScreen(app, game, { play, leave }) {
  music('intro');
  const box = h('div.sheet');
  app.replaceChildren(h('section.setup-screen', backdrop('backgrounds/peasant game war'), h('div.notice', box), soundButton()));
  const wait = () => box.replaceChildren(h('h2', 'Knocking on the door…'), h('button.plain', { type: 'button', onclick: leave }, 'Give up'));
  const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); toast(said); } catch { popup({ title: 'Copy this', body: h('p.selectable', text), actions: [{ label: 'Close', primary: true }] }); } };
  function draw(room, notice) {
    if (notice) toast(notice);
    if (room.status !== 'lobby') return play();
    const me = room.players.find(p => p.id === game.you), host = room.host === game.you, all = room.players.length >= minFor(room.options) && room.players.every(p => p.ready), link = `${location.origin}${location.pathname}?room=${room.code}`;
    const lots = drawnByLot(room.mode, room.options), voyage = room.options.sea && SCENARIOS[room.options.sea];
    fill(box, h('h2', room.roomName), h('p.small', `${voyage?.world ? '' : `${MODES[room.mode].name} mode, `}${voyage?.world ? 'U' : 'u'}p to ${room.max} players. ${blurb(room.mode, room.options)}`),
      voyage ? h('p.small', h('b', `${SEA.name}: ${voyage.name}`), `. First to ${voyage.points} VP. ${voyage.note}${voyage.world ? ` House rules: ${SEA_HOUSE.filter(k => room.options.house[k]).map(k => HOUSE_RULES[k][0]).join(', ') || 'none'}. ${room.options.fortune ? 'With' : 'Without'} fortune cards.` : ''}`) : h('p.small', h('b', room.options.raid ? RAID.name : 'Base game'), room.options.raid ? `: ${RAID.blurb} ` : ', ', room.options.fortune ? (room.options.raid ? 'With fortune cards.' : 'with fortune cards.') : (room.options.raid ? 'Without fortune cards.' : 'without fortune cards.')),
      h('div.codebox', h('span', 'Join code'), h('strong', room.code), h('button.plain', { type: 'button', onclick: () => copy(link, 'Invitation link copied.') }, 'Copy the invitation link')),
      h('ul.seats', room.players.map(p => h('li' + (p.online ? '' : '.away'), { style: lots ? {} : paint(p.colour) }, lots ? h('span.anyface.face', '?') : h('img.face', { src: url(`players/${p.colour}`), alt: p.colour }), h('b', p.name), h('span', [p.id === room.host && 'Host', !p.online ? 'Wandered off' : p.ready ? 'Ready' : 'Not ready'].filter(Boolean).join(', ')))), Array.from({ length: room.max - room.players.length }, () => h('li.free', h('span', 'An empty stool')))),
      me && !lots && h('div.colours', { role: 'group', 'aria-label': 'Your colour' }, coloursFor(room.max).map(c => { const taken = room.players.some(p => p !== me && p.colour === c); return h('button', { type: 'button', disabled: taken, title: taken ? 'Taken' : c, 'aria-label': c, 'aria-pressed': String(me.colour === c), style: paint(c), onclick: () => game.send({ type: 'colour', colour: c }) }); })),
      h('div.popup-actions', h('button' + (me?.ready ? '.plain' : '.primary'), { type: 'button', onclick: () => game.send({ type: 'ready', ready: !me.ready }) }, me?.ready ? 'Wait, not ready' : 'I am ready'),
        host && h('button.primary', { type: 'button', disabled: !all, onclick: () => game.send({ type: 'start' }) }, 'Start the game'), h('button.plain', { type: 'button', onclick: leave }, 'Leave the room')),
      h('p.small', host ? (all ? lots ? 'Colours and turn order are drawn by lot when you start.' : 'Turn order is drawn by lot when you start.' : `You can start once at least ${minFor(room.options) === 3 ? 'three' : 'two'} peasants are here and everyone is ready.`) : 'The host starts the game once everyone is ready.'));
  }
  game.onroom = draw; game.onerror = complain; game.onlink = ok => { if (!ok) toast('Connection lost. Getting back in…', { toast: 1, bad: true }); };
  game.room ? draw(game.room) : wait();
}
