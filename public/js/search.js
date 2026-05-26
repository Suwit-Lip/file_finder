/* Search page */
let currentMode = 'all';
let lastResults = [];

document.getElementById('i-export').innerHTML = Icons.export;

// Load dropdowns
async function loadMeta() {
  const meta = await fetch('/api/files/meta').then(r => r.json());
  const driveEl = document.getElementById('f-drive');
  const extEl = document.getElementById('f-ext');
  meta.drives.forEach(d => driveEl.appendChild(new Option(d, d)));
  meta.exts.forEach(e => extEl.appendChild(new Option('.' + e, e)));
}
loadMeta();

function setMode(mode, el) {
  currentMode = mode;
  document.querySelectorAll('.mode-pill').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
}

async function doSearch() {
  const q = document.getElementById('q-input').value.trim();
  if (!q) return;
  const drive = document.getElementById('f-drive').value;
  const ext = document.getElementById('f-ext').value;
  const btn = document.getElementById('btn-search');
  btn.disabled = true;
  btn.textContent = 'Searching…';

  const params = new URLSearchParams({ q, mode: currentMode, ...(drive ? { drive } : {}), ...(ext ? { ext } : {}) });
  const data = await fetch('/api/search?' + params).then(r => r.json());
  lastResults = data.results || [];
  btn.disabled = false;
  btn.textContent = 'Search';

  renderResults(data);
}

function renderResults(data) {
  const panel = document.getElementById('results-panel');
  const header = document.getElementById('results-header');
  const meta = document.getElementById('results-meta');
  const body = document.getElementById('results-body');

  panel.style.display = '';
  header.innerHTML = `<b>${data.total.toLocaleString()}</b> results for <span class="pill info" style="font-size:11px">${esc(data.query)}</span>`;
  meta.textContent = `${data.elapsed_ms}ms · SQLite LIKE · mode = ${data.mode}`;

  if (!data.results.length) {
    body.innerHTML = '<div class="empty">ไม่พบผลลัพธ์</div>';
    document.getElementById('btn-export').style.display = 'none';
    return;
  }

  body.innerHTML = data.results.map((r, i) => resultRow(r, i + 1, data.query)).join('');
  document.getElementById('btn-export').style.display = '';
}

function resultRow(r, idx, q) {
  const matchPill = `<span class="pill ${r.match_type === 'content' ? 'info' : 'ok'}" style="font-size:10.5px">${r.match_type}</span>`;
  const starBtn = `<button class="star-btn${r.starred ? ' on' : ''}" onclick="toggleStar(${r.id},this)" style="font-size:15px">${r.starred ? '★' : '☆'}</button>`;
  const tags = (r.tags || []).map(t => `<span class="tag-badge">${esc(t)}</span>`).join('');
  const snippet = r.snippet ? `<div class="result-snippet">${r.snippet}</div>` : '';
  const tagRow = tags ? `<div class="result-tags" style="margin-top:4px">${tags}</div>` : '';

  return `<div class="result-row">
    <div class="result-idx">#${String(idx).padStart(2,'0')}</div>
    <div>
      <div class="result-name">
        ${esc(r.filename)}
        <span class="badge ${r.ext}">${r.ext}</span>
        ${matchPill}
        ${r.starred ? starBtn : ''}
      </div>
      <div class="result-path">${esc(r.path)}</div>
      ${snippet}
      ${tagRow}
    </div>
    <div class="result-meta">
      <span>${fmtDate(r.modified_at)}</span>
      <div class="result-actions">
        ${!r.starred ? starBtn : ''}
        <button class="btn-icon" onclick="copyPath('${esc(r.path)}')" title="Copy path">${Icons.copy}</button>
      </div>
    </div>
  </div>`;
}

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

async function toggleStar(id, btn) {
  const res = await fetch(`/api/files/${id}/star`, { method: 'PATCH' }).then(r => r.json());
  btn.classList.toggle('on', res.starred);
  btn.textContent = res.starred ? '★' : '☆';
}

function exportCsv() {
  if (!lastResults.length) return;
  const header = 'filename,path,ext,drive,modified_at,match_type,tags';
  const rows = lastResults.map(r => [r.filename, r.path, r.ext, r.drive, r.modified_at, r.match_type, (r.tags||[]).join(';')]
    .map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'search-results.csv'; a.click();
  URL.revokeObjectURL(url);
}

// Enter key
document.getElementById('q-input').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
