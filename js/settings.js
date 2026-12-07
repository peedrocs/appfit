// Ajustes: descanso padrão, backup (exportar/importar), apagar dados, instalação.
import { db, DATA_STORES, getSettings, saveSettings, seedIfNeeded } from './db.js';
import { h, pageHead, field, toast, refresh, fmtNum, parseNum } from './ui.js';
import { SHORTCUT_NAME } from './health.js';

export async function view(container) {
  const settings = await getSettings();
  const usage = h('span', { class: 'muted small' });
  if (navigator.storage?.estimate) {
    navigator.storage.estimate().then((e) => {
      usage.textContent = `Espaço usado pelo app: ${fmtNum((e.usage || 0) / 1024 / 1024, 2)} MB`;
    });
  }

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
  fileInput.addEventListener('change', () => importFile(fileInput.files[0]));

  container.append(
    pageHead('Ajustes'),
    h('div', { class: 'card' },
      h('label', { class: 'field' }, h('span', {}, 'Aparência')),
      themeControl(),
      h('p', { class: 'muted small' }, 'Automático segue o modo claro/escuro do iPhone.')),
    h('div', { class: 'card' },
      field('Descanso padrão entre séries (segundos)', h('input', {
        type: 'text', inputmode: 'numeric', value: settings.defaultRest,
        onChange: async (e) => {
          const n = parseInt(e.target.value, 10);
          if (Number.isFinite(n) && n >= 0) { settings.defaultRest = n; await saveSettings(settings); toast('Salvo'); }
        },
      })),
      h('p', { class: 'muted small' }, 'Usado ao adicionar exercícios novos. Cada exercício da rotina pode ter o seu próprio tempo.')),

    h('h2', {}, 'Apple Saúde'),
    h('div', { class: 'card' },
      h('p', { class: 'muted small', style: 'margin-top:0' }, 'No Histórico, toque em "❤️ Enviar para o Saúde" num treino ou corrida. O AppFit abre o atalho abaixo, que grava o treino no Saúde, e ele aparece no app Fitness.'),
      field('Peso corporal (kg), usado para estimar as calorias', h('input', {
        type: 'text', inputmode: 'decimal', placeholder: 'Ex.: 75', value: settings.bodyWeight ? String(settings.bodyWeight).replace('.', ',') : '',
        onChange: async (e) => {
          const n = parseNum(e.target.value);
          if (n == null || n > 0) { await saveSettings({ ...settings, bodyWeight: n ?? null }); settings.bodyWeight = n ?? null; toast('Salvo'); }
        },
      })),
      h('details', {},
        h('summary', { class: 'small', style: 'cursor:pointer;font-weight:600' }, `Como criar o atalho "${SHORTCUT_NAME}" (uma vez só)`),
        h('ol', { class: 'small', style: 'padding-left:18px;margin:10px 0 0' },
          h('li', {}, `No app Atalhos, toque em + e dê ao atalho o nome exato "${SHORTCUT_NAME}".`),
          h('li', {}, 'Adicione "Obter Dicionário da Entrada" (Get Dictionary from Input), usando a Entrada do Atalho.'),
          h('li', {}, 'Adicione "Obter Valor do Dicionário" para cada chave: tipo, inicio, duracao_min, distancia_km e calorias.'),
          h('li', {}, 'Adicione "Se": o valor de tipo é "musculacao".'),
          h('li', {}, 'Dentro do "Se", adicione "Registrar Treino" (Log Workout) do tipo Treino de Força Tradicional. Use inicio como data, duracao_min como duração (em minutos) e calorias como energia ativa.'),
          h('li', {}, 'Em "Senão", adicione "Registrar Treino" do tipo Corrida, com os mesmos campos e mais distancia_km como distância (em km).'),
          h('li', {}, 'Na primeira vez, permita o acesso ao Saúde e a abertura do Atalhos pelo AppFit.')))),

    h('h2', {}, 'Backup'),
    h('div', { class: 'card stack' },
      h('p', { class: 'muted small' }, 'Seus dados ficam só neste aparelho. Exporte de vez em quando e guarde o arquivo no iCloud Drive (app Arquivos).'),
      h('button', { class: 'btn primary block', type: 'button', onClick: exportData }, '⬇ Exportar backup'),
      h('button', { class: 'btn block', type: 'button', onClick: () => fileInput.click() }, '⬆ Importar backup'),
      fileInput,
      usage),

    h('h2', {}, 'Instalar no iPhone'),
    h('div', { class: 'card' },
      h('ol', { class: 'small', style: 'padding-left:18px;margin:0' },
        h('li', {}, 'Abra este site no Safari.'),
        h('li', {}, 'Toque em Compartilhar (quadrado com seta).'),
        h('li', {}, 'Escolha "Adicionar à Tela de Início".'),
        h('li', {}, 'Abra o AppFit pelo ícone: ele roda em tela cheia e funciona offline.'))),

    h('h2', {}, 'Zona de perigo'),
    h('button', { class: 'btn danger block', type: 'button', onClick: wipe }, 'Apagar todos os dados'),
    versionLabel());
}

