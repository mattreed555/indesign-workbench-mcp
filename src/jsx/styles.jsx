function listStyles(args) {
  var doc = getDoc(args), kinds = ["paragraph", "character", "object"], result = {};
  inPoints(function () {
    for (var k = 0; k < kinds.length; k++) {
      if (args.kind !== "all" && args.kind !== kinds[k]) continue;
      var all = allStyles(doc, kinds[k]), out = [];
      for (var i = 0; i < all.length; i++) {
        var s = /** @type {any} */ (all[i]), entry = { name: s.name };
        if (s.parent.constructor.name.indexOf("StyleGroup") > 0) entry.group = s.parent.name;
        if (kinds[k] === "paragraph") {
          var font = s.appliedFont;
          entry.font = typeof font === "string" ? font : font.fontFamily;
          entry.font_style = s.fontStyle;
          entry.size = round(s.pointSize);
          entry.leading = s.leading === Leading.AUTO ? "auto" : round(s.leading);
        }
        out.push(entry);
      }
      result[kinds[k] + "_styles"] = out;
    }
  });
  return result;
}

function saveStyle(args) {
  var doc = getDoc(args), style = getStyle(doc, args.kind, args.name), created = !style;
  var swatchHint = "Use list_swatches, or create_swatch to add it.";
  if (style && style.name.charAt(0) === "[") fail("BUILT_IN", "Built-in styles such as [None] cannot be changed.");
  if (created) {
    var home = /** @type {any} */ (args.kind === "paragraph" ? doc.paragraphStyles : (args.kind === "character" ? doc.characterStyles : doc.objectStyles));
    style = home.add({ name: args.name });
  }
  if (args.based_on) style.basedOn = requireStyle(doc, args.kind, args.based_on);
  if (args.kind === "object") {
    if (args.fill) { style.enableFill = true; style.fillColor = byName(doc.swatches, args.fill, "swatch", swatchHint); }
    if (args.stroke) { style.enableStroke = true; style.strokeColor = byName(doc.swatches, args.stroke, "swatch", swatchHint); }
    if (args.stroke_weight !== undefined) { style.enableStroke = true; style.strokeWeight = pt(args.stroke_weight); }
    return { style: args.name, kind: args.kind, created: created };
  }
  if (args.font) style.appliedFont = getFont(args.font, args.font_style || "Regular");
  if (args.font_style) style.fontStyle = args.font_style;
  if (args.size) style.pointSize = pt(args.size);
  if (args.leading) style.leading = args.leading === "auto" ? Leading.AUTO : pt(args.leading);
  if (args.tracking !== undefined) style.tracking = args.tracking;
  if (args.color) style.fillColor = byName(doc.swatches, args.color, "swatch", swatchHint);
  if (args.kind === "paragraph") {
    if (args.align) {
      style.justification = { left: Justification.LEFT_ALIGN, center: Justification.CENTER_ALIGN,
        right: Justification.RIGHT_ALIGN, justify: Justification.LEFT_JUSTIFIED }[args.align];
    }
    if (args.space_before !== undefined) style.spaceBefore = pt(args.space_before);
    if (args.space_after !== undefined) style.spaceAfter = pt(args.space_after);
    if (args.first_line_indent !== undefined) style.firstLineIndent = pt(args.first_line_indent);
    if (args.hyphenation !== undefined) style.hyphenation = args.hyphenation;
    if (args.next_style) style.nextStyle = requireStyle(doc, "paragraph", args.next_style);
  }
  return { style: args.name, kind: args.kind, created: created };
}

function listFonts(args) {
  var names = /** @type {any} */ (app.fonts.everyItem()).name, families = {}, out = [], needle = args.search.toLowerCase();
  for (var i = 0; i < names.length; i++) {
    var parts = names[i].split("\t");
    if (parts[0].toLowerCase().indexOf(needle) < 0) continue;
    if (!families.hasOwnProperty(parts[0])) {
      if (out.length >= 50) continue;
      families[parts[0]] = [];
      out.push({ family: parts[0], styles: families[parts[0]] });
    }
    families[parts[0]].push(parts[1] || "Regular");
  }
  return { fonts: out };
}

function listSwatches(args) {
  var doc = getDoc(args), out = [];
  for (var i = 0; i < doc.swatches.length; i++) {
    var s = /** @type {any} */ (doc.swatches[i]).getElements()[0], entry = { name: s.name, type: s.constructor.name };
    if (s.constructor.name === "Color") {
      entry.space = String(s.space);
      entry.model = String(s.model);
      entry.values = [];
      for (var j = 0; j < s.colorValue.length; j++) entry.values.push(round(s.colorValue[j]));
    }
    out.push(entry);
  }
  return { swatches: out };
}

function createSwatch(args) {
  var doc = getDoc(args);
  if (doc.swatches.itemByName(args.name).isValid) fail("ALREADY_EXISTS", 'A swatch named "' + args.name + '" already exists.');
  doc.colors.add({
    name: args.name, space: args.space === "cmyk" ? ColorSpace.CMYK : ColorSpace.RGB,
    model: args.spot ? ColorModel.SPOT : ColorModel.PROCESS, colorValue: args.values
  });
  return { swatch: args.name };
}
