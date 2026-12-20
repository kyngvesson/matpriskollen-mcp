import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadStores } from '../dist/config.js';

const A = 'bcf04db4-8823-42a9-9533-d92feda8e7a9';
const B = 'bbc399d2-bec0-433a-b212-d1efb9ead7ed';

function tempConfig(content) {
  const path = join(mkdtempSync(join(tmpdir(), 'mpk-')), 'config.json');
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
  return path;
}

test('MATPRISKOLLEN_STORES takes comma-separated keys', async () => {
  const { stores, source } = await loadStores({ MATPRISKOLLEN_STORES: ` ${A} , ${B},` });
  assert.equal(source, 'MATPRISKOLLEN_STORES');
  assert.deepEqual(stores, [
    { storeKey: A, name: undefined },
    { storeKey: B, name: undefined }
  ]);
});

test('MATPRISKOLLEN_STORES wins over MATPRISKOLLEN_CONFIG', async () => {
  const path = tempConfig([{ storeKey: B, name: 'Lidl' }]);
  const { stores } = await loadStores({ MATPRISKOLLEN_STORES: A, MATPRISKOLLEN_CONFIG: path });
  assert.equal(stores[0].storeKey, A);
});

test('MATPRISKOLLEN_CONFIG reads a config file', async () => {
  const path = tempConfig([{ storeKey: B, name: ' Lidl ' }, { storeKey: A }]);
  const { stores, source } = await loadStores({ MATPRISKOLLEN_CONFIG: path });
  assert.equal(source, path);
  assert.deepEqual(stores, [
    { storeKey: B, name: 'Lidl' },
    { storeKey: A, name: undefined }
  ]);
});

test('rejects invalid store keys and shapes', async () => {
  await assert.rejects(loadStores({ MATPRISKOLLEN_STORES: '711' }), /storeKey/);
  await assert.rejects(loadStores({ MATPRISKOLLEN_CONFIG: tempConfig({ storeKey: A }) }), /JSON array/);
  await assert.rejects(loadStores({ MATPRISKOLLEN_CONFIG: tempConfig([{ storeId: '711' }]) }), /store #1/);
  await assert.rejects(loadStores({ MATPRISKOLLEN_CONFIG: '/nonexistent/config.json' }), /not found/);
});
