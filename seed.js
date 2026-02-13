const db = require('./db');

// Clear existing data
db.exec('DELETE FROM study_sessions');
db.exec('DELETE FROM homework');
db.exec('DELETE FROM subjects');
db.exec('DELETE FROM users');

// Seed subjects
const subjects = [
  { name: 'Mathematics', color: '#ef4444' },
  { name: 'Science', color: '#22c55e' },
  { name: 'English', color: '#3b82f6' },
  { name: 'History', color: '#f59e0b' },
  { name: 'Computer Science', color: '#8b5cf6' },
  { name: 'Art', color: '#ec4899' },
];

const insertSubject = db.prepare('INSERT INTO subjects (name, color) VALUES (?, ?)');
for (const s of subjects) insertSubject.run(s.name, s.color);

// Seed users
const users = [
  { name: 'Alice Chen', email: 'alice@school.edu', grade: '10th' },
  { name: 'Bob Martinez', email: 'bob@school.edu', grade: '11th' },
  { name: 'Carol Williams', email: 'carol@school.edu', grade: '10th' },
  { name: 'David Kim', email: 'david@school.edu', grade: '12th' },
  { name: 'Emma Johnson', email: 'emma@school.edu', grade: '11th' },
];

const insertUser = db.prepare('INSERT INTO users (name, email, grade) VALUES (?, ?, ?)');
for (const u of users) insertUser.run(u.name, u.email, u.grade);

// Helper to generate dates relative to today
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}
function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

// Seed homework
const homeworkData = [
  { user_id: 1, subject_id: 1, title: 'Algebra Problem Set 5', description: 'Chapter 5 exercises 1-20', due_date: daysFromNow(3), status: 'in_progress', priority: 'high' },
  { user_id: 1, subject_id: 2, title: 'Lab Report: Photosynthesis', description: 'Write up lab observations', due_date: daysFromNow(5), status: 'pending', priority: 'medium' },
  { user_id: 1, subject_id: 3, title: 'Essay: To Kill a Mockingbird', description: '500 word analysis', due_date: daysAgo(1), status: 'completed', priority: 'high', completed_at: daysAgo(2) },
  { user_id: 1, subject_id: 5, title: 'Python Project', description: 'Build a calculator app', due_date: daysFromNow(7), status: 'pending', priority: 'medium' },
  { user_id: 2, subject_id: 1, title: 'Calculus Homework Ch.3', description: 'Derivatives practice', due_date: daysFromNow(2), status: 'in_progress', priority: 'high' },
  { user_id: 2, subject_id: 4, title: 'History Research Paper', description: 'WW2 causes analysis', due_date: daysFromNow(10), status: 'pending', priority: 'low' },
  { user_id: 2, subject_id: 3, title: 'Grammar Exercises', description: 'Pages 45-50', due_date: daysAgo(3), status: 'completed', priority: 'medium', completed_at: daysAgo(4) },
  { user_id: 3, subject_id: 2, title: 'Chemistry Worksheet', description: 'Balancing equations', due_date: daysFromNow(1), status: 'in_progress', priority: 'high' },
  { user_id: 3, subject_id: 6, title: 'Watercolor Painting', description: 'Landscape scene', due_date: daysFromNow(4), status: 'pending', priority: 'low' },
  { user_id: 3, subject_id: 1, title: 'Geometry Proofs', description: 'Prove theorems 5-8', due_date: daysAgo(2), status: 'overdue', priority: 'high' },
  { user_id: 4, subject_id: 5, title: 'Database Design Project', description: 'ER diagram and SQL', due_date: daysFromNow(6), status: 'in_progress', priority: 'high' },
  { user_id: 4, subject_id: 4, title: 'Civil Rights Essay', description: '1000 word essay', due_date: daysAgo(5), status: 'completed', priority: 'medium', completed_at: daysAgo(6) },
  { user_id: 4, subject_id: 1, title: 'Statistics Problem Set', description: 'Probability chapter', due_date: daysFromNow(3), status: 'pending', priority: 'medium' },
  { user_id: 5, subject_id: 2, title: 'Biology Presentation', description: 'Cell division slides', due_date: daysFromNow(2), status: 'in_progress', priority: 'high' },
  { user_id: 5, subject_id: 3, title: 'Book Review: 1984', description: 'Critical analysis', due_date: daysFromNow(8), status: 'pending', priority: 'medium' },
  { user_id: 5, subject_id: 5, title: 'HTML/CSS Website', description: 'Personal portfolio', due_date: daysAgo(1), status: 'completed', priority: 'low', completed_at: daysAgo(1) },
];

const insertHomework = db.prepare(`
  INSERT INTO homework (user_id, subject_id, title, description, due_date, status, priority, completed_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const h of homeworkData) {
  insertHomework.run(h.user_id, h.subject_id, h.title, h.description, h.due_date, h.status, h.priority, h.completed_at || null);
}

// Seed study sessions over the past 14 days
const sessionData = [];
for (let day = 0; day < 14; day++) {
  for (let userId = 1; userId <= 5; userId++) {
    // Each user studies 1-3 subjects per day
    const numSessions = 1 + Math.floor(Math.random() * 3);
    for (let s = 0; s < numSessions; s++) {
      const subjectId = 1 + Math.floor(Math.random() * 6);
      const duration = 15 + Math.floor(Math.random() * 106); // 15-120 min
      sessionData.push({
        user_id: userId,
        subject_id: subjectId,
        duration_minutes: duration,
        session_date: daysAgo(day),
      });
    }
  }
}

const insertSession = db.prepare(`
  INSERT INTO study_sessions (user_id, subject_id, duration_minutes, session_date)
  VALUES (?, ?, ?, ?)
`);
const insertMany = db.transaction((sessions) => {
  for (const s of sessions) {
    insertSession.run(s.user_id, s.subject_id, s.duration_minutes, s.session_date);
  }
});
insertMany(sessionData);

console.log('Database seeded successfully.');
console.log(`  ${subjects.length} subjects`);
console.log(`  ${users.length} users`);
console.log(`  ${homeworkData.length} homework assignments`);
console.log(`  ${sessionData.length} study sessions`);
