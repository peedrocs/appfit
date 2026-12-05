// Treino em andamento: séries, cargas, marcação de feito e timer de descanso.
import { db, uid, getSettings, exerciseMap } from '../db.js';
import { h, go, empty, fmtClock, fmtNum, parseNum, toast } from '../ui.js';
import { rest, unlockAudio } from '../timer.js';

const KEY = 'activeWorkout';
const br = (v) => String(v).replace('.', ',');

// Últimas séries feitas de um exercício (do treino mais recente que o contém).
function lastSetsFor(exerciseId, workoutsDesc) {
  for (const w of workoutsDesc) {
    const e = w.entries.find((x) => x.exerciseId === exerciseId);
    if (e && e.sets.length) return e.sets;
  }
  return [];
}

function buildEntry(exerciseId, item, workoutsDesc, exMap, defaultRest) {
  const prev = lastSetsFor(exerciseId, workoutsDesc);
  const n = Math.max(item?.sets || prev.length || 3, 1);
  const sets = [];
  for (let i = 0; i < n; i++) {
    const p = prev[i] || prev[prev.length - 1];
    sets.push({
      weight: p ? br(p.weight) : (item?.targetWeight != null ? br(item.targetWeight) : ''),
      reps: p ? String(p.reps) : (item?.targetReps != null ? String(item.targetReps) : ''),
      done: false,
    });
  }
  return {
    exerciseId,
    name: exMap[exerciseId]?.name || 'Exercício',
    restSec: item?.restSec ?? defaultRest,
    prev: prev.map((s) => ({ weight: s.weight, reps: s.reps })),
    sets,
  };
}

async function workoutsDesc() {
  return (await db.all('workouts')).sort((a, b) => b.startedAt - a.startedAt);
}

export async function startWorkout(routine) {
  unlockAudio();
  const existing = await db.get('state', KEY);
  if (existing) {
    if (!confirm(`Já existe um treino em andamento (${existing.routineName}). Descartar e começar "${routine.name}"?`)) {
      go('#/gym/session');
      return;
    }
  }
  const [hist, exMap, settings] = await Promise.all([workoutsDesc(), exerciseMap(), getSettings()]);
  const entries = (routine.items || []).map((it) => buildEntry(it.exerciseId, it, hist, exMap, settings.defaultRest));
  await db.put('state', { id: KEY, routineId: routine.id, routineName: routine.name, startedAt: Date.now(), entries });
  rest.stop();
  go('#/gym/session');
}

