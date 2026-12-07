// Histórico de treinos e corridas + gráficos de progresso.
import { db } from './db.js';
import { h, go, pageHead, empty, seg, refresh, fmtClock, fmtNum, fmtPace, fmtDate } from './ui.js';
import { lineChart, sparkline } from './chart.js';
import { phaseKind } from './run/model.js';
import { healthButton } from './health.js';

export async function view(container, tab = 'gym') {
  container.append(
    pageHead('Histórico'),
    seg([['gym', 'Treinos'], ['runs', 'Corridas'], ['progress', 'Progresso']], tab, (t) => go(t === 'gym' ? '#/history' : `#/history/${t}`)));
  if (tab === 'runs') await runsList(container);
  else if (tab === 'progress') await progress(container);
  else await workoutsList(container);
}

async function workoutsList(container) {
  const list = (await db.all('workouts')).sort((a, b) => b.startedAt - a.startedAt);
  if (!list.length) { container.append(empty('📋', 'Os treinos finalizados aparecem aqui.')); return; }
  for (const w of list) {
    const sets = w.entries.reduce((a, e) => a + e.sets.length, 0);
    container.append(h('details', { class: 'card hist-item' },
      h('summary', {},
        h('div', { class: 'hist-top' },
          h('div', { class: 'info' }, h('h3', {}, w.routineName || 'Treino'), h('div', { class: 'sub' }, fmtDate(w.startedAt, true))),
          h('span', { class: 'badge' }, '🏋️')),
        h('div', { class: 'kv' },
          h('div', {}, h('b', {}, fmtClock((w.endedAt - w.startedAt) / 1000)), 'duração'),
          h('div', {}, h('b', {}, `${fmtNum(w.volume, 0)} kg`), 'volume'),
          h('div', {}, h('b', {}, sets), 'séries'))),
      h('ul', { class: 'detail-list' }, w.entries.map((e) => h('li', {},
        h('b', {}, e.name),
        e.sets.map((s) => `${fmtNum(s.weight)} kg × ${s.reps}`).join('  ·  ')))),
      h('div', { class: 'row wrap' },
        healthButton('workouts', w),
        h('button', { class: 'btn danger small', type: 'button', style: 'margin-top:10px', onClick: async () => {
          if (!confirm('Excluir este treino do histórico?')) return;
          await db.del('workouts', w.id); refresh();
        } }, 'Excluir'))));
  }
}

async function runsList(container) {
  const list = (await db.all('runs')).sort((a, b) => b.startedAt - a.startedAt);
  if (!list.length) { container.append(empty('🏃', 'As corridas salvas aparecem aqui.')); return; }
  for (const r of list) {
    const tm = r.treadmill;
    container.append(h('details', { class: 'card hist-item' },
      h('summary', {},
        h('div', { class: 'hist-top' },
          h('div', { class: 'info' }, h('h3', {}, r.planName || 'Corrida'), h('div', { class: 'sub' }, fmtDate(r.startedAt, true))),
          h('span', { class: 'badge' }, r.mode === 'treadmill' ? '🏃 Esteira' : '🌳 Ar livre')),
        h('div', { class: 'kv' },
          h('div', {}, h('b', {}, r.distanceKm ? `${fmtNum(r.distanceKm, 2)} km` : '—'), 'distância'),
          h('div', {}, h('b', {}, fmtClock(r.durationSec)), 'tempo'),
          h('div', {}, h('b', {}, fmtPace(r.paceSecPerKm)), 'pace'))),
      h('ul', { class: 'detail-list' },
        r.avgSpeedKmh ? h('li', {}, h('b', {}, 'Velocidade média'), `${fmtNum(r.avgSpeedKmh)} km/h`) : null,
        tm ? h('li', {}, h('b', {}, 'Esteira'),
          Object.entries(tm.speeds || {}).map(([l, v]) => `${l}: ${fmtNum(v)} km/h`).join('  ·  ')
          + (tm.inclinePct != null ? `  ·  Inclinação ${fmtNum(tm.inclinePct)}%` : '')) : null,
        r.notes ? h('li', {}, h('b', {}, 'Observações'), r.notes) : null),
      h('div', { class: 'row wrap' },
        healthButton('runs', r),
        h('button', { class: 'btn danger small', type: 'button', style: 'margin-top:10px', onClick: async () => {
          if (!confirm('Excluir esta corrida do histórico?')) return;
          await db.del('runs', r.id); refresh();
        } }, 'Excluir'))));
  }
}

