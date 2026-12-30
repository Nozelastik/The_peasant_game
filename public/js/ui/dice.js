// Two real cubes that tumble into the tray and stop on the numbers the rules rolled.
import { h, reduced, sleep } from './dom.js';
import { url } from './assets.js';
const SHOW = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };   // turn that brings each face forward

// fleet: add the third die of the expansion, with a ship on every odd side.
export function createDice(fleet) {
  const make = (art = n => n) => {
    const cube = h('div.die-cube', [1, 2, 3, 4, 5, 6].map(n => h('i.face.f' + n, { style: { backgroundImage: `url("${url('dice/' + art(n))}")` } })));
    const hop = h('div.die-hop', h('div.die-tilt', cube)), shadow = h('div.die-shadow');
    return { el: h('div.die', shadow, hop), cube, hop, shadow };
  };
  const dice = [make(), make()]; if (fleet) dice.push(make(n => (n % 2 ? 'ship' : 'calm')));
  const third = ship => 1 + 2 * Math.floor(Math.random() * 3) + (ship ? 0 : 1);
  const el = h('div.dice' + (fleet ? '.three' : ''), { role: 'img', 'aria-label': 'Dice' }, dice.map(d => d.el));
  const pose = n => `rotateX(${SHOW[n][0]}deg) rotateY(${SHOW[n][1]}deg)`;
  const show = (d, ship) => { d.slice(0, dice.length).forEach((n, i) => { dice[i].cube.style.transform = pose(n); }); el.setAttribute('aria-label', `Dice show ${d[0]} and ${d[1]}${fleet ? (ship ? ', and a ship' : ', and a calm sea') : ''}`); };
  const set = (d, ship) => show([...d, third(ship)], ship);
  set([1, 1]);
  async function roll(two, ship) {
    const d = [...two, third(ship)];
    if (reduced()) { show(d, ship); return; }
    const ms = 1050;
    dice.forEach(({ el: die, cube, hop, shadow }, i) => {
      const [x, y] = SHOW[d[i]], t = { duration: ms + i * 110, fill: 'backwards' }, side = i ? 1 : -1;
      die.animate([{ transform: `translate(${190 - i * 40}px,${-40 + i * 26}px)` }, { transform: `translate(${-26 * side - 14}px,${side * 9}px)`, offset: 0.62 }, { transform: `translate(${5 * side}px,0)`, offset: 0.85 }, { transform: 'none' }], { ...t, easing: 'cubic-bezier(.2,.65,.4,1)' });
      hop.animate([{ transform: 'translateY(-120px)', easing: 'ease-in' }, { transform: 'translateY(0)', offset: 0.26, easing: 'ease-out' }, { transform: 'translateY(-58px)', offset: 0.44, easing: 'ease-in' }, { transform: 'translateY(0)', offset: 0.62, easing: 'ease-out' }, { transform: 'translateY(-19px)', offset: 0.74, easing: 'ease-in' }, { transform: 'translateY(0)', offset: 0.86 }, { transform: 'none' }], t);
      shadow.animate([{ opacity: 0.1, transform: 'scale(.5)' }, { opacity: 0.5, transform: 'none', offset: 0.26 }, { opacity: 0.2, transform: 'scale(.7)', offset: 0.44 }, { opacity: 0.5, transform: 'none', offset: 0.62 }, { opacity: 0.5 }], t);
      cube.animate([{ transform: `rotateX(${x - 760 - i * 90}deg) rotateY(${y + 610}deg) rotateZ(${side * 70}deg)` }, { transform: `rotateX(${x + 14}deg) rotateY(${y - 12}deg) rotateZ(${side * -8}deg)`, offset: 0.84, easing: 'ease-out' }, { transform: `${pose(d[i])} rotateZ(0deg)` }], { ...t, easing: 'cubic-bezier(.25,.6,.45,1)' });
    });
    show(d, ship);
    await sleep(ms + 130 + (fleet ? 110 : 0));
  }
  return { el, set, roll };
}
