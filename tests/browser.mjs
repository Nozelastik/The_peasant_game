// Plays the game the way people do: by clicking, in a real browser.
//   npm i --no-save playwright && npm run test:browser
// 1. a whole pass-and-play game   2. a whole online game with 3 separate browsers,
// including a reload in the middle  3. save, resume, offline.
import { spawn } from 'node:child_process';
import { rmSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
const require = createRequire(process.env.TOOLS ? process.env.TOOLS + '/' : import.meta.url);
const { chromium } = require('playwright');
const PORT = 8798, URL_ = `http://127.0.0.1:${PORT}/`, SHOTS = process.env.SHOTS || '/tmp/tpg-shots';
mkdirSync(SHOTS, { recursive: true }); rmSync('/tmp/tpg-browser-state', { recursive: true, force: true });
const srv = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--persist-to', '/tmp/tpg-browser-state', '--show-interactive-dev-session=false'], { detached: true, stdio: 'ignore' });
for (let i = 0; ; i++) { try { if ((await fetch(URL_ + 'api/health')).ok) break; } catch { /* booting */ } if (i > 80) throw new Error('no server'); await wait(500); }
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const problems = [];
async function newPage(who, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 }, reducedMotion: 'reduce', ...opts }), page = await ctx.newPage();
  page.who = who;
  page.on('pageerror', e => problems.push(`${who}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !page.expectErrors) problems.push(`${who}: ${m.text()}`); });
  return page;
}
const toSetup = async (page, path = '') => { await page.goto(URL_ + path); await page.click('text=Hear the proclamation'); await page.click('text=SKIP'); await page.click('text=PLAY'); };

// One decision for whoever is looking at this page. Runs inside the page, using only what is on screen.
const decide = page => page.evaluate(async () => {
  const { geoFor } = await import('/js/engine/geometry.js'), GEO = geoFor(document.querySelector('.board')?.dataset.map || 'base');
  const pips = h => { const t = document.querySelector(`.token[data-hex="${h}"] text`); return t ? 6 - Math.abs(7 - parseInt(t.textContent)) : 0; };
  const worth = e => GEO.vertices[e.dataset.id].hexes.reduce((n, h) => n + pips(h), 0);
  const q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], any = l => l[Math.floor(Math.random() * l.length)];
  const click = e => { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; };
  const stats = (window.__stats ??= {}), did = k => { stats[k] = (stats[k] || 0) + 1; return k; };
  if (q('.victory')) return 'over';
  if (q('.handover .primary')) { click(q('.handover .primary')); return did('handover'); }
  if (q('.reveal .popup-actions')) { const b = any(all('.reveal .popup-actions button')), l = b.textContent; click(b); return did(l); }
  const pop = q('dialog.popup');
  if (pop) {
    if (pop.matches('.steal')) { click(any([...pop.querySelectorAll('.stealcard')])); return did('steal'); }
    if (pop.matches('.extort') && pop.querySelector('.popup-actions .primary').disabled) { click(any([...pop.querySelectorAll('.person')])); click(any([...document.querySelectorAll('.popup .pickcard')])); return did('demand'); }
    if (pop.matches('.knightpop')) { const b = [...pop.querySelectorAll('.act:not(.dim)')].find(b => /^Move|^Chase/.test(b.textContent) ) || pop.querySelector('.plain'), l = b.textContent; click(b); return did(l); }
    const plus = [...pop.querySelectorAll('.pickcard:not(:disabled)')], go = pop.querySelector('.popup-actions .primary');
    if (go && !go.disabled) { const l = go.textContent; click(go); return did(l); }
    if (plus.length) { click(any(plus)); return did('pick'); }
    const keep = pop.querySelector('.popup-actions .plain'); if (keep) click(keep); return did('closed');
  }
  if (q('.confirm:not([hidden]) .primary')) { const b = q('.confirm .primary'), l = b.textContent; click(b); return did(l); }
  const link = t => all('.ribbon .link').find(b => b.textContent === t);
  const shake = all('.slip button').find(b => b.textContent === 'Pay' || b.textContent === 'Refuse'); if (shake) { const b = any(all('.slip button:not(:disabled)')), l = b.textContent; click(b); return did(l); }
  if (all('.slip').some(x => x.textContent.startsWith('Your demand')) && Math.random() < 0.98) return 'wait';
  const men = all('.knight.ready'); if (men.length && !all('.spot').length && Math.random() < 0.25) { click(any(men)); return did('tap a knight'); }
  if (link('Chase the robber away') && Math.random() < 0.3) { click(link('Chase the robber away')); return did('chase'); }
  if (link('Extort someone first') && Math.random() < 0.15) { click(link('Extort someone first')); return did('extort'); }
  if (q('.ribbon .skip') && Math.random() < 0.4) { click(q('.ribbon .skip')); return did('skip amendment'); }
  if (link('Pick another road')) did('amend');
  for (const [t, p] of [['A ship instead', 0.4], ['The pirate instead', 0.4], ['A road instead', 0.1], ['The robber instead', 0.1]]) if (link(t) && Math.random() < p) { click(link(t)); return did(t); }
  const spots = all('.spot'), foes = all('.spot[aria-label^="knight"]'); if (foes.length && Math.random() < 0.6) { click(any(foes)); return did('spot'); }
  if (spots.length) { click(spots[0].getAttribute('aria-label').startsWith('corner') || spots[0].getAttribute('aria-label').startsWith('settlement') ? spots.sort((a, b) => worth(b) - worth(a))[0] : any(spots)); return did('spot'); }
  const answers = all('.slip button:not(:disabled)'); if (answers.length && Math.random() < 0.8) { const b = any(answers), l = b.textContent; click(b); return did(l); }
  const roll = q('.roll'); 
  const card = q('.devcard.ready'); if (card && Math.random() < 0.6) { click(card); return did('playcard'); }
  if (!roll.disabled) { click(roll); return did('roll'); }
  const act = t => all('.act:not(.dim)').find(b => b.textContent.startsWith(t)), end = act('End');
  if (!end) return 'wait';
  for (const t of ['City', 'Settlement']) if (act(t)) { click(act(t)); return did(t); }
  if (act('Feed') && Math.random() < 0.6) { click(act('Feed')); return did('Feed'); }
  if (act('Knight') && Math.random() < 0.4) { click(act('Knight')); return did('Knight'); }
  if (act('Draw') && Math.random() < 0.6) { click(act('Draw')); return did('Draw'); }
  if (act('Road') && Math.random() < 0.45) { click(act('Road')); return did('Road'); }
  if (act('Ship') && Math.random() < 0.4) { click(act('Ship')); return did('Ship'); }
  if (act('Move a ship') && Math.random() < 0.15) { click(act('Move a ship')); return did('Move a ship'); }
  if (act('Trade') && Math.random() < 0.25 && !q('.slip')) {
    click(act('Trade'));
    const parts = [...document.querySelectorAll('.trade section')], bank = parts.at(-1), others = parts.length > 1 && parts[0];      // acting second: only the bank
    const rows = bank.querySelectorAll('.picker'), g = rows[0].querySelector('.pickcard:not(:disabled)');
    if (g) {
      click(g); const now = [...document.querySelectorAll('.trade section')].at(-1), have = r => +(document.querySelector(`.own [data-stack="${r}"] .count`)?.textContent || 0);
      const get = [...now.querySelectorAll('.picker')[1].querySelectorAll('.pickcard:not(:disabled)')].sort((a, b) => have(a.getAttribute('aria-label')) - have(b.getAttribute('aria-label')))[0];
      if (!get) { const left = now.querySelectorAll('.picker')[1].textContent, shut = document.querySelector('.popup-actions .plain, .popup-actions button'); window.__soldOut = [left, localStorage.getItem('tpg.local') && JSON.parse(localStorage.getItem('tpg.local')).state.bank]; click(shut); return did('bank sold out'); }
      click(get); click([...document.querySelectorAll('.trade section')].at(-1).querySelector('.primary')); return did('banktrade');
    }
    if (Math.random() < 0.8) { click(document.querySelector('.popup-actions .plain')); return did('looked at trades'); }
    if (!others) { click(document.querySelector('.popup-actions .plain')); return did('second half: bank only'); }
    const give = others.querySelectorAll('.picker')[0].querySelector('.pickcard:not(:disabled)'); if (give) click(give);
    const want = document.querySelectorAll('.trade section')[0].querySelectorAll('.picker')[1].querySelectorAll('.pickcard:not(:disabled)'); if (want.length) click(any([...want]));
    const send = [...document.querySelectorAll('.trade section .primary')].find(b => b.textContent === 'Send the offer');
    if (send && !send.disabled) { click(send); return did('offer'); }
    return did('trade abandoned');
  }
  click(end); return did('End turn');
});
async function playAll(pages, { until = () => false, max = 40000, patience = 400 } = {}) {
  let idle = 0;
  for (let n = 0; n < max; n++) {
    const said = await Promise.all(pages.map(decide));
    if (said.some(s => s === 'over')) return n;
    if (await until(n)) return n;
    idle = said.every(s => s === 'wait') ? idle + 1 : 0;
    if (idle > patience) { await pages[0].screenshot({ path: `${SHOTS}/stuck.png` }); throw new Error('stuck: nobody can move'); }
    await wait(4);
  }
  await pages[0].screenshot({ path: `${SHOTS}/stuck.png` });
  throw new Error('game never ended: ' + JSON.stringify(await stats(pages)));
}
const stats = async pages => { const t = {}; for (const p of pages) for (const [k, v] of Object.entries(await p.evaluate(() => window.__stats || {}))) t[k] = (t[k] || 0) + v; return t; };

// Everything takes about ten minutes. PART=sea, or PART=solo,online, runs only some of it.
const part = name => !process.env.PART || process.env.PART.split(',').includes(name);
try {
  if (part('camp')) {
  // 1b. the same with the expansion, where a landing may ask several people in turn to give up a city
  const camp = await newPage('camp');
  await toSetup(camp); await camp.click('text=One screen'); await camp.click('.numbers label:nth-child(1)'); await camp.click('.choice:has-text("King\'s Revenge")'); await camp.click('text=Claim the island');
  await playAll([camp]); await wait(300); const end = await camp.evaluate(() => { const s = JSON.parse(localStorage.getItem('tpg.local')).state; return { landings: s.raid.landings, options: s.options, medals: s.players.map(p => p.medals) }; }); assert.deepEqual(end.options, { raid: true, fortune: false }); assert.ok(end.landings > 0);
  await camp.screenshot({ path: `${SHOTS}/camp-victory.png` }); console.log('ok  pass-and-play game with the expansion finished:', JSON.stringify(end), JSON.stringify(await stats([camp])));
  }

  if (part('six')) {
  // 1c. six peasants on the bigger island, two of them acting in every turn
  const crowd = await newPage('crowd');
  await toSetup(crowd); await crowd.click('text=One screen'); assert.deepEqual(await crowd.locator('.numbers label').allTextContents(), ['3', '4', '5', '6']); await crowd.click('.numbers label:nth-child(4)'); assert.equal(await crowd.locator('.names input').count(), 6); await crowd.click('.choice:has-text("King\'s Revenge")'); assert.equal(await crowd.locator('.numbers label').count(), 2, 'the expansion is for 3 or 4'); assert.equal(await crowd.locator('.names input').count(), 4);
  await crowd.click('.choice:has-text("Base game")'); await crowd.click('.numbers label:nth-child(4)'); await crowd.click('text=Claim the island');
  let six = 0; await playAll([crowd], { until: async () => ++six === 300 && !await crowd.screenshot({ path: `${SHOTS}/six.png` }) }); await wait(300); const big = await crowd.evaluate(() => { const s = JSON.parse(localStorage.getItem('tpg.local')).state; return { map: s.map, n: s.players.length, turns: s.turnNo, winner: s.players[s.winner].colour, half: s.pair.half }; }); assert.equal(big.map, 'big'); assert.equal(big.n, 6);
  const out = await crowd.evaluate(() => window.__soldOut); if (out) console.log('    bank sold out:', JSON.stringify(out));
  console.log('ok  six-player game finished:', JSON.stringify(big), JSON.stringify(await stats([crowd])));
  }

  if (part('sea')) {
  // 1d. A Sailor's Tale: a whole New World, harbours first, and a while in the fog, where tiles turn over
  const crew = await newPage('crew'); await toSetup(crew);
  // a harbour on the pirate's own hex: he moves aside
  const beside = await crew.evaluate(async () => {
    const R = await import('/js/engine/rules.js'), { createBoard } = await import('/js/ui/board.js'), { portSpots } = await import('/js/engine/sea.js'), { geoOf } = await import('/js/engine/geometry.js'); let n = 0;
    while (n < 3) {
      let s = R.createGame({ mode: 'knight', options: { sea: 'world' }, players: ['red', 'blue', 'orange'].map(colour => ({ name: colour, colour })) }); const at = portSpots(s).find(e => geoOf(s).edges[e].hexes.includes(s.pirate)); if (at === undefined) continue;
      const host = document.body.appendChild(document.createElement('div')), board = createBoard(host, R.viewFor(s, 0)); board.render(R.viewFor(s, 0), true); board.render(R.viewFor(R.apply(s, s.turn, { type: 'placePort', at }).state, 0)); host.remove(); n++;
    }
    return n;
  }); assert.equal(beside, 3);
  await crew.click('text=One screen'); await crew.click('.choice:has-text("A Sailor\'s Tale")'); assert.equal(await crew.locator('.numbers label').count(), 2, '3 or 4 players'); assert.equal(await crew.locator('input[type=checkbox]:checked').count(), 6, 'five house rules, suburbs left off, and hidden hands'); await crew.click('.choice:has-text("With fortune cards")'); await crew.click('.choice:has-text("Doubles") >> nth=0'); assert.ok(await crew.isChecked('.choice:has-text("Without") input'), 'no doubles, no fortune cards'); await crew.click('.choice:has-text("With fortune cards")'); assert.ok(await crew.isChecked('.choice:has-text("Doubles") input')); assert.equal(await crew.locator('.choice:has-text("Peasant")').count(), 0, 'the New World is always shuffled');
  await crew.click('.numbers label:nth-child(1)'); await crew.click('text=Claim the island'); assert.match(await crew.textContent('.ribbon'), /place this harbour/);
  await playAll([crew]); await wait(300); await crew.screenshot({ path: `${SHOTS}/sea-victory.png` });
  const voyage = await crew.evaluate(() => { const s = JSON.parse(localStorage.getItem('tpg.local')).state; return { sea: s.options.sea, fortune: s.options.fortune, rules: Object.values(s.options.house).filter(Boolean).length, ports: s.ports.length, ships: Object.keys(s.ships).length, drawn: document.querySelectorAll('.board .ship').length, tokens: s.players.map(p => p.tokens), turns: s.turnNo }; });
  assert.equal(voyage.ports, 10); assert.ok(voyage.fortune); assert.equal(voyage.rules, 5); assert.equal(voyage.ships, voyage.drawn); console.log('ok  New World finished:', JSON.stringify(voyage), JSON.stringify(await stats([crew])));
  await crew.click('.victory button:has-text("Leave")'); await crew.click('text=Hear the proclamation'); await crew.click('text=SKIP'); await crew.click('text=PLAY'); await crew.click('text=One screen'); await crew.click('.choice:has-text("Into the Fog")'); await crew.click('.choice:has-text("Peasant")'); await crew.click('text=Claim the island');
  const hiddenAtStart = await crew.locator('.tile[data-land="fog"]').count(); let sea = 0; await playAll([crew], { until: async () => ++sea > 900 }); const left = await crew.locator('.tile[data-land="fog"]').count(); assert.equal(hiddenAtStart, 12); assert.ok(left < 12, 'somebody found something');
  const seen = await crew.evaluate(() => { const s = JSON.parse(localStorage.getItem('tpg.local')).state; return [s.hexes.filter(h => h.terrain === 'fog').length, s.hexes.filter(h => h.number).length, document.querySelectorAll('.token').length]; }); assert.equal(left, seen[0]); assert.equal(seen[1], seen[2]); console.log('ok  sailed the fog:', 12 - left, 'tiles found');
  }

  if (part('motion')) {
  // 1e. with the animations on. Starting a game asks the server for no picture at all; cards fly into the hand and lie there; the keyboard stays in a popup
  const live = await newPage('live', { reducedMotion: 'no-preference', serviceWorkers: 'block' }), asked = []; await toSetup(live); await live.click('text=One screen'); await live.uncheck('.check:has-text("Hide the cards") input'); await wait(800);
  const heap = await live.context().newCDPSession(live); await heap.send('HeapProfiler.collectGarbage'); live.on('request', r => { if (r.resourceType() === 'image' && !r.url().startsWith('data:')) asked.push(r.url()); });
  await live.click('text=Claim the island'); await live.waitForSelector('.tile'); assert.ok(await live.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth)), 'every picture is there at once'); await wait(700); assert.deepEqual(asked, []);
  await live.evaluate(() => { window.__landed = 0; new MutationObserver(l => l.forEach(m => { if (m.target.classList.contains('landing')) window.__landed++; })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
  const landed = () => live.evaluate(() => window.__landed); let moves = 0; await playAll([live], { patience: 4000, until: async () => await landed() > 24 }); await wait(2500);
  // a fortune card that waits to be read holds back what it gives, so first close what is open
  while (await live.$('dialog.popup')) { await playAll([live], { patience: 4000, until: async () => ++moves % 3 === 0 }); await wait(2500); }
  assert.deepEqual(await live.evaluate(() => [...document.querySelectorAll('.arriving, .landing, .flyer')].map(e => e.className)), [], 'every card has arrived');
  await live.click('button:has-text("Menu")'); assert.deepEqual(await live.evaluate(() => { const r = document.querySelector('.veil').getBoundingClientRect(); return [r.width, r.height]; }), [1366, 820]); for (let i = 0; i < 25; i++) { await live.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab'); assert.ok(await live.evaluate(() => document.querySelector('dialog').contains(document.activeElement))); }
  await live.keyboard.press('Escape'); assert.equal(await live.locator('dialog, .veil').count(), 0); console.log('ok  pictures at once,', await landed() / 2, 'cards landed, the keyboard stays in a popup');
  await playAll([live], { max: 400000, patience: 4000 }); await wait(1500); assert.ok(await live.locator('.victory').count()); console.log('ok  a whole game with the animations on');
  // 1f. a name has 12 letters at most and always fits on its tag; only two or more named sheep move apart under the mouse
  await live.click('.sheepform input'); await live.keyboard.type('Marie-Antoinette'); await live.click('text=Name her'); assert.match(await live.textContent('.sheepform'), /^Marie-Antoin joins/);
  await live.click('.victory button:has-text("Play again")'); await wait(1500);
  for (const named of [0, 1, 2, 4]) {
    await live.evaluate(named => { const g = JSON.parse(localStorage.getItem('tpg.local')), s = g.state, me = s.turn; s.flock = ['Marie-Antoin', 'Bob', 'WWWWWWWWWWWW', 'Robespierre'].slice(0, named); s.sheepAt = s.sheepAt.map((_, i) => (i < 5 ? me : -1)); Object.assign(s.players[me].res, { wood: 2, brick: 0, sheep: 5, wheat: 1, ore: 1 }); localStorage.setItem('tpg.local', JSON.stringify(g)); }, named);
    await live.reload(); await live.click('text=Hear the proclamation'); await live.click('text=SKIP'); await live.click('text=PLAY'); await live.click('text=Resume:'); await live.waitForSelector('[data-stack=sheep]'); await wait(900);
    const lie = () => live.evaluate(() => [...document.querySelectorAll('[data-stack=sheep] .slot')].map(e => e.getBoundingClientRect().x)), before = await lie();
    assert.equal(await live.locator('.sheepname').count(), named); assert.ok(await live.evaluate(() => [...document.querySelectorAll('.sheepname')].every(e => e.scrollWidth <= e.clientWidth + 1)), 'every name fits');
    await live.hover('[data-stack=sheep]'); await wait(350); const moved = (await lie()).map((x, i) => Math.round(x - before[i])), open = moved.at(-1) > 40; assert.equal(open, named > 1, `${named} named: moved ${moved}`);
    if (open) assert.ok(await live.evaluate(() => [...document.querySelectorAll('.sheepname')].every(e => { const r = e.getBoundingClientRect(); return [0.1, 0.5, 0.9].every(k => e.closest('.slot').contains(document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2))); })), 'every name can be read');
    await live.mouse.move(600, 300); await wait(350); assert.deepEqual(await lie(), before);
  }
  console.log('ok  names fit on their tags, and two or more named sheep move apart');
  // a game for two, saved before three became the minimum: starting it again leads back to the setup page
  await live.evaluate(() => { const g = JSON.parse(localStorage.getItem('tpg.local')); g.setup.players.length = 2; localStorage.setItem('tpg.local', JSON.stringify(g)); localStorage.setItem('tpg.setup', JSON.stringify({ ...JSON.parse(localStorage.getItem('tpg.setup')), count: 2, max: 2 })); });
  await live.reload(); await live.click('text=Hear the proclamation'); await live.click('text=SKIP'); await live.click('text=PLAY'); await live.click('text=Resume:'); await live.waitForSelector('[data-stack=sheep]'); await live.click('button:has-text("Menu")'); await live.click('button:has-text("Restart the")'); await live.click('dialog button.primary:has-text("Restart")');
  await live.waitForSelector('text=You now need at least 3 players.'); assert.equal(await live.locator('.numbers input:checked + span').textContent(), '3'); console.log('ok  an old game for two restarts on the setup page, with three players');
  }

  if (part('online')) {
  // 2. three browsers, one room, expert map, expansion and fortune cards
  const pages = await Promise.all(['Ada', 'Bram', 'Cleo'].map(n => newPage(n)));
  for (const p of pages) await p.addInitScript(() => { window.WebSocket = class extends WebSocket { constructor(...a) { super(...a); window.__ws = this; } }; });
  await toSetup(pages[0]); await pages[0].fill('.field:has-text("Your name") input', 'Ada'); await pages[0].click('.choice:has-text("For experts")'); await pages[0].click('.choice:has-text("King\'s Revenge")'); assert.ok(await pages[0].isChecked('.choice:has-text("Without") input'), 'the expansion suggests no fortune cards'); await pages[0].click('.choice:has-text("With fortune cards")'); await pages[0].click('text=Open the room'); assert.match(await pages[0].textContent('.sheet'), /King's Revenge.*With fortune cards/);
  const code = (await pages[0].textContent('.codebox strong')).trim(); assert.match(code, /^[A-Z0-9]{6}$/);
  for (const p of pages.slice(1)) { await toSetup(p, `?room=${code}`); assert.equal(await p.inputValue('input.code'), code); await p.fill('.field:has-text("Your name") input', p.who); await p.click('button:has-text("Join the game")'); await p.waitForSelector('.codebox'); }
  assert.ok(await pages[0].isDisabled('button:has-text("Start the game")'));
  for (const p of pages) await p.click('text=I am ready');
  await pages[0].screenshot({ path: `${SHOTS}/lobby.png` });
  await pages[0].click('button:has-text("Start the game")'); await Promise.all(pages.map(p => p.waitForSelector('.table .board')));
  let steps = 0; await playAll(pages, { until: async () => ++steps > 260 });
  // reload one browser in mid-game: it must land back in its own seat
  const seat = await pages[1].textContent('.own h3'); await pages[1].reload(); await toSetup(pages[1]); await pages[1].click(`text=Return to room ${code}`); await pages[1].waitForSelector('.own h3');
  assert.equal(await pages[1].textContent('.own h3'), seat); console.log('ok  reload put', seat, 'back in the same seat');
  // from here on the network is terrible: every so often somebody's connection dies just before they act,
  // and once for certain while a window that must be answered is open
  let drops = 0, forced = 0;
  const flaky = async n => {
    for (const p of pages) if (await p.evaluate(sure => { const must = !!document.querySelector('dialog.steal, dialog.verdict, dialog:has(.picker), .board.choosing'); if (!(sure ? must : Math.random() < 0.004)) return 0; window.__ws.close(); return must ? 2 : 1; }, n % 40 === 0).then(x => { if (x === 2) forced++; return x; })) drops++;
    return false;
  };
  await playAll(pages, { until: flaky }); await wait(600); console.log(`ok  survived ${drops} dropped connections, ${forced} of them with a window open`);
  const boards = await Promise.all(pages.map(p => p.evaluate(() => [document.querySelectorAll('.building').length, document.querySelectorAll('.board .road').length, [...document.querySelectorAll('.board .knight')].map(k => k.dataset.knight + k.getAttribute('aria-label')).sort().join(), document.querySelector('.robber').getAttribute('transform')].join('|'))));
  assert.equal(new Set(boards).size, 1, 'boards differ: ' + boards);
  const champ = (await Promise.all(pages.map(async p => [p, await p.$('.sheepform input')]))).filter(x => x[1]); assert.equal(champ.length, 1, 'only the winner names a sheep');
  await champ[0][0].fill('.sheepform input', 'Dolly'); await champ[0][0].click('text=Name her'); await champ[0][0].waitForSelector('text=Dolly joins');
  await champ[0][0].screenshot({ path: `${SHOTS}/online-victory.png` });
  assert.deepEqual((await (await fetch(URL_ + 'api/flock')).json()).flock.map(x => x.name), ['Dolly']);
  console.log('ok  online game finished, boards identical:', await pages[2].textContent('.victory h2'), JSON.stringify(await stats(pages)));
  }

  if (part('solo')) {
  // 1. one screen, four peasants
  const solo = await newPage('solo');
  await toSetup(solo); await solo.click('text=One screen'); await solo.click('.numbers label:nth-child(2)'); await solo.click('text=Claim the island');
  await playAll([solo]); await wait(300); await solo.screenshot({ path: `${SHOTS}/local-victory.png` });
  await solo.fill('.sheepform input', 'Shaun'); await solo.click('text=Name her'); assert.match(await solo.textContent('.sheepform'), /Shaun joins/);
  console.log('ok  pass-and-play game finished:', await solo.textContent('.victory h2'), JSON.stringify(await stats([solo])));

  // 3. leave a local game, resume it, then do it all again without a network
  await solo.click('.victory button:has-text("Play again")'); assert.deepEqual(await solo.evaluate(() => JSON.parse(localStorage.getItem('tpg.local')).state.flock), ['Shaun']); let k = 0; await playAll([solo], { until: async () => ++k > 60 });
  const full = () => solo.evaluate(() => [!!document.fullscreenElement, document.querySelector('.zoom button:nth-child(3)').title]), toggle = async () => { await solo.click('.zoom button:nth-child(3)'); await solo.waitForTimeout(500); return full(); };
  while (await solo.waitForTimeout(1500), await solo.$('dialog.popup')) { k = 0; await playAll([solo], { until: async () => ++k > 7 }); }      // wait for a moment without a popup
  assert.deepEqual([await toggle(), await toggle()], [[true, 'Leave full screen (Esc)'], [false, 'Full screen']]); console.log('ok  full screen, and back');
  const snap = () => solo.evaluate(() => { const s = JSON.parse(localStorage.getItem('tpg.local')).state; return JSON.stringify([s.seq, s.buildings, s.roads, s.players.map(p => p.res)]); });
  const before = await snap(); solo.expectErrors = true; await solo.context().setOffline(true); await solo.reload();
  await solo.click('text=Hear the proclamation'); await solo.click('text=SKIP'); await solo.click('text=PLAY'); await solo.click('text=Resume:');
  await solo.waitForSelector('.table'); assert.equal(await snap(), before); await solo.waitForTimeout(400); k = 0; await playAll([solo], { until: async () => ++k > 60 }); assert.notEqual(await snap(), before);
  console.log('ok  saved game resumed and played on, offline');
  }
  assert.deepEqual(problems, []); console.log('ok  no browser errors');
} catch (e) { console.error('FAILED', e, problems); process.exitCode = 1; } finally { await browser.close(); try { process.kill(-srv.pid, 'SIGTERM'); } catch { /* gone */ } }
