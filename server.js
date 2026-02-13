const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Users ───────────────────────────────────────────────
app.get('/api/users', (req, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY name').all();
  res.json(users);
});

app.post('/api/users', (req, res) => {
  const { name, email, grade } = req.body;
  if (!name || !email || !grade) return res.status(400).json({ error: 'name, email, and grade are required' });
  try {
    const info = db.prepare('INSERT INTO users (name, email, grade) VALUES (?, ?, ?)').run(name, email, grade);
    res.status(201).json({ id: info.lastInsertRowid, name, email, grade });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Email already exists' });
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', (req, res) => {
  db.prepare('DELETE FROM study_sessions WHERE user_id = ?').run(req.params.id);
  db.prepare('DELETE FROM homework WHERE user_id = ?').run(req.params.id);
  const info = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ success: true });
});

// ─── Subjects ────────────────────────────────────────────
app.get('/api/subjects', (req, res) => {
  res.json(db.prepare('SELECT * FROM subjects ORDER BY name').all());
});

// ─── Homework ────────────────────────────────────────────
app.get('/api/homework', (req, res) => {
  const { user_id, status } = req.query;
  let sql = `SELECT h.*, u.name as user_name, s.name as subject_name, s.color as subject_color
             FROM homework h
             JOIN users u ON h.user_id = u.id
             JOIN subjects s ON h.subject_id = s.id WHERE 1=1`;
  const params = [];
  if (user_id) { sql += ' AND h.user_id = ?'; params.push(user_id); }
  if (status) { sql += ' AND h.status = ?'; params.push(status); }
  sql += ' ORDER BY h.due_date ASC';
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/homework', (req, res) => {
  const { user_id, subject_id, title, description, due_date, priority } = req.body;
  if (!user_id || !subject_id || !title || !due_date) {
    return res.status(400).json({ error: 'user_id, subject_id, title, and due_date are required' });
  }
  const info = db.prepare(
    'INSERT INTO homework (user_id, subject_id, title, description, due_date, priority) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(user_id, subject_id, title, description || '', due_date, priority || 'medium');
  res.status(201).json({ id: info.lastInsertRowid });
});

app.patch('/api/homework/:id', (req, res) => {
  const { status } = req.body;
  const completed_at = status === 'completed' ? new Date().toISOString().slice(0, 10) : null;
  db.prepare('UPDATE homework SET status = ?, completed_at = COALESCE(?, completed_at) WHERE id = ?')
    .run(status, completed_at, req.params.id);
  res.json({ success: true });
});

// ─── Study Sessions ──────────────────────────────────────
app.get('/api/study-sessions', (req, res) => {
  const { user_id } = req.query;
  let sql = `SELECT ss.*, u.name as user_name, s.name as subject_name, s.color as subject_color
             FROM study_sessions ss
             JOIN users u ON ss.user_id = u.id
             JOIN subjects s ON ss.subject_id = s.id WHERE 1=1`;
  const params = [];
  if (user_id) { sql += ' AND ss.user_id = ?'; params.push(user_id); }
  sql += ' ORDER BY ss.session_date DESC';
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/study-sessions', (req, res) => {
  const { user_id, subject_id, homework_id, duration_minutes, session_date, notes } = req.body;
  if (!user_id || !subject_id || !duration_minutes || !session_date) {
    return res.status(400).json({ error: 'user_id, subject_id, duration_minutes, and session_date are required' });
  }
  const info = db.prepare(
    'INSERT INTO study_sessions (user_id, subject_id, homework_id, duration_minutes, session_date, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(user_id, subject_id, homework_id || null, duration_minutes, session_date, notes || null);
  res.status(201).json({ id: info.lastInsertRowid });
});

// ─── Dashboard Stats ─────────────────────────────────────
app.get('/api/stats/overview', (req, res) => {
  const { user_id } = req.query;
  const where = user_id ? 'WHERE user_id = ?' : '';
  const params = user_id ? [user_id] : [];

  const totalHomework = db.prepare(`SELECT COUNT(*) as count FROM homework ${where}`).get(...params).count;
  const completed = db.prepare(`SELECT COUNT(*) as count FROM homework ${where ? where + ' AND' : 'WHERE'} status = 'completed'`).get(...params).count;
  const pending = db.prepare(`SELECT COUNT(*) as count FROM homework ${where ? where + ' AND' : 'WHERE'} status IN ('pending','in_progress')`).get(...params).count;
  const overdue = db.prepare(`SELECT COUNT(*) as count FROM homework ${where ? where + ' AND' : 'WHERE'} status = 'overdue'`).get(...params).count;

  const totalStudyMinutes = db.prepare(`SELECT COALESCE(SUM(duration_minutes),0) as total FROM study_sessions ${where}`).get(...params).total;
  const avgDaily = db.prepare(`
    SELECT COALESCE(AVG(daily_total),0) as avg FROM (
      SELECT SUM(duration_minutes) as daily_total FROM study_sessions ${where} GROUP BY session_date
    )
  `).get(...params).avg;

  res.json({
    totalHomework, completed, pending, overdue,
    completionRate: totalHomework > 0 ? Math.round((completed / totalHomework) * 100) : 0,
    totalStudyHours: Math.round(totalStudyMinutes / 60 * 10) / 10,
    avgDailyMinutes: Math.round(avgDaily),
  });
});

app.get('/api/stats/study-by-subject', (req, res) => {
  const { user_id } = req.query;
  let sql = `SELECT s.name, s.color, COALESCE(SUM(ss.duration_minutes),0) as total_minutes
             FROM subjects s LEFT JOIN study_sessions ss ON s.id = ss.subject_id`;
  const params = [];
  if (user_id) { sql += ' AND ss.user_id = ?'; params.push(user_id); }
  sql += ' GROUP BY s.id ORDER BY total_minutes DESC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/stats/study-by-day', (req, res) => {
  const { user_id, days } = req.query;
  const numDays = parseInt(days) || 14;
  let sql = `SELECT session_date, SUM(duration_minutes) as total_minutes
             FROM study_sessions WHERE session_date >= date('now', ?)`;
  const params = [`-${numDays} days`];
  if (user_id) { sql += ' AND user_id = ?'; params.push(user_id); }
  sql += ' GROUP BY session_date ORDER BY session_date ASC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/stats/homework-by-status', (req, res) => {
  const { user_id } = req.query;
  let sql = 'SELECT status, COUNT(*) as count FROM homework';
  const params = [];
  if (user_id) { sql += ' WHERE user_id = ?'; params.push(user_id); }
  sql += ' GROUP BY status';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/stats/leaderboard', (req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.name, u.grade,
           COALESCE(SUM(ss.duration_minutes),0) as total_minutes,
           (SELECT COUNT(*) FROM homework h WHERE h.user_id = u.id AND h.status = 'completed') as completed_hw
    FROM users u
    LEFT JOIN study_sessions ss ON u.id = ss.user_id
    GROUP BY u.id
    ORDER BY total_minutes DESC
  `).all();
  res.json(rows);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
