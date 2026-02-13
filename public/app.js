// ─── State ────────────────────────────────────────────────
let charts = {};
let users = [];
let subjects = [];

// ─── API helpers ──────────────────────────────────────────
async function api(path, opts) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  return res.json();
}

function getFilter() {
  const v = document.getElementById('userFilter').value;
  return v ? `user_id=${v}` : '';
}

// ─── Bootstrap ────────────────────────────────────────────
async function init() {
  [users, subjects] = await Promise.all([api('/users'), api('/subjects')]);
  populateUserFilter();
  populateFormSelects();
  await refreshAll();
}

function populateUserFilter() {
  const sel = document.getElementById('userFilter');
  sel.innerHTML = '<option value="">All Users</option>' +
    users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
}

function populateFormSelects() {
  const hwUser = document.getElementById('hwUserSelect');
  hwUser.innerHTML = users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
  const hwSubj = document.getElementById('hwSubjectSelect');
  hwSubj.innerHTML = subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
}

// ─── Refresh all data ────────────────────────────────────
async function refreshAll() {
  const f = getFilter();
  const [overview, bySubject, byDay, byStatus, leaderboard, homework] = await Promise.all([
    api('/stats/overview?' + f),
    api('/stats/study-by-subject?' + f),
    api('/stats/study-by-day?' + f),
    api('/stats/homework-by-status?' + f),
    api('/stats/leaderboard'),
    api('/homework?' + f),
  ]);

  updateKPIs(overview);
  renderStudyByDayChart(byDay);
  renderStudyBySubjectChart(bySubject);
  renderHomeworkStatusChart(byStatus);
  renderLeaderboardChart(leaderboard);
  renderHomeworkTable(homework);
  renderUsersTable();
}

// ─── KPIs ─────────────────────────────────────────────────
function updateKPIs(d) {
  document.getElementById('kpiTotal').textContent = d.totalHomework;
  document.getElementById('kpiCompleted').textContent = d.completed;
  document.getElementById('kpiRate').textContent = d.completionRate + '% rate';
  document.getElementById('kpiPending').textContent = d.pending;
  document.getElementById('kpiOverdue').textContent = d.overdue;
  document.getElementById('kpiStudyHours').textContent = d.totalStudyHours;
  document.getElementById('kpiAvgDaily').textContent = d.avgDailyMinutes;
}

// ─── Charts ───────────────────────────────────────────────
const chartDefaults = {
  responsive: true,
  maintainAspectRatio: true,
  plugins: { legend: { labels: { color: '#94a3b8' } } },
  scales: {
    x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(51,65,85,0.5)' } },
    y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(51,65,85,0.5)' } },
  },
};

function destroyChart(name) {
  if (charts[name]) { charts[name].destroy(); delete charts[name]; }
}

function renderStudyByDayChart(data) {
  destroyChart('studyByDay');
  const ctx = document.getElementById('studyByDayChart').getContext('2d');
  charts.studyByDay = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => {
        const date = new Date(d.session_date + 'T00:00:00');
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }),
      datasets: [{
        label: 'Minutes Studied',
        data: data.map(d => d.total_minutes),
        backgroundColor: 'rgba(99,102,241,0.7)',
        borderColor: '#6366f1',
        borderWidth: 1,
        borderRadius: 4,
      }],
    },
    options: { ...chartDefaults, plugins: { ...chartDefaults.plugins, legend: { display: false } } },
  });
}

function renderStudyBySubjectChart(data) {
  destroyChart('studyBySubject');
  const ctx = document.getElementById('studyBySubjectChart').getContext('2d');
  charts.studyBySubject = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(d => d.name),
      datasets: [{
        data: data.map(d => d.total_minutes),
        backgroundColor: data.map(d => d.color),
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'right', labels: { color: '#94a3b8', padding: 12 } },
      },
    },
  });
}

