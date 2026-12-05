// Corrida: tela de início (ar livre / esteira + velocidades), timer guiado e resumo com pace.
import { db, uid } from '../db.js';
import { h, go, pageHead, empty, field, seg, toast, fmtClock, fmtNum, fmtPace, fmtDate, parseNum, fill, add } from '../ui.js';
import { beep, unlockAudio, setAwake } from '../timer.js';
import {
  expandPhases, totalSec, labelsOf, describe, phaseKind, defaultSpeed,
  elapsedSec, locate, estimateKm,
} from './model.js';

const KEY = 'activeRun';

function kmhInput(value, onInput) {
  return h('input', { type: 'text', inputmode: 'decimal', value: value != null ? String(value).replace('.', ',') : '',
    onInput: (e) => onInput(parseNum(e.target.value)) });
}

// ---------- Tela de início ----------
export async function start(view, planId) {
  const plan = await db.get('runPlans', planId);
  if (!plan) { go('#/run'); return; }
  const phases = expandPhases(plan);
  const labels = labelsOf(phases);
  const runs = (await db.all('runs')).filter((r) => r.planId === planId).sort((a, b) => b.startedAt - a.startedAt);
  const lastTm = runs.find((r) => r.mode === 'treadmill' && r.treadmill);
  const lastAny = runs[0];

  let mode = lastAny?.mode || 'outdoor';
  const speeds = {};
  for (const l of labels) speeds[l] = lastTm?.treadmill?.speeds?.[l] ?? defaultSpeed(l);
  let incline = lastTm?.treadmill?.inclinePct ?? null;

  function draw() {
    const estimate = h('div', { class: 'muted small', style: 'margin-top:4px' });
    const updEstimate = () => {
      const km = estimateKm({ phases, speeds, skips: [], skipAccum: 0 }, totalSec(phases));
      estimate.textContent = `Distância estimada: ${fmtNum(km, 2)} km`;
    };

    const treadmill = mode === 'treadmill' ? h('div', { class: 'card' },
      h('h3', { style: 'margin-bottom:12px' }, 'Velocidade na esteira (km/h)'),
      labels.map((l) => h('div', { class: 'speed-row' },
        h('div', { class: 'lbl' },
          h('b', {}, h('span', { class: `dot ${phaseKind(l)}` }), l),
          lastTm?.treadmill?.speeds?.[l] != null
            ? h('span', { class: 'muted small' }, `Última vez: ${fmtNum(lastTm.treadmill.speeds[l])} km/h`)
            : h('span', { class: 'muted small' }, 'Primeira vez nesta planilha')),
        kmhInput(speeds[l], (v) => { speeds[l] = v; updEstimate(); }))),
      h('div', { class: 'speed-row' },
        h('div', { class: 'lbl' }, h('b', {}, 'Inclinação (%)'),
          lastTm?.treadmill?.inclinePct != null ? h('span', { class: 'muted small' }, `Última vez: ${fmtNum(lastTm.treadmill.inclinePct)}%`) : h('span', { class: 'muted small' }, 'Opcional')),
        kmhInput(incline, (v) => { incline = v; })),
      estimate) : null;

    fill(view,
      pageHead(plan.name, { back: '#/run' }),
      h('p', { class: 'muted' }, `${describe(plan)} · ${fmtClock(totalSec(phases))}`),
      lastAny ? h('p', { class: 'muted small' },
        `Última vez: ${fmtDate(lastAny.startedAt)} · ${lastAny.mode === 'treadmill' ? 'esteira' : 'ar livre'}`
        + (lastAny.distanceKm ? ` · ${fmtNum(lastAny.distanceKm, 2)} km · ${fmtPace(lastAny.paceSecPerKm)}` : '')) : null,
      h('h2', {}, 'Onde você vai correr?'),
      seg([['outdoor', '🌳 Ar livre'], ['treadmill', '🏃 Esteira']], mode, (m) => { mode = m; draw(); }),
      treadmill,
      h('button', { class: 'btn primary block big', type: 'button', style: 'margin-top:10px', onClick: begin }, '▶ Começar'),
      h('p', { class: 'muted small center' }, 'A tela fica ligada durante a corrida. Aumente o volume para ouvir os bipes de troca.'));
    if (treadmill) updEstimate();
  }

  async function begin() {
    unlockAudio();
    const existing = await db.get('state', KEY);
    if (existing && !confirm(`Já existe uma corrida em andamento (${existing.planName}). Descartar e começar outra?`)) {
      go(existing.endElapsed != null ? '#/run/finish' : '#/run/session');
      return;
    }
    const cleanSpeeds = {};
    for (const l of labels) cleanSpeeds[l] = speeds[l] ?? 0;
    await db.put('state', {
      id: KEY, planId, planName: plan.name, mode, phases,
      speeds: mode === 'treadmill' ? cleanSpeeds : null,
      incline: mode === 'treadmill' ? incline : null,
      startedAt: Date.now(), pausedAccum: 0, pausedAt: null, skips: [], skipAccum: 0,
    });
    beep({ freq: 880, count: 1 });
    go('#/run/session');
  }

  draw();
}

