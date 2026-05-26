/* Sync page */
let currentMode = 'smart';
let syncRunning = false;
let es = null;
let startTime = null;
let elapsedTimer = null;

document.getElementById('i-play').innerHTML = Icons.play;
document.getElementById('i-stop').innerHTML = Icons.stop;

function setMode(mode) {
  currentMode = mode;
  ['smart', 'full'].forEach(m => {
    document.getElementById('mode-' + m).classList.toggle('active', m === mode);
  });
}

function setRunning(running) {
  syncRunning = running;
  document.getElementById('btn-start').style.display = running ? 'none' : '';
  document.getElementById('btn-cancel').style.display = running ? '' : 'none';
  document.getElementById('progress-panel').style.display = '';
  const fill = document.getElementById('progress-fill');
  if (running) fill.classList.add('running');
  else fill.classList.remove('running');
}

function updateStats(s) {
  ['added','updated','skipped','errors'].forEach(k => {
    document.getElementById('s-' + k).textContent = (s[k] || 0).toLocaleString();
  });
  const total = s.total || 0;
  const current = s.current || 0;
  document.getElementById('prog-text').textContent = `${current.toLocaleString()} / ${total.toLocaleString()}`;
  const pct = total > 0 ? Math.min(100, (current / total) * 100) : 0;
  document.getElementById('progress-fill').style.width = pct + '%';
}

function addLog(level, msg, filePath) {
  const viewer = document.getElementById('log-viewer');
  const now = new Date().toLocaleTimeString('en-GB');
  const cls = level === 'OK' ? 'ok' : level === 'WARN' ? 'warn' : level === 'ERR' ? 'err' : level === 'SKIP' ? 'skip' : '';
  const line = document.createElement('div');
  line.className = 'log-line ' + cls;
  const display = filePath || msg;
  const reason = filePath ? ' — ' + msg : '';
  line.innerHTML = `<span class="ts">[${now}]</span> <span class="ltag">[${level}]</span> ${escHtml(display)}${reason ? '<span style="color:var(--log-faint)">' + escHtml(reason) + '</span>' : ''}`;
  viewer.appendChild(line);
  viewer.scrollTop = viewer.scrollHeight;
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function startElapsed() {
  startTime = Date.now();
  elapsedTimer = setInterval(() => {
    const secs = Math.floor((Date.now() - startTime) / 1000);
    const m = Math.floor(secs / 60).toString().padStart(2,'0');
    const s = (secs % 60).toString().padStart(2,'0');
    document.getElementById('elapsed-text').textContent = `${m}:${s} elapsed`;
  }, 1000);
}

function stopElapsed() {
  clearInterval(elapsedTimer);
}

async function startSync() {
  const targetPath = document.getElementById('target-path').value.trim();
  if (!targetPath) { showToast('กรุณาระบุ path ที่ต้องการ sync'); return; }

  // Clear log
  document.getElementById('log-viewer').innerHTML = '';
  updateStats({ added:0, updated:0, skipped:0, errors:0, total:0, current:0 });

  const res = await fetch('/api/sync/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: targetPath, mode: currentMode })
  });
  if (!res.ok) {
    const err = await res.json();
    showToast('Error: ' + err.error);
    return;
  }

  setRunning(true);
  startElapsed();
  document.getElementById('sync-label').textContent = currentMode + ' · ' + targetPath;
  document.getElementById('status-pill').className = 'pill info';
  document.getElementById('status-text').textContent = 'Syncing';

  // Connect SSE
  if (es) es.close();
  es = new EventSource('/api/sync/progress');
  es.onmessage = e => {
    const d = JSON.parse(e.data);
    if (d.type === 'log') {
      addLog(d.level, d.msg, d.path);
    } else if (d.type === 'progress') {
      updateStats(d);
    } else if (d.type === 'done') {
      updateStats(d);
      setRunning(false);
      stopElapsed();
      es.close();
      document.getElementById('status-pill').className = 'pill ok';
      document.getElementById('status-text').textContent = 'Done';
      addLog('INFO', `Sync complete — added:${d.added} updated:${d.updated} skipped:${d.skipped} errors:${d.errors}`);
      showToast('Sync เสร็จแล้ว');
    }
  };
  es.onerror = () => {
    if (!syncRunning) { es.close(); return; }
  };
}

async function cancelSync() {
  await fetch('/api/sync/cancel', { method: 'POST' });
  showToast('กำลัง cancel…');
}

// Load settings info
async function loadTargetInfo() {
  try {
    const s = await fetch('/api/settings').then(r => r.json());
    document.getElementById('target-info').innerHTML =
      `<div>Extensions: <span class="mono" style="color:var(--fg-muted)">${s.extensions.join(', ')}</span></div>
       <div>Text limit: <span class="mono" style="color:var(--fg-muted)">${s.text_limit_kb} KB</span></div>`;
  } catch (e) {}
}
loadTargetInfo();

// Reconnect to ongoing sync if server restarted mid-sync
(async () => {
  try {
    const d = await fetch('/api/dashboard').then(r => r.json());
    // just check — if running state exists, SSE will send it
  } catch (e) {}
})();
