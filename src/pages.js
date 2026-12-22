import { ToolError } from './errors.js';

/** "1-3,5" -> [1, 2, 3, 5]. Pages are positions in the document, not the labels printed on them. */
export function parsePages(text, total) {
  const pages = [];
  for (const part of text.split(',')) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    const from = m && Number(m[1]);
    const to = m && Number(m[2] ?? m[1]);
    if (!m || from < 1 || to < from) throw new ToolError('BAD_PAGES', `"${text}" is not a page range. Use something like "1-3,5".`);
    if (to > total) throw new ToolError('PAGE_NOT_FOUND', `Page ${to} does not exist. The document has ${total} page(s).`);
    for (let p = from; p <= to; p++) if (!pages.includes(p)) pages.push(p);
  }
  return pages;
}

/** InDesign reads "+3" as the third page, whatever its label is. */
export const toInDesignRange = (pages) => pages.map((p) => `+${p}`).join(',');