function renderHomeworkStatusChart(data) {
  destroyChart('homeworkStatus');
  const statusColors = { pending: '#f59e0b', in_progress: '#3b82f6', completed: '#22c55e', overdue: '#ef4444' };
  const ctx = document.getElementById('homeworkStatusChart').getContext('2d');
  charts.homeworkStatus = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(d => d.status.replace('_', ' ')),
      datasets: [{
        data: data.map(d => d.count),
        backgroundColor: data.map(d => statusColors[d.status] || '#6366f1'),
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'right', labels: { color: '#94a3b8', padding: 12 } },
      },
    },
  });
}

function renderLeaderboardChart(data) {
  destroyChart('leaderboard');
  const ctx = document.getElementById('leaderboardChart').getContext('2d');
  charts.leaderboard = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => d.name),
      datasets: [
        {
          label: 'Study Hours',
          data: data.map(d => Math.round(d.total_minutes / 60 * 10) / 10),
          backgroundColor: 'rgba(139,92,246,0.7)',
          borderColor: '#8b5cf6',
          borderWidth: 1,
          borderRadius: 4,
        },
        {
          label: 'Completed HW',
          data: data.map(d => d.completed_hw),
          backgroundColor: 'rgba(34,197,94,0.7)',
          borderColor: '#22c55e',
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    },
    options: {
      ...chartDefaults,
      indexAxis: 'y',
    },
  });
}

// ─── Tables ───────────────────────────────────────────────
function renderUsersTable() {
  const tbody = document.querySelector('#usersTable tbody');
  tbody.innerHTML = users.map(u => `
    <tr>
      <td><strong>${esc(u.name)}</strong></td>
      <td>${esc(u.email)}</td>
      <td>${esc(u.grade)}</td>
      <td>${u.created_at ? new Date(u.created_at).toLocaleDateString() : '-'}</td>
      <td><button class="btn btn-sm btn-danger" onclick="deleteUser(${u.id})">Delete</button></td>
    </tr>
  `).join('');
}

function renderHomeworkTable(data) {
  const tbody = document.querySelector('#homeworkTable tbody');
  tbody.innerHTML = data.map(h => `
    <tr>
      <td><strong>${esc(h.title)}</strong><br><small style="color:var(--text-muted)">${esc(h.description || '')}</small></td>
      <td><span class="subject-dot" style="background:${h.subject_color}"></span>${esc(h.subject_name)}</td>
      <td>${esc(h.user_name)}</td>
      <td>${new Date(h.due_date + 'T00:00:00').toLocaleDateString()}</td>
      <td><span class="badge badge-${h.priority}">${h.priority}</span></td>
      <td>
        <select class="status-select" onchange="updateStatus(${h.id}, this.value)" style="width:auto;padding:0.2rem 0.4rem;font-size:0.8rem">
          ${['pending','in_progress','completed','overdue'].map(s =>
            `<option value="${s}" ${s === h.status ? 'selected' : ''}>${s.replace('_',' ')}</option>`
          ).join('')}
        </select>
      </td>
    </tr>
  `).join('');
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ─── Actions ──────────────────────────────────────────────
async function deleteUser(id) {
  if (!confirm('Delete this user and all their data?')) return;
  await api(`/users/${id}`, { method: 'DELETE' });
  users = await api('/users');
  populateUserFilter();
  populateFormSelects();
  await refreshAll();
}

async function updateStatus(id, status) {
  await api(`/homework/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
  await refreshAll();
}

// ─── Modals ───────────────────────────────────────────────
function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }

document.getElementById('addUserBtn').addEventListener('click', () => openModal('userModal'));
document.getElementById('addHomeworkBtn').addEventListener('click', () => openModal('homeworkModal'));

document.getElementById('userForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await api('/users', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd)) });
  e.target.reset();
  closeModal('userModal');
  users = await api('/users');
  populateUserFilter();
  populateFormSelects();
  await refreshAll();
});

document.getElementById('homeworkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await api('/homework', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd)) });
  e.target.reset();
  closeModal('homeworkModal');
  await refreshAll();
});

document.getElementById('userFilter').addEventListener('change', refreshAll);

// ─── Init ─────────────────────────────────────────────────
init();
