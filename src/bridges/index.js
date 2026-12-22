import { ToolError } from '../errors.js';
import { WindowsBridge } from './windows.js';

/**
 * A bridge is the only platform-specific part of this project. It is an object with
 *   name: string
 *   execute(source: string, { timeoutMs: number }): Promise<string>
 * where `source` is ASCII ExtendScript and the result is the value of its last expression.
 *
 * To support macOS, add ./macos.js with that shape (osascript, `do script ... language javascript`)
 * and return it below. Nothing in src/tools or src/jsx should need to change.
 */
export function createBridge(platform = process.platform) {
  if (platform === 'win32') return new WindowsBridge();
  return {
    name: 'unsupported',
    async execute() {
      throw new ToolError('UNSUPPORTED_PLATFORM', `Only Windows is supported so far (this is "${platform}").`);
    },
  };
}
