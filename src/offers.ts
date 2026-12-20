// Pure functions for turning API data into offers, filtering and formatting them.
import type { ApiOffer, Category, NearbyStore, Offer, OfferFilter } from './types.js';

/** Parses the first number in strings like "11,90/frp", "2 för 40,00" or "1 299,00/st". */
export function parsePrice(text: string): number | null {
  const m = /(\d+(?:[,.]\d+)?)/.exec(text.replace(/(\d)\s(?=\d{3}\b)/g, '$1'));
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

/** Formats a Unix timestamp (seconds) as a Stockholm-local YYYY-MM-DD date. */
export function toDate(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) return '';
  return new Date(unixSeconds * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
}

export function mapOffer(o: ApiOffer, storeName: string, storeKey: string): Offer {
  const p = o.product ?? {};
  const brand = typeof p.brand === 'string' ? p.brand : p.brand?.name;
  const priceText = (o.price ?? '').trim();
  return {
    productName: (p.name || o.description || '').trim(),
    brand: brand?.trim() || null,
    volume: (o.volume ?? '').trim(),
    price: parsePrice(priceText),
    priceText,
    comparisonPrice: (o.comprice ?? '').trim(),
    regularPrice: (o.regular ?? '').trim(),
    discountPercent: o.displayedDiscount || null,
    condition: (o.condition ?? '').trim(),
    requiresMembership: !!o.requiresMembershipCard,
    origin: p.origin?.trim() || null,
    category: p.mainCategory?.name || 'Övrigt',
    subCategory: p.subCategory?.name || null,
    validFrom: toDate(o.validFrom),
    validTo: toDate(o.validTo),
    storeName,
    storeKey
  };
}

export function countCategories(offers: Offer[]): Category[] {
  const counts = new Map<string, number>();
  for (const o of offers) counts.set(o.category, (counts.get(o.category) ?? 0) + 1);
  return [...counts.entries()]
    .map(([name, offerCount]) => ({ name, offerCount }))
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
}

export function filterOffers(offers: Offer[], filter: OfferFilter): Offer[] {
  let result = offers;

  if (filter.stores?.length) {
    const wanted = filter.stores.map(s => s.toLowerCase());
    result = result.filter(o =>
      wanted.some(w => o.storeKey.toLowerCase() === w || o.storeName.toLowerCase().includes(w))
    );
  }

  if (filter.categories?.length) {
    const wanted = filter.categories.map(c => c.toLowerCase());
    result = result.filter(o => wanted.includes(o.category.toLowerCase()));
  }

  if (filter.search) {
    const q = filter.search.toLowerCase();
    result = result.filter(o =>
      [o.productName, o.brand, o.subCategory].some(f => f?.toLowerCase().includes(q))
    );
  }

  return result;
}

export function formatOffer(o: Offer): string {
  const name = [o.brand, o.productName].filter(Boolean).join(' ') + (o.volume ? ` (${o.volume})` : '');
  const prices = [o.priceText];
  if (o.comparisonPrice) prices.push(`jmf ${o.comparisonPrice}`);
  if (o.regularPrice) prices.push(`ord. ${o.regularPrice}`);
  if (o.discountPercent) prices.push(`-${o.discountPercent}%`);

  const details: string[] = [];
  if (o.condition) details.push(o.condition);
  else if (o.requiresMembership) details.push('Requires membership card');
  if (o.validFrom || o.validTo) details.push(`valid ${o.validFrom}–${o.validTo}`);
  if (o.origin) details.push(`origin: ${o.origin}`);

  let line = `- **${name}** at ${o.storeName}: ${prices.join(', ')}`;
  if (details.length) line += `\n  - ${details.join(' · ')}`;
  return line;
}

export function formatOffers(offers: Offer[]): string {
  if (offers.length === 0) return 'No offers found matching the criteria.';

  const byCategory = new Map<string, Offer[]>();
  for (const o of offers) {
    const list = byCategory.get(o.category) ?? [];
    list.push(o);
    byCategory.set(o.category, list);
  }

  const sections = [...byCategory.keys()]
    .sort((a, b) => a.localeCompare(b, 'sv'))
    .map(category => {
      const list = byCategory.get(category)!;
      return `## ${category} (${list.length} offers)\n\n${list.map(formatOffer).join('\n')}`;
    });

  return `Found ${offers.length} offers across ${byCategory.size} categories:\n\n${sections.join('\n\n')}\n`;
}

export function formatNearbyStores(stores: NearbyStore[]): string {
  if (stores.length === 0) return 'No stores found.';
  return stores
    .map(s => `- ${s.name} (${s.chainName}): storeKey ${s.key}, ${s.dist} km, ${s.offerCount} offers`)
    .join('\n');
}