export async function view(container) {
  const w = await db.get('state', KEY);
  if (!w) {
    container.append(empty('💤', 'Nenhum treino em andamento.', h('a', { class: 'btn primary', href: '#/gym' }, 'Ver rotinas')));
    return;
  }
  const save = () => db.put('state', w);
  const clock = h('span', { class: 'clock' }, '0:00');
  const list = h('div');

  function setRow(entry, s, i) {
    const p = entry.prev[i];
    const tr = h('tr', { class: s.done ? 'done' : '' });
    const weight = h('input', { type: 'text', inputmode: 'decimal', value: s.weight, placeholder: p ? String(p.weight) : 'kg',
      onInput: (e) => { s.weight = e.target.value; save(); } });
    const reps = h('input', { type: 'text', inputmode: 'numeric', value: s.reps, placeholder: p ? String(p.reps) : 'reps',
      onInput: (e) => { s.reps = e.target.value; save(); } });
    const check = h('button', { class: 'check', type: 'button', onClick: () => {
      unlockAudio();
      if (!s.done && s.weight === '' && p) s.weight = br(p.weight);
      if (!s.done && s.reps === '' && p) s.reps = String(p.reps);
      s.done = !s.done;
      save();
      if (s.done) rest.start(entry.restSec);
      draw();
    } }, '✓');
    tr.append(
      h('td', { class: 'num' }, i + 1),
      h('td', { class: 'prev' }, p ? `${fmtNum(p.weight)} kg × ${p.reps}` : '—'),
      h('td', { class: 'in' }, weight),
      h('td', { class: 'in' }, reps),
      h('td', {}, check));
    return tr;
  }

  function entryCard(entry, ei) {
    return h('div', { class: 'card ex-card' },
      h('div', { class: 'row' },
        h('h3', { class: 'spacer' }, entry.name),
        h('button', { class: 'icon-btn', type: 'button', title: 'Remover exercício', onClick: () => {
          if (!confirm(`Remover ${entry.name} deste treino?`)) return;
          w.entries.splice(ei, 1); save(); draw();
        } }, '✕')),
      h('div', { class: 'ex-meta' },
        h('button', { class: 'chip', type: 'button', onClick: () => {
          const v = prompt('Descanso entre séries (segundos):', entry.restSec);
          const n = parseInt(v, 10);
          if (Number.isFinite(n) && n >= 0) { entry.restSec = n; save(); draw(); }
        } }, `⏱ Descanso ${fmtClock(entry.restSec)}`),
        entry.prev.length ? h('span', { class: 'muted small' }, 'Anterior = último treino') : null),
      h('table', { class: 'sets' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Série'), h('th', {}, 'Anterior'), h('th', {}, 'kg'), h('th', {}, 'Reps'), h('th', {}, '✓'))),
        h('tbody', {}, entry.sets.map((s, i) => setRow(entry, s, i)))),
      h('div', { class: 'row', style: 'margin-top:10px' },
        h('button', { class: 'btn small spacer', type: 'button', onClick: () => {
          const last = entry.sets[entry.sets.length - 1];
          entry.sets.push({ weight: last ? last.weight : '', reps: last ? last.reps : '', done: false });
          save(); draw();
        } }, '+ Série'),
        h('button', { class: 'btn small', type: 'button', disabled: entry.sets.length <= 1, onClick: () => {
          entry.sets.pop(); save(); draw();
        } }, '− Série')));
  }

  async function addExercise() {
    const exercises = (await db.all('exercises')).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const sel = h('select', {}, h('option', { value: '' }, '+ Adicionar exercício…'),
      exercises.map((e) => h('option', { value: e.id }, `${e.name} (${e.muscleGroup || 'Outros'})`)));
    sel.addEventListener('change', async () => {
      if (!sel.value) return;
      const [hist, exMap, settings] = await Promise.all([workoutsDesc(), exerciseMap(), getSettings()]);
      w.entries.push(buildEntry(sel.value, null, hist, exMap, settings.defaultRest));
      save(); draw();
    });
    return sel;
  }

  async function draw() {
    const doneCount = w.entries.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
    const total = w.entries.reduce((a, e) => a + e.sets.length, 0);
    list.replaceChildren(
      ...w.entries.map(entryCard),
      await addExercise(),
      h('p', { class: 'muted small center', style: 'margin-top:14px' }, `${doneCount} de ${total} séries feitas`),
      h('button', { class: 'btn green block big', type: 'button', onClick: finish }, 'Finalizar treino'),
      h('button', { class: 'btn danger block', type: 'button', style: 'margin-top:12px', onClick: discard }, 'Descartar treino'));
  }

  async function discard() {
    if (!confirm('Descartar este treino? Nada será salvo.')) return;
    await db.del('state', KEY);
    rest.stop();
    go('#/gym');
  }

  async function finish() {
    const entries = w.entries
      .map((e) => ({
        exerciseId: e.exerciseId,
        name: e.name,
        sets: e.sets.filter((s) => s.done).map((s) => ({ weight: parseNum(s.weight) ?? 0, reps: parseInt(s.reps, 10) || 0 })),
      }))
      .filter((e) => e.sets.length);
    if (!entries.length) {
      if (confirm('Nenhuma série foi marcada como feita (✓). Descartar o treino?')) {
        await db.del('state', KEY); rest.stop(); go('#/gym');
      }
      return;
    }
    const endedAt = Date.now();
    const volume = entries.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.weight * s.reps, 0), 0);
    const setCount = entries.reduce((a, e) => a + e.sets.length, 0);
    await db.put('workouts', { id: uid(), routineId: w.routineId, routineName: w.routineName, startedAt: w.startedAt, endedAt, entries, volume });

    const routine = w.routineId ? await db.get('routines', w.routineId) : null;
    if (routine && confirm('Treino salvo! Atualizar a rotina com as cargas e reps de hoje (para usar de alvo)?')) {
      for (const it of routine.items) {
        const e = entries.find((x) => x.exerciseId === it.exerciseId);
        if (!e) continue;
        it.targetWeight = Math.max(...e.sets.map((s) => s.weight));
        it.targetReps = e.sets[e.sets.length - 1].reps;
      }
      await db.put('routines', routine);
    }
    await db.del('state', KEY);
    rest.stop();
    alert(`💪 Treino concluído!\n\nDuração: ${fmtClock((endedAt - w.startedAt) / 1000)}\nSéries: ${setCount}\nVolume: ${fmtNum(volume, 0)} kg`);
    toast('Treino salvo');
    go('#/history');
  }

  container.append(
    h('div', { class: 'session-head' },
      h('div', { class: 'title' }, h('h1', { style: 'margin:0' }, w.routineName), clock)),
    list);
  await draw();

  const tickClock = () => { clock.textContent = `⏱ ${fmtClock((Date.now() - w.startedAt) / 1000)}`; };
  tickClock();
  const iv = setInterval(tickClock, 1000);
  return () => clearInterval(iv);
}
