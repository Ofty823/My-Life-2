// Hevy Dashboard: Cozy Botanical Push/Pull Split, Live Netlify Sync, 2-for-2 Progression & Heatmap
window.HevyModule = (() => {
  const CARDIO_REGEX = /\b(treadmill|stairmaster|stairs|elliptical|walking|running|jogging|cycling|bike|spinning|rowing machine|rower|erg|cardio)\b/i;

  function defaultState() {
    return {
      subTab: 'dashboard',
      machineWindowDays: 60,
      lastSynced: null,
      rules: {
        defaultTargetReps: 12,
        weeklyGoal: 3,
        exerciseTargets: {}
      },
      workouts: [],
      calYear: new Date().getFullYear(),
      calMonth: new Date().getMonth()
    };
  }

  let state = Hub.load(Hub.KEYS.hevy, defaultState());
  if (state.machineWindowDays == null) state.machineWindowDays = 60;

  function persist() {
    Hub.save(Hub.KEYS.hevy, state);
  }

  function classifyWorkout(w) {
    const t = (w.title || '').toLowerCase();
    if (t.includes('push') || t.includes('workout a') || /\ba\b/.test(t)) return 'Push';
    if (t.includes('pull') || t.includes('workout b') || /\bb\b/.test(t)) return 'Pull';
    const exs = w.exercises || [];
    if (CARDIO_REGEX.test(t) || (exs.length && exs.every((e) => CARDIO_REGEX.test(e.title || '')))) return 'Cardio';
    return 'Other';
  }

  function isCardioExercise(name) {
    return CARDIO_REGEX.test(name || '');
  }

  function loadSampleData() {
    const d = (daysAgo) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - daysAgo);
      return dt.toISOString();
    };
    state.workouts = [
      {
        id: 'sample-1', title: 'Planet Fitness — Push (Workout A)', start_time: d(1),
        exercises: [
          { title: 'Seated Leg Press', notes: 'Seat pin 4', sets: [{ type: 'normal', weight_lbs: 130, reps: 12 }, { type: 'normal', weight_lbs: 130, reps: 12 }, { type: 'normal', weight_lbs: 130, reps: 12 }] },
          { title: 'Chest Press (Machine)', notes: 'Seat 3', sets: [{ type: 'normal', weight_lbs: 50, reps: 12 }, { type: 'normal', weight_lbs: 50, reps: 12 }, { type: 'normal', weight_lbs: 50, reps: 12 }] },
          { title: 'Shoulder Press (Machine)', notes: 'Seat 4', sets: [{ type: 'normal', weight_lbs: 35, reps: 10 }, { type: 'normal', weight_lbs: 35, reps: 10 }] },
          { title: 'Treadmill Incline Walk (12-3-30 Light)', notes: '3% incline, 3.0 mph', sets: [{ type: 'normal', duration_seconds: 1800 }] }
        ]
      },
      {
        id: 'sample-2', title: 'Planet Fitness — Pull (Workout B)', start_time: d(3),
        exercises: [
          { title: 'Lat Pulldown (Machine)', notes: 'Wide neutral grip', sets: [{ type: 'normal', weight_lbs: 70, reps: 12 }, { type: 'normal', weight_lbs: 70, reps: 12 }, { type: 'normal', weight_lbs: 70, reps: 12 }] },
          { title: 'Seated Leg Curl', notes: 'Pad 3', sets: [{ type: 'normal', weight_lbs: 65, reps: 12 }, { type: 'normal', weight_lbs: 65, reps: 12 }] },
          { title: 'Seated Row (Machine)', notes: 'Chest pad 4', sets: [{ type: 'normal', weight_lbs: 60, reps: 11 }, { type: 'normal', weight_lbs: 60, reps: 10 }] }
        ]
      },
      {
        id: 'sample-3', title: 'Planet Fitness — Push (Workout A)', start_time: d(5),
        exercises: [
          { title: 'Seated Leg Press', notes: 'Seat pin 4', sets: [{ type: 'normal', weight_lbs: 130, reps: 12 }, { type: 'normal', weight_lbs: 130, reps: 12 }, { type: 'normal', weight_lbs: 130, reps: 12 }] },
          { title: 'Chest Press (Machine)', notes: 'Seat 3', sets: [{ type: 'normal', weight_lbs: 50, reps: 12 }, { type: 'normal', weight_lbs: 50, reps: 12 }, { type: 'normal', weight_lbs: 50, reps: 12 }] },
          { title: 'Shoulder Press (Machine)', notes: 'Seat 4', sets: [{ type: 'normal', weight_lbs: 35, reps: 10 }, { type: 'normal', weight_lbs: 35, reps: 9 }] }
        ]
      },
      {
        id: 'sample-4', title: 'Planet Fitness — Pull (Workout B)', start_time: d(8),
        exercises: [
          { title: 'Lat Pulldown (Machine)', notes: 'Wide neutral grip', sets: [{ type: 'normal', weight_lbs: 70, reps: 12 }, { type: 'normal', weight_lbs: 70, reps: 12 }, { type: 'normal', weight_lbs: 70, reps: 12 }] },
          { title: 'Seated Leg Curl', notes: 'Pad 3', sets: [{ type: 'normal', weight_lbs: 65, reps: 11 }, { type: 'normal', weight_lbs: 65, reps: 11 }] }
        ]
      }
    ];
    state.lastSynced = new Date().toISOString();
    persist();
    Hub.toast('Sample Push / Pull data loaded ✨');
    render();
  }

  async function syncFromHevyAPI() {
    const settings = Hub.load(Hub.KEYS.settings, { proxyUrl: '/.netlify/functions/hevy-proxy', hevyApiKey: '' });
    const url = settings.proxyUrl || '/.netlify/functions/hevy-proxy';
    const headers = {};
    if (settings.hevyApiKey) headers['x-hevy-api-key'] = settings.hevyApiKey;

    Hub.toast('Syncing live from Hevy...');
    try {
      const res = await fetch(`${url}?pages=6`, { headers });
      const data = await res.json();
      if (!res.ok) {
        return Hub.toast(data.error || `Sync error (${res.status})`);
      }

      const normalized = (data.workouts || []).map((w) => ({
        id: w.id,
        title: w.title || 'Workout',
        start_time: w.start_time,
        exercises: (w.exercises || []).map((ex) => ({
          title: ex.title,
          notes: ex.notes || '',
          sets: (ex.sets || []).map((s) => ({
            type: s.type || 'normal',
            weight_lbs: s.weight_lbs != null ? s.weight_lbs : (s.weight_kg != null ? Math.round(s.weight_kg * 2.20462 * 2) / 2 : 0),
            reps: s.reps || 0,
            duration_seconds: s.duration_seconds || 0
          }))
        }))
      }));

      const map = new Map(state.workouts.filter((w) => !String(w.id).startsWith('sample-')).map((w) => [w.id, w]));
      normalized.forEach((w) => map.set(w.id, w));
      state.workouts = Array.from(map.values()).sort((a, b) => (b.start_time || '').localeCompare(a.start_time || ''));
      state.lastSynced = new Date().toISOString();
      persist();
      Hub.toast(`Synced ${normalized.length} workouts from Hevy ✨`);
      render();
    } catch {
      Hub.toast('Live sync requires Netlify deployment (or upload CSV in Settings)');
    }
  }

  function importCSV(text) {
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return Hub.toast('CSV appears empty');
    const parseLine = (l) => {
      const out = []; let cur = '', q = false;
      for (let i = 0; i < l.length; i++) {
        if (l[i] === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if (l[i] === ',' && !q) { out.push(cur); cur = ''; }
        else cur += l[i];
      }
      out.push(cur);
      return out;
    };
    const hdr = parseLine(lines[0]).map((h) => h.trim().toLowerCase());
    const col = (name) => hdr.findIndex((h) => h === name || h.includes(name));
    const iTitle = col('title'), iStart = col('start_time'), iEx = col('exercise_title'),
          iNotes = col('exercise_notes'), iType = col('set_type'), iWt = col('weight'), iReps = col('reps');

    const bySession = new Map();
    for (let i = 1; i < lines.length; i++) {
      const c = parseLine(lines[i]);
      const title = c[iTitle] || 'Workout';
      const start = c[iStart] || '';
      if (!start) continue;
      const key = `${title}__${start}`;
      if (!bySession.has(key)) bySession.set(key, { id: 'csv-' + key, title, start_time: new Date(start).toISOString(), exercises: [] });
      const sess = bySession.get(key);
      const exName = c[iEx] || 'Exercise';
      let ex = sess.exercises.find((e) => e.title === exName);
      if (!ex) { ex = { title: exName, notes: c[iNotes] || '', sets: [] }; sess.exercises.push(ex); }
      ex.sets.push({ type: c[iType] || 'normal', weight_lbs: parseFloat(c[iWt]) || 0, reps: parseInt(c[iReps], 10) || 0 });
    }

    const map = new Map(state.workouts.filter((w) => !String(w.id).startsWith('sample-')).map((w) => [w.id, w]));
    bySession.forEach((v, k) => map.set('csv-' + k, v));
    state.workouts = Array.from(map.values()).sort((a, b) => (b.start_time || '').localeCompare(a.start_time || ''));
    state.lastSynced = new Date().toISOString();
    persist();
    Hub.toast(`Imported ${bySession.size} Hevy sessions from CSV ✨`);
    render();
  }

  function analyzeExercises() {
    const history = {};
    const sorted = [...state.workouts].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));

    sorted.forEach((w) => {
      const wType = classifyWorkout(w);
      (w.exercises || []).forEach((ex) => {
        if (isCardioExercise(ex.title)) return;
        const workingSets = (ex.sets || []).filter((s) => s.type !== 'warmup' && (s.reps > 0 || s.weight_lbs > 0));
        if (!workingSets.length) return;
        const maxWeight = Math.max(...workingSets.map((s) => s.weight_lbs || 0));
        const minReps = Math.min(...workingSets.map((s) => s.reps || 0));
        const volume = workingSets.reduce((sum, s) => sum + (s.weight_lbs || 0) * (s.reps || 0), 0);

        if (!history[ex.title]) {
          history[ex.title] = { name: ex.title, workoutType: wType, notes: ex.notes || '', sessions: [] };
        }
        if (ex.notes) history[ex.title].notes = ex.notes;
        history[ex.title].sessions.push({ date: (w.start_time || '').slice(0, 10), maxWeight, minReps, volume, sets: workingSets });
      });
    });

    return Object.values(history).map((item) => {
      const targetReps = state.rules.exerciseTargets[item.name] || state.rules.defaultTargetReps || 12;
      const lastTwo = item.sessions.slice(-2);
      const readyToIncrease =
        lastTwo.length === 2 &&
        lastTwo.every((s) => s.minReps >= targetReps) &&
        lastTwo[0].maxWeight === lastTwo[1].maxWeight;
      const latest = item.sessions[item.sessions.length - 1];
      const pr = Math.max(...item.sessions.map((s) => s.maxWeight));
      return { ...item, targetReps, readyToIncrease, latest, pr };
    }).sort((a, b) => Number(b.readyToIncrease) - Number(a.readyToIncrease));
  }

  function getWeeklyStats() {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const thisWeek = state.workouts.filter((w) => new Date(w.start_time) >= startOfWeek).length;
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
    const recent = state.workouts.filter((w) => new Date(w.start_time) >= thirtyDaysAgo);
    const countPush = recent.filter((w) => classifyWorkout(w) === 'Push').length;
    const countPull = recent.filter((w) => classifyWorkout(w) === 'Pull').length;
    const lastSplit = state.workouts.find((w) => ['Push', 'Pull'].includes(classifyWorkout(w)));
    const nextType = lastSplit ? (classifyWorkout(lastSplit) === 'Push' ? 'Pull' : 'Push') : 'Push';
    return { thisWeek, countPush, countPull, nextType };
  }

  function renderCalendar() {
    const y = state.calYear, m = state.calMonth;
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const monthLabel = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const today = Hub.todayISO();

    const byDate = {};
    state.workouts.forEach((w) => {
      const dt = (w.start_time || '').slice(0, 10);
      if (!byDate[dt]) byDate[dt] = [];
      byDate[dt].push(w);
    });

    let cells = '';
    for (let i = 0; i < firstDay; i++) cells += '<div></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const list = byDate[iso] || [];
      const type = list.length ? classifyWorkout(list[0]) : '';
      cells += `
        <div class="hevy-cal-day ${type ? 'type-' + type : ''} ${iso === today ? 'today' : ''}" data-cal-date="${iso}">
          <span>${d}</span>
          ${type ? `<span style="font-size:0.64rem;font-weight:700;">${type}</span>` : ''}
        </div>
      `;
    }

    return `
      <div class="hevy-cozy-card">
        <div class="row-between" style="margin-bottom:14px;">
          <button class="btn btn-ghost btn-sm" id="cal-prev">← Prev</button>
          <h3 class="card-title">🌸 ${monthLabel}</h3>
          <button class="btn btn-ghost btn-sm" id="cal-next">Next →</button>
        </div>
        <div class="row" style="margin-bottom:14px;">
          <span class="pill pill-green">🌿 Push (A)</span>
          <span class="pill pill-lavender">🌙 Pull (B)</span>
          <span class="pill pill-gold">☀️ Cardio</span>
        </div>
        <div class="hevy-cal-grid">
          ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => `<div class="hevy-cal-head">${d}</div>`).join('')}
          ${cells}
        </div>
      </div>
    `;
  }

  function render() {
    const el = document.getElementById('tab-hevy');
    if (!el) return;

    const allExercises = analyzeExercises();
    const winDays = Number(state.machineWindowDays) || 0;
    const cutoffISO = winDays > 0 ? new Date(Date.now() - winDays * 86400000).toISOString().slice(0, 10) : '';
    const exercises = winDays > 0
      ? allExercises.filter((e) => e.latest && e.latest.date >= cutoffISO)
      : allExercises;
    const readyList = exercises.filter((e) => e.readyToIncrease);
    const weekly = getWeeklyStats();
    const goal = state.rules.weeklyGoal || 3;
    const isPushNext = weekly.nextType === 'Push';

    const bloomDots = Array.from({ length: Math.max(goal, weekly.thisWeek) }, (_, i) => {
      const filled = i < weekly.thisWeek;
      return `<span class="bloom-dot ${filled ? 'filled' : ''}" title="${filled ? 'Completed session' : 'Remaining this week'}">${filled ? '🌿' : ''}</span>`;
    }).join('');

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Movement & Strength</h1>
          <p class="subtitle">${state.lastSynced ? 'Synced ' + new Date(state.lastSynced).toLocaleString() : 'Tap Sync Hevy or Demo Data to begin ✨'}</p>
        </div>
        <div class="row">
          <button class="btn" id="hevy-sync-btn">✨ Sync Hevy</button>
          <button class="btn btn-ghost btn-sm" id="hevy-sample-btn">Demo Data</button>
        </div>
      </div>

      <div class="sub-tabs">
        <button class="sub-tab ${state.subTab === 'dashboard' ? 'active' : ''}" data-hv-tab="dashboard">🌿 Overview</button>
        <button class="sub-tab ${state.subTab === 'progress' ? 'active' : ''}" data-hv-tab="progress">✨ Machines (${exercises.length})</button>
        <button class="sub-tab ${state.subTab === 'calendar' ? 'active' : ''}" data-hv-tab="calendar">🌸 Calendar</button>
        <button class="sub-tab ${state.subTab === 'rules' ? 'active' : ''}" data-hv-tab="rules">⚙️ Rules</button>
      </div>

      ${state.subTab === 'dashboard' ? `
        <!-- Cozy Hero Banner -->
        <div class="hevy-hero">
          <div>
            <div class="hevy-hero-kicker">Next Up in Your Rotation</div>
            <h2 class="hevy-hero-title">${isPushNext ? '🌿 Push Day (Workout A)' : '🌙 Pull Day (Workout B)'}</h2>
            <p class="hevy-hero-sub">
              ${readyList.length
                ? `You have ${readyList.length} ${readyList.length === 1 ? 'machine' : 'machines'} ready to level up next session ✨`
                : 'Steady, joint-friendly progress—show up and move at your pace.'}
            </p>
          </div>
          <div class="bloom-box">
            <div class="row-between">
              <span class="stat-label">This Week's Rhythm</span>
              <span class="pill pill-green">${weekly.thisWeek} / ${goal}</span>
            </div>
            <div class="bloom-dots">${bloomDots}</div>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:16px;">
          <div class="hevy-cozy-card" style="margin-bottom:0;">
            <div class="row-between" style="margin-bottom:8px;">
              <span class="stat-label">30-Day Push / Pull Balance</span>
              <span class="pill pill-lavender">${weekly.countPush + weekly.countPull} lifts</span>
            </div>
            <div class="row" style="margin-top:10px;gap:14px;">
              <div class="pill pill-green" style="font-size:0.9rem;padding:7px 14px;">🌿 Push: ${weekly.countPush}</div>
              <div class="pill pill-lavender" style="font-size:0.9rem;padding:7px 14px;">🌙 Pull: ${weekly.countPull}</div>
            </div>
          </div>
          <div class="hevy-cozy-card" style="margin-bottom:0;">
            <div class="row-between" style="margin-bottom:8px;">
              <span class="stat-label">2-for-2 Progression Status</span>
              <span class="pill pill-gold">Target: ${state.rules.defaultTargetReps} reps</span>
            </div>
            <div style="font-size:1.35rem;font-weight:700;margin-top:6px;">
              ${readyList.length ? `✨ ${readyList.length} ready to increase!` : '🌱 Building momentum'}
            </div>
          </div>
        </div>

        <div class="hevy-cozy-card">
          <h3 class="card-title" style="margin-bottom:12px;">✨ Ready to Level Up (2-for-2 Rule)</h3>
          ${readyList.length ? readyList.map((e) => `
            <div class="levelup-item">
              <div>
                <strong>${Hub.escapeHtml(e.name)}</strong>
                <div class="subtitle">Hit ${e.targetReps}+ reps twice in a row at ${e.latest.maxWeight} lbs ${e.notes ? '· 📌 ' + Hub.escapeHtml(e.notes) : ''}</div>
              </div>
              <span class="pill pill-green">Move Pin Up ↑</span>
            </div>
          `).join('') : '<p class="subtitle">Hit your rep target on all working sets for 2 sessions in a row and your machine will glow right here ✨</p>'}
        </div>

        <div class="hevy-cozy-card">
          <h3 class="card-title" style="margin-bottom:12px;">🌿 Recent Sessions</h3>
          ${state.workouts.slice(0, 5).map((w) => {
            const type = classifyWorkout(w);
            const liftCount = (w.exercises || []).filter((e) => !isCardioExercise(e.title)).length;
            const cardioCount = (w.exercises || []).filter((e) => isCardioExercise(e.title)).length;
            const pillClass = type === 'Push' ? 'pill-green' : type === 'Pull' ? 'pill-lavender' : 'pill-gold';
            const icon = type === 'Push' ? '🌿' : type === 'Pull' ? '🌙' : '☀️';
            return `
              <div class="session-pill-row">
                <div>
                  <strong>${Hub.escapeHtml(w.title)}</strong>
                  <div class="subtitle">${(w.start_time || '').slice(0, 10)} · ${liftCount} machines${cardioCount ? `, ${cardioCount} cardio` : ''}</div>
                </div>
                <span class="pill ${pillClass}">${icon} ${type}</span>
              </div>
            `;
          }).join('') || '<p class="subtitle">No sessions yet—tap Sync Hevy, Demo Data, or upload a Hevy CSV in Settings.</p>'}
        </div>
      ` : ''}

      ${state.subTab === 'progress' ? `
        <div class="row-between" style="margin-bottom:14px;">
          <span class="subtitle">Showing ${exercises.length} of ${allExercises.length} machines</span>
          <div class="energy-group" role="group" aria-label="Recency Filter">
            ${[
              { days: 30, label: 'Last 30d' },
              { days: 60, label: 'Last 60d' },
              { days: 0, label: 'All Time' }
            ].map((opt) => `<button class="energy-btn ${winDays === opt.days ? 'active' : ''}" data-hv-win="${opt.days}">${opt.label}</button>`).join('')}
          </div>
        </div>
        <div class="grid-2">
          ${exercises.map((e) => {
            const maxW = Math.max(...e.sessions.map((s) => s.maxWeight), 1);
            const typePill = e.workoutType === 'Push' ? 'pill-green' : e.workoutType === 'Pull' ? 'pill-lavender' : '';
            return `
              <div class="hevy-progress-card">
                <div class="row-between">
                  <strong>${Hub.escapeHtml(e.name)}</strong>
                  <div class="row" style="gap:6px;">
                    ${e.workoutType !== 'Other' ? `<span class="pill ${typePill}">${e.workoutType}</span>` : ''}
                    ${e.readyToIncrease ? '<span class="pill pill-green">Level Up ↑</span>' : `<span class="pill">${e.targetReps} reps</span>`}
                  </div>
                </div>
                <div class="row" style="margin-top:8px;gap:8px;">
                  <span class="pill">Last: ${e.latest.maxWeight} lbs</span>
                  <span class="pill pill-gold">✨ PR: ${e.pr} lbs</span>
                  ${e.notes ? `<span class="pill">📌 ${Hub.escapeHtml(e.notes)}</span>` : ''}
                </div>
                <div class="sparkline">
                  ${e.sessions.slice(-8).map((s) => `<div class="spark-bar" style="height:${Math.max(16, Math.round((s.maxWeight / maxW) * 100))}%;" title="${s.date}: ${s.maxWeight} lbs"></div>`).join('')}
                </div>
              </div>
            `;
          }).join('') || '<p class="subtitle">Sync Hevy or load Demo Data to see your machine cards ✨</p>'}
        </div>
      ` : ''}

      ${state.subTab === 'calendar' ? renderCalendar() : ''}

      ${state.subTab === 'rules' ? `
        <div class="hevy-cozy-card">
          <h3 class="card-title" style="margin-bottom:12px;">🌿 Progression & Consistency Rules</h3>
          <div class="grid-2">
            <div class="form-group">
              <label class="field-label">Default 2-for-2 Target Reps</label>
              <input id="rule-reps" type="number" min="4" max="30" value="${state.rules.defaultTargetReps}" />
            </div>
            <div class="form-group">
              <label class="field-label">Weekly Session Goal (Rest days are guilt-free)</label>
              <input id="rule-weekly" type="number" min="1" max="7" value="${state.rules.weeklyGoal}" />
            </div>
          </div>
          <button class="btn" id="save-rules-btn">Save Rules</button>
        </div>
      ` : ''}
    `;

    el.querySelector('#hevy-sync-btn').addEventListener('click', syncFromHevyAPI);
    el.querySelector('#hevy-sample-btn').addEventListener('click', loadSampleData);

    el.querySelectorAll('[data-hv-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.subTab = b.dataset.hvTab;
        persist();
        render();
      });
    });

    el.querySelectorAll('[data-hv-win]').forEach((b) => {
      b.addEventListener('click', () => {
        state.machineWindowDays = Number(b.dataset.hvWin);
        persist();
        render();
      });
    });

    if (state.subTab === 'calendar') {
      el.querySelector('#cal-prev').addEventListener('click', () => {
        state.calMonth--;
        if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
        render();
      });
      el.querySelector('#cal-next').addEventListener('click', () => {
        state.calMonth++;
        if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
        render();
      });
      el.querySelectorAll('[data-cal-date]').forEach((cell) => {
        cell.addEventListener('click', () => {
          const dt = cell.dataset.calDate;
          const list = state.workouts.filter((w) => (w.start_time || '').slice(0, 10) === dt);
          if (!list.length) return;
          Hub.openModal(`Sessions on ${dt}`, list.map((w) => `
            <div style="margin-bottom:14px;">
              <h4 style="margin:0 0 6px;">${Hub.escapeHtml(w.title)}</h4>
              ${(w.exercises || []).map((ex) => `
                <div style="padding:6px 0;border-bottom:1px solid var(--border-subtle);font-size:0.88rem;">
                  <strong>${Hub.escapeHtml(ex.title)}</strong>
                  ${ex.notes ? `<span class="subtitle"> (${Hub.escapeHtml(ex.notes)})</span>` : ''}
                  <div class="subtitle">${(ex.sets || []).map((s) => s.duration_seconds ? `${Math.round(s.duration_seconds / 60)}m` : `${s.weight_lbs} lbs × ${s.reps}`).join(' · ')}</div>
                </div>
              `).join('')}
            </div>
          `).join(''));
        });
      });
    }

    if (state.subTab === 'rules') {
      el.querySelector('#save-rules-btn').addEventListener('click', () => {
        state.rules.defaultTargetReps = parseInt(el.querySelector('#rule-reps').value, 10) || 12;
        state.rules.weeklyGoal = parseInt(el.querySelector('#rule-weekly').value, 10) || 3;
        persist();
        Hub.toast('Progression rules saved ✨');
        render();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', render);
  return { render, importCSV };
})();
