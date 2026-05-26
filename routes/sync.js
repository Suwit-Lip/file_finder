const express = require('express');
const router = express.Router();
const path = require('path');
const { getDb } = require('../db/init');
const { scanFiles } = require('../indexer/scanner');
const { indexFile, reIndexFile, cleanDeletedFiles } = require('../indexer/indexer');

let syncState = {
  running: false,
  cancel: false,
  clients: [],   // SSE response objects
  stats: { added: 0, updated: 0, skipped: 0, errors: 0, total: 0, current: 0 },
};

function emit(type, data) {
  const payload = JSON.stringify({ type, ...data });
  syncState.clients = syncState.clients.filter(res => {
    try { res.write(`data: ${payload}\n\n`); return true; }
    catch (e) { return false; }
  });
}

function emitLog(level, msg, filePath = '') {
  emit('log', { level, msg, path: filePath });
}

// GET /api/sync/progress  — SSE
router.get('/progress', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send current state immediately
  res.write(`data: ${JSON.stringify({ type: 'state', running: syncState.running, stats: syncState.stats })}\n\n`);

  syncState.clients.push(res);
  req.on('close', () => {
    syncState.clients = syncState.clients.filter(c => c !== res);
  });
});

// POST /api/sync/start
router.post('/start', async (req, res) => {
  if (syncState.running) return res.status(409).json({ error: 'Sync already running' });

  const { path: targetPath, mode } = req.body;
  if (!targetPath) return res.status(400).json({ error: 'Missing path' });

  res.json({ ok: true });

  // Run async
  runSync(targetPath, mode || 'smart').catch(err => {
    emitLog('ERR', 'Fatal: ' + err.message);
    syncState.running = false;
    emit('done', syncState.stats);
  });
});

// POST /api/sync/cancel
router.post('/cancel', (req, res) => {
  syncState.cancel = true;
  res.json({ ok: true });
});

async function runSync(targetPath, mode) {
  const db = getDb();
  const exts = JSON.parse(db.prepare("SELECT value FROM settings WHERE key='indexed_extensions'").get()?.value || '[]');
  const excludePaths = JSON.parse(db.prepare("SELECT value FROM settings WHERE key='exclude_paths'").get()?.value || '[]');
  const textLimitKb = parseInt(db.prepare("SELECT value FROM settings WHERE key='text_limit_kb'").get()?.value || '500');

  syncState.running = true;
  syncState.cancel = false;
  syncState.stats = { added: 0, updated: 0, skipped: 0, errors: 0, total: 0, current: 0 };
  emit('start', { path: targetPath, mode });

  emitLog('INFO', `Scanning ${targetPath} …`);
  const files = scanFiles(targetPath, exts, excludePaths);
  syncState.stats.total = files.length;
  emitLog('INFO', `Found ${files.length} files`);
  emit('progress', { ...syncState.stats });

  const getExisting = db.prepare('SELECT indexed_at, modified_at FROM file_index WHERE path = ?');

  if (mode === 'full') {
    // Delete all records under targetPath
    db.prepare("DELETE FROM file_index WHERE path LIKE ? OR path LIKE ?").run(
      targetPath + '%', targetPath.replace(/\\/g, '/') + '%'
    );
    emitLog('INFO', 'Full index: cleared old records');
  }

  for (const file of files) {
    if (syncState.cancel) {
      emitLog('WARN', 'Cancelled by user');
      break;
    }

    syncState.stats.current++;
    emit('progress', { ...syncState.stats });

    const existing = getExisting.get(file.path);
    const needsIndex = mode === 'full' || !existing;
    const needsUpdate = existing && file.modified_at > existing.indexed_at;

    if (needsIndex) {
      try {
        const r = await indexFile(file, textLimitKb);
        if (r.readable) {
          syncState.stats.added++;
          emitLog('OK', file.filename, file.path);
        } else {
          syncState.stats.added++;
          emitLog('WARN', `${file.filename} — ${r.reason || 'unreadable'}`, file.path);
        }
      } catch (e) {
        syncState.stats.errors++;
        emitLog('ERR', `${file.filename} — ${e.message}`, file.path);
      }
    } else if (needsUpdate) {
      try {
        const r = await reIndexFile(file, textLimitKb);
        syncState.stats.updated++;
        emitLog(r.readable ? 'OK' : 'WARN', `updated: ${file.filename}`, file.path);
      } catch (e) {
        syncState.stats.errors++;
        emitLog('ERR', `${file.filename} — ${e.message}`, file.path);
      }
    } else {
      syncState.stats.skipped++;
      emitLog('SKIP', `skip: ${file.filename}`, file.path);
    }
  }

  if (mode !== 'full' && !syncState.cancel) {
    const deleted = cleanDeletedFiles(targetPath);
    if (deleted > 0) emitLog('INFO', `Removed ${deleted} deleted file records`);
  }

  // Update last_sync
  const now = new Date().toISOString();
  db.prepare("INSERT OR REPLACE INTO settings (key,value) VALUES ('last_sync',?)").run(now);

  syncState.running = false;
  emit('done', { ...syncState.stats });
}

module.exports = router;
