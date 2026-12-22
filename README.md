# InDesign Workbench MCP

Lets an AI assistant such as Claude work in the Adobe InDesign that is open on your Windows PC: build layouts, edit and
format text, manage styles, check typography, look at pages, and export.

> **Early version, not yet proven in real InDesign.** The code is tested against a stand-in and checked against
> InDesign's published scripting API. Work on copies of your files, and use [docs/TESTING.md](docs/TESTING.md) to try it out.

## Set up

You need Windows 10 or 11, desktop InDesign, and [Node.js](https://nodejs.org) 20 or newer.

1. Put this folder somewhere permanent, such as `C:\Tools\indesign-workbench-mcp`.
2. In that folder, install what it needs:
   ```bash
   npm install --omit=dev --ignore-scripts
   ```
3. Open InDesign, then check the connection. This changes nothing:
   ```bash
   npm run doctor
   ```
4. Tell your AI app about it. For Claude Desktop, open Settings > Developer > Edit Config, add this, and restart the app:
   ```json
   {
     "mcpServers": {
       "indesign": {
         "command": "node",
         "args": ["C:\\Tools\\indesign-workbench-mcp\\src\\index.js"],
         "env": {
           "INDESIGN_MCP_UNITS": "in",
           "INDESIGN_MCP_FOLDERS": "C:\\Users\\you\\Documents;D:\\Jobs"
         }
       }
     }
   }
   ```

Keep your AI app's approval prompts on.

| Setting | Meaning | Default |
|---|---|---|
| `INDESIGN_MCP_UNITS` | Units for positions and sizes: `mm`, `in` or `pt` | `mm` |
| `INDESIGN_MCP_FOLDERS` | Folders it may read and write, separated by `;` | Your user folder |
| `INDESIGN_MCP_ALLOW_SCRIPTS` | `1` adds `run_script`, which lets the AI write its own InDesign scripts. Powerful, but such scripts are **not** limited to the folders above. | off |

## What it can do

- **Look:** `get_status`, `inspect_document`, `list_items`, `get_selection`, `get_text`, `preview_page`
- **Documents and pages:** `create_document`, `open_document`, `save_document`, `close_document`, `undo`, `add_pages`, `delete_page`, `duplicate_page`, `go_to_page`
- **Text:** `create_text_frame`, `edit_text`, `insert_markdown`, `find_replace`, `check_typography`, `fix_typography`, `create_table`, `fill_table`
- **Objects:** `create_shape`, `place_image`, `update_item`, `delete_item`, `list_layers`, `save_layer`
- **Styles:** `list_styles`, `save_style`, `list_fonts`, `list_swatches`, `create_swatch`
- **Output:** `export_pdf`, `export_images`, `export_epub`, `package_document`, `preflight`, `data_merge`

## How it protects your work

- Each change is one step in InDesign's Edit > Undo. A tool that fails halfway is undone.
- Nothing overwrites a file, and no document with unsaved changes closes, unless the AI explicitly asks for it. Your approval prompt shows that.
- Text you send is passed as data, so quotes or code in it cannot change what a script does.

## If something goes wrong

- **InDesign is not running / could not connect:** open InDesign first, and run it and your AI app the same way (neither, or both, as administrator).
- **Timeout:** look for an open dialog in InDesign. The action may still finish, so check before repeating it.
- **Your AI app gives up on a long export:** some apps have their own shorter time limit. The export usually still completes.

## For developers

```bash
npm install --ignore-scripts
npm test
npm run typecheck
```

- `src/tools/`: what the AI sees: names, descriptions, inputs
- `src/jsx/`: the scripts that run inside InDesign (ExtendScript, so ECMAScript 3)
- `src/engine.js`: wraps a script with its data, runs calls one at a time
- `src/bridges/`: how scripts reach InDesign

**Adding macOS:** only `src/bridges/` is platform-specific. Its [index.js](src/bridges/index.js) describes the one method a
new bridge must provide. Paths in `src/jsx/runtime.jsx` already accept both styles.

## Credits

A fresh implementation, inspired by the ideas and tool list of
[lucdesign/indesign-mcp-server](https://github.com/lucdesign/indesign-mcp-server) (MIT). Not affiliated with Adobe.
MIT licensed.
