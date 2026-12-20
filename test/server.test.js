// End-to-end check over stdio. Makes no network requests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const serverPath = fileURLToPath(new URL('../dist/index.js', import.meta.url));

async function connect(env) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    env: { PATH: process.env.PATH ?? '', ...env },
    stderr: 'ignore'
  });
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(transport);
  return client;
}

test('server lists its tools and explains missing configuration', async () => {
  // A config path with an empty list gives a server with no stores.
  const client = await connect({ MATPRISKOLLEN_CONFIG: fileURLToPath(new URL('./fixtures/empty.json', import.meta.url)) });
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name).sort(), ['find_stores', 'get_categories', 'get_offers', 'list_stores']);
    for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true, t.name);

    const offers = await client.callTool({ name: 'get_offers', arguments: {} });
    assert.equal(offers.isError, true);
    assert.match(offers.content[0].text, /No stores are configured/);

    const find = await client.callTool({ name: 'find_stores', arguments: {} });
    assert.equal(find.isError, true);
    assert.match(find.content[0].text, /postalCode/);
  } finally {
    await client.close();
  }
});
