// Utilidades de interface e formatação.

// Cria elementos: h('div', {class:'x', onClick: fn}, 'texto', outroElemento)
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

const clean = (kids) => kids.flat(Infinity).filter((c) => c != null && c !== false);
// Como replaceChildren/append, mas aceitando arrays e ignorando null/false.
export const fill = (el, ...kids) => el.replaceChildren(...clean(kids));
export const add = (el, ...kids) => el.append(...clean(kids));

export const go = (hash) => { location.hash = hash; };
export const refresh = () => window.dispatchEvent(new Event('appfit:refresh'));

export function pageHead(title, { back, right } = {}) {
  return h('div', {},
    back ? h('button', { class: 'back', type: 'button', onClick: () => go(back) }, '‹ Voltar') : null,
    h('div', { class: 'page-head' }, h('h1', {}, title), right || null));
}

export function empty(emoji, text, extra) {
  return h('div', { class: 'empty' }, h('span', { class: 'big-emoji' }, emoji), h('p', {}, text), extra || null);
}

export function field(label, input) {
  return h('label', { class: 'field' }, h('span', {}, label), input);
}

export function seg(options, current, onChange) {
  return h('div', { class: 'seg' }, options.map(([value, label]) =>
    h('button', { type: 'button', class: value === current ? 'on' : '', onClick: () => onChange(value) }, label)));
}

export function toast(msg) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2300);
}

// ---------- Formatação ----------
const pad = (n) => String(n).padStart(2, '0');

export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  return hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${mm}:${pad(ss)}`;
}

// "2:30" → 150 s; "2" → 120 s (número sozinho = minutos)
export function parseClock(str) {
  str = String(str || '').trim().replace(',', '.');
  if (!str) return 0;
  if (str.includes(':')) {
    const parts = str.split(':').map((p) => parseFloat(p) || 0);
    return parts.reduce((acc, p) => acc * 60 + p, 0);
  }
  return Math.round((parseFloat(str) || 0) * 60);
}

export function parseNum(v) {
  const n = parseFloat(String(v ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function fmtNum(n, digits = 1) {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { maximumFractionDigits: digits });
}

export const fmtPace = (secPerKm) => (secPerKm ? `${fmtClock(secPerKm)} /km` : '—');

export function fmtDate(ts, withTime = false) {
  const d = new Date(ts);
  const opts = { weekday: 'short', day: '2-digit', month: 'short' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleString('pt-BR', opts);
}

export const fmtShortDate = (ts) => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
