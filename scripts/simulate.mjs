// How long do games last, and does everyone get a fair go? Greedy bots, no player trading.
// node scripts/simulate.mjs [games]
import { playOut, R } from '../tests/helpers.mjs';
const N = Number(process.argv[2] || 200), pct = (a, b) => Math.round((100 * a) / Math.max(1, b));
for (const mode of ['peasant', 'knight']) for (let n = 2; n <= 4; n++) {
  const wins = Array(n).fill(0), rounds = [], colour = {}, first = []; let stuck = 0, sat = {};
  for (let i = 0; i < N; i++) {
    let start = null;
    const s = playOut(n, i * 7919 + n, mode, { maxTurns: 100 * n, onStep: g => { if (start === null && g.turnNo === 1) start = g.turn; } });
    s.players.forEach(p => { sat[p.colour] = (sat[p.colour] || 0) + 1; });
    if (s.phase !== 'over') { stuck++; continue; }
    wins[(s.winner - (start ?? 0) + n) % n]++; rounds.push(s.turnNo / n);
    colour[s.players[s.winner].colour] = (colour[s.players[s.winner].colour] || 0) + 1;
  }
  rounds.sort((a, b) => a - b);
  console.log(mode, `${n}p: median ${Math.round(rounds[rounds.length >> 1])} rounds, unfinished ${pct(stuck, N)}%, wins by turn order ${wins.map(w => pct(w, rounds.length)).join('/')}%`,
    mode === 'peasant' ? 'win rate by colour ' + Object.keys(sat).map(c => `${c} ${pct(colour[c] || 0, sat[c])}%`).join(', ') : '');
}
