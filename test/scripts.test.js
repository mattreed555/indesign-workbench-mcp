import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as acorn from 'acorn';
import { buildScript } from '../src/engine.js';
import { TOOLS } from '../src/server.js';

const files = [...new Set(TOOLS.map((t) => t.file).filter(Boolean))];

function walk(node, visit) {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const value of Object.values(node)) if (value && typeof value === 'object') walk(value, visit);
}

for (const file of files) {
  test(`${file}.jsx is valid ExtendScript`, () => {
    const source = buildScript({ file, fn: 'x' });
    const missing = new Set(['trim', 'forEach', 'map', 'filter', 'some', 'every', 'reduce', 'bind', 'startsWith', 'endsWith', 'includes', 'padStart']);
    walk(acorn.parse(source, { ecmaVersion: 3 }), (n) => {
      if (n.type === 'MemberExpression' && !n.computed) assert.ok(!missing.has(n.property.name), `uses .${n.property.name}`);
      if (n.type === 'Identifier') assert.notEqual(n.name, 'JSON');
      if (n.type === 'ConditionalExpression' && n.alternate.type === 'ConditionalExpression') {
        assert.match(source.slice(0, n.alternate.start), /\(\s*$/, 'nested ternary needs parentheses');
      }
    });
  });
}

test('every tool points at a function that exists', () => {
  for (const t of TOOLS.filter((x) => x.file)) {
    const source = fs.readFileSync(new URL(`../src/jsx/${t.file}.jsx`, import.meta.url), 'utf8');
    assert.ok(source.includes(`function ${t.fn}(`), `${t.name} -> ${t.fn}`);
  }
});

test('tool names are unique and only read-only tools skip the undo step without a reason', () => {
  assert.equal(new Set(TOOLS.map((t) => t.name)).size, TOOLS.length);
  const noUndo = TOOLS.filter((t) => !t.readOnly && !t.undo).map((t) => t.name).sort();
  assert.deepEqual(noUndo, ['close_document', 'create_document', 'export_epub', 'export_images', 'export_pdf', 'go_to_page',
    'open_document', 'package_document', 'save_document', 'undo']);
});
