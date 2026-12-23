// How long do games last, and does everyone get a fair go? Greedy bots, no player trading.
// node scripts/simulate.mjs [games]
import { playOut, R } from '../tests/helpers.mjs';
const N = Number(process.argv[2] || 200);
for (const mode of ['peasant', 'knight']) for (let n = 2; n <= 4; n++) {
  const wins = Array(n).fill(0), rounds = []; let stuck = 0, boxed = 0;
  for (let i = 0; i < N; i++) {
    const s = playOut(n, i * 7919 + n, mode, { maxTurns: 100 * n });
    if (s.phase !== 'over') { stuck++; continue; }
    wins[s.winner]++; rounds.push(s.turnNo / n);
    boxed += s.players.filter((p, k) => p.left.settlement + p.left.city === 7).length / n;
  }
  rounds.sort((a, b) => a - b);
  console.log(mode, `${n}p`, `median ${Math.round(rounds[rounds.length >> 1])} rounds`, `p90 ${Math.round(rounds[Math.floor(rounds.length * 0.9)])}`, `unfinished@100 rounds ${(100 * stuck / N).toFixed(0)}%`, `never expanded ${(100 * boxed / Math.max(1, rounds.length)).toFixed(0)}% of players`, `wins by seat ${wins.map(w => Math.round(100 * w / Math.max(1, rounds.length))).join('/')}%`);
}