async function progress(container) {
  const [workouts, runs] = await Promise.all([db.all('workouts'), db.all('runs')]);

  // ---------- Musculação ----------
  // Para cada exercício, guarda por treino: carga máxima, volume (kg × reps) e 1RM estimado (Epley).
  const byEx = {};
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const e of w.entries) {
      if (!e.sets.length) continue;
      (byEx[e.exerciseId] ||= { name: e.name, rows: [] }).rows.push({
        x: w.startedAt,
        max: Math.max(...e.sets.map((s) => s.weight)),
        volume: e.sets.reduce((a, s) => a + s.weight * s.reps, 0),
        orm: Math.max(...e.sets.map((s) => s.weight * (1 + s.reps / 30))),
      });
    }
  }
  const exIds = Object.keys(byEx).sort((a, b) => byEx[a].name.localeCompare(byEx[b].name, 'pt-BR'));
  const pct = (first, last) => (first > 0 ? ((last - first) / first) * 100 : null);
  const pctEl = (p) => p == null ? h('span', { class: 'muted' }, '—')
    : h('b', { style: `color:${p > 0 ? 'var(--green)' : p < 0 ? 'var(--red)' : 'var(--muted)'}` }, `${p > 0 ? '+' : ''}${fmtNum(p, 0)}%`);

  // 1) Volume total de cada treino ao longo do tempo (visão geral)
  const volPts = workouts.filter((w) => w.volume > 0).map((w) => ({ x: w.startedAt, y: w.volume }));
  const volSorted = [...volPts].sort((a, b) => a.x - b.x);
  container.append(h('div', { class: 'card' },
    h('h3', { style: 'margin-bottom:4px' }, '📈 Volume total por treino (kg)'),
    h('p', { class: 'muted small' }, 'Soma de carga × repetições de todas as séries.',
      volSorted.length > 1 ? [' Do primeiro ao último: ', pctEl(pct(volSorted[0].y, volSorted[volSorted.length - 1].y))] : null),
    lineChart(volPts, { yFmt: (v) => fmtNum(v, 0) })));

  // 2) Gráfico detalhado de um exercício, com escolha da métrica
  const METRICS = { max: ['Carga máx.', 'kg'], orm: ['1RM estimado', 'kg'], volume: ['Volume', 'kg'] };
  let metric = 'max';
  let current = exIds[0];
  const chartBox = h('div');
  const segBox = h('div');
  const drawEx = () => {
    segBox.replaceChildren(seg(Object.entries(METRICS).map(([k, [l]]) => [k, l]), metric, (m) => { metric = m; drawEx(); }));
    const d = byEx[current];
    if (!d) { chartBox.replaceChildren(h('p', { class: 'muted small' }, 'Finalize alguns treinos para ver a evolução.')); return; }
    const pts = d.rows.map((r) => ({ x: r.x, y: r[metric] }));
    const best = Math.max(...pts.map((p) => p.y));
    chartBox.replaceChildren(
      h('p', { class: 'muted small' },
        `Recorde: ${fmtNum(best, metric === 'max' ? 1 : 0)} kg · ${pts.length} ${pts.length === 1 ? 'treino' : 'treinos'}`,
        pts.length > 1 ? [' · evolução ', pctEl(pct(pts[0].y, pts[pts.length - 1].y))] : null),
      lineChart(pts, { yFmt: (v) => fmtNum(v, 0) }),
      metric === 'orm' ? h('p', { class: 'muted small' }, '1RM estimado = carga que você levantaria 1 vez, calculada pela fórmula de Epley.') : null);
  };
  const sel = h('select', { style: 'margin-bottom:10px' }, exIds.map((id) => h('option', { value: id }, byEx[id].name)));
  sel.addEventListener('change', () => { current = sel.value; drawEx(); });

  container.append(h('div', { class: 'card' },
    h('h3', { style: 'margin-bottom:10px' }, '🏋️ Evolução por exercício'),
    exIds.length ? [sel, segBox] : null,
    chartBox));
  drawEx();

  // 3) Resumo: todos os exercícios com mini-gráfico e % de evolução da carga
  if (exIds.length) {
    container.append(h('div', { class: 'card' },
      h('h3', { style: 'margin-bottom:4px' }, '📊 Progresso de todos os exercícios'),
      h('p', { class: 'muted small' }, 'Carga máxima: primeiro treino → último treino. Toque para ver o gráfico.'),
      h('ul', { class: 'detail-list' }, exIds.map((id) => {
        const rows = byEx[id].rows;
        const first = rows[0].max, last = rows[rows.length - 1].max;
        return h('li', { class: 'prog-row', onClick: () => { current = id; sel.value = id; drawEx(); sel.scrollIntoView({ behavior: 'smooth', block: 'center' }); } },
          h('div', { class: 'prog-name' }, h('b', {}, byEx[id].name),
            h('span', { class: 'muted small' }, `${fmtNum(first)} → ${fmtNum(last)} kg · ${rows.length} ${rows.length === 1 ? 'treino' : 'treinos'}`)),
          sparkline(rows.map((r) => r.max)),
          h('div', { class: 'prog-pct' }, rows.length > 1 ? pctEl(pct(first, last)) : h('span', { class: 'muted small' }, 'novo')));
      }))));
  }

  // Corrida: pace ao longo do tempo (menor = melhor, por isso o eixo é invertido)
  const pacePts = runs.filter((r) => r.paceSecPerKm).map((r) => ({ x: r.startedAt, y: r.paceSecPerKm }));
  container.append(h('div', { class: 'card' },
    h('h3', { style: 'margin-bottom:4px' }, '🏃 Pace (min/km)'),
    h('p', { class: 'muted small' }, 'Mais alto no gráfico = mais rápido.'),
    lineChart(pacePts, { yFmt: (v) => fmtClock(v), invert: true })));

  // Esteira: velocidade de corrida (maior velocidade entre as fases de corrida)
  const tmPts = runs.filter((r) => r.treadmill?.speeds).map((r) => {
    const entries = Object.entries(r.treadmill.speeds);
    const runSpeeds = entries.filter(([l]) => phaseKind(l) === 'run').map(([, v]) => v);
    const vals = runSpeeds.length ? runSpeeds : entries.map(([, v]) => v);
    return { x: r.startedAt, y: Math.max(0, ...vals) };
  }).filter((p) => p.y > 0);
  container.append(h('div', { class: 'card' },
    h('h3', { style: 'margin-bottom:10px' }, '🏃 Velocidade de corrida na esteira (km/h)'),
    lineChart(tmPts, { yFmt: (v) => fmtNum(v, 1) })));

  // Totais
  const km = runs.reduce((a, r) => a + (r.distanceKm || 0), 0);
  container.append(h('div', { class: 'stats' },
    h('div', { class: 'stat' }, h('b', {}, workouts.length), h('span', {}, 'treinos')),
    h('div', { class: 'stat' }, h('b', {}, runs.length), h('span', {}, 'corridas')),
    h('div', { class: 'stat hl' }, h('b', {}, fmtNum(km, 1)), h('span', {}, 'km no total'))));
}
