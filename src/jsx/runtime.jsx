// Shared helpers, prepended to every script. ExtendScript is ECMAScript 3: no JSON, trim, forEach, indexOf
// on arrays, and unparenthesised nested ternaries are parsed wrongly.

function quote(s) {
  return '"' + /** @type {any} */ (String(s)).replace(/[\\"\u0000-\u001f\u007f-\uffff]/g, function (c) {
    if (c === '"') return '\\"';
    if (c === "\\") return "\\\\";
    var hex = c.charCodeAt(0).toString(16);
    return "\\u" + "0000".substr(hex.length) + hex;
  }) + '"';
}

/** @param {any} v @returns {string} */
function toJson(v) {
  var parts = [], i;
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return isFinite(v) ? String(v) : "null";
  if (typeof v === "boolean") return String(v);
  if (typeof v === "string") return quote(v);
  if (v instanceof Array) {
    for (i = 0; i < v.length; i++) parts.push(toJson(v[i]));
    return "[" + parts.join(",") + "]";
  }
  if (v.constructor === Object) {
    for (i in v) {
      if (v.hasOwnProperty(i) && v[i] !== undefined) parts.push(quote(i) + ":" + toJson(v[i]));
    }
    return "{" + parts.join(",") + "}";
  }
  return quote(String(v));
}

/** @param {string} code @param {string} message @returns {any} */
function fail(code, message) {
  throw { toolError: true, code: code, message: message };
}

/** @param {any} n */
function round(n) {
  return Math.round(Number(n) * 1000) / 1000;
}

/** @param {string} s @param {number} max */
function shorten(s, max) {
  s = String(s);
  return s.length > max ? s.substr(0, max) + "..." : s;
}

// File() decodes %XX, so a literal percent sign has to be escaped.
/** @param {string} p */
function pathForInDesign(p) {
  return p.replace(/%/g, "%25").replace(/\\/g, "/");
}

/** @param {any} args @returns {Document} */
function getDoc(args) {
  if (app.documents.length === 0) fail("NO_DOCUMENT", "No document is open. Use create_document or open_document.");
  if (!args.document) return app.activeDocument;
  for (var i = 0; i < app.documents.length; i++) {
    if (app.documents[i].name === args.document) return app.documents[i];
  }
  return fail("DOCUMENT_NOT_FOUND", 'No open document is named "' + args.document + '". Use get_status to list them.');
}

/** @param {Document} doc @param {number} number 1-based position @returns {Page} */
function getPage(doc, number) {
  if (number < 1 || number > doc.pages.length) {
    fail("PAGE_NOT_FOUND", "Page " + number + " does not exist. The document has " + doc.pages.length + " page(s).");
  }
  return doc.pages[number - 1];
}

/** @param {Document} doc @param {number} id @returns {any} */
function getItem(doc, id) {
  var item = doc.pageItems.itemByID(id);
  if (!item.isValid) fail("ITEM_NOT_FOUND", "No item has id " + id + ". Use list_items to get current ids.");
  return item.getElements()[0];
}

/** @param {Document} doc @param {number} id @returns {TextFrame} */
function getTextFrame(doc, id) {
  var item = getItem(doc, id);
  if (item.constructor.name !== "TextFrame") {
    fail("NOT_A_TEXT_FRAME", "Item " + id + " is a " + item.constructor.name + ", not a text frame.");
  }
  return item;
}

/** @param {any} collection @param {string} name @param {string} what @param {string} hint @returns {any} */
function byName(collection, name, what, hint) {
  var found = collection.itemByName(name);
  if (!found.isValid) fail("NOT_FOUND", "There is no " + what + ' named "' + name + '". ' + hint);
  return found;
}

/** Styles can sit in groups, so itemByName alone misses them. @returns {any} */
function getStyle(doc, kind, name) {
  var all = allStyles(doc, kind);
  for (var i = 0; i < all.length; i++) if (all[i].name === name) return all[i];
  return null;
}

function allStyles(doc, kind) {
  if (kind === "paragraph") return doc.allParagraphStyles;
  if (kind === "character") return doc.allCharacterStyles;
  return doc.allObjectStyles;
}

function requireStyle(doc, kind, name) {
  return getStyle(doc, kind, name) ||
    fail("NOT_FOUND", "There is no " + kind + ' style named "' + name + '". Use list_styles, or save_style to create it.');
}

