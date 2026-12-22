import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';
import { parseInline, parseMarkdown } from '../src/markdown.js';
import { parsePages, toInDesignRange } from '../src/pages.js';
import { Paths } from '../src/paths.js';

test('markdown blocks', () => {
  const kinds = parseMarkdown('# One\nplain\nwrapped\n\n- a\n- b\n3. c\n> q\n###### six').map((b) => [b.kind, b.runs.map((r) => r.text).join('')]);
  assert.deepEqual(kinds, [['h1', 'One'], ['body', 'plain wrapped'], ['bullet', 'a'], ['bullet', 'b'], ['number', 'c'], ['quote', 'q'], ['h6', 'six']]);
});

test('markdown emphasis, including mixed, nested and literal characters', () => {
  const show = (s) => parseInline(s).map((r) => (r.bold ? 'B' : '') + (r.italic ? 'I' : '') + ':' + r.text);
  assert.deepEqual(show('a **b** and *c*'), [':a ', 'B:b', ': and ', 'I:c']);
  assert.deepEqual(show('**b *both* b**'), ['B:b ', 'BI:both', 'B: b']);
  assert.deepEqual(show('***x***'), ['BI:x']);
  assert.deepEqual(show('2 * 3 * 4, my_file_name, \\*no\\*'), [':2 * 3 * 4, my_file_name, *no*']);
});

test('page ranges', () => {
  assert.deepEqual(parsePages('1-3, 5,3', 5), [1, 2, 3, 5]);
  assert.equal(toInDesignRange([1, 4]), '+1,+4');
  for (const bad of ['', '0', '3-1', 'a', '1-']) assert.throws(() => parsePages(bad, 5), { code: 'BAD_PAGES' });
  assert.throws(() => parsePages('6', 5), { code: 'PAGE_NOT_FOUND' });
});

test('paths stay inside the allowed folders', (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'idw-')));
  const allowed = path.join(root, 'ok');
  fs.mkdirSync(allowed);
  fs.mkdirSync(path.join(root, 'ok-not'));
  const paths = new Paths([allowed]);
  assert.equal(paths.output(path.join(allowed, 'new.pdf'), { extension: '.pdf' }), path.join(allowed, 'new.pdf'));
  for (const bad of [path.join(allowed, '..', 'x.pdf'), path.join(root, 'ok-not', 'x.pdf')]) {
    assert.throws(() => paths.check(bad), { code: 'PATH_NOT_ALLOWED' });
  }
  assert.throws(() => paths.check('relative.pdf'), { code: 'BAD_PATH' });
  assert.throws(() => paths.output(path.join(allowed, 'x.exe'), { extension: '.pdf' }), { code: 'BAD_PATH' });
  try {
    fs.symlinkSync(root, path.join(allowed, 'link'), 'junction');
  } catch {
    return t.diagnostic('cannot create links here');
  }
  assert.throws(() => paths.check(path.join(allowed, 'link', 'x.pdf')), { code: 'PATH_NOT_ALLOWED' });
});

test('settings', () => {
  const c = loadConfig({ INDESIGN_MCP_FOLDERS: ['/a', '/b'].join(path.delimiter), INDESIGN_MCP_ALLOW_SCRIPTS: 'true', INDESIGN_MCP_UNITS: 'in' });
  assert.deepEqual(c, { units: 'in', allowScripts: true, folders: ['/a', '/b'] });
  assert.throws(() => loadConfig({ INDESIGN_MCP_UNITS: 'feet' }));
});
