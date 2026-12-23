// The tools as a client sees them, in memory and with a fake matpriskollen.se.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../dist/tools.js';

const OFFERS = [
  { price: '39,90', product: { name: 'Kycklingfilé', mainCategory: { name: 'Kött' } } },
  { price: '15', product: { name: 'Gurka', mainCategory: { name: 'Grönsaker' } } }
];

/** answers: path → JSON, or a number for an HTTP error. */
async function connect(t, stores, answers) {
  const asked = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async url => {
    const { pathname, searchParams } = new URL(url);
    asked.push({ path: pathname, query: Object.fromEntries(searchParams) });
    const answer = answers[pathname] ?? 404;
    return typeof answer === 'number' ? new Response('', { status: answer }) : Response.json(answer);
  });
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  await createServer(stores).connect(theirs);
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(ours);
  t.after(() => client.close());
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { text: r.content[0].text, isError: r.isError ?? false };
  };
  return { call, asked };
}

test('get_offers returns the offers, and the filters work', async t => {
  const { call } = await connect(t, [{ storeKey: 't1', name: 'Butik' }], { '/api/v1/stores/t1/offers': { offers: OFFERS } });
  const all = await call('get_offers');
  assert.equal(all.isError, false);
  assert.match(all.text, /Kycklingfilé/);
  assert.match(all.text, /Gurka/);
  const some = await call('get_offers', { search: 'kyckling' });
  assert.match(some.text, /Kycklingfilé/);
  assert.doesNotMatch(some.text, /Gurka/);
});

test('an unreachable store is named before the offers of the others', async t => {
  const { call } = await connect(t, [{ storeKey: 't2', name: 'Uppe' }, { storeKey: 't3', name: 'Nere' }],
    { '/api/v1/stores/t2/offers': { offers: OFFERS }, '/api/v1/stores/t3/offers': 503 });
  for (const tool of ['get_offers', 'get_categories']) {
    const r = await call(tool);
    assert.equal(r.isError, false);
    assert.match(r.text, /^Note:\n- Nere: .*missing\n\n/);
  }
});

test('get_categories counts, list_stores looks up missing names', async t => {
  const { call } = await connect(t, [{ storeKey: 't4' }, { storeKey: 't5' }],
    { '/api/v1/stores/t4': { name: 'Hittad' }, '/api/v1/stores/t4/offers': { offers: OFFERS }, '/api/v1/stores/t5/offers': { offers: [] } });
  assert.deepEqual((await call('get_categories')).text.split('\n').sort(), ['- Grönsaker (1)', '- Kött (1)']);
  const stores = (await call('list_stores')).text;
  assert.match(stores, /- Hittad: storeKey t4/);
  assert.match(stores, /storeKey t5/);
});

test('find_stores takes a postcode or a coordinate', async t => {
  const { call, asked } = await connect(t, [], {
    '/api/geo/postal-code': { lat: 59.3, lon: 18.1 },
    '/api/v1/stores': [{ name: 'Nära', key: 'n1' }]
  });
  assert.match((await call('find_stores', { postalCode: '116 46' })).text, /Nära/);
  assert.deepEqual(asked.at(-1).query, { lat: '59.3', lon: '18.1', limit: '20' });
  await call('find_stores', { lat: 1, lon: 2, limit: 3 });
  assert.deepEqual(asked.at(-1).query, { lat: '1', lon: '2', limit: '3' });
  assert.equal((await call('find_stores', { postalCode: '99' })).isError, true);
});
