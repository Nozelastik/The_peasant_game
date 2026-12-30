// Music and sound effects.
// Music files live in public/audio. A sound effect plays public/assets/sfx/<name>.mp3
// if you add one, and otherwise a small synthesised noise.
import { has, url } from './assets.js';
import { store } from './dom.js';

const MUSIC = {
  intro: { src: 'audio/intro-music.mp3', volume: 0.55 },
  mob: { src: 'audio/angry-mob.mp3', volume: 0.35 },
  game: { src: 'audio/Game-music.mp3', volume: 0.32 },
};
let on = store.get('tpg.sound') !== false, ctx = null, ducked = false;
const tracks = {}, wanted = new Set();

export const soundOn = () => on;
export function setSound(v) {
  on = v; store.set('tpg.sound', v);
  for (const k of wanted) v ? start(k) : tracks[k]?.pause();
  document.dispatchEvent(new Event('soundchange'));
}
const level = k => MUSIC[k].volume * (ducked ? 0.16 : 1);
function start(k) {
  const a = (tracks[k] ??= Object.assign(new Audio(), { src: MUSIC[k].src, loop: true, preload: 'none' }));
  fade(a, level(k));
  a.play().catch(() => {      // the browser wants a click first: try again on the next one
    document.addEventListener('pointerdown', () => { if (on && wanted.has(k)) a.play().catch(() => {}); }, { once: true });
  });
}
function fade(a, to, then) {
  clearInterval(a.fader);
  a.fader = setInterval(() => { const d = to - a.volume; if (Math.abs(d) <= 0.03) { a.volume = to; clearInterval(a.fader); then?.(); } else a.volume = Math.max(0, Math.min(1, a.volume + Math.sign(d) * 0.03)); }, 40);
}
// music('intro', 'mob') plays exactly those tracks and fades out any other.
export function music(...names) {
  for (const k of [...wanted]) if (!names.includes(k)) { wanted.delete(k); const a = tracks[k]; if (a) fade(a, 0, () => { a.pause(); a.currentTime = 0; }); }
  for (const k of names) { if (wanted.has(k) && tracks[k] && !tracks[k].paused) continue; wanted.add(k); if (on) { if (tracks[k]) tracks[k].volume = 0; start(k); } }
}
export function stopNow(k) { wanted.delete(k); const a = tracks[k]; if (a) { clearInterval(a.fader); a.pause(); a.currentTime = 0; } }
export function duck(v) { ducked = v; for (const k of wanted) if (tracks[k] && on) fade(tracks[k], level(k)); }

/* ---------- effects ---------- */
const ac = () => { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
function noise(t, dur, freq, q, vol) {
  const c = ac(), b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + t);
}
function tone(t, dur, from, to, type, vol) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(), at = c.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination); o.start(at); o.stop(at + dur + 0.02);
}
const SYNTH = {
  dice() { [0, 0.09, 0.2, 0.38, 0.43, 0.62, 0.74, 0.9].forEach((t, i) => { noise(t, 0.05, 1500 + Math.random() * 1400, 3, 0.8 - i * 0.07); tone(t, 0.05, 260, 130, 'triangle', 0.16 - i * 0.015); }); },
  draw() { noise(0, 0.22, 2400, 0.7, 0.32); noise(0.3, 0.08, 1100, 1.5, 0.45); },
  build() { [0, 0.16].forEach(t => { noise(t, 0.06, 900, 2, 1); tone(t, 0.1, 190, 85, 'square', 0.1); }); },
  coin() { [0, 0.08].forEach(t => { tone(t, 0.3, 1900, 1850, 'sine', 0.08); tone(t, 0.22, 2850, 2800, 'sine', 0.05); }); },
  robber() { tone(0, 0.7, 130, 52, 'sawtooth', 0.13); noise(0.05, 0.5, 260, 1, 0.45); },
  steal() { noise(0, 0.16, 1700, 1, 0.4); tone(0.12, 0.2, 520, 260, 'triangle', 0.13); },
  turn() { tone(0, 1.1, 392, 390, 'sine', 0.14); tone(0, 0.8, 1040, 1036, 'sine', 0.045); },
  offer() { tone(0, 0.14, 440, 440, 'triangle', 0.12); tone(0.15, 0.2, 587, 587, 'triangle', 0.12); },
  ship() { tone(0, 0.9, 660, 656, 'sine', 0.1); tone(0, 0.5, 1330, 1322, 'sine', 0.035); },
  horn() { tone(0, 0.75, 147, 147, 'sawtooth', 0.07); tone(0.02, 0.75, 220, 220, 'triangle', 0.09); tone(0.7, 1.2, 196, 196, 'sawtooth', 0.07); tone(0.72, 1.2, 294, 294, 'triangle', 0.09); },
  award() { [392, 494, 587].forEach((f, i) => tone(i * 0.11, 0.3, f, f, 'triangle', 0.13)); },
  bad() { tone(0, 0.2, 150, 110, 'square', 0.06); },
  victory() { [392, 392, 392, 523, 466, 523, 659, 784].forEach((f, i) => { tone([0, 0.14, 0.28, 0.42, 0.72, 0.88, 1.04, 1.3][i], i === 7 ? 1.1 : 0.26, f, f, 'sawtooth', 0.07); }); },
};
export function sfx(name) {
  if (!on) return;
  if (has('sfx/' + name)) { const a = new Audio(url('sfx/' + name)); a.volume = 0.8; a.play().catch(() => {}); return; }
  try { SYNTH[name]?.(); } catch { /* no audio device */ }
}

/* ---------- narration ---------- */
// Plays the recorded proclamation. show(i) is called as each line begins, end() once at the end.
// Without the file, or with the sound off, the lines keep the same timing in silence.
export function proclaim(times, show, end) {
  const clip = has('narration/proclamation') ? new Audio(url('narration/proclamation')) : null, began = performance.now();
  let line = -1, live = false, over = false;
  const mute = () => { if (clip) clip.muted = !on; };
  const stop = () => { if (over) return; over = true; clearInterval(timer); clip?.pause(); document.removeEventListener('soundchange', mute); };
  mute(); document.addEventListener('soundchange', mute);
  clip?.play().then(() => { live = true; }).catch(() => {});
  const timer = setInterval(() => {
    const now = live ? clip.currentTime : (performance.now() - began) / 1000;
    while (line + 2 < times.length && now >= times[line + 1]) show(++line);
    if (live ? clip.ended : now >= times.at(-1)) { stop(); end(); }
  }, 60);
  return stop;
}
