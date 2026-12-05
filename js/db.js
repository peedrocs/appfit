// Camada mínima sobre o IndexedDB (banco de dados do navegador, salvo no aparelho).
const DB_NAME = 'appfit';
const DB_VERSION = 1;
export const STORES = ['exercises', 'routines', 'workouts', 'runPlans', 'runs', 'state'];
export const DATA_STORES = STORES.filter((s) => s !== 'state');

let dbPromise;
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const s of STORES) {
          if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const d = await openDb();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  get: (store, id) => run(store, 'readonly', (s) => s.get(id)),
  all: (store) => run(store, 'readonly', (s) => s.getAll()),
  put: (store, value) => run(store, 'readwrite', (s) => s.put(value)).then(() => value),
  del: (store, id) => run(store, 'readwrite', (s) => s.delete(id)),
  clear: (store) => run(store, 'readwrite', (s) => s.clear()),
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const DEFAULT_SETTINGS = { id: 'settings', defaultRest: 90 };
export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...((await db.get('state', 'settings')) || {}) };
}
export const saveSettings = (s) => db.put('state', { ...s, id: 'settings' });

export async function exerciseMap() {
  const list = await db.all('exercises');
  return Object.fromEntries(list.map((e) => [e.id, e]));
}

const SEED_EXERCISES = [
  ['Supino reto', 'Peito'], ['Supino inclinado com halteres', 'Peito'], ['Crucifixo', 'Peito'], ['Crossover', 'Peito'],
  ['Puxada frontal', 'Costas'], ['Remada curvada', 'Costas'], ['Remada baixa', 'Costas'], ['Levantamento terra', 'Costas'],
  ['Desenvolvimento', 'Ombros'], ['Elevação lateral', 'Ombros'], ['Crucifixo inverso', 'Ombros'],
  ['Rosca direta', 'Bíceps'], ['Rosca martelo', 'Bíceps'],
  ['Tríceps corda', 'Tríceps'], ['Tríceps testa', 'Tríceps'], ['Mergulho', 'Tríceps'],
  ['Agachamento livre', 'Pernas'], ['Leg press', 'Pernas'], ['Cadeira extensora', 'Pernas'], ['Mesa flexora', 'Pernas'],
  ['Stiff', 'Pernas'], ['Afundo', 'Pernas'], ['Elevação pélvica', 'Glúteos'], ['Cadeira abdutora', 'Glúteos'],
  ['Panturrilha em pé', 'Panturrilha'], ['Abdominal', 'Core'], ['Prancha', 'Core'],
];

// Na primeira abertura, cria uma lista de exercícios comuns e uma planilha de corrida de exemplo.
export async function seedIfNeeded() {
  if (await db.get('state', 'seeded')) return;
  for (const [name, muscleGroup] of SEED_EXERCISES) {
    await db.put('exercises', { id: uid(), name, muscleGroup });
  }
  await db.put('runPlans', {
    id: uid(),
    name: 'Caminhada + corrida 6×',
    warmupSec: 0,
    blocks: [{ label: 'Caminhar', sec: 120 }, { label: 'Correr', sec: 120 }],
    repeats: 6,
    cooldownSec: 0,
  });
  await db.put('state', { id: 'seeded', at: Date.now() });
}
