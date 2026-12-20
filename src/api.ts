// Client for matpriskollen.se's (unofficial, undocumented) JSON API.
import { countCategories, mapOffer } from './offers.js';
import { VERSION } from './version.js';
import type { ApiOffer, Category, NearbyStore, Offer, Store } from './types.js';

const BASE_URL = 'https://matpriskollen.se';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const TIMEOUT_MS = 15_000;
const USER_AGENT = `matpriskollen-mcp/${VERSION}`;

export interface OffersResult {
  offers: Offer[];
  categories: Category[];
}

async function fetchJSON<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`GET ${path} failed: ${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

/** Fills in the name of a store configured without one, from matpriskollen.se. */
export async function resolveStoreName(store: Store): Promise<string> {
  if (!store.name) {
    const info = await fetchJSON<{ name?: string }>(`/api/v1/stores/${encodeURIComponent(store.storeKey)}`);
    store.name = info.name?.trim() || store.storeKey;
  }
  return store.name;
}

/** Fetches all current offers for one store. */
export async function fetchStoreOffers(store: Store): Promise<Offer[]> {
  const [name, data] = await Promise.all([
    resolveStoreName(store),
    fetchJSON<{ offers?: ApiOffer[] }>(`/api/v1/stores/${encodeURIComponent(store.storeKey)}/offers`)
  ]);
  return (data.offers ?? []).map(o => mapOffer(o, name, store.storeKey));
}

/** Lists stores near a coordinate, nearest first. */
export async function findStores(lat: number, lon: number, limit = 20): Promise<NearbyStore[]> {
  const stores = await fetchJSON<NearbyStore[]>(`/api/v1/stores?lat=${lat}&lon=${lon}&limit=${limit}`);
  return stores.slice(0, limit); // the API does not always honour limit
}

/** Looks up the coordinates of a Swedish postcode. */
export async function geocodePostalCode(postalCode: string): Promise<{ lat: number; lon: number }> {
  const code = postalCode.replace(/\s/g, '');
  if (!/^[1-9]\d{4}$/.test(code)) throw new Error(`Not a Swedish postcode: ${postalCode}`);
  const result = await fetchJSON<{ lat?: number; lon?: number }>(
    `/api/geo/postal-code?postalCode=${encodeURIComponent(code)}`
  );
  if (typeof result.lat !== 'number' || typeof result.lon !== 'number') {
    throw new Error(`Unknown postcode: ${postalCode}`);
  }
  return { lat: result.lat, lon: result.lon };
}

let cache: (OffersResult & { timestamp: number; storesKey: string }) | null = null;
let inFlight: { storesKey: string; promise: Promise<OffersResult> } | null = null;

/** Fetches offers for all given stores, with a 1-hour cache. */
export async function getOffers(stores: Store[]): Promise<OffersResult> {
  const storesKey = stores.map(s => s.storeKey).join(',');
  if (cache && cache.storesKey === storesKey && Date.now() - cache.timestamp < CACHE_TTL_MS) {
    return cache;
  }
  if (inFlight?.storesKey === storesKey) return inFlight.promise;

  const promise = fetchAll(stores, storesKey).finally(() => {
    inFlight = null;
  });
  inFlight = { storesKey, promise };
  return promise;
}

async function fetchAll(stores: Store[], storesKey: string): Promise<OffersResult> {
  console.error('[matpriskollen] Fetching offers');
  const results = await Promise.allSettled(stores.map(fetchStoreOffers));

  const offers: Offer[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    const label = stores[i].name ?? stores[i].storeKey;
    if (r.status === 'fulfilled') {
      offers.push(...r.value);
      console.error(`[matpriskollen] ${label}: ${r.value.length} offers`);
    } else {
      errors.push(`${label}: ${r.reason instanceof Error ? r.reason.message : r.reason}`);
      console.error(`[matpriskollen] ${label} failed:`, r.reason);
    }
  });

  if (stores.length > 0 && errors.length === stores.length) {
    if (cache?.storesKey === storesKey) {
      console.error('[matpriskollen] All stores failed, returning stale cache');
      return cache;
    }
    throw new Error(`Failed to fetch offers. ${errors.join('; ')}`);
  }

  cache = { offers, categories: countCategories(offers), timestamp: Date.now(), storesKey };
  return cache;
}
