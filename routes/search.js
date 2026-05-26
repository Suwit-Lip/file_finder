const express = require('express');
const router = express.Router();
const { getDb } = require('../db/init');

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractSnippet(text, query, contextChars = 200) {
  if (!text) return null;
  const ltext = text.toLowerCase();
  const lquery = query.toLowerCase();
  const idx = ltext.indexOf(lquery);
  if (idx === -1) return null;
  const start = Math.max(0, idx - Math.floor(contextChars / 2));
  const end = Math.min(text.length, idx + query.length + Math.floor(contextChars / 2));
  const raw = text.slice(start, end);
  // HTML-escape first, then wrap <mark> around keyword
  const escaped = escapeHtml(raw);
  const escapedQuery = escapeHtml(query);
  const re = new RegExp(escapedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const snippet = escaped.replace(re, m => `<mark>${m}</mark>`);
  return (start > 0 ? '…' : '') + snippet + (end < text.length ? '…' : '');
}

// GET /api/search?q=...&mode=all&drive=...&ext=...
router.get('/', (req, res) => {
  const { q, mode = 'all', drive, ext } = req.query;
  if (!q || !q.trim()) return res.json({ query: '', total: 0, results: [] });

  const db = getDb();
  const start = Date.now();
  const like = `%${q}%`;

  const extraConditions = [];
  const extraParams = [];
  if (drive) { extraConditions.push('f.drive = ?'); extraParams.push(drive); }
  if (ext)   { extraConditions.push('f.ext = ?');   extraParams.push(ext); }
  const extraWhere = extraConditions.length ? 'AND ' + extraConditions.join(' AND ') : '';

  const tagStmt = db.prepare(`SELECT t.name FROM tags t JOIN file_tags ft ON ft.tag_id=t.id WHERE ft.file_id=?`);
  const starStmt = db.prepare('SELECT file_id FROM starred WHERE file_id=?');

  let rows = [];

  if (mode === 'filename' || mode === 'all') {
    const r = db.prepare(`
      SELECT f.id,'filename' as match_type, f.path, f.filename, f.ext, f.drive, f.modified_at, f.text_content, f.is_readable
      FROM file_index f
      WHERE f.filename LIKE ? ${extraWhere}
      LIMIT 200
    `).all(like, ...extraParams);
    rows.push(...r);
  }
  if (mode === 'content' || mode === 'all') {
    const r = db.prepare(`
      SELECT f.id,'content' as match_type, f.path, f.filename, f.ext, f.drive, f.modified_at, f.text_content, f.is_readable
      FROM file_index f
      WHERE f.text_content LIKE ? AND f.is_readable=1 ${extraWhere}
      LIMIT 200
    `).all(like, ...extraParams);
    rows.push(...r);
  }
  if (mode === 'tag' || mode === 'all') {
    const r = db.prepare(`
      SELECT f.id,'tag' as match_type, f.path, f.filename, f.ext, f.drive, f.modified_at, f.text_content, f.is_readable
      FROM file_index f
      JOIN file_tags ft ON ft.file_id=f.id
      JOIN tags t ON t.id=ft.tag_id
      WHERE t.name LIKE ? ${extraWhere}
      LIMIT 200
    `).all(like, ...extraParams);
    rows.push(...r);
  }

  // Deduplicate by id (prefer content match)
  const seen = new Map();
  for (const r of rows) {
    if (!seen.has(r.id) || r.match_type === 'content') seen.set(r.id, r);
  }
  rows = Array.from(seen.values()).slice(0, 500);

  const results = rows.map(r => ({
    id: r.id,
    filename: r.filename,
    path: r.path,
    ext: r.ext,
    drive: r.drive,
    modified_at: r.modified_at,
    match_type: r.match_type,
    snippet: r.match_type === 'content' ? extractSnippet(r.text_content, q) : null,
    tags: tagStmt.all(r.id).map(t => t.name),
    starred: !!starStmt.get(r.id),
    is_readable: r.is_readable,
  }));

  const elapsed = Date.now() - start;
  res.json({ query: q, total: results.length, elapsed_ms: elapsed, mode, results });
});

module.exports = router;
