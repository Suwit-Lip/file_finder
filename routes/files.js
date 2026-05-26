const express = require('express');
const router = express.Router();
const { getDb } = require('../db/init');

// GET /api/files
router.get('/', (req, res) => {
  const db = getDb();
  const { drive, ext, tag, starred, unreadable, page = 1, limit = 50, sort = 'modified_at', dir = 'desc' } = req.query;

  const allowedSorts = ['filename','ext','drive','size_kb','modified_at','indexed_at'];
  const sortCol = allowedSorts.includes(sort) ? sort : 'modified_at';
  const sortDir = dir === 'asc' ? 'ASC' : 'DESC';

  const conditions = [];
  const params = [];

  if (drive) { conditions.push('f.drive = ?'); params.push(drive); }
  if (ext) { conditions.push('f.ext = ?'); params.push(ext); }
  if (unreadable === '1') { conditions.push('f.is_readable = 0'); }
  if (starred === '1') { conditions.push('s.file_id IS NOT NULL'); }
  if (tag) {
    conditions.push('f.id IN (SELECT ft.file_id FROM file_tags ft JOIN tags t ON t.id=ft.tag_id WHERE t.name=?)');
    params.push(tag);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const baseQuery = `
    FROM file_index f
    LEFT JOIN starred s ON s.file_id = f.id
    ${where}
  `;

  const total = db.prepare(`SELECT COUNT(*) as cnt ${baseQuery}`).get(...params).cnt;
  const rows = db.prepare(`
    SELECT f.id, f.path, f.filename, f.ext, f.drive, f.size_kb, f.modified_at, f.indexed_at,
           f.is_readable, f.note, s.file_id IS NOT NULL as starred
    ${baseQuery}
    ORDER BY f.${sortCol} ${sortDir}
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(limit), offset);

  // Attach tags
  const tagStmt = db.prepare(`
    SELECT t.name FROM tags t
    JOIN file_tags ft ON ft.tag_id = t.id
    WHERE ft.file_id = ?
  `);
  const data = rows.map(r => ({ ...r, starred: !!r.starred, tags: tagStmt.all(r.id).map(t => t.name) }));

  res.json({ total, page: parseInt(page), limit: parseInt(limit), data });
});

// GET /api/files/export  — CSV
router.get('/export', (req, res) => {
  const db = getDb();
  const { drive, ext, tag, starred, unreadable } = req.query;

  const conditions = [];
  const params = [];
  if (drive) { conditions.push('f.drive = ?'); params.push(drive); }
  if (ext)   { conditions.push('f.ext = ?');   params.push(ext); }
  if (unreadable === '1') conditions.push('f.is_readable = 0');
  if (starred === '1')    conditions.push('s.file_id IS NOT NULL');
  if (tag) {
    conditions.push('f.id IN (SELECT ft.file_id FROM file_tags ft JOIN tags t ON t.id=ft.tag_id WHERE t.name=?)');
    params.push(tag);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const rows = db.prepare(`
    SELECT f.filename, f.path, f.ext, f.drive, f.size_kb, f.modified_at, f.indexed_at, f.is_readable, f.note
    FROM file_index f LEFT JOIN starred s ON s.file_id = f.id
    ${where} ORDER BY f.modified_at DESC
  `).all(...params);

  const csv = ['filename,path,ext,drive,size_kb,modified_at,indexed_at,readable,note',
    ...rows.map(r => [r.filename, r.path, r.ext, r.drive, r.size_kb, r.modified_at, r.indexed_at,
      r.is_readable ? 'yes' : 'no', r.note || ''].map(v => `"${String(v).replace(/"/g,'""')}"`).join(','))
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="file-finder-export.csv"');
  res.send(csv);
});

// GET /api/files/meta  — drives + extensions lists for dropdowns
router.get('/meta', (req, res) => {
  const db = getDb();
  const drives = db.prepare('SELECT DISTINCT drive FROM file_index ORDER BY drive').all().map(r => r.drive);
  const exts = db.prepare('SELECT DISTINCT ext FROM file_index ORDER BY ext').all().map(r => r.ext);
  const tags = db.prepare('SELECT name FROM tags ORDER BY name').all().map(r => r.name);
  res.json({ drives, exts, tags });
});

// PATCH /api/files/:id/star
router.patch('/:id/star', (req, res) => {
  const db = getDb();
  const id = parseInt(req.params.id);
  const existing = db.prepare('SELECT file_id FROM starred WHERE file_id = ?').get(id);
  if (existing) {
    db.prepare('DELETE FROM starred WHERE file_id = ?').run(id);
    res.json({ starred: false });
  } else {
    db.prepare('INSERT OR IGNORE INTO starred (file_id, starred_at) VALUES (?, ?)').run(id, new Date().toISOString());
    res.json({ starred: true });
  }
});

// PATCH /api/files/:id/note
router.patch('/:id/note', (req, res) => {
  const db = getDb();
  const { note } = req.body;
  db.prepare('UPDATE file_index SET note = ? WHERE id = ?').run(note || null, parseInt(req.params.id));
  res.json({ ok: true });
});

// POST /api/files/:id/tags
router.post('/:id/tags', (req, res) => {
  const db = getDb();
  const { action, tag } = req.body;
  const fileId = parseInt(req.params.id);
  let tagRow = db.prepare('SELECT id FROM tags WHERE name = ?').get(tag);
  if (!tagRow) {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run(tag);
    tagRow = db.prepare('SELECT id FROM tags WHERE name = ?').get(tag);
  }
  if (action === 'add') {
    db.prepare('INSERT OR IGNORE INTO file_tags (file_id, tag_id) VALUES (?, ?)').run(fileId, tagRow.id);
  } else {
    db.prepare('DELETE FROM file_tags WHERE file_id = ? AND tag_id = ?').run(fileId, tagRow.id);
  }
  const tags = db.prepare('SELECT t.name FROM tags t JOIN file_tags ft ON ft.tag_id=t.id WHERE ft.file_id=?').all(fileId).map(t=>t.name);
  res.json({ ok: true, tags });
});

module.exports = router;
