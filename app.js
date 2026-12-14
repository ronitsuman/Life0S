(() => {
  'use strict';
  const STORAGE_KEY = 'lifeos-data-v1';
  const todayKey = () => { const date = new Date(); const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0'); return year + '-' + month + '-' + day; };
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  const defaultState = () => ({ goals: [], tasks: [], habits: [], notes: [], theme: 'system' });
  let state = loadState();
  let activeView = 'home';
  let toastTimer;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch (error) {
      console.warn('LifeOS could not read saved data.', error);
      return defaultState();
    }
  }
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast('Storage full or unavailable. Export a backup and free space.');
    }
  }
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
  function prettyDate(date = new Date()) {
    return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  }
  function shortDate(value) {
    if (!value) return 'No target date';
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value + 'T00:00:00'));
  }
  function showToast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function setTheme(theme) {
    state.theme = theme;
    const resolved = theme === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : theme;
    document.documentElement.dataset.theme = resolved;
    saveState();
  }
  function tasksForToday() {
    return state.tasks.filter(task => task.date === todayKey());
  }
  function openGoalDialog(goal = null) {
    const form = document.getElementById('goal-form');
    form.reset();
    document.getElementById('goal-dialog-title').textContent = goal ? 'Edit goal' : 'Add a goal';
    document.getElementById('goal-id').value = goal ? goal.id : '';
    document.getElementById('goal-title').value = goal ? goal.title : '';
    document.getElementById('goal-area').value = goal ? goal.area : 'Career';
    document.getElementById('goal-priority').value = goal ? goal.priority : 'Medium';
    document.getElementById('goal-date').value = goal ? goal.date : '';
    document.getElementById('goal-note').value = goal ? goal.note : '';
    document.getElementById('goal-dialog').showModal();
  }
  function openNoteDialog() {
    document.getElementById('note-form').reset();
    document.getElementById('note-dialog').showModal();
  }
  function heading(eyebrow, title, description, action = '') {
    return '<div class="page-heading"><div><span class="eyebrow">' + eyebrow + '</span><h1>' + title + '</h1><p>' + description + '</p></div>' + action + '</div>';
  }
  function empty(title, message) {
    return '<div class="empty-state"><strong>' + title + '</strong>' + message + '</div>';
  }
  function progressBar(value) {
    const safe = Math.max(0, Math.min(100, Number(value) || 0));
    return '<div class="progress-track"><div class="progress-fill" style="width:' + safe + '%"></div></div>';
  }
  function goalPreview(goal) {
    return '<div class="goal-row"><div><div class="goal-row-title">' + escapeHTML(goal.title) + '</div><div class="goal-row-meta">' + escapeHTML(goal.area) + ' · ' + shortDate(goal.date) + '</div>' + progressBar(goal.progress) + '</div><span class="progress-value">' + (goal.progress || 0) + '%</span></div>';
  }
  function taskRow(task) {
    return '<div class="task-row"><input class="task-check" type="checkbox" data-task-toggle="' + task.id + '" ' + (task.done ? 'checked' : '') + ' aria-label="Mark task complete"><span class="task-text ' + (task.done ? 'done' : '') + '">' + escapeHTML(task.text) + '</span><button class="task-delete" data-task-delete="' + task.id + '" aria-label="Delete task">×</button></div>';
  }
  function renderHome() {
    const goals = state.goals.filter(g => !g.done);
    const tasks = tasksForToday();
    const completed = tasks.filter(t => t.done).length;
    const active = goals.length;
    const average = active ? Math.round(goals.reduce((sum, goal) => sum + (Number(goal.progress) || 0), 0) / active) : 0;
    const action = '<button class="button button-primary" data-action="new-goal">＋ Add a goal</button>';
    return heading(prettyDate().toUpperCase(), 'A little progress, every day.', 'Good things take time. Bas aaj ka next step le lo.', action) +
      '<section class="hero-card"><div class="hero-copy"><small>YOUR SPACE. YOUR PACE.</small><h2>Build a life that feels like yours.</h2><p>Focus on what matters. One small action at a time.</p></div><div class="hero-date"><strong>' + new Date().getDate() + '</strong><span>' + new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date()) + '</span></div></section>' +
      '<section class="stats-grid">' +
        '<article class="stat-card"><div class="stat-top"><span>Active goals</span><span class="stat-icon">◎</span></div><div class="stat-number">' + active + '</div><div class="stat-sub">Things you are working towards</div></article>' +
        '<article class="stat-card"><div class="stat-top"><span>Today done</span><span class="stat-icon">✓</span></div><div class="stat-number">' + completed + '<small class="muted"> / ' + tasks.length + '</small></div><div class="stat-sub">Daily actions completed</div></article>' +
        '<article class="stat-card"><div class="stat-top"><span>Goal progress</span><span class="stat-icon">↗</span></div><div class="stat-number">' + average + '%</div><div class="stat-sub">Average across active goals</div></article>' +
      '</section><section class="content-grid"><article class="panel"><div class="panel-head"><h3>Goals in motion</h3><button class="text-link" data-view="goals">See all →</button></div><div class="goal-list">' +
      (goals.length ? goals.slice(0, 4).map(goalPreview).join('') : empty('Start with one goal', 'Choose something important and give it a clear next step.')) +
      '</div></article><article class="panel"><div class="panel-head"><h3>Today's actions</h3><button class="text-link" data-view="habits">View all →</button></div><div class="task-list">' +
      (tasks.length ? tasks.slice(0, 4).map(taskRow).join('') : empty('Keep it simple', 'Add one small action for today.')) +
      '</div><form class="inline-add" id="quick-task-form"><input id="quick-task-input" maxlength="120" required placeholder="What will you do today?"><button class="button button-primary" aria-label="Add task">＋</button></form></article></section>';
  }
  function renderGoals() {
    const action = '<button class="button button-primary" data-action="new-goal">＋ New goal</button>';
    const cards = state.goals.map(goal => '<article class="goal-card"><div class="goal-card-top"><span class="tag">' + escapeHTML(goal.area) + '</span><span class="priority">' + escapeHTML(goal.priority) + ' priority</span></div><h3>' + escapeHTML(goal.title) + '</h3><p>' + escapeHTML(goal.note || 'Keep moving forward, one step at a time.') + '</p>' + progressBar(goal.progress) + '<div class="goal-card-foot"><span>' + shortDate(goal.date) + '</span><div class="goal-controls"><button data-progress="' + goal.id + '">＋ Progress</button><button data-edit-goal="' + goal.id + '">Edit</button><button data-delete-goal="' + goal.id + '" aria-label="Delete goal">×</button></div></div></article>').join('');
    return heading('THINK LONG TERM', 'Your goals', 'Big goals become manageable when you break them into smaller steps.', action) +
      '<div class="goal-grid">' + (cards || empty('No goals yet', 'Tap “New goal” and write down what you want to work towards.')) + '</div>';
  }
  function renderHabits() {
    const tasks = tasksForToday();
    const done = tasks.filter(t => t.done).length;
    const habits = state.habits;
    return heading('SHOW UP FOR YOURSELF', 'Daily actions', 'Consistency beats intensity. Aaj kya complete karna hai?') +
      '<section class="panel" style="margin-bottom:16px"><div class="panel-head"><h3>Today's checklist</h3><span class="tag">' + done + ' / ' + tasks.length + ' done</span></div><div class="task-list">' +
      (tasks.length ? tasks.map(taskRow).join('') : empty('Nothing on your list', 'Add one practical action below.')) +
      '</div><form class="inline-add" id="task-form"><input id="task-input" maxlength="120" required placeholder="Add a small action..."><button class="button button-primary">＋ Add</button></form></section>' +
      '<section class="panel"><div class="panel-head"><h3>Daily habits</h3><span class="muted" style="font-size:10px">Your repeatable basics</span></div><div class="habit-stack">' +
      (habits.length ? habits.map(h => '<div class="habit-card"><span class="habit-dot">✳</span><label><input class="task-check" type="checkbox" data-habit-toggle="' + h.id + '" ' + (h.completedOn === todayKey() ? 'checked' : '') + '>' + escapeHTML(h.name) + '</label><span class="habit-date">' + (h.completedOn === todayKey() ? 'Done today' : 'Daily') + '</span><button class="small-icon" data-habit-delete="' + h.id + '" aria-label="Delete habit">×</button></div>').join('') : empty('No daily habits yet', 'Add a repeatable habit you want to practice.')) +
      '</div><form class="inline-add" id="habit-form"><input id="habit-input" maxlength="70" required placeholder="e.g. 20 min learning"><button class="button button-primary">＋ Add habit</button></form></section>';
  }
  function renderNotes() {
    const action = '<button class="button button-primary" data-action="new-note">＋ New note</button>';
    const cards = [...state.notes].sort((a,b) => b.updatedAt - a.updatedAt).map(note => '<article class="note-card"><h3>' + escapeHTML(note.title) + '</h3><p>' + escapeHTML(note.body) + '</p><div class="note-card-foot"><span>' + new Intl.DateTimeFormat('en-IN', { day:'numeric', month:'short' }).format(new Date(note.updatedAt)) + '</span><button class="small-icon" data-delete-note="' + note.id + '" aria-label="Delete note">×</button></div></article>').join('');
    return heading('CLEAR YOUR MIND', 'Notes', 'Ideas, reminders and thoughts — sab ek jagah.', action) +
      '<div class="note-grid">' + (cards || empty('Your page is clear', 'Save a thought before it slips away.')) + '</div>';
  }
  function renderSettings() {
    return heading('YOUR DATA, YOUR CONTROL', 'Settings & backup', 'Choose your look and keep a safe copy of your information.') +
      '<section class="panel settings-stack">' +
      '<div class="settings-row"><div><strong>Appearance</strong><p>Follow your device or choose a theme.</p></div><select id="theme-select"><option value="system" ' + (state.theme === 'system' ? 'selected' : '') + '>System</option><option value="light" ' + (state.theme === 'light' ? 'selected' : '') + '>Light</option><option value="dark" ' + (state.theme === 'dark' ? 'selected' : '') + '>Dark</option></select></div>' +
      '<div class="settings-row"><div><strong>Export backup</strong><p>Download your goals, actions, habits and notes as a JSON file.</p></div><button class="button button-primary" data-action="export">Export JSON</button></div>' +
      '<div class="settings-row"><div><strong>Import backup</strong><p>Restore a previously exported LifeOS JSON file. Existing data will be replaced.</p></div><button class="button button-ghost" data-action="import">Choose file</button></div>' +
      '<div class="settings-row"><div><strong>Install LifeOS</strong><p>Add this app to your device Home Screen for an app-like experience.</p></div><button class="button button-ghost" data-action="install" id="install-button">Install guide</button></div>' +
      '<div class="settings-row"><div><strong>Storage</strong><p>Saved only in this browser on this device. No cloud sync is enabled in this version.</p></div><span class="tag">Local only</span></div>' +
      '<div class="settings-row"><div><strong class="danger-text">Clear all data</strong><p>Delete all LifeOS information stored in this browser. This cannot be undone unless you have a backup.</p></div><button class="button button-ghost danger-text" data-action="clear">Clear data</button></div>' +
      '</section><p class="muted" style="font-size:10px;margin-top:15px">LifeOS MVP · Keep your JSON backup somewhere safe. Clearing browser storage may remove your data.</p>';
  }
  function render() {
    const root = document.getElementById('view-container');
    const views = { home: renderHome, goals: renderGoals, habits: renderHabits, notes: renderNotes, settings: renderSettings };
    root.innerHTML = (views[activeView] || renderHome)();
    const labels = { home:'Overview', goals:'My goals', habits:'Daily actions', notes:'Notes', settings:'Settings' };
    document.getElementById('breadcrumb-current').textContent = labels[activeView] || 'Overview';
    document.querySelectorAll('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === activeView));
  }
  function navigate(view) {
    if (!['home','goals','habits','notes','settings'].includes(view)) return;
    activeView = view;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function addTask(text) {
    state.tasks.push({ id: uid(), text: text.trim(), date: todayKey(), done: false });
    saveState();
    render();
    showToast('Action added.');
  }
  function exportBackup() {
    const payload = { app: 'LifeOS', version: 1, exportedAt: new Date().toISOString(), data: state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lifeos-backup-' + todayKey() + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded.');
  }
  function importBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const data = parsed.data || parsed;
        if (!data || !Array.isArray(data.goals) || !Array.isArray(data.tasks) || !Array.isArray(data.notes)) throw new Error('Invalid backup');
        state = { ...defaultState(), ...data, habits: Array.isArray(data.habits) ? data.habits : [] };
        saveState();
        setTheme(state.theme || 'system');
        render();
        showToast('Backup restored.');
      } catch (error) {
        showToast('That file is not a valid LifeOS backup.');
      }
      document.getElementById('import-file').value = '';
    };
    reader.readAsText(file);
  }
  document.addEventListener('click', event => {
    const viewButton = event.target.closest('[data-view]');
    if (viewButton) { navigate(viewButton.dataset.view); return; }
    const action = event.target.closest('[data-action]');
    if (action) {
      switch (action.dataset.action) {
        case 'new-goal': openGoalDialog(); break;
        case 'new-note': openNoteDialog(); break;
        case 'export': exportBackup(); break;
        case 'import': document.getElementById('import-file').click(); break;
        case 'install': showToast('iPhone: open in Safari → Share → Add to Home Screen.'); break;
        case 'clear':
          if (confirm('Delete all LifeOS data from this browser? Export a backup first if you may need it.')) {
            state = defaultState(); saveState(); setTheme('system'); render(); showToast('All local data cleared.');
          }
          break;
      }
      return;
    }
    const close = event.target.closest('[data-close]');
    if (close) document.getElementById(close.dataset.close).close();
    const edit = event.target.closest('[data-edit-goal]');
    if (edit) openGoalDialog(state.goals.find(g => g.id === edit.dataset.editGoal));
    const delGoal = event.target.closest('[data-delete-goal]');
    if (delGoal && confirm('Delete this goal?')) { state.goals = state.goals.filter(g => g.id !== delGoal.dataset.deleteGoal); saveState(); render(); showToast('Goal deleted.'); }
    const progress = event.target.closest('[data-progress]');
    if (progress) {
      const goal = state.goals.find(g => g.id === progress.dataset.progress);
      if (goal) { goal.progress = Math.min(100, (Number(goal.progress) || 0) + 10); if (goal.progress === 100) goal.done = true; saveState(); render(); showToast('Progress updated to ' + goal.progress + '%.'); }
    }
    const taskDelete = event.target.closest('[data-task-delete]');
    if (taskDelete) { state.tasks = state.tasks.filter(t => t.id !== taskDelete.dataset.taskDelete); saveState(); render(); }
    const noteDelete = event.target.closest('[data-delete-note]');
    if (noteDelete && confirm('Delete this note?')) { state.notes = state.notes.filter(n => n.id !== noteDelete.dataset.deleteNote); saveState(); render(); }
    const habitDelete = event.target.closest('[data-habit-delete]');
    if (habitDelete) { state.habits = state.habits.filter(h => h.id !== habitDelete.dataset.habitDelete); saveState(); render(); }
  });
  document.addEventListener('change', event => {
    const task = event.target.closest('[data-task-toggle]');
    if (task) {
      const item = state.tasks.find(t => t.id === task.dataset.taskToggle);
      if (item) item.done = task.checked;
      saveState(); render();
    }
    const habit = event.target.closest('[data-habit-toggle]');
    if (habit) {
      const item = state.habits.find(h => h.id === habit.dataset.habitToggle);
      if (item) item.completedOn = habit.checked ? todayKey() : '';
      saveState(); render();
    }
    if (event.target.id === 'theme-select') setTheme(event.target.value);
  });
  document.addEventListener('submit', event => {
    if (event.target.id === 'goal-form') {
      event.preventDefault();
      const id = document.getElementById('goal-id').value;
      const existing = state.goals.find(g => g.id === id);
      const goal = {
        id: id || uid(),
        title: document.getElementById('goal-title').value.trim(),
        area: document.getElementById('goal-area').value,
        priority: document.getElementById('goal-priority').value,
        date: document.getElementById('goal-date').value,
        note: document.getElementById('goal-note').value.trim(),
        progress: existing ? Number(existing.progress) || 0 : 0,
        done: false
      };
      if (existing) Object.assign(existing, goal); else state.goals.unshift(goal);
      saveState(); document.getElementById('goal-dialog').close(); navigate('goals'); showToast(existing ? 'Goal updated.' : 'Goal saved.');
    }
    if (event.target.id === 'note-form') {
      event.preventDefault();
      state.notes.unshift({ id: uid(), title: document.getElementById('note-title').value.trim(), body: document.getElementById('note-body').value.trim(), updatedAt: Date.now() });
      saveState(); document.getElementById('note-dialog').close(); navigate('notes'); showToast('Note saved.');
    }
    if (event.target.id === 'task-form' || event.target.id === 'quick-task-form') {
      event.preventDefault();
      const input = event.target.querySelector('input');
      if (input.value.trim()) addTask(input.value);
    }
    if (event.target.id === 'habit-form') {
      event.preventDefault();
      const input = document.getElementById('habit-input');
      if (input.value.trim()) { state.habits.push({ id: uid(), name: input.value.trim(), completedOn: '' }); saveState(); render(); showToast('Habit added.'); }
    }
  });
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    setTheme(current === 'dark' ? 'light' : 'dark');
    render();
  });
  document.getElementById('import-file').addEventListener('change', event => {
    const file = event.target.files && event.target.files[0];
    if (file && confirm('Importing will replace the data currently in this browser. Continue?')) importBackup(file);
    else event.target.value = '';
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (state.theme === 'system') { setTheme('system'); render(); }
  });

  document.getElementById('top-date').textContent = prettyDate();
  setTheme(state.theme || 'system');
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker registration failed:', error)));
  }
})();