import { PGliteWorker } from '@electric-sql/pglite/worker';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../api/src/db/schema';
export const DB = Symbol('DB'),
  PG = Symbol('PG');
export const generation = 'zemi-friday-v1-' + (localStorage.getItem('zemi-preview-reset') || '0');
export const client = new PGliteWorker(
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  {
    id: generation,
    dataDir: 'idb://' + generation,
    meta: { base: new URL(import.meta.env.BASE_URL, location.href).href },
  },
);
const channel = new BroadcastChannel('idb://' + generation + '-flush');
export function flush() {
  return new Promise<void>((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => finish('Saving timed out. Please retry.'), 15000);
    function finish(error) {
      clearTimeout(timer);
      channel.removeEventListener('message', receive);
      if (error) reject(Error(error));
      else resolve();
    }
    function receive({ data }) {
      if (data.id === id) finish(data.error);
    }
    channel.addEventListener('message', receive);
    channel.postMessage(id);
  });
}
export const db = drizzle(client, { schema });