// ---------- Timer guiado ----------
export async function view(container) {
  const run = await db.get('state', KEY);
  if (!run) {
    container.append(empty('🏃', 'Nenhuma corrida em andamento.', h('a', { class: 'btn primary', href: '#/run' }, 'Ver planilhas')));
    return;
  }
  if (run.endElapsed != null) { go('#/run/finish'); return; }
  const save = () => db.put('state', run);
  const total = totalSec(run.phases);
  const rounds = Math.max(0, ...run.phases.map((p) => p.round));

  const card = h('div', { class: 'phase-card' });
  const nameEl = h('div', { class: 'phase-name' });
  const timeEl = h('div', { class: 'phase-time' });
  const roundEl = h('div', { class: 'phase-round' });
  const nextEl = h('div', { class: 'next' });
  const speedVal = h('div', { class: 'speed' });
  const speedBox = run.speeds ? h('div', { class: 'speed-box' },
    h('button', { class: 'round-btn', type: 'button', onClick: () => adjSpeed(-0.5) }, '−'),
    speedVal,
    h('button', { class: 'round-btn', type: 'button', onClick: () => adjSpeed(0.5) }, '+')) : null;
  add(card, nameEl, timeEl, roundEl, speedBox, nextEl);

  const bar = h('div');
  const elapsedEl = h('b'), remainEl = h('b'), kmEl = h('b');
  const pauseBtn = h('button', { class: 'btn big', type: 'button', style: 'flex:2', onClick: togglePause });

  speedVal.addEventListener('click', () => {
    const label = currentLabel();
    if (!label) return;
    const v = parseNum(prompt(`Velocidade para "${label}" (km/h):`, String(run.speeds[label] ?? '').replace('.', ',')));
    if (v != null && v >= 0) { run.speeds[label] = v; save(); tick(); }
  });

  container.append(
    h('div', { class: 'row' }, h('h1', { class: 'spacer', style: 'margin:4px 0 12px' }, run.planName),
      h('span', { class: 'badge' }, run.mode === 'treadmill' ? '🏃 Esteira' : '🌳 Ar livre')),
    card,
    h('div', { class: 'progress' }, bar),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, elapsedEl, h('span', {}, 'tempo')),
      h('div', { class: 'stat' }, remainEl, h('span', {}, 'restante')),
      h('div', { class: 'stat' }, kmEl, h('span', {}, run.speeds ? 'km (estim.)' : 'fases'))),
    h('div', { class: 'row' },
      pauseBtn,
      h('button', { class: 'btn big', type: 'button', style: 'flex:1', onClick: skip }, 'Pular ⏭')),
    h('button', { class: 'btn danger block', type: 'button', style: 'margin-top:12px', onClick: endNow }, 'Encerrar corrida'));

  let lastIdx = null, lastCount = null;

  function currentLabel() {
    const loc = locate(run.phases, elapsedSec(run) + (run.skipAccum || 0));
    return run.phases[loc.i]?.label;
  }

  function adjSpeed(d) {
    const label = currentLabel();
    if (!label) return;
    run.speeds[label] = Math.max(0, Math.round(((run.speeds[label] || 0) + d) * 10) / 10);
    save(); tick();
  }

  function togglePause() {
    unlockAudio();
    if (run.pausedAt) { run.pausedAccum += Date.now() - run.pausedAt; run.pausedAt = null; }
    else run.pausedAt = Date.now();
    save(); tick();
  }

  function skip() {
    const t = elapsedSec(run) + (run.skipAccum || 0);
    const loc = locate(run.phases, t);
    if (loc.i >= run.phases.length) return;
    run.skips = [...(run.skips || []), [t, t + loc.left]];
    run.skipAccum = (run.skipAccum || 0) + loc.left;
    save(); tick();
  }

  async function endNow() {
    if (!confirm('Encerrar a corrida agora e ir para o resumo?')) return;
    await finishRun();
  }

  async function finishRun() {
    if (!run.pausedAt) run.pausedAt = Date.now();
    run.endElapsed = elapsedSec(run, run.pausedAt);
    await save();
    go('#/run/finish');
  }

  function tick() {
    const el = elapsedSec(run);
    const t = el + (run.skipAccum || 0);
    const loc = locate(run.phases, t);
    if (loc.i >= run.phases.length) {
      clearInterval(iv);
      beep({ freq: 1318, count: 3, dur: 0.25 });
      finishRun();
      return;
    }
    const p = run.phases[loc.i];
    const kind = phaseKind(p.label);

    if (lastIdx !== null && loc.i !== lastIdx) {
      beep({ freq: kind === 'run' ? 1046 : 660, count: 2, dur: 0.22 });
      card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
    }
    const count = Math.ceil(loc.left);
    if (!run.pausedAt && lastIdx === loc.i && count !== lastCount && count <= 3 && count >= 1) {
      beep({ freq: 520, dur: 0.1, vol: 0.35 });
    }
    lastIdx = loc.i; lastCount = count;

    card.className = `phase-card ${kind}` + (card.classList.contains('flash') ? ' flash' : '');
    nameEl.textContent = run.pausedAt ? `${p.label} · pausado` : p.label;
    timeEl.textContent = fmtClock(Math.ceil(loc.left));
    roundEl.textContent = p.round ? `Rodada ${p.round} de ${rounds}` : '';
    if (speedBox) {
      const v = run.speeds[p.label];
      speedVal.replaceChildren(fmtNum(v ?? 0), ' ', h('small', {}, 'km/h'));
    }
    const nx = run.phases[loc.i + 1];
    nextEl.textContent = nx ? `A seguir: ${nx.label} ${fmtClock(nx.sec)}${run.speeds && run.speeds[nx.label] != null ? ` · ${fmtNum(run.speeds[nx.label])} km/h` : ''}` : 'Última fase!';
    bar.style.width = `${Math.min(100, (t / total) * 100)}%`;
    elapsedEl.textContent = fmtClock(el);
    remainEl.textContent = fmtClock(total - t);
    kmEl.textContent = run.speeds ? fmtNum(estimateKm(run, el), 2) : `${loc.i + 1}/${run.phases.length}`;
    pauseBtn.textContent = run.pausedAt ? '▶ Retomar' : '⏸ Pausar';
    pauseBtn.className = run.pausedAt ? 'btn big primary' : 'btn big';
  }

  setAwake(true);
  const iv = setInterval(tick, 200);
  tick();
  return () => { clearInterval(iv); setAwake(false); };
}

