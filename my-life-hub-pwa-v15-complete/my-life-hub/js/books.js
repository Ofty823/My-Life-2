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

  function getBookFinishDates(b) {
    const dates = [];
    if (b.status === 'Finished' && b.finishDate) dates.push(b.finishDate);
    (b.rereads || []).forEach((r) => {
      if (r && r.finishDate) dates.push(r.finishDate);
    });
    return dates;
  }

  function getReadsInYear(b, yr) {
    const prefix = String(yr);
    return getBookFinishDates(b).filter((d) => d.startsWith(prefix));
  }

  function isBookRead(b) {
    return b && (b.status === 'Finished' || (b.rereads && b.rereads.some((r) => r.finishDate)));
  }

  function getEligibleTBR() {
    const tbr = state.books.filter((b) => b.status === 'Want to Read');
    return tbr.filter((b) => {
      const series = (b.series || '').trim().toLowerCase();
      const num = parseFloat(b.seriesNum);
      if (!series || isNaN(num) || num <= 1) return true;
      const prevNum = Number.isInteger(num) ? num - 1 : Math.floor(num);
      return state.books.some((other) => {
        if (other.id === b.id) return false;
        const otherSeries = (other.series || '').trim().toLowerCase();
        const otherNum = parseFloat(other.seriesNum);
        return otherSeries === series && !isNaN(otherNum) && Math.abs(otherNum - prevNum) < 0.01 && isBookRead(other);
      });
    });
  }

  async function fetchBookMetadata(title, author) {
    const cleanTitle = (title || '').trim();
    const cleanAuthor = (author || '').trim();
    if (!cleanTitle) return { synopsis: '', coverUrl: '' };

    const cleanText = (txt) => String(txt || '')
      .replace(/\r\n/g, '\n')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();

    let synopsis = '';
    let coverUrl = '';

    // Primary: Open Library Search + Works API (free, no API key required)
    try {
      const params = new URLSearchParams({ title: cleanTitle, limit: '3', fields: 'key,title,author_name,first_sentence,cover_i' });
      if (cleanAuthor) params.set('author', cleanAuthor);
      const sRes = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
      if (sRes.ok) {
        const sData = await sRes.json();
        const docs = sData.docs || [];
        const docWithCover = docs.find((d) => d.cover_i);
        if (docWithCover) {
          coverUrl = `https://covers.openlibrary.org/b/id/${docWithCover.cover_i}-L.jpg`;
        }
        for (const doc of docs) {
          if (!doc.key) continue;
          try {
            const wRes = await fetch(`https://openlibrary.org${doc.key}.json`);
            if (wRes.ok) {
              const wData = await wRes.json();
              const rawDesc = typeof wData.description === 'string'
                ? wData.description
                : (wData.description && wData.description.value) || '';
              if (rawDesc && rawDesc.trim().length > 20) {
                synopsis = cleanText(rawDesc);
                break;
              }
            }
          } catch {}
        }
        if (!synopsis && docs[0] && docs[0].first_sentence) {
          const fs = Array.isArray(docs[0].first_sentence) ? docs[0].first_sentence[0] : docs[0].first_sentence;
          if (fs) synopsis = cleanText(fs);
        }
      }
    } catch {}

    // Secondary fallback: Google Books API (fills any missing synopsis or cover)
    if (!synopsis || !coverUrl) {
      try {
        const q = cleanAuthor ? `intitle:${cleanTitle}+inauthor:${cleanAuthor}` : `intitle:${cleanTitle}`;
        const gRes = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=1`);
        if (gRes.ok) {
          const gData = await gRes.json();
          const info = gData.items?.[0]?.volumeInfo;
          if (!synopsis && info?.description) synopsis = cleanText(info.description);
          if (!coverUrl && info?.imageLinks?.thumbnail) {
            coverUrl = info.imageLinks.thumbnail.replace(/^http:\/\//i, 'https://');
          }
        }
      } catch {}
    }

    return { synopsis, coverUrl };
  }

  async function fetchCoverCandidates(title, author) {
    const cleanTitle = (title || '').trim();
    const cleanAuthor = (author || '').trim();
    if (!cleanTitle) return [];
    const urls = [];
    const addUrl = (u) => {
      if (u && !urls.includes(u)) urls.push(u);
    };

    try {
      const params = new URLSearchParams({ title: cleanTitle, limit: '8', fields: 'cover_i,edition_key' });
      if (cleanAuthor) params.set('author', cleanAuthor);
      const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        (data.docs || []).forEach((d) => {
          if (d.cover_i) addUrl(`https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`);
        });
      }
    } catch {}

    try {
      const q = cleanAuthor ? `intitle:${cleanTitle}+inauthor:${cleanAuthor}` : `intitle:${cleanTitle}`;
      const gRes = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=6`);
      if (gRes.ok) {
        const gData = await gRes.json();
        (gData.items || []).forEach((item) => {
          const thumb = item?.volumeInfo?.imageLinks?.thumbnail;
          if (thumb) addUrl(thumb.replace(/^http:\/\//i, 'https://'));
        });
      }
    } catch {}

    return urls.slice(0, 10);
  }

  async function bulkFetchMetadata(mode, onProgress) {
    const targets = state.books.filter((b) => {
      if (mode === 'covers') return !b.coverUrl;
      if (mode === 'synopses') return !b.synopsis;
      return !b.coverUrl || !b.synopsis;
    });
    if (!targets.length) {
      if (onProgress) onProgress('All books already have this info ✨');
      return { total: 0, updated: 0 };
    }

    let updated = 0;
    for (let i = 0; i < targets.length; i++) {
      const b = targets[i];
      if (onProgress) onProgress(`Checking ${i + 1} of ${targets.length}: ${b.title}...`);
      const { synopsis, coverUrl } = await fetchBookMetadata(b.title, b.author);
      let changed = false;
      if ((mode === 'covers' || mode === 'both') && !b.coverUrl && coverUrl) {
        b.coverUrl = coverUrl;
        changed = true;
      }
      if ((mode === 'synopses' || mode === 'both') && !b.synopsis && synopsis) {
        b.synopsis = synopsis;
        changed = true;
      }
      if (changed) {
        updated++;
        persist();
      }
      // Gentle pause to avoid rate-limiting Open Library
      await new Promise((r) => setTimeout(r, 250));
    }

    render();
    if (onProgress) onProgress(`Done! Updated ${updated} of ${targets.length} books ✨`);
    return { total: targets.length, updated };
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
    const headers = ['Title', 'Author', 'Series', 'Series Number', 'Format', 'Exclusive Shelf', 'My Rating', 'Date Started', 'Date Read', 'Reread Dates', 'Tags', 'My Review', 'Cover URL'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];
    state.books.forEach((b) => {
      const shelf = b.status === 'Finished' ? 'read' : b.status === 'Currently Reading' ? 'currently-reading' : b.status === 'DNF' ? 'dnf' : 'to-read';
      const rereadStr = (b.rereads || []).filter((r) => r.finishDate).map((r) => r.finishDate).join('; ');
      lines.push([
        b.title, b.author, b.series, b.seriesNum, b.format, shelf, b.rating,
        b.startDate, b.finishDate, rereadStr, (b.tags || []).join('; '), b.notes, b.coverUrl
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
        <div class="form-group"><label class="field-label">First Read — Start Date</label><input id="bk-start" type="date" value="${b.startDate || ''}" /></div>
        <div class="form-group"><label class="field-label">First Read — Finish Date</label><input id="bk-finish" type="date" value="${b.finishDate || ''}" /></div>
      </div>
      <div class="form-group" style="background:rgba(255,255,255,0.03);border:1px solid var(--border-subtle);border-radius:10px;padding:10px 12px;">
        <div class="row-between" style="margin-bottom:8px;">
          <label class="field-label" style="margin:0;">🔁 Rereads (each finish date counts toward that year's goal)</label>
          <button class="btn btn-ghost btn-sm" id="bk-add-reread" type="button">+ Log Reread</button>
        </div>
        <div id="bk-rereads-list"></div>
      </div>
      <div class="grid-2">
        <div class="form-group"><label class="field-label">Mood / Trope Tags (comma-separated)</label><input id="bk-tags" value="${Hub.escapeHtml((b.tags || []).join(', '))}" placeholder="Romantasy, Slow Burn, Cozy" /></div>
        <div class="form-group">
          <div class="row-between" style="margin-bottom:5px;">
            <label class="field-label" style="margin:0;">Cover Image URL</label>
            <div class="row" style="gap:4px;">
              <button class="btn btn-ghost btn-sm" id="bk-alt-covers" type="button" style="padding:3px 8px;font-size:0.74rem;">🔄 Wrong Cover?</button>
              <button class="btn btn-ghost btn-sm" id="bk-clear-cover" type="button" style="padding:3px 8px;font-size:0.74rem;">✕ Clear</button>
            </div>
          </div>
          <input id="bk-cover" value="${Hub.escapeHtml(b.coverUrl || '')}" placeholder="https://..." />
        </div>
      </div>
      <div id="bk-cover-picker" style="display:none;background:rgba(255,255,255,0.03);border:1px solid var(--border-subtle);border-radius:10px;padding:10px;margin-bottom:12px;">
        <div class="row-between" style="margin-bottom:8px;">
          <span class="field-label" style="margin:0;">Tap a cover to use it:</span>
          <button class="btn btn-ghost btn-sm" id="bk-close-picker" type="button" style="padding:2px 8px;font-size:0.74rem;">Hide</button>
        </div>
        <div id="bk-cover-options" class="row" style="gap:8px;overflow-x:auto;flex-wrap:nowrap;padding-bottom:4px;"></div>
      </div>
      <div class="form-group">
        <div class="row-between" style="margin-bottom:5px;">
          <label class="field-label" style="margin:0;">Synopsis</label>
          <button class="btn btn-ghost btn-sm" id="bk-fetch-synopsis" type="button">✨ Fetch Synopsis & Cover</button>
        </div>
        <textarea id="bk-synopsis" rows="3" placeholder="Tap Fetch Synopsis to pull blurb by title & author...">${Hub.escapeHtml(b.synopsis || '')}</textarea>
      </div>
      <div class="form-group"><label class="field-label">Notes & Favorite Quotes</label><textarea id="bk-notes" rows="3">${Hub.escapeHtml(b.notes || '')}</textarea></div>
      <div class="row-between">
        ${existing ? `<button class="btn btn-danger" id="bk-delete">Delete Book</button>` : '<span></span>'}
        <button class="btn" id="bk-save">${existing ? 'Save Changes' : 'Add Book'}</button>
      </div>
    `, (body) => {
      let rereadsDraft = (b.rereads || []).map((r) => ({ startDate: r.startDate || '', finishDate: r.finishDate || '' }));
      const rrHost = body.querySelector('#bk-rereads-list');

      const syncRereadsFromDOM = () => {
        rrHost.querySelectorAll('[data-rr-idx]').forEach((row) => {
          const idx = Number(row.dataset.rrIdx);
          if (rereadsDraft[idx]) {
            rereadsDraft[idx].startDate = row.querySelector('.rr-start').value;
            rereadsDraft[idx].finishDate = row.querySelector('.rr-finish').value;
          }
        });
      };

      const renderRereadsUI = () => {
        if (!rereadsDraft.length) {
          rrHost.innerHTML = '<div class="subtitle" style="font-size:0.8rem;">No rereads logged yet.</div>';
          return;
        }
        rrHost.innerHTML = rereadsDraft.map((r, idx) => `
          <div class="row" data-rr-idx="${idx}" style="flex-wrap:nowrap;gap:6px;margin-bottom:6px;align-items:center;">
            <input type="date" class="rr-start" value="${r.startDate}" title="Reread Start Date" style="flex:1;min-width:0;padding:6px 8px;font-size:0.82rem;" />
            <span class="subtitle">→</span>
            <input type="date" class="rr-finish" value="${r.finishDate}" title="Reread Finish Date" style="flex:1;min-width:0;padding:6px 8px;font-size:0.82rem;" />
            <button class="icon-btn rr-del" data-rr-del="${idx}" type="button" title="Remove reread" style="width:30px;height:30px;">✕</button>
          </div>
        `).join('');
        rrHost.querySelectorAll('.rr-del').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncRereadsFromDOM();
            rereadsDraft.splice(Number(btn.dataset.rrDel), 1);
            renderRereadsUI();
          });
        });
      };

      renderRereadsUI();
      body.querySelector('#bk-add-reread').addEventListener('click', () => {
        syncRereadsFromDOM();
        rereadsDraft.push({ startDate: '', finishDate: Hub.todayISO() });
        renderRereadsUI();
      });

      body.querySelector('#bk-clear-cover').addEventListener('click', () => {
        body.querySelector('#bk-cover').value = '';
        Hub.toast('Cover cleared (will use spine color)');
      });

      body.querySelector('#bk-close-picker').addEventListener('click', () => {
        body.querySelector('#bk-cover-picker').style.display = 'none';
      });

      body.querySelector('#bk-alt-covers').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const tVal = body.querySelector('#bk-title').value.trim();
        const aVal = body.querySelector('#bk-author').value.trim();
        if (!tVal) return Hub.toast('Enter a title first');
        const picker = body.querySelector('#bk-cover-picker');
        const optsHost = body.querySelector('#bk-cover-options');
        picker.style.display = 'block';
        optsHost.innerHTML = '<span class="subtitle">Searching Open Library & Google Books for covers...</span>';
        btn.disabled = true;
        const urls = await fetchCoverCandidates(tVal, aVal);
        btn.disabled = false;
        if (!urls.length) {
          optsHost.innerHTML = '<span class="subtitle">No alternate covers found. You can paste any image URL above.</span>';
          return;
        }
        optsHost.innerHTML = urls.map((u, idx) => `
          <img src="${Hub.escapeHtml(u)}" data-pick-cover="${idx}" alt="Cover option" style="width:62px;height:94px;object-fit:cover;border-radius:6px;cursor:pointer;flex-shrink:0;border:2px solid transparent;" onerror="this.remove()" />
        `).join('');
        optsHost.querySelectorAll('[data-pick-cover]').forEach((img) => {
          img.addEventListener('click', () => {
            const chosen = urls[Number(img.dataset.pickCover)];
            body.querySelector('#bk-cover').value = chosen;
            optsHost.querySelectorAll('[data-pick-cover]').forEach((el) => { el.style.borderColor = 'transparent'; });
            img.style.borderColor = 'var(--accent-green-bright)';
            Hub.toast('Cover selected! Tap Save Changes to keep it');
          });
        });
      });

      body.querySelector('#bk-fetch-synopsis').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const tVal = body.querySelector('#bk-title').value.trim();
        const aVal = body.querySelector('#bk-author').value.trim();
        if (!tVal) return Hub.toast('Enter a title first');
        btn.disabled = true;
        btn.textContent = 'Fetching...';
        const { synopsis, coverUrl } = await fetchBookMetadata(tVal, aVal);
        btn.disabled = false;
        btn.textContent = '✨ Fetch Synopsis & Cover';
        if (synopsis) body.querySelector('#bk-synopsis').value = synopsis;
        if (coverUrl) body.querySelector('#bk-cover').value = coverUrl;
        if (synopsis && coverUrl) Hub.toast('Synopsis & cover loaded ✨');
        else if (synopsis) Hub.toast('Synopsis loaded ✨');
        else if (coverUrl) Hub.toast('Cover image loaded ✨');
        else Hub.toast('No synopsis or cover found for that title/author');
      });

      body.querySelector('#bk-save').addEventListener('click', () => {
        syncRereadsFromDOM();
        const title = body.querySelector('#bk-title').value.trim();
        if (!title) return Hub.toast('Title is required');
        const cleanRereads = rereadsDraft.filter((r) => r.startDate || r.finishDate);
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
          rereads: cleanRereads,
          tags: body.querySelector('#bk-tags').value.split(',').map((s) => s.trim()).filter(Boolean),
          coverUrl: body.querySelector('#bk-cover').value.trim(),
          synopsis: body.querySelector('#bk-synopsis').value.trim(),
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

  function renderStats(allBooks, yr) {
    const prefix = String(yr);
    const readEvents = [];
    let rereadCount = 0;
    allBooks.forEach((b) => {
      if (b.status === 'Finished' && (b.finishDate || '').startsWith(prefix)) {
        readEvents.push({ book: b, date: b.finishDate, isReread: false });
      }
      (b.rereads || []).forEach((r) => {
        if (r && (r.finishDate || '').startsWith(prefix)) {
          readEvents.push({ book: b, date: r.finishDate, isReread: true });
          rereadCount++;
        }
      });
    });

    const rated = readEvents.filter((e) => e.book.rating > 0);
    const avgRating = rated.length ? (rated.reduce((s, e) => s + e.book.rating, 0) / rated.length).toFixed(2) : '—';
    const byFormat = { Audiobook: 0, Ebook: 0, Physical: 0 };
    readEvents.forEach((e) => { byFormat[e.book.format] = (byFormat[e.book.format] || 0) + 1; });

    const months = Array(12).fill(0);
    readEvents.forEach((e) => {
      const m = parseInt(e.date.slice(5, 7), 10) - 1;
      if (m >= 0 && m < 12) months[m]++;
    });
    const maxM = Math.max(...months, 1);

    const tagCounts = {};
    readEvents.forEach((e) => (e.book.tags || []).forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
    const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

    return `
      <div class="grid-4" style="margin-bottom:16px;">
        <div class="stat-box">
          <div class="stat-label">Reads (${yr})</div>
          <div class="stat-value">${readEvents.length}</div>
          ${rereadCount ? `<div class="stat-sub">Includes ${rereadCount} 🔁 ${rereadCount === 1 ? 'reread' : 'rereads'}</div>` : ''}
        </div>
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
      <div class="book-spine" data-open-book="${b.id}" style="height:${h}px;background:${b.spineColor || '#477E6C'};" title="${Hub.escapeHtml(b.title)} by ${Hub.escapeHtml(b.author)}${(b.rereads && b.rereads.length) ? ` (🔁 ${b.rereads.length} reread${b.rereads.length > 1 ? 's' : ''})` : ''}">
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
    const readsThisYearCount = state.books.reduce((sum, b) => sum + getReadsInYear(b, yr).length, 0);
    const pct = Math.min(100, Math.round((readsThisYearCount / Math.max(goal, 1)) * 100));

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
      ...state.books.flatMap((b) => getBookFinishDates(b).map((d) => parseInt(d.slice(0, 4), 10))).filter(Boolean)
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
            <button class="btn btn-ghost btn-sm" id="bk-edit-goal">Goal: ${readsThisYearCount}/${goal}</button>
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

      ${state.subTab === 'stats' ? renderStats(state.books, yr) : `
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
      const allTbr = state.books.filter((b) => b.status === 'Want to Read');
      if (!allTbr.length) return Hub.toast('No books on your Want to Read shelf');
      const eligible = getEligibleTBR();
      if (!eligible.length) {
        return Hub.toast('All TBR books are sequels waiting on a previous book to be marked Finished');
      }
      const lockedCount = allTbr.length - eligible.length;
      const pick = eligible[Math.floor(Math.random() * eligible.length)];
      const seriesLabel = pick.series ? ` · ${pick.series}${pick.seriesNum ? ' #' + pick.seriesNum : ''}` : '';

      Hub.openModal('🎲 Random TBR Pick', `
        <div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:14px;margin-bottom:12px;">
          <div id="tbr-cover-slot" style="flex-shrink:0;">
            ${pick.coverUrl ? `<img src="${Hub.escapeHtml(pick.coverUrl)}" alt="" style="width:72px;height:108px;object-fit:cover;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.4);" onerror="this.remove()" />` : ''}
          </div>
          <div style="min-width:0;flex:1;">
            <h2 style="margin-top:0;margin-bottom:4px;">${Hub.escapeHtml(pick.title)}</h2>
            <p class="subtitle" style="margin-bottom:8px;">${Hub.escapeHtml(pick.author || 'Unknown Author')} · ${Hub.escapeHtml(pick.format)}${Hub.escapeHtml(seriesLabel)}</p>
            ${(pick.tags && pick.tags.length) ? `<div class="row">${pick.tags.map((t) => `<span class="pill pill-lavender">${Hub.escapeHtml(t)}</span>`).join('')}</div>` : ''}
          </div>
        </div>
        <div style="background:rgba(255,255,255,0.03);border:1px solid var(--border-subtle);border-radius:10px;padding:12px;margin-bottom:14px;max-height:190px;overflow-y:auto;">
          <div class="row-between" style="margin-bottom:6px;">
            <span class="field-label" style="margin:0;">📖 Synopsis</span>
            <button class="btn btn-ghost btn-sm" id="tbr-refresh-syn" type="button" style="padding:3px 8px;font-size:0.74rem;">🔄 Refresh</button>
          </div>
          <div id="tbr-syn-text" style="font-size:0.86rem;line-height:1.5;color:var(--text-main);white-space:pre-line;">
            ${pick.synopsis ? Hub.escapeHtml(pick.synopsis) : '<span class="subtitle">Looking up synopsis & cover...</span>'}
          </div>
        </div>
        ${lockedCount ? `<p class="subtitle" style="font-size:0.78rem;margin-bottom:12px;">🔒 Skipped ${lockedCount} series ${lockedCount === 1 ? 'sequel' : 'sequels'} whose previous book isn't marked Finished yet.</p>` : ''}
        <div class="row">
          <button class="btn" id="tbr-start-btn">Move to Currently Reading</button>
          <button class="btn btn-ghost" id="tbr-reroll-btn">🎲 Spin Again</button>
        </div>
      `, (body) => {
        const synEl = body.querySelector('#tbr-syn-text');
        const coverSlot = body.querySelector('#tbr-cover-slot');
        const loadSyn = async (force = false) => {
          if (pick.synopsis && pick.coverUrl && !force) return;
          if (!pick.synopsis || force) synEl.innerHTML = '<span class="subtitle">Looking up synopsis & cover...</span>';
          const { synopsis, coverUrl } = await fetchBookMetadata(pick.title, pick.author);
          let changed = false;
          if (synopsis && (!pick.synopsis || force)) {
            pick.synopsis = synopsis;
            synEl.textContent = synopsis;
            changed = true;
          } else if (!pick.synopsis) {
            synEl.innerHTML = '<span class="subtitle">No synopsis found automatically. You can add one manually in Edit Book.</span>';
          }
          if (coverUrl && (!pick.coverUrl || force)) {
            pick.coverUrl = coverUrl;
            coverSlot.innerHTML = `<img src="${Hub.escapeHtml(coverUrl)}" alt="" style="width:72px;height:108px;object-fit:cover;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.4);" onerror="this.remove()" />`;
            changed = true;
          }
          if (changed) {
            persist();
            render();
          }
        };
        loadSyn(false);

        body.querySelector('#tbr-refresh-syn').addEventListener('click', () => loadSyn(true));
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
  return { render, exportCSV, importCSV, logTodayStreak, bulkFetchMetadata };
})();
