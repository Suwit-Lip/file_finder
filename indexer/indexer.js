const { getDb } = require('../db/init');
const { parseFile } = require('./parser');

function getOrCreateTag(db, name) {
  db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name);
  return db.prepare('SELECT id FROM tags WHERE name = ?').get(name).id;
}

function autoTagUnreadable(db, fileId) {
  const tagId = getOrCreateTag(db, 'อ่านไม่ได้');
  db.prepare('INSERT OR IGNORE INTO file_tags (file_id, tag_id) VALUES (?, ?)').run(fileId, tagId);
}

async function indexFile(file, textLimitKb) {
  const db = getDb();
  const { text, readable, reason } = await parseFile(file.path, file.ext, textLimitKb);
  const now = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT OR REPLACE INTO file_index
      (path, filename, ext, drive, size_kb, modified_at, indexed_at, text_content, is_readable)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(file.path, file.filename, file.ext, file.drive,
    Math.round(file.size_kb * 10) / 10,
    file.modified_at, now, text || null, readable ? 1 : 0);

  const row = db.prepare('SELECT id FROM file_index WHERE path = ?').get(file.path);
  if (row && !readable) autoTagUnreadable(db, row.id);

  return { readable, reason };
}

async function reIndexFile(file, textLimitKb) {
  return indexFile(file, textLimitKb);
}

function cleanDeletedFiles(targetPath) {
  const db = getDb();
  const fs = require('fs');
  const rows = db.prepare(
    "SELECT id, path FROM file_index WHERE path LIKE ? OR path LIKE ?"
  ).all(targetPath + '%', targetPath.replace(/\\/g, '/') + '%');

  let deleted = 0;
  for (const row of rows) {
    if (!fs.existsSync(row.path)) {
      db.prepare('DELETE FROM file_index WHERE id = ?').run(row.id);
      deleted++;
    }
  }
  return deleted;
}

module.exports = { indexFile, reIndexFile, cleanDeletedFiles };
