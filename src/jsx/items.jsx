function listItems(args) {
  var page = getPage(getDoc(args), args.page), all = page.allPageItems, items = [];
  for (var i = 0; i < all.length && i < args.limit; i++) items.push(describeItem(all[i].getElements()[0]));
  return { page: args.page, total: all.length, items: items };
}

function getSelection() {
  if (app.documents.length === 0) fail("NO_DOCUMENT", "No document is open.");
  var chosen = /** @type {any} */ (app.selection), items = [];
  for (var i = 0; i < chosen.length; i++) {
    var it = chosen[i];
    if (it.hasOwnProperty("parentTextFrames")) { // text or a cursor, not an object
      items.push({
        type: it.constructor.name, text: shorten(it.contents, 2000),
        frame_id: it.parentTextFrames.length ? it.parentTextFrames[0].id : null,
        paragraph_style: it.appliedParagraphStyle ? it.appliedParagraphStyle.name : null
      });
    } else if (it.hasOwnProperty("geometricBounds")) {
      items.push(describeItem(it));
    } else {
      items.push({ type: it.constructor.name });
    }
  }
  return { selection: items };
}

function finishItem(doc, item, args) {
  if (args.name !== undefined) item.name = args.name;
  if (args.layer) item.itemLayer = byName(doc.layers, args.layer, "layer", "Use list_layers.");
  if (args.object_style) item.applyObjectStyle(requireStyle(doc, "object", args.object_style), true);
  if (args.fill) item.fillColor = byName(doc.swatches, args.fill, "swatch", "Use list_swatches.");
  if (args.fill_tint !== undefined) item.fillTint = args.fill_tint;
  if (args.stroke) item.strokeColor = byName(doc.swatches, args.stroke, "swatch", "Use list_swatches.");
  if (args.stroke_weight !== undefined) item.strokeWeight = pt(args.stroke_weight);
  return describeItem(item);
}

function createShape(args) {
  var doc = getDoc(args), page = /** @type {any} */ (getPage(doc, args.page));
  var item = args.shape === "ellipse" ? page.ovals.add() : page.rectangles.add();
  setBox(page, item, args.box);
  if (args.corner_radius) {
    var corners = ["topLeft", "topRight", "bottomLeft", "bottomRight"];
    for (var i = 0; i < 4; i++) {
      item[corners[i] + "CornerOption"] = CornerOptions.ROUNDED_CORNER;
      item[corners[i] + "CornerRadius"] = args.corner_radius;
    }
  }
  return finishItem(doc, item, args);
}

var FITS = {
  fit: FitOptions.PROPORTIONALLY, fill: FitOptions.FILL_PROPORTIONALLY, stretch: FitOptions.CONTENT_TO_FRAME,
  center: FitOptions.CENTER_CONTENT, frame_to_content: FitOptions.FRAME_TO_CONTENT
};

function placeImage(args) {
  var doc = getDoc(args), frame, page;
  if (args.frame_id !== undefined) {
    frame = getItem(doc, args.frame_id);
  } else {
    page = getPage(doc, args.page);
    frame = page.rectangles.add();
    frame.strokeWeight = 0;
    setBox(page, frame, args.box);
  }
  frame.place(new File(pathForInDesign(args.path)));
  frame.fit(FITS[args.fit]);
  if (args.fit === "fit") frame.fit(FitOptions.CENTER_CONTENT);
  return finishItem(doc, frame, args);
}

function updateItem(args) {
  var doc = getDoc(args), item = getItem(doc, args.item_id);
  if (args.box) {
    if (!item.parentPage) fail("NOT_ON_A_PAGE", "This item sits on the pasteboard, so it has no page position.");
    var now = readBox(item), box = {};
    for (var k in now) box[k] = args.box[k] === undefined ? now[k] : args.box[k];
    setBox(item.parentPage, item, box);
  }
  if (args.rotation !== undefined) item.rotationAngle = args.rotation;
  if (args.arrange === "front") item.bringToFront();
  if (args.arrange === "back") item.sendToBack();
  return finishItem(doc, item, args);
}

function deleteItem(args) {
  var item = getItem(getDoc(args), args.item_id), was = describeItem(item);
  item.remove();
  return { deleted: was };
}

function listLayers(args) {
  var doc = getDoc(args), layers = [];
  for (var i = 0; i < doc.layers.length; i++) {
    var l = doc.layers[i];
    layers.push({ name: l.name, visible: l.visible, locked: l.locked, printable: l.printable, active: l.id === /** @type {Layer} */ (doc.activeLayer).id });
  }
  return { layers: layers };
}

function saveLayer(args) {
  var doc = getDoc(args), layer = /** @type {any} */ (doc.layers.itemByName(args.name)), created = !layer.isValid;
  if (created) layer = doc.layers.add({ name: args.name });
  if (args.rename) layer.name = args.rename;
  if (args.visible !== undefined) layer.visible = args.visible;
  if (args.printable !== undefined) layer.printable = args.printable;
  if (args.active) doc.activeLayer = layer;
  if (args.locked !== undefined) layer.locked = args.locked;
  return { layer: layer.name, created: created };
}
