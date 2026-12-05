// Lógica da corrida: expandir a planilha em fases, localizar a fase atual, estimar distância.
import { fmtClock } from '../ui.js';

export function expandPhases(plan) {
  const phases = [];
  if (plan.warmupSec > 0) phases.push({ label: 'Aquecimento', sec: plan.warmupSec, round: 0 });
  for (let r = 1; r <= (plan.repeats || 1); r++) {
    for (const b of plan.blocks || []) {
      if (b.sec > 0) phases.push({ label: b.label || 'Bloco', sec: b.sec, round: r });
    }
  }
  if (plan.cooldownSec > 0) phases.push({ label: 'Desaquecimento', sec: plan.cooldownSec, round: 0 });
  return phases;
}

export const totalSec = (phases) => phases.reduce((a, p) => a + p.sec, 0);
export const labelsOf = (phases) => [...new Set(phases.map((p) => p.label))];

export function describe(plan) {
  const blocks = (plan.blocks || []).map((b) => `${b.label} ${fmtClock(b.sec)}`).join(' + ');
  return `${plan.repeats}× (${blocks})`;
}

// Cor da fase pelo nome: corrida (laranja), caminhada (verde), outras (azul)
export function phaseKind(label) {
  const l = (label || '').toLowerCase();
  if (/corr|trot|sprint|tiro|forte|run/.test(l)) return 'run';
  if (/camin|andar|anda|walk|recup|leve/.test(l)) return 'walk';
  return 'other';
}

export function defaultSpeed(label) {
  const k = phaseKind(label);
  return k === 'run' ? 8 : k === 'walk' ? 5.5 : 6;
}

// Tempo efetivo (s) desde o início, descontando pausas.
export function elapsedSec(run, now = Date.now()) {
  const paused = (run.pausedAccum || 0) + (run.pausedAt ? now - run.pausedAt : 0);
  return Math.max(0, (now - run.startedAt - paused) / 1000);
}

// Posição na linha do tempo da planilha (tempo efetivo + fases puladas).
export function locate(phases, t) {
  let acc = 0;
  for (let i = 0; i < phases.length; i++) {
    if (t < acc + phases[i].sec) return { i, left: acc + phases[i].sec - t, into: t - acc };
    acc += phases[i].sec;
  }
  return { i: phases.length, left: 0, into: 0 };
}

const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

// Segundos efetivamente feitos em cada tipo de fase (desconta trechos pulados).
export function timePerLabel(run, elapsed) {
  const skips = run.skips || [];
  const T = elapsed + (run.skipAccum || 0);
  const out = {};
  let acc = 0;
  for (const p of run.phases) {
    const s = acc, e = acc + p.sec;
    let t = overlap(s, e, 0, T);
    for (const [a, b] of skips) t -= overlap(s, e, a, b);
    out[p.label] = (out[p.label] || 0) + Math.max(0, t);
    acc = e;
  }
  return out;
}

export function estimateKm(run, elapsed) {
  if (!run.speeds) return null;
  const tl = timePerLabel(run, elapsed);
  let km = 0;
  for (const [label, sec] of Object.entries(tl)) km += (sec / 3600) * (run.speeds[label] || 0);
  return km;
}
