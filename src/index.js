#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createBridge } from './bridges/index.js';
import { loadConfig } from './config.js';
import { createServer } from './server.js';

const server = createServer({ bridge: createBridge(), config: loadConfig() });
await server.connect(new StdioServerTransport());
console.error('Workbench for InDesign MCP server is ready.');
