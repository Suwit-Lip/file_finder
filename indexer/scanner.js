const fs = require('fs');
const path = require('path');

const APP_PATH = path.resolve(__dirname, '..');

function shouldExclude(dirPath, excludePaths) {
  const resolved = path.resolve(dirPath);
  if (resolved.startsWith(APP_PATH)) return true;
  return (excludePaths || []).some(p => resolved.startsWith(path.resolve(p)));
}

function getDrive(filePath) {
  // Windows: first 2 chars "C:", Unix: "/"
  const match = filePath.match(/^([A-Za-z]:)/);
  return match ? match[1].toUpperCase() : '/';
}

function scanFiles(targetPath, allowedExtensions, excludePaths) {
  const results = [];
  const allowed = new Set((allowedExtensions || []).map(e => e.toLowerCase()));

  function walk(dir) {
    if (shouldExclude(dir, excludePaths)) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) { return; }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).slice(1).toLowerCase();
        if (!allowed.has(ext)) continue;
        try {
          const stat = fs.statSync(fullPath);
          results.push({
            path: fullPath,
            filename: entry.name,
            ext,
            drive: getDrive(fullPath),
            size_kb: stat.size / 1024,
            modified_at: stat.mtime.toISOString(),
          });
        } catch (e) { /* skip unreadable */ }
      }
    }
  }

  walk(targetPath);
  return results;
}

module.exports = { scanFiles, shouldExclude, getDrive };
