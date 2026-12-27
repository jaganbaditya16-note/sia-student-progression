const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DB_PATH = process.env.SIA_DB_PATH || path.join(DATA_DIR, 'sia_progression.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      hod_name TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS programmes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      level TEXT NOT NULL CHECK(level IN ('UG', 'PG')),
      duration_years INTEGER NOT NULL DEFAULT 3,
      total_semesters INTEGER NOT NULL DEFAULT 6,
      total_credits INTEGER NOT NULL DEFAULT 120,
      department_id INTEGER NOT NULL REFERENCES departments(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN (
        'Administrator',
        'Principal',
        'IQAC Coordinator',
        'Examination Committee',
        'HOD / Department Coordinator',
        'Faculty / Mentor',
        'Data Entry Operator',
        'Student',
        'Developer',
        'Activity Coordinator'
      )),
      department_id INTEGER REFERENCES departments(id),
      student_id INTEGER REFERENCES students(id),
      coordinator_scope TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT,
      role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      gender TEXT,
      dob TEXT,
      admission_cohort TEXT NOT NULL,
      programme_id INTEGER NOT NULL REFERENCES programmes(id),
      department_id INTEGER NOT NULL REFERENCES departments(id),
      current_year TEXT NOT NULL DEFAULT 'FY',
      current_semester INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Graduated', 'Discontinued', 'Transferred', 'Repeating')),
      hsc_percentage REAL,
      mentor_id INTEGER REFERENCES users(id),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_progression (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      admission_cohort TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      programme_id INTEGER NOT NULL REFERENCES programmes(id),
      year_of_study TEXT NOT NULL,
      semester INTEGER NOT NULL,
      sgpa REAL,
      cgpa REAL,
      marks_percentage REAL,
      credits_earned INTEGER DEFAULT 0,
      credits_required INTEGER DEFAULT 20,
      result_status TEXT NOT NULL DEFAULT 'Pending' CHECK(result_status IN ('Pass', 'ATKT', 'Fail', 'Pending')),
      promotion_status TEXT NOT NULL DEFAULT 'Promoted' CHECK(promotion_status IN ('Promoted', 'Promoted with ATKT', 'Repeated', 'Graduated', 'Discontinued', 'Transferred', 'In Progress')),
      backlog_count INTEGER NOT NULL DEFAULT 0,
      backlogs_cleared INTEGER NOT NULL DEFAULT 0,
      discontinuation_status TEXT DEFAULT 'None',
      transfer_status TEXT DEFAULT 'None',
      graduation_status TEXT DEFAULT 'Not Graduated',
      completion_year TEXT,
      remarks TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, academic_year, semester)
    );

    CREATE TABLE IF NOT EXISTS dimensions (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      description TEXT,
      default_weight REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dimension_weights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      programme_id INTEGER REFERENCES programmes(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL DEFAULT 'Institutional Holistic',
      dimension_code TEXT NOT NULL REFERENCES dimensions(code),
      weight REAL NOT NULL,
      UNIQUE(programme_id, purpose, dimension_code)
    );

    CREATE TABLE IF NOT EXISTS dimension_parameters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dimension_code TEXT NOT NULL REFERENCES dimensions(code),
      programme_id INTEGER REFERENCES programmes(id) ON DELETE CASCADE,
      parameter_key TEXT NOT NULL,
      parameter_name TEXT NOT NULL,
      description TEXT,
      applicable_stages TEXT NOT NULL DEFAULT '["Entry","Periodic","Exit"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(dimension_code, programme_id, parameter_key)
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      dimension_code TEXT NOT NULL REFERENCES dimensions(code),
      parameter_id INTEGER NOT NULL REFERENCES dimension_parameters(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      semester INTEGER,
      stage TEXT NOT NULL CHECK(stage IN ('Entry', 'Periodic', 'Exit', 'Post-Graduation')),
      assessor_type TEXT NOT NULL DEFAULT 'Faculty' CHECK(assessor_type IN ('Faculty', 'Self', 'Peer', 'Mentor', 'System')),
      assessor_id INTEGER REFERENCES users(id),
      score REAL CHECK(score IS NULL OR (score >= 1 AND score <= 5)),
      is_na INTEGER NOT NULL DEFAULT 0,
      remarks TEXT,
      assessed_at TEXT DEFAULT (datetime('now')),
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cocurricular_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      activity_name TEXT NOT NULL,
      category TEXT NOT NULL,
      activity_date TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      organising_department TEXT,
      participation_level INTEGER NOT NULL CHECK(participation_level BETWEEN 1 AND 9),
      participation_label TEXT NOT NULL,
      role_of_student TEXT,
      achievement TEXT,
      faculty_coordinator TEXT,
      evidence_id INTEGER,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS research_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      project_type TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      stage TEXT NOT NULL,
      domain TEXT,
      guide_name TEXT,
      rubric_score REAL CHECK(rubric_score IS NULL OR (rubric_score >= 1 AND rubric_score <= 5)),
      innovation_score REAL CHECK(innovation_score IS NULL OR (innovation_score >= 1 AND innovation_score <= 5)),
      status TEXT NOT NULL DEFAULT 'In Progress',
      publication_details TEXT,
      evidence_id INTEGER,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS career_outcomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      stage TEXT NOT NULL,
      career_pathway TEXT,
      internship_company TEXT,
      internship_duration TEXT,
      certifications TEXT,
      competitive_exam_prep TEXT,
      higher_ed_applied TEXT,
      outcome_category TEXT NOT NULL DEFAULT 'In Progress',
      organization_or_institution TEXT,
      package_or_details TEXT,
      is_multiple_outcome INTEGER NOT NULL DEFAULT 0,
      evidence_id INTEGER,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS evidence_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
      dimension_code TEXT REFERENCES dimensions(code),
      parameter_id INTEGER REFERENCES dimension_parameters(id),
      academic_year TEXT NOT NULL,
      uploaded_by INTEGER REFERENCES users(id),
      uploaded_by_name TEXT,
      description TEXT,
      file_name TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT,
      file_size INTEGER,
      is_demo INTEGER NOT NULL DEFAULT 0,
      uploaded_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questionnaires (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      questionnaire_type TEXT NOT NULL,
      dimension_code TEXT REFERENCES dimensions(code),
      programme_id INTEGER REFERENCES programmes(id),
      reusable_entry_exit INTEGER NOT NULL DEFAULT 1,
      description TEXT,
      created_by INTEGER REFERENCES users(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questionnaire_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      questionnaire_id INTEGER NOT NULL REFERENCES questionnaires(id) ON DELETE CASCADE,
      question_text TEXT NOT NULL,
      question_type TEXT NOT NULL CHECK(question_type IN ('five_point', 'mcq', 'yes_no', 'short_answer', 'descriptive', 'evidence_upload')),
      options_json TEXT,
      parameter_id INTEGER REFERENCES dimension_parameters(id),
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS questionnaire_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      questionnaire_id INTEGER NOT NULL REFERENCES questionnaires(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      stage TEXT NOT NULL CHECK(stage IN ('Entry', 'Periodic', 'Exit', 'Post-Graduation')),
      academic_year TEXT NOT NULL,
      responses_json TEXT NOT NULL,
      submitted_by INTEGER REFERENCES users(id),
      submitted_at TEXT DEFAULT (datetime('now')),
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS interventions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      mentor_id INTEGER REFERENCES users(id),
      mentor_name TEXT,
      intervention_date TEXT NOT NULL,
      trigger_reason TEXT NOT NULL,
      identified_issue TEXT NOT NULL,
      support_provided TEXT,
      remedial_action TEXT,
      counselling_notes TEXT,
      follow_up_date TEXT,
      improvement_observed TEXT,
      closure_status TEXT NOT NULL DEFAULT 'Open' CHECK(closure_status IN ('Open', 'In Progress', 'Closed')),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subject_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      semester INTEGER NOT NULL,
      subject_code TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      subject_type TEXT NOT NULL DEFAULT 'theory',
      category TEXT NOT NULL DEFAULT 'core',
      prerequisite_code TEXT,
      internal_marks REAL,
      internal_max REAL DEFAULT 25,
      external_marks REAL,
      external_max REAL DEFAULT 75,
      total_marks REAL,
      total_max REAL DEFAULT 100,
      grade TEXT,
      grade_points REAL,
      credits INTEGER DEFAULT 4,
      attempts INTEGER DEFAULT 1,
      result_status TEXT DEFAULT 'Pass',
      class_avg_marks REAL,
      class_topper_marks REAL,
      unit_test_pct REAL,
      mid_sem_pct REAL,
      end_sem_pct REAL,
      is_reexam INTEGER DEFAULT 0,
      revaluation_gain REAL DEFAULT 0,
      absent_count INTEGER DEFAULT 0,
      practical_exam_pct REAL,
      journal_pct REAL,
      viva_pct REAL,
      lab_attendance_pct REAL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      semester INTEGER NOT NULL,
      overall_pct REAL,
      theory_pct REAL,
      practical_pct REAL,
      shortage_flag INTEGER DEFAULT 0,
      detention_flag INTEGER DEFAULT 0,
      condonation_note TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      UNIQUE(student_id, academic_year, semester)
    );

    CREATE TABLE IF NOT EXISTS student_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      skill_name TEXT NOT NULL,
      skill_group TEXT NOT NULL DEFAULT 'Technical',
      proficiency_pct REAL NOT NULL,
      evidence_type TEXT NOT NULL DEFAULT 'self_declared',
      evidence_details TEXT,
      target_role TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'Periodic',
      source TEXT NOT NULL DEFAULT 'Mentor',
      remarks TEXT NOT NULL,
      goals TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for existing databases
  const progTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='programmes'").get()?.sql || '';
  if (progTableSql && !progTableSql.includes("'JC'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE programmes_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        level TEXT NOT NULL CHECK(level IN ('JC', 'UG', 'PG')),
        duration_years INTEGER NOT NULL DEFAULT 3,
        total_semesters INTEGER NOT NULL DEFAULT 6,
        total_credits INTEGER NOT NULL DEFAULT 120,
        department_id INTEGER NOT NULL REFERENCES departments(id),
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO programmes_new SELECT * FROM programmes;
      DROP TABLE programmes;
      ALTER TABLE programmes_new RENAME TO programmes;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const studentCols = db.prepare('PRAGMA table_info(students)').all().map(c => c.name);
  const addCols = [
    ['admission_type', "TEXT DEFAULT 'Regular'"],
    ['branch', 'TEXT'],
    ['entry_rank_or_score', 'TEXT'],
    ['expected_graduation_year', 'TEXT'],
    ['grading_scale', 'INTEGER DEFAULT 10'],
  ];
  for (const [col, def] of addCols) {
    if (!studentCols.includes(col)) {
      db.exec(`ALTER TABLE students ADD COLUMN ${col} ${def};`);
    }
  }

  // Safe migration for users table to support Student, Developer & Activity Coordinator roles
  const usersTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql || '';
  if (usersTableSql && !usersTableSql.includes("'Activity Coordinator'")) {
    const hasStudentCol = usersTableSql.includes('student_id');
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN (
          'Administrator',
          'Principal',
          'IQAC Coordinator',
          'Examination Committee',
          'HOD / Department Coordinator',
          'Faculty / Mentor',
          'Data Entry Operator',
          'Student',
          'Developer',
          'Activity Coordinator'
        )),
        department_id INTEGER REFERENCES departments(id),
        student_id INTEGER REFERENCES students(id),
        coordinator_scope TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, username, full_name, email, password_hash, role, department_id, ${hasStudentCol ? 'student_id,' : ''} is_active, created_at)
      SELECT id, username, full_name, email, password_hash, role, department_id, ${hasStudentCol ? 'student_id,' : ''} is_active, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Safe migration for evidence_files multi-level verification columns
  const evCols = db.prepare('PRAGMA table_info(evidence_files)').all().map(c => c.name);
  const addEvCols = [
    ['doc_category', "TEXT NOT NULL DEFAULT 'General'"],
    ['coordinator_scope', 'TEXT'],
    ['verification_status', "TEXT NOT NULL DEFAULT 'Approved'"],
    ['teacher_verified_by', 'TEXT'],
    ['teacher_verified_at', 'TEXT'],
    ['coordinator_verified_by', 'TEXT'],
    ['coordinator_verified_at', 'TEXT'],
    ['hod_verified_by', 'TEXT'],
    ['hod_verified_at', 'TEXT'],
    ['principal_approved_by', 'TEXT'],
    ['principal_approved_at', 'TEXT'],
    ['rejection_reason', 'TEXT'],
    ['is_public_approved', 'INTEGER NOT NULL DEFAULT 1'],
  ];
  for (const [col, def] of addEvCols) {
    if (!evCols.includes(col)) {
      db.exec(`ALTER TABLE evidence_files ADD COLUMN ${col} ${def};`);
    }
  }

  // Safe migrations for evaluator attribution (who updated skills, attendance, assessments)
  const ensureCols = (table, cols) => {
    const existing = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
    for (const [col, def] of cols) {
      if (!existing.includes(col)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
      }
    }
  };
  ensureCols('student_skills', [
    ['updated_by_id', 'INTEGER'],
    ['updated_by_name', 'TEXT'],
    ['updated_by_role', 'TEXT'],
    ['updated_at', 'TEXT'],
    ['remarks', 'TEXT'],
  ]);
  ensureCols('attendance_records', [
    ['updated_by_id', 'INTEGER'],
    ['updated_by_name', 'TEXT'],
    ['updated_by_role', 'TEXT'],
    ['updated_at', 'TEXT'],
  ]);
  ensureCols('assessments', [
    ['assessor_name', 'TEXT'],
    ['assessor_role', 'TEXT'],
  ]);
  ensureCols('students', [
    ['cc_component', 'TEXT'],
    ['cc_required_activities', 'INTEGER DEFAULT 3'],
  ]);

  db.exec(`
    CREATE TABLE IF NOT EXISTS faculty_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      department_id INTEGER NOT NULL REFERENCES departments(id),
      employee_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      designation TEXT NOT NULL DEFAULT 'Assistant Professor',
      qualification TEXT,
      specialization TEXT,
      working_days INTEGER NOT NULL DEFAULT 180,
      days_present INTEGER NOT NULL DEFAULT 170,
      leaves_taken INTEGER NOT NULL DEFAULT 4,
      pending_leave_requests INTEGER NOT NULL DEFAULT 0,
      leave_type_summary TEXT DEFAULT 'CL: 2, ML: 1, EL: 1',
      assigned_mentees_count INTEGER NOT NULL DEFAULT 15,
      mentor_meetings_conducted INTEGER NOT NULL DEFAULT 6,
      lectures_planned INTEGER NOT NULL DEFAULT 120,
      lectures_taken INTEGER NOT NULL DEFAULT 112,
      syllabus_completion_pct REAL NOT NULL DEFAULT 92.0,
      research_papers_count INTEGER NOT NULL DEFAULT 2,
      fdp_attended_count INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'On Leave', 'Deputation')),
      remarks TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Bulletproof purge of any legacy Junior College (JC) records — Degree College (UG & PG) only
  try {
    db.exec('PRAGMA foreign_keys = OFF;');
    const jcStudents = db.prepare(`
      SELECT s.id FROM students s
      LEFT JOIN programmes p ON s.programme_id = p.id
      LEFT JOIN departments d ON s.department_id = d.id
      WHERE p.level = 'JC' OR p.code LIKE 'JC-%' OR d.code = 'JC' OR s.current_year IN ('11th', '12th')
    `).all().map(r => r.id);

    if (jcStudents.length > 0) {
      const ph = jcStudents.map(() => '?').join(',');
      for (const tbl of [
        'academic_progression', 'assessments', 'cocurricular_activities', 'research_projects',
        'career_outcomes', 'evidence_files', 'interventions', 'subject_records',
        'attendance_records', 'student_skills', 'student_feedback', 'questionnaire_responses',
      ]) {
        db.prepare(`DELETE FROM ${tbl} WHERE student_id IN (${ph})`).run(...jcStudents);
      }
      db.prepare(`DELETE FROM students WHERE id IN (${ph})`).run(...jcStudents);
    }
    db.prepare(`DELETE FROM users WHERE username IN ('hod_jc', 'mentor_jc', 'student_jc')`).run();
    db.prepare(`DELETE FROM programmes WHERE level = 'JC' OR code LIKE 'JC-%'`).run();
    db.prepare(`DELETE FROM departments WHERE code = 'JC'`).run();
    db.exec('PRAGMA foreign_keys = ON;');
  } catch (e) {
    db.exec('PRAGMA foreign_keys = ON;');
    console.error('JC cleanup note:', e.message);
  }
}

function logAudit({ user_id = null, username = 'system', role = 'System', action, entity_type, entity_id = null, details = null }) {
  try {
    const stmt = db.prepare(`
      INSERT INTO audit_logs (user_id, username, role, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(user_id, username, role, action, entity_type, entity_id ? String(entity_id) : null, details ? (typeof details === 'string' ? details : JSON.stringify(details)) : null);
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = {
  db,
  DB_PATH,
  DATA_DIR,
  UPLOADS_DIR,
  initSchema,
  logAudit,
};
