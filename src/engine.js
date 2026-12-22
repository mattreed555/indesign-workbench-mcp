import fs from 'node:fs';
import { ToolError } from './errors.js';

const JSX = new URL('./jsx/', import.meta.url);
const cache = new Map();
function load(name) {
  if (!cache.has(name)) cache.set(name, fs.readFileSync(new URL(`${name}.jsx`, JSX), 'utf8'));
  return cache.get(name);
}

const toAscii = (s) => s.replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

/** Arguments travel as an escaped data literal, never pasted into code, so no text can break or alter a script. */
export function buildScript({ file, fn, args = {}, undo = null, units = 'mm', body }) {
  const source = body ?? load(file);
  return toAscii(
    `(function () {\n${load('runtime')}\n${source}\n` +
    `return runTool(${fn}, ${JSON.stringify(args)}, ${JSON.stringify({ undo, units })});\n}());`,
  );
}

export class Engine {
  #queue = Promise.resolve();

  constructor(bridge, { units = 'mm' } = {}) {
    this.bridge = bridge;
    this.units = units;
  }

  /** Runs a script in InDesign. Calls are strictly one at a time: InDesign has a single script thread. */
  run(request, { timeoutMs = 60_000 } = {}) {
    const task = this.#queue.then(() => this.#run(request, timeoutMs));
    this.#queue = task.catch(() => {});
    return task;
  }

  async #run(request, timeoutMs) {
    const source = buildScript({ ...request, units: request.args?.units ?? this.units });
    const raw = await this.bridge.execute(source, { timeoutMs });
    let reply;
    try {
      reply = JSON.parse(raw);
    } catch {
      throw new ToolError('BAD_REPLY', `InDesign returned something unexpected: ${raw.slice(0, 200) || '(nothing)'}`);
    }
    if (!reply.ok) {
      const note = reply.rolledBack ? ' The partial change was undone.' : '';
      const line = reply.line ? ` (script line ${reply.line})` : '';
      throw new ToolError(reply.code, reply.message + line + note);
    }
    return reply.data;
  }
}
