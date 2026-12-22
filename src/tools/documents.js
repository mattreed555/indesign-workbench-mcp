import { z } from 'zod';
import * as s from './schemas.js';

const SIZES = { A3: [297, 420], A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8] };
const PER_MM = { mm: 1, in: 1 / 25.4, pt: 72 / 25.4 };
const file = 'documents';

export const documentTools = [
  {
    name: 'get_status', file, fn: 'getStatus', readOnly: true,
    description: 'Check that InDesign is reachable and see which documents are open. Good first call.',
    input: {},
  },
  {
    name: 'inspect_document', file, fn: 'inspectDocument', readOnly: true,
    description: 'Page sizes, margins, layers, and problems: missing fonts, broken links and overset text.',
    input: { document: s.document, units: s.units },
  },
  {
    name: 'create_document', file, fn: 'createDocument',
    description: 'Create a document from a standard size or a custom width and height.',
    input: {
      size: z.enum(Object.keys(SIZES)).optional().describe('Defaults to A4 when no width and height are given'),
      landscape: z.boolean().default(false).describe('Turn a standard size sideways'),
      width: z.number().positive().optional(), height: z.number().positive().optional(),
      pages: z.number().int().min(1).max(9999).default(1),
      facing_pages: z.boolean().default(false),
      margins: z.object({ top: z.number().min(0), bottom: z.number().min(0), left: z.number().min(0), right: z.number().min(0) })
        .optional().describe('Defaults to half an inch. On facing pages, left means inside and right means outside'),
      columns: z.number().int().min(1).max(40).default(1), column_gutter: z.number().min(0).optional(),
      bleed: z.number().min(0).default(0), units: s.units,
    },
    prepare(args, { config, fail }) {
      const k = PER_MM[args.units ?? config.units];
      const r = (mm) => Math.round(mm * k * 1000) / 1000;
      if ((args.width === undefined) !== (args.height === undefined)) fail('BAD_ARGUMENTS', 'Pass both width and height, or neither.');
      if (args.width && args.size) fail('BAD_ARGUMENTS', 'Pass either size or width and height, not both.');
      let { width, height } = args;
      if (!width) {
        [width, height] = SIZES[args.size ?? 'A4'].map(r);
        if (args.landscape) [width, height] = [height, width];
      }
      const m = r(12.7);
      return { ...args, width, height, margins: args.margins ?? { top: m, bottom: m, left: m, right: m }, column_gutter: args.column_gutter ?? r(4.233) };
    },
  },
  {
    name: 'open_document', file, fn: 'openDocument', slow: true,
    description: 'Open an InDesign file (.indd, .indt or .idml).',
    input: { path: z.string() },
    prepare: (args, { paths }) => ({ path: paths.input(args.path) }),
  },
  {
    name: 'save_document', file, fn: 'saveDocument', destructive: true, slow: true,
    description: 'Save the document. With path, save under a new name; with as_copy too, write a copy and keep working in the original. Saving a copy first is a good habit before large changes.',
    input: { document: s.document, path: z.string().optional().describe('Full path ending in .indd'), as_copy: z.boolean().default(false), overwrite: s.overwrite },
    prepare(args, { paths, fail }) {
      if (args.as_copy && !args.path) fail('BAD_ARGUMENTS', 'as_copy needs a path.');
      return args.path ? { ...args, path: paths.output(args.path, { overwrite: args.overwrite, extension: '.indd' }) } : args;
    },
  },
  {
    name: 'close_document', file, fn: 'closeDocument', destructive: true,
    description: 'Close a document. Refuses when there are unsaved changes unless told what to do with them.',
    input: { document: s.document, unsaved_changes: z.enum(['refuse', 'save', 'discard']).default('refuse').describe('Only use discard when the user has said so') },
  },
  {
    name: 'undo', file, fn: 'undoSteps',
    description: 'Undo recent steps. Each tool call that changes a document is one step. This can also undo what the user did by hand, so check the returned names.',
    input: { document: s.document, steps: z.number().int().min(1).max(20).default(1) },
  },
  {
    name: 'add_pages', file, fn: 'addPages', undo: 'Add pages',
    description: 'Add pages.',
    input: {
      document: s.document, count: z.number().int().min(1).max(500).default(1),
      after: z.number().int().min(0).optional().describe('Insert after this page; 0 means at the start. Defaults to the end'),
      parent: z.string().optional().describe('Parent (master) page to apply, such as "A-Parent"'),
    },
  },
  {
    name: 'delete_page', file, fn: 'deletePage', undo: 'Delete page', destructive: true,
    description: 'Delete one page and everything on it. Can be undone.', input: { document: s.document, page: s.page },
  },
  {
    name: 'duplicate_page', file, fn: 'duplicatePage', undo: 'Duplicate page',
    description: 'Copy a page, with its content, to directly after itself.', input: { document: s.document, page: s.page },
  },
  {
    name: 'go_to_page', file, fn: 'goToPage',
    description: "Show a page in the user's InDesign window.", input: { document: s.document, page: s.page },
  },
];
