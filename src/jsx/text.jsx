function textResult(frame, extra) {
  var story = frame.parentStory;
  extra.frame = describeItem(frame);
  extra.overset = story.overflows;
  return extra;
}

function applyTextFormat(doc, text, args) {
  if (args.paragraph_style) text.applyParagraphStyle(requireStyle(doc, "paragraph", args.paragraph_style), true);
  if (args.font) text.appliedFont = getFont(args.font, args.font_style || "Regular");
  else if (args.font_style) text.fontStyle = args.font_style;
  if (args.size) text.pointSize = pt(args.size);
  if (args.leading) text.leading = pt(args.leading);
  if (args.color) text.fillColor = byName(doc.swatches, args.color, "swatch", "Use list_swatches.");
  if (args.align) text.justification = ALIGN[args.align];
}

var ALIGN = {
  left: Justification.LEFT_ALIGN, center: Justification.CENTER_ALIGN, right: Justification.RIGHT_ALIGN,
  justify: Justification.LEFT_JUSTIFIED
};

/** Line breaks arrive as \n; InDesign separates paragraphs with \r. @param {string} s */
function toStoryText(s) {
  return s.replace(/\r\n|\n/g, "\r");
}

function createTextFrame(args) {
  var doc = getDoc(args), page = getPage(doc, args.page), frame = /** @type {any} */ (page.textFrames).add();
  setBox(page, frame, args.box);
  if (args.object_style) frame.applyObjectStyle(requireStyle(doc, "object", args.object_style), true);
  if (args.layer) frame.itemLayer = byName(doc.layers, args.layer, "layer", "Use list_layers.");
  if (args.name) frame.name = args.name;
  if (args.columns) frame.textFramePreferences.textColumnCount = args.columns;
  frame.contents = toStoryText(args.text);
  if (args.text) applyTextFormat(doc, frame.parentStory.texts[0], args);
  return textResult(frame, {});
}

function getText(args) {
  var doc = getDoc(args), story = getTextFrame(doc, args.frame_id).parentStory, paragraphs = [];
  var from = args.from_paragraph - 1, count = story.paragraphs.length, end = Math.min(count, from + args.limit);
  inPoints(function () {
    for (var i = from; i < end; i++) {
      var p = /** @type {any} */ (story.paragraphs[i]), first = p.characters.length ? p.characters[0] : p;
      var font = first.appliedFont;
      paragraphs.push({
        paragraph: i + 1, text: String(p.contents).replace(/\r$/, ""), style: p.appliedParagraphStyle.name,
        overrides: p.styleOverridden, font: typeof font === "string" ? font : font.name.replace("\t", " "), size: round(first.pointSize)
      });
    }
  });
  return { paragraphs: paragraphs, total_paragraphs: count, overset: story.overflows, frames: story.textContainers.length };
}

function editText(args) {
  var doc = getDoc(args), frame = getTextFrame(doc, args.frame_id), story = frame.parentStory;
  var value = args.text === undefined ? null : toStoryText(args.text), target;
  if (args.paragraph !== undefined) {
    if (args.paragraph > story.paragraphs.length) fail("NOT_FOUND", "The text has only " + story.paragraphs.length + " paragraph(s).");
    var p = story.paragraphs[args.paragraph - 1];
    if (value !== null) {
      if (args.mode !== "replace") fail("BAD_ARGUMENTS", "With paragraph, only mode \"replace\" is supported.");
      // Keep the paragraph's closing return, or it would merge with the next one.
      p.contents = value + (/\r$/.test(String(p.contents)) ? "\r" : "");
    }
    target = story.paragraphs[args.paragraph - 1];
  } else {
    if (value !== null) {
      if (args.mode === "replace") story.contents = value;
      else if (args.mode === "append") story.insertionPoints[-1].contents = value;
      else story.insertionPoints[0].contents = value;
    }
    target = story.texts[0];
  }
  applyTextFormat(doc, target, args);
  return textResult(frame, {});
}

