// Aba Musculação: lista de rotinas e editor de rotina.
import { db, uid, getSettings } from '../db.js';
import { h, go, pageHead, empty, field, toast, fill } from '../ui.js';
import { startWorkout } from './session.js';

export async function list(view) {
  const [routines, exercises] = await Promise.all([db.all('routines'), db.all('exercises')]);
  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]));
  routines.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  view.append(pageHead('Musculação', {
    right: h('a', { class: 'btn small primary', href: '#/gym/routine/new' }, '+ Rotina'),
  }));

  if (!routines.length) {
    view.append(empty('🏋️', 'Você ainda não tem rotinas. Crie a primeira, por exemplo "Treino A – Peito e Tríceps".',
      h('a', { class: 'btn primary', href: '#/gym/routine/new' }, 'Criar rotina')));
    return;
  }

  for (const r of routines) {
    const items = r.items || [];
    view.append(h('div', { class: 'card' },
      h('h3', {}, r.name),
      h('div', { class: 'sub' }, items.length
        ? items.map((it) => names[it.exerciseId] || '?').join(' · ')
        : 'Sem exercícios'),
      h('div', { class: 'sub' }, `${items.length} exercícios · ${items.reduce((a, it) => a + (it.sets || 0), 0)} séries`),
      h('div', { class: 'card-actions' },
        h('button', { class: 'btn primary', type: 'button', onClick: () => startWorkout(r) }, '▶ Iniciar treino'),
        h('a', { class: 'btn', href: `#/gym/routine/${r.id}` }, 'Editar'))));
  }
}

function exerciseSelect(exercises, value, onChange) {
  const groups = {};
  for (const e of exercises) (groups[e.muscleGroup || 'Outros'] ||= []).push(e);
  const sel = h('select', {},
    h('option', { value: '' }, 'Escolha o exercício…'),
    Object.keys(groups).sort((a, b) => a.localeCompare(b, 'pt-BR')).map((g) =>
      h('optgroup', { label: g }, groups[g].map((e) => h('option', { value: e.id }, e.name)))),
    h('option', { value: '__new' }, '+ Novo exercício…'));
  sel.value = value || '';
  sel.addEventListener('change', () => onChange(sel.value, sel));
  return sel;
}

export async function createExercise() {
  const name = (prompt('Nome do novo exercício:') || '').trim();
  if (!name) return null;
  const muscleGroup = (prompt('Grupo muscular (ex.: Peito, Costas, Pernas):', 'Outros') || 'Outros').trim();
  return db.put('exercises', { id: uid(), name, muscleGroup });
}

export async function edit(view, id) {
  const settings = await getSettings();
  let exercises = (await db.all('exercises')).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const isNew = id === 'new';
  const routine = isNew ? { id: uid(), name: '', items: [] } : await db.get('routines', id);
  if (!routine) { go('#/gym'); return; }
  routine.items ||= [];

  const numInput = (obj, key, opts = {}) => h('input', {
    type: 'text', inputmode: opts.decimal ? 'decimal' : 'numeric', value: obj[key] != null ? String(obj[key]).replace('.', ',') : '',
    placeholder: opts.placeholder || '',
    onInput: (e) => {
      const v = e.target.value.replace(',', '.');
      obj[key] = v === '' ? null : (opts.decimal ? parseFloat(v) : parseInt(v, 10));
    },
  });

  function draw() {
    const nameInput = h('input', { type: 'text', value: routine.name, placeholder: 'Ex.: Treino A – Peito e Tríceps', onInput: (e) => { routine.name = e.target.value; } });

    const itemsEl = routine.items.map((it, i) => h('div', { class: 'card' },
      h('div', { class: 'row', style: 'margin-bottom:10px' },
        h('div', { class: 'spacer' }, exerciseSelect(exercises, it.exerciseId, async (val, sel) => {
          if (val === '__new') {
            const ex = await createExercise();
            if (ex) {
              exercises = (await db.all('exercises')).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
              it.exerciseId = ex.id;
            }
            draw();
          } else it.exerciseId = val;
        })),
        h('button', { class: 'icon-btn', type: 'button', title: 'Subir', disabled: i === 0, onClick: () => { [routine.items[i - 1], routine.items[i]] = [routine.items[i], routine.items[i - 1]]; draw(); } }, '↑'),
        h('button', { class: 'icon-btn', type: 'button', title: 'Descer', disabled: i === routine.items.length - 1, onClick: () => { [routine.items[i + 1], routine.items[i]] = [routine.items[i], routine.items[i + 1]]; draw(); } }, '↓'),
        h('button', { class: 'icon-btn', type: 'button', title: 'Remover', onClick: () => { routine.items.splice(i, 1); draw(); } }, '✕')),
      h('div', { class: 'grid4' },
        field('Séries', numInput(it, 'sets')),
        field('Reps', numInput(it, 'targetReps')),
        field('Carga kg', numInput(it, 'targetWeight', { decimal: true })),
        field('Desc. (s)', numInput(it, 'restSec')))));

    fill(view,
      pageHead(isNew ? 'Nova rotina' : 'Editar rotina', { back: '#/gym' }),
      field('Nome da rotina', nameInput),
      h('h2', {}, 'Exercícios'),
      itemsEl.length ? itemsEl : h('p', { class: 'muted' }, 'Adicione os exercícios desta rotina.'),
      h('button', { class: 'btn block', type: 'button', onClick: () => {
        routine.items.push({ exerciseId: '', sets: 3, targetReps: 10, targetWeight: null, restSec: settings.defaultRest });
        draw();
      } }, '+ Adicionar exercício'),
      h('hr'),
      h('button', { class: 'btn primary block big', type: 'button', onClick: save }, 'Salvar rotina'),
      !isNew ? h('button', { class: 'btn danger block', type: 'button', style: 'margin-top:12px', onClick: remove }, 'Excluir rotina') : null,
    );
  }

  async function save() {
    routine.name = routine.name.trim();
    if (!routine.name) { alert('Dê um nome para a rotina.'); return; }
    routine.items = routine.items.filter((it) => it.exerciseId && it.exerciseId !== '__new');
    for (const it of routine.items) {
      it.sets = Math.max(1, it.sets || 1);
      if (it.restSec == null || Number.isNaN(it.restSec)) it.restSec = settings.defaultRest;
    }
    await db.put('routines', routine);
    toast('Rotina salva');
    go('#/gym');
  }

  async function remove() {
    if (!confirm(`Excluir a rotina "${routine.name}"? O histórico de treinos continua salvo.`)) return;
    await db.del('routines', routine.id);
    go('#/gym');
  }

  draw();
}
