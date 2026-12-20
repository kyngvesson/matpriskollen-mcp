import { Store, Offer, Category } from './types.js';

const BASE_URL = 'https://matpriskollen.se';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour
const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

interface CachedData {
  offers: Offer[];
  categories: Category[];
  timestamp: number;
  storesKey: string;
}

let cache: CachedData | null = null;
let inFlight: { storesKey: string; promise: Promise<{ offers: Offer[]; categories: Category[] }> } | null = null;

async function fetchJSON<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }
  });
  if (!response.ok) {
    throw new Error(`GET ${path} failed: ${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

/** Parses the first number in strings like "11,90/frp" or "2 för 40,00". */
function parsePrice(text: string): number | null {
  const m = /(\d+(?:[,.]\d+)?)/.exec(text.replace(/\s(?=\d{3}\b)/g, ''));
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

function toDate(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) return '';
  return new Date(unixSeconds * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
}

interface ApiOffer {
  price?: string;
  comprice?: string;
  regular?: string;
  displayedDiscount?: number | null;
  condition?: string;
  description?: string;
  volume?: string;
  requiresMembershipCard?: boolean;
  validFrom?: number;
  validTo?: number;
  product?: {
    name?: string;
    origin?: string | null;
    brand?: { name?: string } | string | null;
    mainCategory?: { name?: string } | null;
    subCategory?: { name?: string } | null;
  };
}

function mapOffer(o: ApiOffer, store: Store): Offer {
  const p = o.product ?? {};
  const brand = typeof p.brand === 'string' ? p.brand : p.brand?.name ?? null;
  const priceText = (o.price ?? '').trim();
  return {
    productName: (p.name ?? o.description ?? '').trim(),
    brand: brand || null,
    volume: (o.volume ?? '').trim(),
    price: parsePrice(priceText),
    priceText,
    comparisonPrice: (o.comprice ?? '').trim(),
    regularPrice: (o.regular ?? '').trim(),
    discountPercent: o.displayedDiscount ?? null,
    condition: (o.condition ?? '').trim(),
    requiresMembership: !!o.requiresMembershipCard,
    origin: p.origin || null,
    category: p.mainCategory?.name ?? 'Övrigt',
    subCategory: p.subCategory?.name ?? null,
    validFrom: toDate(o.validFrom),
    validTo: toDate(o.validTo),
    storeName: store.name,
    storeKey: store.storeKey
  };
}

/** Fetches all current offers for one store. */
export async function fetchStoreOffers(store: Store): Promise<Offer[]> {
  const data = await fetchJSON<{ storeName?: string; offers?: ApiOffer[] }>(
    `/api/v1/stores/${encodeURIComponent(store.storeKey)}/offers`
  );
  return (data.offers ?? []).map(o => mapOffer(o, store));
}

export interface NearbyStore {
  id: number;
  key: string;
  name: string;
  chainName: string;
  offerCount: number;
  dist: string;
}

/** Lists stores near a coordinate (used to find storeKeys). */
export async function findStores(lat: number, lon: number, limit = 30): Promise<NearbyStore[]> {
  return fetchJSON<NearbyStore[]>(`/api/v1/stores?lat=${lat}&lon=${lon}&limit=${limit}`);
}

/** Fetches offers for all configured stores, with a 1-hour cache. */
export async function scrapeOffers(stores: Store[]): Promise<{ offers: Offer[]; categories: Category[] }> {
  const storesKey = stores.map(s => s.storeKey).join(',');
  if (cache && cache.storesKey === storesKey && Date.now() - cache.timestamp < CACHE_TTL) {
    console.error('[Cache] Using cached data');
    return { offers: cache.offers, categories: cache.categories };
  }

  if (inFlight && inFlight.storesKey === storesKey) return inFlight.promise;
  const promise = fetchAll(stores, storesKey).finally(() => { inFlight = null; });
  inFlight = { storesKey, promise };
  return promise;
}

async function fetchAll(stores: Store[], storesKey: string): Promise<{ offers: Offer[]; categories: Category[] }> {
  console.error('[Scraper] Fetching fresh data from matpriskollen.se');
  const results = await Promise.allSettled(stores.map(fetchStoreOffers));

  const offers: Offer[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      offers.push(...r.value);
      console.error(`[Scraper] ${stores[i].name}: ${r.value.length} offers`);
    } else {
      errors.push(`${stores[i].name}: ${r.reason}`);
      console.error(`[Scraper] ${stores[i].name} failed:`, r.reason);
    }
  });

  if (errors.length === stores.length && stores.length > 0) {
    if (cache) {
      console.error('[Scraper] All stores failed, returning stale cache');
      return { offers: cache.offers, categories: cache.categories };
    }
    throw new Error(`Failed to fetch offers. ${errors.join('; ')}`);
  }

  const counts = new Map<string, number>();
  for (const o of offers) counts.set(o.category, (counts.get(o.category) ?? 0) + 1);
  const categories = [...counts.entries()]
    .map(([name, offerCount]) => ({ name, offerCount }))
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'));

  cache = { offers, categories, timestamp: Date.now(), storesKey };
  return { offers, categories };
}

export function clearCache(): void {
  cache = null;
}
