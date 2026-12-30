// Launchpad v4: Galaxy S24+ Mobile-First Focus Hero + Today's Anchors on Same Page,
// Compact Brain Dump Bar, Recurring Events, Editable Events & Tasks, Monthly Calendar & Google Calendar Sync
window.PlannerModule = (() => {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function defaultState() {
    const today = Hub.todayISO();
    return {
      subTab: 'hero', // 'hero' | 'calendar' | 'list'
      energyMode: 'normal', // 'full' | 'normal' | 'survival'
      activeTaskId: 't1',
      warmupOpen: false,
      calYear: new Date().getFullYear(),
      calMonth: new Date().getMonth(),
      gcalEvents: [],
      gcalSyncedAt: null,
      warmups: [
        { id: 'w1', text: 'Fill water bottle & take 3 sips', done: false },
        { id: 'w2', text: 'Clear 1 thing off your desk', done: false },
        { id: 'w3', text: 'Open the tab or notebook you need', done: false }
      ],
      tasks: [
        {
          id: 't1',
          title: 'Review paralegal notes',
          first30: 'Open notebook to last lecture and highlight 1 heading',
          energy: 'normal',
          duration: 15,
          area: 'today',
          date: today,
          done: false
        },
        {
          id: 't2',
          title: 'Prep high-protein snack & water',
          first30: 'Grab a spoon and Greek yogurt from the fridge',
          energy: 'survival',
          duration: 5,
          area: 'today',
          date: today,
          done: false
        },
        {
          id: 't3',
          title: 'Pack gym bag for Planet Fitness',
          first30: 'Put headphones and water bottle next to your shoes',
          energy: 'survival',
          duration: 10,
          area: 'dump',
          date: today,
          done: false
        }
      ],
      // Unified recurring + one-time events/anchors
      events: [
        { id: 'ev-work', title: 'Work Shift', type: 'hard', start: '08:00', end: '16:00', startDate: today, repeat: 'weekly', repeatDays: [1, 2, 3, 4, 5], skippedDates: [] },
        { id: 'ev-class', title: 'UC Paralegal Class', type: 'hard', start: '18:00', end: '21:00', startDate: today, repeat: 'weekly', repeatDays: [3], skippedDates: [] },
        { id: 'ev-gym', title: 'Planet Fitness (Flex)', type: 'flex', start: '', end: '', startDate: today, repeat: 'weekly', repeatDays: [0, 1, 4, 6], skippedDates: [] }
      ],
      completedAnchors: {} // { 'YYYY-MM-DD': ['ev-gym', ...] }
    };
  }

  let state = Hub.load(Hub.KEYS.planner, defaultState());
  if (!state.energyMode) state.energyMode = 'normal';
  if (!state.subTab || state.subTab === 'anchors') state.subTab = 'hero';
  if (!state.warmups) state.warmups = defaultState().warmups;
  if (!state.events) state.events = defaultState().events;
  if (!state.completedAnchors) state.completedAnchors = {};
  if (!state.gcalEvents) state.gcalEvents = [];
  if (state.calYear == null) state.calYear = new Date().getFullYear();
  if (state.calMonth == null) state.calMonth = new Date().getMonth();

  let timer = { active: false, taskTitle: '', remaining: 120, total: 120, interval: null, finished: false };
  let audioCtx = null;
  let noiseNode = null;
  let gainNode = null;
  let soundOn = false;

  function persist() {
    Hub.save(Hub.KEYS.planner, state);
  }

  function toMinutes(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return null;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  function formatTime12(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return '';
    let [h, m] = hhmm.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function minutesToHHMM(totalMin) {
    const wrapped = ((totalMin % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function getAnchorDurationMin(a) {
    if (a.type === 'flex') return 60;
    const s = toMinutes(a.start);
    const e = toMinutes(a.end);
    if (s != null && e != null && e > s) return e - s;
    return 60;
  }

  function formatAnchorSub(a) {
    if (a.source === 'gcal') {
      return a.start ? `Google Cal · ${formatTime12(a.start)}${a.end ? ' – ' + formatTime12(a.end) : ''}` : 'Google Cal · All day';
    }
    const repLabel = a.repeat && a.repeat !== 'none' ? ` · 🔁 ${a.repeat}` : '';
    if (a.type === 'flex') return `Floating Flex · Anytime${repLabel}`;
    if (a.start && a.end) return `${formatTime12(a.start)} – ${formatTime12(a.end)}${repLabel}`;
    if (a.start) return `Starts at ${formatTime12(a.start)}${repLabel}`;
    return `Hard Anchor${repLabel}`;
  }

  function eventOccursOnDate(ev, isoDate) {
    if ((ev.skippedDates || []).includes(isoDate)) return false;
    const startISO = ev.startDate || '2020-01-01';
    if (isoDate < startISO && ev.repeat !== 'weekly') return false;

    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dow = dt.getDay();

    const rep = ev.repeat || 'none';
    if (rep === 'none') return ev.startDate === isoDate;
    if (rep === 'daily') return isoDate >= startISO;
    if (rep === 'weekly') {
      const days = (ev.repeatDays && ev.repeatDays.length) ? ev.repeatDays : [new Date(startISO + 'T00:00:00').getDay()];
      return days.includes(dow);
    }
    if (rep === 'biweekly') {
      const base = new Date(startISO + 'T00:00:00');
      const diffDays = Math.round((dt - base) / 86400000);
      return diffDays >= 0 && diffDays % 14 === 0;
    }
    if (rep === 'monthly') {
      const baseDay = parseInt(startISO.slice(8, 10), 10);
      return isoDate >= startISO && d === baseDay;
    }
    return false;
  }

  function getEventsForDate(isoDate) {
    const local = state.events.filter((ev) => eventOccursOnDate(ev, isoDate));
    const gcal = (state.gcalEvents || []).filter((g) => g.date === isoDate).map((g) => ({
      ...g,
      type: 'hard',
      source: 'gcal'
    }));
    return [...local, ...gcal].sort((a, b) => (a.start || '99:99').localeCompare(b.start || '99:99'));
  }

  async function syncGoogleCalendar() {
    const settings = Hub.load(Hub.KEYS.settings, { gcalIcsUrl: '' });
    const headers = {};
    if (settings.gcalIcsUrl) headers['x-gcal-url'] = settings.gcalIcsUrl;

    Hub.toast('Syncing Google Calendar...');
    try {
      const res = await fetch('/.netlify/functions/gcal-proxy', { headers });
      const data = await res.json();
      if (!res.ok) return Hub.toast(data.error || `Sync error (${res.status})`);
      state.gcalEvents = data.events || [];
      state.gcalSyncedAt = data.syncedAt || new Date().toISOString();
      persist();
      Hub.toast(`Synced ${state.gcalEvents.length} Google Calendar events ✨`);
      render();
    } catch {
      Hub.toast('Google Calendar sync works once deployed to Netlify');
    }
  }

  function getCountdownInfo(anchors) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const hard = anchors
      .filter((a) => a.type === 'hard' && a.start)
      .map((a) => {
        const startMin = toMinutes(a.start);
        let endMin = toMinutes(a.end);
        if (endMin == null || endMin <= startMin) endMin = startMin + 60;
        return { ...a, startMin, endMin };
      })
      .sort((a, b) => a.startMin - b.startMin);

    const activeNow = hard.find((a) => nowMin >= a.startMin && nowMin < a.endMin);
    if (activeNow) {
      const left = activeNow.endMin - nowMin;
      const hrs = Math.floor(left / 60);
      const mins = left % 60;
      return {
        label: `In progress: ${activeNow.title}`,
        detail: `${hrs ? hrs + 'h ' : ''}${mins}m left (ends ${formatTime12(minutesToHHMM(activeNow.endMin))})`,
        freeMinutes: 0
      };
    }

    const next = hard.find((a) => a.startMin > nowMin);
    if (next) {
      const diff = next.startMin - nowMin;
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      return {
        label: `Next: ${next.title} at ${formatTime12(next.start)}`,
        detail: `${hrs ? hrs + 'h ' : ''}${mins}m open window`,
        freeMinutes: diff
      };
    }

    return { label: 'All hard anchors clear for today', detail: 'Open evening window', freeMinutes: 180 };
  }

  function toggleBodyDoubling() {
    if (soundOn) {
      if (noiseNode) { try { noiseNode.stop(); } catch {} }
      soundOn = false;
      render();
      return;
    }
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const bufferSize = 2 * audioCtx.sampleRate;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 2.5;
      }
      noiseNode = audioCtx.createBufferSource();
      noiseNode.buffer = noiseBuffer;
      noiseNode.loop = true;
      gainNode = audioCtx.createGain();
      gainNode.gain.value = 0.12;
      noiseNode.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      noiseNode.start(0);
      soundOn = true;
      render();
    } catch {
      Hub.toast('Audio blocked by browser—tap again to enable');
    }
  }

  function startTimer(seconds, title) {
    clearInterval(timer.interval);
    timer = { active: true, taskTitle: title || '2-Minute Starter', remaining: seconds, total: seconds, finished: false, interval: null };
    timer.interval = setInterval(() => {
      timer.remaining -= 1;
      if (timer.remaining <= 0) {
        clearInterval(timer.interval);
        timer.remaining = 0;
        timer.finished = true;
      }
      const digits = document.getElementById('launchpad-timer-digits');
      if (digits && !timer.finished) {
        digits.textContent = formatTimer(timer.remaining);
      } else {
        render();
      }
    }, 1000);
    render();
  }

  function stopTimer() {
    clearInterval(timer.interval);
    timer.active = false;
    timer.finished = false;
    render();
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function getActiveTask() {
    const today = Hub.todayISO();
    const openToday = state.tasks.filter((t) => !t.done && t.area === 'today' && t.date === today);
    let current = openToday.find((t) => t.id === state.activeTaskId);
    if (!current && openToday.length) {
      current = openToday[0];
      state.activeTaskId = current.id;
      persist();
    }
    return current || null;
  }

  function spinRoulette(freeMinutes) {
    const today = Hub.todayISO();
    const openToday = state.tasks.filter((t) => !t.done && t.area === 'today' && t.date === today);
    const mode = state.energyMode;
    const filtered = openToday.filter((t) => {
      const e = t.energy || 'normal';
      const energyOk =
        mode === 'full' ? true :
        mode === 'normal' ? (e !== 'full' && e !== 'high') :
        (e === 'survival' || e === 'low');
      const timeOk = freeMinutes <= 0 ? true : (t.duration || 10) <= freeMinutes;
      return energyOk && timeOk;
    });
    const pool = filtered.length ? filtered : openToday;
    if (!pool.length) {
      Hub.toast('No open tasks for today—capture one above!');
      return;
    }
    const others = pool.length > 1 ? pool.filter((t) => t.id !== state.activeTaskId) : pool;
    const pick = others[Math.floor(Math.random() * others.length)];
    state.activeTaskId = pick.id;
    persist();
    Hub.toast(`Picked: ${pick.title}`);
    render();
  }

  function openStuckModal(task) {
    if (!task) return;
    Hub.openModal('Stuck? Let’s shrink the wall.', `
      <p class="subtitle" style="margin-bottom:14px;">Task: <strong>${Hub.escapeHtml(task.title)}</strong></p>
      <div class="form-group">
        <label class="field-label">Make the "First 30 Seconds" ridiculously small:</label>
        <input id="stuck-first30" value="${Hub.escapeHtml(task.first30 || '')}" placeholder="e.g., Stand up and walk to the desk" />
      </div>
      <div class="row" style="margin-top:14px;">
        <button class="btn" id="stuck-save">Save & Try 2 Minutes</button>
        <button class="btn btn-lavender" id="stuck-swap">🎲 Swap Task</button>
        <button class="btn btn-ghost" id="stuck-inbox">Park in Inbox</button>
      </div>
    `, (body) => {
      body.querySelector('#stuck-save').addEventListener('click', () => {
        task.first30 = body.querySelector('#stuck-first30').value.trim() || 'Open it and look at it for 30 seconds';
        persist();
        Hub.closeModal();
        startTimer(120, task.title);
      });
      body.querySelector('#stuck-swap').addEventListener('click', () => {
        Hub.closeModal();
        spinRoulette(180);
      });
      body.querySelector('#stuck-inbox').addEventListener('click', () => {
        task.area = 'dump';
        persist();
        Hub.closeModal();
        Hub.toast('Parked in Brain Dump—zero guilt');
        render();
      });
    });
  }

  // Edit / Create Task Modal
  function openTaskModal(existing, defaultDate) {
    const today = defaultDate || Hub.todayISO();
    const t = existing || {
      id: '', title: '', first30: '', energy: 'normal', duration: 15, area: 'today', date: today, done: false
    };
    Hub.openModal(existing ? '✏️ Edit Task' : '➕ New Task', `
      <div class="form-group">
        <label class="field-label">Task Title *</label>
        <input id="tk-title" value="${Hub.escapeHtml(t.title)}" placeholder="e.g., Review paralegal notes" />
      </div>
      <div class="form-group">
        <label class="field-label">First 30 Seconds (tiny starter step)</label>
        <input id="tk-first30" value="${Hub.escapeHtml(t.first30 || '')}" placeholder="e.g., Open notebook to last page" />
      </div>
      <div class="grid-3">
        <div class="form-group">
          <label class="field-label">Energy Mode</label>
          <select id="tk-energy">
            <option value="survival" ${(t.energy === 'survival' || t.energy === 'low') ? 'selected' : ''}>Survival (Low)</option>
            <option value="normal" ${(t.energy === 'normal' || t.energy === 'medium') ? 'selected' : ''}>Normal</option>
            <option value="full" ${(t.energy === 'full' || t.energy === 'high') ? 'selected' : ''}>Full (High)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="field-label">Est. Minutes</label>
          <input id="tk-dur" type="number" value="${t.duration || 15}" min="2" />
        </div>
        <div class="form-group">
          <label class="field-label">Date</label>
          <input id="tk-date" type="date" value="${t.date || today}" />
        </div>
      </div>
      <div class="form-group">
        <label class="field-label">Location</label>
        <select id="tk-area">
          <option value="today" ${t.area === 'today' ? 'selected' : ''}>Today's Focus</option>
          <option value="dump" ${t.area === 'dump' ? 'selected' : ''}>Brain Dump Inbox</option>
        </select>
      </div>
      <div class="row-between" style="margin-top:14px;">
        ${existing ? '<button class="btn btn-danger btn-sm" id="tk-del">Delete</button>' : '<span></span>'}
        <button class="btn" id="tk-save">${existing ? 'Save Changes' : 'Add Task'}</button>
      </div>
    `, (body) => {
      body.querySelector('#tk-save').addEventListener('click', () => {
        const title = body.querySelector('#tk-title').value.trim();
        if (!title) return Hub.toast('Title is required');
        const updated = {
          id: existing ? existing.id : 't-' + Date.now(),
          title,
          first30: body.querySelector('#tk-first30').value.trim() || `Take the first 30-second step on "${title}"`,
          energy: body.querySelector('#tk-energy').value,
          duration: parseInt(body.querySelector('#tk-dur').value, 10) || 15,
          date: body.querySelector('#tk-date').value || today,
          area: body.querySelector('#tk-area').value,
          done: existing ? existing.done : false
        };
        if (existing) {
          const idx = state.tasks.findIndex((x) => x.id === existing.id);
          if (idx >= 0) state.tasks[idx] = updated;
        } else {
          state.tasks.unshift(updated);
          if (updated.area === 'today') state.activeTaskId = updated.id;
        }
        persist();
        Hub.closeModal();
        Hub.toast(existing ? 'Task updated' : 'Task added');
        render();
      });
      body.querySelector('#tk-del')?.addEventListener('click', () => {
        state.tasks = state.tasks.filter((x) => x.id !== existing.id);
        persist();
        Hub.closeModal();
        Hub.toast('Task deleted');
        render();
      });
    });
  }

  // Edit / Create Recurring Event or Anchor Modal
  function openEventModal(existing, defaultDate) {
    const baseDate = defaultDate || Hub.todayISO();
    const defaultDow = new Date(baseDate + 'T00:00:00').getDay();
    const ev = existing || {
      id: '', title: '', type: 'hard', start: '09:00', end: '10:00',
      startDate: baseDate, repeat: 'none', repeatDays: [defaultDow], skippedDates: []
    };

    Hub.openModal(existing ? '✏️ Edit Event / Anchor' : '➕ Add Event / Anchor', `
      <div class="form-group">
        <label class="field-label">Title *</label>
        <input id="ev-title" value="${Hub.escapeHtml(ev.title)}" placeholder="e.g., Work Shift, UC Class, Planet Fitness" />
      </div>
      <div class="grid-3">
        <div class="form-group">
          <label class="field-label">Type</label>
          <select id="ev-type">
            <option value="hard" ${ev.type === 'hard' ? 'selected' : ''}>Hard Anchor</option>
            <option value="flex" ${ev.type === 'flex' ? 'selected' : ''}>Floating Flex</option>
          </select>
        </div>
        <div class="form-group">
          <label class="field-label">Start Time</label>
          <input id="ev-start" type="time" value="${ev.start || '09:00'}" />
        </div>
        <div class="form-group">
          <label class="field-label">End Time</label>
          <input id="ev-end" type="time" value="${ev.end || '10:00'}" />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="field-label">Start Date</label>
          <input id="ev-date" type="date" value="${ev.startDate || baseDate}" />
        </div>
        <div class="form-group">
          <label class="field-label">Repeat</label>
          <select id="ev-repeat">
            <option value="none" ${ev.repeat === 'none' ? 'selected' : ''}>One-time</option>
            <option value="daily" ${ev.repeat === 'daily' ? 'selected' : ''}>Daily</option>
            <option value="weekly" ${ev.repeat === 'weekly' ? 'selected' : ''}>Weekly (choose days)</option>
            <option value="biweekly" ${ev.repeat === 'biweekly' ? 'selected' : ''}>Every 2 Weeks</option>
            <option value="monthly" ${ev.repeat === 'monthly' ? 'selected' : ''}>Monthly</option>
          </select>
        </div>
      </div>
      <div class="form-group" id="ev-days-wrap" style="${ev.repeat === 'weekly' ? '' : 'display:none;'}">
        <label class="field-label">Repeat on Days</label>
        <div class="day-pill-row">
          ${DAYS.map((d, i) => `
            <label class="day-pill-check">
              <input type="checkbox" value="${i}" ${(ev.repeatDays || []).includes(i) ? 'checked' : ''} />
              <span>${d}</span>
            </label>
          `).join('')}
        </div>
      </div>
      <div class="row-between" style="margin-top:14px;">
        ${existing ? '<button class="btn btn-danger btn-sm" id="ev-del">Delete Series</button>' : '<span></span>'}
        <button class="btn" id="ev-save">${existing ? 'Save Changes' : 'Save Event'}</button>
      </div>
    `, (body) => {
      const typeSel = body.querySelector('#ev-type');
      const startInp = body.querySelector('#ev-start');
      const endInp = body.querySelector('#ev-end');
      const repSel = body.querySelector('#ev-repeat');
      const daysWrap = body.querySelector('#ev-days-wrap');

      const syncUI = () => {
        const isFlex = typeSel.value === 'flex';
        startInp.disabled = isFlex;
        endInp.disabled = isFlex;
        daysWrap.style.display = repSel.value === 'weekly' ? 'block' : 'none';
      };
      typeSel.addEventListener('change', syncUI);
      repSel.addEventListener('change', syncUI);
      syncUI();

      body.querySelector('#ev-save').addEventListener('click', () => {
        const title = body.querySelector('#ev-title').value.trim();
        if (!title) return Hub.toast('Title is required');
        const type = typeSel.value;
        const repeat = repSel.value;
        const repeatDays = Array.from(body.querySelectorAll('#ev-days-wrap input:checked')).map((c) => Number(c.value));
        const updated = {
          id: existing ? existing.id : 'ev-' + Date.now(),
          title,
          type,
          start: type === 'hard' ? startInp.value : '',
          end: type === 'hard' ? endInp.value : '',
          startDate: body.querySelector('#ev-date').value || baseDate,
          repeat,
          repeatDays: repeat === 'weekly' ? (repeatDays.length ? repeatDays : [defaultDow]) : [],
          skippedDates: existing ? (existing.skippedDates || []) : []
        };
        if (existing) {
          const idx = state.events.findIndex((x) => x.id === existing.id);
          if (idx >= 0) state.events[idx] = updated;
        } else {
          state.events.push(updated);
        }
        persist();
        Hub.closeModal();
        Hub.toast(existing ? 'Event updated' : 'Event saved');
        render();
      });

      body.querySelector('#ev-del')?.addEventListener('click', () => {
        state.events = state.events.filter((x) => x.id !== existing.id);
        persist();
        Hub.closeModal();
        Hub.toast('Event deleted');
        render();
      });
    });
  }

  function openDayDetailModal(isoDate) {
    const dayEvents = getEventsForDate(isoDate);
    const dayTasks = state.tasks.filter((t) => t.date === isoDate);
    Hub.openModal(`📅 ${isoDate}`, `
      <div class="row-between" style="margin-bottom:10px;">
        <h4 style="margin:0;">Events & Anchors</h4>
        <button class="btn btn-sm" id="cd-new-ev">+ Add Event</button>
      </div>
      ${dayEvents.length ? dayEvents.map((a) => `
        <div class="anchor-item ${a.type === 'flex' ? 'flex' : ''} ${a.source === 'gcal' ? 'gcal' : ''}">
          <div>
            <strong>${Hub.escapeHtml(a.title)}</strong>
            <div class="subtitle">${formatAnchorSub(a)}</div>
          </div>
          ${a.source === 'gcal' ? '<span class="pill">Google</span>' : `
            <div class="row" style="gap:5px;">
              <button class="icon-btn" data-cd-edit-ev="${a.id}" title="Edit">✏️</button>
              <button class="icon-btn" data-cd-skip-ev="${a.id}" title="Skip this date">✕</button>
            </div>
          `}
        </div>
      `).join('') : '<p class="subtitle">No events on this day.</p>'}

      <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border-subtle);">
        <div class="row-between" style="margin-bottom:8px;">
          <h4 style="margin:0;">Tasks for ${isoDate}</h4>
          <button class="btn btn-ghost btn-sm" id="cd-new-tk">+ Add Task</button>
        </div>
        ${dayTasks.length ? dayTasks.map((t) => `
          <div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--border-subtle);">
            <span style="${t.done ? 'text-decoration:line-through;opacity:0.6;' : ''}">${Hub.escapeHtml(t.title)}</span>
            <button class="icon-btn" data-cd-edit-tk="${t.id}" title="Edit task">✏️</button>
          </div>
        `).join('') : '<p class="subtitle">No tasks scheduled for this date.</p>'}
      </div>
    `, (body) => {
      body.querySelector('#cd-new-ev').addEventListener('click', () => openEventModal(null, isoDate));
      body.querySelector('#cd-new-tk').addEventListener('click', () => openTaskModal(null, isoDate));
      body.querySelectorAll('[data-cd-edit-ev]').forEach((b) => {
        b.addEventListener('click', () => {
          const ev = state.events.find((x) => x.id === b.dataset.cdEditEv);
          if (ev) openEventModal(ev, isoDate);
        });
      });
      body.querySelectorAll('[data-cd-skip-ev]').forEach((b) => {
        b.addEventListener('click', () => {
          const ev = state.events.find((x) => x.id === b.dataset.cdSkipEv);
          if (ev) {
            ev.skippedDates = ev.skippedDates || [];
            if (!ev.skippedDates.includes(isoDate)) ev.skippedDates.push(isoDate);
            persist();
            Hub.closeModal();
            Hub.toast('Removed from ' + isoDate);
            render();
          }
        });
      });
      body.querySelectorAll('[data-cd-edit-tk]').forEach((b) => {
        b.addEventListener('click', () => {
          const tk = state.tasks.find((x) => x.id === b.dataset.cdEditTk);
          if (tk) openTaskModal(tk, isoDate);
        });
      });
    });
  }

  function renderMonthlyCalendar() {
    const y = state.calYear, m = state.calMonth;
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const monthLabel = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const today = Hub.todayISO();

    const hevyWorkouts = (Hub.load(Hub.KEYS.hevy, { workouts: [] }).workouts || []);
    const hevyDates = new Set(hevyWorkouts.map((w) => (w.start_time || '').slice(0, 10)));

    let cells = '';
    for (let i = 0; i < firstDay; i++) cells += '<div></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayEvents = getEventsForDate(iso);
      const dayTasks = state.tasks.filter((t) => t.date === iso && !t.done);
      const hasHevy = hevyDates.has(iso);

      cells += `
        <div class="planner-cal-day ${iso === today ? 'today' : ''}" data-pcal-date="${iso}">
          <div class="planner-cal-num">
            <span>${d}</span>
            ${hasHevy ? '<span title="Hevy workout logged">🌿</span>' : ''}
          </div>
          ${dayEvents.slice(0, 2).map((a) => `
            <div class="cal-chip ${a.source === 'gcal' ? 'cal-chip-gcal' : a.type === 'flex' ? 'cal-chip-flex' : 'cal-chip-hard'}">${Hub.escapeHtml(a.title)}</div>
          `).join('')}
          ${dayTasks.slice(0, 1).map((t) => `
            <div class="cal-chip cal-chip-task">• ${Hub.escapeHtml(t.title)}</div>
          `).join('')}
        </div>
      `;
    }

    return `
      <div class="card">
        <div class="row-between" style="margin-bottom:14px;">
          <button class="btn btn-ghost btn-sm" id="pcal-prev">← Prev</button>
          <h3 class="card-title">📅 ${monthLabel}</h3>
          <div class="row" style="gap:6px;">
            <button class="btn btn-sm" id="pcal-add-ev">+ Event</button>
            <button class="btn btn-ghost btn-sm" id="pcal-next">Next →</button>
          </div>
        </div>
        <div class="row" style="margin-bottom:12px;">
          <span class="pill pill-lavender">Hard</span>
          <span class="pill pill-green">Flex</span>
          <span class="pill pill-gold">Task</span>
          <span class="pill" style="background:rgba(91,164,207,0.28);color:#cdeaff;">Google Cal</span>
        </div>
        <div class="planner-cal-grid">
          ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => `<div class="hevy-cal-head">${d}</div>`).join('')}
          ${cells}
        </div>
      </div>
    `;
  }

  function render() {
    const el = document.getElementById('tab-planner');
    if (!el) return;

    const today = Hub.todayISO();
    const todayEvents = getEventsForDate(today);
    const doneAnchorIds = state.completedAnchors[today] || [];
    const signals = Hub.getCrossAppSignals();
    const countdown = getCountdownInfo(todayEvents);

    if (signals.workedOutToday) {
      todayEvents.forEach((a) => {
        if (a.type === 'flex' && /gym|planet fitness|workout/i.test(a.title)) {
          if (!doneAnchorIds.includes(a.id)) {
            doneAnchorIds.push(a.id);
            state.completedAnchors[today] = doneAnchorIds;
            persist();
          }
        }
      });
    }

    // Capacity bar (16 waking hours = 960 min)
    const hardMin = todayEvents.filter((a) => a.type === 'hard').reduce((s, a) => s + getAnchorDurationMin(a), 0);
    const flexMin = todayEvents.filter((a) => a.type === 'flex').reduce((s, a) => s + getAnchorDurationMin(a), 0);
    const wakingMin = 960;
    const hardPct = Math.min(100, Math.round((hardMin / wakingMin) * 100));
    const flexPct = Math.min(100 - hardPct, Math.round((flexMin / wakingMin) * 100));
    const openHrs = Math.max(0, ((wakingMin - hardMin - flexMin) / 60)).toFixed(1);

    const activeTask = getActiveTask();
    const todayTasks = state.tasks.filter((t) => t.area === 'today' && t.date === today);
    const rolloverTasks = state.tasks.filter((t) => t.area === 'today' && t.date < today && !t.done);
    const dumpTasks = state.tasks.filter((t) => t.area === 'dump' && !t.done);

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Launchpad</h1>
          <p class="subtitle">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        <div class="row">
          <div class="energy-group" role="group" aria-label="Energy Mode">
            ${[
              { key: 'full', label: '🔥 Full' },
              { key: 'normal', label: '⚡ Normal' },
              { key: 'survival', label: '🪫 Survival' }
            ].map((m) => `
              <button class="energy-btn ${state.energyMode === m.key ? 'active' : ''}" data-energy="${m.key}">${m.label}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Capacity Bar + Live Countdown Strip -->
      <div class="capacity-wrap">
        <div class="row-between">
          <div>
            <strong>⏱️ ${Hub.escapeHtml(countdown.label)}</strong>
            <span class="subtitle" style="margin-left:6px;">${Hub.escapeHtml(countdown.detail)}</span>
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill pill-lavender">📚 ${signals.readingStreak}d</span>
            <span class="pill pill-green">🏋️ ${signals.workedOutToday ? 'Done ✓' : signals.nextWorkout}</span>
            <span class="pill">~${openHrs}h open</span>
          </div>
        </div>
        <div class="capacity-bar" title="Purple: Hard Anchors · Green: Flex · Dark: Open">
          <div class="cap-seg-hard" style="width:${hardPct}%"></div>
          <div class="cap-seg-flex" style="width:${flexPct}%"></div>
        </div>
      </div>

      <!-- Sub-Tabs (Focus + Anchors share the main Launchpad tab) -->
      <div class="sub-tabs">
        <button class="sub-tab ${state.subTab === 'hero' ? 'active' : ''}" data-pl-tab="hero">🚀 Launchpad</button>
        <button class="sub-tab ${state.subTab === 'calendar' ? 'active' : ''}" data-pl-tab="calendar">📅 Calendar</button>
        <button class="sub-tab ${state.subTab === 'list' ? 'active' : ''}" data-pl-tab="list">📋 All Tasks (${todayTasks.filter(t => !t.done).length + dumpTasks.length})</button>
      </div>

      ${timer.active ? `
        <div class="timer-banner">
          <div class="subtitle">${timer.finished ? 'Escape Hatch Reached! You did the hardest part.' : '2-Minute Escape Hatch — ' + Hub.escapeHtml(timer.taskTitle)}</div>
          <div class="timer-digits" id="launchpad-timer-digits">${formatTimer(timer.remaining)}</div>
          <div class="row" style="justify-content:center;">
            ${timer.finished
              ? `<button class="btn" id="timer-keep-going">Keep Going (+10m)</button>
                 <button class="btn btn-ghost" id="timer-stop">Guilt-Free Stop ✓</button>`
              : `<button class="btn btn-ghost btn-sm" id="timer-stop">Stop Timer</button>`
            }
          </div>
        </div>
      ` : ''}

      ${state.subTab === 'hero' ? `
        <!-- Compact Brain Dump Capture Bar (Mobile / S24+ friendly) -->
        <div class="capture-bar-card">
          <form id="brain-dump-form" class="capture-form">
            <input id="dump-input" class="capture-input" placeholder="Brain dump a task..." />
            <select id="dump-energy" class="capture-select" aria-label="Energy">
              <option value="survival">Low</option>
              <option value="normal" selected>Med</option>
              <option value="full">High</option>
            </select>
            <button class="btn capture-btn" type="submit">Add</button>
          </form>
        </div>

        <!-- Focus Hero + Today's Anchors on the Same Page -->
        <div class="launchpad-split">
          <!-- Left / Top on Mobile: Focus Hero Card -->
          <div>
            <div class="hero-focus-card">
              ${activeTask ? `
                <div class="hero-task-meta">
                  <span class="pill pill-lavender">${activeTask.energy || 'normal'}</span>
                  <span class="pill">~${activeTask.duration || 15}m</span>
                  <button class="icon-btn" id="hero-edit-btn" title="Edit task" style="width:28px;height:28px;font-size:0.78rem;">✏️</button>
                </div>
                <div class="hero-task-title">${Hub.escapeHtml(activeTask.title)}</div>
                <div class="first-30-box">
                  <div class="first-30-label">First 30 Seconds</div>
                  <div class="first-30-text" id="edit-first30-trigger" title="Tap to edit">
                    ${Hub.escapeHtml(activeTask.first30 || 'Open it and take one tiny step')}
                  </div>
                </div>
                <button class="hero-cta-primary" id="hero-start-2m">▶ Start 2-Minute Timer</button>
                <div class="hero-secondary-actions">
                  <button class="btn btn-lavender btn-sm" id="roulette-btn">🎲 Pick For Me</button>
                  <button class="btn btn-ghost btn-sm" id="stuck-btn">🧩 Stuck?</button>
                  <button class="btn btn-ghost btn-sm" id="hero-done-btn">✓ Done</button>
                </div>
              ` : `
                <div class="hero-task-title">Clear runway ✨</div>
                <p class="subtitle" style="margin-bottom:16px;">No active task on deck. Capture one above or rest guilt-free.</p>
                <button class="hero-cta-primary" id="hero-add-btn">➕ Add Focus Task</button>
              `}
            </div>

            <!-- Collapsible Warm-Up Drawer -->
            <div class="warmup-drawer">
              <button class="warmup-header" id="warmup-toggle">
                <span>🌱 Warm-Up Drawer</span>
                <span>${state.warmupOpen ? '▲' : '▼'}</span>
              </button>
              ${state.warmupOpen ? `
                <div class="warmup-body">
                  ${state.warmups.map((w) => `
                    <label class="row" style="padding:8px 0;cursor:pointer;border-bottom:1px solid var(--border-subtle);">
                      <input type="checkbox" style="width:17px;height:17px;" data-warmup="${w.id}" ${w.done ? 'checked' : ''} />
                      <span style="${w.done ? 'text-decoration:line-through;opacity:0.55;' : ''}">${Hub.escapeHtml(w.text)}</span>
                    </label>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Right / Bottom on Mobile: Today's Anchors -->
          <div>
            <div class="card">
              <div class="card-header">
                <h3 class="card-title">⚓ Today's Anchors</h3>
                <div class="row" style="gap:6px;">
                  <button class="btn btn-ghost btn-sm" id="add-event-btn">+ Event</button>
                  <button class="btn btn-ghost btn-sm" id="sound-toggle-btn" title="Body-doubling brown noise">${soundOn ? '🔊' : '🔈'}</button>
                </div>
              </div>
              <p class="subtitle" style="margin-bottom:10px;">Lavender = Hard · Green = Flex · Blue = Google Cal</p>
              ${todayEvents.length ? todayEvents.map((a) => {
                const isDone = doneAnchorIds.includes(a.id);
                return `
                  <div class="anchor-item ${a.type === 'flex' ? 'flex' : ''} ${a.source === 'gcal' ? 'gcal' : ''} ${isDone ? 'done' : ''}">
                    <label style="display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;min-width:0;">
                      <input type="checkbox" style="width:18px;height:18px;flex-shrink:0;" data-toggle-anchor="${a.id}" ${isDone ? 'checked' : ''} />
                      <div style="min-width:0;">
                        <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${Hub.escapeHtml(a.title)}</div>
                        <div class="subtitle">${formatAnchorSub(a)}</div>
                      </div>
                    </label>
                    ${a.source === 'gcal' ? '' : `
                      <div class="row" style="gap:4px;flex-shrink:0;">
                        <button class="icon-btn" data-edit-anchor="${a.id}" title="Edit">✏️</button>
                        <button class="icon-btn" data-skip-anchor="${a.id}" title="Skip today">✕</button>
                      </div>
                    `}
                  </div>
                `;
              }).join('') : '<p class="subtitle">No anchors scheduled today.</p>'}
            </div>
          </div>
        </div>
      ` : ''}

      ${state.subTab === 'calendar' ? renderMonthlyCalendar() : ''}

      ${state.subTab === 'list' ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Today's Tasks (${todayTasks.length})</h3>
            <button class="btn btn-sm" id="list-add-btn">+ New Task</button>
          </div>
          ${todayTasks.length ? todayTasks.map((t) => `
            <div class="task-item ${t.done ? 'done' : ''}">
              <div class="row-between">
                <label style="display:flex;align-items:center;gap:9px;cursor:pointer;flex:1;">
                  <input type="checkbox" style="width:18px;height:18px;" data-toggle-task="${t.id}" ${t.done ? 'checked' : ''} />
                  <div>
                    <strong>${Hub.escapeHtml(t.title)}</strong>
                    <div class="subtitle">First 30s: ${Hub.escapeHtml(t.first30 || '—')}</div>
                  </div>
                </label>
                <div class="row" style="gap:6px;">
                  ${!t.done ? `<button class="btn btn-ghost btn-sm" data-focus-task="${t.id}">Focus</button>` : ''}
                  <button class="icon-btn" data-edit-task="${t.id}" title="Edit">✏️</button>
                  <button class="icon-btn" data-del-task="${t.id}" title="Delete">✕</button>
                </div>
              </div>
            </div>
          `).join('') : '<p class="subtitle">No tasks for today yet.</p>'}
        </div>

        ${rolloverTasks.length ? `
          <div class="card">
            <h3 class="card-title" style="margin-bottom:10px;">From Yesterday (Guilt-Free Rollover)</h3>
            ${rolloverTasks.map((t) => `
              <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--border-subtle);">
                <span>${Hub.escapeHtml(t.title)}</span>
                <div class="row" style="gap:6px;">
                  <button class="btn btn-sm" data-promote="${t.id}">→ Today</button>
                  <button class="icon-btn" data-edit-task="${t.id}" title="Edit">✏️</button>
                  <button class="btn btn-danger btn-sm" data-del-task="${t.id}">Drop</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px;">Brain Dump Inbox (${dumpTasks.length})</h3>
          ${dumpTasks.length ? dumpTasks.map((t) => `
            <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--border-subtle);">
              <div>
                <span>${Hub.escapeHtml(t.title)}</span>
                <span class="pill" style="margin-left:6px;">${t.energy || 'normal'}</span>
              </div>
              <div class="row" style="gap:6px;">
                <button class="btn btn-sm" data-promote="${t.id}">→ Today</button>
                <button class="icon-btn" data-edit-task="${t.id}" title="Edit">✏️</button>
                <button class="icon-btn" data-del-task="${t.id}" title="Delete">✕</button>
              </div>
            </div>
          `).join('') : '<p class="subtitle">Inbox empty.</p>'}
        </div>
      ` : ''}
    `;

    // Shared listeners
    el.querySelectorAll('[data-energy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.energyMode = btn.dataset.energy;
        persist();
        render();
      });
    });

    el.querySelectorAll('[data-pl-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.subTab = btn.dataset.plTab;
        persist();
        render();
      });
    });

    if (timer.active) {
      el.querySelector('#timer-stop')?.addEventListener('click', stopTimer);
      el.querySelector('#timer-keep-going')?.addEventListener('click', () => startTimer(600, timer.taskTitle));
    }

    // Main Launchpad (Hero + Anchors + Capture Bar)
    if (state.subTab === 'hero') {
      el.querySelector('#brain-dump-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const title = el.querySelector('#dump-input').value.trim();
        if (!title) return;
        const newTask = {
          id: 't-' + Date.now(),
          title,
          first30: `Take the very first 30-second step on "${title}"`,
          energy: el.querySelector('#dump-energy').value,
          duration: 15,
          area: 'today',
          date: today,
          done: false
        };
        state.tasks.unshift(newTask);
        if (!activeTask) state.activeTaskId = newTask.id;
        persist();
        Hub.toast('Captured to Today ✨');
        render();
      });

      el.querySelector('#warmup-toggle').addEventListener('click', () => {
        state.warmupOpen = !state.warmupOpen;
        persist();
        render();
      });
      el.querySelectorAll('[data-warmup]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const w = state.warmups.find((x) => x.id === cb.dataset.warmup);
          if (w) { w.done = cb.checked; persist(); render(); }
        });
      });

      el.querySelector('#add-event-btn').addEventListener('click', () => openEventModal(null, today));
      el.querySelector('#sound-toggle-btn').addEventListener('click', toggleBodyDoubling);

      el.querySelectorAll('[data-toggle-anchor]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const id = cb.dataset.toggleAnchor;
          const list = state.completedAnchors[today] || [];
          if (cb.checked) {
            if (!list.includes(id)) list.push(id);
          } else {
            const idx = list.indexOf(id);
            if (idx >= 0) list.splice(idx, 1);
          }
          state.completedAnchors[today] = list;
          persist();
          render();
        });
      });

      el.querySelectorAll('[data-edit-anchor]').forEach((b) => {
        b.addEventListener('click', () => {
          const ev = state.events.find((x) => x.id === b.dataset.editAnchor);
          if (ev) openEventModal(ev, today);
        });
      });

      el.querySelectorAll('[data-skip-anchor]').forEach((b) => {
        b.addEventListener('click', () => {
          const ev = state.events.find((x) => x.id === b.dataset.skipAnchor);
          if (ev) {
            ev.skippedDates = ev.skippedDates || [];
            if (!ev.skippedDates.includes(today)) ev.skippedDates.push(today);
            persist();
            Hub.toast('Skipped for today');
            render();
          }
        });
      });

      if (activeTask) {
        el.querySelector('#hero-start-2m').addEventListener('click', () => startTimer(120, activeTask.title));
        el.querySelector('#roulette-btn').addEventListener('click', () => spinRoulette(countdown.freeMinutes));
        el.querySelector('#stuck-btn').addEventListener('click', () => openStuckModal(activeTask));
        el.querySelector('#hero-edit-btn').addEventListener('click', () => openTaskModal(activeTask, today));
        el.querySelector('#hero-done-btn').addEventListener('click', () => {
          activeTask.done = true;
          state.activeTaskId = null;
          persist();
          Hub.toast('Nice work! Task completed ✨');
          render();
        });
        el.querySelector('#edit-first30-trigger').addEventListener('click', () => {
          const updated = prompt('Edit First 30 Seconds:', activeTask.first30 || '');
          if (updated !== null && updated.trim()) {
            activeTask.first30 = updated.trim();
            persist();
            render();
          }
        });
      } else {
        el.querySelector('#hero-add-btn')?.addEventListener('click', () => openTaskModal(null, today));
      }
    }

    // Calendar events
    if (state.subTab === 'calendar') {
      el.querySelector('#pcal-prev').addEventListener('click', () => {
        state.calMonth--;
        if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
        persist();
        render();
      });
      el.querySelector('#pcal-next').addEventListener('click', () => {
        state.calMonth++;
        if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
        persist();
        render();
      });
      el.querySelector('#pcal-add-ev').addEventListener('click', () => openEventModal(null, today));
      el.querySelectorAll('[data-pcal-date]').forEach((cell) => {
        cell.addEventListener('click', () => openDayDetailModal(cell.dataset.pcalDate));
      });
    }

    // Full List events
    if (state.subTab === 'list') {
      el.querySelector('#list-add-btn').addEventListener('click', () => openTaskModal(null, today));
      el.querySelectorAll('[data-toggle-task]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const t = state.tasks.find((x) => x.id === cb.dataset.toggleTask);
          if (t) { t.done = cb.checked; persist(); render(); }
        });
      });
      el.querySelectorAll('[data-focus-task]').forEach((b) => {
        b.addEventListener('click', () => {
          state.activeTaskId = b.dataset.focusTask;
          state.subTab = 'hero';
          persist();
          render();
        });
      });
      el.querySelectorAll('[data-edit-task]').forEach((b) => {
        b.addEventListener('click', () => {
          const t = state.tasks.find((x) => x.id === b.dataset.editTask);
          if (t) openTaskModal(t, today);
        });
      });
      el.querySelectorAll('[data-promote]').forEach((b) => {
        b.addEventListener('click', () => {
          const t = state.tasks.find((x) => x.id === b.dataset.promote);
          if (t) { t.area = 'today'; t.date = today; state.activeTaskId = t.id; persist(); render(); }
        });
      });
      el.querySelectorAll('[data-del-task]').forEach((b) => {
        b.addEventListener('click', () => {
          state.tasks = state.tasks.filter((x) => x.id !== b.dataset.delTask);
          persist();
          render();
        });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', render);
  return { render, syncGoogleCalendar };
})();
