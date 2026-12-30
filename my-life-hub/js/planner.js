// Launchpad v5: Full ADHD Suite
// - Break It Down (Gemini API + Offline fallback)
// - Daily 3 Cap (1 Big / 2 Small) + Collapsed Backlog
// - Single-Card "Next Up" Default View + "See Full List" Toggle
// - Energy Mode Toggle (Full / Normal / Survival -> hides optional goals, shows non-negotiables)
// - Realistic Capacity Bar (5m, 15m, 30m, 1h+ effort chips; gentle warning color when overbooked)
// - "Just 5 Minutes" Starter Button with Visual Draining Bar -> "Keep Going" / "Good Enough"
// - Single-Task Focus Overlay (hides entire UI except task, timer & big Done)
// - Guided Routine "Playlists" (Morning, Wind-Down, House Reset — 1 step at a time, auto-advance)
// - Stale Task Check-In (after 4+ rollovers -> Do it now, Shrink it, or Let it go)
// - "Since Last Done" Trackers (one-tap "Did it today" reset)
// - Momentum Progress Jar (only fills up, never empties)
// - URL Deep Links for NFC Tags (?action=dump, ?mode=survival, ?log=meds, ?routine=morning)
// - Tactile Dopamine (navigator.vibrate + soft Web Audio chime)
// - Pick For Me Roulette (with Low Effort / <10m filter + Spin Again)
// - Focus + Today's Anchors on same page + Monthly Calendar + Recurring/Editable Events & GCal Sync
window.PlannerModule = (() => {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const GEM_COLORS = ['#67B098', '#B098CF', '#D4A373', '#5BA4CF', '#E8A5B8', '#8CC5A8'];

  function defaultState() {
    const today = Hub.todayISO();
    const daysAgoISO = (n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    return {
      subTab: 'hero', // 'hero' | 'routines' | 'trackers' | 'calendar'
      energyMode: 'normal', // 'full' | 'normal' | 'survival'
      activeTaskId: 't1',
      showFullList: false,
      rouletteFilter: 'all', // 'all' | 'low' | 'quick'
      calYear: new Date().getFullYear(),
      calMonth: new Date().getMonth(),
      gcalEvents: [],
      gcalSyncedAt: null,
      momentumJar: { count: 5, gems: ['#67B098', '#B098CF', '#D4A373', '#5BA4CF', '#8CC5A8'] },
      tasks: [
        {
          id: 't1', title: 'Feed dogs & give meds', first30: 'Walk to the kitchen and grab the bowls',
          energy: 'survival', nonNegotiable: true, duration: 5, area: 'today', date: today, done: false,
          rolloverCount: 0, microSteps: []
        },
        {
          id: 't2', title: 'Review paralegal notes', first30: 'Open notebook to last lecture and highlight 1 heading',
          energy: 'normal', nonNegotiable: false, duration: 30, area: 'today', date: today, done: false,
          rolloverCount: 0, microSteps: []
        },
        {
          id: 't3', title: 'Prep high-protein snack & water', first30: 'Grab a spoon and Greek yogurt from the fridge',
          energy: 'survival', nonNegotiable: false, duration: 5, area: 'today', date: today, done: false,
          rolloverCount: 0, microSteps: []
        },
        {
          id: 't4', title: 'Pack gym bag for Planet Fitness', first30: 'Put headphones and water bottle next to shoes',
          energy: 'survival', nonNegotiable: false, duration: 15, area: 'backlog', date: today, done: false,
          rolloverCount: 0, microSteps: []
        }
      ],
      events: [
        { id: 'ev-work', title: 'Work Shift', type: 'hard', start: '08:00', end: '16:00', startDate: today, repeat: 'weekly', repeatDays: [1, 2, 3, 4, 5], skippedDates: [] },
        { id: 'ev-class', title: 'UC Paralegal Class', type: 'hard', start: '18:00', end: '21:00', startDate: today, repeat: 'weekly', repeatDays: [3], skippedDates: [] },
        { id: 'ev-gym', title: 'Planet Fitness (Flex)', type: 'flex', start: '', end: '', startDate: today, repeat: 'weekly', repeatDays: [0, 1, 4, 6], skippedDates: [] }
      ],
      completedAnchors: {},
      routines: [
        {
          id: 'morning', name: '🌅 Morning Launch',
          steps: [
            { text: 'Take meds with a full glass of water', mins: 1 },
            { text: 'Feed dogs & let them out', mins: 5 },
            { text: 'Brush teeth & wash face', mins: 3 },
            { text: 'Grab coffee / protein breakfast', mins: 5 }
          ]
        },
        {
          id: 'winddown', name: '🌙 Evening Wind-Down',
          steps: [
            { text: 'Plug in Galaxy S24+ & set alarm', mins: 1 },
            { text: 'Quick 2-minute kitchen counter clear', mins: 2 },
            { text: 'Skincare & brush teeth', mins: 4 },
            { text: 'Read 10 minutes on The Quiet Shelf', mins: 10 }
          ]
        },
        {
          id: 'reset', name: '🏡 15-Min House Reset',
          steps: [
            { text: 'Grab a trash bag and collect obvious trash', mins: 3 },
            { text: 'Bring all stray cups/dishes to the sink', mins: 3 },
            { text: 'Toss clothes into the hamper', mins: 3 },
            { text: 'Wipe down one main surface', mins: 3 }
          ]
        }
      ],
      trackers: [
        { id: 'meds', slug: 'meds', name: '💊 Daily Meds', lastDone: daysAgoISO(1) },
        { id: 'air-filter', slug: 'air-filter', name: '🌬️ Change HVAC Air Filter', lastDone: daysAgoISO(28) },
        { id: 'dog-bedding', slug: 'dog-bedding', name: '🐾 Wash Dog Bedding', lastDone: daysAgoISO(11) },
        { id: 'litter', slug: 'litter', name: '🐱 Deep Clean Cat Litter Box', lastDone: daysAgoISO(6) }
      ]
    };
  }

  let state = Hub.load(Hub.KEYS.planner, defaultState());
  // Safe migrations from earlier versions
  if (!state.energyMode) state.energyMode = 'normal';
  if (!state.subTab || state.subTab === 'anchors' || state.subTab === 'list') state.subTab = 'hero';
  if (!state.events) state.events = defaultState().events;
  if (!state.completedAnchors) state.completedAnchors = {};
  if (!state.gcalEvents) state.gcalEvents = [];
  if (!state.routines) state.routines = defaultState().routines;
  if (!state.trackers) state.trackers = defaultState().trackers;
  if (!state.momentumJar) state.momentumJar = defaultState().momentumJar;
  if (state.showFullList == null) state.showFullList = false;
  if (!state.rouletteFilter) state.rouletteFilter = 'all';
  if (state.calYear == null) state.calYear = new Date().getFullYear();
  if (state.calMonth == null) state.calMonth = new Date().getMonth();

  // Ephemeral UI states
  let timer = { active: false, taskTitle: '', taskId: null, remaining: 300, total: 300, interval: null, finished: false };
  let focusOverlayTaskId = null;
  let activePlaylist = null; // { routineId, stepIndex }
  let audioCtx = null;
  let noiseNode = null;
  let gainNode = null;
  let soundOn = false;

  function persist() {
    Hub.save(Hub.KEYS.planner, state);
  }

  // ================= TACTILE DOPAMINE (VIBRATE + SOFT CHIME + JAR) =================
  function tactileFeedback(celebrate = false) {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(celebrate ? [25, 45, 35] : 25);
      }
    } catch {}
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(celebrate ? 587.33 : 440, audioCtx.currentTime);
      if (celebrate) {
        osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.14);
      }
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.24);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    } catch {}
  }

  function addMomentumGem() {
    state.momentumJar.count = (state.momentumJar.count || 0) + 1;
    const color = GEM_COLORS[state.momentumJar.count % GEM_COLORS.length];
    state.momentumJar.gems = state.momentumJar.gems || [];
    state.momentumJar.gems.push(color);
    if (state.momentumJar.gems.length > 24) {
      state.momentumJar.gems = state.momentumJar.gems.slice(-24);
    }
    persist();
  }

  function removeMomentumGem() {
    state.momentumJar.count = Math.max(0, (state.momentumJar.count || 0) - 1);
    if (Array.isArray(state.momentumJar.gems) && state.momentumJar.gems.length > 0) {
      state.momentumJar.gems.pop();
    }
    persist();
  }

  // ================= AUTO ROLLOVER & STALE TASK TRACKING =================
  function processRollovers() {
    const today = Hub.todayISO();
    let changed = false;
    state.tasks.forEach((t) => {
      if (!t.done && t.area === 'today' && t.date && t.date < today) {
        const prev = new Date(t.date + 'T00:00:00');
        const cur = new Date(today + 'T00:00:00');
        const diff = Math.max(1, Math.round((cur - prev) / 86400000));
        t.rolloverCount = (t.rolloverCount || 0) + diff;
        t.date = today;
        changed = true;
      }
    });
    if (changed) persist();
  }

  // ================= AI / OFFLINE TASK BREAKDOWN =================
  function offlineBreakdown(title) {
    const t = title.toLowerCase();
    if (/clean|kitchen|room|house|dishes|vacuum/.test(t)) {
      return {
        first30: 'Walk into the room and pick up 1 item',
        steps: ['Gather obvious trash into a bag', 'Clear one flat surface', 'Put stray items in a basket', 'Do a quick 2-minute wipe down']
      };
    }
    if (/laundry|clothes|wash|fold/.test(t)) {
      return {
        first30: 'Grab the laundry basket and drop it by the washer',
        steps: ['Toss one load into the washer', 'Start the cycle & set a phone timer', 'Move to dryer when it beeps', 'Fold just the 5 biggest items first']
      };
    }
    if (/study|notes|paralegal|read|exam|class|paper/.test(t)) {
      return {
        first30: 'Open your notebook or laptop to the exact page',
        steps: ['Skim headings for 2 minutes', 'Highlight or jot down 3 key terms', 'Summarize one section in your own words', 'Mark where to pick up next time']
      };
    }
    if (/email|call|text|reply|bill|schedule|appointment/.test(t)) {
      return {
        first30: 'Open the app or dialer and pull up the contact',
        steps: ['Write a rough 2-sentence draft (no perfection)', 'Double-check the date or question', 'Hit send or make the call', 'Archive or check it off immediately']
      };
    }
    return {
      first30: `Touch or open the one thing needed for "${title}"`,
      steps: ['Set a 5-minute starter timer', 'Do the easiest 20% first', 'Check progress—keep going or pause', 'Wrap up and log your win']
    };
  }

  async function breakDownTask(task) {
    if (!task) return;
    tactileFeedback(false);
    Hub.toast('🪄 Breaking it down...');
    const settings = Hub.load(Hub.KEYS.settings, {});
    const headers = { 'Content-Type': 'application/json' };
    if (settings.geminiApiKey) headers['x-gemini-api-key'] = settings.geminiApiKey;

    let result = null;
    try {
      const res = await fetch('/.netlify/functions/breakdown', {
        method: 'POST',
        headers,
        body: JSON.stringify({ task: task.title, energy: state.energyMode })
      });
      if (res.ok) {
        result = await res.json();
      }
    } catch {}

    if (!result || !Array.isArray(result.steps) || !result.steps.length) {
      result = offlineBreakdown(task.title);
    }

    task.first30 = result.first30 || task.first30;
    task.microSteps = result.steps.map((s) => ({ text: s, done: false }));
    task.rolloverCount = 0; // Fresh start after shrinking!
    persist();
    tactileFeedback(true);
    Hub.toast('🪄 Broke task into bite-sized steps!');
    render();
  }

  // ================= TIME & ANCHOR HELPERS =================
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
    return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
  }

  function getAnchorDurationMin(a) {
    if (a.type === 'flex') return 60;
    const s = toMinutes(a.start), e = toMinutes(a.end);
    if (s != null && e != null && e > s) return e - s;
    return 60;
  }

  function formatEffortChip(min) {
    if (min <= 5) return '5m';
    if (min <= 15) return '15m';
    if (min <= 30) return '30m';
    return '1h+';
  }

  function formatAnchorSub(a) {
    if (a.source === 'gcal') {
      return a.start ? `Google Cal · ${formatTime12(a.start)}${a.end ? ' – ' + formatTime12(a.end) : ''}` : 'Google Cal · All day';
    }
    const repLabel = a.repeat && a.repeat !== 'none' ? ` · 🔁 ${a.repeat}` : '';
    if (a.type === 'flex') return `Floating Flex · Anytime${repLabel}`;
    if (a.start && a.end) return `${formatTime12(a.start)} – ${formatTime12(a.end)}${repLabel}`;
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
      const diffDays = Math.round((dt - new Date(startISO + 'T00:00:00')) / 86400000);
      return diffDays >= 0 && diffDays % 14 === 0;
    }
    if (rep === 'monthly') {
      return isoDate >= startISO && d === parseInt(startISO.slice(8, 10), 10);
    }
    return false;
  }

  function getEventsForDate(isoDate) {
    const local = state.events.filter((ev) => eventOccursOnDate(ev, isoDate));
    const gcal = (state.gcalEvents || []).filter((g) => g.date === isoDate).map((g) => ({ ...g, type: 'hard', source: 'gcal' }));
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
      return {
        label: `In progress: ${activeNow.title}`,
        detail: `${Math.floor(left / 60) ? Math.floor(left / 60) + 'h ' : ''}${left % 60}m left`,
        freeMinutes: 0
      };
    }
    const next = hard.find((a) => a.startMin > nowMin);
    if (next) {
      const diff = next.startMin - nowMin;
      return {
        label: `Next: ${next.title} at ${formatTime12(next.start)}`,
        detail: `${Math.floor(diff / 60) ? Math.floor(diff / 60) + 'h ' : ''}${diff % 60}m open`,
        freeMinutes: diff
      };
    }
    return { label: 'All hard anchors clear', detail: 'Open evening window', freeMinutes: 180 };
  }

  // ================= BODY-DOUBLING SOUND & 5-MINUTE DRAINING TIMER =================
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
      Hub.toast('Tap again to enable audio');
    }
  }

  function startFiveMinTimer(task, seconds = 300) {
    tactileFeedback(false);
    clearInterval(timer.interval);
    timer = {
      active: true,
      taskTitle: task ? task.title : 'Just 5 Minutes',
      taskId: task ? task.id : null,
      remaining: seconds,
      total: seconds,
      finished: false,
      interval: null
    };
    timer.interval = setInterval(() => {
      timer.remaining -= 1;
      if (timer.remaining <= 0) {
        clearInterval(timer.interval);
        timer.remaining = 0;
        timer.finished = true;
        tactileFeedback(true);
        render();
        return;
      }
      const digits = document.getElementById('launchpad-timer-digits');
      const bar = document.getElementById('launchpad-drain-fill');
      if (digits) digits.textContent = formatTimer(timer.remaining);
      if (bar) bar.style.width = `${Math.round((timer.remaining / timer.total) * 100)}%`;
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
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  }

  // ================= DAILY 3 & ENERGY FILTERING =================
  function getVisibleTodayTasks() {
    const today = Hub.todayISO();
    let list = state.tasks.filter((t) => !t.done && t.area === 'today' && t.date === today);
    if (state.energyMode === 'survival') {
      list = list.filter((t) => t.nonNegotiable || t.energy === 'survival' || t.energy === 'low');
    }
    return list;
  }

  function getActiveTask() {
    const visible = getVisibleTodayTasks();
    let current = visible.find((t) => t.id === state.activeTaskId);
    if (!current && visible.length) {
      current = visible[0];
      state.activeTaskId = current.id;
      persist();
    }
    return current || null;
  }

  function completeTask(task) {
    if (!task) return;
    task.done = true;
    task.completedAt = new Date().toISOString();
    state.activeTaskId = null;
    if (focusOverlayTaskId === task.id) focusOverlayTaskId = null;
    addMomentumGem();
    tactileFeedback(true);
    Hub.toast('✨ Done! Tap the Momentum Jar anytime to undo');
    render();
  }

  function undoTask(taskId) {
    const task = state.tasks.find((x) => x.id === taskId);
    if (!task || !task.done) return;
    task.done = false;
    delete task.completedAt;
    if (task.area === 'today') {
      task.date = Hub.todayISO();
      state.activeTaskId = task.id;
    }
    removeMomentumGem();
    tactileFeedback(false);
    persist();
    Hub.toast(`↩️ Restored "${task.title}"`);
    render();
  }

  function openMomentumJarModal() {
    const today = Hub.todayISO();
    function buildBody() {
      const completedTasks = state.tasks
        .filter((t) => t.done)
        .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

      const doneAnchorIds = state.completedAnchors[today] || [];
      const completedAnchorsToday = getEventsForDate(today).filter((a) => doneAnchorIds.includes(a.id));

      return `
        <div class="row-between" style="margin-bottom:14px;">
          <span class="pill pill-lavender">✨ ${state.momentumJar.count || 0} total wins in your jar</span>
          <span class="subtitle">Tap Undo to restore accidental clicks</span>
        </div>

        <h4 style="margin:0 0 8px;">Completed Tasks (${completedTasks.length})</h4>
        ${completedTasks.length ? completedTasks.map((t) => {
          const when = t.completedAt
            ? new Date(t.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
            : (t.date || 'Completed');
          return `
            <div class="row-between" style="padding:9px 0;border-bottom:1px solid var(--border-subtle);gap:8px;">
              <div style="min-width:0;flex:1;">
                <div style="font-weight:600;">${Hub.escapeHtml(t.title)}</div>
                <div class="subtitle">${Hub.escapeHtml(when)} · ${formatEffortChip(t.duration || 15)}</div>
              </div>
              <div class="row" style="gap:6px;flex-shrink:0;">
                <button class="btn btn-sm" data-jar-undo-tk="${t.id}" type="button">↩️ Undo</button>
                <button class="icon-btn" data-jar-del-tk="${t.id}" type="button" title="Delete permanently">✕</button>
              </div>
            </div>
          `;
        }).join('') : '<p class="subtitle" style="margin-bottom:14px;">No completed tasks logged yet.</p>'}

        ${completedAnchorsToday.length ? `
          <h4 style="margin:16px 0 8px;">Completed Today's Anchors (${completedAnchorsToday.length})</h4>
          ${completedAnchorsToday.map((a) => `
            <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--border-subtle);gap:8px;">
              <div>
                <div style="font-weight:600;">${Hub.escapeHtml(a.title)}</div>
                <div class="subtitle">${formatAnchorSub(a)}</div>
              </div>
              <button class="btn btn-ghost btn-sm" data-jar-undo-an="${a.id}" type="button">↩️ Undo</button>
            </div>
          `).join('')}
        ` : ''}
      `;
    }

    function wire(body) {
      body.querySelectorAll('[data-jar-undo-tk]').forEach((b) => {
        b.addEventListener('click', () => {
          undoTask(b.dataset.jarUndoTk);
          body.innerHTML = buildBody();
          wire(body);
        });
      });
      body.querySelectorAll('[data-jar-del-tk]').forEach((b) => {
        b.addEventListener('click', () => {
          state.tasks = state.tasks.filter((x) => x.id !== b.dataset.jarDelTk);
          persist();
          render();
          body.innerHTML = buildBody();
          wire(body);
        });
      });
      body.querySelectorAll('[data-jar-undo-an]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = b.dataset.jarUndoAn;
          state.completedAnchors[today] = (state.completedAnchors[today] || []).filter((x) => x !== id);
          removeMomentumGem();
          tactileFeedback(false);
          persist();
          Hub.toast('↩️ Anchor unchecked');
          render();
          body.innerHTML = buildBody();
          wire(body);
        });
      });
    }

    Hub.openModal('✨ Momentum Jar — Completed Wins', buildBody(), wire);
  }

  function spinRoulette() {
    tactileFeedback(false);
    let pool = getVisibleTodayTasks();
    if (state.rouletteFilter === 'low') {
      const f = pool.filter((t) => t.energy === 'survival' || t.energy === 'low');
      if (f.length) pool = f;
    } else if (state.rouletteFilter === 'quick') {
      const f = pool.filter((t) => (t.duration || 15) <= 10);
      if (f.length) pool = f;
    }
    if (!pool.length) return Hub.toast('No matching tasks in Today—promote one from Backlog!');
    const others = pool.length > 1 ? pool.filter((t) => t.id !== state.activeTaskId) : pool;
    const pick = others[Math.floor(Math.random() * others.length)];
    state.activeTaskId = pick.id;
    persist();
    Hub.toast(`🎲 Next Up: ${pick.title}`);
    render();
  }

  // ================= MODALS (TASK, EVENT, DAY DETAIL) =================
  function openTaskModal(existing, defaultDate) {
    const today = defaultDate || Hub.todayISO();
    const t = existing || {
      id: '', title: '', first30: '', energy: 'normal', nonNegotiable: false,
      duration: 15, area: 'today', date: today, done: false, rolloverCount: 0, microSteps: []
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
          <label class="field-label">Energy</label>
          <select id="tk-energy">
            <option value="survival" ${(t.energy === 'survival' || t.energy === 'low') ? 'selected' : ''}>Low / Survival</option>
            <option value="normal" ${(t.energy === 'normal' || t.energy === 'medium') ? 'selected' : ''}>Normal</option>
            <option value="full" ${(t.energy === 'full' || t.energy === 'high') ? 'selected' : ''}>Full Battery</option>
          </select>
        </div>
        <div class="form-group">
          <label class="field-label">Effort Chip</label>
          <select id="tk-dur">
            <option value="5" ${t.duration <= 5 ? 'selected' : ''}>5m</option>
            <option value="15" ${t.duration > 5 && t.duration <= 15 ? 'selected' : ''}>15m</option>
            <option value="30" ${t.duration > 15 && t.duration <= 30 ? 'selected' : ''}>30m</option>
            <option value="60" ${t.duration > 30 ? 'selected' : ''}>1h+</option>
          </select>
        </div>
        <div class="form-group">
          <label class="field-label">Date</label>
          <input id="tk-date" type="date" value="${t.date || today}" />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="field-label">List</label>
          <select id="tk-area">
            <option value="today" ${t.area === 'today' ? 'selected' : ''}>Daily 3 (Today)</option>
            <option value="backlog" ${t.area !== 'today' ? 'selected' : ''}>Backlog</option>
          </select>
        </div>
        <div class="form-group" style="display:flex;align-items:flex-end;padding-bottom:8px;">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.86rem;">
            <input type="checkbox" id="tk-nonneg" style="width:17px;height:17px;" ${t.nonNegotiable ? 'checked' : ''} />
            <span>Non-negotiable (shows in Survival Mode)</span>
          </label>
        </div>
      </div>
      <div class="row-between" style="margin-top:14px;">
        ${existing ? '<button class="btn btn-danger btn-sm" id="tk-del">Delete</button>' : '<span></span>'}
        <button class="btn" id="tk-save">${existing ? 'Save Changes' : 'Add Task'}</button>
      </div>
    `, (body) => {
      body.querySelector('#tk-save').addEventListener('click', () => {
        const title = body.querySelector('#tk-title').value.trim();
        if (!title) return Hub.toast('Title is required');
        let area = body.querySelector('#tk-area').value;
        const openTodayCount = state.tasks.filter((x) => !x.done && x.area === 'today' && x.date === today && x.id !== (existing?.id || '')).length;
        if (area === 'today' && openTodayCount >= 3) {
          area = 'backlog';
          Hub.toast('Daily 3 is full—saved to Backlog so you stay focused');
        }
        const updated = {
          id: existing ? existing.id : 't-' + Date.now(),
          title,
          first30: body.querySelector('#tk-first30').value.trim() || `Take the first 30-second step on "${title}"`,
          energy: body.querySelector('#tk-energy').value,
          nonNegotiable: body.querySelector('#tk-nonneg').checked,
          duration: parseInt(body.querySelector('#tk-dur').value, 10) || 15,
          date: body.querySelector('#tk-date').value || today,
          area,
          done: existing ? existing.done : false,
          rolloverCount: existing ? (existing.rolloverCount || 0) : 0,
          microSteps: existing ? (existing.microSteps || []) : []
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
        <div class="form-group"><label class="field-label">Start Time</label><input id="ev-start" type="time" value="${ev.start || '09:00'}" /></div>
        <div class="form-group"><label class="field-label">End Time</label><input id="ev-end" type="time" value="${ev.end || '10:00'}" /></div>
      </div>
      <div class="grid-2">
        <div class="form-group"><label class="field-label">Start Date</label><input id="ev-date" type="date" value="${ev.startDate || baseDate}" /></div>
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
            <label class="day-pill-check"><input type="checkbox" value="${i}" ${(ev.repeatDays || []).includes(i) ? 'checked' : ''} /><span>${d}</span></label>
          `).join('')}
        </div>
      </div>
      <div class="row-between" style="margin-top:14px;">
        ${existing ? '<button class="btn btn-danger btn-sm" id="ev-del">Delete Series</button>' : '<span></span>'}
        <button class="btn" id="ev-save">${existing ? 'Save Changes' : 'Save Event'}</button>
      </div>
    `, (body) => {
      const typeSel = body.querySelector('#ev-type'), startInp = body.querySelector('#ev-start'),
            endInp = body.querySelector('#ev-end'), repSel = body.querySelector('#ev-repeat'),
            daysWrap = body.querySelector('#ev-days-wrap');
      const syncUI = () => {
        const isFlex = typeSel.value === 'flex';
        startInp.disabled = isFlex; endInp.disabled = isFlex;
        daysWrap.style.display = repSel.value === 'weekly' ? 'block' : 'none';
      };
      typeSel.addEventListener('change', syncUI);
      repSel.addEventListener('change', syncUI);
      syncUI();

      body.querySelector('#ev-save').addEventListener('click', () => {
        const title = body.querySelector('#ev-title').value.trim();
        if (!title) return Hub.toast('Title is required');
        const type = typeSel.value, repeat = repSel.value;
        const repeatDays = Array.from(body.querySelectorAll('#ev-days-wrap input:checked')).map((c) => Number(c.value));
        const updated = {
          id: existing ? existing.id : 'ev-' + Date.now(),
          title, type,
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
          <div><strong>${Hub.escapeHtml(a.title)}</strong><div class="subtitle">${formatAnchorSub(a)}</div></div>
          ${a.source === 'gcal' ? '<span class="pill">Google</span>' : `
            <div class="row" style="gap:5px;">
              <button class="icon-btn" data-cd-edit-ev="${a.id}">✏️</button>
              <button class="icon-btn" data-cd-skip-ev="${a.id}">✕</button>
            </div>
          `}
        </div>
      `).join('') : '<p class="subtitle">No events on this day.</p>'}
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle);">
        <div class="row-between" style="margin-bottom:8px;">
          <h4 style="margin:0;">Tasks</h4>
          <button class="btn btn-ghost btn-sm" id="cd-new-tk">+ Add Task</button>
        </div>
        ${dayTasks.length ? dayTasks.map((t) => `
          <div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--border-subtle);">
            <span style="${t.done ? 'text-decoration:line-through;opacity:0.6;' : ''}">${Hub.escapeHtml(t.title)}</span>
            <button class="icon-btn" data-cd-edit-tk="${t.id}">✏️</button>
          </div>
        `).join('') : '<p class="subtitle">No tasks for this date.</p>'}
      </div>
    `, (body) => {
      body.querySelector('#cd-new-ev').addEventListener('click', () => openEventModal(null, isoDate));
      body.querySelector('#cd-new-tk').addEventListener('click', () => openTaskModal(null, isoDate));
      body.querySelectorAll('[data-cd-edit-ev]').forEach((b) => b.addEventListener('click', () => {
        const ev = state.events.find((x) => x.id === b.dataset.cdEditEv);
        if (ev) openEventModal(ev, isoDate);
      }));
      body.querySelectorAll('[data-cd-skip-ev]').forEach((b) => b.addEventListener('click', () => {
        const ev = state.events.find((x) => x.id === b.dataset.cdSkipEv);
        if (ev) {
          ev.skippedDates = ev.skippedDates || [];
          if (!ev.skippedDates.includes(isoDate)) ev.skippedDates.push(isoDate);
          persist(); Hub.closeModal(); render();
        }
      }));
      body.querySelectorAll('[data-cd-edit-tk]').forEach((b) => b.addEventListener('click', () => {
        const tk = state.tasks.find((x) => x.id === b.dataset.cdEditTk);
        if (tk) openTaskModal(tk, isoDate);
      }));
    });
  }

  // ================= SUB-VIEWS: ROUTINES, TRACKERS, CALENDAR =================
  function openRoutineModal(existing) {
    const draft = existing
      ? { id: existing.id, name: existing.name, steps: existing.steps.map((s) => ({ ...s })) }
      : { id: '', name: '', steps: [{ text: '', mins: 2 }] };

    function buildBody() {
      return `
        <div class="form-group">
          <label class="field-label">Playlist Name *</label>
          <input id="rt-name" value="${Hub.escapeHtml(draft.name)}" placeholder="e.g., 🌅 Morning Launch" />
        </div>
        <div class="form-group">
          <div class="row-between" style="margin-bottom:6px;">
            <label class="field-label" style="margin:0;">Steps (auto-advances one at a time)</label>
            <button class="btn btn-ghost btn-sm" id="rt-add-step" type="button">+ Add Step</button>
          </div>
          <div id="rt-steps-list">
            ${draft.steps.map((s, idx) => `
              <div class="row" style="flex-wrap:nowrap;margin-bottom:8px;gap:6px;">
                <input data-step-text="${idx}" value="${Hub.escapeHtml(s.text)}" placeholder="Step ${idx + 1}..." style="flex:1;min-width:0;" />
                <input data-step-mins="${idx}" type="number" min="1" max="120" value="${s.mins || 2}" title="Minutes" style="width:64px;flex-shrink:0;text-align:center;" />
                <button class="icon-btn" data-step-up="${idx}" type="button" title="Move up" ${idx === 0 ? 'disabled' : ''}>↑</button>
                <button class="icon-btn" data-step-del="${idx}" type="button" title="Remove">✕</button>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="row-between" style="margin-top:14px;">
          ${existing ? '<button class="btn btn-danger btn-sm" id="rt-delete" type="button">Delete Playlist</button>' : '<span></span>'}
          <button class="btn" id="rt-save" type="button">${existing ? 'Save Playlist' : 'Create Playlist'}</button>
        </div>
      `;
    }

    function syncDraftFromInputs(body) {
      draft.name = body.querySelector('#rt-name').value;
      draft.steps.forEach((s, idx) => {
        const tEl = body.querySelector(`[data-step-text="${idx}"]`);
        const mEl = body.querySelector(`[data-step-mins="${idx}"]`);
        if (tEl) s.text = tEl.value;
        if (mEl) s.mins = Math.max(1, parseInt(mEl.value, 10) || 2);
      });
    }

    function wire(body) {
      body.querySelector('#rt-add-step').addEventListener('click', () => {
        syncDraftFromInputs(body);
        draft.steps.push({ text: '', mins: 2 });
        body.innerHTML = buildBody();
        wire(body);
      });
      body.querySelectorAll('[data-step-up]').forEach((b) => b.addEventListener('click', () => {
        syncDraftFromInputs(body);
        const i = Number(b.dataset.stepUp);
        if (i > 0) {
          [draft.steps[i - 1], draft.steps[i]] = [draft.steps[i], draft.steps[i - 1]];
          body.innerHTML = buildBody();
          wire(body);
        }
      }));
      body.querySelectorAll('[data-step-del]').forEach((b) => b.addEventListener('click', () => {
        syncDraftFromInputs(body);
        draft.steps.splice(Number(b.dataset.stepDel), 1);
        if (!draft.steps.length) draft.steps.push({ text: '', mins: 2 });
        body.innerHTML = buildBody();
        wire(body);
      }));
      body.querySelector('#rt-delete')?.addEventListener('click', () => {
        state.routines = state.routines.filter((x) => x.id !== existing.id);
        persist();
        Hub.closeModal();
        Hub.toast('Playlist deleted');
        render();
      });
      body.querySelector('#rt-save').addEventListener('click', () => {
        syncDraftFromInputs(body);
        const name = draft.name.trim();
        const cleanSteps = draft.steps.map((s) => ({ text: s.text.trim(), mins: s.mins || 2 })).filter((s) => s.text);
        if (!name) return Hub.toast('Playlist name is required');
        if (!cleanSteps.length) return Hub.toast('Add at least one step');

        if (existing) {
          const target = state.routines.find((x) => x.id === existing.id);
          if (target) { target.name = name; target.steps = cleanSteps; }
        } else {
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('pl-' + Date.now());
          const uniqueId = state.routines.some((x) => x.id === slug) ? `${slug}-${Date.now().toString().slice(-3)}` : slug;
          state.routines.push({ id: uniqueId, name, steps: cleanSteps });
        }
        persist();
        Hub.closeModal();
        Hub.toast(existing ? 'Playlist updated ✨' : 'Playlist created! NFC link ready in Settings');
        render();
      });
    }

    Hub.openModal(existing ? '✏️ Edit Playlist' : '➕ New Guided Playlist', buildBody(), wire);
  }

  function renderRoutinesView() {
    if (activePlaylist) {
      const r = state.routines.find((x) => x.id === activePlaylist.routineId);
      if (r && activePlaylist.stepIndex < r.steps.length) {
        const step = r.steps[activePlaylist.stepIndex];
        const pct = Math.round((activePlaylist.stepIndex / r.steps.length) * 100);
        return `
          <div class="playlist-runner">
            <div class="row-between" style="margin-bottom:10px;">
              <span class="pill pill-lavender">${Hub.escapeHtml(r.name)}</span>
              <span class="pill">Step ${activePlaylist.stepIndex + 1} of ${r.steps.length}</span>
            </div>
            <div class="progress-track" style="margin-bottom:20px;"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div style="font-size:1.45rem;font-weight:700;margin-bottom:8px;">${Hub.escapeHtml(step.text)}</div>
            <p class="subtitle" style="margin-bottom:20px;">Estimated: ~${step.mins} min</p>
            <button class="hero-cta-primary" id="pl-next-step">✓ Done — Next Step</button>
            <div style="margin-top:14px;">
              <button class="btn btn-ghost btn-sm" id="pl-exit">Exit Playlist</button>
            </div>
          </div>
        `;
      }
    }

    return `
      <div class="row-between" style="margin-bottom:14px;">
        <div>
          <h3 class="card-title">🎧 Guided Routine Playlists</h3>
          <p class="subtitle">One step at a time with auto-advance. Every playlist automatically gets an NFC link in Settings.</p>
        </div>
        <button class="btn btn-sm" id="add-routine-btn">+ New Playlist</button>
      </div>
      <div class="grid-3">
        ${state.routines.map((r) => `
          <div class="card" style="margin-bottom:0;">
            <div class="row-between" style="margin-bottom:6px;">
              <h3 class="card-title">${Hub.escapeHtml(r.name)}</h3>
              <button class="icon-btn" data-edit-routine="${r.id}" title="Edit playlist">✏️</button>
            </div>
            <p class="subtitle" style="margin-bottom:12px;">${r.steps.length} guided steps · ~${r.steps.reduce((s, x) => s + (x.mins || 2), 0)} min</p>
            <button class="btn btn-sm" data-start-routine="${r.id}">▶ Start Playlist</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderTrackersView() {
    const today = Hub.todayISO();
    const daysSince = (iso) => {
      if (!iso) return 'Never';
      const diff = Math.max(0, Math.round((new Date(today + 'T00:00:00') - new Date(iso + 'T00:00:00')) / 86400000));
      if (diff === 0) return 'Done today ✨';
      if (diff === 1) return '1 day ago';
      return `${diff} days ago`;
    };
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">🔄 "Since Last Done" Trackers</h3>
            <p class="subtitle">No broken streaks—just see how long it's been and tap when done.</p>
          </div>
          <button class="btn btn-sm" id="add-tracker-btn">+ Add Tracker</button>
        </div>
        ${state.trackers.map((tr) => `
          <div class="tracker-row">
            <div>
              <strong>${Hub.escapeHtml(tr.name)}</strong>
              <div class="subtitle">${daysSince(tr.lastDone)}</div>
            </div>
            <div class="row" style="gap:6px;">
              <button class="btn btn-sm" data-reset-tracker="${tr.id}">Did it today</button>
              <button class="icon-btn" data-del-tracker="${tr.id}" title="Delete">✕</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderMonthlyCalendar() {
    const y = state.calYear, m = state.calMonth;
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const monthLabel = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const today = Hub.todayISO();
    const hevyDates = new Set((Hub.load(Hub.KEYS.hevy, { workouts: [] }).workouts || []).map((w) => (w.start_time || '').slice(0, 10)));

    let cells = '';
    for (let i = 0; i < firstDay; i++) cells += '<div></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayEvents = getEventsForDate(iso);
      const dayTasks = state.tasks.filter((t) => t.date === iso && !t.done);
      cells += `
        <div class="planner-cal-day ${iso === today ? 'today' : ''}" data-pcal-date="${iso}">
          <div class="planner-cal-num"><span>${d}</span>${hevyDates.has(iso) ? '<span>🌿</span>' : ''}</div>
          ${dayEvents.slice(0, 2).map((a) => `<div class="cal-chip ${a.source === 'gcal' ? 'cal-chip-gcal' : a.type === 'flex' ? 'cal-chip-flex' : 'cal-chip-hard'}">${Hub.escapeHtml(a.title)}</div>`).join('')}
          ${dayTasks.slice(0, 1).map((t) => `<div class="cal-chip cal-chip-task">• ${Hub.escapeHtml(t.title)}</div>`).join('')}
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
        <div class="planner-cal-grid">
          ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => `<div class="hevy-cal-head">${d}</div>`).join('')}
          ${cells}
        </div>
      </div>
    `;
  }

  // ================= MAIN RENDER =================
  function render() {
    processRollovers();
    const el = document.getElementById('tab-planner');
    if (!el) return;

    const today = Hub.todayISO();
    const todayEvents = getEventsForDate(today);
    const doneAnchorIds = state.completedAnchors[today] || [];
    const signals = Hub.getCrossAppSignals();
    const countdown = getCountdownInfo(todayEvents);

    if (signals.workedOutToday) {
      todayEvents.forEach((a) => {
        if (a.type === 'flex' && /gym|planet fitness|workout/i.test(a.title) && !doneAnchorIds.includes(a.id)) {
          doneAnchorIds.push(a.id);
          state.completedAnchors[today] = doneAnchorIds;
          persist();
        }
      });
    }

    // Realistic Capacity Bar: Hard Anchors + Today's Tasks vs 16 waking hours (960 min)
    const visibleToday = getVisibleTodayTasks();
    const backlogTasks = state.tasks.filter((t) => !t.done && t.area !== 'today');
    const staleTasks = visibleToday.filter((t) => (t.rolloverCount || 0) >= 4);

    const hardMin = todayEvents.filter((a) => a.type === 'hard').reduce((s, a) => s + getAnchorDurationMin(a), 0);
    const taskMin = visibleToday.reduce((s, t) => s + (t.duration || 15), 0);
    const openMin = Math.max(60, 960 - hardMin);
    const taskLoadRatio = taskMin / openMin;
    const hardPct = Math.min(85, Math.round((hardMin / 960) * 100));
    const taskPct = Math.min(100 - hardPct, Math.round((taskMin / 960) * 100));
    const capClass = taskLoadRatio > 0.9 ? 'cap-seg-over' : taskLoadRatio > 0.65 ? 'cap-seg-warn' : '';

    const activeTask = getActiveTask();
    const focusTask = focusOverlayTaskId ? state.tasks.find((t) => t.id === focusOverlayTaskId) : null;

    el.innerHTML = `
      ${focusTask ? `
        <!-- Full-Screen Single-Task Focus Overlay -->
        <div class="focus-overlay">
          <div class="focus-overlay-inner">
            <div class="row-between" style="margin-bottom:20px;">
              <span class="pill pill-lavender">🎯 Single-Task Focus</span>
              <button class="btn btn-ghost btn-sm" id="exit-focus-overlay">✕ Exit</button>
            </div>
            <h2 style="margin:0 0 12px;font-size:1.55rem;">${Hub.escapeHtml(focusTask.title)}</h2>
            <div class="first-30-box">
              <div class="first-30-label">First 30 Seconds</div>
              <div class="first-30-text">${Hub.escapeHtml(focusTask.first30 || 'Take one tiny step')}</div>
            </div>
            ${timer.active ? `
              <div class="timer-digits" id="launchpad-timer-digits">${formatTimer(timer.remaining)}</div>
              <div class="drain-track"><div class="drain-fill" id="launchpad-drain-fill" style="width:${Math.round((timer.remaining / timer.total) * 100)}%"></div></div>
              ${timer.finished ? `
                <div class="row" style="justify-content:center;margin-bottom:12px;">
                  <button class="btn" id="timer-keep-going">Keep Going (+5m)</button>
                  <button class="btn btn-ghost" id="timer-good-enough">Good Enough ✓</button>
                </div>
              ` : `<button class="btn btn-ghost btn-sm" id="timer-stop" style="margin-bottom:12px;">Pause Timer</button>`}
            ` : `<button class="btn btn-lavender" id="focus-start-5m">▶ Just 5 Minutes</button>`}
            <button class="focus-done-big" id="focus-mark-done">✓ Done!</button>
          </div>
        </div>
      ` : ''}

      <div class="page-header">
        <div>
          <h1>Launchpad</h1>
          <p class="subtitle">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        <div class="energy-group" role="group" aria-label="Energy Mode">
          ${[
            { key: 'full', label: '🔥 Full' },
            { key: 'normal', label: '⚡ Normal' },
            { key: 'survival', label: '🪫 Survival' }
          ].map((m) => `<button class="energy-btn ${state.energyMode === m.key ? 'active' : ''}" data-energy="${m.key}">${m.label}</button>`).join('')}
        </div>
      </div>

      <!-- Realistic Capacity Bar -->
      <div class="capacity-wrap">
        <div class="row-between">
          <div>
            <strong>⏱️ ${Hub.escapeHtml(countdown.label)}</strong>
            <span class="subtitle" style="margin-left:6px;">${Hub.escapeHtml(countdown.detail)}</span>
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill ${taskLoadRatio > 0.9 ? 'pill-gold' : 'pill-green'}">Today: ${taskMin}m planned</span>
            <span class="pill pill-lavender">🏋️ ${signals.workedOutToday ? 'Done ✓' : signals.nextWorkout}</span>
          </div>
        </div>
        <div class="capacity-bar" title="Purple: Hard Anchors · Green/Amber/Coral: Today's Tasks">
          <div class="cap-seg-hard" style="width:${hardPct}%"></div>
          <div class="cap-seg-tasks ${capClass}" style="width:${taskPct}%"></div>
        </div>
        ${taskLoadRatio > 0.85 ? '<div class="subtitle" style="color:#f6d8b8;margin-top:5px;">Gentle heads-up: Today’s list is packed tight—consider moving one item to Backlog.</div>' : ''}
      </div>

      <!-- Sub-Tabs -->
      <div class="sub-tabs">
        <button class="sub-tab ${state.subTab === 'hero' ? 'active' : ''}" data-pl-tab="hero">🚀 Next Up</button>
        <button class="sub-tab ${state.subTab === 'routines' ? 'active' : ''}" data-pl-tab="routines">🎧 Playlists</button>
        <button class="sub-tab ${state.subTab === 'trackers' ? 'active' : ''}" data-pl-tab="trackers">🔄 Since Last Done</button>
        <button class="sub-tab ${state.subTab === 'calendar' ? 'active' : ''}" data-pl-tab="calendar">📅 Calendar</button>
      </div>

      ${timer.active && !focusTask ? `
        <div class="timer-banner">
          <div class="subtitle">${timer.finished ? '5 Minutes Up! Zero pressure—how do you feel?' : 'Just 5 Minutes — ' + Hub.escapeHtml(timer.taskTitle)}</div>
          <div class="timer-digits" id="launchpad-timer-digits">${formatTimer(timer.remaining)}</div>
          <div class="drain-track"><div class="drain-fill" id="launchpad-drain-fill" style="width:${Math.round((timer.remaining / timer.total) * 100)}%"></div></div>
          <div class="row" style="justify-content:center;">
            ${timer.finished
              ? `<button class="btn" id="timer-keep-going">Keep Going (+5m)</button>
                 <button class="btn btn-ghost" id="timer-good-enough">Good Enough ✓</button>`
              : `<button class="btn btn-ghost btn-sm" id="timer-stop">Stop Timer</button>`
            }
          </div>
        </div>
      ` : ''}

      ${state.subTab === 'hero' ? `
        <!-- Compact Brain Dump Capture Bar -->
        <div class="capture-bar-card">
          <form id="brain-dump-form" class="capture-form">
            <input id="dump-input" class="capture-input" placeholder="Brain dump a task..." />
            <select id="dump-effort" class="capture-select" aria-label="Effort">
              <option value="5">5m</option>
              <option value="15" selected>15m</option>
              <option value="30">30m</option>
              <option value="60">1h+</option>
            </select>
            <button class="btn capture-btn" type="submit">Add</button>
          </form>
        </div>

        <!-- Stale Task Check-In (4+ rollovers) -->
        ${staleTasks.length ? `
          <div class="stale-banner">
            <div style="font-weight:700;margin-bottom:6px;">💛 Stale Task Check-In: "${Hub.escapeHtml(staleTasks[0].title)}" rolled over ${staleTasks[0].rolloverCount} days</div>
            <div class="row" style="gap:8px;">
              <button class="btn btn-sm" data-stale-now="${staleTasks[0].id}">▶ Do 5m Now</button>
              <button class="btn btn-lavender btn-sm" data-stale-shrink="${staleTasks[0].id}">🪄 Shrink It</button>
              <button class="btn btn-ghost btn-sm" data-stale-drop="${staleTasks[0].id}">Let It Go</button>
            </div>
          </div>
        ` : ''}

        <!-- Focus Next-Up Card + Today's Anchors on Same Page -->
        <div class="launchpad-split">
          <div>
            <!-- Single-Card "Next Up" View -->
            <div class="hero-focus-card">
              ${activeTask ? `
                <div class="hero-task-meta">
                  <span class="pill pill-lavender">Daily 3 (${visibleToday.length}/3)</span>
                  <span class="effort-chip">${formatEffortChip(activeTask.duration || 15)}</span>
                  ${activeTask.nonNegotiable ? '<span class="pill pill-gold">Must-Do</span>' : ''}
                  <button class="icon-btn" id="hero-edit-btn" title="Edit" style="width:28px;height:28px;font-size:0.78rem;">✏️</button>
                </div>
                <div class="hero-task-title">${Hub.escapeHtml(activeTask.title)}</div>
                <div class="first-30-box">
                  <div class="first-30-label">First 30 Seconds</div>
                  <div class="first-30-text" id="edit-first30-trigger">${Hub.escapeHtml(activeTask.first30 || 'Open it and take one tiny step')}</div>
                </div>
                ${(activeTask.microSteps && activeTask.microSteps.length) ? `
                  <div style="text-align:left;max-width:460px;margin:0 auto 16px;">
                    ${activeTask.microSteps.map((s, idx) => `
                      <label class="row" style="padding:5px 0;cursor:pointer;font-size:0.88rem;">
                        <input type="checkbox" style="width:16px;height:16px;" data-hero-step="${idx}" ${s.done ? 'checked' : ''} />
                        <span style="${s.done ? 'text-decoration:line-through;opacity:0.55;' : ''}">${Hub.escapeHtml(s.text)}</span>
                      </label>
                    `).join('')}
                  </div>
                ` : ''}
                <div class="row" style="justify-content:center;gap:10px;">
                  <button class="hero-cta-primary" id="hero-start-5m">▶ Just 5 Minutes</button>
                  <button class="btn btn-ghost" id="hero-focus-mode" title="Hide everything else">🎯 Focus</button>
                </div>
                <div class="hero-secondary-actions">
                  <button class="btn btn-lavender btn-sm" id="hero-breakdown-btn">🪄 Break It Down</button>
                  <button class="btn btn-ghost btn-sm" id="roulette-btn">🎲 Pick For Me</button>
                  <button class="btn btn-ghost btn-sm" id="hero-done-btn">✓ Done</button>
                </div>
              ` : `
                <div class="hero-task-title">${state.energyMode === 'survival' ? 'Survival Mode clear 🌿' : 'Clear runway ✨'}</div>
                <p class="subtitle" style="margin-bottom:14px;">No active task on deck. Rest guilt-free or pull one from Backlog.</p>
                <button class="hero-cta-primary" id="hero-add-btn">➕ Add Task</button>
              `}
            </div>

            <!-- Momentum Progress Jar (Clickable to View & Undo Completed Tasks) -->
            <div class="jar-card">
              <div class="jar-clickable" id="open-jar-modal" role="button" tabindex="0" title="Tap to view & undo completed tasks">
                <div class="jar-vessel">
                  ${(state.momentumJar.gems || []).map((c) => `<span class="jar-gem" style="background:${c};color:${c};"></span>`).join('')}
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:700;">✨ Momentum Jar: ${state.momentumJar.count || 0} wins</div>
                  <div class="subtitle">Tap jar to view & undo completed tasks</div>
                </div>
              </div>
              <button class="btn btn-ghost btn-sm" id="toggle-full-list">
                ${state.showFullList ? 'Hide List ▲' : `See Full List (${visibleToday.length + backlogTasks.length}) ▼`}
              </button>
            </div>

            <!-- Collapsible Full List (Daily 3 + Backlog) -->
            ${state.showFullList ? `
              <div class="card">
                <div class="card-header">
                  <h3 class="card-title">Daily 3 (${visibleToday.length}/3)</h3>
                  <div class="row" style="gap:6px;">
                    <select id="roulette-filter-sel" style="width:110px;padding:4px 8px;font-size:0.8rem;">
                      <option value="all" ${state.rouletteFilter === 'all' ? 'selected' : ''}>🎲 Any</option>
                      <option value="low" ${state.rouletteFilter === 'low' ? 'selected' : ''}>🪫 Low Effort</option>
                      <option value="quick" ${state.rouletteFilter === 'quick' ? 'selected' : ''}>⚡ < 10m</option>
                    </select>
                    <button class="btn btn-sm" id="list-new-tk">+ Task</button>
                  </div>
                </div>
                ${visibleToday.map((t) => `
                  <div class="task-item">
                    <div class="row-between">
                      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;">
                        <input type="checkbox" style="width:18px;height:18px;" data-done-tk="${t.id}" />
                        <span style="font-weight:600;">${Hub.escapeHtml(t.title)}</span>
                        <span class="effort-chip">${formatEffortChip(t.duration || 15)}</span>
                      </label>
                      <div class="row" style="gap:4px;">
                        <button class="btn btn-ghost btn-sm" data-play5-tk="${t.id}" title="Just 5 Minutes">▶ 5m</button>
                        <button class="btn btn-ghost btn-sm" data-break-tk="${t.id}" title="Break It Down">🪄</button>
                        <button class="icon-btn" data-edit-tk="${t.id}">✏️</button>
                      </div>
                    </div>
                  </div>
                `).join('') || '<p class="subtitle">Daily 3 is clear!</p>'}

                <h4 style="margin:14px 0 8px;color:var(--text-muted);">Backlog (${backlogTasks.length})</h4>
                ${backlogTasks.map((t) => `
                  <div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--border-subtle);">
                    <div><span>${Hub.escapeHtml(t.title)}</span> <span class="effort-chip">${formatEffortChip(t.duration || 15)}</span></div>
                    <div class="row" style="gap:5px;">
                      <button class="btn btn-sm" data-promote-tk="${t.id}">→ Today</button>
                      <button class="icon-btn" data-edit-tk="${t.id}">✏️</button>
                    </div>
                  </div>
                `).join('') || '<p class="subtitle">Backlog empty.</p>'}
              </div>
            ` : ''}
          </div>

          <!-- Right / Below on S24+: Today's Anchors -->
          <div>
            <div class="card">
              <div class="card-header">
                <h3 class="card-title">⚓ Today's Anchors</h3>
                <div class="row" style="gap:6px;">
                  <button class="btn btn-ghost btn-sm" id="add-event-btn">+ Event</button>
                  <button class="btn btn-ghost btn-sm" id="sound-toggle-btn" title="Brown noise">${soundOn ? '🔊' : '🔈'}</button>
                </div>
              </div>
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
                        <button class="icon-btn" data-edit-anchor="${a.id}">✏️</button>
                        <button class="icon-btn" data-skip-anchor="${a.id}">✕</button>
                      </div>
                    `}
                  </div>
                `;
              }).join('') : '<p class="subtitle">No anchors scheduled today.</p>'}
            </div>
          </div>
        </div>
      ` : ''}

      ${state.subTab === 'routines' ? renderRoutinesView() : ''}
      ${state.subTab === 'trackers' ? renderTrackersView() : ''}
      ${state.subTab === 'calendar' ? renderMonthlyCalendar() : ''}
    `;

    // Wire Focus Overlay
    if (focusTask) {
      el.querySelector('#exit-focus-overlay').addEventListener('click', () => { focusOverlayTaskId = null; render(); });
      el.querySelector('#focus-start-5m')?.addEventListener('click', () => startFiveMinTimer(focusTask, 300));
      el.querySelector('#focus-mark-done').addEventListener('click', () => completeTask(focusTask));
    }

    // Shared listeners
    el.querySelectorAll('[data-energy]').forEach((btn) => btn.addEventListener('click', () => {
      state.energyMode = btn.dataset.energy;
      tactileFeedback(false);
      persist();
      render();
    }));

    el.querySelectorAll('[data-pl-tab]').forEach((btn) => btn.addEventListener('click', () => {
      state.subTab = btn.dataset.plTab;
      persist();
      render();
    }));

    if (timer.active) {
      el.querySelector('#timer-stop')?.addEventListener('click', stopTimer);
      el.querySelector('#timer-keep-going')?.addEventListener('click', () => startFiveMinTimer(activeTask, 300));
      el.querySelector('#timer-good-enough')?.addEventListener('click', () => {
        stopTimer();
        addMomentumGem();
        tactileFeedback(true);
        Hub.toast('Good enough is a win! Added a gem ✨');
        render();
      });
    }

    if (state.subTab === 'hero') {
      el.querySelector('#brain-dump-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const title = el.querySelector('#dump-input').value.trim();
        if (!title) return;
        const dur = parseInt(el.querySelector('#dump-effort').value, 10) || 15;
        const openTodayCount = state.tasks.filter((x) => !x.done && x.area === 'today' && x.date === today).length;
        const area = openTodayCount < 3 ? 'today' : 'backlog';
        const newTask = {
          id: 't-' + Date.now(), title,
          first30: `Take the very first 30-second step on "${title}"`,
          energy: dur <= 5 ? 'survival' : 'normal', nonNegotiable: false,
          duration: dur, area, date: today, done: false, rolloverCount: 0, microSteps: []
        };
        state.tasks.unshift(newTask);
        if (area === 'today' && !activeTask) state.activeTaskId = newTask.id;
        tactileFeedback(false);
        persist();
        Hub.toast(area === 'today' ? 'Added to Daily 3 ✨' : 'Daily 3 full — saved to Backlog');
        render();
      });

      el.querySelector('#open-jar-modal').addEventListener('click', openMomentumJarModal);
      el.querySelector('#toggle-full-list').addEventListener('click', () => {
        state.showFullList = !state.showFullList;
        persist();
        render();
      });

      // Stale task buttons
      el.querySelectorAll('[data-stale-now]').forEach((b) => b.addEventListener('click', () => {
        const t = state.tasks.find((x) => x.id === b.dataset.staleNow);
        if (t) { state.activeTaskId = t.id; startFiveMinTimer(t, 300); }
      }));
      el.querySelectorAll('[data-stale-shrink]').forEach((b) => b.addEventListener('click', () => {
        const t = state.tasks.find((x) => x.id === b.dataset.staleShrink);
        if (t) breakDownTask(t);
      }));
      el.querySelectorAll('[data-stale-drop]').forEach((b) => b.addEventListener('click', () => {
        state.tasks = state.tasks.filter((x) => x.id !== b.dataset.staleDrop);
        persist();
        Hub.toast('Let it go guilt-free 🌿');
        render();
      }));

      if (activeTask) {
        el.querySelector('#hero-start-5m').addEventListener('click', () => startFiveMinTimer(activeTask, 300));
        el.querySelector('#hero-focus-mode').addEventListener('click', () => { focusOverlayTaskId = activeTask.id; render(); });
        el.querySelector('#hero-breakdown-btn').addEventListener('click', () => breakDownTask(activeTask));
        el.querySelector('#roulette-btn').addEventListener('click', spinRoulette);
        el.querySelector('#hero-done-btn').addEventListener('click', () => completeTask(activeTask));
        el.querySelector('#hero-edit-btn').addEventListener('click', () => openTaskModal(activeTask, today));
        el.querySelector('#edit-first30-trigger').addEventListener('click', () => {
          const v = prompt('Edit First 30 Seconds:', activeTask.first30 || '');
          if (v !== null && v.trim()) { activeTask.first30 = v.trim(); persist(); render(); }
        });
        el.querySelectorAll('[data-hero-step]').forEach((cb) => cb.addEventListener('change', () => {
          const idx = Number(cb.dataset.heroStep);
          if (activeTask.microSteps[idx]) {
            activeTask.microSteps[idx].done = cb.checked;
            tactileFeedback(false);
            persist();
            render();
          }
        }));
      } else {
        el.querySelector('#hero-add-btn')?.addEventListener('click', () => openTaskModal(null, today));
      }

      if (state.showFullList) {
        el.querySelector('#list-new-tk')?.addEventListener('click', () => openTaskModal(null, today));
        el.querySelector('#roulette-filter-sel')?.addEventListener('change', (e) => { state.rouletteFilter = e.target.value; persist(); });
        el.querySelectorAll('[data-done-tk]').forEach((cb) => cb.addEventListener('change', () => {
          const t = state.tasks.find((x) => x.id === cb.dataset.doneTk);
          if (t) completeTask(t);
        }));
        el.querySelectorAll('[data-play5-tk]').forEach((b) => b.addEventListener('click', () => {
          const t = state.tasks.find((x) => x.id === b.dataset.play5Tk);
          if (t) startFiveMinTimer(t, 300);
        }));
        el.querySelectorAll('[data-break-tk]').forEach((b) => b.addEventListener('click', () => {
          const t = state.tasks.find((x) => x.id === b.dataset.breakTk);
          if (t) breakDownTask(t);
        }));
        el.querySelectorAll('[data-edit-tk]').forEach((b) => b.addEventListener('click', () => {
          const t = state.tasks.find((x) => x.id === b.dataset.editTk);
          if (t) openTaskModal(t, today);
        }));
        el.querySelectorAll('[data-promote-tk]').forEach((b) => b.addEventListener('click', () => {
          if (visibleToday.length >= 3) return Hub.toast('Daily 3 is full—finish or move one first!');
          const t = state.tasks.find((x) => x.id === b.dataset.promoteTk);
          if (t) { t.area = 'today'; t.date = today; state.activeTaskId = t.id; persist(); render(); }
        }));
      }

      // Anchors
      el.querySelector('#add-event-btn').addEventListener('click', () => openEventModal(null, today));
      el.querySelector('#sound-toggle-btn').addEventListener('click', toggleBodyDoubling);
      el.querySelectorAll('[data-toggle-anchor]').forEach((cb) => cb.addEventListener('change', () => {
        const id = cb.dataset.toggleAnchor;
        const list = state.completedAnchors[today] || [];
        if (cb.checked) {
          if (!list.includes(id)) list.push(id);
          addMomentumGem();
          tactileFeedback(true);
        } else {
          const i = list.indexOf(id);
          if (i >= 0) list.splice(i, 1);
        }
        state.completedAnchors[today] = list;
        persist();
        render();
      }));
      el.querySelectorAll('[data-edit-anchor]').forEach((b) => b.addEventListener('click', () => {
        const ev = state.events.find((x) => x.id === b.dataset.editAnchor);
        if (ev) openEventModal(ev, today);
      }));
      el.querySelectorAll('[data-skip-anchor]').forEach((b) => b.addEventListener('click', () => {
        const ev = state.events.find((x) => x.id === b.dataset.skipAnchor);
        if (ev) {
          ev.skippedDates = ev.skippedDates || [];
          if (!ev.skippedDates.includes(today)) ev.skippedDates.push(today);
          persist(); render();
        }
      }));
    }

    if (state.subTab === 'routines') {
      el.querySelector('#add-routine-btn')?.addEventListener('click', () => openRoutineModal(null));
      el.querySelectorAll('[data-edit-routine]').forEach((b) => b.addEventListener('click', () => {
        const r = state.routines.find((x) => x.id === b.dataset.editRoutine);
        if (r) openRoutineModal(r);
      }));
      el.querySelectorAll('[data-start-routine]').forEach((b) => b.addEventListener('click', () => {
        activePlaylist = { routineId: b.dataset.startRoutine, stepIndex: 0 };
        tactileFeedback(false);
        render();
      }));
      el.querySelector('#pl-next-step')?.addEventListener('click', () => {
        const r = state.routines.find((x) => x.id === activePlaylist.routineId);
        activePlaylist.stepIndex += 1;
        tactileFeedback(true);
        if (!r || activePlaylist.stepIndex >= r.steps.length) {
          activePlaylist = null;
          addMomentumGem();
          Hub.toast('🎉 Playlist complete! Gem added to your jar');
        }
        render();
      });
      el.querySelector('#pl-exit')?.addEventListener('click', () => { activePlaylist = null; render(); });
    }

    if (state.subTab === 'trackers') {
      el.querySelector('#add-tracker-btn').addEventListener('click', () => {
        const name = prompt('Tracker name (e.g., "Wash bedsheets"):');
        if (name && name.trim()) {
          const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
          state.trackers.push({ id: 'tr-' + Date.now(), slug, name: name.trim(), lastDone: '' });
          persist(); render();
        }
      });
      el.querySelectorAll('[data-reset-tracker]').forEach((b) => b.addEventListener('click', () => {
        const tr = state.trackers.find((x) => x.id === b.dataset.resetTracker);
        if (tr) {
          tr.lastDone = today;
          addMomentumGem();
          tactileFeedback(true);
          Hub.toast(`Logged "${tr.name}" today ✨`);
          render();
        }
      }));
      el.querySelectorAll('[data-del-tracker]').forEach((b) => b.addEventListener('click', () => {
        state.trackers = state.trackers.filter((x) => x.id !== b.dataset.delTracker);
        persist(); render();
      }));
    }

    if (state.subTab === 'calendar') {
      el.querySelector('#pcal-prev').addEventListener('click', () => {
        state.calMonth--; if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
        persist(); render();
      });
      el.querySelector('#pcal-next').addEventListener('click', () => {
        state.calMonth++; if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
        persist(); render();
      });
      el.querySelector('#pcal-add-ev').addEventListener('click', () => openEventModal(null, today));
      el.querySelectorAll('[data-pcal-date]').forEach((c) => c.addEventListener('click', () => openDayDetailModal(c.dataset.pcalDate)));
    }
  }

  // ================= NFC / URL DEEP-LINK HANDLER =================
  function handleDeepLinks() {
    const params = new URLSearchParams(window.location.search);
    if (!params.toString()) return;

    const tabParam = params.get('tab');
    if (tabParam && ['planner', 'books', 'hevy', 'settings'].includes(tabParam)) {
      const btn = document.querySelector(`.nav-btn[data-tab="${tabParam}"]`);
      if (btn) btn.click();
    }

    const mode = params.get('mode');
    if (mode && ['full', 'normal', 'survival'].includes(mode)) {
      state.energyMode = mode;
      persist();
      Hub.toast(`Switched to ${mode} mode via NFC`);
    }

    const logSlug = params.get('log');
    if (logSlug === 'reading') {
      const res = window.BooksModule?.logTodayStreak?.();
      const booksBtn = document.querySelector('.nav-btn[data-tab="books"]');
      if (booksBtn) booksBtn.click();
      if (res?.newlyLogged) {
        addMomentumGem();
        tactileFeedback(true);
        Hub.toast(`📡 NFC Logged Reading! 🔥 ${res.days}-day streak ✨`);
      } else if (res) {
        tactileFeedback(false);
        Hub.toast(`📚 Already logged reading today (${res.days}-day streak)`);
      }
    } else if (logSlug) {
      const tr = state.trackers.find((x) => x.slug === logSlug || x.id === logSlug);
      if (tr) {
        tr.lastDone = Hub.todayISO();
        addMomentumGem();
        tactileFeedback(true);
        Hub.toast(`📡 NFC Logged: ${tr.name} ✨`);
      }
    }

    const routineId = params.get('routine');
    if (routineId) {
      const r = state.routines.find((x) => x.id === routineId);
      if (r) {
        state.subTab = 'routines';
        activePlaylist = { routineId: r.id, stepIndex: 0 };
        tactileFeedback(false);
      }
    }

    render();

    if (params.get('action') === 'dump') {
      state.subTab = 'hero';
      render();
      setTimeout(() => document.getElementById('dump-input')?.focus(), 150);
    }

    // Clean URL so refresh doesn't re-trigger
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  document.addEventListener('DOMContentLoaded', () => {
    render();
    handleDeepLinks();
  });

  function getNfcOptions() { return { routines: state.routines || [], trackers: state.trackers || [] }; }
  return { render, syncGoogleCalendar, getNfcOptions };
})();
