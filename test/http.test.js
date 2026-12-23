// End-to-end check of HTTP mode. Makes no requests to matpriskollen.se.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const serverPath = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const emptyConfig = fileURLToPath(new URL('./fixtures/empty.json', import.meta.url));

async function freePort() {
  const srv = createServer().listen(0, '127.0.0.1');
  await once(srv, 'listening');
  const { port } = srv.address();
  srv.close();
  return port;
}

async function startServer(env, args = []) {
  const child = spawn(process.execPath, [serverPath, ...args], {
    env: { PATH: process.env.PATH ?? '', MATPRISKOLLEN_CONFIG: emptyConfig, ...env },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  // Wait for the "Listening on" log line.
  let log = '';
  for await (const chunk of child.stderr) {
    log += chunk;
    if (log.includes('Listening on')) break;
  }
  return { child, log };
}

test('HTTP mode serves MCP, a health check and rejects other routes', async () => {
  const port = await freePort();
  const { child } = await startServer({ PORT: String(port), MCP_PATH: 'tools' });
  const base = `http://127.0.0.1:${port}`;
  try {
    assert.deepEqual(await (await fetch(`${base}/health`)).json(), { status: 'ok' });
    assert.equal((await fetch(`${base}/mcp`)).status, 404); // custom path in use
    assert.equal((await fetch(`${base}/tools`)).status, 405); // GET is not supported when stateless

    // Two clients in a row, to check that each request gets a fresh server.
    for (let i = 0; i < 2; i++) {
      const client = new Client({ name: 'test', version: '0.0.0' });
      await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/tools`)));
      const { tools } = await client.listTools();
      assert.equal(tools.length, 4);
      const result = await client.callTool({ name: 'get_offers', arguments: {} });
      assert.match(result.content[0].text, /No stores are configured/);
      await client.close();
    }
  } finally {
    child.kill('SIGTERM');
    await once(child, 'exit');
  }
});

/** Sends the path as is; fetch would normalise or reject it. */
async function rawStatus(port, path) {
  const req = request({ host: '127.0.0.1', port, path }).end();
  const [res] = await once(req, 'response');
  res.resume();
  return res.statusCode;
}

test('a malformed request target gets 400 and the server keeps running', async () => {
  const port = await freePort();
  const { child } = await startServer({ PORT: String(port) });
  try {
    for (const path of ['//', 'http://[', '//:0']) assert.equal(await rawStatus(port, path), 400, path);
    assert.equal(await rawStatus(port, '/health'), 200);
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await once(child, 'exit');
    }
  }
});

test('--http flag takes a port', async () => {
  const port = await freePort();
  const { child, log } = await startServer({}, ['--http', String(port)]);
  try {
    assert.match(log, new RegExp(`http://127\\.0\\.0\\.1:${port}/mcp`));
  } finally {
    child.kill('SIGTERM');
    await once(child, 'exit');
  }
});
