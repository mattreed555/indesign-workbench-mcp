import os from 'node:os';
import path from 'node:path';

export function loadConfig(env = process.env) {
  const units = env.INDESIGN_MCP_UNITS || 'mm';
  if (!['mm', 'in', 'pt'].includes(units)) throw new Error(`INDESIGN_MCP_UNITS must be mm, in or pt, not "${units}"`);
  return {
    units,
    allowScripts: ['1', 'true'].includes((env.INDESIGN_MCP_ALLOW_SCRIPTS || '').toLowerCase()),
    folders: env.INDESIGN_MCP_FOLDERS
      ? env.INDESIGN_MCP_FOLDERS.split(path.delimiter).map((s) => s.trim()).filter(Boolean)
      : [os.homedir()],
  };
}
