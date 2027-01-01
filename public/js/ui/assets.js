// Finds artwork by name. Everything visual goes through url('cards/wood') and so on,
// so replacing a picture is a matter of dropping a file in public/assets.
let index = {};
const inline = {};
const BASE = 'assets/';

export const has = key => key in index;
export const url = key => { if (!index[key]) return ''; const [path, v] = index[key].split('?'); return BASE + path.split('/').map(encodeURIComponent).join('/') + (v ? '?' + v : ''); };
export const allUrls = () => Object.keys(index).map(url);

const kept = [];
let loaded = null;
// Resolves when every picture is here and ready to draw, or after a while on a bad connection.
export const pictures = (patience = 8000) => Promise.race([loaded, new Promise(r => setTimeout(r, patience))]);

export async function loadAssets() {
  index = await (await fetch(BASE + 'index.json', { cache: 'no-cache' })).json();
  // SVG pieces are inlined so they can be painted in the player's colour.
  await Promise.all(Object.keys(index).filter(k => k.startsWith('pieces/') && /\.svg(\?|$)/.test(index[k])).map(async k => { inline[k] = await (await fetch(url(k))).text(); }));
  const css = document.documentElement.style;
  for (const k of ['board/table', 'ui/raft', 'ui/paper', 'ui/tray', 'board/frame']) if (has(k)) css.setProperty('--img-' + k.split('/')[1], `url("${new URL(url(k), document.baseURI)}")`);
  // Fetch and unpack every picture now, and hold on to it: one that nobody holds may be thrown away and asked for again later,
  // and until the answer comes there is a bare tile or an empty card.
  for (const k of Object.keys(index)) if (!/\.(mp3|ogg|wav)(\?|$)/.test(index[k]) && !k.startsWith('backgrounds/')) { const i = new Image(); i.src = url(k); kept.push(i); }
  loaded = Promise.all(kept.map(i => i.decode().catch(() => {})));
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
  red: ['#a32a22', '#cf6357', '#641712'], blue: ['#2f5b86', '#6592bb', '#1a3653'],
  orange: ['#d56a1e', '#f5a45f', '#83390a'], green: ['#4d7a3a', '#86b067', '#2b4a1f'],
  white: ['#ded5bf', '#fffdf4', '#8f8672'], purple: ['#6b4590', '#a883cb', '#3b2453'],
};
export const paint = c => ({ '--c': PAINT[c][0], '--c-lit': PAINT[c][1], '--c-dark': PAINT[c][2], '--c-ink': c === 'white' ? '#1d1712' : '#fff6dc' });      // --c-ink: text on that colour