// Mostra a versão realmente instalada (nome do cache do service worker, ex.: appfit-v5 → v5).
function versionLabel() {
  const el = h('p', { class: 'muted small center', style: 'margin-top:20px' }, 'AppFit');
  if ('caches' in window) {
    caches.keys().then((keys) => {
      const v = keys.map((k) => /^appfit-(v\d+)$/.exec(k)?.[1]).filter(Boolean).sort((a, b) => b.slice(1) - a.slice(1))[0];
      if (v) el.textContent = `AppFit · ${v}`;
    }).catch(() => {});
  }
  return el;
}

function themeControl() {
  const options = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']];
  const seg = h('div', { class: 'seg', style: 'margin-bottom:6px' });
  const render = () => {
    const current = window.appTheme.get();
    seg.replaceChildren(...options.map(([value, label]) => h('button', {
      type: 'button', class: value === current ? 'on' : '',
      onClick: () => { window.appTheme.set(value); render(); },
    }, label)));
  };
  render();
  return seg;
}

async function exportData() {
  const data = {};
  for (const s of DATA_STORES) data[s] = await db.all(s);
  data.settings = await getSettings();
  const json = JSON.stringify({ app: 'appfit', version: 1, exportedAt: new Date().toISOString(), data }, null, 1);
  const name = `appfit-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Backup AppFit' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function importFile(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed.app !== 'appfit' || !parsed.data) throw new Error('Arquivo não é um backup do AppFit.');
    const d = parsed.data;
    const counts = `${(d.routines || []).length} rotinas, ${(d.workouts || []).length} treinos, ${(d.runPlans || []).length} planilhas, ${(d.runs || []).length} corridas`;
    if (!confirm(`Importar backup com ${counts}?\n\nIsso SUBSTITUI os dados atuais.`)) return;
    for (const s of DATA_STORES) {
      await db.clear(s);
      for (const item of d[s] || []) await db.put(s, item);
    }
    if (d.settings) await saveSettings(d.settings);
    toast('Backup importado');
    refresh();
  } catch (e) {
    alert(`Não foi possível importar: ${e.message}`);
  }
}

async function wipe() {
  if (!confirm('Apagar TODAS as rotinas, treinos, planilhas e corridas?')) return;
  if (!confirm('Tem certeza? Isso não pode ser desfeito (a não ser que você tenha um backup).')) return;
  for (const s of DATA_STORES) await db.clear(s);
  await db.del('state', 'activeWorkout');
  await db.del('state', 'activeRun');
  localStorage.removeItem('appfit.rest');
  await db.del('state', 'seeded');
  await seedIfNeeded();
  toast('Dados apagados');
  refresh();
}
