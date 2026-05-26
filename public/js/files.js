/* Files page — shared by files.html and starred.html */
const IS_STARRED_PAGE = document.body.dataset.page === 'starred';

let state = {
  page: 1, limit: 50, sort: 'modified_at', dir: 'desc',
  filters: { q: '', drive: '', ext: '', tag: '', starred: IS_STARRED_PAGE ? '1' : '', unreadable: '' },
  total: 0,
  allTags: [],
};

document.getElementById('i-export').innerHTML = Icons.export;

// Load dropdowns
async function loadMeta() {
  const meta = await fetch('/api/files/meta').then(r => r.json());
  const driveEl = document.getElementById('f-drive');
  const extEl = document.getElementById('f-ext');
  const tagEl = document.getElementById('f-tag');
  if (driveEl) meta.drives.forEach(d => { const o = new Option(d, d); driveEl.appendChild(o); });
  if (extEl)   meta.exts.forEach(e => { const o = new Option('.' + e, e); extEl.appendChild(o); });
  if (tagEl)   meta.tags.forEach(t => { const o = new Option(t, t); tagEl.appendChild(o); });
  state.allTags = meta.tags;
}

async function loadFiles() {
  const { page, limit, sort, dir, filters } = state;
  const params = new URLSearchParams({
    page, limit, sort, dir,
    ...(filters.drive      ? { drive: filters.drive }      : {}),
    ...(filters.ext        ? { ext: filters.ext }          : {}),
    ...(filters.tag        ? { tag: filters.tag }          : {}),
    ...(filters.starred    ? { starred: filters.starred }  : {}),
    ...(filters.unreadable ? { unreadable: '1' }           : {}),
  });
  const data = await fetch('/api/files?' + params).then(r => r.json());
  state.total = data.total;
  renderTable(data.data, filters.q);
  renderPagination(data.total, page, limit);
}