/** @param {string} family @param {string} style @returns {Font} */
function getFont(family, style) {
  try {
    var font = app.fonts.itemByName(family + "\t" + style);
    if (font.isValid && font.status === FontStatus.INSTALLED) return font;
  } catch (e) {}
  return fail("FONT_NOT_FOUND", 'The font "' + family + " " + style + '" is not installed. Use list_fonts to find one.');
}

/** The front window, which is a layout window except when the story editor is in front. @returns {any} */
function frontWindow() {
  return app.activeWindow;
}

// Coordinates are always relative to the page's top-left corner, whatever the user's ruler settings are.
// Page and item bounds share one coordinate system, so an offset is enough and no setting is changed.
/** @param {Page} page @param {any} box x, y, width, height */
function setBox(page, item, box) {
  var origin = page.bounds;
  var top = Number(origin[0]) + box.y, left = Number(origin[1]) + box.x;
  item.geometricBounds = [top, left, top + box.height, left + box.width];
}

function readBox(item) {
  var b = item.geometricBounds, page = item.parentPage, top = 0, left = 0;
  if (page) {
    top = Number(page.bounds[0]);
    left = Number(page.bounds[1]);
  }
  return { x: round(b[1] - left), y: round(b[0] - top), width: round(b[3] - b[1]), height: round(b[2] - b[0]) };
}

/** @param {any} item */
function describeItem(item) {
  var info = { id: item.id, type: item.constructor.name, name: item.name || undefined, page: null, box: readBox(item) };
  if (item.parentPage) info.page = item.parentPage.documentOffset + 1;
  if (item.itemLayer) info.layer = item.itemLayer.name;
  if (item.locked) info.locked = true;
  if (item.constructor.name === "TextFrame") {
    info.text = shorten(item.contents, 120);
    info.overset = item.overflows;
    if (item.nextTextFrame || item.previousTextFrame) info.threaded = true;
    if (item.tables.length) info.tables = item.tables.length;
    if (item.allPageItems.length) info.anchored_items = item.allPageItems.length;
  } else if (item.allGraphics && item.allGraphics.length) {
    var link = item.allGraphics[0].itemLink;
    info.graphic = link ? { file: link.name, status: String(link.status) } : { file: null, status: "EMBEDDED" };
  }
  return info;
}

function measurementUnit(name) {
  if (name === "in") return MeasurementUnits.INCHES_DECIMAL;
  if (name === "pt") return MeasurementUnits.POINTS;
  return MeasurementUnits.MILLIMETERS;
}

// The script unit also applies to type sizes, so sizes are always written as "12pt" and read back in points.
/** @param {number} n @returns {string} */
function pt(n) {
  return n + "pt";
}

/** @param {Function} read */
function inPoints(read) {
  var prefs = app.scriptPreferences, old = prefs.measurementUnit;
  prefs.measurementUnit = MeasurementUnits.POINTS;
  try {
    return read();
  } finally {
    prefs.measurementUnit = old;
  }
}

/**
 * Runs one tool and returns a JSON string. Changes become a single undo step; if a tool fails halfway,
 * that step is undone so the document is left as it was.
 * @param {Function} tool @param {any} args @param {any} options
 */
function runTool(tool, args, options) {
  var prefs = app.scriptPreferences, response;
  var oldUnit = prefs.measurementUnit, oldInteraction = prefs.userInteractionLevel;
  var doc = null, undoDepth = 0;

  function call() {
    try {
      response = { ok: true, data: tool(args) };
    } catch (e) {
      response = { ok: false, code: e.toolError ? e.code : "INDESIGN_ERROR", message: String(e.message || e) };
      if (!e.toolError && e.line) response.line = e.line;
    }
  }

  try {
    prefs.userInteractionLevel = UserInteractionLevels.NEVER_INTERACT;
    prefs.measurementUnit = measurementUnit(options.units);
    if (options.undo) {
      try {
        doc = getDoc(args);
        undoDepth = doc.undoHistory.length;
      } catch (e) {} // the tool itself reports a missing document
      app.doScript(call, ScriptLanguage.JAVASCRIPT, [], UndoModes.ENTIRE_SCRIPT, options.undo);
      if (doc && !response.ok && doc.undoHistory.length > undoDepth && doc.undoName === options.undo) {
        doc.undo();
        response.rolledBack = true;
      }
    } else {
      call();
    }
  } finally {
    prefs.measurementUnit = oldUnit;
    prefs.userInteractionLevel = oldInteraction;
  }
  return toJson(response);
}
