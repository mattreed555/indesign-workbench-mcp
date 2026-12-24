// Runs the real PowerShell script with InDesign itself replaced by a fake object.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createBridge } from '../src/bridges/index.js';
import { WindowsBridge } from '../src/bridges/windows.js';

const shell = [process.env.TEST_POWERSHELL, 'powershell.exe', 'pwsh'].filter(Boolean)
  .find((c) => spawnSync(c, ['-NoProfile', '-Command', 'exit 0']).status === 0);
const options = { skip: shell ? false : 'PowerShell is not available' };
const script = fileURLToPath(new URL('../src/bridges/run-indesign.ps1', import.meta.url)).replaceAll("'", "''");

function bridge({ running = true, connect = '', doScript }) {
  const fake = `
    function Get-Process { ${running ? "'InDesign'" : ''} }
    function New-Object { param($ComObject) ${connect}
      $o = [pscustomobject]@{}
      Add-Member -InputObject $o -MemberType ScriptMethod -Name DoScript -Value { param($source, $language) ${doScript} }
      $o }
    & '${script}'
    exit $LASTEXITCODE`;
  return new WindowsBridge({ command: shell, commandArgs: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', fake] });
}
const run = (b, source = 'x', timeoutMs = 30_000) => b.execute(source, { timeoutMs });

test('sends the script as JavaScript and returns the result', options, async () => {
  const big = '"\\u0131"; $x `n \'quote\'\n'.repeat(20_000);
  const out = await run(bridge({ doScript: 'return "$language|$($source.Length)|$($source.Substring(0, 12))"' }), big);
  assert.equal(out, `1246973031|${big.length}|"\\u0131"; $x`);
});
test('InDesign not running', options, () => assert.rejects(run(bridge({ running: false, doScript: '' })), { code: 'NOT_RUNNING' }));
test('cannot connect', options, () => assert.rejects(run(bridge({ connect: "throw 'denied'", doScript: '' })), { code: 'CONNECT_FAILED', message: /denied/ }));
test('script error', options, () => assert.rejects(run(bridge({ doScript: "throw 'boom'" })), { code: 'SCRIPT_FAILED', message: /boom/ }));
test('a hung call ends', options, async () => {
  const started = Date.now();
  await assert.rejects(run(bridge({ doScript: 'Start-Sleep 25' }), 'x', 3000), { code: 'TIMEOUT' });
  assert.ok(Date.now() - started < 15_000);
});
test('PowerShell missing', () => assert.rejects(run(new WindowsBridge({ command: 'no-such-shell' })), { code: 'BRIDGE_UNAVAILABLE' }));
test('other platforms get a clear message', () => assert.rejects(run(createBridge('darwin')), { code: 'UNSUPPORTED_PLATFORM' }));
