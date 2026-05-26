const express = require('express');
const router = express.Router();
const { getDb } = require('../db/init');

function getSetting(db, key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(db, key, value) {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

// GET /api/settings
router.get('/', (req, res) => {
  const db = getDb();
  const extensions = JSON.parse(getSetting(db, 'indexed_extensions') || '[]');
  const excludePaths = JSON.parse(getSetting(db, 'exclude_paths') || '[]');
  const textLimitKb = parseInt(getSetting(db, 'text_limit_kb') || '500');
  const pdfScanThreshold = parseInt(getSetting(db, 'pdf_scan_threshold') || '50');
  const appPath = getSetting(db, 'app_path') || '';
  const lastSync = getSetting(db, 'last_sync') || '';
  const tags = db.prepare('SELECT name FROM tags ORDER BY name').all().map(r => r.name);

  res.json({ extensions, exclude_paths: excludePaths, text_limit_kb: textLimitKb,
    pdf_scan_threshold: pdfScanThreshold, app_path: appPath, last_sync: lastSync, tags });
});

// POST /api/settings/extensions
router.post('/extensions', (req, res) => {
  const { action, ext } = req.body;
  if (!ext || !/^[a-zA-Z0-9]+$/.test(ext)) return res.status(400).json({ error: 'Invalid extension' });
  const db = getDb();
  const exts = JSON.parse(getSetting(db, 'indexed_extensions') || '[]');
  if (action === 'add') {
    if (!exts.includes(ext)) exts.push(ext);
  } else if (action === 'remove') {
    const idx = exts.indexOf(ext);
    if (idx !== -1) exts.splice(idx, 1);
  }
  setSetting(db, 'indexed_extensions', JSON.stringify(exts));
  res.json({ ok: true, extensions: exts });
});

// POST /api/settings/tags
router.post('/tags', (req, res) => {
  const { action, name } = req.body;
  if (!name) return res.status(400).json({ error: 'Missing name' });
  if (name === 'อ่านไม่ได้') return res.status(403).json({ error: 'Cannot modify locked tag' });
  const db = getDb();
  if (action === 'add') {
    db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name);
  } else if (action === 'remove') {
    db.prepare('DELETE FROM tags WHERE name = ? AND name != ?').run(name, 'อ่านไม่ได้');
  }
  const tags = db.prepare('SELECT name FROM tags ORDER BY name').all().map(r => r.name);
  res.json({ ok: true, tags });
});

// POST /api/settings/exclude
router.post('/exclude', (req, res) => {
  const { action, path: p } = req.body;
  if (!p) return res.status(400).json({ error: 'Missing path' });
  const db = getDb();
  const appPath = getSetting(db, 'app_path') || '';
  const paths = JSON.parse(getSetting(db, 'exclude_paths') || '[]');
  if (action === 'add') {
    if (!paths.includes(p)) paths.push(p);
  } else if (action === 'remove') {
    if (p === appPath) return res.status(403).json({ error: 'Cannot remove app path' });
    const idx = paths.indexOf(p);
    if (idx !== -1) paths.splice(idx, 1);
  }
  setSetting(db, 'exclude_paths', JSON.stringify(paths));
  res.json({ ok: true, exclude_paths: paths });
});

// POST /api/settings/limits
router.post('/limits', (req, res) => {
  const { text_limit_kb, pdf_scan_threshold } = req.body;
  const db = getDb();
  if (text_limit_kb !== undefined) setSetting(db, 'text_limit_kb', String(parseInt(text_limit_kb) || 500));
  if (pdf_scan_threshold !== undefined) setSetting(db, 'pdf_scan_threshold', String(parseInt(pdf_scan_threshold) || 50));
  res.json({ ok: true });
});

module.exports = router;
