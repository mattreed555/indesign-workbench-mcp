function pdfPreset(name) {
  return byName(app.pdfExportPresets, name, "PDF preset", "Available: " +
    /** @type {any} */ (app.pdfExportPresets.everyItem()).name.join(", ") + ".");
}

function exportPdf(args) {
  var doc = getDoc(args), prefs = app.pdfExportPreferences, preset = pdfPreset(args.preset);
  var oldRange = prefs.pageRange, oldView = prefs.viewPDF;
  try {
    prefs.pageRange = args.pages || PageRange.ALL_PAGES;
    prefs.viewPDF = false;
    doc.exportFile(ExportFormat.PDF_TYPE, new File(pathForInDesign(args.path)), false, preset);
  } finally {
    prefs.pageRange = oldRange;
    prefs.viewPDF = oldView;
  }
  return { exported: args.path, preset: preset.name };
}

/** Renders pages one at a time so every file name is predictable. args.files: [{ page, path }] */
function exportPages(args) {
  var doc = getDoc(args), png = args.format === "png", i;
  var prefs = /** @type {any} */ (png ? app.pngExportPreferences : app.jpegExportPreferences);
  var rangeKey = png ? "pngExportRange" : "jpegExportRange";
  var keys = ["exportResolution", "pageString", "exportingSpread", rangeKey], old = [];
  for (i = 0; i < args.files.length; i++) getPage(doc, args.files[i].page);
  for (i = 0; i < keys.length; i++) {
    try { old.push(prefs[keys[i]]); } catch (e) { old.push(undefined); }
  }
  try {
    prefs.exportResolution = args.resolution;
    prefs.exportingSpread = false;
    prefs[rangeKey] = png ? PNGExportRangeEnum.EXPORT_RANGE : ExportRangeOrAllPages.EXPORT_RANGE;
    for (i = 0; i < args.files.length; i++) {
      prefs.pageString = "+" + args.files[i].page; // "+" means position in the document, not the page's label
      doc.exportFile(png ? ExportFormat.PNG_FORMAT : ExportFormat.JPG, new File(pathForInDesign(args.files[i].path)), false);
    }
  } finally {
    for (i = 0; i < keys.length; i++) {
      try { if (old[i] !== undefined) prefs[keys[i]] = old[i]; } catch (e) {}
    }
  }
  return { exported: args.files.length };
}

function pageCount(args) {
  return { pages: getDoc(args).pages.length };
}

function exportEpub(args) {
  var doc = getDoc(args), fixed = args.layout === "fixed";
  if (!fixed) doc.epubExportPreferences.version = EpubVersion.EPUB3;
  doc.exportFile(fixed ? ExportFormat.FIXED_LAYOUT_EPUB : ExportFormat.EPUB, new File(pathForInDesign(args.path)), false);
  return { exported: args.path };
}

function packageDocument(args) {
  var doc = getDoc(args);
  if (!doc.saved || doc.modified) fail("UNSAVED_CHANGES", "Save the document before packaging it.");
  if (args.pdf_preset) pdfPreset(args.pdf_preset);
  var done = doc.packageForPrint(new File(pathForInDesign(args.folder)), args.fonts, args.links, true, true, false,
    args.ignore_errors, true, args.idml, !!args.pdf_preset, args.pdf_preset || "", false, "");
  if (!done) fail("PACKAGE_FAILED", "InDesign did not package the document, usually because of missing links or fonts. Run preflight.");
  return { packaged_to: args.folder };
}

function preflight(args) {
  var doc = getDoc(args), profile = args.profile
    ? byName(app.preflightProfiles, args.profile, "preflight profile", "Available: " +
      /** @type {any} */ (app.preflightProfiles.everyItem()).name.join(", ") + ".")
    : app.preflightProfiles[0];
  var process = /** @type {any} */ (app.preflightProcesses).add(doc, profile), issues = [];
  try {
    process.waitForProcess(args.wait_seconds);
    var results = process.aggregatedResults, rows = results && results.length > 2 ? results[2] : [];
    for (var i = 0; i < rows.length && i < 200; i++) {
      var row = [];
      for (var j = 0; j < rows[i].length; j++) row.push(String(rows[i][j]).replace(/\s+/g, " "));
      issues.push(row);
    }
    return { profile: profile.name, summary: shorten(process.processResults, 500), issue_rows: rows.length, issues: issues };
  } finally {
    process.remove();
  }
}

function dataMerge(args) {
  var doc = getDoc(args), merge = doc.dataMergeProperties, prefs = merge.dataMergePreferences;
  merge.selectDataSource(new File(pathForInDesign(args.data_file)));
  var fields = [];
  for (var i = 0; i < merge.dataMergeFields.length; i++) fields.push(merge.dataMergeFields[i].fieldName);
  var placeholders = doc.dataMergeTextPlaceholders.length + doc.dataMergeImagePlaceholders.length + doc.dataMergeQrcodePlaceholders.length;
  if (args.mode === "inspect") return { fields: fields, placeholders: placeholders };
  if (!placeholders) {
    fail("NO_PLACEHOLDERS", "The document has no data merge placeholders. In InDesign, open Window > Utilities > Data Merge and drag in: " + fields.join(", "));
  }
  prefs.recordSelection = args.records ? RecordSelection.RANGE : RecordSelection.ALL_RECORDS;
  if (args.records) prefs.recordRange = args.records;
  if (args.mode === "pdf") {
    /** @type {any} */ (merge).exportFile(new File(pathForInDesign(args.path)), pdfPreset(args.preset));
    return { exported: args.path, fields: fields };
  }
  /** @type {any} */ (merge).mergeRecords();
  return { merged_document: app.activeDocument.name, pages: app.activeDocument.pages.length, fields: fields };
}
