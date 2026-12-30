// The Quiet Shelf: Warm Oak Floating Shelves by Category, Spine Palette, Goal/Year Switcher, Streak & Stats
window.BooksModule = (() => {
  const SPINE_PALETTE = [
    '#0B4144', '#477E6C', '#846FA0', '#5E4B78', '#2E5A5E',
    '#7A495B', '#3E6B5C', '#4D5C7A', '#8B6248', '#2B4C59',
    '#6B5B7B', '#3A6660'
  ];

  const SHELF_CATEGORIES = [
    { key: 'Currently Reading', icon: '✨', empty: 'Nothing on your nightstand right now.' },
    { key: 'Finished', icon: '🌿', empty: 'No finished books match these filters yet.' },
    { key: 'Want to Read', icon: '🌙', empty: 'Your TBR shelf is clear.' },
    { key: 'DNF', icon: '🍂', empty: 'No DNF books—life is too short for books you don’t love!' }
  ];

  function randomSpineColor() {
    return SPINE_PALETTE[Math.floor(Math.random() * SPINE_PALETTE.length)];
  }

  function defaultState() {
    const year = new Date().getFullYear();
    return {
      viewMode: 'spines',
      subTab: 'shelves',
      selectedYear: year,
      goals: { [year]: 30 },
      streak: { days: 0, lastLogged: '' },
      filters: { status: 'all', format: 'all', tag: '', minRating: 0, search: '' },
      books: [
        {
          id: 'b1', title: 'Dungeon Crawler Carl', author: 'Matt Dinniman',
          series: 'Dungeon Crawler Carl', seriesNum: '1', format: 'Audiobook',
          status: 'Finished', rating: 5, startDate: `${year}-01-03`, finishDate: `${year}-01-12`,
          tags: ['LitRPG', 'Sci-Fi', 'Funny'], notes: 'Goddammit, Donut.', coverUrl: '', spineColor: '#477E6C'
        },
        {
          id: 'b2', title: 'Fourth Wing', author: 'Rebecca Yarros',
          series: 'The Empyrean', seriesNum: '1', format: 'Ebook',
          status: 'Currently Reading', rating: 4.5, startDate: `${year}-12-20`, finishDate: '',
          tags: ['Romantasy', 'Dragons'], notes: '', coverUrl: '', spineColor: '#846FA0'
        },
        {
          id: 'b3', title: 'Draco Malfoy and the Mortifying Ordeal of Being in Love', author: 'isthisselfcare',
          series: '', seriesNum: '', format: 'Ebook',
          status: 'Want to Read', rating: 0, startDate: '', finishDate: '',
          tags: ['Dramione', 'Slow Burn', 'Rom-Com'], notes: '', coverUrl: '', spineColor: '#2E5A5E'
        }
      ]
    };
  }

  let state = Hub.load(Hub.KEYS.books, defaultState());

  function persist() {
    Hub.save(Hub.KEYS.books, state);
  }

  function parseCSV(text) {
    const rows = [];
    let row = [], cell = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cell += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cell += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n' || (ch === '\r' && next === '\n')) {
          if (ch === '\r') i++;
          row.push(cell); rows.push(row); row = []; cell = '';
        } else cell += ch;
      }
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function exportCSV() {
    const headers = ['Title', 'Author', 'Series', 'Series Number', 'Format', 'Exclusive Shelf', 'My Rating', 'Date Started', 'Date Read', 'Tags', 'My Review', 'Cover URL'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];
    state.books.forEach((b) => {
      const shelf = b.status === 'Finished' ? 'read' : b.status === 'Currently Reading' ? 'currently-reading' : b.status === 'DNF' ? 'dnf' : 'to-read';
      lines.push([
        b.title, b.author, b.series, b.seriesNum, b.format, shelf, b.rating,
        b.startDate, b.finishDate, (b.tags || []).join('; '), b.notes, b.coverUrl
      ].map(esc).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `quiet-shelf-${Hub.todayISO()}.csv`;
    a.click();
    Hub.toast('Goodreads/Fable-compatible CSV exported');
  }

  function importCSV(text) {
    const rows = parseCSV(text);
    if (rows.length < 2) return Hub.toast('CSV appears empty');
    const hdr = rows[0].map((h) => h.trim().toLowerCase());
    const idx = (names) => hdr.findIndex((h) => names.some((n) => h === n || h.includes(n)));

    const iTitle = idx(['title']);
    const iAuthor = idx(['author']);
    const iShelf = idx(['exclusive shelf', 'status', 'shelf']);
    const iRating = idx(['my rating', 'rating']);
    const iRead = idx(['date read', 'finish']);
    const iStart = idx(['date started', 'start']);
    const iFormat = idx(['format', 'binding']);
    const iTags = idx(['bookshelves', 'tags']);
    const iNotes = idx(['my review', 'notes']);
    const iCover = idx(['cover']);

    let added = 0;
    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      const title = (cols[iTitle] || '').trim();
      if (!title) continue;
      if (state.books.some((b) => b.title.toLowerCase() === title.toLowerCase())) continue;

      const rawShelf = (cols[iShelf] || '').toLowerCase();
      let status = 'Want to Read';
      if (rawShelf.includes('read') && !rawShelf.includes('to-read') && !rawShelf.includes('currently')) status = 'Finished';
      else if (rawShelf.includes('currently') || rawShelf.includes('reading')) status = 'Currently Reading';
      else if (rawShelf.includes('dnf')) status = 'DNF';

      const rawFmt = (cols[iFormat] || '').toLowerCase();
      const format = rawFmt.includes('audio') ? 'Audiobook' : rawFmt.includes('ebook') || rawFmt.includes('kindle') ? 'Ebook' : 'Physical';

      state.books.push({
        id: 'b-' + Date.now() + '-' + r,
        title,
        author: (cols[iAuthor] || '').trim(),
        series: '',
        seriesNum: '',
        format,
        status,
        rating: parseFloat(cols[iRating]) || 0,
        startDate: (cols[iStart] || '').replace(/\//g, '-').slice(0, 10),
        finishDate: (cols[iRead] || '').replace(/\//g, '-').slice(0, 10),
        tags: (cols[iTags] || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean),
        notes: (cols[iNotes] || '').trim(),
        coverUrl: (cols[iCover] || '').trim(),
        spineColor: randomSpineColor()
      });
      added++;
    }
    persist();
    Hub.toast(`Imported ${added} new books`);
    render();
  }

  function openBookModal(existing) {
    const b = existing || {
      id: '', title: '', author: '', series: '', seriesNum: '', format: 'Ebook',
      status: 'Want to Read', rating: 0, startDate: '', finishDate: '',
      tags: [], notes: '', coverUrl: '', spineColor: randomSpineColor()
    };
    Hub.openModal(existing ? 'Edit Book' : 'Add Book to The Quiet Shelf', `
      <div class="grid-2">
        <div class="form-group"><label class="field-label">Title *</label><input id="bk-title" value="${Hub.escapeHtml(b.title)}" /></div>
        <div class="form-group"><label class="field-label">Author</label><input id="bk-author" value="${Hub.escapeHtml(b.author)}" /></div>
      </div>
      <div class="grid-3">
        <div class="form-group"><label class="field-label">Series Name</label><input id="bk-series" value="${Hub.escapeHtml(b.series)}" /></div>
        <div class="form-group"><label class="field-label">Book #</label><input id="bk-snum" value="${Hub.escapeHtml(b.seriesNum)}" placeholder="e.g., 1" /></div>
        <div class="form-group">
          <label class="field-label">Format</label>
          <select id="bk-format">
            ${['Ebook', 'Audiobook', 'Physical'].map((f) => `<option ${b.format === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="grid-3">
        <div class="form-group">
          <label class="field-label">Status</label>
          <select id="bk-status">
            ${['Currently Reading', 'Finished', 'Want to Read', 'DNF'].map((s) => `<option ${b.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="field-label">Rating (Half-Stars)</label>
          <select id="bk-rating">
            ${[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((r) => `<option value="${r}" ${Number(b.rating) === r ? 'selected' : ''}>${r === 0 ? 'Unrated' : r + ' ★'}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="field-label">Spine Color</label>
          <input id="bk-color" type="color" value="${b.spineColor || '#477E6C'}" style="height:40px;padding:3px;" />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group"><label class="field-label">Start Date</label><input id="bk-start" type="date" value="${b.startDate || ''}" /></div>
        <div class="form-group"><label class="field-label">Finish Date</label><input id="bk-finish" type="date" value="${b.finishDate || ''}" /></div>
      </div>
      <div class="grid-2">
        <div class="form-group"><label class="field-label">Mood / Trope Tags (comma-separated)</label><input id="bk-tags" value="${Hub.escapeHtml((b.tags || []).join(', '))}" placeholder="Romantasy, Slow Burn, Cozy" /></div>
        <div class="form-group"><label class="field-label">Cover Image URL (optional)</label><input id="bk-cover" value="${Hub.escapeHtml(b.coverUrl || '')}" placeholder="https://..." /></div>
      </div>
      <div class="form-group"><label class="field-label">Notes & Favorite Quotes</label><textarea id="bk-notes" rows="3">${Hub.escapeHtml(b.notes || '')}</textarea></div>
      <div class="row-between">
        ${existing ? `<button class="btn btn-danger" id="bk-delete">Delete Book</button>` : '<span></span>'}
        <button class="btn" id="bk-save">${existing ? 'Save Changes' : 'Add Book'}</button>
      </div>
    `, (body) => {
      body.querySelector('#bk-save').addEventListener('click', () => {
        const title = body.querySelector('#bk-title').value.trim();
        if (!title) return Hub.toast('Title is required');
        const updated = {
          id: existing ? existing.id : 'b-' + Date.now(),
          title,
          author: body.querySelector('#bk-author').value.trim(),
          series: body.querySelector('#bk-series').value.trim(),
          seriesNum: body.querySelector('#bk-snum').value.trim(),
          format: body.querySelector('#bk-format').value,
          status: body.querySelector('#bk-status').value,
          rating: parseFloat(body.querySelector('#bk-rating').value) || 0,
          startDate: body.querySelector('#bk-start').value,
          finishDate: body.querySelector('#bk-finish').value,
          tags: body.querySelector('#bk-tags').value.split(',').map((s) => s.trim()).filter(Boolean),
          coverUrl: body.querySelector('#bk-cover').value.trim(),
          notes: body.querySelector('#bk-notes').value.trim(),
          spineColor: body.querySelector('#bk-color').value
        };
        if (existing) {
          const i = state.books.findIndex((x) => x.id === existing.id);
          if (i >= 0) state.books[i] = updated;
        } else {
          state.books.unshift(updated);
        }
        persist();
        Hub.closeModal();
        Hub.toast(existing ? 'Book updated' : 'Book added to shelf');
        render();
      });

      body.querySelector('#bk-delete')?.addEventListener('click', () => {
        state.books = state.books.filter((x) => x.id !== existing.id);
        persist();
        Hub.closeModal();
        Hub.toast('Book removed');
        render();
      });
    });
  }

  function renderStats(yearBooks, yr) {
    const finished = yearBooks.filter((b) => b.status === 'Finished');
    const rated = finished.filter((b) => b.rating > 0);
    const avgRating = rated.length ? (rated.reduce((s, b) => s + b.rating, 0) / rated.length).toFixed(2) : '—';
    const byFormat = { Audiobook: 0, Ebook: 0, Physical: 0 };
    finished.forEach((b) => { byFormat[b.format] = (byFormat[b.format] || 0) + 1; });

    const months = Array(12).fill(0);
    finished.forEach((b) => {
      if (b.finishDate && b.finishDate.startsWith(String(yr))) {
        const m = parseInt(b.finishDate.slice(5, 7), 10) - 1;
        if (m >= 0 && m < 12) months[m]++;
      }
    });
    const maxM = Math.max(...months, 1);

    const tagCounts = {};
    finished.forEach((b) => (b.tags || []).forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
    const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

    return `
      <div class="grid-4" style="margin-bottom:16px;">
        <div class="stat-box"><div class="stat-label">Finished (${yr})</div><div class="stat-value">${finished.length}</div></div>
        <div class="stat-box"><div class="stat-label">Avg Rating</div><div class="stat-value">${avgRating} ★</div></div>
        <div class="stat-box"><div class="stat-label">Audiobooks</div><div class="stat-value">${byFormat.Audiobook}</div></div>
        <div class="stat-box"><div class="stat-label">Ebooks / Print</div><div class="stat-value">${byFormat.Ebook} / ${byFormat.Physical}</div></div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Books Finished by Month (${yr})</h3>
        <div style="display:grid;grid-template-columns:repeat(12,1fr);gap:6px;align-items:end;height:120px;">
          ${months.map((c, i) => `
            <div style="text-align:center;">
              <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px;">${c || ''}</div>
              <div style="height:${Math.max(8, Math.round((c / maxM) * 84))}px;background:var(--accent-lavender);border-radius:4px 4px 0 0;"></div>
              <div style="font-size:0.7rem;color:var(--text-muted);margin-top:4px;">${['J','F','M','A','M','J','J','A','S','O','N','D'][i]}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">Top Moods & Tropes (${yr})</h3>
        <div class="row">
          ${topTags.length ? topTags.map(([t, c]) => `<span class="pill pill-green">${Hub.escapeHtml(t)} (${c})</span>`).join('') : '<p class="subtitle">Tag finished books to see your top tropes.</p>'}
        </div>
      </div>
    `;
  }

  function renderBookItem(b) {
    const h = 128 + ((b.title.length * 7) % 28);
    if (state.viewMode === 'covers') {
      return `
        <div class="book-cover-card" data-open-book="${b.id}" style="background:${b.spineColor || '#477E6C'};">
          ${b.coverUrl ? `<img src="${Hub.escapeHtml(b.coverUrl)}" alt="" onerror="this.remove()" />` : ''}
          <div class="book-cover-fallback">${Hub.escapeHtml(b.title)}</div>
        </div>
      `;
    }
    return `
      <div class="book-spine" data-open-book="${b.id}" style="height:${h}px;background:${b.spineColor || '#477E6C'};" title="${Hub.escapeHtml(b.title)} by ${Hub.escapeHtml(b.author)}">
        <span class="book-spine-title">${Hub.escapeHtml(b.title)}</span>
        <span class="book-spine-rating">${b.rating ? b.rating + '★' : ''}</span>
      </div>
    `;
  }

  function renderCategoryShelves(filtered) {
    const perPlank = state.viewMode === 'covers' ? 6 : 14;
    const activeCats = state.filters.status === 'all'
      ? SHELF_CATEGORIES
      : SHELF_CATEGORIES.filter((c) => c.key === state.filters.status);

    return activeCats.map((cat) => {
      const catBooks = filtered.filter((b) => b.status === cat.key);
      const planks = [];
      for (let i = 0; i < catBooks.length; i += perPlank) {
        planks.push(catBooks.slice(i, i + perPlank));
      }
      if (!planks.length) planks.push([]);

      return `
        <div class="shelf-section">
          <div class="shelf-section-header">
            <div class="shelf-section-title">${cat.icon} ${cat.key}</div>
            <span class="pill">${catBooks.length} ${catBooks.length === 1 ? 'book' : 'books'}</span>
          </div>
          ${planks.map((rowBooks) => `
            <div class="shelf-row">
              <div class="shelf-books">
                ${rowBooks.length ? rowBooks.map(renderBookItem).join('') : `<p class="subtitle" style="padding:36px 0;">${cat.empty}</p>`}
              </div>
              <div class="wood-plank wood-oak"></div>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');
  }

  function render() {
    const el = document.getElementById('tab-books');
    if (!el) return;

    const today = Hub.todayISO();
    const yr = state.selectedYear || new Date().getFullYear();
    const goal = state.goals[yr] || 24;
    const finishedThisYear = state.books.filter((b) => b.status === 'Finished' && (b.finishDate || '').startsWith(String(yr)));
    const pct = Math.min(100, Math.round((finishedThisYear.length / Math.max(goal, 1)) * 100));

    const f = state.filters;
    const filtered = state.books.filter((b) => {
      if (f.status !== 'all' && b.status !== f.status) return false;
      if (f.format !== 'all' && b.format !== f.format) return false;
      if (f.minRating > 0 && (b.rating || 0) < f.minRating) return false;
      if (f.tag && !(b.tags || []).some((t) => t.toLowerCase().includes(f.tag.toLowerCase()))) return false;
      if (f.search && !`${b.title} ${b.author} ${b.series}`.toLowerCase().includes(f.search.toLowerCase())) return false;
      return true;
    });

    const years = Array.from(new Set([
      new Date().getFullYear(),
      new Date().getFullYear() - 1,
      ...state.books.map((b) => parseInt((b.finishDate || '').slice(0, 4), 10)).filter(Boolean)
    ])).sort((a, b) => b - a);

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1>The Quiet Shelf</h1>
          <p class="subtitle">${state.books.length} books in library</p>
        </div>
        <div class="row">
          <button class="btn" id="bk-add-btn">+ Add Book</button>
          <button class="btn btn-lavender" id="bk-tbr-pick">🎲 Pick a TBR</button>
          <button class="btn btn-ghost btn-sm" id="bk-shuffle-btn">🎨 Shuffle Spines</button>
        </div>
      </div>

      <!-- Reading Goal & Streak Bar -->
      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card" style="margin-bottom:0;">
          <div class="row-between" style="margin-bottom:8px;">
            <div class="row">
              <strong>Reading Goal</strong>
              <select id="bk-year-select" style="width:92px;padding:4px 8px;">
                ${years.map((y) => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </div>
            <button class="btn btn-ghost btn-sm" id="bk-edit-goal">Goal: ${finishedThisYear.length}/${goal}</button>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="row-between">
            <div>
              <div class="stat-label">Reading Streak</div>
              <div style="font-size:1.4rem;font-weight:700;">🔥 ${state.streak.days || 0} days</div>
            </div>
            <div class="row">
              <button class="btn btn-sm" id="bk-log-streak">${state.streak.lastLogged === today ? 'Logged Today ✓' : '+ Log Today'}</button>
              <button class="btn btn-ghost btn-sm" id="bk-set-streak">Set Days</button>
            </div>
          </div>
        </div>
      </div>

      <div class="row-between" style="margin-bottom:14px;">
        <div class="sub-tabs" style="margin-bottom:0;">
          <button class="sub-tab ${state.subTab === 'shelves' ? 'active' : ''}" data-bk-tab="shelves">🪵 Floating Shelves</button>
          <button class="sub-tab ${state.subTab === 'stats' ? 'active' : ''}" data-bk-tab="stats">📊 Stats (${yr})</button>
        </div>
        <div class="row">
          <button class="btn btn-ghost btn-sm" id="bk-view-toggle">${state.viewMode === 'spines' ? '🖼️ Covers View' : '📚 Spines View'}</button>
        </div>
      </div>

      ${state.subTab === 'stats' ? renderStats(state.books.filter((b) => (b.finishDate || '').startsWith(String(yr))), yr) : `
        <!-- Filter Bar -->
        <div class="card">
          <div class="grid-4">
            <input id="bk-f-search" placeholder="Search title, author, series..." value="${Hub.escapeHtml(f.search)}" />
            <select id="bk-f-status">
              <option value="all" ${f.status === 'all' ? 'selected' : ''}>All Shelves</option>
              ${['Currently Reading', 'Finished', 'Want to Read', 'DNF'].map((s) => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <select id="bk-f-format">
              <option value="all" ${f.format === 'all' ? 'selected' : ''}>All Formats</option>
              ${['Audiobook', 'Ebook', 'Physical'].map((fm) => `<option ${f.format === fm ? 'selected' : ''}>${fm}</option>`).join('')}
            </select>
            <input id="bk-f-tag" placeholder="Filter by mood/trope tag..." value="${Hub.escapeHtml(f.tag)}" />
          </div>
        </div>

        <!-- Dedicated Warm Oak Floating Shelves by Category -->
        <div id="bk-shelves-host" style="padding:8px 0;">
          ${renderCategoryShelves(filtered)}
        </div>
      `}
    `;

    el.querySelector('#bk-add-btn').addEventListener('click', () => openBookModal(null));
    el.querySelector('#bk-shuffle-btn').addEventListener('click', () => {
      state.books.forEach((b) => { b.spineColor = randomSpineColor(); });
      persist();
      render();
    });
    el.querySelector('#bk-tbr-pick').addEventListener('click', () => {
      const tbr = state.books.filter((b) => b.status === 'Want to Read');
      if (!tbr.length) return Hub.toast('No books on your Want to Read shelf');
      const pick = tbr[Math.floor(Math.random() * tbr.length)];
      Hub.openModal('Random TBR Pick', `
        <h2 style="margin-top:0;">${Hub.escapeHtml(pick.title)}</h2>
        <p class="subtitle">${Hub.escapeHtml(pick.author)} · ${pick.format}</p>
        <div class="row" style="margin:12px 0;">${(pick.tags || []).map((t) => `<span class="pill pill-lavender">${Hub.escapeHtml(t)}</span>`).join('')}</div>
        <div class="row">
          <button class="btn" id="tbr-start-btn">Move to Currently Reading</button>
          <button class="btn btn-ghost" id="tbr-reroll-btn">Spin Again</button>
        </div>
      `, (body) => {
        body.querySelector('#tbr-start-btn').addEventListener('click', () => {
          pick.status = 'Currently Reading';
          pick.startDate = today;
          persist();
          Hub.closeModal();
          Hub.toast(`Started "${pick.title}"!`);
          render();
        });
        body.querySelector('#tbr-reroll-btn').addEventListener('click', () => {
          Hub.closeModal();
          el.querySelector('#bk-tbr-pick').click();
        });
      });
    });

    el.querySelector('#bk-year-select').addEventListener('change', (e) => {
      state.selectedYear = Number(e.target.value);
      persist();
      render();
    });
    el.querySelector('#bk-edit-goal').addEventListener('click', () => {
      const val = prompt(`Reading goal for ${yr}:`, String(goal));
      if (val && !isNaN(Number(val))) {
        state.goals[yr] = Math.max(1, Number(val));
        persist();
        render();
      }
    });
    el.querySelector('#bk-log-streak').addEventListener('click', () => {
      if (state.streak.lastLogged !== today) {
        state.streak.days = (state.streak.days || 0) + 1;
        state.streak.lastLogged = today;
        persist();
        Hub.toast(`Reading streak: ${state.streak.days} days!`);
        render();
      }
    });
    el.querySelector('#bk-set-streak').addEventListener('click', () => {
      const val = prompt('Set your current reading streak (days):', String(state.streak.days || 0));
      if (val !== null && !isNaN(Number(val))) {
        state.streak.days = Math.max(0, parseInt(val, 10));
        persist();
        render();
      }
    });

    el.querySelectorAll('[data-bk-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.subTab = b.dataset.bkTab;
        persist();
        render();
      });
    });

    el.querySelector('#bk-view-toggle').addEventListener('click', () => {
      state.viewMode = state.viewMode === 'spines' ? 'covers' : 'spines';
      persist();
      render();
    });

    if (state.subTab === 'shelves') {
      const bindShelfClicks = () => {
        el.querySelectorAll('[data-open-book]').forEach((node) => {
          node.addEventListener('click', () => {
            const bk = state.books.find((x) => x.id === node.dataset.openBook);
            if (bk) openBookModal(bk);
          });
        });
      };

      const updateShelvesOnly = () => {
        const host = el.querySelector('#bk-shelves-host');
        if (!host) return;
        const flt = state.filters;
        const nextFiltered = state.books.filter((b) => {
          if (flt.status !== 'all' && b.status !== flt.status) return false;
          if (flt.format !== 'all' && b.format !== flt.format) return false;
          if (flt.minRating > 0 && (b.rating || 0) < flt.minRating) return false;
          if (flt.tag && !(b.tags || []).some((t) => t.toLowerCase().includes(flt.tag.toLowerCase()))) return false;
          if (flt.search && !`${b.title} ${b.author} ${b.series}`.toLowerCase().includes(flt.search.toLowerCase())) return false;
          return true;
        });
        host.innerHTML = renderCategoryShelves(nextFiltered);
        bindShelfClicks();
      };

      el.querySelector('#bk-f-search').addEventListener('input', (e) => { state.filters.search = e.target.value; updateShelvesOnly(); });
      el.querySelector('#bk-f-status').addEventListener('change', (e) => { state.filters.status = e.target.value; updateShelvesOnly(); });
      el.querySelector('#bk-f-format').addEventListener('change', (e) => { state.filters.format = e.target.value; updateShelvesOnly(); });
      el.querySelector('#bk-f-tag').addEventListener('input', (e) => { state.filters.tag = e.target.value; updateShelvesOnly(); });
      bindShelfClicks();
    }
  }

  function logTodayStreak() {
    const today = Hub.todayISO();
    if (state.streak.lastLogged === today) {
      render();
      return { newlyLogged: false, days: state.streak.days || 0 };
    }
    state.streak.days = (state.streak.days || 0) + 1;
    state.streak.lastLogged = today;
    persist();
    render();
    return { newlyLogged: true, days: state.streak.days };
  }

  document.addEventListener('DOMContentLoaded', render);
  return { render, exportCSV, importCSV, logTodayStreak };
})();
