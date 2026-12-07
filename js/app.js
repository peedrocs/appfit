// Ponto de entrada: roteamento entre telas, banner de sessão ativa e service worker.
import { db, seedIfNeeded } from './db.js';
import { h } from './ui.js';
import { initRestBar, unlockAudio } from './timer.js';
import * as routines from './gym/routines.js';
import * as gymSession from './gym/session.js';
import * as plans from './run/plans.js';
import * as runSession from './run/session.js';
import * as history from './history.js';
import * as settings from './settings.js';

const routes = [
  [/^#\/gym$/, routines.list],
  [/^#\/gym\/routine\/([\w-]+)$/, routines.edit],
  [/^#\/gym\/session$/, gymSession.view],
  [/^#\/run$/, plans.list],
  [/^#\/run\/plan\/([\w-]+)$/, plans.edit],
  [/^#\/run\/start\/([\w-]+)$/, runSession.start],
  [/^#\/run\/session$/, runSession.view],
  [/^#\/run\/finish$/, runSession.finish],
  [/^#\/history(?:\/(\w+))?$/, history.view],
  [/^#\/settings$/, settings.view],
];

let cleanup = null;
let token = 0;

async function route() {
  const hash = location.hash || '#/gym';
  const my = ++token;
  if (cleanup) { cleanup(); cleanup = null; }
  const match = routes.find(([re]) => re.test(hash));
  if (!match) { location.replace('#/gym'); return; }
  const container = h('div');
  let result;
  try {
    result = await match[1](container, ...hash.match(match[0]).slice(1));
  } catch (err) {
    console.error(err);
    container.replaceChildren(h('div', { class: 'empty' }, h('p', {}, 'Ops, algo deu errado.'), h('p', { class: 'small' }, String(err))));
  }
  if (my !== token) { if (typeof result === 'function') result(); return; }
  if (typeof result === 'function') cleanup = result;
  document.getElementById('view').replaceChildren(container);
  window.scrollTo(0, 0);

  const top = hash.split('/')[1];
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === top));
  updateBanner(hash);
}

async function updateBanner(hash) {
  const banner = document.getElementById('banner');
  const [w, r] = await Promise.all([db.get('state', 'activeWorkout'), db.get('state', 'activeRun')]);
  let link = null;
  if (w && hash !== '#/gym/session') {
    link = h('a', { href: '#/gym/session' }, '🏋️', h('span', { class: 'spacer' }, `Treino em andamento: ${w.routineName}`), '›');
  } else if (r && !hash.startsWith('#/run/session') && !hash.startsWith('#/run/finish')) {
    link = h('a', { href: r.endElapsed != null ? '#/run/finish' : '#/run/session' }, '🏃', h('span', { class: 'spacer' }, `Corrida em andamento: ${r.planName}`), '›');
  }
  banner.replaceChildren(...(link ? [link] : []));
}

async function init() {
  initRestBar();
  document.addEventListener('touchend', unlockAudio, { once: true });
  document.addEventListener('click', unlockAudio, { once: true });
  await seedIfNeeded();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  window.addEventListener('hashchange', route);
  window.addEventListener('appfit:refresh', route);
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Se já havia uma versão instalada, recarrega quando a nova assumir (os dados ficam no IndexedDB).
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      // No iPhone o app costuma voltar da memória sem recarregar: procura atualização ao voltar para a tela.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
}

init();
