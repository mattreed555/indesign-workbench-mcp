import { z } from 'zod';
import { DEFAULT_STYLES, parseMarkdown } from '../markdown.js';
import * as s from './schemas.js';

const file = 'text';
const format = {
  paragraph_style: z.string().optional().describe('Preferred way to format; see list_styles'),
  font: z.string().optional().describe('Font family, as list_fonts shows it'), font_style: z.string().optional().describe('Such as Regular or Bold'),
  size: z.number().positive().optional().describe('Points'), leading: z.number().positive().optional().describe('Points'),
  color: s.swatch.optional(), align: s.align.optional(),
};
const RULES = ['double_spaces', 'trailing_spaces', 'empty_paragraphs', 'repeated_tabs', 'space_before_punctuation',
  'three_dots_to_ellipsis', 'double_hyphen_to_em_dash', 'straight_quotes'];
const scope = s.itemId.optional().describe('Text frame to work in, including text threaded from it. Defaults to the whole document');
const cells = z.array(z.array(z.string())).min(1).describe('Rows of cell text');

export const textTools = [
  {
    name: 'create_text_frame', file, fn: 'createTextFrame', undo: 'Create text frame', description: 'Add a text frame. The result says if the text does not fit (overset).',
    input: {
      document: s.document, page: s.page, box: s.box, text: z.string().default(''), ...format, columns: z.number().int().min(1).max(40).optional(),
      name: z.string().optional(), layer: z.string().optional(), object_style: z.string().optional(), units: s.units,
    },
  },
  {
    name: 'get_text', file, fn: 'getText', readOnly: true, description: 'Read the full text of a frame, and any frames threaded with it, by paragraph with styles.',
    input: { document: s.document, frame_id: s.itemId, from_paragraph: z.number().int().min(1).default(1), limit: z.number().int().min(1).max(500).default(100) },
  },
  {
    name: 'edit_text', file, fn: 'editText', undo: 'Edit text',
    description: 'Change or format text in a frame. This works on the whole threaded text, or on one paragraph. Leave out text to only format.',
    input: {
      document: s.document, frame_id: s.itemId, text: z.string().optional(), mode: z.enum(['replace', 'append', 'prepend']).default('replace'),
      paragraph: z.number().int().min(1).optional().describe('Paragraph number from get_text'), ...format, units: s.units,
    },
  },
  {
    name: 'insert_markdown', file, fn: 'insertBlocks', undo: 'Insert Markdown',
    description: 'Put Markdown into a text frame using the document\'s own styles, such as "Heading 1", "Body" and "Bullet". Supports headings, lists, quotes, bold and italic. Reports any style it could not find.',
    input: {
      document: s.document, frame_id: s.itemId, markdown: z.string().min(1), mode: z.enum(['replace', 'append']).default('replace'),
      styles: z.partialRecord(z.enum(Object.keys(DEFAULT_STYLES)), z.string()).optional().describe('Style names to use instead of the defaults, such as {"h1": "Chapter Title"}'),
      units: s.units,
    },
    prepare({ markdown, styles = {}, ...args }, { fail }) {
      const blocks = parseMarkdown(markdown);
      if (!blocks.length) fail('BAD_ARGUMENTS', 'The Markdown contains no text.');
      const chosen = Object.fromEntries(Object.entries(styles).map(([k, v]) => [k, [v]]));
      return { ...args, blocks, styles: { ...DEFAULT_STYLES, ...chosen } };
    },
  },
  {
    name: 'find_replace', file, fn: 'findReplace', undo: 'Find and replace', destructive: true,
    description: 'Find text and optionally replace or restyle it. Previews by default: run it once, check the matches, then pass preview: false.',
    input: {
      document: s.document, find: z.string().min(1), replace: z.string().optional(), grep: z.boolean().default(false).describe("Use InDesign's GREP patterns"),
      match_case: z.boolean().default(false).describe('Plain text only; GREP is always case-sensitive unless the pattern has (?i)'),
      whole_word: z.boolean().default(false).describe('Plain text only'), frame_id: scope, in_paragraph_style: z.string().optional(),
      apply_character_style: z.string().optional(), apply_paragraph_style: z.string().optional(), preview: z.boolean().default(true),
    },
    prepare(args, { fail }) {
      if (!args.preview && args.replace === undefined && !args.apply_character_style && !args.apply_paragraph_style) {
        fail('BAD_ARGUMENTS', 'Nothing to change: pass replace or a style to apply.');
      }
      return args;
    },
  },
  {
    name: 'check_typography', file, fn: 'typography', readOnly: true,
    description: 'Look for common typing problems: double spaces, empty paragraphs, straight quotes, "..." and "--". Changes nothing.',
    input: { document: s.document, frame_id: scope, rules: z.array(z.enum(RULES)).default(RULES) },
    prepare: (args) => ({ ...args, fix: false }),
  },
  {
    name: 'fix_typography', file, fn: 'typography', undo: 'Fix typography', destructive: true,
    description: 'Fix the problems check_typography finds. Run that first and agree the rules with the user: some spacing may be deliberate.',
    input: { document: s.document, frame_id: scope, rules: z.array(z.enum(RULES)).min(1) },
    prepare: (args) => ({ ...args, fix: true }),
  },
  {
    name: 'create_table', file, fn: 'createTable', undo: 'Create table', description: 'Create a filled table, in a new frame (page and box) or at the end of an existing one (frame_id).',
    input: {
      document: s.document, rows: cells, header_rows: z.number().int().min(0).default(1), page: s.page.optional(), box: s.box.optional(),
      frame_id: s.itemId.optional(), table_style: z.string().optional(), units: s.units,
    },
    prepare(args, { needFrame }) {
      needFrame(args);
      return args;
    },
  },
  {
    name: 'fill_table', file, fn: 'fillTable', undo: 'Fill table', description: 'Put data into an existing table.',
    input: {
      document: s.document, frame_id: s.itemId, table: z.number().int().min(1).default(1).describe('Which table in the text, starting at 1'),
      rows: cells, start_row: z.number().int().min(1).default(1).describe('Counts header rows too'), add_rows: z.boolean().default(false),
    },
  },
];
