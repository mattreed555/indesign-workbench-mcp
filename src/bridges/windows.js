import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ToolError } from '../errors.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'run-indesign.ps1');

const HINTS = {
  NOT_RUNNING: 'InDesign is not running. Ask the user to open it, then try again.',
  CONNECT_FAILED:
    'Could not connect to InDesign. It must run under the same Windows user as this server, and neither (or both) as administrator.',
  SCRIPT_FAILED: 'InDesign could not run the script. A dialog may be open in InDesign, or it may be busy.',
};

/** Talks to InDesign through COM. One PowerShell process per call, so a hung call can always be ended. */
export class WindowsBridge {
  name = 'windows-com';

  constructor({ command = 'powershell.exe', commandArgs, progId = 'InDesign.Application' } = {}) {
    this.command = command;
    this.commandArgs = commandArgs ?? [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-ProgId', progId,
    ];
  }

  /** @returns {Promise<string>} whatever the script evaluated to */
  execute(source, { timeoutMs }) {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, this.commandArgs, { windowsHide: true });
      const out = [];
      const err = [];
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, timeoutMs);
      child.stdout.on('data', (d) => out.push(d));
      child.stderr.on('data', (d) => err.push(d));
      child.stdin.on('error', () => {}); // the exit handler reports the real cause
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(new ToolError('BRIDGE_UNAVAILABLE', `Could not start PowerShell: ${e.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) {
          return reject(new ToolError('TIMEOUT',
            `InDesign did not answer within ${Math.round(timeoutMs / 1000)}s. It may still be working or showing a dialog, ` +
            'so the action may yet complete. Check the document before retrying.'));
        }
        const stderr = Buffer.concat(err).toString('utf8').trim();
        if (code !== 0) {
          const m = stderr.match(/BRIDGE_ERROR:([A-Z_]+):(.*)/);
          return reject(m
            ? new ToolError(m[1], `${HINTS[m[1]] ?? 'InDesign bridge error.'} (${m[2].trim()})`)
            : new ToolError('BRIDGE_FAILED', stderr || `PowerShell exited with code ${code}`));
        }
        resolve(Buffer.concat(out).toString('utf8'));
      });
      child.stdin.end(source, 'ascii');
    });
  }
}
