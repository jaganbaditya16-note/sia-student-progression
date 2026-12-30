const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('node:fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const XLSX = require('xlsx');

const { db, DB_PATH, UPLOADS_DIR, initSchema, logAudit } = require('./db');
const { seedCoreFramework, seedDemoData } = require('./seed');
const {
  RUBRIC_LEVELS,
  PARTICIPATION_LEVELS,
  getEffectiveWeights,
  getParametersForDimension,
  computeStudentHolisticProfile,
  computeAggregateAnalytics,
  detectStudentsRequiringSupport,
} = require('./scoring');
const {
  JWT_SECRET,
  ALL_ROLES,
  isDepartmentScopedRole,
  requireAuth,
  requireRole,
  getEffectiveDeptFilter,
  canAccessStudent,
} = require('./middleware/auth');
const reportsRouter = require('./routes/reports');
const { generateEntireProgressionReport } = require('./progressionReport');
const { CSV_DATASETS, writeDatasetCsv, syncAllCsvRecords, getCsvCatalog } = require('./csvSync');

initSchema();
seedCoreFramework();
seedDemoData();
syncAllCsvRecords();

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' }));

// Automatically keep disk CSV records in sync after successful data mutations
app.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE'].includes(req.method) && !req.path.startsWith('/api/auth/') && req.path !== '/api/import/preview') {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        try { syncAllCsvRecords(); } catch (e) { console.error('CSV sync error:', e.message); }
      }
    });
  }
  next();
});

// File upload configuration for Evidence Repository
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    cb(null, safeName);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    institution: "The S.I.A. College of Higher Education (Autonomous)",
    timestamp: new Date().toISOString(),
  });
});

// ==================== AUTH & USERS ====================
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  const user = db.prepare(`
    SELECT u.*, d.name as department_name, d.code as department_code
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    WHERE u.username = ? AND u.is_active = 1
  `).get(username);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const payload = {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    department_id: user.department_id,
    department_name: user.department_name,
    student_id: user.student_id || null,
    coordinator_scope: user.coordinator_scope || null,
  };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
  logAudit({ user_id: user.id, username: user.username, role: user.role, action: 'LOGIN', entity_type: 'user', entity_id: user.id });
  res.json({ token, user: payload });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.get('/api/auth/users', requireAuth, requireRole('Administrator', 'Principal', 'IQAC Coordinator', 'HOD / Department Coordinator'), (req, res) => {
  const deptFilter = req.user.role === 'HOD / Department Coordinator' ? req.user.department_id : null;
  const where = deptFilter ? 'WHERE u.department_id = ?' : '';
  const users = db.prepare(`
    SELECT u.id, u.username, u.full_name, u.email, u.role, u.department_id, d.name as department_name, u.is_active, u.created_at
    FROM users u LEFT JOIN departments d ON u.department_id = d.id
    ${where}
    ORDER BY u.id
  `).all(...(deptFilter ? [deptFilter] : []));
  res.json(users);
});

