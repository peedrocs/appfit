// Envio de treinos para o app Saúde (Apple Health) pelo app Atalhos.
// Um PWA não acessa o HealthKit: abrimos o atalho "AppFit Saúde" passando o treino em JSON,
// e o atalho grava no Saúde com a ação "Registrar Treino". O que entra no Saúde aparece no Apple Fitness.
import { db, getSettings } from './db.js';
import { h, toast, refresh } from './ui.js';

export const SHORTCUT_NAME = 'AppFit Saúde';

const pad = (n) => String(n).padStart(2, '0');
// Data local "2026-12-06 18:30", formato que o Atalhos reconhece como data.
const fmtLocal = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Calorias estimadas (só com o peso corporal informado em Ajustes; sem ele, envia 0).
// Musculação: MET 5 × peso × horas. Corrida: ~1 kcal por kg por km (sem distância: MET 7).
function kcal(kind, weightKg, hours, km) {
  if (!weightKg) return 0;
  if (kind === 'corrida') return Math.round(km ? weightKg * km : 7 * weightKg * hours);
  return Math.round(5 * weightKg * hours);
}

function payload(store, rec, weightKg) {
  if (store === 'workouts') {
    const sec = (rec.endedAt - rec.startedAt) / 1000;
    return {
      tipo: 'musculacao', nome: rec.routineName || 'Treino',
      inicio: fmtLocal(rec.startedAt), fim: fmtLocal(rec.endedAt),
      duracao_min: Math.max(1, Math.round(sec / 60)),
      distancia_km: 0,
      calorias: kcal('musculacao', weightKg, sec / 3600, 0),
    };
  }
  const km = rec.distanceKm || 0;
  return {
    tipo: 'corrida', nome: rec.planName || 'Corrida',
    local: rec.mode === 'treadmill' ? 'esteira' : 'ar livre',
    inicio: fmtLocal(rec.startedAt), fim: fmtLocal(rec.startedAt + rec.durationSec * 1000),
    duracao_min: Math.max(1, Math.round(rec.durationSec / 60)),
    distancia_km: Math.round(km * 100) / 100,
    calorias: kcal('corrida', weightKg, rec.durationSec / 3600, km),
  };
}

export async function sendToHealth(store, rec) {
  if (rec.healthSentAt && !confirm('Este treino já foi enviado ao Saúde. Enviar de novo? (vai aparecer duplicado)')) return;
  const { bodyWeight } = await getSettings();
  const text = JSON.stringify(payload(store, rec, bodyWeight));
  const url = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(text)}`;
  await db.put(store, { ...rec, healthSentAt: Date.now() });
  window.location.href = url;
  toast('Abrindo o Atalhos…');
  setTimeout(refresh, 800);
}

// Botão usado nos cartões do histórico.
export function healthButton(store, rec) {
  return h('button', {
    class: 'btn small', type: 'button', style: 'margin-top:10px',
    onClick: () => sendToHealth(store, rec),
  }, rec.healthSentAt ? '✓ No Saúde · enviar de novo' : '❤️ Enviar para o Saúde');
}