// ---------- Resumo final ----------
export async function finish(container) {
  const run = await db.get('state', KEY);
  if (!run) { go('#/run'); return; }
  const dur = run.endElapsed ?? elapsedSec(run);
  const isTm = run.mode === 'treadmill';
  const estimate = isTm ? estimateKm(run, dur) : null;
  let km = estimate ? Math.round(estimate * 100) / 100 : null;
  let notes = '';
  const completed = locate(run.phases, dur + (run.skipAccum || 0)).i >= run.phases.length;

  const paceEl = h('b'), speedEl = h('b');
  const update = () => {
    paceEl.textContent = km ? fmtClock(dur / km) : '—';
    speedEl.textContent = km ? fmtNum(km / (dur / 3600), 1) : '—';
  };

  add(container,
    pageHead(completed ? '🎉 Corrida concluída!' : 'Resumo da corrida'),
    h('p', { class: 'muted' }, `${run.planName} · ${isTm ? '🏃 Esteira' : '🌳 Ar livre'} · ${fmtDate(run.startedAt, true)}`),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', {}, fmtClock(dur)), h('span', {}, 'tempo total')),
      h('div', { class: 'stat hl' }, paceEl, h('span', {}, 'pace /km')),
      h('div', { class: 'stat' }, speedEl, h('span', {}, 'km/h médio'))),
    field(isTm ? 'Distância (km) — estimada pelas velocidades; corrija com o painel da esteira' : 'Distância percorrida (km)',
      h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Ex.: 3,2', value: km != null ? String(km).replace('.', ',') : '',
        onInput: (e) => { km = parseNum(e.target.value); update(); } })),
    isTm ? h('div', { class: 'card' },
      h('h3', { style: 'margin-bottom:12px' }, 'Velocidades usadas (ficam salvas para a próxima vez)'),
      Object.keys(run.speeds).map((l) => h('div', { class: 'speed-row' },
        h('div', { class: 'lbl' }, h('b', {}, h('span', { class: `dot ${phaseKind(l)}` }), l)),
        kmhInput(run.speeds[l], (v) => { run.speeds[l] = v ?? 0; }))),
      h('div', { class: 'speed-row' },
        h('div', { class: 'lbl' }, h('b', {}, 'Inclinação (%)')),
        kmhInput(run.incline, (v) => { run.incline = v; }))) : null,
    field('Observações', h('textarea', { placeholder: 'Como foi? Cansaço, clima, dores…', onInput: (e) => { notes = e.target.value; } })),
    h('button', { class: 'btn primary block big', type: 'button', onClick: save }, 'Salvar corrida'),
    !completed ? h('button', { class: 'btn block', type: 'button', style: 'margin-top:12px', onClick: resume }, '↩ Continuar correndo') : null,
    h('button', { class: 'btn danger block', type: 'button', style: 'margin-top:12px', onClick: discard }, 'Descartar'));
  update();

  async function save() {
    if (!km && !confirm('Salvar sem distância? (o pace não será calculado)')) return;
    const durationSec = Math.round(dur);
    await db.put('runs', {
      id: uid(), planId: run.planId, planName: run.planName, mode: run.mode,
      startedAt: run.startedAt, durationSec,
      distanceKm: km || null,
      paceSecPerKm: km ? durationSec / km : null,
      avgSpeedKmh: km ? km / (durationSec / 3600) : null,
      notes: notes.trim(),
      treadmill: isTm ? { speeds: run.speeds, inclinePct: run.incline ?? null } : null,
    });
    await db.del('state', KEY);
    toast('Corrida salva');
    go('#/history/runs');
  }

  async function resume() {
    delete run.endElapsed;
    if (run.pausedAt) { run.pausedAccum += Date.now() - run.pausedAt; run.pausedAt = null; }
    await db.put('state', run);
    go('#/run/session');
  }

  async function discard() {
    if (!confirm('Descartar esta corrida? Nada será salvo.')) return;
    await db.del('state', KEY);
    go('#/run');
  }
}