app.post('/api/auth/users', requireAuth, requireRole('Administrator', 'HOD / Department Coordinator'), (req, res) => {
  const { username, full_name, email, password, role, department_id } = req.body || {};
  if (!username || !full_name || !email || !password || !ALL_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Valid username, full_name, email, password, and role are required' });
  }
  let targetDeptId = department_id || null;
  if (req.user.role === 'HOD / Department Coordinator') {
    if (role !== 'Faculty / Mentor') {
      return res.status(403).json({ error: 'HODs can only create Faculty / Mentor accounts' });
    }
    if (department_id && Number(department_id) !== Number(req.user.department_id)) {
      return res.status(403).json({ error: 'HODs can only create mentors within their own department' });
    }
    targetDeptId = req.user.department_id;
  }
  const hash = bcrypt.hashSync(password, 10);
  try {
    const result = db.prepare(`
      INSERT INTO users (username, full_name, email, password_hash, role, department_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(username, full_name, email, hash, role, targetDeptId);
    logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_USER', entity_type: 'user', entity_id: result.lastInsertRowid, details: { username, role, department_id: targetDeptId } });
    res.status(201).json({ id: Number(result.lastInsertRowid), username, full_name, email, role, department_id: targetDeptId });
  } catch (err) {
    res.status(409).json({ error: 'Username or email already exists' });
  }
});

// ==================== METADATA, DIMENSIONS, WEIGHTS & PARAMETERS ====================
app.get('/api/meta/framework', requireAuth, (req, res) => {
  const departments = db.prepare("SELECT * FROM departments WHERE code != 'JC' ORDER BY code").all();
  const programmes = db.prepare(`
    SELECT p.*, d.name as department_name, d.code as department_code
    FROM programmes p JOIN departments d ON p.department_id = d.id
    WHERE p.level IN ('UG', 'PG') AND d.code != 'JC'
    ORDER BY p.level, p.code
  `).all();
  const dimensions = db.prepare('SELECT * FROM dimensions ORDER BY code').all();
  const cohorts = db.prepare('SELECT DISTINCT admission_cohort FROM students ORDER BY admission_cohort DESC').all().map(r => r.admission_cohort);
  const academicYears = db.prepare('SELECT DISTINCT academic_year FROM academic_progression ORDER BY academic_year DESC').all().map(r => r.academic_year);

  res.json({
    departments,
    programmes,
    dimensions,
    cohorts,
    academic_years: academicYears,
    rubric_levels: RUBRIC_LEVELS,
    participation_levels: PARTICIPATION_LEVELS,
    roles: ALL_ROLES,
  });
});

app.get('/api/meta/parameters', requireAuth, (req, res) => {
  const { dimension_code, programme_id } = req.query;
  if (dimension_code) {
    return res.json(getParametersForDimension(dimension_code, programme_id ? Number(programme_id) : null));
  }
  const all = db.prepare('SELECT * FROM dimension_parameters WHERE is_active = 1 ORDER BY dimension_code, id').all();
  res.json(all);
});

app.post('/api/meta/parameters', requireAuth, requireRole('Administrator', 'IQAC Coordinator', 'HOD / Department Coordinator'), (req, res) => {
  const { dimension_code, programme_id, parameter_key, parameter_name, description } = req.body || {};
  if (!dimension_code || !parameter_key || !parameter_name) {
    return res.status(400).json({ error: 'dimension_code, parameter_key, and parameter_name are required' });
  }
  try {
    const r = db.prepare(`
      INSERT INTO dimension_parameters (dimension_code, programme_id, parameter_key, parameter_name, description)
      VALUES (?, ?, ?, ?, ?)
    `).run(dimension_code, programme_id || null, parameter_key, parameter_name, description || '');
    logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_PARAMETER', entity_type: 'dimension_parameter', entity_id: r.lastInsertRowid, details: { dimension_code, parameter_name } });
    res.status(201).json({ id: Number(r.lastInsertRowid), dimension_code, programme_id, parameter_key, parameter_name });
  } catch (err) {
    res.status(409).json({ error: 'Parameter key already exists for this dimension/programme' });
  }
});

app.get('/api/meta/weights', requireAuth, (req, res) => {
  const programmeId = req.query.programme_id ? Number(req.query.programme_id) : null;
  const purpose = req.query.purpose || 'Institutional Holistic';
  res.json(getEffectiveWeights(programmeId, purpose));
});

app.put('/api/meta/weights', requireAuth, requireRole('Administrator', 'IQAC Coordinator'), (req, res) => {
  const { programme_id = null, purpose = 'Institutional Holistic', weights } = req.body || {};
  if (!weights || typeof weights !== 'object') {
    return res.status(400).json({ error: 'weights object is required' });
  }
  const total = Object.values(weights).reduce((s, v) => s + Number(v || 0), 0);
  if (Math.abs(total - 100) > 0.01) {
    return res.status(400).json({ error: `Total weightage must equal 100% (currently ${total}%)` });
  }
  const del = programme_id
    ? db.prepare('DELETE FROM dimension_weights WHERE programme_id = ? AND purpose = ?').run(programme_id, purpose)
    : db.prepare('DELETE FROM dimension_weights WHERE programme_id IS NULL AND purpose = ?').run(purpose);
  void del;

  const ins = db.prepare('INSERT INTO dimension_weights (programme_id, purpose, dimension_code, weight) VALUES (?, ?, ?, ?)');
  for (const [code, val] of Object.entries(weights)) {
    ins.run(programme_id || null, purpose, code, Number(val));
  }
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPDATE_WEIGHTS', entity_type: 'dimension_weights', details: { programme_id, purpose, weights } });
  res.json({ ok: true, weights });
});

// ==================== ANALYTICS DASHBOARD ====================
app.get('/api/analytics/dashboard', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const data = computeAggregateAnalytics({
    academic_year: req.query.academic_year || null,
    programme_id: req.query.programme_id || null,
    department_id: deptId,
    admission_cohort: req.query.admission_cohort || null,
    year_of_study: req.query.year_of_study || null,
  });
  res.json(data);
});

// ==================== STUDENTS & PROFILES ====================
app.get('/api/students', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const { programme_id, admission_cohort, current_year, status, search } = req.query;

  const where = [];
  const params = [];
  if (req.user.role === 'Student') {
    where.push('s.id = ?');
    params.push(req.user.student_id || -1);
  } else if (req.user.role === 'Activity Coordinator') {
    where.push('s.cc_component = ?');
    params.push(req.user.coordinator_scope || '__NONE__');
  }
  if (deptId) { where.push('s.department_id = ?'); params.push(deptId); }
  if (programme_id) { where.push('s.programme_id = ?'); params.push(Number(programme_id)); }
  if (admission_cohort) { where.push('s.admission_cohort = ?'); params.push(admission_cohort); }
  if (current_year) { where.push('s.current_year = ?'); params.push(current_year); }
  if (status) { where.push('s.status = ?'); params.push(status); }
  if (search) {
    where.push('(s.student_code LIKE ? OR s.full_name LIKE ? OR s.email LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const sql = `
    SELECT s.*, p.code as programme_code, p.name as programme_name, d.name as department_name,
           (SELECT cgpa FROM academic_progression ap WHERE ap.student_id = s.id AND ap.cgpa IS NOT NULL ORDER BY ap.semester DESC LIMIT 1) as latest_cgpa,
           (SELECT SUM(backlog_count) FROM academic_progression ap WHERE ap.student_id = s.id) as total_backlogs
    FROM students s
    JOIN programmes p ON s.programme_id = p.id
    JOIN departments d ON s.department_id = d.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY s.admission_cohort DESC, s.student_code ASC
  `;
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/students', requireAuth, requireRole('Administrator', 'Principal', 'IQAC Coordinator', 'Examination Committee', 'HOD / Department Coordinator', 'Data Entry Operator'), (req, res) => {
  const {
    student_code, full_name, email, phone, gender, dob,
    admission_cohort, programme_id, current_year = 'FY', current_semester = 1,
    status = 'Active', hsc_percentage, mentor_id,
  } = req.body || {};

  if (!student_code || !full_name || !admission_cohort || !programme_id) {
    return res.status(400).json({ error: 'student_code, full_name, admission_cohort, and programme_id are required' });
  }
  const prog = db.prepare('SELECT id, department_id FROM programmes WHERE id = ?').get(Number(programme_id));
  if (!prog) return res.status(400).json({ error: 'Invalid programme_id' });
  if (isDepartmentScopedRole(req.user.role) && Number(prog.department_id) !== Number(req.user.department_id)) {
    return res.status(403).json({ error: 'Access denied: cannot register students outside your own department' });
  }

  const dup = db.prepare('SELECT id FROM students WHERE student_code = ?').get(student_code.trim());
  if (dup) return res.status(409).json({ error: `Duplicate student code: ${student_code}` });

  const result = db.prepare(`
    INSERT INTO students (student_code, full_name, email, phone, gender, dob, admission_cohort, programme_id, department_id, current_year, current_semester, status, hsc_percentage, mentor_id, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    student_code.trim(), full_name.trim(), email || null, phone || null, gender || null, dob || null,
    admission_cohort, prog.id, prog.department_id, current_year, Number(current_semester), status,
    hsc_percentage !== undefined && hsc_percentage !== '' ? Number(hsc_percentage) : null,
    mentor_id || null
  );

  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_STUDENT', entity_type: 'student', entity_id: result.lastInsertRowid, details: { student_code, full_name } });
  res.status(201).json({ id: Number(result.lastInsertRowid), student_code, full_name });
});

app.put('/api/students/:id', requireAuth, requireRole('Administrator', 'Principal', 'IQAC Coordinator', 'Examination Committee', 'HOD / Department Coordinator', 'Data Entry Operator'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Student not found' });
  if (!canAccessStudent(req.user, id)) {
    return res.status(403).json({ error: 'Access denied: cannot edit students outside your department' });
  }

  const {
    full_name, email, phone, gender, dob, admission_cohort,
    programme_id, current_year, current_semester, status, hsc_percentage, mentor_id,
  } = req.body || {};

  let deptId = existing.department_id;
  const progId = programme_id ? Number(programme_id) : existing.programme_id;
  if (programme_id && progId !== existing.programme_id) {
    const p = db.prepare('SELECT department_id FROM programmes WHERE id = ?').get(progId);
    if (p) deptId = p.department_id;
  }

  db.prepare(`
    UPDATE students
    SET full_name = ?, email = ?, phone = ?, gender = ?, dob = ?, admission_cohort = ?,
        programme_id = ?, department_id = ?, current_year = ?, current_semester = ?,
        status = ?, hsc_percentage = ?, mentor_id = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    full_name ?? existing.full_name,
    email !== undefined ? email : existing.email,
    phone !== undefined ? phone : existing.phone,
    gender !== undefined ? gender : existing.gender,
    dob !== undefined ? dob : existing.dob,
    admission_cohort ?? existing.admission_cohort,
    progId,
    deptId,
    current_year ?? existing.current_year,
    current_semester !== undefined ? Number(current_semester) : existing.current_semester,
    status ?? existing.status,
    hsc_percentage !== undefined ? (hsc_percentage === '' || hsc_percentage === null ? null : Number(hsc_percentage)) : existing.hsc_percentage,
    mentor_id !== undefined ? mentor_id : existing.mentor_id,
    id
  );
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPDATE_STUDENT', entity_type: 'student', entity_id: id });
  res.json({ ok: true });
});

app.get('/api/students/:id/profile', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessStudent(req.user, id)) {
    return res.status(403).json({ error: 'Access denied for this student profile' });
  }
  const holistic = computeStudentHolisticProfile(id);
  if (!holistic) return res.status(404).json({ error: 'Student not found' });

  const progression = db.prepare(`
    SELECT ap.*, p.code as programme_code, p.name as programme_name
    FROM academic_progression ap
    JOIN programmes p ON ap.programme_id = p.id
    WHERE ap.student_id = ?
    ORDER BY ap.academic_year, ap.semester
  `).all(id);
  const activities = db.prepare('SELECT * FROM cocurricular_activities WHERE student_id = ? ORDER BY activity_date DESC').all(id);
  const research = db.prepare('SELECT * FROM research_projects WHERE student_id = ? ORDER BY academic_year DESC').all(id);
  const career = db.prepare('SELECT * FROM career_outcomes WHERE student_id = ? ORDER BY academic_year DESC').all(id);
  const evidence = db.prepare('SELECT * FROM evidence_files WHERE student_id = ? AND is_public_approved = 1 ORDER BY uploaded_at DESC').all(id);
  const interventions = db.prepare('SELECT * FROM interventions WHERE student_id = ? ORDER BY intervention_date DESC').all(id);
  const attendance = db.prepare('SELECT * FROM attendance_records WHERE student_id = ? ORDER BY academic_year DESC, semester DESC').all(id);
  const skills = db.prepare('SELECT * FROM student_skills WHERE student_id = ? ORDER BY proficiency_pct DESC').all(id);
  const assessmentLog = db.prepare(`
    SELECT a.id, a.dimension_code, dp.parameter_name, a.stage, a.academic_year, a.score, a.is_na,
           a.assessor_type, COALESCE(a.assessor_name, u.full_name, 'Institutional Faculty') as assessor_name,
           COALESCE(a.assessor_role, u.role, a.assessor_type) as assessor_role, a.remarks, a.assessed_at
    FROM assessments a
    JOIN dimension_parameters dp ON a.parameter_id = dp.id
    LEFT JOIN users u ON a.assessor_id = u.id
    WHERE a.student_id = ?
    ORDER BY a.assessed_at DESC
    LIMIT 60
  `).all(id);

  res.json({
    ...holistic,
    academic_progression: progression,
    cocurricular_activities: activities,
    research_projects: research,
    career_outcomes: career,
    evidence_files: evidence,
    interventions,
    attendance_records: attendance,
    student_skills: skills,
    assessment_log: assessmentLog,
  });
});

// ==================== STUDENT CV / RESUME GENERATOR ====================
app.get('/api/students/:id/cv', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessStudent(req.user, id)) {
    return res.status(403).json({ error: 'Access denied for this student CV' });
  }
  const holistic = computeStudentHolisticProfile(id);
  if (!holistic) return res.status(404).json({ error: 'Student not found' });

  const st = holistic.student;
  const progression = db.prepare(`
    SELECT ap.*, p.code as programme_code, p.name as programme_name, p.level as programme_level
    FROM academic_progression ap
    JOIN programmes p ON ap.programme_id = p.id
    WHERE ap.student_id = ?
    ORDER BY ap.academic_year DESC, ap.semester DESC
  `).all(id);
  const skills = db.prepare('SELECT * FROM student_skills WHERE student_id = ? ORDER BY proficiency_pct DESC').all(id);
  const projects = db.prepare('SELECT * FROM research_projects WHERE student_id = ? ORDER BY academic_year DESC').all(id);
  const career = db.prepare('SELECT * FROM career_outcomes WHERE student_id = ? ORDER BY academic_year DESC').all(id);
  const activities = db.prepare('SELECT * FROM cocurricular_activities WHERE student_id = ? ORDER BY participation_level DESC, activity_date DESC').all(id);

  const latestCgpa = progression.find(p => p.cgpa !== null)?.cgpa ?? null;
  const softDim = holistic.dimensions.find(d => d.code === 'C');
  const personalDim = holistic.dimensions.find(d => d.code === 'G');
  const softStrengths = [
    ...(softDim?.parameters || []).filter(p => (p.exit_score || p.periodic_score || p.entry_score || 0) >= 3.5).map(p => p.parameter_name),
    ...(personalDim?.parameters || []).filter(p => (p.exit_score || p.periodic_score || p.entry_score || 0) >= 3.5).map(p => p.parameter_name),
  ].slice(0, 6);

  const targetRole = skills.find(s => s.target_role)?.target_role || career.find(c => c.career_pathway)?.career_pathway || null;

  res.json({
    institution: {
      name: "The S.I.A. College of Higher Education (Autonomous)",
      affiliation: "Affiliated to University of Mumbai • Reaccredited B+ by NAAC • Dombivli East",
    },
    header: {
      full_name: st.full_name,
      student_code: st.student_code,
      programme_name: st.programme_name,
      programme_code: st.programme_code,
      department_name: st.department_name,
      current_year: st.current_year,
      status: st.status,
      email: st.email || null,
      phone: st.phone || null,
    },
    summary: {
      target_role: targetRole,
      latest_cgpa: latestCgpa,
      hsc_percentage: st.hsc_percentage,
      holistic_index: holistic.holistic_index,
      admission_cohort: st.admission_cohort,
    },
    education: [
      {
        title: `${st.programme_name} (${st.programme_code})`,
        institution: "The S.I.A. College of Higher Education (Autonomous)",
        period: `${st.admission_cohort} – Present (${st.current_year}, Sem ${st.current_semester})`,
        score: latestCgpa !== null ? `CGPA: ${latestCgpa} / 10` : 'In Progress',
      },
      ...(st.hsc_percentage !== null ? [{
        title: 'Higher Secondary / Entry Qualification (12th / Equivalent)',
        institution: 'Prior Qualifying Board',
        period: `Prior to ${st.admission_cohort}`,
        score: `Percentage: ${st.hsc_percentage}%`,
      }] : []),
    ],
    skills: skills.map(s => ({
      skill_name: s.skill_name,
      skill_group: s.skill_group,
      proficiency_pct: s.proficiency_pct,
      evidence_type: s.evidence_type,
      evidence_details: s.evidence_details,
    })),
    projects: projects.map(p => ({
      title: p.title,
      project_type: p.project_type,
      academic_year: p.academic_year,
      stage: p.stage,
      domain: p.domain,
      guide_name: p.guide_name,
      status: p.status,
      publication_details: p.publication_details,
    })),
    internships_and_certifications: career.map(c => ({
      academic_year: c.academic_year,
      stage: c.stage,
      internship_company: c.internship_company,
      internship_duration: c.internship_duration,
      certifications: c.certifications,
      outcome_category: c.outcome_category,
      organization_or_institution: c.organization_or_institution,
    })),
    leadership_and_cocurricular: activities.map(a => ({
      activity_name: a.activity_name,
      category: a.category,
      academic_year: a.academic_year,
      participation_label: a.participation_label,
      role_of_student: a.role_of_student,
      achievement: a.achievement,
    })),
    interpersonal_competencies: softStrengths,
    generated_at: new Date().toISOString(),
  });
});

// ==================== ENTIRE STUDENT PROGRESSION REPORT (16-STEP AUDITABLE JSON) ====================
app.get('/api/students/:id/progression-report', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessStudent(req.user, id)) {
    return res.status(403).json({ error: 'Access denied for this student progression report' });
  }
  const audience = req.user.role === 'Student' ? 'student' : (req.query.audience || 'mentor');
  const report = generateEntireProgressionReport(id, { audience });
  if (!report) return res.status(404).json({ error: 'Student not found' });
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'GENERATE_PROGRESSION_REPORT', entity_type: 'student', entity_id: id, details: { audience } });
  res.json(report);
});

app.post('/api/students/:id/subjects', requireAuth, (req, res) => {
  const sid = Number(req.params.id);
  const b = req.body || {};
  if (!b.academic_year || !b.semester || !b.subject_code || !b.subject_name) {
    return res.status(400).json({ error: 'academic_year, semester, subject_code, and subject_name are required' });
  }
  const r = db.prepare(`
    INSERT INTO subject_records (
      student_id, academic_year, semester, subject_code, subject_name, subject_type, category,
      internal_marks, internal_max, external_marks, external_max, total_marks, total_max,
      grade, grade_points, credits, attempts, result_status, class_avg_marks,
      unit_test_pct, mid_sem_pct, end_sem_pct, practical_exam_pct, journal_pct, viva_pct, lab_attendance_pct, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    sid, b.academic_year, Number(b.semester), b.subject_code, b.subject_name,
    b.subject_type || 'theory', b.category || 'core',
    b.internal_marks ?? null, b.internal_max ?? 25, b.external_marks ?? null, b.external_max ?? 75,
    b.total_marks ?? null, b.total_max ?? 100, b.grade || null, b.grade_points ?? null,
    Number(b.credits || 4), Number(b.attempts || 1), b.result_status || 'Pass', b.class_avg_marks ?? null,
    b.unit_test_pct ?? null, b.mid_sem_pct ?? null, b.end_sem_pct ?? null,
    b.practical_exam_pct ?? null, b.journal_pct ?? null, b.viva_pct ?? null, b.lab_attendance_pct ?? null
  );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.post('/api/students/:id/attendance', requireAuth, requireRole('Administrator', 'Principal', 'IQAC Coordinator', 'Examination Committee', 'HOD / Department Coordinator', 'Faculty / Mentor', 'Data Entry Operator'), (req, res) => {
  const sid = Number(req.params.id);
  if (!canAccessStudent(req.user, sid)) {
    return res.status(403).json({ error: 'Access denied: cannot update attendance outside your department' });
  }
  const { academic_year, semester, overall_pct, theory_pct = null, practical_pct = null, shortage_flag = 0, detention_flag = 0 } = req.body || {};
  if (!academic_year || !semester || overall_pct === undefined) {
    return res.status(400).json({ error: 'academic_year, semester, and overall_pct are required' });
  }
  const pct = Number(overall_pct);
  const autoShortage = pct < 75 ? 1 : (shortage_flag ? 1 : 0);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO attendance_records (student_id, academic_year, semester, overall_pct, theory_pct, practical_pct, shortage_flag, detention_flag, updated_by_id, updated_by_name, updated_by_role, updated_at, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(student_id, academic_year, semester) DO UPDATE SET
      overall_pct = excluded.overall_pct, theory_pct = excluded.theory_pct, practical_pct = excluded.practical_pct,
      shortage_flag = excluded.shortage_flag, detention_flag = excluded.detention_flag,
      updated_by_id = excluded.updated_by_id, updated_by_name = excluded.updated_by_name,
      updated_by_role = excluded.updated_by_role, updated_at = excluded.updated_at
  `).run(sid, academic_year, Number(semester), pct, theory_pct, practical_pct, autoShortage, detention_flag ? 1 : 0, req.user.id, req.user.full_name, req.user.role, now);
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPDATE_ATTENDANCE', entity_type: 'attendance_records', entity_id: sid, details: { academic_year, semester, overall_pct: pct } });
  res.json({ ok: true, updated_by_name: req.user.full_name, updated_at: now });
});

app.post('/api/students/:id/skills', requireAuth, requireRole('Administrator', 'IQAC Coordinator', 'HOD / Department Coordinator', 'Faculty / Mentor'), (req, res) => {
  const sid = Number(req.params.id);
  if (!canAccessStudent(req.user, sid)) {
    return res.status(403).json({ error: 'Access denied: cannot rate skills outside your department' });
  }
  const { skill_name, skill_group = 'Technical', proficiency_pct, evidence_type = 'faculty_evaluated', evidence_details = '', target_role = '', remarks = '' } = req.body || {};
  if (!skill_name || proficiency_pct === undefined) {
    return res.status(400).json({ error: 'skill_name and proficiency_pct are required' });
  }
  const now = new Date().toISOString();
  const r = db.prepare(`
    INSERT INTO student_skills (student_id, skill_name, skill_group, proficiency_pct, evidence_type, evidence_details, target_role, remarks, updated_by_id, updated_by_name, updated_by_role, updated_at, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(sid, skill_name, skill_group, Number(proficiency_pct), evidence_type, evidence_details, target_role, remarks, req.user.id, req.user.full_name, req.user.role, now);
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'RATE_SKILL', entity_type: 'student_skills', entity_id: sid, details: { skill_name, proficiency_pct } });
  res.status(201).json({ id: Number(r.lastInsertRowid), updated_by_name: req.user.full_name, updated_at: now });
});

app.put('/api/students/:id/skills/:skillId', requireAuth, requireRole('Administrator', 'IQAC Coordinator', 'HOD / Department Coordinator', 'Faculty / Mentor'), (req, res) => {
  const sid = Number(req.params.id);
  const skillId = Number(req.params.skillId);
  if (!canAccessStudent(req.user, sid)) {
    return res.status(403).json({ error: 'Access denied: cannot update skills outside your department' });
  }
  const { proficiency_pct, evidence_type, evidence_details, remarks } = req.body || {};
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE student_skills
    SET proficiency_pct = COALESCE(?, proficiency_pct),
        evidence_type = COALESCE(?, evidence_type),
        evidence_details = COALESCE(?, evidence_details),
        remarks = COALESCE(?, remarks),
        updated_by_id = ?, updated_by_name = ?, updated_by_role = ?, updated_at = ?
    WHERE id = ? AND student_id = ?
  `).run(
    proficiency_pct !== undefined ? Number(proficiency_pct) : null,
    evidence_type ?? null,
    evidence_details ?? null,
    remarks ?? null,
    req.user.id, req.user.full_name, req.user.role, now, skillId, sid
  );
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPDATE_SKILL', entity_type: 'student_skills', entity_id: sid, details: { skillId, proficiency_pct } });
  res.json({ ok: true, updated_by_name: req.user.full_name, updated_at: now });
});

// ==================== HISTORICAL ACADEMIC PROGRESSION ====================
app.get('/api/progression', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const { student_id, academic_year, admission_cohort, programme_id } = req.query;
  const where = [];
  const params = [];
  if (req.user.role === 'Student') {
    where.push('s.id = ?');
    params.push(req.user.student_id || -1);
  } else if (req.user.role === 'Activity Coordinator') {
    where.push('s.cc_component = ?');
    params.push(req.user.coordinator_scope || '__NONE__');
  }
  if (deptId) { where.push('s.department_id = ?'); params.push(deptId); }
  if (student_id) { where.push('ap.student_id = ?'); params.push(Number(student_id)); }
  if (academic_year) { where.push('ap.academic_year = ?'); params.push(academic_year); }
  if (admission_cohort) { where.push('ap.admission_cohort = ?'); params.push(admission_cohort); }
  if (programme_id) { where.push('ap.programme_id = ?'); params.push(Number(programme_id)); }

  const rows = db.prepare(`
    SELECT ap.*, s.student_code, s.full_name, p.code as programme_code, p.name as programme_name
    FROM academic_progression ap
    JOIN students s ON ap.student_id = s.id
    JOIN programmes p ON ap.programme_id = p.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ap.academic_year DESC, s.student_code, ap.semester
  `).all(...params);
  res.json(rows);
});

app.post('/api/progression', requireAuth, requireRole('Administrator', 'Examination Committee', 'IQAC Coordinator', 'HOD / Department Coordinator', 'Data Entry Operator'), (req, res) => {
  const {
    student_id, academic_year, year_of_study, semester,
    sgpa, cgpa, marks_percentage, credits_earned = 0, credits_required = 20,
    result_status = 'Pass', promotion_status = 'Promoted',
    backlog_count = 0, backlogs_cleared = 0,
    discontinuation_status = 'None', transfer_status = 'None',
    graduation_status = 'Not Graduated', completion_year = null, remarks = null,
  } = req.body || {};

  if (!student_id || !academic_year || !year_of_study || !semester) {
    return res.status(400).json({ error: 'student_id, academic_year, year_of_study, and semester are required' });
  }
  if (!canAccessStudent(req.user, student_id)) {
    return res.status(403).json({ error: 'Access denied: cannot modify progression outside your department' });
  }
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(student_id));
  if (!student) return res.status(404).json({ error: 'Student not found' });

  const stmt = db.prepare(`
    INSERT INTO academic_progression (
      student_id, admission_cohort, academic_year, programme_id, year_of_study, semester,
      sgpa, cgpa, marks_percentage, credits_earned, credits_required, result_status,
      promotion_status, backlog_count, backlogs_cleared, discontinuation_status,
      transfer_status, graduation_status, completion_year, remarks, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(student_id, academic_year, semester) DO UPDATE SET
      year_of_study = excluded.year_of_study,
      sgpa = excluded.sgpa,
      cgpa = excluded.cgpa,
      marks_percentage = excluded.marks_percentage,
      credits_earned = excluded.credits_earned,
      credits_required = excluded.credits_required,
      result_status = excluded.result_status,
      promotion_status = excluded.promotion_status,
      backlog_count = excluded.backlog_count,
      backlogs_cleared = excluded.backlogs_cleared,
      discontinuation_status = excluded.discontinuation_status,
      transfer_status = excluded.transfer_status,
      graduation_status = excluded.graduation_status,
      completion_year = excluded.completion_year,
      remarks = excluded.remarks
  `);

  stmt.run(
    student.id, student.admission_cohort, academic_year, student.programme_id, year_of_study, Number(semester),
    sgpa !== null && sgpa !== '' && sgpa !== undefined ? Number(sgpa) : null,
    cgpa !== null && cgpa !== '' && cgpa !== undefined ? Number(cgpa) : null,
    marks_percentage !== null && marks_percentage !== '' && marks_percentage !== undefined ? Number(marks_percentage) : null,
    Number(credits_earned), Number(credits_required), result_status, promotion_status,
    Number(backlog_count), Number(backlogs_cleared), discontinuation_status, transfer_status,
    graduation_status, completion_year, remarks
  );

  // Sync student's current year/status if graduated/discontinued/transferred
  let newStatus = student.status;
  let newYear = year_of_study;
  if (graduation_status === 'Graduated' || promotion_status === 'Graduated') {
    newStatus = 'Graduated';
    newYear = 'Graduated';
  } else if (promotion_status === 'Discontinued') {
    newStatus = 'Discontinued';
  } else if (promotion_status === 'Transferred') {
    newStatus = 'Transferred';
  } else if (promotion_status === 'Repeated') {
    newStatus = 'Repeating';
  }
  db.prepare(`UPDATE students SET current_year = ?, current_semester = ?, status = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(newYear, Number(semester), newStatus, student.id);

  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPSERT_PROGRESSION', entity_type: 'academic_progression', entity_id: student.id, details: { academic_year, semester, sgpa, result_status } });
  res.json({ ok: true });
});

// ==================== 8-DIMENSION ASSESSMENTS ====================
app.get('/api/assessments', requireAuth, (req, res) => {
  const { student_id, dimension_code, stage, academic_year } = req.query;
  const where = [];
  const params = [];
  if (req.user.role === 'Student') {
    where.push('a.student_id = ?');
    params.push(req.user.student_id || -1);
  } else if (isDepartmentScopedRole(req.user.role) && req.user.department_id) {
    where.push('s.department_id = ?');
    params.push(req.user.department_id);
  }
  if (student_id) { where.push('a.student_id = ?'); params.push(Number(student_id)); }
  if (dimension_code) { where.push('a.dimension_code = ?'); params.push(dimension_code); }
  if (stage) { where.push('a.stage = ?'); params.push(stage); }
  if (academic_year) { where.push('a.academic_year = ?'); params.push(academic_year); }

  const rows = db.prepare(`
    SELECT a.*, s.student_code, s.full_name, s.department_id as student_department_id, dp.parameter_name, dp.parameter_key
    FROM assessments a
    JOIN students s ON a.student_id = s.id
    JOIN dimension_parameters dp ON a.parameter_id = dp.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY a.assessed_at DESC
  `).all(...params);
  res.json(rows);
});

app.post('/api/assessments/bulk', requireAuth, (req, res) => {
  const { student_id, dimension_code, academic_year, semester = null, stage, assessor_type = 'Faculty', scores } = req.body || {};
  if (!canAccessStudent(req.user, student_id)) {
    return res.status(403).json({ error: 'Access denied: cannot assess students outside your scope' });
  }
  if (req.user.role === 'Student') {
    if (assessor_type !== 'Self' || dimension_code !== 'H') {
      return res.status(403).json({ error: 'Students cannot score their own skills or personal development. Only Mentors and HODs can evaluate Dimensions A-G.' });
    }
  } else if (dimension_code === 'H' && req.user.role !== 'Administrator') {
    return res.status(403).json({ error: 'Student Satisfaction feedback (Dimension H) can only be submitted by students. Staff and HODs have read-only access (HODs may delete inappropriate entries).' });
  }
  if (!student_id || !dimension_code || !academic_year || !stage || !Array.isArray(scores)) {
    return res.status(400).json({ error: 'student_id, dimension_code, academic_year, stage, and scores[] are required' });
  }
  const ins = db.prepare(`
    INSERT INTO assessments (student_id, dimension_code, parameter_id, academic_year, semester, stage, assessor_type, assessor_id, assessor_name, assessor_role, score, is_na, remarks, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);
  let saved = 0;
  for (const item of scores) {
    if (item.is_na) {
      ins.run(Number(student_id), dimension_code, Number(item.parameter_id), academic_year, semester ? Number(semester) : null, stage, assessor_type, req.user.id, req.user.full_name, req.user.role, null, 1, item.remarks || null);
      saved++;
    } else if (item.score !== null && item.score !== undefined && item.score !== '') {
      const numScore = Number(item.score);
      if (numScore < 1 || numScore > 5) {
        return res.status(400).json({ error: 'Score must be between 1 and 5 or marked N/A' });
      }
      ins.run(Number(student_id), dimension_code, Number(item.parameter_id), academic_year, semester ? Number(semester) : null, stage, assessor_type, req.user.id, req.user.full_name, req.user.role, numScore, 0, item.remarks || null);
      saved++;
    }
  }
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'RECORD_ASSESSMENT', entity_type: 'assessments', entity_id: student_id, details: { dimension_code, stage, saved, assessor_name: req.user.full_name } });
  res.status(201).json({ ok: true, saved, assessor_name: req.user.full_name });
});

app.delete('/api/assessments/:id', requireAuth, requireRole('HOD / Department Coordinator', 'Administrator'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`
    SELECT a.*, s.department_id as student_department_id
    FROM assessments a JOIN students s ON a.student_id = s.id
    WHERE a.id = ?
  `).get(id);
  if (!row) return res.status(404).json({ error: 'Feedback/assessment record not found' });
  if (row.dimension_code !== 'H') {
    return res.status(403).json({ error: 'Only Student Satisfaction (Dimension H) feedback entries can be deleted here' });
  }
  if (req.user.role === 'HOD / Department Coordinator' && Number(row.student_department_id) !== Number(req.user.department_id)) {
    return res.status(403).json({ error: 'HODs can only delete feedback within their own department' });
  }
  db.prepare('DELETE FROM assessments WHERE id = ?').run(id);
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'DELETE_SATISFACTION_FEEDBACK', entity_type: 'assessments', entity_id: id, details: { student_id: row.student_id, parameter_id: row.parameter_id } });
  res.json({ ok: true });
});

// ==================== CO-CURRICULAR (DIM D) & CC RISK TRACKING ====================
app.get('/api/cocurricular/cc-status', requireAuth, (req, res) => {
  const where = ["s.status = 'Active'"];
  const params = [];
  if (req.user.role === 'Student') {
    where.push('s.id = ?');
    params.push(req.user.student_id || -1);
  } else if (req.user.role === 'Activity Coordinator') {
    where.push('s.cc_component = ?');
    params.push(req.user.coordinator_scope || '__NONE__');
  } else if (isDepartmentScopedRole(req.user.role) && req.user.department_id) {
    where.push('s.department_id = ?');
    params.push(req.user.department_id);
  }

  const rows = db.prepare(`
    SELECT s.id as student_id, s.student_code, s.full_name, p.code as programme_code,
           d.name as department_name, s.current_year,
           COALESCE(s.cc_component, 'Unassigned') as cc_component,
           COALESCE(s.cc_required_activities, 3) as required_activities,
           (SELECT COUNT(*) FROM cocurricular_activities ca WHERE ca.student_id = s.id) as completed_activities
    FROM students s
    JOIN programmes p ON s.programme_id = p.id
    JOIN departments d ON s.department_id = d.id
    WHERE ${where.join(' AND ')}
    ORDER BY completed_activities ASC, s.student_code ASC
  `).all(...params);

  res.json(rows.map(r => ({
    ...r,
    at_risk: r.completed_activities < r.required_activities,
    shortfall: Math.max(0, r.required_activities - r.completed_activities),
  })));
});

app.get('/api/cocurricular', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const where = [];
  const params = [];
  if (req.user.role === 'Activity Coordinator') {
    where.push('s.cc_component = ?');
    params.push(req.user.coordinator_scope || '__NONE__');
  } else if (deptId) {
    where.push('s.department_id = ?');
    params.push(deptId);
  }
  const rows = db.prepare(`
    SELECT ca.*, s.student_code, s.full_name, s.cc_component, p.code as programme_code
    FROM cocurricular_activities ca
    JOIN students s ON ca.student_id = s.id
    JOIN programmes p ON s.programme_id = p.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ca.activity_date DESC
  `).all(...params);
  res.json(rows);
});

app.post('/api/cocurricular', requireAuth, (req, res) => {
  const { student_id, activity_name, category, activity_date, academic_year, organising_department, participation_level, role_of_student, achievement, faculty_coordinator, evidence_id } = req.body || {};
  if (!student_id || !activity_name || !category || !activity_date || !academic_year || !participation_level) {
    return res.status(400).json({ error: 'Missing required co-curricular activity fields' });
  }
  if (!canAccessStudent(req.user, student_id)) {
    return res.status(403).json({ error: 'Access denied for this student' });
  }
  const lvl = PARTICIPATION_LEVELS.find(l => l.level === Number(participation_level));
  if (!lvl) return res.status(400).json({ error: 'Invalid participation_level (1-9)' });

  const r = db.prepare(`
    INSERT INTO cocurricular_activities (student_id, activity_name, category, activity_date, academic_year, organising_department, participation_level, participation_label, role_of_student, achievement, faculty_coordinator, evidence_id, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(Number(student_id), activity_name, category, activity_date, academic_year, organising_department || null, lvl.level, lvl.label, role_of_student || null, achievement || null, faculty_coordinator || null, evidence_id || null);

  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_COCURRICULAR', entity_type: 'cocurricular', entity_id: r.lastInsertRowid });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// ==================== RESEARCH & INNOVATION (DIM E) ====================
app.get('/api/research', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const where = deptId ? 'WHERE s.department_id = ?' : '';
  const rows = db.prepare(`
    SELECT rp.*, s.student_code, s.full_name, p.code as programme_code
    FROM research_projects rp
    JOIN students s ON rp.student_id = s.id
    JOIN programmes p ON s.programme_id = p.id
    ${where}
    ORDER BY rp.created_at DESC
  `).all(...(deptId ? [deptId] : []));
  res.json(rows);
});

app.post('/api/research', requireAuth, (req, res) => {
  const { student_id, title, project_type, academic_year, stage, domain, guide_name, rubric_score, innovation_score, status = 'In Progress', publication_details, evidence_id } = req.body || {};
  if (!student_id || !title || !project_type || !academic_year || !stage) {
    return res.status(400).json({ error: 'student_id, title, project_type, academic_year, and stage are required' });
  }
  if (!canAccessStudent(req.user, student_id)) {
    return res.status(403).json({ error: 'Access denied for this student' });
  }
  const r = db.prepare(`
    INSERT INTO research_projects (student_id, title, project_type, academic_year, stage, domain, guide_name, rubric_score, innovation_score, status, publication_details, evidence_id, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    Number(student_id), title, project_type, academic_year, stage, domain || null, guide_name || null,
    rubric_score ? Number(rubric_score) : null, innovation_score ? Number(innovation_score) : null,
    status, publication_details || null, evidence_id || null
  );
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_RESEARCH', entity_type: 'research_projects', entity_id: r.lastInsertRowid });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// ==================== CAREER READINESS & OUTCOMES (DIM F) ====================
app.get('/api/career', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const where = deptId ? 'WHERE s.department_id = ?' : '';
  const rows = db.prepare(`
    SELECT co.*, s.student_code, s.full_name, p.code as programme_code
    FROM career_outcomes co
    JOIN students s ON co.student_id = s.id
    JOIN programmes p ON s.programme_id = p.id
    ${where}
    ORDER BY co.created_at DESC
  `).all(...(deptId ? [deptId] : []));
  res.json(rows);
});

app.post('/api/career', requireAuth, (req, res) => {
  const {
    student_id, academic_year, stage, career_pathway, internship_company, internship_duration,
    certifications, competitive_exam_prep, higher_ed_applied, outcome_category = 'In Progress',
    organization_or_institution, package_or_details, is_multiple_outcome = 0, evidence_id,
  } = req.body || {};
  if (!student_id || !academic_year || !stage) {
    return res.status(400).json({ error: 'student_id, academic_year, and stage are required' });
  }
  if (!canAccessStudent(req.user, student_id)) {
    return res.status(403).json({ error: 'Access denied for this student' });
  }
  const r = db.prepare(`
    INSERT INTO career_outcomes (student_id, academic_year, stage, career_pathway, internship_company, internship_duration, certifications, competitive_exam_prep, higher_ed_applied, outcome_category, organization_or_institution, package_or_details, is_multiple_outcome, evidence_id, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    Number(student_id), academic_year, stage, career_pathway || null, internship_company || null,
    internship_duration || null, certifications || null, competitive_exam_prep || null,
    higher_ed_applied || null, outcome_category, organization_or_institution || null,
    package_or_details || null, is_multiple_outcome ? 1 : 0, evidence_id || null
  );
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_CAREER_OUTCOME', entity_type: 'career_outcomes', entity_id: r.lastInsertRowid });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// ==================== EVIDENCE REPOSITORY ====================
// ==================== EVIDENCE REPOSITORY & MULTI-LEVEL VERIFICATION ====================
const VALID_DOC_CATEGORIES = ['General', 'NSS', 'DLLE', 'Cultural', 'Sports', 'Programme'];

app.get('/api/evidence', requireAuth, (req, res) => {
  const { dimension_code, student_id, academic_year, verification_status, approved_only } = req.query;
  const where = [];
  const params = [];
  if (req.user.role === 'Student') {
    where.push('ef.student_id = ?');
    params.push(req.user.student_id || -1);
  } else if (req.user.role === 'Activity Coordinator') {
    where.push('ef.coordinator_scope = ?');
    params.push(req.user.coordinator_scope || '__NONE__');
  } else if (isDepartmentScopedRole(req.user.role) && req.user.department_id) {
    where.push('s.department_id = ?');
    params.push(req.user.department_id);
  }
  if (dimension_code) { where.push('ef.dimension_code = ?'); params.push(dimension_code); }
  if (student_id) { where.push('ef.student_id = ?'); params.push(Number(student_id)); }
  if (academic_year) { where.push('ef.academic_year = ?'); params.push(academic_year); }
  if (verification_status) { where.push('ef.verification_status = ?'); params.push(verification_status); }
  if (approved_only === 'true') { where.push('ef.is_public_approved = 1'); }

  const rows = db.prepare(`
    SELECT ef.*, s.student_code, s.full_name, s.department_id as student_department_id, p.code as programme_code
    FROM evidence_files ef
    LEFT JOIN students s ON ef.student_id = s.id
    LEFT JOIN programmes p ON s.programme_id = p.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ef.uploaded_at DESC
  `).all(...params);
  res.json(rows);
});

app.post('/api/evidence', requireAuth, upload.single('file'), (req, res) => {
  const { title, student_id, dimension_code, parameter_id, academic_year, description, doc_category = 'General' } = req.body || {};
  if (!title || !academic_year || !req.file) {
    return res.status(400).json({ error: 'title, academic_year, and file are required' });
  }
  const category = VALID_DOC_CATEGORIES.includes(doc_category) ? doc_category : 'General';
  const effectiveStudentId = req.user.role === 'Student'
    ? req.user.student_id
    : (student_id ? Number(student_id) : null);

  if (effectiveStudentId && !canAccessStudent(req.user, effectiveStudentId)) {
    return res.status(403).json({ error: 'Access denied: cannot upload evidence for this student' });
  }

  let initialStatus = 'Approved';
  let isPublicApproved = 1;
  let coordScope = category === 'General' ? null : category;

  if (req.user.role === 'Student') {
    isPublicApproved = 0;
    initialStatus = category === 'General' ? 'Pending Teacher' : 'Pending Coordinator';
  }

  const r = db.prepare(`
    INSERT INTO evidence_files (
      title, student_id, dimension_code, parameter_id, academic_year,
      uploaded_by, uploaded_by_name, description, file_name, stored_path, mime_type, file_size,
      doc_category, coordinator_scope, verification_status, is_public_approved, is_demo
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    title,
    effectiveStudentId,
    dimension_code || null,
    parameter_id ? Number(parameter_id) : null,
    academic_year,
    req.user.id,
    req.user.full_name,
    description || null,
    req.file.originalname,
    req.file.filename,
    req.file.mimetype,
    req.file.size,
    category,
    coordScope,
    initialStatus,
    isPublicApproved
  );
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPLOAD_EVIDENCE', entity_type: 'evidence_files', entity_id: r.lastInsertRowid, details: { title, category, initialStatus, file_name: req.file.originalname } });
  res.status(201).json({
    id: Number(r.lastInsertRowid),
    file_name: req.file.originalname,
    doc_category: category,
    verification_status: initialStatus,
    is_public_approved: isPublicApproved,
  });
});

app.post('/api/evidence/:id/verify', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { action = 'approve', rejection_reason = '' } = req.body || {};
  const ev = db.prepare(`
    SELECT ef.*, s.department_id as student_department_id
    FROM evidence_files ef
    LEFT JOIN students s ON ef.student_id = s.id
    WHERE ef.id = ?
  `).get(id);

  if (!ev) return res.status(404).json({ error: 'Evidence record not found' });
  if (ev.verification_status === 'Approved' || ev.verification_status === 'Rejected') {
    return res.status(400).json({ error: `Document is already ${ev.verification_status}` });
  }

  const role = req.user.role;
  const now = new Date().toISOString();
  const isAdmin = role === 'Administrator';
  const sameDept = !ev.student_department_id || Number(ev.student_department_id) === Number(req.user.department_id);

  // Check authorization for current stage
  let allowed = false;
  let nextStatus = ev.verification_status;
  let updateSql = '';
  let updateParams = [];

  if (ev.verification_status === 'Pending Teacher') {
    allowed = isAdmin || ((role === 'Faculty / Mentor' || role === 'HOD / Department Coordinator') && sameDept);
    if (allowed && action === 'approve') {
      nextStatus = 'Pending HOD';
      updateSql = 'UPDATE evidence_files SET verification_status = ?, teacher_verified_by = ?, teacher_verified_at = ? WHERE id = ?';
      updateParams = [nextStatus, req.user.full_name, now, id];
    }
  } else if (ev.verification_status === 'Pending Coordinator') {
    const scopeMatch = role === 'Activity Coordinator' && req.user.coordinator_scope === ev.coordinator_scope;
    const progHodMatch = ev.coordinator_scope === 'Programme' && role === 'HOD / Department Coordinator' && sameDept;
    allowed = isAdmin || scopeMatch || progHodMatch;
    if (allowed && action === 'approve') {
      nextStatus = 'Pending Principal';
      updateSql = 'UPDATE evidence_files SET verification_status = ?, coordinator_verified_by = ?, coordinator_verified_at = ? WHERE id = ?';
      updateParams = [nextStatus, req.user.full_name, now, id];
    }
  } else if (ev.verification_status === 'Pending HOD') {
    allowed = isAdmin || (role === 'HOD / Department Coordinator' && sameDept);
    if (allowed && action === 'approve') {
      nextStatus = 'Pending Principal';
      updateSql = 'UPDATE evidence_files SET verification_status = ?, hod_verified_by = ?, hod_verified_at = ? WHERE id = ?';
      updateParams = [nextStatus, req.user.full_name, now, id];
    }
  } else if (ev.verification_status === 'Pending Principal') {
    allowed = isAdmin || role === 'Principal';
    if (allowed && action === 'approve') {
      nextStatus = 'Approved';
      updateSql = 'UPDATE evidence_files SET verification_status = ?, principal_approved_by = ?, principal_approved_at = ?, is_public_approved = 1 WHERE id = ?';
      updateParams = [nextStatus, req.user.full_name, now, id];
    }
  }

  if (!allowed) {
    return res.status(403).json({ error: `Role ${role} is not authorized to verify at stage: ${ev.verification_status}` });
  }

  if (action === 'reject') {
    nextStatus = 'Rejected';
    db.prepare('UPDATE evidence_files SET verification_status = ?, rejection_reason = ?, is_public_approved = 0 WHERE id = ?')
      .run('Rejected', rejection_reason || 'Returned by verifier', id);
  } else {
    db.prepare(updateSql).run(...updateParams);
  }

  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: `EVIDENCE_${action.toUpperCase()}`, entity_type: 'evidence_files', entity_id: id, details: { from: ev.verification_status, to: nextStatus } });
  res.json({ ok: true, id, verification_status: nextStatus, is_public_approved: nextStatus === 'Approved' ? 1 : 0 });
});

// ==================== HOD DEPARTMENT FACULTY & MENTORS MANAGEMENT ====================
app.get('/api/faculty', requireAuth, (req, res) => {
  if (req.user.role === 'Student' || req.user.role === 'Activity Coordinator') {
    return res.status(403).json({ error: 'Access denied for faculty/mentor records' });
  }
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const where = deptId ? 'WHERE f.department_id = ?' : '';
  const rows = db.prepare(`
    SELECT f.*, d.code as department_code, d.name as department_name,
           ROUND((CAST(f.days_present AS REAL) / NULLIF(f.working_days, 0)) * 100, 1) as attendance_pct
    FROM faculty_records f
    JOIN departments d ON f.department_id = d.id
    ${where}
    ORDER BY d.code, f.designation DESC, f.full_name
  `).all(...(deptId ? [deptId] : []));
  res.json(rows);
});

app.post('/api/faculty', requireAuth, requireRole('Administrator', 'HOD / Department Coordinator'), (req, res) => {
  const b = req.body || {};
  const deptId = req.user.role === 'HOD / Department Coordinator'
    ? Number(req.user.department_id)
    : Number(b.department_id);

  if (!deptId || !b.employee_code || !b.full_name) {
    return res.status(400).json({ error: 'department_id, employee_code, and full_name are required' });
  }
  if (req.user.role === 'HOD / Department Coordinator' && b.department_id && Number(b.department_id) !== deptId) {
    return res.status(403).json({ error: 'HODs can only add mentors within their own department' });
  }
  try {
    const r = db.prepare(`
      INSERT INTO faculty_records (
        department_id, employee_code, full_name, designation, qualification, specialization,
        working_days, days_present, leaves_taken, pending_leave_requests, leave_type_summary,
        assigned_mentees_count, mentor_meetings_conducted, lectures_planned, lectures_taken,
        syllabus_completion_pct, research_papers_count, fdp_attended_count, status, remarks, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      deptId, b.employee_code, b.full_name, b.designation || 'Assistant Professor',
      b.qualification || null, b.specialization || null,
      Number(b.working_days ?? 180), Number(b.days_present ?? 170), Number(b.leaves_taken ?? 0),
      Number(b.pending_leave_requests ?? 0), b.leave_type_summary || 'CL: 0, ML: 0',
      Number(b.assigned_mentees_count ?? 15), Number(b.mentor_meetings_conducted ?? 4),
      Number(b.lectures_planned ?? 120), Number(b.lectures_taken ?? 110),
      Number(b.syllabus_completion_pct ?? 90), Number(b.research_papers_count ?? 0),
      Number(b.fdp_attended_count ?? 1), b.status || 'Active', b.remarks || null
    );
    logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_FACULTY', entity_type: 'faculty_records', entity_id: r.lastInsertRowid, details: { employee_code: b.employee_code, deptId } });
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Employee code already exists' });
  }
});

app.put('/api/faculty/:id', requireAuth, requireRole('Administrator', 'HOD / Department Coordinator'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM faculty_records WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Faculty/mentor record not found' });
  if (req.user.role === 'HOD / Department Coordinator' && Number(existing.department_id) !== Number(req.user.department_id)) {
    return res.status(403).json({ error: 'HODs can only update mentors within their own department' });
  }
  const b = req.body || {};
  db.prepare(`
    UPDATE faculty_records
    SET working_days = COALESCE(?, working_days),
        days_present = COALESCE(?, days_present),
        leaves_taken = COALESCE(?, leaves_taken),
        pending_leave_requests = COALESCE(?, pending_leave_requests),
        leave_type_summary = COALESCE(?, leave_type_summary),
        assigned_mentees_count = COALESCE(?, assigned_mentees_count),
        mentor_meetings_conducted = COALESCE(?, mentor_meetings_conducted),
        lectures_planned = COALESCE(?, lectures_planned),
        lectures_taken = COALESCE(?, lectures_taken),
        syllabus_completion_pct = COALESCE(?, syllabus_completion_pct),
        research_papers_count = COALESCE(?, research_papers_count),
        fdp_attended_count = COALESCE(?, fdp_attended_count),
        status = COALESCE(?, status),
        remarks = COALESCE(?, remarks),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    b.working_days !== undefined ? Number(b.working_days) : null,
    b.days_present !== undefined ? Number(b.days_present) : null,
    b.leaves_taken !== undefined ? Number(b.leaves_taken) : null,
    b.pending_leave_requests !== undefined ? Number(b.pending_leave_requests) : null,
    b.leave_type_summary ?? null,
    b.assigned_mentees_count !== undefined ? Number(b.assigned_mentees_count) : null,
    b.mentor_meetings_conducted !== undefined ? Number(b.mentor_meetings_conducted) : null,
    b.lectures_planned !== undefined ? Number(b.lectures_planned) : null,
    b.lectures_taken !== undefined ? Number(b.lectures_taken) : null,
    b.syllabus_completion_pct !== undefined ? Number(b.syllabus_completion_pct) : null,
    b.research_papers_count !== undefined ? Number(b.research_papers_count) : null,
    b.fdp_attended_count !== undefined ? Number(b.fdp_attended_count) : null,
    b.status ?? null,
    b.remarks ?? null,
    id
  );
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'UPDATE_FACULTY', entity_type: 'faculty_records', entity_id: id });
  res.json({ ok: true });
});

app.get('/api/evidence/:id/download', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM evidence_files WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Evidence record not found' });
  const filePath = path.join(UPLOADS_DIR, row.stored_path);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing on disk' });
  res.download(filePath, row.file_name);
});

// ==================== QUESTIONNAIRE & RUBRIC BUILDER ====================
app.get('/api/questionnaires', requireAuth, (req, res) => {
  const list = db.prepare('SELECT * FROM questionnaires WHERE is_active = 1 ORDER BY id DESC').all();
  const getQs = db.prepare('SELECT * FROM questionnaire_questions WHERE questionnaire_id = ? ORDER BY sort_order');
  res.json(list.map(q => ({ ...q, questions: getQs.all(q.id) })));
});

app.post('/api/questionnaires', requireAuth, requireRole('Administrator', 'IQAC Coordinator', 'HOD / Department Coordinator', 'Faculty / Mentor'), (req, res) => {
  const { title, questionnaire_type, dimension_code, programme_id, reusable_entry_exit = 1, description, questions } = req.body || {};
  if (!title || !questionnaire_type || !Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'title, questionnaire_type, and at least one question are required' });
  }
  const r = db.prepare(`
    INSERT INTO questionnaires (title, questionnaire_type, dimension_code, programme_id, reusable_entry_exit, description, created_by, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0)
  `).run(title, questionnaire_type, dimension_code || null, programme_id || null, reusable_entry_exit ? 1 : 0, description || null, req.user.id);

  const insQ = db.prepare(`
    INSERT INTO questionnaire_questions (questionnaire_id, question_text, question_type, options_json, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  questions.forEach((q, idx) => {
    insQ.run(r.lastInsertRowid, q.question_text, q.question_type || 'five_point', q.options ? JSON.stringify(q.options) : null, idx + 1);
  });
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_QUESTIONNAIRE', entity_type: 'questionnaires', entity_id: r.lastInsertRowid });
  res.status(201).json({ id: Number(r.lastInsertRowid), title });
});

app.post('/api/questionnaires/:id/responses', requireAuth, (req, res) => {
  const qId = Number(req.params.id);
  const { student_id, stage, academic_year, responses } = req.body || {};
  if (!student_id || !stage || !academic_year || !responses) {
    return res.status(400).json({ error: 'student_id, stage, academic_year, and responses are required' });
  }
  const r = db.prepare(`
    INSERT INTO questionnaire_responses (questionnaire_id, student_id, stage, academic_year, responses_json, submitted_by, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(qId, Number(student_id), stage, academic_year, JSON.stringify(responses), req.user.id);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// ==================== INTERVENTIONS & MENTORING ====================
app.get('/api/interventions/flagged', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  res.json(detectStudentsRequiringSupport(deptId));
});

app.get('/api/interventions', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const where = deptId ? 'WHERE s.department_id = ?' : '';
  const rows = db.prepare(`
    SELECT i.*, s.student_code, s.full_name, p.code as programme_code
    FROM interventions i
    JOIN students s ON i.student_id = s.id
    JOIN programmes p ON s.programme_id = p.id
    ${where}
    ORDER BY i.intervention_date DESC
  `).all(...(deptId ? [deptId] : []));
  res.json(rows);
});

app.post('/api/interventions', requireAuth, requireRole('Administrator', 'Principal', 'IQAC Coordinator', 'HOD / Department Coordinator', 'Faculty / Mentor'), (req, res) => {
  const { student_id, intervention_date, trigger_reason, identified_issue, support_provided, remedial_action, counselling_notes, follow_up_date, improvement_observed, closure_status = 'Open' } = req.body || {};
  if (!student_id || !intervention_date || !trigger_reason || !identified_issue) {
    return res.status(400).json({ error: 'student_id, intervention_date, trigger_reason, and identified_issue are required' });
  }
  if (!canAccessStudent(req.user, student_id)) {
    return res.status(403).json({ error: 'Access denied: cannot log intervention outside your department' });
  }
  const r = db.prepare(`
    INSERT INTO interventions (student_id, mentor_id, mentor_name, intervention_date, trigger_reason, identified_issue, support_provided, remedial_action, counselling_notes, follow_up_date, improvement_observed, closure_status, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(Number(student_id), req.user.id, req.user.full_name, intervention_date, trigger_reason, identified_issue, support_provided || null, remedial_action || null, counselling_notes || null, follow_up_date || null, improvement_observed || null, closure_status);
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CREATE_INTERVENTION', entity_type: 'interventions', entity_id: r.lastInsertRowid });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/interventions/:id', requireAuth, requireRole('Administrator', 'Principal', 'IQAC Coordinator', 'HOD / Department Coordinator', 'Faculty / Mentor'), (req, res) => {
  const id = Number(req.params.id);
  const { improvement_observed, closure_status, follow_up_date, counselling_notes } = req.body || {};
  db.prepare(`
    UPDATE interventions
    SET improvement_observed = COALESCE(?, improvement_observed),
        closure_status = COALESCE(?, closure_status),
        follow_up_date = COALESCE(?, follow_up_date),
        counselling_notes = COALESCE(?, counselling_notes)
    WHERE id = ?
  `).run(improvement_observed ?? null, closure_status ?? null, follow_up_date ?? null, counselling_notes ?? null, id);
  res.json({ ok: true });
});

// ==================== IQAC REPORTS ====================
app.use('/api/reports', reportsRouter);

// ==================== BULK IMPORT (CSV / XLSX) & BACKUP/RESTORE ====================
app.post('/api/import/preview', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File is required' });
  const importType = req.body.import_type || 'students';
  try {
    const wb = XLSX.readFile(req.file.path);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    fs.unlinkSync(req.file.path);

    const existingCodes = new Set(db.prepare('SELECT student_code FROM students').all().map(r => r.student_code));
    const errors = [];
    const preview = rows.slice(0, 50).map((row, idx) => {
      const rowNum = idx + 2;
      let status = 'Valid';
      let issue = '';
      if (importType === 'students') {
        const code = String(row.student_code || row['Student ID'] || '').trim();
        const name = String(row.full_name || row['Full Name'] || '').trim();
        if (!code || !name) { status = 'Error'; issue = 'Missing student_code or full_name'; }
        else if (existingCodes.has(code)) { status = 'Duplicate'; issue = `Student ${code} already exists`; }
      }
      if (status !== 'Valid') errors.push({ row: rowNum, status, issue });
      return { row: rowNum, status, issue, data: row };
    });

    res.json({
      total_rows: rows.length,
      valid_count: rows.length - errors.length,
      error_count: errors.length,
      headers: rows.length ? Object.keys(rows[0]) : [],
      preview,
      rows,
    });
  } catch (err) {
    res.status(400).json({ error: `Failed to parse spreadsheet: ${err.message}` });
  }
});

app.post('/api/import/commit', requireAuth, requireRole('Administrator', 'IQAC Coordinator', 'Examination Committee', 'Data Entry Operator'), (req, res) => {
  const { import_type = 'students', rows } = req.body || {};
  if (!Array.isArray(rows)) return res.status(400).json({ error: 'rows array is required' });

  let inserted = 0;
  let skipped = 0;
  const errors = [];

  if (import_type === 'students') {
    const progs = db.prepare('SELECT id, code, department_id FROM programmes').all();
    const progMap = Object.fromEntries(progs.map(p => [p.code.toUpperCase(), p]));
    const ins = db.prepare(`
      INSERT INTO students (student_code, full_name, email, phone, gender, admission_cohort, programme_id, department_id, current_year, current_semester, status, hsc_percentage, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const code = String(r.student_code || r['Student ID'] || '').trim();
      const name = String(r.full_name || r['Full Name'] || '').trim();
      const progCode = String(r.programme_code || r['Programme'] || 'BSC-IT').trim().toUpperCase();
      const cohort = String(r.admission_cohort || r['Cohort'] || '2026-27').trim();
      const prog = progMap[progCode];
      if (!code || !name || !prog) {
        skipped++;
        errors.push(`Row ${i + 2}: Invalid code, name, or programme (${progCode})`);
        continue;
      }
      try {
        ins.run(code, name, r.email || null, r.phone || null, r.gender || null, cohort, prog.id, prog.department_id, r.current_year || 'FY', Number(r.current_semester || 1), r.status || 'Active', r.hsc_percentage ? Number(r.hsc_percentage) : null);
        inserted++;
      } catch {
        skipped++;
        errors.push(`Row ${i + 2}: Duplicate student_code ${code}`);
      }
    }
  } else if (import_type === 'progression') {
    const ins = db.prepare(`
      INSERT INTO academic_progression (student_id, admission_cohort, academic_year, programme_id, year_of_study, semester, sgpa, cgpa, result_status, promotion_status, backlog_count, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(student_id, academic_year, semester) DO UPDATE SET
        sgpa = excluded.sgpa, cgpa = excluded.cgpa, result_status = excluded.result_status, backlog_count = excluded.backlog_count
    `);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const code = String(r.student_code || r['Student ID'] || '').trim();
      const st = db.prepare('SELECT id, admission_cohort, programme_id FROM students WHERE student_code = ?').get(code);
      if (!st) { skipped++; errors.push(`Row ${i + 2}: Unknown student ${code}`); continue; }
      ins.run(st.id, st.admission_cohort, String(r.academic_year || '2026-27'), st.programme_id, String(r.year_of_study || 'FY'), Number(r.semester || 1), r.sgpa ? Number(r.sgpa) : null, r.cgpa ? Number(r.cgpa) : null, r.result_status || 'Pass', r.promotion_status || 'Promoted', Number(r.backlog_count || 0));
      inserted++;
    }
  }

  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'BULK_IMPORT', entity_type: import_type, details: { inserted, skipped } });
  res.json({ inserted, skipped, errors });
});

app.get('/api/backup/export', requireAuth, requireRole('Administrator', 'IQAC Coordinator'), (req, res) => {
  const tables = [
    'departments', 'programmes', 'students', 'academic_progression',
    'dimensions', 'dimension_weights', 'dimension_parameters', 'assessments',
    'cocurricular_activities', 'research_projects', 'career_outcomes',
    'evidence_files', 'questionnaires', 'questionnaire_questions', 'questionnaire_responses',
    'interventions',
  ];
  const backup = {
    institution: "The S.I.A. College of Higher Education (Autonomous)",
    exported_at: new Date().toISOString(),
    version: '1.0',
    data: {},
  };
  for (const t of tables) {
    backup.data[t] = db.prepare(`SELECT * FROM ${t}`).all();
  }
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'BACKUP_EXPORT', entity_type: 'system' });
  res.setHeader('Content-Disposition', 'attachment; filename="SIA_Institutional_Backup.json"');
  res.json(backup);
});

app.post('/api/backup/restore', requireAuth, requireRole('Administrator'), (req, res) => {
  const backup = req.body;
  if (!backup || !backup.data || !Array.isArray(backup.data.students)) {
    return res.status(400).json({ error: 'Invalid institutional backup JSON format' });
  }
  const restoreTables = [
    'interventions', 'questionnaire_responses', 'evidence_files', 'career_outcomes',
    'research_projects', 'cocurricular_activities', 'assessments', 'academic_progression', 'students',
  ];
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    for (const t of restoreTables) {
      db.exec(`DELETE FROM ${t};`);
    }
    const insertRows = (table, rows) => {
      if (!rows || !rows.length) return;
      const cols = Object.keys(rows[0]);
      const placeholders = cols.map(() => '?').join(',');
      const stmt = db.prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${placeholders})`);
      for (const row of rows) {
        stmt.run(...cols.map(c => row[c] === undefined ? null : row[c]));
      }
    };
    for (const t of [...restoreTables].reverse()) {
      insertRows(t, backup.data[t]);
    }
    db.exec('PRAGMA foreign_keys = ON;');
    logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'BACKUP_RESTORE', entity_type: 'system' });
    res.json({ ok: true, restored_students: backup.data.students.length });
  } catch (err) {
    db.exec('PRAGMA foreign_keys = ON;');
    res.status(500).json({ error: `Restore failed: ${err.message}` });
  }
});

// ==================== LIVE CSV FILE RECORDS & TEMPLATES ====================
app.get('/api/csv/catalog', requireAuth, (req, res) => {
  res.json(getCsvCatalog());
});

app.post('/api/csv/sync', requireAuth, (req, res) => {
  const synced = syncAllCsvRecords();
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CSV_SYNC', entity_type: 'csv_records' });
  res.json({ ok: true, datasets: synced });
});

app.get('/api/csv/download/:dataset', requireAuth, (req, res) => {
  if (req.user.role === 'Student') {
    return res.status(403).json({ error: 'Students cannot export institutional CSV tables' });
  }
  const info = writeDatasetCsv(req.params.dataset);
  if (!info) return res.status(404).json({ error: 'Unknown CSV dataset' });
  res.download(info.filePath, info.filename);
});

app.get('/api/csv/template/:dataset', requireAuth, (req, res) => {
  const ds = CSV_DATASETS.find(d => d.key === req.params.dataset);
  if (!ds) return res.status(404).json({ error: 'Unknown CSV dataset' });
  const csvHeader = ds.fields.join(',') + '\n';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="template_${ds.filename}"`);
  res.send(csvHeader);
});

// ==================== ADMINISTRATION & DEMO DATA ====================
app.get('/api/admin/audit-logs', requireAuth, requireRole('Administrator', 'Developer', 'Principal', 'IQAC Coordinator'), (req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all();
  res.json(logs);
});

app.get('/api/admin/system-stats', requireAuth, requireRole('Administrator', 'Developer'), (req, res) => {
  const tables = [
    'departments', 'programmes', 'users', 'students', 'academic_progression',
    'subject_records', 'attendance_records', 'student_skills', 'assessments',
    'cocurricular_activities', 'research_projects', 'career_outcomes',
    'evidence_files', 'questionnaires', 'interventions', 'audit_logs',
  ];
  const counts = {};
  for (const t of tables) {
    counts[t] = db.prepare(`SELECT COUNT(*) as c FROM ${t}`).get().c;
  }
  res.json({
    node_version: process.version,
    db_path: DB_PATH,
    counts,
    timestamp: new Date().toISOString(),
  });
});

app.delete('/api/admin/demo-data', requireAuth, requireRole('Administrator'), (req, res) => {
  const tables = [
    'interventions', 'questionnaire_responses', 'evidence_files', 'career_outcomes',
    'research_projects', 'cocurricular_activities', 'assessments', 'academic_progression', 'students',
  ];
  for (const t of tables) {
    db.prepare(`DELETE FROM ${t} WHERE is_demo = 1`).run();
  }
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'CLEAR_DEMO_DATA', entity_type: 'system' });
  res.json({ ok: true, message: 'Demonstration data removed. Live institutional records preserved.' });
});

app.post('/api/admin/demo-data', requireAuth, requireRole('Administrator'), (req, res) => {
  const result = seedDemoData();
  logAudit({ user_id: req.user.id, username: req.user.username, role: req.user.role, action: 'SEED_DEMO_DATA', entity_type: 'system' });
  res.json(result);
});

// Serve built frontend in production if present
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'API route not found' });
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

if (require.main === module) {
  const PORT = process.env.PORT || 4000;
  app.listen(PORT, () => {
    console.log(`S.I.A. College Progression Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
