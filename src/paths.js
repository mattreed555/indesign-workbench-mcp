import fs from 'node:fs';
import path from 'node:path';
import { ToolError } from './errors.js';

/** Follows links, including for a file that does not exist yet (through its nearest existing folder). */
function realPath(p) {
  const rest = [];
  let current = p;
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) return p;
    rest.unshift(path.basename(current));
    current = parent;
  }
  return path.join(fs.realpathSync(current), ...rest);
}

function isInside(folder, target) {
  const rel = path.relative(folder, target);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}

export class Paths {
  constructor(folders) {
    this.folders = folders;
  }

  check(p) {
    if (!path.isAbsolute(p)) throw new ToolError('BAD_PATH', `Use a full path, not "${p}".`);
    const real = realPath(path.normalize(p));
    if (!this.folders.some((f) => isInside(realPath(path.resolve(f)), real))) {
      throw new ToolError('PATH_NOT_ALLOWED',
        `"${p}" is outside the allowed folders (${this.folders.join(', ')}). The user can add folders with INDESIGN_MCP_FOLDERS.`);
    }
    return path.normalize(p);
  }

  input(p) {
    const checked = this.check(p);
    if (!fs.existsSync(checked)) throw new ToolError('FILE_NOT_FOUND', `"${p}" does not exist.`);
    return checked;
  }

  output(p, { overwrite = false, extension } = {}) {
    const checked = this.check(p);
    if (extension && path.extname(checked).toLowerCase() !== extension) {
      throw new ToolError('BAD_PATH', `The file name must end in ${extension}.`);
    }
    if (!fs.existsSync(path.dirname(checked))) throw new ToolError('FOLDER_NOT_FOUND', `The folder for "${p}" does not exist.`);
    if (!overwrite && fs.existsSync(checked)) {
      throw new ToolError('FILE_EXISTS', `"${p}" already exists. Ask the user before passing overwrite: true.`);
    }
    return checked;
  }

  outputFolder(p) {
    const checked = this.check(p);
    fs.mkdirSync(checked, { recursive: true });
    return checked;
  }
}
