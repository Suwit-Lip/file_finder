const express = require('express');
const router = express.Router();
const { getDb } = require('../db/init');

router.get('/', (req, res) => {
  const db = getDb();

  const summary = db.prepare(`
    SELECT
      COUNT(*) as total_files,
      COUNT(DISTINCT drive) as total_drives,
      ROUND(SUM(size_kb) / 1024.0, 1) as total_size_mb,
      SUM(CASE WHEN is_readable=0 THEN 1 ELSE 0 END) as unreadable_count
    FROM file_index
  `).get() || { total_files: 0, total_drives: 0, total_size_mb: 0, unreadable_count: 0 };

  const byDrive = db.prepare(`
    SELECT drive, COUNT(*) as count, ROUND(SUM(size_kb)/1024.0,1) as size_mb,
           ROUND(AVG(CASE WHEN is_readable=1 THEN 100.0 ELSE 0 END),0) as readable_pct,
           MAX(indexed_at) as last_indexed
    FROM file_index GROUP BY drive ORDER BY drive
  `).all();

  // Extension breakdown per drive
  const byExt = {};
  const extRows = db.prepare(`
    SELECT drive, ext, COUNT(*) as count FROM file_index GROUP BY drive, ext
  `).all();
  const driveTotals = {};
  for (const r of byDrive) driveTotals[r.drive] = r.count;
  for (const r of extRows) {
    if (!byExt[r.drive]) byExt[r.drive] = [];
    const total = driveTotals[r.drive] || 1;
    byExt[r.drive].push({ ext: r.ext, count: r.count, pct: Math.round((r.count / total) * 100) });
  }

  // DB size
  const pageCount = db.pragma('page_count', { simple: true });
  const pageSize  = db.pragma('page_size',  { simple: true });
  const dbSizeMb  = Math.round((pageCount * pageSize) / 1024 / 1024 * 10) / 10;

  const lastSync = db.prepare("SELECT value FROM settings WHERE key='last_sync'").get()?.value || null;

  res.json({
    total_files: summary.total_files,
    total_drives: summary.total_drives,
    total_size_mb: summary.total_size_mb,
    unreadable_count: summary.unreadable_count,
    by_drive: byDrive,
    by_ext: byExt,
    db_size_mb: dbSizeMb,
    last_sync: lastSync,
  });
});

module.exports = router;
