// Draws every placeholder picture into public/assets/placeholder/ (or only the ones you name:
// node scripts/draw-placeholders.mjs pieces/city ports/boat). You only need
// this if you want to regenerate them. Needs: npm i --no-save playwright sharp
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(process.env.TOOLS ? process.env.TOOLS + '/' : import.meta.url);
const { chromium } = require('playwright'), sharp = require('sharp');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const OUT = join(ROOT, 'assets', 'placeholder');
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const R = (a, b) => a + rnd() * (b - a), I = (a, b) => Math.floor(R(a, b + 1)), P = l => l[I(0, l.length - 1)];
const INK = '#1d1712', f = n => n.toFixed(1);

/* wobbly woodcut primitives */
const poly = (pts, w = 3) => 'M' + pts.map(([x, y]) => `${f(x + R(-w, w))} ${f(y + R(-w, w))}`).join('L') + 'Z';
const blob = (x, y, rx, ry, n = 10, w = 0.12) => {
  const p = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, k = 1 + R(-w, w); return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
  let d = `M${f((p[0][0] + p[n - 1][0]) / 2)} ${f((p[0][1] + p[n - 1][1]) / 2)}`;
  p.forEach((q, i) => { const m = p[(i + 1) % n]; d += `Q${f(q[0])} ${f(q[1])} ${f((q[0] + m[0]) / 2)} ${f((q[1] + m[1]) / 2)}`; });
  return d + 'Z';
};
const path = (d, fill = 'none', stroke = INK, sw = 3, x = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
const line = (x1, y1, x2, y2, sw = 2, c = INK, o = 1) => `<path d="M${f(x1)} ${f(y1)}Q${f((x1 + x2) / 2 + R(-3, 3))} ${f((y1 + y2) / 2 + R(-3, 3))} ${f(x2)} ${f(y2)}" stroke="${c}" stroke-width="${f(sw)}" stroke-linecap="round" fill="none" opacity="${o}"/>`;
const hatch = (x, y, w, h, n, c = INK, sw = 2, o = 0.6, slant = 0.4) => Array.from({ length: n }, (_, i) => { const px = x + (i / n) * w; return line(px, y + R(0, 5), px - h * slant + R(-2, 2), y + h * R(0.7, 1), R(sw * 0.6, sw), c, o); }).join('');
const svg = (w, h, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${extra}>${body}</svg>`;

/* ---------- terrain, 600 x 693, seen from a tall horse. gold and fog are for A Sailor's Tale ---------- */
const W = 600, H = 693, bg = c => `<rect width="${W}" height="${H}" fill="${c}"/>`;
const terrain = {
  gold() {
    let s = bg('#a8773a');
    for (let i = 0; i < 22; i++) s += path(blob(R(0, W), R(0, H), R(60, 140), R(40, 90)), P(['#b98645', '#96672f', '#c2934f', '#8a5d2b']), 'none', 0, 'opacity=".7"');
    for (let i = 0; i < 26; i++) { const x = R(0, W), y = R(0, H); s += path(blob(x, y, R(16, 34), R(12, 24), 8, 0.16), P(['#7d5a34', '#8f6b42', '#6d4c2b']), INK, 3.5) + hatch(x + 4, y - 4, 14, 16, 4, INK, 2, 0.6); }
    const bend = [[-30, 130], [130, 190], [250, 130], [390, 230], [330, 370], [180, 420], [200, 560], [400, 600], [640, 540]], d = `M${bend[0]}` + bend.slice(1).map((q, i) => { const m = [(bend[i][0] + q[0]) / 2, (bend[i][1] + q[1]) / 2]; return `Q${bend[i]} ${m}`; }).join('') + `L${bend.at(-1)}`;
    s += path(d, 'none', INK, 118) + path(d, 'none', '#e0b040', 108) + path(d, 'none', '#f0cd62', 78) + path(d, 'none', '#fbe79c', 22, 'stroke-dasharray="70 46"') + path(d, 'none', '#b27e1f', 5, 'stroke-dasharray="26 60" transform="translate(4 24)"') + path(d, 'none', '#b27e1f', 5, 'stroke-dasharray="40 80" transform="translate(-6 -22)"');
    for (let i = 0; i < 40; i++) { const x = R(20, W - 20), y = R(20, H - 20), r = R(7, 14); s += path(poly([[x, y - r], [x + r, y - r * 0.2], [x + r * 0.6, y + r], [x - r * 0.7, y + r * 0.8], [x - r, y - r * 0.1]], 1.5), P(['#f3cf5b', '#e2ad33', '#ffe58d']), INK, 2.6); }
    return s;
  },
  fog() {      // the back of a tile nobody has seen yet
    let s = bg('#b9ae92');
    for (let i = 0; i < 26; i++) s += path(blob(R(0, W), R(0, H), R(80, 170), R(40, 90)), P(['#c9bfa4', '#aba083', '#d5ccb3', '#9f9579']), 'none', 0, 'opacity=".7"');
    for (let i = 0; i < 13; i++) { const x = R(30, W - 60), y = R(40, H - 40), r = R(26, 52); s += path(`M${f(x - r * 2)} ${f(y)}q${f(r)} ${f(-r * 0.7)} ${f(r * 2)} 0t${f(r * 1.6)} ${f(-r * 0.2)}q${f(r * 0.7)} ${f(-r * 0.9)} ${f(-r * 0.3)} ${f(-r * 0.9)}q${f(-r * 0.7)} ${f(r * 0.1)} ${f(-r * 0.3)} ${f(r * 0.5)}`, 'none', '#6d6449', 6, 'opacity=".55"'); }
    return s + `<text x="300" y="452" text-anchor="middle" font-family="Grenze Gotisch Variable" font-weight="800" font-size="330" fill="${INK}" opacity=".78">?</text>`;
  },
  wood() {
    let s = bg('#2c4327');
    for (let y = 10; y < H + 60; y += 44) for (let x = R(-20, 10); x < W + 30; x += R(44, 66)) {
      const g = P(['#3f6234', '#4b7039', '#35552f', '#587a3d', '#46663a']), yy = y + R(-12, 12), r = R(28, 38);
      if (rnd() < 0.42) {
        s += path(poly([[x, yy - r * 1.75], [x + r * 0.85, yy + r * 0.6], [x - r * 0.85, yy + r * 0.6]], 3), P(['#2f5136', '#3a5f3c', '#27472f'])) + hatch(x + r * 0.1, yy - r * 0.7, r * 0.55, r * 1.2, 5, INK, 2.4, 0.6, -0.15);
      } else s += path(blob(x, yy, r, r * 0.95, 9, 0.16), g) + path(blob(x - r * 0.3, yy - r * 0.35, r * 0.4, r * 0.3, 7), '#7c9a4c', 'none', 0, 'opacity=".55"') + hatch(x + r * 0.15, yy - r * 0.1, r * 0.7, r * 0.8, 5, INK, 2.4, 0.55);
    }
    return s;
  },
  sheep() {
    let s = bg('#93a94e');
    for (let i = 0; i < 16; i++) s += path(blob(R(0, W), R(0, H), R(70, 150), R(40, 90)), P(['#a3b85a', '#839c45', '#b1c169', '#8aa348']), 'none', 0, 'opacity=".75"');
    for (let i = 0; i < 4; i++) { let y = 90 + i * 165 + R(-20, 20), d = `M-10 ${f(y)}`; for (let x = 40; x < 660; x += 55) d += `L${x} ${f(y += R(-22, 22))}`; s += path(d, 'none', '#4f6630', 13) + path(d, 'none', '#6f8a3c', 6, 'stroke-dasharray="4 13"'); }
    for (let i = 0; i < 190; i++) { const x = R(0, W), y = R(0, H); s += line(x, y, x - 5, y - R(9, 17), 2.4, '#3c5423') + line(x + 3, y, x + 5, y - R(10, 19), 2.4, '#3c5423') + line(x + 6, y, x + 14, y - R(7, 13), 2.4, '#3c5423'); }
    for (let i = 0; i < 70; i++) s += `<circle cx="${f(R(0, W))}" cy="${f(R(0, H))}" r="${f(R(2.5, 4.5))}" fill="${P(['#f1ead0', '#f1ead0', '#d8a83c'])}"/>`;
    return s;
  },
  wheat() {
    let s = bg('#d2a03a');
    const strips = [[-60, 0, 250], [150, 0, 230], [360, 0, 300]];
    strips.forEach(([x0, , w], k) => { for (let j = 0; j < 3; j++) {
      const y0 = j * 240 - 20 + k * 40 - 60, col = P(['#dcae46', '#c8922f', '#e3bb58', '#d19f38']);
      const q = [[x0, y0], [x0 + w, y0 + 34], [x0 + w - 20, y0 + 272], [x0 - 20, y0 + 238]];
      s += path(poly(q, 4), col, '#7a5417', 5);
      for (let i = 0; i < 11; i++) for (let u = 0; u < 9; u++) { const x = x0 + 12 + (u / 9) * (w - 20) + R(-4, 4) - i * 1.8, y = y0 + 26 + i * 21 + (u / 9) * 34; s += line(x, y, x + R(-3, 6), y - 15, 3.2, P(['#8d611a', '#a8761f', '#f0d27c'])) + line(x + 7, y - 2, x + 13, y - 14, 2.4, '#9c6c1d'); }
    } });
    return s;
  },
  brick() {
    let s = bg('#a65a3a');
    for (let i = 0; i < 9; i++) s += path(blob(R(0, W), R(0, H), R(80, 170), R(40, 90)), P(['#b56a45', '#974d30', '#bf7850']), 'none', 0, 'opacity=".7"');
    [[170, 200, 1], [450, 420, 1.1], [130, 590, 0.9], [520, 90, 0.75]].forEach(([x, y, k]) => { [[170, 105, '#8a442b'], [130, 78, '#a65a3a'], [92, 54, '#7a3a25'], [52, 29, '#5d2b1d']].forEach(([a, b, c], i) => { s += path(blob(x, y + i * 7, a * k, b * k, 12, 0.08), c, INK, 3.4) + hatch(x - a * k * 0.7, y + i * 7 - b * k * 0.95, a * k * 1.3, 16, 11, INK, 2.4, 0.5, 0.1); }); });
    for (let i = 0; i < 80; i++) { const x = R(0, W), y = R(0, H); s += line(x, y, x + R(10, 26), y + R(-3, 3), 2.6, P(['#6b3220', '#d08d62']), 0.75); }
    return s;
  },
  ore() {
    let s = bg('#6f7471');
    for (let y = 120; y < H + 190; y += 92) for (let x = R(-60, 0); x < W + 80; x += R(115, 165)) {
      const h = R(130, 200), w = R(85, 115), yy = y + R(-18, 18), c = P(['#8b908b', '#7c827f', '#989b92']), tip = [x + R(-10, 10), yy - h], mid = [x + R(-8, 22), yy + 6];
      s += path(poly([tip, [x + w, yy], [x - w, yy]], 4), c, INK, 4) + path(poly([tip, [x + w, yy], mid, [tip[0] + 9, yy - h * 0.5]], 3), '#4c5254', INK, 2.5);
      s += hatch(x + 16, yy - h * 0.45, w * 0.62, h * 0.4, 7, INK, 2.8, 0.7, -0.35);
      if (h > 165) s += path(poly([tip, [x + 28, yy - h * 0.7], [x + 8, yy - h * 0.76], [x - 6, yy - h * 0.66], [x - 27, yy - h * 0.72]], 3), '#e6e2d2', INK, 2.5);
    }
    return s;
  },
  desert() {
    let s = bg('#dcc48a');
    for (let y = 40; y < H; y += R(34, 52)) { let d = `M-10 ${f(y)}`; for (let x = 50; x < 660; x += 75) d += `Q${x - 38} ${f(y + R(-26, 6))} ${x} ${f(y + R(-6, 12))}`; s += path(d, 'none', '#a98a4d', R(2.5, 5)) + path(d, 'none', '#f0dfb0', 3, 'transform="translate(0 6)"'); }
    [[150, 170], [430, 540]].forEach(([x, y]) => { s += path(blob(x, y, 26, 21), '#efe7cf') + `<circle cx="${x - 8}" cy="${y}" r="5" fill="${INK}"/><circle cx="${x + 9}" cy="${y}" r="5" fill="${INK}"/>` + line(x + 40, y + 20, x + 88, y + 8, 7, '#efe7cf') + line(x + 40, y + 8, x + 86, y + 24, 7, '#efe7cf'); });
    for (let i = 0; i < 60; i++) s += `<circle cx="${f(R(0, W))}" cy="${f(R(0, H))}" r="${f(R(1.5, 3.5))}" fill="#96783f"/>`;
    return s;
  },
};

/* ---------- cards, 300 x 420 ---------- */
const FACE = 'Grenze Gotisch Variable';
const card = (paper, edge, title, art) => ({ paper, edge, title, art });
const paperCard = (paper, edge, body, y0 = 18) => svg(300, 420, `
  <rect width="300" height="420" rx="16" fill="${edge}"/>
  <path d="${poly([[13, 13], [287, 13], [287, 407], [13, 407]], 2.5)}" fill="${paper}" stroke="${INK}" stroke-width="3"/>
  ${Array.from({ length: 60 }, () => `<circle cx="${f(R(18, 282))}" cy="${f(R(y0, 402))}" r="${f(R(0.6, 1.8))}" fill="${edge}" opacity=".35"/>`).join('')}${body}`);
// The frame of a resource card: border, paper and name. The picture is a separate file, laid on top.
const frame = c => paperCard(c.paper, c.edge, `<text x="150" y="376" text-anchor="middle" font-family="${FACE}" font-weight="700" font-size="54" fill="${INK}">${c.title}</text>`);
const cut = (w, h, box, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}">${body}</svg>`;
const windowed = fill => path(poly([[25, 25], [275, 25], [275, 207], [25, 207]], 1.2), fill, INK, 4) + path('M25 25L45 45M275 25L255 45M25 207L45 187M275 207L255 187', 'none', INK, 2, 'opacity=".45"');
const ground = (y, c) => path(blob(150, y, 116, 20), c, 'none', 0);
const eye = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="2.5"/><circle cx="${x + 1}" cy="${y + 1}" r="${r * 0.4}" fill="${INK}"/>`;
const resources = {
  wood: () => card('#cdbb8c', '#4a6a36', 'Wood', ground(292, '#8f9b5c') + [[88, 250], [150, 250], [212, 250], [119, 200], [181, 200], [150, 150]].map(([x, y]) => path(blob(x, y, 33, 31, 12, 0.05), '#7a5230', INK, 5) + path(blob(x, y, 25, 23, 11, 0.06), '#d8ab6a', INK, 2.5) + path(blob(x + 2, y, 15, 13), 'none', '#8a5c2e', 2.5) + path(blob(x + 2, y, 6, 5), 'none', '#8a5c2e', 2.5)).join('') + path('M196 60L232 166', 'none', '#6b4524', 11) + path('M196 60L232 166', 'none', INK, 2.5) + path(poly([[176, 62], [212, 44], [226, 72], [190, 92], [170, 92]], 2), '#a9adab', INK, 4)),
  brick: () => card('#d7b996', '#96472c', 'Brick', ground(296, '#9c7750') + [0, 1, 2, 3, 4].map(r => Array.from({ length: 4 - (r > 3 ? 2 : r > 1 ? 1 : 0) }, (_, i, a) => { const n = 4 - (r > 3 ? 2 : r > 1 ? 1 : 0), x = 150 - n * 27 + i * 54 + (r % 2 ? 9 : -5), y = 256 - r * 35; return path(poly([[x, y], [x + 50, y], [x + 50, y + 31], [x, y + 31]], 2.5), P(['#b5532f', '#a34526', '#c4683f', '#8f3b22']), INK, 4) + hatch(x + 28, y + 5, 18, 20, 4, INK, 2, 0.5); }).join('')).join('') + path('M196 100q14-24-4-44q30 14 26 46', '#d9c9a0', INK, 3)),
  sheep: () => card('#d3cf9f', '#7f973f', 'Sheep', ground(294, '#8ea351') + [[108, 250], [140, 262], [186, 262], [208, 248]].map(([x, y]) => path(poly([[x - 6, y - 10], [x + 6, y - 10], [x + 6, y + 36], [x - 6, y + 36]], 1), INK)).join('') + path(blob(158, 208, 88, 62, 13, 0.16), '#f0ead6', INK, 5) + Array.from({ length: 13 }, () => { const x = R(100, 215), y = R(170, 245); return path(`M${f(x)} ${f(y)}q8-12 16 0q-3 9-10 5`, 'none', INK, 2.5); }).join('') + path(blob(82, 170, 31, 37, 10, 0.06), '#3b322b', INK, 4) + path('M56 158l-24-4l18 20zM106 152l24-10l-14 24z', '#3b322b', INK, 3) + eye(72, 162, 9) + eye(95, 165, 6) + path('M68 192q14 8 26-2', 'none', '#e9dfc0', 3) + path('M58 130l6-30l14 16l10-22l10 22l16-12l-2 30z', '#d9a441', INK, 3.5)),
  wheat: () => card('#e2cf98', '#b9852a', 'Wheat', ground(296, '#b9964c') + Array.from({ length: 13 }, (_, i) => { const a = (i - 6) * 0.13, bx = 150 + (i - 6) * 3.5, tx = 150 + Math.sin(a) * 190, ty = 226 - Math.cos(a) * 160; return line(bx, 232, tx, ty, 5, '#9c6c1d') + Array.from({ length: 5 }, (_, k) => { const x = tx - Math.sin(a) * k * 13, y = ty + Math.cos(a) * k * 13; return `<ellipse cx="${f(x - 5)}" cy="${f(y)}" rx="5" ry="9" transform="rotate(${f(a * 57 - 24)} ${f(x - 5)} ${f(y)})" fill="#e0ab3b" stroke="${INK}" stroke-width="2"/><ellipse cx="${f(x + 5)}" cy="${f(y)}" rx="5" ry="9" transform="rotate(${f(a * 57 + 24)} ${f(x + 5)} ${f(y)})" fill="#d1962c" stroke="${INK}" stroke-width="2"/>`; }).join(''); }).join('') + path(poly([[126, 218], [174, 218], [208, 296], [92, 296]], 3), '#d1962c', INK, 4) + hatch(120, 236, 70, 54, 12, '#7a5417', 3.4, 0.9, 0.1) + path('M118 226q32 15 64 0l2 15q-34 14-68 0z', '#a32a22', INK, 3.5)),
  ore: () => card('#c6c0ac', '#5b6264', 'Ore', ground(294, '#8b8a78') + path(poly([[58, 282], [80, 196], [126, 150], [186, 142], [232, 200], [246, 284]], 5), '#7d8482', INK, 5) + path(poly([[186, 142], [232, 200], [246, 284], [176, 284], [160, 210]], 4), '#4c5254', INK, 3.5) + path(poly([[126, 150], [160, 210], [110, 230], [80, 196]], 3), '#a4aaa4', INK, 3) + hatch(186, 200, 50, 76, 8, INK, 3, 0.7, -0.2) + [[118, 252], [200, 232], [142, 186], [96, 216], [168, 262]].map(([x, y]) => path(poly([[x - 11, y], [x, y - 13], [x + 12, y], [x + 1, y + 11]], 2), '#d9a441', INK, 3)).join('') + path('M58 92L142 168', 'none', '#6b4524', 11) + path('M34 118q14-46 62-52l5 15q-34 8-50 44z', '#a9adab', INK, 4)),
};
const dev = (title, note, art) => cut(500, 362, '-42 32 384 278', `<rect x="-42" y="32" width="384" height="278" fill="#c9b98c"/><rect x="-42" y="252" width="384" height="60" fill="#b3a271"/>` + art);
const face = (x, y, r, skin = '#d9a27a') => path(blob(x, y, r, r * 1.08, 11, 0.04), skin, INK, 4) + eye(x - r * 0.35, y - r * 0.08, r * 0.19) + eye(x + r * 0.35, y - r * 0.05, r * 0.15) + path(`M${x} ${y}q${r * 0.3} ${r * 0.35} -${r * 0.08} ${r * 0.36}`, 'none', INK, 3);
const pig = (x, y, k, c = '#d99a86') => path(blob(x, y, 78 * k, 50 * k, 12, 0.05), c, INK, 5) + [-48, -20, 28, 52].map(d => path(poly([[x + d * k - 8, y + 34 * k], [x + d * k + 8, y + 34 * k], [x + d * k + 7, y + 74 * k], [x + d * k - 7, y + 74 * k]], 1.5), c, INK, 4)).join('') + path(blob(x - 78 * k, y - 14 * k, 34 * k, 32 * k), c, INK, 4.5) + path(blob(x - 106 * k, y - 8 * k, 13 * k, 15 * k), '#c47f6c', INK, 3.5) + eye(x - 82 * k, y - 24 * k, 6) + path(`M${x - 66 * k} ${y - 40 * k}l${20 * k} -${18 * k}l${2 * k} ${26 * k}z`, c, INK, 3.5) + path(`M${x + 78 * k} ${y - 10 * k}q22 -6 14 -20q-14 -4 -8 12`, 'none', INK, 4);
const devs = {
  knight: () => dev('Knight', 'He owns the bucket.|The pig is on loan.', ground(300, '#8ea351') + pig(160, 226, 0.95) + path(poly([[130, 128], [186, 128], [196, 200], [122, 200]], 3), '#5d7137', INK, 4.5) + face(158, 104, 27) + path(poly([[124, 62], [192, 62], [186, 104], [130, 104]], 3), '#a9adab', INK, 4.5) + path('M136 84h44', 'none', INK, 6) + path('M126 62q32-34 64 0', 'none', INK, 4) + path('M196 156L262 60', 'none', '#6b4524', 9) + path('M250 40l4 26M266 36l-4 28M282 44l-14 24M252 66q12 10 18 2', 'none', INK, 5)),
  roadBuilding: () => dev('Road Building', 'Two roads, no wages,|one flattened toe.', path(poly([[118, 70], [176, 70], [268, 300], [32, 300]], 3), '#a08a63', INK, 5) + Array.from({ length: 34 }, () => { const t = R(0.05, 0.97), y = 74 + t * 220, w = 26 + t * 88; return path(blob(150 + R(-w, w), y, 7 + t * 14, 5 + t * 8, 8), P(['#8b8f88', '#b2ac96', '#73787a', '#c4b892']), INK, 3); }).join('') + path('M60 96L226 262', 'none', '#6b4524', 12) + path('M240 96L74 262', 'none', '#7a5230', 12) + path(poly([[214, 246], [246, 262], [252, 298], [218, 290], [204, 262]], 2), '#a9adab', INK, 4.5) + path(poly([[86, 246], [54, 262], [48, 298], [82, 290], [96, 262]], 2), '#a9adab', INK, 4.5)),
  yearOfPlenty: () => dev('Year of Plenty', 'Take two resources|before anyone counts.', ground(300, '#b9964c') + path(poly([[84, 176], [216, 176], [204, 298], [96, 298]], 3), '#8a5c2e', INK, 5) + path('M82 206q68 14 136 0M90 266q60 12 120 0', 'none', '#4c5254', 9) + [120, 150, 180].map(x => line(x, 184, x, 292, 3)).join('') + [[108, 158, '#a32a22'], [146, 146, '#d9a441'], [188, 156, '#5d7137'], [126, 126, '#c4683f'], [168, 118, '#a32a22'], [148, 96, '#d9a441']].map(([x, y, c]) => path(blob(x, y, 23, 21), c, INK, 4) + path(`M${x} ${y - 19}q4 -12 12 -12`, 'none', INK, 3.5)).join('') + path('M206 158q38-44 52-22q8 20-40 40z', '#e0b26a', INK, 4)),
  monopoly: () => dev('Monopoly', 'Mine. Also yours.|Especially yours.', ground(300, '#8b8a78') + [[78, 268], [222, 268], [118, 280], [184, 280]].map(([x, y]) => path(blob(x, y, 38, 30), '#c9a867', INK, 4) + path(`M${x - 12} ${y - 24}q12 -16 24 0`, '#a9864c', INK, 3.5)).join('') + pig(166, 186, 0.92, '#e0a693') + path('M66 142l-6-46l18 18l12-26l14 24l20-14l-6 42z', '#d9a441', INK, 4.5) + path(blob(214, 262, 11, 6), '#d9a441', INK, 2.5) + path(blob(92, 252, 11, 6), '#d9a441', INK, 2.5) + path(blob(150, 288, 11, 6), '#d9a441', INK, 2.5)),
  victoryPoint: () => dev('Victory Point', 'The people have spoken.|They chose a turnip.', path(poly([[96, 236], [204, 236], [216, 298], [84, 298]], 3), '#a9a48f', INK, 5) + path(poly([[84, 220], [216, 220], [210, 240], [90, 240]], 2), '#c6c0ac', INK, 4.5) + hatch(170, 246, 36, 44, 6) + path('M150 218q-60-30-50-76q14-34 50-32q38-2 50 32q8 46-50 76z', '#e6ddc6', INK, 5) + path('M102 136q48 24 96 0q-6-26-48-26q-40 0-48 26z', '#8d3a62', INK, 3.5) + path('M148 112q-36-30-28-56q24 10 30 46q2-46 24-52q14 26-18 60z', '#5d7137', INK, 4.5) + eye(134, 158, 8) + eye(166, 160, 6) + path('M134 182q16 12 32-2', 'none', INK, 4) + Array.from({ length: 6 }, (_, i) => `<ellipse cx="${66 - (i % 3) * 5}" cy="${208 - i * 22}" rx="7" ry="14" transform="rotate(${-34 + i * 9} 66 ${208 - i * 22})" fill="#8ea351" stroke="${INK}" stroke-width="2.5"/><ellipse cx="${234 + (i % 3) * 5}" cy="${208 - i * 22}" rx="7" ry="14" transform="rotate(${34 - i * 9} 234 ${208 - i * 22})" fill="#8ea351" stroke="${INK}" stroke-width="2.5"/>`).join('')),
};
const turnip = (x, y, k, c) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 18q-18-8-15-23q4-10 15-10t15 10q3 15-15 23zM-1-15q-10-8-7-16q8 3 9 14q1-13 8-15q3 9-6 17" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/></g>`;
const back = (c1, c2, c3, emblem) => svg(300, 420, `<rect width="300" height="420" rx="16" fill="${c1}"/><path d="${poly([[15, 15], [285, 15], [285, 405], [15, 405]], 2.5)}" fill="${c2}" stroke="${INK}" stroke-width="4"/>${Array.from({ length: 35 }, (_, i) => turnip(48 + (i % 5) * 51, 52 + Math.floor(i / 5) * 53, 0.95, c1)).join('')}<path d="${blob(150, 210, 80, 88, 14, 0.04)}" fill="${c1}" stroke="${INK}" stroke-width="5"/>${emblem(c3)}`);
const fork = c => `<g transform="translate(150 210)" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round"><g transform="rotate(38)"><path d="M0 66V-30M-20-64v22q0 14 20 14t20-14v-22M0-64v34"/></g><g transform="rotate(-38)"><path d="M0 66V-30M-20-64v22q0 14 20 14t20-14v-22M0-64v34"/></g></g>`;
const wheel = c => `<g transform="translate(150 210)" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"><circle r="44"/><circle r="11"/>${Array.from({ length: 8 }, (_, i) => `<path d="M0 14V60" transform="rotate(${i * 45})"/>`).join('')}</g>`;
const sack = c => `<g transform="translate(150 214)" stroke="${c}" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="M-16-30q-46 36-32 74q14 18 48 18t48-18q14-38-32-74zM-22-52l8 22h28l8-22q-22 12-44 0zM-14 12q14 16 28 0"/></g>`;

/* ---------- pieces: inline SVG, painted with var(--c) var(--c-lit) var(--c-dark) ---------- */
const V = { c: 'var(--c,#a32a22)', l: 'var(--c-lit,#c9564a)', d: 'var(--c-dark,#6b1a15)' };
const pieces = {
  settlement: svg(100, 100, path('M14 56L50 72V96L14 80Z', '#d9c49a') + path('M50 72L88 54V78L50 96Z', '#a98f63') + path('M6 58L32 20L70 36L50 76Z', V.c) + path('M32 20L68 8L94 52L50 76L70 36Z', V.d) + path('M32 20L68 8L94 52L50 76', 'none') + path('M16 52l30 14M22 42l32 13M27 32l34 13', 'none', V.l, 3) + path('M24 70l10 4v14l-10-4z', INK) + path('M62 74l10-5v10l-10 5z', '#e3b54e'), 'overflow="visible"'),
  city: svg(156, 136, (() => {
    // two houses, a hall and a tower, huddled behind a wall
    const house = (x, y, k, roof = V.c, side = V.d) => `<g transform="translate(${x} ${y}) scale(${k})">` + path('M14 56L50 72V96L14 80Z', '#d9c49a', INK, 3 / k) + path('M50 72L88 54V78L50 96Z', '#a98f63', INK, 3 / k) + path('M32 20L68 8L94 52L50 76L70 36Z', side, INK, 3 / k) + path('M6 58L32 20L70 36L50 76Z', roof, INK, 3 / k) + path('M16 52l30 14M22 42l32 13M27 32l34 13', 'none', V.l, 3) + path('M24 70l10 4v14l-10-4z', INK) + path('M62 74l10-5v10l-10 5z', '#e3b54e', INK, 2.5) + '</g>';
    return house(4, 30, 0.62)
      + path('M70 46L92 55V112L70 103Z', '#cbb488') + path('M92 55L116 44V102L92 112Z', '#8f774f') + path('M70 74l22 9M92 83l24-11', 'none', INK, 2.5) + path('M75 60l8 3.5v12l-8-3.5zM99 62l9-4v12l-9 4z', '#e3b54e', INK, 2.5) + path('M66 46L70 38L93 47L120 35L121 45L93 58Z', '#b9a274', INK, 3)
      + path('M66 43L90 4L95 50Z', V.c) + path('M90 4L122 37L95 50Z', V.d) + path('M76 38l15-24M84 42l8-22', 'none', V.l, 2.5) + path('M90 4V-18', 'none', INK, 4) + path('M91-17L118-10L91-1Z', V.l)
      + path('M22 84L58 100V128L22 112Z', '#d9c49a') + path('M58 100L88 87V114L58 128Z', '#a98f63') + path('M37 56L66 47L95 82L58 105L74 70Z', V.d) + path('M14 87L37 56L74 70L58 105Z', V.c) + path('M23 82l28 13M30 72l32 12', 'none', V.l, 3) + path('M52 50V34l9-3v15z', '#8b7a60') + path('M33 98l10 5v14l-10-5z', INK) + path('M68 104l9-4v10l-9 4z', '#e3b54e', INK, 2.5)
      + house(86, 58, 0.68)
      + path('M6 108L60 132L150 112V122L60 143L6 118Z', '#a09272') + path('M6 108L60 132V143L6 118Z', '#c3b48f') + path('M20 114v8M34 120v8M48 127v8M80 128v9M104 122v9M128 117v9', 'none', INK, 2);
  })(), 'overflow="visible"'),
  road: svg(160, 34, path('M5 13Q3 6 10 5L150 4Q158 6 156 14L154 26Q152 32 146 31L14 32Q6 30 5 24Z', V.d) + path('M5 11Q4 5 10 4L150 3Q157 5 155 12Q154 19 147 18L14 19Q6 18 5 11Z', V.c) + path('M20 9L70 8M88 12L140 10M30 14L58 14', 'none', V.l, 2.6) + path('M44 4v15M112 3v16', 'none', INK, 2.5), 'preserveAspectRatio="none"'),
  // A Sailor's Tale. The sails carry the colour, so a line of ships reads from afar.
  ship: svg(120, 112, path('M10 74Q34 66 66 67Q94 67 112 61Q104 74 74 81Q34 86 10 74Z', '#3b2613', INK, 3.5) + path('M10 74Q34 86 74 81Q104 74 112 61Q109 88 90 99L36 102Q14 94 10 74Z', '#8a5c33', INK, 4) + path('M74 81Q104 74 112 61Q109 88 90 99L70 101Q77 90 74 81Z', '#5e3c1f', INK, 3) + path('M15 84Q44 95 72 89M23 93Q50 100 70 96', 'none', INK, 2.2) + path('M12 76Q38 88 75 82Q104 75 111 64', 'none', '#c79a62', 2.8)
    + path('M58 78V4h6V78Z', '#6b4524', INK, 2.6) + path('M64 9Q108 12 103 52Q92 62 64 57Q78 34 64 9Z', V.c, INK, 3.8) + path('M86 15Q108 24 103 52Q97 60 84 59Q96 38 86 15Z', V.d, 'none', 0) + path('M64 9Q108 12 103 52Q92 62 64 57', 'none', INK, 3.8) + path('M70 23q15 0 27 7M72 40q14 1 28 5', 'none', V.l, 3)
    + path('M58 13Q26 22 20 54Q38 62 58 56Q48 36 58 13Z', V.d, INK, 3.8) + path('M58 13Q48 36 58 56Q50 59 42 59Q38 36 58 13Z', V.c, 'none', 0) + path('M58 13Q26 22 20 54Q38 62 58 56', 'none', INK, 3.8) + path('M20 54L12 74M103 52L111 62', 'none', INK, 2), 'overflow="visible"'),
  pirate: svg(130, 124, path('M8 82Q36 73 72 74Q104 74 124 66Q115 82 82 90Q38 96 8 82Z', '#120d0b', INK, 3.5) + path('M8 82Q38 96 82 90Q115 82 124 66Q121 98 100 110L40 114Q14 106 8 82Z', '#3a2c26', INK, 4.5) + path('M82 90Q115 82 124 66Q121 98 100 110L78 113Q86 100 82 90Z', '#241a16', INK, 3.5) + path('M14 94Q48 106 80 99M24 105Q54 112 78 107', 'none', INK, 2.4) + path('M10 84Q42 98 83 91Q114 84 123 69', 'none', '#7d5b49', 3) + '<circle cx="36" cy="101" r="4" fill="#0d0908"/><circle cx="56" cy="103" r="4" fill="#0d0908"/>'
    + path('M62 86V-2h7V86Z', '#4c3422', INK, 3) + path('M22 12Q66 22 112 10Q124 40 112 66Q66 78 24 66Q12 40 22 12Z', '#2b2522', INK, 4.5) + path('M88 15Q112 10 112 10Q124 40 112 66Q104 69 92 70Q104 42 88 15Z', '#171312', 'none', 0) + path('M30 66l8-12l6 13M84 71l6-14l8 11', 'none', INK, 3.5)
    + path(blob(66, 38, 17, 16, 11, 0.05), '#e6dcc0', INK, 3) + path('M57 50h18v9h-18z', '#e6dcc0', INK, 3) + path('M63 51v7M69 51v7', 'none', INK, 2.4) + `<circle cx="59.5" cy="38" r="4.6" fill="${INK}"/><circle cx="72.5" cy="38" r="4.6" fill="${INK}"/>` + path('M66 43l-2.4 5h4.8z', INK, INK, 1.5) + path('M69-2L94-9L88-1L96 6L69 6Z', '#171312', INK, 2.6), 'overflow="visible"'),
  // pointing straight at you: the top, and the cut end facing you
  'road-down': svg(40, 180, path('M5 160L5 170Q6 178 14 178H27Q34 178 35 170V160Z', V.d) + path('M12 3H28Q36 4 36 14L37 158Q36 167 28 167H12Q4 167 3 158L4 14Q5 4 12 3Z', V.c) + path('M12 16L11 74M28 20L29 88M12 100L11 150M28 108L28 152', 'none', V.l, 2.8) + path('M4 48H36M4 92H36M4 134H36', 'none', INK, 2.6) + path('M14 173h12', 'none', V.c, 2), 'preserveAspectRatio="none"'),
  robber: svg(90, 130, `<ellipse cx="46" cy="120" rx="36" ry="9" fill="${INK}" opacity=".45"/>` + path('M12 118Q14 70 28 48Q46 34 62 48Q78 70 80 118Q46 130 12 118Z', '#3a3330', INK, 4) + path('M46 44Q60 70 58 122Q80 122 80 116Q78 70 62 48Z', '#241e1c', 'none', 0) + path('M22 48Q20 10 46 6Q72 10 70 48Q46 66 22 48Z', '#4b413c', INK, 4) + path('M31 44Q30 24 46 22Q62 24 61 44Q46 56 31 44Z', '#15100e', INK, 2.5) + '<circle cx="40" cy="38" r="3.6" fill="#e3b54e"/><circle cx="53" cy="38" r="3.6" fill="#e3b54e"/>' + path('M58 78Q86 74 86 96Q84 114 66 112Q52 108 58 78Z', '#c9a867', INK, 4) + path('M60 80q10 4 18-3', 'none', INK, 3.5) + path('M20 84Q8 78 6 92', 'none', INK, 5), 'overflow="visible"'),
};
// shadow and ripples lie on the water, under the piers
const wake = svg(150, 150, `<ellipse cx="78" cy="128" rx="66" ry="13" fill="#0c2428" opacity=".5"/>` + path('M16 126q12-6 22 0M112 132q12-6 24 0', 'none', '#a9cabb', 3), 'overflow="visible"');
// A trader with one sail and a pennant, 150 x 174. The middle of the sail stays empty: the game puts 3:1 or a resource there.
// Back to front: the far side of the hull, what is inside, mast and sail, then the near side of the hull in front of them.
const boat = cut(150, 174, '0 -24 150 174', ''
  + path('M8 90Q38 77 78 77Q118 76 142 70L141 82Q110 92 78 94Q36 98 8 90Z', '#4a3018', INK, 4)
  + path('M18 90Q46 82 78 82Q112 81 134 77Q116 90 80 94Q42 97 18 90Z', '#2a1a0d', 'none', 0) + path('M30 91Q56 86 80 85.6Q106 85 122 82', 'none', '#6b4726', 2.4)
  + path(blob(105, 78, 9, 10, 10, 0.04), '#c9a867', INK, 3) + path('M100 70q5-6 10 0', 'none', INK, 2.4) + path('M27 82l12-5l12 4v11l-12 3l-12-3z', '#a9814c', INK, 2.8) + path('M27 82l12 4l12-5M39 86v9', 'none', INK, 2.2)
  // the mast stands on the floor of the boat
  + `<ellipse cx="73" cy="92" rx="9" ry="3.4" fill="#120a05"/>` + path('M69.5 92V-15H76.5V92Z', '#6b4524', INK, 3) + path('M71.5 88V-12', 'none', '#a77a45', 1.8)
  + path('M76-16L101-9.5L92-4L100 2L76 0Z', '#a32a22', INK, 3)
  // the sail is seen a little from the side: tall on the left, lower on the right
  + path('M20 9Q72 11 126 23.5V29Q72 19 20 16Z', '#7a5230', INK, 3)
  + path('M26 15Q74 16.5 120 28Q127 46 117 65Q76 78 28 74Q14 45 26 15Z', '#f1e5c3', INK, 3.8)
  + path('M101 23Q111 25.5 120 28Q127 46 117 65Q107 68.5 97 70.8Q112 46 101 23Z', '#d3c191', 'none', 0) + path('M26 15Q14 45 28 74Q34 74.6 41 74.8Q27 45 36 15.4Z', '#fffaea', 'none', 0)
  + path('M26 15Q74 16.5 120 28Q127 46 117 65Q76 78 28 74Q14 45 26 15Z', 'none', INK, 3.8)
  + path('M28 74L17 90M117 65L133 78', 'none', INK, 2.2)
  // the near side
  + path('M8 90Q42 104 92 99Q132 92 142 70Q139 110 114 124L42 127Q14 117 8 90Z', '#8a5c33', INK, 4.2)
  + path('M92 99Q132 92 142 70Q139 110 114 124L88 125.5Q96 111 92 99Z', '#5e3c1f', INK, 3)
  + path('M12 103Q48 116 90 110M19 115Q50 124 88 119M97 108Q124 101 138 88M96 118Q118 113 131 104', 'none', INK, 2.2)
  + path('M10 92Q44 106 92 101Q130 93 141 74', 'none', '#c79a62', 3.4));

/* ---------- peasants, 120 x 120 ---------- */
const hats = [
  c => path('M22 48Q24 12 60 12Q96 12 98 48Q60 34 22 48Z', c, INK, 4),
  c => path('M8 50Q60 28 112 50Q100 58 60 52Q20 58 8 50ZM32 44Q36 12 60 14Q84 12 88 44Q60 34 32 44Z', c, INK, 4),
  c => path('M24 50Q20 20 58 16Q104 2 108 30Q96 28 94 50Q60 36 24 50Z', c, INK, 4) + `<circle cx="108" cy="32" r="8" fill="#efe7cf" stroke="${INK}" stroke-width="3"/>`,
  c => path('M20 74Q16 14 60 12Q104 14 100 74L90 60Q88 36 60 36Q32 36 30 60Z', c, INK, 4),
  c => path('M30 46L34 14L88 14L92 46Q60 36 30 46Z', c, INK, 4) + path('M32 34q28-8 58 0', 'none', INK, 3),
  c => path('M22 50Q14 16 44 20Q58 2 76 18Q106 14 98 50Q60 32 22 50Z', c, INK, 4),
];
const hexes = { red: '#a32a22', blue: '#2f5b86', orange: '#d56a1e', green: '#4d7a3a', white: '#ded5bf', purple: '#6b4590' };
const peasant = (c, i) => svg(120, 120, `<path d="M16 120Q20 92 60 92T104 120Z" fill="${c}" stroke="${INK}" stroke-width="4"/>` + path(blob(60, 66, 34, 36, 12, 0.03), P(['#e0ac84', '#c98d64', '#b0754c', '#8a5a3a']), INK, 4) + eye(47, 62, [8, 6, 9, 6, 7, 5][i]) + eye(74, 64, [6, 9, 5, 7, 5, 9][i]) + path('M60 64q14 12-2 15', 'none', INK, 3.5) + path(['M44 88q16 8 30-2', 'M46 90q14-8 28 0', 'M46 86h28', 'M44 86q16 14 32 0z', 'M48 90q8-6 24-4', 'M46 86q14 10 28 0'][i], i === 3 ? '#4a1512' : 'none', INK, 3.5) + (i === 1 || i === 4 ? path('M36 76q24 6 48 0q2 28-24 30q-26-2-24-30M46 88q14 6 28 0', '#6b4524', INK, 3, 'fill-rule="evenodd"') : '') + (i === 5 ? `<circle cx="42" cy="82" r="3.5" fill="#6b2d1d"/>` : '') + hats[i](c));

/* ---------- dice, tokens, surfaces ---------- */
const spots = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
const die = n => svg(100, 100, `<rect width="100" height="100" rx="13" fill="#cdbb93"/><rect x="4" y="4" width="92" height="92" rx="11" fill="#eadfc0"/>${Array.from({ length: 9 }, () => line(R(8, 90), R(8, 90), R(8, 90), R(8, 90), 1, '#a8926a', 0.35)).join('')}${spots[n].map(([x, y]) => path(blob(x, y, n === 1 ? 14 : 9.5, n === 1 ? 14 : 9.5, 9, 0.08), n === 1 ? '#a32a22' : INK, 'none', 0)).join('')}`);
const token = svg(120, 120, path(blob(60, 60, 55, 55, 20, 0.012), '#e8d8ac', INK, 4) + path(blob(60, 60, 46, 46, 18, 0.015), 'none', '#a8894f', 2.5) + Array.from({ length: 16 }, () => line(R(24, 90), R(20, 100), R(24, 96), R(20, 100), 1, '#b59a63', 0.35)).join(''));
const planks = (w, h, n, tones, sw = 4, vertical = false) => { const L = vertical ? w : h, M = vertical ? h : w; let s = ''; for (let i = 0; i < n; i++) { const a = (i / n) * L, b = L / n, r = (x, y, ww, hh, c) => vertical ? `<rect x="${f(y)}" y="${f(x)}" width="${f(hh)}" height="${f(ww)}" fill="${c}"/>` : `<rect x="${f(x)}" y="${f(y)}" width="${f(ww)}" height="${f(hh)}" fill="${c}"/>`; s += r(0, a, M, b, P(tones)); for (let k = 0; k < 14; k++) { const y = a + R(3, b - 3), x = R(-50, M), l = R(60, M * 0.6); s += vertical ? line(y, x, y + R(-3, 3), x + l, R(1, 2.4), P(['#1d1712', '#d8b27a']), R(0.1, 0.32)) : line(x, y, x + l, y + R(-3, 3), R(1, 2.4), P(['#1d1712', '#d8b27a']), R(0.1, 0.32)); } if (rnd() < 0.8) { const x = R(40, M - 40), y = a + b / 2; const [cx, cy] = vertical ? [y, x] : [x, y]; s += path(blob(cx, cy, b * 0.12, b * 0.09), 'none', INK, 2, 'opacity=".4"') + path(blob(cx, cy, b * 0.05, b * 0.04), INK, 'none', 0, 'opacity=".4"'); } s += vertical ? line(a, 0, a, M, sw, INK, 0.8) : line(0, a, M, a, sw, INK, 0.8); } return s; };
const sea = svg(900, 700, `<rect width="900" height="700" fill="#27595e"/>` + Array.from({ length: 16 }, () => path(blob(R(0, 900), R(0, 700), R(90, 200), R(30, 70)), P(['#2e676b', '#224f55', '#326f70']), 'none', 0, 'opacity=".6"')).join('') + Array.from({ length: 230 }, () => { const x = R(0, 900), y = R(0, 700), w = R(16, 34); return path(`M${f(x)} ${f(y)}q${f(w / 4)} -8 ${f(w / 2)} 0t${f(w / 2)} 0`, 'none', P(['#79a8a0', '#163c42', '#4f8784']), R(1.8, 3), 'opacity=".6"'); }).join(''));
const paper = svg(500, 500, `<rect width="500" height="500" fill="#dbc893"/>` + Array.from({ length: 26 }, () => path(blob(R(0, 500), R(0, 500), R(40, 120), R(30, 90)), P(['#e2d1a0', '#d0bb84', '#cfb87e']), 'none', 0, 'opacity=".5"')).join('') + Array.from({ length: 260 }, () => line(R(0, 500), R(0, 500), 0, 0, 0)).join('').replace(/<path[^>]*>/g, () => { const x = R(0, 500), y = R(0, 500); return line(x, y, x + R(-12, 12), y + R(-12, 12), 1.2, P(['#a98c52', '#f0e3ba']), 0.4); }));

/* ---------- write everything ---------- */
const raster = {}, vector = {};
for (const t in terrain) { seed = 11 + t.length * 97; raster[`tiles/${t}`] = svg(W, H, terrain[t]()); if (t !== 'desert' && t !== 'fog') raster[`tiles/${t}-2`] = svg(W, H, terrain[t]()); }
for (const r in resources) { const c = resources[r](); raster[`cards/${r}`] = r === 'wheat' ? cut(528, 497, '-4 40 308 290', c.art) : cut(528, 620, '18 16 264 310', c.art); raster[`cards/frame-${r}`] = frame(c); }
for (const d in devs) raster[`cards/dev-${d}`] = devs[d]();
raster['cards/back-resource'] = back('#5b4327', '#8a6a3f', '#e0c88f', sack);
raster['cards/back-fortune'] = back('#1f3a4a', '#35607a', '#ecd79a', wheel);
raster['cards/fortune'] = svg(300, 420, `<rect width="300" height="420" rx="16" fill="#1f3a4a"/>` + path(poly([[13, 13], [287, 13], [287, 407], [13, 407]], 2), '#dfd9b4') + Array.from({ length: 60 }, () => `<circle cx="${f(R(18, 282))}" cy="${f(R(222, 402))}" r="${f(R(0.6, 1.8))}" fill="#1f3a4a" opacity=".25"/>`).join('') + path(poly([[25, 25], [275, 25], [275, 207], [25, 207]], 1.2), '#b9c2a6', INK, 4) + path('M25 25L45 45M275 25L255 45M25 207L45 187M275 207L255 187', 'none', INK, 2, 'opacity=".45"'));
raster['cards/dev'] = paperCard('#d9c9a0', '#6d1f1b', windowed('#c9b98c'), 222);
raster['cards/back-dev'] = back('#4d1512', '#8a2a22', '#e0b55a', fork);
raster['board/table'] = svg(1600, 1000, planks(1600, 1000, 7, ['#3b2a1c', '#35261a', '#40301f', '#2f2117'], 7));
raster['board/sea'] = sea;
raster['board/frame'] = svg(500, 500, planks(500, 500, 6, ['#6f4d2c', '#7a5632', '#664627'], 4));
raster['ui/raft'] = svg(600, 400, planks(600, 400, 6, ['#8a6840', '#7d5d38', '#94724a', '#836239'], 5));
raster['ui/paper'] = paper;
raster['ui/tray'] = svg(400, 300, planks(400, 300, 5, ['#54251f', '#5d2a22', '#4b211b'], 3, true));
/* ---------- the expansion: knights, the fleet, and its die ---------- */
// A peasant in a bucket. Rank 2 has a plume, a breastplate and an actual sword. Rank 3 has a cape, and everything is gold.
const knight = (rank, pro = rank > 1, top = rank > 2) => svg(80, 116, `
  ${top ? path('M20 54Q2 80 4 108Q24 100 38 106Q54 100 72 106Q74 76 54 54Z', 'var(--c,#a32a22)', INK, 3.5) + path('M12 78Q10 92 10 104M64 78Q66 90 66 102', 'none', 'var(--c-dark,#6b1a15)', 3) : ''}
  ${pro ? path('M62 20L70 82', 'none', INK, 9) + path('M62 20L70 82', 'none', '#c9cdc9', 4.5) + path('M56 74L78 70', 'none', INK, 9) + path('M56 74L78 70', 'none', '#d9a441', 4)
    : path('M68 14V106', 'none', INK, 8) + path('M68 14V106', 'none', '#8a5c33', 3.6) + path('M58 6V20Q58 27 68 27Q78 27 78 20V6M68 4V27', 'none', INK, 7) + path('M58 6V20Q58 27 68 27Q78 27 78 20V6M68 4V27', 'none', '#9aa09c', 3)}
  ${path('M26 92V108H18M46 92V108H54', 'none', INK, 9)}${path('M26 92V107H19M46 92V107H53', 'none', '#6b4a2b', 4)}
  ${path('M18 58Q36 46 56 58L60 94Q38 102 14 94Z', 'var(--c,#a32a22)', INK, 3.5)}${path('M38 52L56 58L60 94Q50 98 40 98Z', 'var(--c-dark,#6b1a15)', 'none', 0, 'opacity=".6"')}
  ${top ? path('M17 60Q24 51 33 55L30 65Q22 63 18 68ZM57 60Q50 51 41 55L44 65Q52 63 56 68Z', '#e2b64f', INK, 3) + path('M15 82Q38 89 59 82', 'none', INK, 7) + path('M15 82Q38 89 59 82', 'none', '#e2b64f', 3.2)
    : pro ? path('M22 58Q37 50 52 58L50 78Q37 86 24 78Z', '#aab0ad', INK, 3) + path('M37 54V82', 'none', INK, 2) : path('M15 80Q38 87 59 80', 'none', INK, 5) + path('M15 80Q38 87 59 80', 'none', '#6b4a2b', 2)}
  ${path('M54 60Q66 64 66 74', 'none', INK, 11)}${path('M54 60Q66 64 66 74', 'none', 'var(--c,#a32a22)', 5.5)}
  ${path('M20 18L54 18L51 50Q37 57 23 50Z', top ? '#e2b64f' : '#8d9491', INK, 3.5)}${path('M40 18L54 18L51 50Q46 53 40 54Z', top ? '#a87a24' : '#676e6b', 'none', 0)}
  ${path('M26 34L48 34', 'none', INK, 6)}<circle cx="32" cy="34" r="2.2" fill="#fff6dc"/><circle cx="42" cy="34" r="2.2" fill="#fff6dc"/>${path('M18 18H56', 'none', INK, 7)}${path('M19 18H55', 'none', top ? '#ffe9a8' : '#b9c0bc', 2.6)}
  ${top ? path('M20 16L16 -3L28 7L37 -8L46 7L58 -3L54 16Z', 'var(--c-lit,#c9564a)', INK, 3) : pro ? path('M36 16Q30 -2 50 0Q46 6 54 8Q44 10 42 16Z', 'var(--c-lit,#c9564a)', INK, 3) : path('M20 20Q36 -2 54 20', 'none', INK, 2.6)}
  ${path(pro ? 'M2 58L32 58Q34 86 17 98Q0 86 2 58Z' : 'M17 58A17 19 0 1 1 16.9 58Z', pro ? 'var(--c-lit,#c9564a)' : '#a9814c', INK, 3.5)}${pro ? path('M17 62V93M5 72H29', 'none', top ? '#ffd873' : '#fff6dc', top ? 6 : 4) : path('M17 60V95M2 76H32', 'none', INK, 2) + '<circle cx="17" cy="77" r="5" fill="#8d9491" stroke="#1d1712" stroke-width="2.5"/>'}`, 'overflow="visible"');
vector['pieces/knight'] = knight(1); vector['pieces/knight2'] = knight(2); vector['pieces/knight3'] = knight(3);
// The King's flagship, seen from the side.
const royal = `${path('M14 62H88Q86 80 72 86H30Q16 82 14 62Z', '#5e3c1f', INK, 4)}${path('M17 70Q50 76 86 70', 'none', '#d9a441', 3)}${path('M14 62L10 50H26L28 62M88 62L92 52H78L76 62', '#7a5230', INK, 3.5)}
  ${path('M50 62V8', 'none', INK, 6)}${path('M27 20Q50 28 74 20Q80 38 76 54Q50 60 26 54Q22 38 27 20Z', '#efe3c2', INK, 3.5)}${path('M38 44L36 30L44 37L50 27L56 37L64 30L62 44Z', '#d9a441', INK, 2.6)}${path('M50 8L70 4L64 11L70 17L50 16Z', '#a32a22', INK, 2.6)}`;
vector['raid/ship'] = svg(100, 92, royal, 'overflow="visible"');
const seaDie = body => svg(100, 100, `<rect width="100" height="100" rx="13" fill="#1f4a50"/><rect x="4" y="4" width="92" height="92" rx="11" fill="#3b777a"/>${body}`);
vector['dice/ship'] = seaDie(`<g transform="translate(9 8) scale(.82)">${royal}</g>${path('M10 84Q20 77 30 84T50 84T70 84T90 84', 'none', '#d6e6dc', 4)}`);
vector['dice/calm'] = seaDie(path('M16 36Q26 28 36 36T56 36M44 54Q54 46 64 54T84 54M16 72Q26 64 36 72T56 72', 'none', '#8fbcb4', 4.5));
Object.entries(pieces).forEach(([k, v]) => { vector[`pieces/${k}`] = v; });
vector['ports/boat'] = boat; vector['ports/wake'] = wake; vector['board/token'] = token;
Object.entries(hexes).forEach(([k, c], i) => { vector[`players/${k}`] = peasant(c, i); });
for (let n = 1; n <= 6; n++) vector[`dice/${n}`] = die(n);

const only = process.argv.slice(2), want = k => !only.length || only.includes(k);
const save = (key, ext, data) => { if (!want(key)) return; const p = join(OUT, `${key}.${ext}`); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
for (const k in vector) save(k, 'svg', vector[k]);
const font = (name, file) => `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${readFileSync(join(ROOT, 'fonts', file)).toString('base64')});font-weight:100 900}`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), page = await browser.newPage();
for (const k in raster) {
  if (!want(k)) continue;
  const [, w, h] = raster[k].match(/width="(\d+)" height="(\d+)"/);
  await page.setViewportSize({ width: +w, height: +h });
  await page.setContent(`<style>${font(FACE, 'grenze-gotisch-latin-wght-normal.woff2')}${font('IM Fell English', 'im-fell-english-latin-400-normal.woff2')}body{margin:0;background:transparent}svg{display:block}</style>${raster[k]}`);
  await page.evaluate(() => document.fonts.ready);
  save(k, 'webp', await sharp(await page.screenshot({ omitBackground: true })).webp({ quality: 82 }).toBuffer());
}
await browser.close();
console.log(`${Object.keys(raster).length + Object.keys(vector).length} placeholders drawn.`);
