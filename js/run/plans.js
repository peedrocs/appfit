// Aba Corrida: lista de planilhas e editor de planilha por intervalos.
import { db, uid } from '../db.js';
import { h, go, pageHead, empty, field, toast, fmtClock, parseClock, fmtDate, fmtNum, fmtPace, fill } from '../ui.js';
import { expandPhases, totalSec, describe, phaseKind } from './model.js';

export async function list(view) {
  const [plans, runs] = await Promise.all([db.all('runPlans'), db.all('runs')]);
  plans.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  view.append(pageHead('Corrida', {
    right: h('a', { class: 'btn small primary', href: '#/run/plan/new' }, '+ Planilha'),
  }));

  if (!plans.length) {
    view.append(empty('🏃', 'Crie uma planilha de intervalos, por exemplo 6× (caminhar 2 min + correr 2 min).',
      h('a', { class: 'btn primary', href: '#/run/plan/new' }, 'Criar planilha')));
    return;
  }

  for (const p of plans) {
    const last = runs.filter((r) => r.planId === p.id).sort((a, b) => b.startedAt - a.startedAt)[0];
    view.append(h('div', { class: 'card' },
      h('h3', {}, p.name),
      h('div', { class: 'sub' }, describe(p)),
      h('div', { class: 'sub' }, `Duração total: ${fmtClock(totalSec(expandPhases(p)))}`),
      last ? h('div', { class: 'sub' },
        `Última: ${fmtDate(last.startedAt)} · ${last.mode === 'treadmill' ? 'esteira' : 'ar livre'}`
        + (last.distanceKm ? ` · ${fmtNum(last.distanceKm, 2)} km · ${fmtPace(last.paceSecPerKm)}` : '')) : null,
      h('div', { class: 'card-actions' },
        h('a', { class: 'btn primary', href: `#/run/start/${p.id}` }, '▶ Iniciar'),
        h('a', { class: 'btn', href: `#/run/plan/${p.id}` }, 'Editar'))));
  }
}

const LABELS = ['Caminhar', 'Correr', 'Trote', 'Corrida forte', 'Recuperação'];

export async function edit(view, id) {
  const isNew = id === 'new';
  const plan = isNew
    ? { id: uid(), name: '', warmupSec: 0, blocks: [{ label: 'Caminhar', sec: 120 }, { label: 'Correr', sec: 120 }], repeats: 6, cooldownSec: 0 }
    : await db.get('runPlans', id);
  if (!plan) { go('#/run'); return; }

  const totalEl = h('div', { class: 'stat hl' });
  const updateTotal = () => {
    totalEl.replaceChildren(h('b', {}, fmtClock(totalSec(expandPhases(plan)))), h('span', {}, 'duração total'));
  };

  const clockInput = (obj, key) => h('input', {
    type: 'text', inputmode: 'decimal', placeholder: 'mm:ss', value: obj[key] ? fmtClock(obj[key]) : '',
    onInput: (e) => { obj[key] = parseClock(e.target.value); updateTotal(); },
  });

  function draw() {
    const datalist = h('datalist', { id: 'labels' }, LABELS.map((l) => h('option', { value: l })));
    const blocks = plan.blocks.map((b, i) => h('div', { class: 'row', style: 'margin-bottom:8px' },
      h('span', { class: `dot ${phaseKind(b.label)}` }),
      h('div', { style: 'flex:2' }, h('input', { type: 'text', list: 'labels', value: b.label, placeholder: 'Ex.: Correr',
        onInput: (e) => { b.label = e.target.value; }, onChange: () => draw() })),
      h('div', { style: 'flex:1' }, clockInput(b, 'sec')),
      h('button', { class: 'icon-btn', type: 'button', disabled: plan.blocks.length <= 1, onClick: () => { plan.blocks.splice(i, 1); draw(); } }, '✕')));

    fill(view,
      pageHead(isNew ? 'Nova planilha' : 'Editar planilha', { back: '#/run' }),
      field('Nome', h('input', { type: 'text', value: plan.name, placeholder: 'Ex.: Semana 1 – intervalado', onInput: (e) => { plan.name = e.target.value; } })),
      datalist,
      h('div', { class: 'card' },
        h('h3', { style: 'margin-bottom:10px' }, 'Blocos de cada rodada'),
        h('p', { class: 'muted small' }, 'Tempo em mm:ss (ex.: 2:00) ou só minutos (ex.: 2).'),
        blocks,
        h('button', { class: 'btn small block', type: 'button', onClick: () => { plan.blocks.push({ label: 'Correr', sec: 60 }); draw(); } }, '+ Bloco'),
        h('div', { style: 'margin-top:14px' }, field('Repetições (rodadas)', h('input', {
          type: 'text', inputmode: 'numeric', value: plan.repeats,
          onInput: (e) => { plan.repeats = Math.max(1, parseInt(e.target.value, 10) || 1); updateTotal(); },
        })))),
      h('div', { class: 'grid2' },
        field('Aquecimento (opcional)', clockInput(plan, 'warmupSec')),
        field('Desaquecimento (opcional)', clockInput(plan, 'cooldownSec'))),
      h('div', { style: 'margin:14px 0' }, totalEl),
      h('button', { class: 'btn primary block big', type: 'button', onClick: save }, 'Salvar planilha'),
      !isNew ? h('button', { class: 'btn danger block', type: 'button', style: 'margin-top:12px', onClick: remove }, 'Excluir planilha') : null);
    updateTotal();
  }

  async function save() {
    plan.name = plan.name.trim();
    if (!plan.name) { alert('Dê um nome para a planilha.'); return; }
    plan.blocks = plan.blocks.filter((b) => b.sec > 0).map((b) => ({ label: b.label.trim() || 'Bloco', sec: Math.round(b.sec) }));
    if (!plan.blocks.length) { alert('Adicione pelo menos um bloco com tempo.'); draw(); return; }
    await db.put('runPlans', plan);
    toast('Planilha salva');
    go('#/run');
  }

  async function remove() {
    if (!confirm(`Excluir a planilha "${plan.name}"? O histórico de corridas continua salvo.`)) return;
    await db.del('runPlans', plan.id);
    go('#/run');
  }

  draw();
}
