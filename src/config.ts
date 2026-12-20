import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Store } from './types.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_CONFIG = join(dirname(fileURLToPath(import.meta.url)), '..', 'config.json');

function validate(stores: unknown, source: string): Store[] {
  if (!Array.isArray(stores)) throw new Error(`${source}: expected a JSON array of stores`);
  return stores.map((s, i) => {
    if (typeof s?.storeKey !== 'string' || !UUID.test(s.storeKey)) {
      throw new Error(`${source}: store #${i + 1} needs a "storeKey" UUID (find one with the find_stores tool)`);
    }
    return { storeKey: s.storeKey, name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : undefined };
  });
}

/**
 * Loads the stores to watch, from the first of:
 *  1. MATPRISKOLLEN_STORES: comma-separated storeKeys
 *  2. MATPRISKOLLEN_CONFIG: path to a config JSON file
 *  3. config.json in the project folder
 * Returns an empty list if none is set; find_stores still works then.
 */
export async function loadStores(env = process.env): Promise<{ stores: Store[]; source: string }> {
  const keys = env.MATPRISKOLLEN_STORES?.trim();
  if (keys) {
    const stores = keys.split(',').map(k => ({ storeKey: k.trim() })).filter(s => s.storeKey);
    return { stores: validate(stores, 'MATPRISKOLLEN_STORES'), source: 'MATPRISKOLLEN_STORES' };
  }

  const path = env.MATPRISKOLLEN_CONFIG?.trim() ? resolve(env.MATPRISKOLLEN_CONFIG.trim()) : DEFAULT_CONFIG;
  if (!existsSync(path)) {
    if (env.MATPRISKOLLEN_CONFIG) throw new Error(`MATPRISKOLLEN_CONFIG file not found: ${path}`);
    return { stores: [], source: 'none' };
  }
  const raw = JSON.parse(await readFile(path, 'utf-8'));
  return { stores: validate(raw, path), source: path };
}
