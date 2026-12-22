import { z } from 'zod';

export const document = z.string().optional().describe('Name of an open document. Defaults to the one in front.');
export const units = z.enum(['mm', 'in', 'pt']).optional().describe("Units for positions and sizes. Defaults to the server's setting.");
export const page = z.number().int().min(1).describe('Page position in the document, starting at 1');
export const itemId = z.number().int().describe('Item id from list_items, get_selection or an earlier result');
export const box = z.object({
  x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive(),
}).describe("Position and size, measured from the page's top-left corner");
export const swatch = z.string().describe('Swatch name, exactly as list_swatches shows it');
export const align = z.enum(['left', 'center', 'right', 'justify']);
export const overwrite = z.boolean().default(false).describe('Replace an existing file. Ask the user first.');
