// Shared Hub Core: Storage, Navigation, Modal, Toast, Cross-Tab Signals & Settings
window.Hub = (() => {
  const KEYS = {
    planner: 'hub_planner_v1',
    books: 'hub_books_v1',
    hevy: 'hub_hevy_v1',
    settings: 'hub_settings_v1'
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('hub-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function openModal(title, html, onReady) {
    const overlay = document.getElementById('hub-modal');
    document.getElementById('modal-title').textContent = title;
    const body = document.getElementById('modal-body');
    body.innerHTML = html;
    overlay.classList.remove('hidden');
    if (typeof onReady === 'function') onReady(body);
  }

  function closeModal() {
    document.getElementById('hub-modal').classList.add('hidden');
  }

  // Cross-tab status helpers
  function getCrossAppSignals() {
    const today = todayISO();
    const hevyData = load(KEYS.hevy, { workouts: [] });
    const workouts = hevyData.workouts || [];
    const workedOutToday = workouts.some((w) => (w.start_time || '').slice(0, 10) === today);

    let nextWorkout = 'Push (A)';
    const lastSplit = workouts.find((w) => {
      const t = (w.title || '').toLowerCase();
      return t.includes('push') || t.includes('pull') || t.includes('workout a') || t.includes('workout b') || /\ba\b/.test(t) || /\bb\b/.test(t);
    });
    if (lastSplit) {
      const t = (lastSplit.title || '').toLowerCase();
      const wasPush = t.includes('push') || t.includes('workout a') || /\ba\b/.test(t);
      nextWorkout = wasPush ? 'Pull (B)' : 'Push (A)';
    }

    const booksData = load(KEYS.books, { streak: { days: 0, lastLogged: '' } });
    const streak = booksData.streak || { days: 0, lastLogged: '' };

    return { workedOutToday, nextWorkout, readingStreak: streak.days || 0, readToday: streak.lastLogged === today };
  }

  function renderSettings() {
    const settings = load(KEYS.settings, { hevyApiKey: '', proxyUrl: '/.netlify/functions/hevy-proxy', gcalIcsUrl: '', geminiApiKey: '' });
    const el = document.getElementById('tab-settings');
    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Settings, CSV & Backups</h1>
          <p class="subtitle">Manage Hevy API sync, CSV imports/exports, and full offline backups.</p>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">Live Hevy API Sync (Netlify Function)</h3>
        <p class="subtitle" style="margin-bottom:14px;">
          Recommended: store your Hevy Pro API key as <code>HEVY_API_KEY</code> in Netlify Site Settings → Environment Variables.
          Optionally, you can also enter it below to pass it via header.
        </p>
        <div class="form-group">
          <label class="field-label">Netlify Proxy Endpoint</label>
          <input id="set-proxy-url" value="${escapeHtml(settings.proxyUrl || '/.netlify/functions/hevy-proxy')}" />
        </div>
        <div class="form-group">
          <label class="field-label">Optional Client-Side Hevy API Key (leave blank if set in Netlify Env Vars)</label>
          <input id="set-hevy-key" type="password" placeholder="Optional Hevy Pro API key" value="${escapeHtml(settings.hevyApiKey || '')}" />
        </div>
        <button class="btn" id="save-settings-btn">Save Sync Settings</button>
      </div>

      
      <div class="card">
        <h3 class="card-title">Google Calendar Sync (Read-Only iCal Feed)</h3>
        <p class="subtitle" style="margin-bottom:12px;">
          In Google Calendar on a computer: <strong>Settings → [Your Calendar] → Integrate calendar → Secret address in iCal format</strong>.
          Paste that link below (or set <code>GCAL_ICS_URL</code> in Netlify Environment Variables).
        </p>
        <div class="form-group">
          <label class="field-label">Secret Address in iCal Format (.ics)</label>
          <input id="set-gcal-url" type="password" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" value="${escapeHtml(settings.gcalIcsUrl || '')}" />
        </div>
        <div class="row">
          <button class="btn" id="save-gcal-btn">Save Calendar Link</button>
          <button class="btn btn-lavender" id="sync-gcal-now-btn">🔄 Sync Google Calendar Now</button>
        </div>
      </div>

      
      <div class="card">
        <h3 class="card-title">🪄 AI Task Breakdown (Gemini API)</h3>
        <p class="subtitle" style="margin-bottom:12px;">
          Optional: add a free Google AI Studio key as <code>GEMINI_API_KEY</code> in Netlify Environment Variables (or paste below) for live AI micro-steps. Works offline with smart templates if left blank.
        </p>
        <div class="form-group">
          <label class="field-label">Optional Gemini API Key</label>
          <input id="set-gemini-key" type="password" placeholder="Optional Gemini API key" value="${escapeHtml(settings.geminiApiKey || '')}" />
        </div>
        <button class="btn" id="save-gemini-btn">Save AI Key</button>
      </div>

      <div class="card">
        <h3 class="card-title">📡 Dynamic NFC Tag Builder (Galaxy S24+)</h3>
        <p class="subtitle" style="margin-bottom:12px;">
          Every new <strong>Playlist</strong> or <strong>Since Last Done Tracker</strong> you create automatically appears below. Tap <strong>Copy</strong> and write the URL onto an NFC sticker with <strong>NFC Tools</strong>.
        </p>
        <div id="dynamic-nfc-list"></div>
      </div>

      <div class="card">
        <h3 class="card-title">CSV Import & Export</h3>
        <p class="subtitle" style="margin-bottom:14px;">
          Import or export your Goodreads/Fable book library or upload a Hevy CSV export.
        </p>
        <div class="grid-2">
          <div class="stat-box">
            <div class="stat-label" style="margin-bottom:10px;">📚 The Quiet Shelf (Books)</div>
            <div class="row" style="margin-bottom:8px;">
              <button class="btn btn-sm" id="set-books-export">⬇️ Download Books CSV</button>
              <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                ⬆️ Upload Books CSV
                <input type="file" id="set-books-import" accept=".csv" style="display:none;" />
              </label>
            </div>
            <div class="row">
              <button class="btn btn-lavender btn-sm" id="set-bulk-covers" type="button">🖼️ Bulk Fetch Covers</button>
              <button class="btn btn-ghost btn-sm" id="set-bulk-synopses" type="button">📖 Bulk Fetch Synopses</button>
            </div>
            <div id="set-bulk-status" class="subtitle" style="font-size:0.78rem;margin-top:8px;"></div>
          </div>
          <div class="stat-box">
            <div class="stat-label" style="margin-bottom:10px;">🏋️ Hevy Workouts</div>
            <div class="row">
              <label class="btn btn-lavender btn-sm" style="cursor:pointer;">
                ⬆️ Upload Hevy CSV
                <input type="file" id="set-hevy-import" accept=".csv" style="display:none;" />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">Full Life Hub Backup (JSON)</h3>
        <p class="subtitle" style="margin-bottom:14px;">
          Exports your Launchpad schedule & tasks, The Quiet Shelf library & streak, and cached Hevy workouts in one file.
        </p>
        <div class="row">
          <button class="btn" id="export-all-btn">⬇️ Export Full Backup (.json)</button>
          <label class="btn btn-ghost" style="cursor:pointer;">
            ⬆️ Restore Backup (.json)
            <input type="file" id="import-all-input" accept=".json" style="display:none;" />
          </label>
        </div>
      </div>
    `;

    el.querySelector('#save-settings-btn').addEventListener('click', () => {
      const updated = {
        proxyUrl: el.querySelector('#set-proxy-url').value.trim() || '/.netlify/functions/hevy-proxy',
        hevyApiKey: el.querySelector('#set-hevy-key').value.trim()
      };
      const cur = load(KEYS.settings, {}); save(KEYS.settings, { ...cur, ...updated });
      toast('Sync settings saved');
    });

    
    el.querySelector('#save-gcal-btn').addEventListener('click', () => {
      const cur = load(KEYS.settings, {});
      cur.gcalIcsUrl = el.querySelector('#set-gcal-url').value.trim();
      save(KEYS.settings, cur);
      toast('Google Calendar link saved');
    });

    el.querySelector('#sync-gcal-now-btn').addEventListener('click', () => {
      const cur = load(KEYS.settings, {});
      cur.gcalIcsUrl = el.querySelector('#set-gcal-url').value.trim();
      save(KEYS.settings, cur);
      window.PlannerModule?.syncGoogleCalendar();
    });

    
    // Populate dynamic NFC links
    const nfcHost = el.querySelector('#dynamic-nfc-list');
    if (nfcHost) {
      const base = location.origin + location.pathname;
      const opts = window.PlannerModule?.getNfcOptions?.() || { routines: [], trackers: [] };
      const links = [
        { label: '🧠 Quick Brain Dump', url: `${base}?action=dump` },
        { label: '🪫 Switch to Survival Mode', url: `${base}?mode=survival` },
        { label: '🔥 Switch to Full Battery Mode', url: `${base}?mode=full` },
        { label: '📚 Log Today\'s Reading Streak (Quiet Shelf)', url: `${base}?log=reading` },
        { label: '📚 Open The Quiet Shelf', url: `${base}?tab=books` },
        { label: '🏋️ Open Hevy Dashboard', url: `${base}?tab=hevy` },
        ...opts.trackers.map((tr) => ({ label: `Log: ${tr.name}`, url: `${base}?log=${encodeURIComponent(tr.slug || tr.id)}` })),
        ...opts.routines.map((rt) => ({ label: `Playlist: ${rt.name}`, url: `${base}?routine=${encodeURIComponent(rt.id)}` }))
      ];
      nfcHost.innerHTML = links.map((item, idx) => `
        <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--border-subtle);gap:8px;">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:600;font-size:0.88rem;">${escapeHtml(item.label)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.url)}</div>
          </div>
          <button class="btn btn-ghost btn-sm" data-copy-nfc="${idx}" type="button">Copy</button>
        </div>
      `).join('');
      nfcHost.querySelectorAll('[data-copy-nfc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const u = links[Number(btn.dataset.copyNfc)].url;
          navigator.clipboard?.writeText(u).then(() => toast('NFC URL copied! Paste into NFC Tools')).catch(() => prompt('Copy this NFC URL:', u));
        });
      });
    }

    el.querySelector('#save-gemini-btn').addEventListener('click', () => {
      const cur = load(KEYS.settings, {});
      cur.geminiApiKey = el.querySelector('#set-gemini-key').value.trim();
      save(KEYS.settings, cur);
      toast('Gemini AI key saved');
    });

    el.querySelector('#set-books-export').addEventListener('click', () => {
      window.BooksModule?.exportCSV();
    });

    const runBulkFetch = async (mode, btn) => {
      const statusEl = el.querySelector('#set-bulk-status');
      const coversBtn = el.querySelector('#set-bulk-covers');
      const synBtn = el.querySelector('#set-bulk-synopses');
      coversBtn.disabled = true;
      synBtn.disabled = true;
      await window.BooksModule?.bulkFetchMetadata?.(mode, (msg) => {
        if (statusEl) statusEl.textContent = msg;
      });
      coversBtn.disabled = false;
      synBtn.disabled = false;
    };

    el.querySelector('#set-bulk-covers').addEventListener('click', (e) => runBulkFetch('covers', e.currentTarget));
    el.querySelector('#set-bulk-synopses').addEventListener('click', (e) => runBulkFetch('synopses', e.currentTarget));

    el.querySelector('#set-books-import').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => window.BooksModule?.importCSV(reader.result);
      reader.readAsText(file);
      e.target.value = '';
    });

    el.querySelector('#set-hevy-import').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => window.HevyModule?.importCSV(reader.result);
      reader.readAsText(file);
      e.target.value = '';
    });

    el.querySelector('#export-all-btn').addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        planner: load(KEYS.planner, null),
        books: load(KEYS.books, null),
        hevy: load(KEYS.hevy, null),
        settings: { ...load(KEYS.settings, {}), hevyApiKey: '' }
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `life-hub-backup-${todayISO()}.json`;
      a.click();
      toast('Full backup downloaded');
    });

    el.querySelector('#import-all-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (parsed.planner) save(KEYS.planner, parsed.planner);
          if (parsed.books) save(KEYS.books, parsed.books);
          if (parsed.hevy) save(KEYS.hevy, parsed.hevy);
          toast('Backup restored! Refreshing views...');
          window.PlannerModule?.render();
          window.BooksModule?.render();
          window.HevyModule?.render();
        } catch {
          toast('Invalid backup JSON file');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  function init() {
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('hub-modal').addEventListener('click', (e) => {
      if (e.target.id === 'hub-modal') closeModal();
    });

    const navBtns = document.querySelectorAll('.nav-btn');
    navBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        navBtns.forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => {
          p.classList.toggle('active', p.id === `tab-${target}`);
        });
        if (target === 'planner') window.PlannerModule?.render();
        if (target === 'books') window.BooksModule?.render();
        if (target === 'hevy') window.HevyModule?.render();
        if (target === 'settings') renderSettings();
      });
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    renderSettings();
  }

  document.addEventListener('DOMContentLoaded', init);

  return { KEYS, load, save, todayISO, escapeHtml, toast, openModal, closeModal, getCrossAppSignals };
})();
