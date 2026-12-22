function docSummary(doc) {
  return {
    name: doc.name, path: doc.saved ? doc.fullName.fsName : null, unsaved_changes: doc.modified,
    pages: doc.pages.length, active: doc.id === app.activeDocument.id
  };
}

function getStatus() {
  var docs = [];
  for (var i = 0; i < app.documents.length; i++) docs.push(docSummary(app.documents[i]));
  var page = null;
  try {
    page = app.documents.length ? frontWindow().activePage.documentOffset + 1 : null;
  } catch (e) {} // no layout window, e.g. the story editor is in front
  return { indesign_version: app.version, documents: docs, current_page: page };
}

function inspectDocument(args) {
  var doc = getDoc(args), prefs = doc.documentPreferences, i, pages = [], fonts = [], links = [], overset = [], layers = [];
  for (i = 0; i < doc.pages.length && i < 200; i++) {
    var page = /** @type {any} */ (doc.pages[i]), m = page.marginPreferences, b = page.bounds;
    pages.push({
      page: i + 1, label: page.name, width: round(b[3] - b[1]), height: round(b[2] - b[0]), items: page.allPageItems.length,
      parent: page.appliedMaster ? page.appliedMaster.name : null,
      margins: { top: round(m.top), bottom: round(m.bottom), left: round(m.left), right: round(m.right), columns: m.columnCount }
    });
  }
  for (i = 0; i < doc.fonts.length; i++) {
    if (doc.fonts[i].status !== FontStatus.INSTALLED) {
      fonts.push({ font: doc.fonts[i].name.replace("\t", " "), status: String(doc.fonts[i].status) });
    }
  }
  for (i = 0; i < doc.links.length; i++) {
    if (doc.links[i].status !== LinkStatus.NORMAL && doc.links[i].status !== LinkStatus.LINK_EMBEDDED) {
      links.push({ file: doc.links[i].name, status: String(doc.links[i].status) });
    }
  }
  for (i = 0; i < doc.stories.length; i++) {
    if (doc.stories[i].overflows) {
      var holders = doc.stories[i].textContainers;
      overset.push({ frame_id: holders.length ? holders[holders.length - 1].id : null, starts: shorten(String(doc.stories[i].contents), 60) });
    }
  }
  for (i = 0; i < doc.layers.length; i++) layers.push(doc.layers[i].name);
  return {
    document: docSummary(doc), facing_pages: prefs.facingPages, bleed_top: round(prefs.documentBleedTopOffset), pages: pages,
    layers: layers, stories: doc.stories.length, links: doc.links.length, fonts: doc.fonts.length,
    problems: { fonts: fonts, links: links, overset_text: overset }
  };
}

function createDocument(args) {
  var doc = app.documents.add(true), prefs = doc.documentPreferences, i;
  try {
    prefs.facingPages = args.facing_pages;
    prefs.pageWidth = args.width;
    prefs.pageHeight = args.height;
    prefs.pagesPerDocument = args.pages;
    prefs.documentBleedUniformSize = true;
    prefs.documentBleedTopOffset = args.bleed;
    // Margins belong to pages, so set both existing pages and the parents that new pages copy.
    var targets = [];
    for (i = 0; i < doc.masterSpreads.length; i++) {
      for (var j = 0; j < doc.masterSpreads[i].pages.length; j++) targets.push(doc.masterSpreads[i].pages[j]);
    }
    for (i = 0; i < doc.pages.length; i++) targets.push(doc.pages[i]);
    for (i = 0; i < targets.length; i++) {
      targets[i].marginPreferences.properties = {
        top: args.margins.top, bottom: args.margins.bottom, left: args.margins.left, right: args.margins.right,
        columnCount: args.columns, columnGutter: args.column_gutter
      };
    }
  } catch (e) {
    doc.close(SaveOptions.NO); // never leave a half-configured document behind
    throw e;
  }
  return docSummary(doc);
}

function openDocument(args) {
  return docSummary(app.open(new File(pathForInDesign(args.path))));
}

function saveDocument(args) {
  var doc = getDoc(args);
  if (args.path) {
    var file = new File(pathForInDesign(args.path));
    if (args.as_copy) {
      doc.saveACopy(file);
      return { copy_saved_to: file.fsName, document: docSummary(doc) };
    }
    return docSummary(doc.save(file));
  }
  if (!doc.saved || doc.converted) fail("NEEDS_PATH", "This document has not been saved in this InDesign version yet. Pass a path.");
  /** @type {any} */ (doc).save();
  return docSummary(doc);
}

function closeDocument(args) {
  var doc = getDoc(args), name = doc.name;
  if (doc.modified && args.unsaved_changes === "refuse") {
    fail("UNSAVED_CHANGES", '"' + name + '" has unsaved changes. Ask the user whether to save or discard them.');
  }
  if (doc.modified && args.unsaved_changes === "save") {
    if (!doc.saved) fail("NEEDS_PATH", "This document was never saved. Use save_document with a path first.");
    doc.close(SaveOptions.YES);
  } else {
    doc.close(SaveOptions.NO);
  }
  return { closed: name };
}

function undoSteps(args) {
  var doc = getDoc(args), undone = [];
  for (var i = 0; i < args.steps && doc.undoHistory.length; i++) {
    undone.push(doc.undoName);
    doc.undo();
  }
  return { undone: undone };
}

function addPages(args) {
  var doc = getDoc(args), added = [], after = args.after === undefined ? doc.pages.length : args.after;
  var parent = args.parent ? byName(doc.masterSpreads, args.parent, "parent page", "inspect_document lists the ones in use.") : null;
  for (var i = 0; i < args.count; i++) {
    var page = after === 0 ? doc.pages.add(LocationOptions.AT_BEGINNING)
      : doc.pages.add(LocationOptions.AFTER, getPage(doc, after));
    if (parent) page.appliedMaster = parent;
    after = page.documentOffset + 1;
    added.push(after);
  }
  return { added: added, pages: doc.pages.length };
}

function deletePage(args) {
  var doc = getDoc(args), page = getPage(doc, args.page);
  if (doc.pages.length === 1) fail("LAST_PAGE", "A document must keep at least one page.");
  var items = page.allPageItems.length;
  page.remove();
  return { deleted_page: args.page, deleted_items: items, pages: doc.pages.length };
}

function duplicatePage(args) {
  var doc = getDoc(args), source = getPage(doc, args.page);
  var copy = source.duplicate(LocationOptions.AFTER, source);
  return { new_page: copy.documentOffset + 1, pages: doc.pages.length };
}

function goToPage(args) {
  var doc = getDoc(args), page = getPage(doc, args.page);
  app.activeDocument = doc;
  frontWindow().activePage = page;
  frontWindow().zoom(ZoomOptions.FIT_PAGE);
  return { showing_page: args.page };
}