function renderTable(rows, q) {
  const tbody = document.getElementById('files-tbody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="empty">ไม่พบไฟล์</td></tr>`;
    return;
  }
  // Client-side filename filter
  const filtered = q ? rows.filter(r => r.filename.toLowerCase().includes(q.toLowerCase())) : rows;
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="empty">ไม่พบไฟล์ที่ตรงกับ "${q}"</td></tr>`;
    return;
  }
  tbody.innerHTML = filtered.map(r => rowHtml(r)).join('');
}

function rowHtml(r) {
  const star = r.starred
    ? `<button class="star-btn on" onclick="toggleStar(${r.id},this)" title="Unstar">★</button>`
    : `<button class="star-btn" onclick="toggleStar(${r.id},this)" title="Star">☆</button>`;
  const ext = extBadge(r.ext);
  const status = r.is_readable
    ? `<span class="pill ok"><span class="dot"></span>ok</span>`
    : `<span class="pill warn"><span class="dot"></span>unreadable</span>`;
  const tags = (r.tags || []).map(t => `<span class="tag-badge">${esc(t)}</span>`).join('') +
    `<span class="tag-badge" style="background:transparent;border:1px dashed var(--border-strong);color:var(--fg-faint);cursor:pointer" onclick="addTag(${r.id},this)">+ tag</span>`;
  const note = r.note
    ? `<span style="font-size:12px;color:var(--fg-muted);cursor:pointer" onclick="editNote(${r.id},this)">${esc(r.note)}</span>`
    : `<span style="font-size:12px;color:var(--fg-faint);font-style:italic;cursor:pointer" onclick="editNote(${r.id},this)">add note…</span>`;

  return `<tr data-id="${r.id}">
    <td>${star}</td>
    <td><div class="filename" onclick="copyPath('${esc(r.path)}')" title="${esc(r.path)}">${esc(r.filename)}</div></td>
    <td><div class="path" title="${esc(r.path)}">${esc(r.path)}</div></td>
    <td>${ext}</td>
    <td class="mono" style="font-size:11.5px;font-weight:600">${r.drive}</td>
    <td class="num">${fmtSize(r.size_kb)}</td>
    <td class="date">${fmtDate(r.modified_at)}</td>
    <td style="min-width:100px">${tags}</td>
    <td style="min-width:100px">${note}</td>
    <td>${status}</td>
    <td><button class="btn-icon" onclick="copyPath('${esc(r.path)}')" title="Copy path">${Icons.copy}</button></td>
  </tr>`;
}

function renderPagination(total, page, limit) {
  const pages = Math.ceil(total / limit) || 1;
  document.getElementById('page-info').textContent =
    `${((page-1)*limit+1).toLocaleString()}–${Math.min(page*limit, total).toLocaleString()} of ${total.toLocaleString()} files`;
  document.getElementById('btn-prev').disabled = page <= 1;
  document.getElementById('btn-next').disabled = page >= pages;
}

function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

/* ---- interactions ---- */
function onFilter() {
  state.filters.q     = document.getElementById('q-input')?.value || '';
  state.filters.drive = document.getElementById('f-drive')?.value || '';
  state.filters.ext   = document.getElementById('f-ext')?.value   || '';
  state.filters.tag   = document.getElementById('f-tag')?.value   || '';
  state.page = 1;
  loadFiles();
}

function toggleFilter(key) {
  const el = document.getElementById('t-' + key);
  const on = el.classList.toggle('on');
  state.filters[key] = on ? '1' : '';
  state.page = 1;
  loadFiles();
}

function goPage(delta) {
  const pages = Math.ceil(state.total / state.limit) || 1;
  state.page = Math.max(1, Math.min(pages, state.page + delta));
  loadFiles();
}

let sortDir = { modified_at: 'desc' };
function setSort(col) {
  if (state.sort === col) {
    state.dir = state.dir === 'asc' ? 'desc' : 'asc';
  } else {
    state.sort = col;
    state.dir = sortDir[col] || 'asc';
  }
  document.querySelectorAll('table.dt thead th').forEach(th => {
    th.classList.remove('sort-asc','sort-desc');
  });
  const headers = document.querySelectorAll('table.dt thead th');
  headers.forEach(th => {
    const onclick = th.getAttribute('onclick') || '';
    if (onclick.includes(`'${col}'`)) th.classList.add(state.dir === 'asc' ? 'sort-asc' : 'sort-desc');
  });
  loadFiles();
}

async function toggleStar(id, btn) {
  const res = await fetch(`/api/files/${id}/star`, { method: 'PATCH' }).then(r => r.json());
  btn.classList.toggle('on', res.starred);
  btn.textContent = res.starred ? '★' : '☆';
  if (IS_STARRED_PAGE && !res.starred) btn.closest('tr').remove();
}

async function editNote(id, el) {
  const cur = el.dataset.note || '';
  const input = document.createElement('input');
  input.className = 'note-input';
  input.value = cur === 'add note…' ? '' : el.textContent;
  el.replaceWith(input);
  input.focus();
  async function save() {
    const val = input.value.trim();
    await fetch(`/api/files/${id}/note`, { method: 'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ note: val }) });
    const span = document.createElement('span');
    span.style.cssText = val ? 'font-size:12px;color:var(--fg-muted);cursor:pointer' : 'font-size:12px;color:var(--fg-faint);font-style:italic;cursor:pointer';
    span.textContent = val || 'add note…';
    span.onclick = () => editNote(id, span);
    input.replaceWith(span);
  }
  input.addEventListener('blur', save);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = cur; input.blur(); } });
}

async function addTag(fileId, btn) {
  const tags = state.allTags;
  const select = document.createElement('select');
  select.className = 'sel';
  select.style.height = '24px';
  select.innerHTML = '<option value="">— tag —</option>' + tags.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  btn.replaceWith(select);
  select.focus();
  select.onchange = async () => {
    const tag = select.value;
    if (!tag) { select.replaceWith(btn); return; }
    await fetch(`/api/files/${fileId}/tags`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'add', tag }) });
    select.replaceWith(btn);
    loadFiles();
  };
  select.onblur = () => { setTimeout(() => { if (document.contains(select)) select.replaceWith(btn); }, 200); };
}

function exportCsv() {
  const { filters } = state;
  const params = new URLSearchParams({
    ...(filters.drive      ? { drive: filters.drive }      : {}),
    ...(filters.ext        ? { ext: filters.ext }          : {}),
    ...(filters.tag        ? { tag: filters.tag }          : {}),
    ...(filters.starred    ? { starred: '1' }              : {}),
    ...(filters.unreadable ? { unreadable: '1' }           : {}),
  });
  window.location.href = '/api/files/export?' + params;
}

// Init
loadMeta().then(() => loadFiles());
