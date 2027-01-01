// Tiny DOM helpers, popups and notices.
export const $ = (q, r = document) => r.querySelector(q);

// h('button.primary', { onclick }, 'Text', child, …)
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null) continue;
    if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v);
  }
  el.append(...kids.flat(3).filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
// Like replaceChildren, but skips null, false and undefined.
export const fill = (el, ...kids) => el.replaceChildren(...kids.flat(3).filter(x => x !== null && x !== undefined && x !== false));
// How much the panels are enlarged on a big screen, see main.js.
export const uiScale = () => +document.documentElement.style.getPropertyValue('--ui') || 1;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// Resolves once the browser has drawn what was just changed, so that an animation does not start in the middle of that work.
export const drawn = () => new Promise(r => { const late = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(late); setTimeout(r); }); });
export const store = {        // localStorage may be blocked; the game must not care
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* same */ } },
};

/* ---------- popups ---------- */
let open = null;
// popup({ title, body, actions: [{ label, primary, onclick, disabled }], locked, kind, key })
// It lies in the browser's top layer, but not by showModal(): that switches off the whole page behind it, and Chrome then repaints
// the entire board, twice, just when the popup should be moving. A veil keeps the mouse away from the page instead, and `keep`
// does the same for the keyboard.
const raise = el => { document.body.append(el); if (el.showPopover) { el.popover = 'manual'; el.showPopover(); } else el.show?.(); };
export function popup({ title, body, actions = [], locked = false, kind = '', key = null, onclose }) {
  closePopup();
  const veil = h('div.veil', { onclick: () => { if (!locked) closePopup(dlg); } });
  const dlg = h('dialog.popup' + (kind ? '.' + kind : ''), { 'aria-modal': 'true' },
    h('div.sheet',
      title && h('h2', title),
      h('div.popup-body', body),
      actions.length ? h('div.popup-actions', actions.map(a => h('button' + (a.primary ? '.primary' : '.plain'), { type: 'button', disabled: !!a.disabled, onclick: () => { if (a.onclick?.() !== false) closePopup(dlg); } }, a.label))) : null));
  const back = document.activeElement;
  raise(veil); raise(dlg);
  reachable(dlg)[0]?.focus({ preventScroll: true });
  open = { dlg, veil, key, locked, back, onclose };
  return dlg;
}
export function closePopup(only) {
  if (!open || (only && open.dlg !== only)) return;
  const o = open; open = null;
  o.dlg.remove(); o.veil.remove(); if (o.back?.isConnected) o.back.focus({ preventScroll: true }); o.onclose?.();
  queueMicrotask(() => document.dispatchEvent(new Event('popupclosed')));      // the table checks whether an answer is still owed
}
const reachable = dlg => [...dlg.querySelectorAll('button, input, select, textarea, a[href]')].filter(x => !x.disabled && x.getClientRects().length);
// While a popup is open the keyboard stays in it: Escape closes it if it may be closed, Tab goes round its buttons.
function keep(e) {
  if (!open || (e.key !== 'Escape' && e.key !== 'Tab' && open.dlg.contains(document.activeElement))) return;
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); if (!open.locked) closePopup(); return; }
  if (e.key !== 'Tab') { if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); return; }
  const all = reachable(open.dlg), at = all.indexOf(document.activeElement);
  if (!all.length) return e.preventDefault();
  if (at < 0 || (e.shiftKey ? at === 0 : at === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
}
addEventListener('keydown', keep, true);
export const popupKey = () => open?.key ?? null;
export const popupOpen = () => !!open;

/* ---------- notices ---------- */
export function toast(...content) {
  let opts = {};
  if (content.at(-1)?.toast) opts = content.pop();
  const box = $('#toasts');
  while (box.children.length > 3) box.firstChild.remove();
  const el = h('div.toast' + (opts.bad ? '.bad' : ''), content);
  box.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, opts.ms || 3400);
}
export const complain = msg => toast(msg, { toast: 1, bad: true });
