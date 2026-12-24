import { z } from 'zod';
import * as s from './schemas.js';

const file = 'items';
const look = {
  name: z.string().optional().describe('Name shown in the Layers panel'), layer: z.string().optional(),
  object_style: z.string().optional(), fill: s.swatch.optional(), fill_tint: z.number().min(0).max(100).optional(),
  stroke: s.swatch.optional(), stroke_weight: z.number().min(0).optional().describe('In points'),
};

export const itemTools = [
  {
    name: 'list_items', file, fn: 'listItems', readOnly: true,
    description: 'List everything on a page with ids, positions, text beginnings and image links. Other tools use these ids.',
    input: { document: s.document, page: s.page, limit: z.number().int().min(1).max(500).default(100), units: s.units },
  },
  {
    name: 'get_selection', file, fn: 'getSelection', readOnly: true,
    description: 'What the user has selected in InDesign right now. Use it when they say "this" or "the selected frame".',
    input: { units: s.units },
  },
  {
    name: 'create_shape', file, fn: 'createShape', undo: 'Create shape', description: 'Draw a rectangle or an ellipse.',
    input: { document: s.document, shape: z.enum(['rectangle', 'ellipse']), page: s.page, box: s.box, corner_radius: z.number().positive().optional().describe('Rectangles only'), ...look, units: s.units },
  },
  {
    name: 'place_image', file, fn: 'placeImage', undo: 'Place image', slow: true,
    description: 'Place an image or PDF, in a new frame (page and box) or an existing one (frame_id).',
    input: {
      document: s.document, path: z.string(), page: s.page.optional(), box: s.box.optional(), frame_id: s.itemId.optional(),
      fit: z.enum(['fit', 'fill', 'stretch', 'center', 'frame_to_content']).default('fit').describe('fit shows the whole image; fill covers the frame and may crop; stretch distorts'),
      ...look, units: s.units,
    },
    prepare(args, { paths, needFrame }) {
      needFrame(args);
      return { ...args, path: paths.input(args.path) };
    },
  },
  {
    name: 'update_item', file, fn: 'updateItem', undo: 'Change item', description: 'Move, resize, rotate, recolour, rename or reorder an item.',
    input: {
      document: s.document, item_id: s.itemId, box: s.box.partial().optional().describe('Only the values that should change'),
      rotation: z.number().optional().describe('Degrees, counterclockwise'), arrange: z.enum(['front', 'back']).optional(), ...look, units: s.units,
    },
  },
  {
    name: 'delete_item', file, fn: 'deleteItem', undo: 'Delete item', destructive: true,
    description: 'Delete one item. Can be undone.', input: { document: s.document, item_id: s.itemId },
  },
  { name: 'list_layers', file, fn: 'listLayers', readOnly: true, description: 'List the layers, top first.', input: { document: s.document } },
  {
    name: 'save_layer', file, fn: 'saveLayer', undo: 'Change layer', description: 'Create a layer, or change the one with this name.',
    input: {
      document: s.document, name: z.string().min(1), rename: z.string().min(1).optional(), visible: z.boolean().optional(),
      locked: z.boolean().optional(), printable: z.boolean().optional(), active: z.boolean().default(false).describe('Make it the layer new items go on'),
    },
  },
];
