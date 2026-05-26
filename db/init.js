const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'index.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS file_index (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      path          TEXT NOT NULL UNIQUE,
      filename      TEXT NOT NULL,
      ext           TEXT NOT NULL,
      drive         TEXT NOT NULL,
      size_kb       REAL,
      modified_at   TEXT,
      indexed_at    TEXT,
      text_content  TEXT,
      is_readable   INTEGER DEFAULT 1,
      note          TEXT
    );

    CREATE TABLE IF NOT EXISTS tags (
      id    INTEGER PRIMARY KEY AUTOINCREMENT,
      name  TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS file_tags (
      file_id INTEGER REFERENCES file_index(id) ON DELETE CASCADE,
      tag_id  INTEGER REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (file_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS starred (
      file_id    INTEGER PRIMARY KEY REFERENCES file_index(id) ON DELETE CASCADE,
      starred_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_ext      ON file_index(ext);
    CREATE INDEX IF NOT EXISTS idx_drive    ON file_index(drive);
    CREATE INDEX IF NOT EXISTS idx_modified ON file_index(modified_at);
  `);

  // Default settings
  const defaults = {
    indexed_extensions: JSON.stringify(['docx', 'pdf', 'txt', 'xls', 'xlsx', 'xlsm', 'csv']),
    exclude_paths: JSON.stringify([]),
    text_limit_kb: '500',
    pdf_scan_threshold: '50',
    app_path: path.resolve(__dirname, '..'),
    last_sync: ''
  };

  const insert = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) {
    insert.run(k, v);
  }

  // Ensure locked "อ่านไม่ได้" tag exists
  db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run('อ่านไม่ได้');
}

module.exports = { getDb };
