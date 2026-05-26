/* Settings page */
let state = { extensions: [], tags: [], exclude_paths: [], app_path: '', text_limit_kb: 500, pdf_scan_threshold: 50 };

async function loadSettings() {
  const data = await fetch('/api/settings').then(r => r.json());
  state = data;
  renderExtChips();
  renderTagChips();
  renderExcludePaths();
  document.getElementById('text-limit').value = data.text_limit_kb;
  document.getElementById('pdf-threshold').value = data.pdf_scan_threshold;
  document.getElementById('app-path-display').textContent = data.app_path || '—';
}

function renderExtChips() {
  document.getElementById('ext-chips').innerHTML = state.extensions.map(ext =>
    `<span class="chip">${ext}<span class="chip-x" onclick="removeExt('${ext}')">${Icons.x}</span></span>`
  ).join('');
}

function renderTagChips() {
  document.getElementById('tag-chips').innerHTML = state.tags.map(t => {
    const locked = t === 'อ่านไม่ได้';
    return `<span class="chip${locked ? ' locked' : ''}">${t}<span class="chip-x" onclick="${locked ? '' : `removeTag('${t}')`}">${Icons.x}</span></span>`;
  }).join('');
}

function renderExcludePaths() {
  const container = document.getElementById('exclude-list');
  const rows = [];
  // App path locked row
  if (state.app_path) {
    rows.push(`<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
      <span style="color:var(--fg-muted)">${Icons.folder}</span>
      <span class="code-badge" style="flex:1">${state.app_path}</span>
      <span class="pill info" style="font-size:10.5px">app · locked</span>
    </div>`);
  }
  (state.exclude_paths || []).forEach(p => {
    rows.push(`<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
      <span style="color:var(--fg-muted)">${Icons.folder}</span>
      <span class="code-badge" style="flex:1">${p}</span>
      <button class="btn danger" style="height:24px;padding:0 8px;font-size:11.5px" onclick="removeExclude('${p.replace(/'/g,"\\'")}')">Remove</button>
    </div>`);
  });
  container.innerHTML = rows.join('') || '<div style="color:var(--fg-faint);font-size:12.5px;padding:8px 0">ไม่มี exclude paths เพิ่มเติม</div>';
}

async function addExt() {
  const input = document.getElementById('ext-input');
  const ext = input.value.trim().replace(/^\./, '').toLowerCase();
  if (!ext) return;
  await fetch('/api/settings/extensions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'add', ext }) });
  input.value = '';
  await loadSettings();
  showToast('เพิ่ม extension: ' + ext);
}

async function removeExt(ext) {
  await fetch('/api/settings/extensions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', ext }) });
  await loadSettings();
}

async function addTag() {
  const input = document.getElementById('tag-input');
  const name = input.value.trim();
  if (!name) return;
  await fetch('/api/settings/tags', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'add', name }) });
  input.value = '';
  await loadSettings();
  showToast('เพิ่ม tag: ' + name);
}

async function removeTag(name) {
  await fetch('/api/settings/tags', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', name }) });
  await loadSettings();
}

async function addExclude() {
  const input = document.getElementById('exclude-input');
  const path = input.value.trim();
  if (!path) return;
  await fetch('/api/settings/exclude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'add', path }) });
  input.value = '';
  await loadSettings();
  showToast('เพิ่ม exclude path');
}

async function removeExclude(path) {
  await fetch('/api/settings/exclude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', path }) });
  await loadSettings();
}

async function saveLimits() {
  const text_limit_kb = parseInt(document.getElementById('text-limit').value);
  const pdf_scan_threshold = parseInt(document.getElementById('pdf-threshold').value);
  await fetch('/api/settings/limits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text_limit_kb, pdf_scan_threshold }) });
  showToast('บันทึก parser limits แล้ว');
}

function showSection(id, el) {
  ['extensions','tags','exclude','limits'].forEach(s => {
    document.getElementById('sec-' + s).style.display = s === id ? '' : 'none';
  });
  document.querySelectorAll('.settings-nav a').forEach(a => a.classList.remove('active'));
  el.classList.add('active');
  return false;
}

// Enter key support
['ext-input','tag-input','exclude-input'].forEach(id => {
  document.getElementById(id)?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      if (id === 'ext-input') addExt();
      else if (id === 'tag-input') addTag();
      else addExclude();
    }
  });
});

loadSettings();
