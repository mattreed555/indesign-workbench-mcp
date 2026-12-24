import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { parsePages, toInDesignRange } from '../pages.js';
import * as s from './schemas.js';

const file = 'output';
const pages = z.string().optional().describe('Positions such as "1-3,5". Defaults to every page');
const preset = z.string().default('[High Quality Print]').describe('PDF preset name; built-in ones have square brackets');
const countPages = async (engine, document) => (await engine.run({ file, fn: 'pageCount', args: { document } })).pages;

export const outputTools = [
  {
    name: 'preview_page', readOnly: true, slow: true,
    description: 'See a page as an image. Use it after layout changes to check the result by eye.',
    input: { document: s.document, page: s.page, resolution: z.number().int().min(36).max(200).default(96).describe('Pixels per inch') },
    async handler(args, { engine, timeoutMs }) {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'indesign-preview-'));
      try {
        const target = path.join(folder, 'page.png');
        await engine.run({ file, fn: 'exportPages', args: { document: args.document, format: 'png', resolution: args.resolution, files: [{ page: args.page, path: target }] } }, { timeoutMs });
        return { image: fs.readFileSync(target).toString('base64'), mimeType: 'image/png', data: { page: args.page } };
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
    },
  },
  {
    name: 'export_pdf', destructive: true, slow: true, description: 'Export a PDF with one of InDesign\'s PDF presets.',
    input: { document: s.document, path: z.string().describe('Full path ending in .pdf'), preset, pages, overwrite: s.overwrite },
    async handler(args, { engine, paths, timeoutMs }) {
      const target = paths.output(args.path, { overwrite: args.overwrite, extension: '.pdf' });
      const range = args.pages ? toInDesignRange(parsePages(args.pages, await countPages(engine, args.document))) : null;
      return { data: await engine.run({ file, fn: 'exportPdf', args: { document: args.document, path: target, preset: args.preset, pages: range } }, { timeoutMs }) };
    },
  },
  {
    name: 'export_images', destructive: true, slow: true, description: 'Export pages as PNG or JPEG files, one per page, named like name_page1.png.',
    input: {
      document: s.document, folder: z.string(), name: z.string().regex(/^[^<>:"/\\|?*]+$/).describe('Start of each file name'),
      format: z.enum(['png', 'jpeg']).default('png'), resolution: z.number().int().min(36).max(600).default(150), pages, overwrite: s.overwrite,
    },
    async handler(args, { engine, paths, timeoutMs }) {
      const folder = paths.check(args.folder);
      const total = await countPages(engine, args.document);
      const list = args.pages ? parsePages(args.pages, total) : Array.from({ length: total }, (_, i) => i + 1);
      paths.outputFolder(folder);
      const files = list.map((p) => ({
        page: p, path: paths.output(path.join(folder, `${args.name}_page${p}.${args.format === 'png' ? 'png' : 'jpg'}`), { overwrite: args.overwrite }),
      }));
      await engine.run({ file, fn: 'exportPages', args: { document: args.document, format: args.format, resolution: args.resolution, files } }, { timeoutMs });
      return { data: { exported: files.map((f) => f.path) } };
    },
  },
  {
    name: 'export_epub', file, fn: 'exportEpub', destructive: true, slow: true, description: 'Export an EPUB: reflowable for reading, fixed to keep the layout.',
    input: { document: s.document, path: z.string().describe('Full path ending in .epub'), layout: z.enum(['reflowable', 'fixed']).default('reflowable'), overwrite: s.overwrite },
    prepare: (args, { paths }) => ({ ...args, path: paths.output(args.path, { overwrite: args.overwrite, extension: '.epub' }) }),
  },
  {
    name: 'package_document', file, fn: 'packageDocument', destructive: true, slow: true,
    description: 'Collect the document with its fonts and links into an empty folder for a printer or colleague. Save first.',
    input: {
      document: s.document, folder: z.string(), fonts: z.boolean().default(true), links: z.boolean().default(true), idml: z.boolean().default(true).describe('Include an IDML copy for older versions'),
      pdf_preset: z.string().optional().describe('Also include a PDF made with this preset'), ignore_errors: z.boolean().default(false).describe('Package despite preflight errors'),
    },
    prepare(args, { paths, fail }) {
      const folder = paths.outputFolder(args.folder);
      if (fs.readdirSync(folder).length) fail('FOLDER_NOT_EMPTY', `"${args.folder}" is not empty. Choose a new folder.`);
      return { ...args, folder };
    },
  },
  {
    name: 'preflight', file, fn: 'preflight', readOnly: true, slow: true, description: 'Run an InDesign preflight profile and list the problems it finds.',
    input: { document: s.document, profile: z.string().optional(), wait_seconds: z.number().int().min(1).max(300).default(60) },
  },
  {
    name: 'data_merge', file, fn: 'dataMerge', undo: 'Data merge', destructive: true, slow: true,
    description: 'Fill a template from a CSV or tab-delimited file. Start with mode inspect to see the fields. The template needs placeholders added in InDesign\'s Data Merge panel.',
    input: {
      document: s.document, data_file: z.string(), mode: z.enum(['inspect', 'document', 'pdf']).default('inspect').describe('document opens the merged result as a new document'),
      records: z.string().regex(/^\d+(-\d+)?(,\d+(-\d+)?)*$/).optional().describe('Such as "1-10". Defaults to all'), path: z.string().optional().describe('PDF path, for mode pdf'), preset, overwrite: s.overwrite,
    },
    prepare(args, { paths, fail }) {
      if (args.mode === 'pdf' && !args.path) fail('BAD_ARGUMENTS', 'Mode pdf needs a path.');
      return { ...args, data_file: paths.input(args.data_file), path: args.path && paths.output(args.path, { overwrite: args.overwrite, extension: '.pdf' }) };
    },
  },
];

/** Only offered when the user has switched it on: a script can do anything InDesign can, including touching files. */
export const scriptTool = {
  name: 'run_script', destructive: true, slow: true,
  description: 'Run your own ExtendScript (ECMAScript 3: no let, arrow functions, JSON, trim or array forEach). `doc` is the document and `args` your data; `return` a plain value. All changes are one undo step and are undone if the script fails. Prefer the other tools when they can do the job.',
  input: { document: s.document, code: z.string().min(1), args: z.record(z.string(), z.any()).default({}), units: s.units },
  async handler({ code, args, document, units }, { engine, timeoutMs }) {
    const body = `function userScript(input) {\n  var doc = app.documents.length ? getDoc(input) : null, args = input.data;\n${code}\n}`;
    return { data: await engine.run({ body, fn: 'userScript', args: { document, units, data: args }, undo: 'Run script' }, { timeoutMs }) };
  },
};
