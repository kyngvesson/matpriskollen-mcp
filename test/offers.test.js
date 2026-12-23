import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countCategories,
  filterOffers,
  formatOffer,
  formatOffers,
  mapOffer,
  toDate
} from '../dist/offers.js';

// Trimmed copy of a real /api/v1/stores/{key}/offers entry.
const apiOffer = {
  price: '59,90/frp',
  comprice: '59,90/kg',
  regular: '74,90/frp',
  displayedDiscount: 20,
  condition: 'Gäller endast med Lidl Plus-appen.',
  description: '',
  volume: '1 kg',
  requiresMembershipCard: true,
  validFrom: 1797202800,
  validTo: 1797807599,
  product: {
    name: 'Valnötter Grenoble m. skal ',
    origin: 'Frankrike',
    brand: null,
    mainCategory: { name: 'Skafferi' },
    subCategory: { name: 'Nötter' }
  }
};

const KEY = 'bbc399d2-bec0-433a-b212-d1efb9ead7ed';

test('toDate uses Stockholm time', () => {
  // 2026-12-13T23:00:00Z is midnight on the 14th in Stockholm.
  assert.equal(toDate(Date.UTC(2026, 11, 13, 23) / 1000), '2026-12-14');
  assert.equal(toDate(undefined), '');
});

test('mapOffer maps API fields', () => {
  const o = mapOffer(apiOffer, 'Lidl Medborgarplatsen', KEY);
  assert.deepEqual(o, {
    productName: 'Valnötter Grenoble m. skal',
    brand: null,
    volume: '1 kg',
    priceText: '59,90/frp',
    comparisonPrice: '59,90/kg',
    regularPrice: '74,90/frp',
    discountPercent: 20,
    condition: 'Gäller endast med Lidl Plus-appen.',
    requiresMembership: true,
    origin: 'Frankrike',
    category: 'Skafferi',
    subCategory: 'Nötter',
    validFrom: '2026-12-14',
    validTo: '2026-12-20',
    storeName: 'Lidl Medborgarplatsen',
    storeKey: KEY
  });
});

test('mapOffer tolerates missing fields', () => {
  const o = mapOffer({ price: '10,00/st', product: { brand: { name: 'ICA' } } }, 'ICA', KEY);
  assert.equal(o.brand, 'ICA');
  assert.equal(o.category, 'Övrigt');
  assert.equal(o.productName, '');
  assert.equal(o.discountPercent, null);
});

const offers = [
  mapOffer(apiOffer, 'Lidl Medborgarplatsen', KEY),
  mapOffer(
    { price: '89,00/kg', product: { name: 'Kycklinglårfilé', brand: { name: 'ICA' }, mainCategory: { name: 'Kött' } } },
    'ICA Supermarket Pelikan',
    'bcf04db4-8823-42a9-9533-d92feda8e7a9'
  )
];

test('filterOffers by store name, storeKey, category and search', () => {
  assert.equal(filterOffers(offers, {}).length, 2);
  assert.equal(filterOffers(offers, { stores: ['lidl'] })[0].storeName, 'Lidl Medborgarplatsen');
  assert.equal(filterOffers(offers, { stores: [KEY.toUpperCase()] }).length, 1);
  assert.equal(filterOffers(offers, { categories: ['kött'] })[0].productName, 'Kycklinglårfilé');
  assert.equal(filterOffers(offers, { search: 'NÖTTER' }).length, 1); // matches subcategory
  assert.equal(filterOffers(offers, { search: 'ica' }).length, 1); // matches brand
  assert.equal(filterOffers(offers, { stores: ['lidl'], categories: ['Kött'] }).length, 0);
});

test('countCategories sorts in Swedish order', () => {
  const cats = countCategories([...offers, offers[1]]);
  assert.deepEqual(cats, [
    { name: 'Kött', offerCount: 2 },
    { name: 'Skafferi', offerCount: 1 }
  ]);
});

test('formatOffer includes prices and conditions', () => {
  assert.equal(
    formatOffer(offers[0]),
    '- **Valnötter Grenoble m. skal (1 kg)** at Lidl Medborgarplatsen: 59,90/frp, jmf 59,90/kg, ord. 74,90/frp, -20%\n' +
      '  - Gäller endast med Lidl Plus-appen. · Requires membership card · valid 2026-12-14–2026-12-20 · origin: Frankrike'
  );
});

test('formatOffer shows the membership requirement next to another condition', () => {
  const o = mapOffer({ price: '10,00/st', condition: 'Max 2 per hushåll', requiresMembershipCard: true }, 'ICA', KEY);
  assert.match(formatOffer(o), /Max 2 per hushåll · Requires membership card/);
});

test('formatOffers groups by category', () => {
  const out = formatOffers(offers);
  assert.match(out, /^Found 2 offers across 2 categories/);
  assert.ok(out.indexOf('## Kött (1 offers)') < out.indexOf('## Skafferi (1 offers)'));
  assert.equal(formatOffers([]), 'No offers found matching the criteria.');
});
