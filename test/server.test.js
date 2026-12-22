import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { MockBridge } from './mock-indesign.js';

async function start(config = {}) {
  const bridge = new MockBridge();
  const server = createServer({ bridge, config: { units: 'mm', allowScripts: false, folders: [os.tmpdir()], ...config } });
  const client = new Client({ name: 'test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = r.content.at(-1).text;
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { error: !!r.isError, data };
  };
  return { bridge, client, call };
}
const box = { x: 10, y: 20, width: 100, height: 50 };

test('successful results reach the assistant', async () => {
  const { call } = await start();
  const { data } = await call('get_status');
  assert.equal(data.documents[0].name, 'demo.indd');
  assert.equal(data.current_page, 1);
});

test('awkward text survives unchanged and cannot escape into code', async () => {
  const { call, bridge } = await start();
  const text = 'He said "hi" \\ `${1}` Yay\u0131nlar\u0131 \u{1F600} \u2028 "); app.quit(); ("\nnext';
  const { data } = await call('create_text_frame', { page: 1, box, text });
  assert.match(bridge.lastSource, /^[\x00-\x7e]*$/);
  const items = await call('list_items', { page: 1 });
  assert.equal(items.data.items[0].id, data.frame.id);
  assert.equal(bridge.doc.pageItems.itemByID(data.frame.id).contents, text.replace('\n', '\r'));
});

test('positions are relative to the page, also on the right half of a spread', async () => {
  const { call, bridge } = await start();
  const { data } = await call('create_text_frame', { page: 2, box, text: 'x', size: 12 });
  assert.deepEqual([...bridge.doc.pageItems.itemByID(data.frame.id).geometricBounds], [20, 220, 70, 320]);
  assert.deepEqual(data.frame.box, box);
  assert.ok(bridge.log.includes('size 12pt'));
});

test('a tool that fails halfway is rolled back', async () => {
  const { call, bridge } = await start();
  const r = await call('create_text_frame', { page: 1, box, text: 'x', color: 'No Such Swatch' });
  assert.ok(r.error);
  assert.match(r.data.message, /No Such Swatch.*undone/);
  assert.ok(bridge.log.includes('undo Create text frame'));
});

test('a tool that fails before changing anything does not undo the user\'s work', async () => {
  const { call, bridge } = await start();
  await call('create_text_frame', { page: 1, box, text: 'keep me' });
  const r = await call('create_text_frame', { page: 9, box, text: 'x' });
  assert.equal(r.data.error, 'PAGE_NOT_FOUND');
  assert.ok(!bridge.log.some((l) => l.startsWith('undo')));
});

test('unsaved changes really block closing', async () => {
  const { call, bridge } = await start();
  bridge.doc.modified = true;
  const refused = await call('close_document');
  assert.equal(refused.data.error, 'UNSAVED_CHANGES');
  assert.deepEqual(bridge.log, []);
  assert.equal((await call('get_status')).error, false, 'server still answers');
  assert.equal((await call('close_document', { unsaved_changes: 'discard' })).data.closed, 'demo.indd');
  assert.deepEqual(bridge.log, ['close NO']);
});

test("the user's script preferences are restored, also after an error", async () => {
  const { call, bridge } = await start();
  await call('delete_item', { item_id: 1 });
  assert.deepEqual(bridge.app.scriptPreferences, { measurementUnit: 'user unit', userInteractionLevel: 'user level' });
});

test('exports refuse to overwrite and to leave the allowed folders, without calling InDesign', async () => {
  const { call, bridge } = await start();
  const existing = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'idw-')), 'a.pdf');
  fs.writeFileSync(existing, 'x');
  assert.equal((await call('export_pdf', { path: existing })).data.error, 'FILE_EXISTS');
  assert.equal((await call('export_pdf', { path: path.resolve('/elsewhere/a.pdf') })).data.error, 'PATH_NOT_ALLOWED');
  assert.equal((await call('place_image', { path: existing, page: 1 })).data.error, 'BAD_ARGUMENTS');
  assert.equal(bridge.lastSource, undefined);
});

test('run_script exists only when switched on', async () => {
  const names = async (c) => (await c.client.listTools()).tools.map((t) => t.name);
  assert.ok(!(await names(await start())).includes('run_script'));
  const on = await start({ allowScripts: true });
  assert.ok((await names(on)).includes('run_script'));
  const { data } = await on.call('run_script', { code: 'return { name: doc.name, twice: args.n * 2 };', args: { n: 21 } });
  assert.deepEqual(data, { name: 'demo.indd', twice: 42 });
  assert.equal((await on.call('run_script', { code: 'return nope.x;' })).data.error, 'INDESIGN_ERROR');
});

test('calls run one at a time, and one failure does not block the next', async () => {
  const { call, bridge } = await start();
  let active = 0, most = 0;
  const original = bridge.execute.bind(bridge);
  bridge.execute = async (src) => {
    most = Math.max(most, ++active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    return original(src);
  };
  const results = await Promise.all([call('delete_item', { item_id: 1 }), call('get_status'), call('get_status')]);
  assert.equal(most, 1);
  assert.deepEqual(results.map((r) => r.error), [true, false, false]);
});
