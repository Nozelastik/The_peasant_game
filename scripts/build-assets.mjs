// Looks through public/assets and writes public/assets/index.json, the list the
// game reads at start-up. Drop in "wood.png" next to the placeholder "wood.svg"
// and yours wins: no code to edit. Runs by itself on `npm start` and on deploy.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
const ORDER = ['.png', '.webp', '.jpg', '.jpeg', '.avif', '.gif', '.svg', '.mp3', '.ogg', '.wav'];   // first match wins
const found = {};
const walk = dir => readdirSync(dir).sort().forEach(f => {
  const path = join(dir, f);
  if (statSync(path).isDirectory()) return walk(path);
  const ext = extname(f).toLowerCase(), rank = ORDER.indexOf(ext);
  if (rank < 0) return;
  const rel = relative(root, path).split(sep).join('/');
  const placeholder = rel.startsWith('placeholder/');
  const key = rel.replace(/^placeholder\//, '').slice(0, -ext.length);
  const score = (placeholder ? 100 : 0) + rank;
  if (!found[key] || score < found[key].score) found[key] = { rel, score };
});
walk(root);
const index = Object.fromEntries(Object.keys(found).sort().map(k => [k, found[k].rel]));
writeFileSync(join(root, 'index.json'), JSON.stringify(index, null, 1) + '\n');
console.log(`Artwork index: ${Object.keys(index).length} files, ${Object.values(index).filter(v => !v.startsWith('placeholder/')).length} of them custom.`);
