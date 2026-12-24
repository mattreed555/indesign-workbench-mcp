# Test checklist for real InDesign

Use **copies** of files, never originals. For each failure, record the InDesign version, the request and the exact error
text. Reports in a public issue are visible to everyone: remove client names, file paths and confidential content first.

## 1. Connection
- [ ] `npm run doctor` prints OK with the right InDesign version
- [ ] With InDesign closed, it says so clearly

## 2. The basics
Ask the AI for each of these, in order, in a new document:
- [ ] "Create a two-page letter-size document with half-inch margins." Check size and margins in InDesign.
- [ ] "Add a text frame at the top of page 1 with a headline, 36 points." **Is the type exactly 36 pt?** Is the frame where it says?
- [ ] "Show me page 1." The AI should describe what is really there.
- [ ] Press Ctrl+Z once. The whole last action should disappear, and nothing else.
- [ ] Text with curly quotes, accents and an emoji: does it arrive intact?

## 3. The riskiest parts
These rely on InDesign behaviour that could not be checked during development:
- [ ] **Failed actions are undone:** ask for a text frame using a colour that does not exist. No frame should be left behind, and your earlier work must be untouched.
- [ ] **Facing pages:** place a box on a right-hand page. Is it on the right page and in the right spot?
- [ ] **Your settings survive:** ruler units and PDF settings are the same afterwards
- [ ] **Straight quotes:** `check_typography`, then `fix_typography`. Do quotes curl the right way?
- [ ] **Preflight:** does it report the same problems as InDesign's own panel?
- [ ] **Data merge** with a small CSV, first as a document, then as PDF
- [ ] **Packaging** a document that has linked images
- [ ] **Tables** with a header row

## 4. Real work
- [ ] A long, real document: is anything too slow?
- [ ] Threaded frames, anchored images, tables, locked layers, parent-page items
- [ ] A document with missing fonts or links: does `inspect_document` list them?
- [ ] Two documents open: does it always change the right one?
- [ ] Leave a dialog open in InDesign and ask for something. Is the message helpful?

## 5. Coverage
- [ ] List the jobs it handled well enough to reuse
- [ ] List missing features
