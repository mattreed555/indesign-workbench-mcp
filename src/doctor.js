#!/usr/bin/env node
// Checks the whole chain, step by step, without changing any document: npm run doctor
import { createBridge } from './bridges/index.js';
import { loadConfig } from './config.js';
import { Engine } from './engine.js';

try {
  const config = loadConfig();
  const bridge = createBridge();
  console.log(`Node ${process.version} on ${process.platform}, bridge: ${bridge.name}`);
  console.log(`Allowed folders: ${config.folders.join(', ')}`);
  console.log(`Units: ${config.units}, run_script: ${config.allowScripts ? 'on' : 'off'}`);
  const started = Date.now();
  const status = await new Engine(bridge, config).run({ file: 'documents', fn: 'getStatus' });
  console.log(`OK: InDesign ${status.indesign_version} answered in ${Date.now() - started} ms, ${status.documents.length} document(s) open.`);
} catch (e) {
  console.error(`PROBLEM: ${e.code ?? 'ERROR'}: ${e.message}`);
  process.exitCode = 1;
}
