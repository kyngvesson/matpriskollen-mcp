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
  /** Stores whose offers are old or missing, in words. Empty when all is well. */
  problems: string[];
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
    // The name is only for display, so a failed lookup must not cost the store its offers.
    resolveStoreName(store).catch(() => store.storeKey),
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

/** The last good answer per store. A failed refresh leaves it in place, so it is tried again on the next call. */
const cache = new Map<string, { offers: Offer[]; timestamp: number }>();
const inFlight = new Map<string, Promise<Offer[]>>();

function refresh(store: Store): Promise<Offer[]> {
  const running = inFlight.get(store.storeKey);
  if (running) return running;
  const promise = fetchStoreOffers(store)
    .then(offers => {
      cache.set(store.storeKey, { offers, timestamp: Date.now() });
      console.error(`[matpriskollen] ${store.name ?? store.storeKey}: ${offers.length} offers`);
      return offers;
    })
    .finally(() => inFlight.delete(store.storeKey));
  inFlight.set(store.storeKey, promise);
  return promise;
}

/**
 * Offers for all given stores, each cached for an hour. A store that can't be refreshed keeps its
 * earlier offers; `problems` says which stores are old or missing. Throws only if there is nothing at all.
 */
export async function getOffers(stores: Store[]): Promise<OffersResult> {
  const problems: string[] = [];
  const errors: string[] = [];
  const perStore = await Promise.all(
    stores.map(async store => {
      const cached = cache.get(store.storeKey);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) return cached.offers;
      try {
        return await refresh(store);
      } catch (error) {
        const label = store.name ?? store.storeKey;
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[matpriskollen] ${label} failed: ${reason}`);
        if (cached) {
          const minutes = Math.round((Date.now() - cached.timestamp) / 60_000);
          problems.push(`${label}: could not be refreshed, these offers were fetched ${minutes} minutes ago`);
          return cached.offers;
        }
        errors.push(`${label}: ${reason}`);
        problems.push(`${label}: could not be reached, its offers are missing`);
        return [];
      }
    })
  );
  if (stores.length > 0 && errors.length === stores.length) {
    throw new Error(`Failed to fetch offers. ${errors.join('; ')}`);
  }
  const offers = perStore.flat();
  return { offers, categories: countCategories(offers), problems };
}
