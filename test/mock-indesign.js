import vm from 'node:vm';

/**
 * A deliberately small stand-in for InDesign: enough objects to run real generated scripts and see their effects.
 * It proves our logic, not InDesign's behaviour; that needs docs/TESTING.md on a real machine.
 */
export class MockBridge {
  name = 'mock';
  log = [];
  constructor() {
    const { log } = this;
    const names = (keys) => Object.fromEntries(keys.map((k) => [k, { toString: () => k }]));
    let nextId = 100;
    const items = [];
    const valid = { isValid: true };
    class TextFrame {
      constructor(page) {
        Object.assign(this, { id: nextId++, isValid: true, parentPage: page, itemLayer: { name: 'Layer 1' }, geometricBounds: [0, 0, 1, 1], tables: [], allPageItems: [], textFramePreferences: {}, name: '' });
        const frame = this;
        const text = {
          set pointSize(v) { log.push(`size ${v}`); }, set fillColor(v) { log.push(`color ${v.name}`); },
        };
        this.parentStory = { overflows: false, texts: [text], get contents() { return frame.contents; } };
        this.contents = '';
        items.push(this);
      }
      get overflows() { return this.contents.length > 1000; }
      getElements() { return [this]; }
      remove() { items.splice(items.indexOf(this), 1); doc.changed('remove'); }
    }
    const makePage = (i) => ({
      documentOffset: i, bounds: [0, i * 210, 297, (i + 1) * 210], // spread-style coordinates, as with facing pages
      get allPageItems() { return items.filter((x) => x.parentPage === this); },
      textFrames: { add() { doc.changed('add frame'); return new TextFrame(doc.pages[i]); } },
      remove() { doc.pages.splice(i, 1); doc.changed('remove page'); },
    });
    const doc = this.doc = {
      id: 1, name: 'demo.indd', saved: true, modified: false, fullName: { fsName: 'C:\\demo.indd' }, undoHistory: [], undoName: '',
      changed(what) { log.push(what); this.modified = true; this.dirty = true; },
      undo() { log.push(`undo ${this.undoName}`); this.undoHistory.shift(); },
      close(how) { log.push(`close ${how}`); },
      pageItems: { itemByID: (id) => items.find((x) => x.id === id) ?? { isValid: false } },
      swatches: { itemByName: (name) => (name === 'Black' ? { ...valid, name } : { isValid: false }) },
    };
    doc.pages = [makePage(0), makePage(1)];
    const app = this.app = {
      version: '22.0', documents: [doc], activeDocument: doc, selection: [], activeWindow: { activePage: doc.pages[0] },
      scriptPreferences: { measurementUnit: 'user unit', userInteractionLevel: 'user level' },
      doScript(fn, lang, args, mode, name) {
        doc.dirty = false;
        fn();
        if (doc.dirty) { doc.undoHistory.unshift(name); doc.undoName = name; }
      },
    };
    this.globals = {
      app, File: function File(p) { this.fsName = p; }, ScriptLanguage: names(['JAVASCRIPT']), UndoModes: names(['ENTIRE_SCRIPT']),
      UserInteractionLevels: names(['NEVER_INTERACT']), MeasurementUnits: names(['POINTS', 'MILLIMETERS', 'INCHES_DECIMAL']),
      Justification: names(['LEFT_ALIGN', 'CENTER_ALIGN', 'RIGHT_ALIGN', 'LEFT_JUSTIFIED']), SaveOptions: names(['YES', 'NO']), FitOptions: names([]),
    };
  }

  async execute(source) {
    this.lastSource = source;
    const context = vm.createContext({ ...this.globals });
    vm.runInContext('delete globalThis.JSON; delete String.prototype.trim; delete Array.prototype.forEach;', context); // as in ExtendScript
    return vm.runInContext(source, context);
  }
}
