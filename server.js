const express = require('express');
const path = require('path');
const fs = require('fs');
const { getDb } = require('./db/init');

const app = express();
const PORT = 3000;

// Write app path for scanner exclusion
fs.writeFileSync(path.join(__dirname, '.app-path'), __dirname, 'utf8');

// Update app_path in DB to current __dirname
const db = getDb();
db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('app_path', ?)").run(__dirname);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/files',     require('./routes/files'));
app.use('/api/search',    require('./routes/search'));
app.use('/api/sync',      require('./routes/sync'));
app.use('/api/settings',  require('./routes/settings'));

// SPA fallback for HTML pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`File Finder running at http://localhost:${PORT}`);
});