/** args.blocks was parsed from Markdown by the server: [{ kind, runs: [{ text, bold, italic }] }] */
function insertBlocks(args) {
  var doc = getDoc(args), frame = getTextFrame(doc, args.frame_id), story = frame.parentStory;
  var i, j, missing = {}, notes = [], ranges = [], paragraphStarts = [], text = "";
  if (args.mode === "replace") story.contents = "";
  var start = story.characters.length;
  if (start && String(story.characters[-1].contents) !== "\r") text = "\r";

  for (i = 0; i < args.blocks.length; i++) {
    if (i) text += "\r";
    paragraphStarts.push(start + text.length);
    for (j = 0; j < args.blocks[i].runs.length; j++) {
      var run = args.blocks[i].runs[j];
      if (run.bold || run.italic) ranges.push({ from: start + text.length, length: run.text.length, bold: run.bold, italic: run.italic });
      text += run.text;
    }
  }
  story.insertionPoints[-1].contents = text;

  for (i = 0; i < args.blocks.length; i++) {
    var kind = args.blocks[i].kind, style = null;
    for (j = 0; j < args.styles[kind].length && !style; j++) style = getStyle(doc, "paragraph", args.styles[kind][j]);
    if (style) story.insertionPoints[paragraphStarts[i]].paragraphs[0].applyParagraphStyle(style, true);
    else if (!missing[kind]) {
      missing[kind] = true;
      notes.push("No paragraph style found for " + kind + " (looked for: " + args.styles[kind].join(", ") + ").");
    }
  }
  for (i = 0; i < ranges.length; i++) {
    var r = ranges[i], chars = /** @type {any} */ (story.characters.itemByRange(r.from, r.from + r.length - 1));
    var both = r.bold && r.italic, wanted = both ? "bold_italic" : (r.bold ? "bold" : "italic"), charStyle = null;
    for (j = 0; j < args.styles[wanted].length && !charStyle; j++) charStyle = getStyle(doc, "character", args.styles[wanted][j]);
    if (charStyle) {
      chars.appliedCharacterStyle = charStyle;
    } else {
      try {
        chars.fontStyle = both ? "Bold Italic" : (r.bold ? "Bold" : "Italic");
      } catch (e) {
        if (!missing[wanted]) notes.push("The font has no " + wanted.replace("_", " ") + " version, so that emphasis was not applied.");
        missing[wanted] = true;
      }
    }
  }
  return textResult(frame, { paragraphs_added: args.blocks.length, notes: notes });
}

function clearFind() {
  app.findTextPreferences = NothingEnum.NOTHING;
  app.changeTextPreferences = NothingEnum.NOTHING;
  app.findGrepPreferences = NothingEnum.NOTHING;
  app.changeGrepPreferences = NothingEnum.NOTHING;
}

/** @returns {any} */
function grepFind() {
  return app.findGrepPreferences;
}

/** @returns {any} */
function grepChange() {
  return app.changeGrepPreferences;
}

/** @returns {any} */
function searchScope(args) {
  var doc = getDoc(args);
  return args.frame_id === undefined ? doc : getTextFrame(doc, args.frame_id).parentStory;
}

function sample(hits, max) {
  var out = [];
  for (var i = 0; i < hits.length && i < max; i++) {
    var hit = hits[i].getElements()[0], frames = hit.parentTextFrames, frame = frames && frames.length ? frames[0] : null;
    out.push({
      match: shorten(hit.contents, 80), context: shorten(hit.paragraphs.length ? hit.paragraphs[0].contents : "", 120),
      frame_id: frame ? frame.id : null, page: frame && frame.parentPage ? frame.parentPage.documentOffset + 1 : null
    });
  }
  return out;
}

function findReplace(args) {
  var scope = searchScope(args), doc = getDoc(args), grep = args.grep, hits;
  var options = /** @type {any} */ (app.findChangeTextOptions);
  clearFind();
  try {
    var find = /** @type {any} */ (grep ? app.findGrepPreferences : app.findTextPreferences);
    var change = /** @type {any} */ (grep ? app.changeGrepPreferences : app.changeTextPreferences);
    find.findWhat = args.find;
    if (!grep) {
      options.caseSensitive = args.match_case;
      options.wholeWord = args.whole_word;
    }
    if (args.in_paragraph_style) find.appliedParagraphStyle = requireStyle(doc, "paragraph", args.in_paragraph_style);
    hits = grep ? scope.findGrep() : scope.findText();
    var result = { matches: hits.length, changed: 0, examples: sample(hits, 20) };
    if (!args.preview && hits.length) {
      if (args.replace !== undefined) change.changeTo = args.replace;
      if (args.apply_character_style) change.appliedCharacterStyle = requireStyle(doc, "character", args.apply_character_style);
      if (args.apply_paragraph_style) change.appliedParagraphStyle = requireStyle(doc, "paragraph", args.apply_paragraph_style);
      result.changed = (grep ? scope.changeGrep() : scope.changeText()).length;
    }
    return result;
  } finally {
    clearFind();
  }
}

