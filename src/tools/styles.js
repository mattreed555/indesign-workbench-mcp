import { z } from 'zod';
import * as s from './schemas.js';

const file = 'styles';
const kind = z.enum(['paragraph', 'character', 'object']);
const PARAGRAPH_ONLY = ['align', 'space_before', 'space_after', 'first_line_indent', 'hyphenation', 'next_style'];
const TEXT_ONLY = ['font', 'font_style', 'size', 'leading', 'tracking', 'color', ...PARAGRAPH_ONLY];
const OBJECT_ONLY = ['fill', 'stroke', 'stroke_weight'];

export const styleTools = [
  { name: 'list_styles', file, fn: 'listStyles', readOnly: true, description: 'List paragraph, character and object styles.', input: { document: s.document, kind: z.enum(['all', ...kind.options]).default('all') } },
  {
    name: 'save_style', file, fn: 'saveStyle', undo: 'Save style', description: 'Create a style, or change the one with this name. Changing a style restyles everything that uses it.',
    input: {
      document: s.document, kind, name: z.string().min(1), based_on: z.string().optional(),
      font: z.string().optional(), font_style: z.string().optional(), size: z.number().positive().optional().describe('Points'),
      leading: z.union([z.number().positive(), z.literal('auto')]).optional().describe('Points, or auto'), tracking: z.number().optional(), color: s.swatch.optional(),
      align: s.align.optional(), space_before: z.number().min(0).optional().describe('Points'), space_after: z.number().min(0).optional().describe('Points'),
      first_line_indent: z.number().optional().describe('Points'), hyphenation: z.boolean().optional(), next_style: z.string().optional(),
      fill: s.swatch.optional(), stroke: s.swatch.optional(), stroke_weight: z.number().min(0).optional().describe('Points'),
    },
    prepare(args, { fail }) {
      const wrong = { paragraph: OBJECT_ONLY, character: [...OBJECT_ONLY, ...PARAGRAPH_ONLY], object: TEXT_ONLY }[args.kind].filter((k) => args[k] !== undefined);
      if (wrong.length) fail('BAD_ARGUMENTS', `These do not apply to ${args.kind} styles: ${wrong.join(', ')}.`);
      return args;
    },
  },
  { name: 'list_fonts', file, fn: 'listFonts', readOnly: true, slow: true, description: 'Find installed fonts by family name.', input: { search: z.string().min(1) } },
  { name: 'list_swatches', file, fn: 'listSwatches', readOnly: true, description: 'List colour swatches.', input: { document: s.document } },
  {
    name: 'create_swatch', file, fn: 'createSwatch', undo: 'Create swatch', description: 'Add a colour swatch. Use CMYK for print.',
    input: { document: s.document, name: z.string().min(1), space: z.enum(['cmyk', 'rgb']), values: z.array(z.number().min(0)).min(3).max(4).describe('CMYK as four values 0-100, RGB as three values 0-255'), spot: z.boolean().default(false) },
    prepare(args, { fail }) {
      const [count, max] = args.space === 'cmyk' ? [4, 100] : [3, 255];
      if (args.values.length !== count || args.values.some((v) => v > max)) fail('BAD_ARGUMENTS', `${args.space.toUpperCase()} needs ${count} values from 0 to ${max}.`);
      return args;
    },
  },
];
