/* Shared shell: sidebar + topbar. Include after icons.js */
(function () {
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', href: '/index.html' },
    { id: 'files',     label: 'Files',     icon: 'files',     href: '/files.html' },
    { id: 'search',    label: 'Search',    icon: 'search',    href: '/search.html' },
    { id: 'starred',   label: 'Starred',   icon: 'star',      href: '/starred.html' },
    { id: 'sync',      label: 'Sync',      icon: 'sync',      href: '/sync.html' },
    { id: 'settings',  label: 'Settings',  icon: 'settings',  href: '/settings.html' },
  ];

  const PAGE_ID = document.body.dataset.page || '';

  /* ---------- Sidebar ---------- */
  function buildSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    sidebar.className = 'sidebar';

    const navItems = NAV.map(n => {
      const active = n.id === PAGE_ID;
      return `<a class="nav-item${active ? ' active' : ''}" href="${n.href}">
        <span class="icon">${Icons[n.icon]}</span>
        <span>${n.label}</span>
      </a>`;
    }).join('');

    sidebar.innerHTML = `
      <div class="sidebar-header">
        <div class="sidebar-logo">FF</div>
        <div>
          <div class="sidebar-title">File Finder</div>
          <div class="sidebar-subtitle">v0.1.0 · local</div>
        </div>
      </div>
      <div class="sidebar-body">
        <div class="sidebar-section">
          <div class="sidebar-section-label">Navigation</div>
          ${navItems}
        </div>
        <div class="sidebar-section">
          <div class="sidebar-section-label">Drives</div>
          <div id="sidebar-drives"><div class="nav-drive-item" style="color:var(--fg-faint);font-size:11px">Loading…</div></div>
        </div>
      </div>
      <div class="sidebar-footer" id="sidebar-footer">
        <div class="row">
          <span><span class="dot" id="status-dot"></span><span id="status-text">idle</span></span>
          <span id="footer-db"></span>
        </div>
        <div id="footer-port" style="margin-top:2px;color:var(--fg-faint)">:3000</div>
      </div>`;
  }

  /* ---------- Topbar ---------- */
  function buildTopbar() {
    const topbar = document.getElementById('topbar');
    if (!topbar) return;
    topbar.className = 'topbar';
    const cur = PAGE_ID.charAt(0).toUpperCase() + PAGE_ID.slice(1);
    topbar.innerHTML = `
      <div class="crumb mono">file-finder<span class="sep">/</span><span class="cur">${cur || 'dashboard'}</span></div>
      <div class="topbar-spacer"></div>
      <div class="topbar-meta" id="topbar-meta">
        <span>indexed <b id="meta-indexed">—</b></span>
        <span>last sync <b id="meta-sync">—</b></span>
        <span>db <b id="meta-db">—</b></span>
      </div>`;
  }

  /* ---------- Fetch dashboard summary ---------- */
  async function loadMeta() {
    try {
      const data = await fetch('/api/dashboard').then(r => r.json());
      const fmt = n => n ? n.toLocaleString() : '0';
      const el = id => document.getElementById(id);

      if (el('meta-indexed')) el('meta-indexed').textContent = fmt(data.total_files);
      if (el('meta-sync')) {
        const ls = data.last_sync;
        el('meta-sync').textContent = ls ? new Date(ls).toLocaleTimeString('en-GB') : '—';
      }
      if (el('meta-db')) el('meta-db').textContent = data.db_size_mb ? data.db_size_mb + ' MB' : '—';
      if (el('footer-db')) el('footer-db').textContent = (data.db_size_mb || '—') + ' MB';

      // Drives in sidebar
      const drivesEl = document.getElementById('sidebar-drives');
      if (drivesEl && data.by_drive && data.by_drive.length) {
        drivesEl.innerHTML = data.by_drive.map(d =>
          `<div class="nav-drive-item">
            <span class="drive-letter mono">${d.drive}</span>
            <span class="drive-count">${d.count.toLocaleString()}</span>
          </div>`
        ).join('');
      } else if (drivesEl) {
        drivesEl.innerHTML = `<div class="nav-drive-item" style="color:var(--fg-faint);font-size:11px">No index yet</div>`;
      }
    } catch (e) {
      /* server not ready yet */
    }
  }

  /* ---------- Toast ---------- */
  window.showToast = function (msg, duration = 2000) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), duration);
  };

  /* ---------- Copy path utility ---------- */
  window.copyPath = function (path) {
    navigator.clipboard.writeText(path).then(() => showToast('Copied: ' + path));
  };

  /* ---------- Format helpers ---------- */
  window.fmtSize = function (kb) {
    if (!kb) return '—';
    if (kb < 1024) return kb.toFixed(1) + ' KB';
    return (kb / 1024).toFixed(1) + ' MB';
  };
  window.fmtDate = function (iso) {
    if (!iso) return '—';
    return iso.slice(0, 16).replace('T', ' ');
  };
  window.extBadge = function (ext) {
    return `<span class="badge ${ext}">${ext}</span>`;
  };

  /* ---------- Init ---------- */
  buildSidebar();
  buildTopbar();
  loadMeta();
})();
