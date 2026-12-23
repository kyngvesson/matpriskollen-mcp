// The offer cache, with a fake matpriskollen.se and a fake clock. Each test uses its own store keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getOffers } from '../dist/api.js';

const HOUR = 60 * 60 * 1000;

/** down: request paths (or parts of them) that fail. */
function fake(t) {
  const site = { down: new Set(), requests: 0, now: Date.UTC(2026, 11, 23) };
  t.mock.method(console, 'error', () => {});
  t.mock.method(Date, 'now', () => site.now);
  t.mock.method(globalThis, 'fetch', async url => {
    site.requests++;
    const path = new URL(url).pathname;
    if ([...site.down].some(d => path.endsWith(d))) return new Response('', { status: 503 });
    const key = path.split('/')[4];
    return Response.json(path.endsWith('/offers') ? { offers: [{ price: '10', product: { name: `Vara ${key}` } }] } : { name: `Butik ${key}` });
  });
  return site;
}
const names = r => r.offers.map(o => o.productName);

test('a store that fails keeps its earlier offers, says so, and is tried again at once', async t => {
  const site = fake(t);
  const stores = [{ storeKey: 'a1', name: 'A' }, { storeKey: 'b1', name: 'B' }];
  assert.deepEqual((await getOffers(stores)).problems, []);
  site.now += HOUR + 1;
  site.down.add('b1/offers');
  const partial = await getOffers(stores);
  assert.deepEqual(names(partial), ['Vara a1', 'Vara b1']);
  assert.match(partial.problems.join(), /^B: could not be refreshed.*60 minutes ago$/);
  site.down.clear();
  const before = site.requests;
  assert.deepEqual((await getOffers(stores)).problems, []);
  assert.equal(site.requests - before, 1); // only B was fetched
});

test('a store that has never answered is reported as missing', async t => {
  const site = fake(t);
  site.down.add('b2/offers');
  const r = await getOffers([{ storeKey: 'a2', name: 'A' }, { storeKey: 'b2', name: 'B' }]);
  assert.deepEqual(names(r), ['Vara a2']);
  assert.match(r.problems.join(), /^B: .*missing$/);
});

test('with nothing to show it throws, and old offers are better than nothing', async t => {
  const site = fake(t);
  const stores = [{ storeKey: 'a3', name: 'A' }];
  site.down.add('a3/offers');
  await assert.rejects(getOffers(stores), /Failed to fetch offers. A: /);
  site.down.clear();
  await getOffers(stores);
  site.now += HOUR + 1;
  site.down.add('a3/offers');
  assert.deepEqual(names(await getOffers(stores)), ['Vara a3']);
});

test('offers are cached for an hour and simultaneous calls share a request', async t => {
  const site = fake(t);
  const stores = [{ storeKey: 'a4', name: 'A' }];
  await Promise.all([getOffers(stores), getOffers(stores)]);
  site.now += HOUR - 1;
  await getOffers(stores);
  assert.equal(site.requests, 1);
});

test('a failed name lookup does not hide the offers', async t => {
  const site = fake(t);
  site.down.add('stores/a5');
  const r = await getOffers([{ storeKey: 'a5' }]);
  assert.deepEqual(names(r), ['Vara a5']);
  assert.equal(r.offers[0].storeName, 'a5');
});
