/**
 * Small Markdown reader for text headed into InDesign: headings, bullets, numbers, quotes, paragraphs, bold, italic.
 * Anything else is kept as literal text rather than silently dropped.
 */
export function parseInline(text) {
  const runs = [];
  const push = (t, bold, italic) => {
    if (!t) return;
    const last = runs.at(-1);
    if (last && last.bold === bold && last.italic === italic) last.text += t;
    else runs.push({ text: t, bold, italic });
  };
  const walk = (s, bold, italic) => {
    // Underscores only count at word edges, so names_like_this survive.
    const re = /\\([\\*_#>`-])|\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*|\*\*(?=\S)(.+?)(?<=\S)\*\*|(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)|\*(?=\S)([^*]+?)(?<=\S)\*|(?<!\w)_(?=\S)([^_]+?)(?<=\S)_(?!\w)/g;
    let at = 0;
    for (const m of s.matchAll(re)) {
      push(s.slice(at, m.index), bold, italic);
      at = m.index + m[0].length;
      if (m[1]) push(m[1], bold, italic);
      else if (m[2]) walk(m[2], true, true);
      else if (m[3] ?? m[4]) walk(m[3] ?? m[4], true, italic);
      else walk(m[5] ?? m[6], bold, true);
    }
    push(s.slice(at), bold, italic);
  };
  walk(text, false, false);
  return runs;
}

const START = /^(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s?)/;

export function parseMarkdown(markdown) {
  const blocks = [];
  let paragraph = [];
  const add = (kind, text) => blocks.push({ kind, runs: parseInline(text) });
  const flush = () => {
    if (paragraph.length) add('body', paragraph.join(' '));
    paragraph = [];
  };
  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!START.test(line)) {
      if (line) paragraph.push(line);
      else flush();
      continue;
    }
    flush();
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) add(`h${m[1].length}`, m[2].replace(/\s+#+$/, ''));
    else if ((m = line.match(/^[-*+]\s+(.*)$/))) add('bullet', m[1]);
    else if ((m = line.match(/^\d+[.)]\s+(.*)$/))) add('number', m[1]);
    else add('quote', line.replace(/^>\s?/, ''));
  }
  flush();
  return blocks;
}

export const DEFAULT_STYLES = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`h${n}`, [`Heading ${n}`, `Header ${n}`, `H${n}`]])),
  body: ['Body', 'Body Text', 'Normal'],
  bullet: ['Bullet', 'Bullets', 'Bullet List', 'List Bullet'],
  number: ['Number', 'Numbered', 'Numbered List', 'List Number'],
  quote: ['Quote', 'Block Quote', 'Pull Quote'],
  bold: ['Bold', 'Strong'],
  italic: ['Italic', 'Emphasis'],
  bold_italic: ['Bold Italic', 'Strong Emphasis'],
};