// Order matters: whitespace first, so later rules see clean text.
var TYPOGRAPHY = [
  { rule: "double_spaces", find: "\\x{20}{2,}", change: " " },
  { rule: "trailing_spaces", find: "\\x{20}+$", change: "" },
  { rule: "empty_paragraphs", find: "\\r{2,}", change: "\\r" },
  { rule: "repeated_tabs", find: "\\t{2,}", change: "\\t" },
  { rule: "space_before_punctuation", find: "\\x{20}+([,.;:!?])", change: "$1" },
  { rule: "three_dots_to_ellipsis", find: "(?<!\\.)\\.{3}(?!\\.)", change: "~e" },
  { rule: "double_hyphen_to_em_dash", find: "(?<!-)--(?!-)", change: "~_" },
  { rule: "straight_quotes", find: "[~\"~']", change: null }
];

function typography(args) {
  var scope = searchScope(args), doc = getDoc(args), report = [], i, j, wanted;
  var oldQuotes = doc.textPreferences.typographersQuotes;
  clearFind();
  try {
    for (i = 0; i < TYPOGRAPHY.length; i++) {
      var t = TYPOGRAPHY[i];
      wanted = false;
      for (j = 0; j < args.rules.length; j++) if (args.rules[j] === t.rule) wanted = true;
      if (!wanted) continue;
      clearFind();
      grepFind().findWhat = t.find;
      var hits = scope.findGrep(), entry = { rule: t.rule, found: hits.length, examples: sample(hits, args.fix ? 0 : 5) };
      if (args.fix && hits.length) {
        if (t.change !== null) {
          grepChange().changeTo = t.change;
          scope.changeGrep();
        } else {
          // With this preference on, InDesign turns a typed straight quote into the right curly one.
          if (!oldQuotes) doc.textPreferences.typographersQuotes = true;
          var marks = ['"', "'"];
          for (j = 0; j < 2; j++) {
            clearFind();
            grepFind().findWhat = "~" + marks[j];
            grepChange().changeTo = marks[j];
            scope.changeGrep();
          }
        }
      }
      report.push(entry);
    }
    return { fixed: args.fix, rules: report };
  } finally {
    clearFind();
    if (!oldQuotes && doc.textPreferences.typographersQuotes) doc.textPreferences.typographersQuotes = false;
  }
}

function createTable(args) {
  var doc = getDoc(args), frame, page, rows = args.rows, columns = 0, i, j, flat = [];
  for (i = 0; i < rows.length; i++) columns = Math.max(columns, rows[i].length);
  if (args.header_rows >= rows.length) fail("BAD_ARGUMENTS", "A table needs at least one row that is not a header.");
  if (args.frame_id !== undefined) {
    frame = getTextFrame(doc, args.frame_id);
  } else {
    page = getPage(doc, args.page);
    frame = page.textFrames.add();
    setBox(page, frame, args.box);
  }
  var table = frame.parentStory.insertionPoints[-1].tables.add();
  table.columnCount = columns;
  table.bodyRowCount = rows.length;
  for (i = 0; i < rows.length; i++) for (j = 0; j < columns; j++) flat.push(rows[i][j] === undefined ? "" : rows[i][j]);
  table.contents = flat;
  for (i = 0; i < args.header_rows; i++) table.rows[i].rowType = RowTypes.HEADER_ROW;
  if (args.table_style) table.appliedTableStyle = byName(doc.tableStyles, args.table_style, "table style", "");
  return textResult(frame, { rows: rows.length, columns: columns });
}

function fillTable(args) {
  var story = getTextFrame(getDoc(args), args.frame_id).parentStory;
  if (args.table > story.tables.length) fail("NOT_FOUND", "The text contains " + story.tables.length + " table(s).");
  var table = story.tables[args.table - 1], rowCount = table.rows.length, columnCount = table.columns.length;
  var lastRow = args.start_row - 1 + args.rows.length;
  if (lastRow > rowCount) {
    if (!args.add_rows) fail("TABLE_TOO_SMALL", "The table has " + rowCount + " rows; the data needs " + lastRow + ". Pass add_rows: true to extend it.");
    for (var n = rowCount; n < lastRow; n++) table.rows.add(LocationOptions.AT_END);
  }
  for (var i = 0; i < args.rows.length; i++) {
    if (args.rows[i].length > columnCount) fail("TABLE_TOO_SMALL", "The table has only " + columnCount + " columns.");
    for (var j = 0; j < args.rows[i].length; j++) {
      table.rows[args.start_row - 1 + i].cells[j].contents = args.rows[i][j];
    }
  }
  return { rows: table.rows.length, columns: columnCount, overset: story.overflows };
}
