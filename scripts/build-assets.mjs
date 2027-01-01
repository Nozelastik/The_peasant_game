// Looks through public/assets and writes public/assets/index.json, the list the
// game reads at start-up. Drop in "wood.png" next to the placeholder "wood.svg"
// and yours wins: no code to edit. Runs by itself on `npm start` and on deploy.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, extname, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORTUNE } from '../public/js/engine/fortune.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
const ORDER = ['.png', '.webp', '.jpg', '.jpeg', '.avif', '.gif', '.svg', '.mp3', '.ogg', '.wav'];   // first match wins
const found = {}, list = [];
const walk = dir => readdirSync(dir).sort().forEach(f => {
  const path = join(dir, f);
  if (statSync(path).isDirectory()) return walk(path);
  const ext = extname(f).toLowerCase(), rank = ORDER.indexOf(ext), rel = relative(root, path).split(sep).join('/');
  if (rank >= 0) list.push({ rel, rank, placeholder: rel.startsWith('placeholder/'), key: rel.replace(/^placeholder\//, '').slice(0, -ext.length) });
  else if (!f.startsWith('.') && f !== 'index.json') console.log(`  NOT USED: ${rel}   this kind of file is not read`);
});
walk(root);
// Every name the game asks for: those of the placeholders, and those that have none. Capitals do not matter.
const kinds = ['settlement', 'city', 'road', 'road-down', 'knight', 'knight2', 'knight3', 'ship'], colours = ['red', 'blue', 'green', 'orange', 'white', 'purple'];
const names = new Set([...list.filter(x => x.placeholder).map(x => x.key), ...Object.keys(FORTUNE).map(k => `cards/fortune-${k}`), 'cards/shine', 'board/tile-border', 'narration/proclamation', 'backgrounds/peasant game intro image', 'backgrounds/peasant game war',
  ...['wood', 'sheep', 'wheat', 'brick', 'ore', 'desert', 'gold', 'fog'].flatMap(t => [`tiles/${t}-2`, `tiles/${t}-overlay`]), ...kinds.flatMap(k => colours.map(c => `pieces/${k}-${c}`)),
  ...['dice', 'card', 'draw', 'build', 'coin', 'robber', 'steal', 'turn', 'offer', 'award', 'bad', 'victory', 'ship', 'horn'].map(k => `sfx/${k}`)]);
const exact = new Map([...names].map(k => [k.toLowerCase(), k]));
for (const { rel, rank, placeholder, key: k } of list) {
  const key = exact.get(k.toLowerCase()), score = (placeholder ? 100 : 0) + rank;
  if (!key) { console.log(`  NOT USED: ${rel}   no picture or sound has this name, see docs/ARTWORK.md`); continue; }
  if (!found[key] || score < found[key].score) found[key] = { rel, score };
}
// "?v=" is a fingerprint of the file. Browsers may keep a picture for good (see public/_headers): a new version has a new address.
const print = rel => createHash('md5').update(readFileSync(join(root, rel))).digest('hex').slice(0, 8);
const index = Object.fromEntries(Object.keys(found).sort().map(k => [k, `${found[k].rel}?v=${print(found[k].rel)}`]));
writeFileSync(join(root, 'index.json'), JSON.stringify(index, null, 1) + '\n');
const own = Object.values(found).map(f => f.rel).filter(v => !v.startsWith('placeholder/')).sort();
console.log(`Artwork index: ${Object.keys(index).length} files, ${own.length} of them yours: ${own.join(', ')}.`);
