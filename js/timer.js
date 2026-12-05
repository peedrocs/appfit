// Som, tela sempre ligada e o timer de descanso entre séries.
import { fmtClock } from './ui.js';

// ---------- Som ----------
// No iOS o áudio só funciona depois de um toque do usuário; unlockAudio() é chamado nesses toques.
let ctx = null;
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.02);
  } catch (e) { /* sem áudio */ }
}

export function beep({ freq = 880, dur = 0.18, count = 1, gap = 0.1, vol = 0.5 } = {}) {
  if (navigator.vibrate) navigator.vibrate(count > 1 ? [200, 100, 200] : 150);
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  let t = ctx.currentTime + 0.01;
  for (let i = 0; i < count; i++) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
    t += dur + gap;
  }
}

// ---------- Manter a tela ligada (Wake Lock) ----------
let lock = null, wantAwake = false;
async function acquire() {
  try {
    if (wantAwake && !lock && 'wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    }
  } catch (e) { /* não suportado */ }
}
export function setAwake(on) {
  wantAwake = on;
  if (on) acquire();
  else if (lock) { lock.release().catch(() => {}); lock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') acquire();
});

// ---------- Timer de descanso ----------
// Guardamos o horário de término (não uma contagem), então o tempo continua certo
// mesmo se a tela for bloqueada ou o app for para segundo plano.
const KEY = 'appfit.rest';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const write = (r) => localStorage.setItem(KEY, JSON.stringify(r));

export const rest = {
  start(sec) {
    if (!sec || sec <= 0) return;
    write({ endsAt: Date.now() + sec * 1000, total: sec, fired: false });
    tick();
  },
  adjust(delta) {
    const r = read();
    if (!r) return;
    r.endsAt = Math.max(Date.now() + 1000, r.endsAt + delta * 1000);
    r.total = Math.max(1, r.total + delta);
    r.fired = false;
    write(r);
    tick();
  },
  stop() {
    localStorage.removeItem(KEY);
    tick();
  },
};

function tick() {
  const bar = document.getElementById('restbar');
  if (!bar) return;
  const r = read();
  if (!r) {
    bar.hidden = true;
    document.body.classList.remove('has-rest');
    return;
  }
  const left = (r.endsAt - Date.now()) / 1000;
  bar.hidden = false;
  document.body.classList.add('has-rest');
  const done = left <= 0;
  bar.classList.toggle('done', done);
  bar.querySelector('.rest-label').textContent = done ? 'Bora! Próxima série' : 'Descanso';
  bar.querySelector('.rest-time').textContent = done ? '0:00' : fmtClock(Math.ceil(left));
  bar.querySelector('.rest-fill').style.width = `${Math.min(100, (1 - left / r.total) * 100)}%`;
  if (done && !r.fired) {
    r.fired = true;
    write(r);
    beep({ freq: 1046, count: 3, dur: 0.2 });
  }
  if (left < -6) rest.stop();
}

export function initRestBar() {
  const bar = document.getElementById('restbar');
  bar.addEventListener('click', (e) => {
    const act = e.target.closest('[data-rest]')?.dataset.rest;
    if (!act) return;
    if (act === 'skip') rest.stop();
    else rest.adjust(parseInt(act, 10));
  });
  setInterval(tick, 250);
  tick();
}
