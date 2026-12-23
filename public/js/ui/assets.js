// Finds artwork by name. Everything visual goes through url('cards/wood') and so on,
// so replacing a picture is a matter of dropping a file in public/assets.
let index = {};
const inline = {};
const BASE = 'assets/';

export const has = key => key in index;
export const url = key => (index[key] ? BASE + index[key].split('/').map(encodeURIComponent).join('/') : '');

export async function loadAssets() {
  index = await (await fetch(BASE + 'index.json', { cache: 'no-cache' })).json();
  // SVG pieces are inlined so they can be painted in the player's colour.
  await Promise.all(Object.keys(index).filter(k => k.startsWith('pieces/') && index[k].endsWith('.svg')).map(async k => { inline[k] = await (await fetch(url(k))).text(); }));
  const css = document.documentElement.style;
  for (const k of ['board/table', 'ui/raft', 'ui/paper', 'ui/tray', 'board/frame']) if (has(k)) css.setProperty('--img-' + k.split('/')[1], `url("${new URL(url(k), document.baseURI)}")`);
  // Warm the cache so the first card does not pop in late (and so offline play has it).
  for (const k of Object.keys(index)) if (!/\.(mp3|ogg|wav)$/.test(index[k]) && !k.startsWith('backgrounds/')) new Image().src = url(k);
}
// A board piece as SVG markup, w x h, for a player colour.
// Looks for "pieces/city-red", then "pieces/city".
export function pieceSVG(kind, colour, w, h, stretch) {
  const own = `pieces/${kind}-${colour}`, key = colour && has(own) ? own : `pieces/${kind}`;
  if (inline[key]) return inline[key].replace(/ width="\d+" height="\d+"/, ` width="${w}" height="${h}"`);
  return `<image href="${url(key)}" width="${w}" height="${h}"${stretch ? ' preserveAspectRatio="none"' : ' preserveAspectRatio="xMidYMax meet"'}/>`;
}
export const pieceIcon = (kind, colour, w, h) => { const s = pieceSVG(kind, colour, w, h, kind === 'road'); return s.startsWith('<image') ? `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${s}</svg>` : s; };

export const PAINT = {
  red: ['#a32a22', '#cf6357', '#641712'], blue: ['#2f5b86', '#6592bb', '#1a3653'], ochre: ['#d1912a', '#f0c36a', '#87580f'],
  green: ['#4d7a3a', '#86b067', '#2b4a1f'], white: ['#d8d0bd', '#fffaf0', '#8f8772'], purple: ['#6d4580', '#a17bb3', '#40254d'],
};
export const paint = c => ({ '--c': PAINT[c][0], '--c-lit': PAINT[c][1], '--c-dark': PAINT[c][2] });
