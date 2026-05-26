/* Dashboard page */
document.getElementById('i-export').innerHTML = Icons.export;
document.getElementById('i-sync').innerHTML = Icons.sync;

const EXT_COLORS = {
  docx: 'oklch(0.55 0.13 265)',
  pdf:  'oklch(0.58 0.18 25)',
  xlsx: 'oklch(0.6 0.12 150)',
  xls:  'oklch(0.6 0.12 150)',
  xlsm: 'oklch(0.6 0.12 150)',
  csv:  'oklch(0.6 0.1 220)',
  txt:  'oklch(0.7 0.006 80)',
  doc:  'oklch(0.8 0.003 80)',
};
function extColor(ext) { return EXT_COLORS[ext] || 'oklch(0.65 0.05 265)'; }

let dashData = null;
let activeDrive = null;

async function loadDashboard() {
  const data = await fetch('/api/dashboard').then(r => r.json());
  dashData = data;

  // Stats
  document.getElementById('s-files').textContent = (data.total_files || 0).toLocaleString();
  document.getElementById('s-drives').textContent = (data.total_drives || 0).toLocaleString();

  const mb = data.total_size_mb || 0;
  if (mb >= 1024) {
    document.getElementById('s-size').textContent = (mb / 1024).toFixed(1);
    document.getElementById('s-size-unit').textContent = 'GB';
  } else {
    document.getElementById('s-size').textContent = mb.toFixed(1);
    document.getElementById('s-size-unit').textContent = 'MB';
  }

  const unread = data.unreadable_count || 0;
  const pct = data.total_files ? ((unread / data.total_files) * 100).toFixed(1) : 0;
  document.getElementById('s-unreadable').textContent = unread.toLocaleString();
  if (unread > 0) document.getElementById('s-unreadable-pct').textContent = pct + '% of total';

  if (data.last_sync) {
    document.getElementById('updated-at').textContent = new Date(data.last_sync).toLocaleString('th-TH');
  }

  renderBarChart(data.by_drive || []);
  renderDriveTable(data.by_drive || []);
}

function renderBarChart(drives) {
  const container = document.getElementById('bar-chart');
  if (!drives.length) {
    container.innerHTML = '<div class="empty" style="padding:24px">ยังไม่มีข้อมูล — รัน Sync ก่อน</div>';
    return;
  }
  const max = Math.max(...drives.map(d => d.count));
  container.innerHTML = drives.map(d => {
    const pct = max > 0 ? (d.count / max * 100).toFixed(1) : 0;
    const active = d.drive === activeDrive ? ' active' : '';
    return `<div class="bar-row${active}" onclick="drillDown('${d.drive}')">
      <span class="bar-label">${d.drive}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
      <span class="bar-meta">${d.count.toLocaleString()} · ${d.size_mb || 0} MB</span>
    </div>`;
  }).join('');
}

function drillDown(drive) {
  activeDrive = drive;
  renderBarChart(dashData.by_drive || []);
  document.getElementById('donut-title').textContent = `Extensions — ${drive}`;
  const exts = (dashData.by_ext || {})[drive] || [];
  renderDonut(exts);
}

function renderDonut(exts) {
  const svg = document.getElementById('donut-svg');
  const legend = document.getElementById('donut-legend');

  if (!exts.length) {
    svg.innerHTML = `<circle cx="60" cy="60" r="48" fill="none" stroke="var(--bg-soft)" stroke-width="22"/>
      <text x="60" y="60" text-anchor="middle" dominant-baseline="middle" style="font-family:'IBM Plex Mono',monospace;font-size:11px;fill:var(--fg-faint)">No data</text>`;
    legend.innerHTML = '';
    return;
  }

  const cx = 60, cy = 60, r = 48, strokeW = 22;
  const circumference = 2 * Math.PI * r;
  const total = exts.reduce((s, e) => s + e.count, 0);

  let offset = 0;
  // Start from top (rotate -90deg)
  const segments = exts.map(e => {
    const frac = e.count / total;
    const dash = frac * circumference;
    const seg = { ...e, dash, gap: circumference - dash, offset, color: extColor(e.ext) };
    offset += dash;
    return seg;
  });

  const circles = segments.map(s =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
      stroke="${s.color}" stroke-width="${strokeW}"
      stroke-dasharray="${s.dash.toFixed(2)} ${s.gap.toFixed(2)}"
      stroke-dashoffset="${(-s.offset + circumference / 4).toFixed(2)}"
      style="transition:stroke-dasharray .3s"/>`
  ).join('');

  svg.innerHTML = circles + `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle"
    style="font-family:'IBM Plex Mono',monospace;font-size:11px;fill:var(--fg-faint)">${total.toLocaleString()}</text>`;

  legend.innerHTML = exts.slice(0, 8).map(e =>
    `<div class="donut-legend-row">
      <div class="sw" style="background:${extColor(e.ext)}"></div>
      <span class="mono" style="font-size:11px">.${e.ext}</span>
      <span class="pct">${e.pct}%</span>
      <span class="cnt">${e.count.toLocaleString()}</span>
    </div>`
  ).join('');
}

function renderDriveTable(drives) {
  const tbody = document.getElementById('drive-tbody');
  if (!drives.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">ยังไม่มีข้อมูล</td></tr>';
    return;
  }
  tbody.innerHTML = drives.map(d => {
    const status = d.readable_pct >= 95
      ? `<span class="pill ok"><span class="dot"></span>Good</span>`
      : `<span class="pill warn"><span class="dot"></span>${d.readable_pct}% readable</span>`;
    return `<tr>
      <td class="mono" style="font-weight:700;font-size:12.5px">${d.drive}</td>
      <td class="num">${d.count.toLocaleString()}</td>
      <td class="num">${d.size_mb || 0} MB</td>
      <td class="num">${d.readable_pct || 100}%</td>
      <td class="date">${fmtDate(d.last_indexed)}</td>
      <td>${status}</td>
    </tr>`;
  }).join('');
}

function exportReport() {
  if (!dashData) return;
  const lines = [
    'File Finder — Dashboard Report',
    `Generated: ${new Date().toLocaleString()}`,
    '',
    `Total Files: ${dashData.total_files}`,
    `Total Drives: ${dashData.total_drives}`,
    `Total Size: ${dashData.total_size_mb} MB`,
    `Unreadable: ${dashData.unreadable_count}`,
    '',
    'Drive,Files,Size MB,Readable %,Last Indexed',
    ...(dashData.by_drive || []).map(d =>
      [d.drive, d.count, d.size_mb, d.readable_pct, d.last_indexed].join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'file-finder-report.txt'; a.click();
  URL.revokeObjectURL(url);
}

loadDashboard();
