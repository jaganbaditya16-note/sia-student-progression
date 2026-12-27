const bcrypt = require('bcryptjs');
const { db } = require('./db');

function ensureDegreeCollegeFramework() {
  const requiredDepts = [
    { code: 'IT', name: 'Department of Information Technology', hod_name: 'Dr. R. Subramanian' },
    { code: 'DS', name: 'Department of Data Science', hod_name: 'Prof. A. Kulkarni' },
    { code: 'AI', name: 'Department of Artificial Intelligence', hod_name: 'Dr. V. Deshpande' },
    { code: 'COM', name: 'Department of Commerce', hod_name: 'Dr. S. Iyer' },
    { code: 'BBI', name: 'Department of Banking & Insurance (BBI)', hod_name: 'Prof. K. Mehta' },
    { code: 'BAF', name: 'Department of Accounting & Finance (BAF)', hod_name: 'Prof. R. Nair' },
    { code: 'BMS', name: 'Department of Management Studies (BMS)', hod_name: 'Prof. M. Deshmukh' },
    { code: 'BAMMC', name: 'Department of Mass Media (BAMMC)', hod_name: 'Prof. S. Gokhale' },
  ];
  const deptIds = {};
  for (const d of requiredDepts) {
    let row = db.prepare('SELECT id FROM departments WHERE code = ?').get(d.code);
    if (!row) {
      const r = db.prepare('INSERT INTO departments (code, name, hod_name) VALUES (?, ?, ?)').run(d.code, d.name, d.hod_name);
      row = { id: Number(r.lastInsertRowid) };
    }
    deptIds[d.code] = row.id;
  }

  const requiredProgs = [
    { code: 'BSC-IT', name: 'B.Sc. Information Technology (BSCIT)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'IT' },
    { code: 'MSC-IT', name: 'M.Sc. Information Technology (MSCIT)', level: 'PG', duration: 2, sems: 4, credits: 80, dept: 'IT' },
    { code: 'BSC-DS', name: 'B.Sc. Data Science (DS)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'DS' },
    { code: 'BSC-AI', name: 'B.Sc. Artificial Intelligence (AI)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'AI' },
    { code: 'BCOM', name: 'B.Com. (General)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'COM' },
    { code: 'MCOM', name: 'M.Com. (Advanced Accountancy)', level: 'PG', duration: 2, sems: 4, credits: 80, dept: 'COM' },
    { code: 'BBI', name: 'B.Com. (Banking & Insurance - BBI)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'BBI' },
    { code: 'BCOM-AF', name: 'B.Com. (Accounting & Finance - BAF)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'BAF' },
    { code: 'BMS', name: 'Bachelor of Management Studies (BMS)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'BMS' },
    { code: 'BAMMC', name: 'B.A. in Multimedia & Mass Communication (BAMMC)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'BAMMC' },
  ];
  for (const p of requiredProgs) {
    const existing = db.prepare('SELECT id FROM programmes WHERE code = ?').get(p.code);
    if (!existing) {
      db.prepare(`
        INSERT INTO programmes (code, name, level, duration_years, total_semesters, total_credits, department_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(p.code, p.name, p.level, p.duration, p.sems, p.credits, deptIds[p.dept]);
    } else if (p.code === 'BCOM-AF') {
      db.prepare('UPDATE programmes SET department_id = ? WHERE id = ?').run(deptIds['BAF'], existing.id);
    }
  }
}

function ensureRoleUsers() {
  const passHash = bcrypt.hashSync('Sia@2026', 10);
  const depts = db.prepare('SELECT id, code FROM departments').all();
  const deptMap = Object.fromEntries(depts.map(d => [d.code, d.id]));

  const requiredUsers = [
    { username: 'developer', full_name: 'DevOps & System Architect', email: 'dev@siacollege.edu.in', role: 'Developer', dept: null },
    // Separate HOD & Mentor credentials for all Degree College departments
    { username: 'hod_ds', full_name: 'Prof. A. Kulkarni (HOD Data Science)', email: 'hod.ds@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptMap['DS'] || null },
    { username: 'mentor_ds', full_name: 'Prof. S. Menon (DS Mentor)', email: 'mentor.ds@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['DS'] || null },
    { username: 'hod_ai', full_name: 'Dr. V. Deshpande (HOD AI)', email: 'hod.ai@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptMap['AI'] || null },
    { username: 'mentor_ai', full_name: 'Prof. T. Rao (AI Mentor)', email: 'mentor.ai@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['AI'] || null },
    { username: 'hod_bbi', full_name: 'Prof. K. Mehta (HOD BBI)', email: 'hod.bbi@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptMap['BBI'] || null },
    { username: 'mentor_bbi', full_name: 'Prof. P. Joshi (BBI Mentor)', email: 'mentor.bbi@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['BBI'] || null },
    { username: 'hod_baf', full_name: 'Prof. R. Nair (HOD BAF)', email: 'hod.baf@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptMap['BAF'] || null },
    { username: 'mentor_baf', full_name: 'Prof. D. Shetty (BAF Mentor)', email: 'mentor.baf@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['BAF'] || null },
    { username: 'mentor_com', full_name: 'Prof. N. Kulkarni (Commerce Mentor)', email: 'mentor.com@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['COM'] || null },
    { username: 'hod_bms', full_name: 'Prof. M. Deshmukh (HOD BMS)', email: 'hod.bms@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptMap['BMS'] || null },
    { username: 'mentor_bms', full_name: 'Prof. K. Sawant (BMS Mentor)', email: 'mentor.bms@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['BMS'] || null },
    { username: 'hod_bammc', full_name: 'Prof. S. Gokhale (HOD BAMMC)', email: 'hod.bammc@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptMap['BAMMC'] || null },
    { username: 'mentor_bammc', full_name: 'Prof. A. Patwardhan (BAMMC Mentor)', email: 'mentor.bammc@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptMap['BAMMC'] || null },
    // University of Mumbai College-Level Activity & Programme Coordinators
    { username: 'nss_po', full_name: 'Prof. A. Sawant (NSS Programme Officer)', email: 'nss@siacollege.edu.in', role: 'Activity Coordinator', dept: null, scope: 'NSS' },
    { username: 'dlle_coord', full_name: 'Prof. M. Kamble (DLLE Extension Convenor)', email: 'dlle@siacollege.edu.in', role: 'Activity Coordinator', dept: null, scope: 'DLLE' },
    { username: 'cultural_coord', full_name: 'Prof. S. Deshpande (Cultural Coordinator)', email: 'cultural@siacollege.edu.in', role: 'Activity Coordinator', dept: null, scope: 'Cultural' },
    { username: 'sports_coord', full_name: 'Prof. R. Jadhav (Sports Director)', email: 'sports@siacollege.edu.in', role: 'Activity Coordinator', dept: null, scope: 'Sports' },
    { username: 'prog_coord', full_name: 'Dr. N. Iyer (Programme Coordinator)', email: 'progcoord@siacollege.edu.in', role: 'Activity Coordinator', dept: null, scope: 'Programme' },
  ];
  for (const u of requiredUsers) {
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(u.username);
    if (!exists && (u.dept !== null || u.role === 'Developer' || u.role === 'Activity Coordinator')) {
      db.prepare(`
        INSERT INTO users (username, full_name, email, password_hash, role, department_id, coordinator_scope)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(u.username, u.full_name, u.email, passHash, u.role, u.dept, u.scope || null);
    }
  }

  const studentAccounts = [
    { username: 'student', code: 'SIA24IT001', email: 'student.sia24it001@siacollege.edu.in' },
    { username: 'student_risk', code: 'SIA24IT003', email: 'student.sia24it003@siacollege.edu.in' },
  ];
  for (const sa of studentAccounts) {
    const st = db.prepare('SELECT id, full_name, department_id FROM students WHERE student_code = ?').get(sa.code);
    const u = db.prepare('SELECT id, student_id FROM users WHERE username = ?').get(sa.username);
    if (st && !u) {
      db.prepare(`
        INSERT INTO users (username, full_name, email, password_hash, role, department_id, student_id)
        VALUES (?, ?, ?, ?, 'Student', ?, ?)
      `).run(sa.username, `${st.full_name} (${sa.code})`, sa.email, passHash, st.department_id, st.id);
    } else if (st && u && !u.student_id) {
      db.prepare('UPDATE users SET student_id = ?, department_id = ? WHERE id = ?').run(st.id, st.department_id, u.id);
    }
  }

  // Ensure demo attendance & skill alerts exist for student_risk (SIA24IT003) and student_jc (SIA26JC001)
  const riskSt = db.prepare("SELECT id FROM students WHERE student_code = 'SIA24IT003'").get();
  if (riskSt) {
    const hasAtt = db.prepare('SELECT COUNT(*) as c FROM attendance_records WHERE student_id = ?').get(riskSt.id).c;
    if (hasAtt === 0) {
      db.prepare(`
        INSERT INTO attendance_records (student_id, academic_year, semester, overall_pct, theory_pct, practical_pct, shortage_flag, detention_flag, updated_by_name, updated_by_role, updated_at, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?, datetime('now'), 1)
      `).run(riskSt.id, '2025-26', 4, 64, 60, 70, 'Prof. P. Sharma (Faculty Mentor)', 'Faculty / Mentor');
      db.prepare(`
        INSERT INTO attendance_records (student_id, academic_year, semester, overall_pct, theory_pct, practical_pct, shortage_flag, detention_flag, updated_by_name, updated_by_role, updated_at, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?, datetime('now'), 1)
      `).run(riskSt.id, '2026-27', 5, 58, 55, 63, 'Dr. R. Subramanian (HOD IT)', 'HOD / Department Coordinator');
    }
    const hasSkills = db.prepare('SELECT COUNT(*) as c FROM student_skills WHERE student_id = ?').get(riskSt.id).c;
    if (hasSkills === 0) {
      db.prepare(`
        INSERT INTO student_skills (student_id, skill_name, skill_group, proficiency_pct, evidence_type, remarks, updated_by_name, updated_by_role, updated_at, is_demo)
        VALUES (?, ?, ?, ?, 'faculty_evaluated', ?, ?, ?, datetime('now'), 1)
      `).run(riskSt.id, 'Data Structures & Algorithms', 'Technical', 42, 'Needs weekly lab practice', 'Prof. P. Sharma (Faculty Mentor)', 'Faculty / Mentor');
      db.prepare(`
        INSERT INTO student_skills (student_id, skill_name, skill_group, proficiency_pct, evidence_type, remarks, updated_by_name, updated_by_role, updated_at, is_demo)
        VALUES (?, ?, ?, ?, 'faculty_evaluated', ?, ?, ?, datetime('now'), 1)
      `).run(riskSt.id, 'SQL & Database Design', 'Domain', 55, 'Complete remedial SQL exercises', 'Dr. R. Subramanian (HOD IT)', 'HOD / Department Coordinator');
    }
  }

  // Assign demo CC components to existing students if missing
  const ccAssignments = [
    ['SIA24IT001', 'NSS'],
    ['SIA24IT002', 'Programme'],
    ['SIA24IT003', 'NSS'],
    ['SIA24DS001', 'DLLE'],
    ['SIA24COM01', 'Cultural'],
    ['SIA24AF001', 'Sports'],
    ['SIA24BMS01', 'Cultural'],
  ];
  for (const [code, cc] of ccAssignments) {
    db.prepare('UPDATE students SET cc_component = COALESCE(cc_component, ?) WHERE student_code = ?').run(cc, code);
  }

  // Seed demo Faculty / Mentors for every Degree College department
  const existingFac = db.prepare('SELECT COUNT(*) as c FROM faculty_records').get().c;
  if (existingFac === 0) {
    const insFac = db.prepare(`
      INSERT INTO faculty_records (
        department_id, employee_code, full_name, designation, qualification, specialization,
        working_days, days_present, leaves_taken, pending_leave_requests, leave_type_summary,
        assigned_mentees_count, mentor_meetings_conducted, lectures_planned, lectures_taken,
        syllabus_completion_pct, research_papers_count, fdp_attended_count, status, remarks, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const facRows = [
      ['IT', 'FAC-IT-01', 'Prof. P. Sharma', 'Assistant Professor', 'M.Sc. IT, SET', 'Cloud & Full-Stack', 180, 174, 4, 0, 'CL: 3, ML: 1', 18, 8, 120, 116, 96.5, 3, 2, 'Active', 'Lead TY B.Sc. IT Mentor'],
      ['IT', 'FAC-IT-02', 'Prof. S. Gawde', 'Assistant Professor', 'M.Tech (CS)', 'Cyber Security & Networks', 180, 166, 9, 1, 'CL: 5, ML: 4', 16, 6, 120, 110, 91.0, 2, 3, 'Active', '1 Medical Leave pending approval'],
      ['DS', 'FAC-DS-01', 'Prof. S. Menon', 'Assistant Professor', 'M.Sc. DS, NET', 'Machine Learning', 180, 176, 3, 0, 'CL: 2, EL: 1', 15, 7, 110, 108, 98.0, 4, 2, 'Active', 'Data Science Lab In-Charge'],
      ['DS', 'FAC-DS-02', 'Prof. R. Chavan', 'Assistant Professor', 'M.E. (IT)', 'Big Data & Statistics', 180, 162, 12, 1, 'CL: 6, ML: 6', 14, 5, 110, 98, 88.5, 1, 1, 'On Leave', 'On 3-day Duty Leave for FDP'],
      ['AI', 'FAC-AI-01', 'Prof. T. Rao', 'Assistant Professor', 'Ph.D. (AI)', 'Deep Learning & NLP', 180, 175, 4, 0, 'CL: 4', 15, 7, 115, 112, 95.0, 5, 3, 'Active', 'AI Research Cell Coordinator'],
      ['AI', 'FAC-AI-02', 'Prof. N. Bhave', 'Assistant Professor', 'M.Tech (AI)', 'Computer Vision', 180, 170, 6, 0, 'CL: 4, ML: 2', 12, 6, 115, 108, 92.0, 2, 2, 'Active', 'FY AI Mentor'],
      ['COM', 'FAC-COM-01', 'Prof. N. Kulkarni', 'Associate Professor', 'Ph.D., M.Com.', 'Corporate Accounting', 180, 173, 5, 0, 'CL: 3, EL: 2', 22, 7, 130, 125, 95.0, 4, 2, 'Active', 'M.Com. Research Guide'],
      ['COM', 'FAC-COM-02', 'Prof. V. Joshi', 'Assistant Professor', 'M.Com., NET', 'Business Economics', 180, 168, 8, 1, 'CL: 5, ML: 3', 20, 6, 130, 118, 90.0, 1, 2, 'Active', '1 CL request awaiting HOD review'],
      ['BBI', 'FAC-BBI-01', 'Prof. P. Joshi', 'Assistant Professor', 'M.Com., MBA (Fin)', 'Banking & Risk Mgmt', 180, 174, 4, 0, 'CL: 4', 18, 7, 120, 115, 94.0, 2, 2, 'Active', 'BBI Internship Mentor'],
      ['BBI', 'FAC-BBI-02', 'Prof. A. Tendulkar', 'Assistant Professor', 'M.Com., SET', 'Insurance & Treasury', 180, 169, 7, 0, 'CL: 5, ML: 2', 16, 5, 120, 110, 91.5, 1, 1, 'Active', 'SY BBI Class Mentor'],
      ['BAF', 'FAC-BAF-01', 'Prof. D. Shetty', 'Assistant Professor', 'CA, M.Com.', 'Direct & Indirect Tax', 180, 175, 3, 0, 'CL: 3', 19, 8, 125, 121, 96.0, 3, 2, 'Active', 'GST & Tally Lab Coordinator'],
      ['BAF', 'FAC-BAF-02', 'Prof. M. Parab', 'Assistant Professor', 'M.Com., NET', 'Financial Auditing', 180, 167, 8, 1, 'CL: 4, ML: 4', 17, 6, 125, 114, 89.5, 2, 2, 'Active', '1 Leave request pending'],
      ['BMS', 'FAC-BMS-01', 'Prof. K. Sawant', 'Assistant Professor', 'MMS, NET', 'Marketing & Strategy', 180, 172, 5, 0, 'CL: 3, EL: 2', 18, 7, 120, 114, 93.5, 2, 3, 'Active', 'BMS Placement Liaison'],
      ['BMS', 'FAC-BMS-02', 'Prof. R. Gokhale', 'Assistant Professor', 'MBA (HR)', 'Organizational Behaviour', 180, 170, 6, 0, 'CL: 4, ML: 2', 16, 6, 120, 112, 92.0, 2, 2, 'Active', 'Case-Study Club Advisor'],
      ['BAMMC', 'FAC-MMC-01', 'Prof. A. Patwardhan', 'Assistant Professor', 'M.A. (Mass Comm)', 'Journalism & Media Law', 180, 173, 5, 0, 'CL: 3, ML: 2', 16, 7, 115, 110, 94.0, 2, 2, 'Active', 'Media Studio In-Charge'],
      ['BAMMC', 'FAC-MMC-02', 'Prof. S. Salvi', 'Assistant Professor', 'M.A. (Film & TV)', 'Digital Production & PR', 180, 165, 9, 1, 'CL: 5, ML: 4', 15, 5, 115, 104, 89.0, 1, 2, 'Active', '1 Leave request pending'],
    ];
    for (const f of facRows) {
      const dId = deptMap[f[0]];
      if (dId) {
        insFac.run(dId, f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9], f[10], f[11], f[12], f[13], f[14], f[15], f[16], f[17], f[18], f[19]);
      }
    }
  }
}

function seedCoreFramework() {
  const existingDims = db.prepare('SELECT COUNT(*) as c FROM dimensions').get().c;
  if (existingDims > 0) {
    ensureDegreeCollegeFramework();
    ensureRoleUsers();
    return;
  }

  // 1. Departments
  const depts = [
    { code: 'IT', name: 'Department of Information Technology', hod_name: 'Dr. R. Subramanian' },
    { code: 'DS', name: 'Department of Data Science & AI', hod_name: 'Prof. A. Kulkarni' },
    { code: 'COM', name: 'Department of Commerce & Accountancy', hod_name: 'Dr. S. Iyer' },
    { code: 'BMS', name: 'Department of Management Studies', hod_name: 'Prof. M. Deshmukh' },
  ];
  const insertDept = db.prepare('INSERT INTO departments (code, name, hod_name) VALUES (?, ?, ?)');
  const deptIds = {};
  for (const d of depts) {
    const res = insertDept.run(d.code, d.name, d.hod_name);
    deptIds[d.code] = Number(res.lastInsertRowid);
  }

  // 2. Programmes (UG & PG)
  const progs = [
    { code: 'BSC-IT', name: 'B.Sc. Information Technology', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'IT' },
    { code: 'BSC-DS', name: 'B.Sc. Data Science', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'DS' },
    { code: 'BCOM', name: 'B.Com. (General)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'COM' },
    { code: 'BCOM-AF', name: 'B.Com. (Accounting & Finance)', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'COM' },
    { code: 'BMS', name: 'Bachelor of Management Studies', level: 'UG', duration: 3, sems: 6, credits: 120, dept: 'BMS' },
    { code: 'MSC-IT', name: 'M.Sc. Information Technology', level: 'PG', duration: 2, sems: 4, credits: 80, dept: 'IT' },
    { code: 'MCOM', name: 'M.Com. (Advanced Accountancy)', level: 'PG', duration: 2, sems: 4, credits: 80, dept: 'COM' },
  ];
  const insertProg = db.prepare(`
    INSERT INTO programmes (code, name, level, duration_years, total_semesters, total_credits, department_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const progIds = {};
  for (const p of progs) {
    const res = insertProg.run(p.code, p.name, p.level, p.duration, p.sems, p.credits, deptIds[p.dept]);
    progIds[p.code] = Number(res.lastInsertRowid);
  }

  // 3. Users for all 7 roles
  const passHash = bcrypt.hashSync('Sia@2026', 10);
  const users = [
    { username: 'admin', full_name: 'System Administrator', email: 'admin@siacollege.edu.in', role: 'Administrator', dept: null },
    { username: 'principal', full_name: 'Dr. Padmaja Arvind (Principal)', email: 'principal@siacollege.edu.in', role: 'Principal', dept: null },
    { username: 'iqac', full_name: 'Dr. N. Venkatesh (IQAC Coordinator)', email: 'iqac@siacollege.edu.in', role: 'IQAC Coordinator', dept: null },
    { username: 'exam', full_name: 'Prof. K. Nair (Exam Committee)', email: 'exam@siacollege.edu.in', role: 'Examination Committee', dept: null },
    { username: 'hod_it', full_name: 'Dr. R. Subramanian (HOD IT)', email: 'hod.it@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptIds['IT'] },
    { username: 'hod_com', full_name: 'Dr. S. Iyer (HOD Commerce)', email: 'hod.com@siacollege.edu.in', role: 'HOD / Department Coordinator', dept: deptIds['COM'] },
    { username: 'mentor_it', full_name: 'Prof. P. Sharma (Faculty Mentor)', email: 'mentor.it@siacollege.edu.in', role: 'Faculty / Mentor', dept: deptIds['IT'] },
    { username: 'deo', full_name: 'Mr. V. Patil (Data Entry Operator)', email: 'deo@siacollege.edu.in', role: 'Data Entry Operator', dept: null },
    { username: 'developer', full_name: 'DevOps & System Architect', email: 'dev@siacollege.edu.in', role: 'Developer', dept: null },
  ];
  const insertUser = db.prepare(`
    INSERT INTO users (username, full_name, email, password_hash, role, department_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const u of users) {
    insertUser.run(u.username, u.full_name, u.email, passHash, u.role, u.dept);
  }

  // 4. Eight Dimensions (A-H)
  const dims = [
    { code: 'A', name: 'Academic Progression', short_name: 'Academic', description: 'Subject knowledge, conceptual understanding, examination performance, SGPA/CGPA progression, and credit completion.', weight: 20 },
    { code: 'B', name: 'Technical and Practical Skill Development', short_name: 'Technical Skills', description: 'Programme-configurable practical, laboratory, software, and applied domain competencies.', weight: 15 },
    { code: 'C', name: 'Communication and Soft Skill Development', short_name: 'Soft Skills', description: 'Communication, presentation, teamwork, leadership, critical thinking, and professional ethics.', weight: 10 },
    { code: 'D', name: 'Co-curricular and Experiential Learning', short_name: 'Co-curricular', description: 'Transition from passive attendance to active participation, leadership, and event organisation.', weight: 10 },
    { code: 'E', name: 'Research, Innovation and Project Development', short_name: 'Research & Projects', description: 'Research awareness, problem identification, data analysis, prototypes, and publications.', weight: 10 },
    { code: 'F', name: 'Career Readiness and Higher Education Progression', short_name: 'Career & Higher Ed', description: 'Employability, internships, certifications, competitive exam preparation, higher education, and entrepreneurship.', weight: 15 },
    { code: 'G', name: 'Personal Development and Student Engagement', short_name: 'Personal Dev', description: 'Self-confidence, independent learning, digital literacy, adaptability, and social responsibility.', weight: 10 },
    { code: 'H', name: 'Student Satisfaction and Institutional Contribution', short_name: 'Satisfaction', description: 'Teaching-learning quality, labs, library, mentoring effectiveness, and institutional support.', weight: 10 },
  ];
  const insertDim = db.prepare('INSERT INTO dimensions (code, name, short_name, description, default_weight) VALUES (?, ?, ?, ?, ?)');
  const insertWeight = db.prepare('INSERT INTO dimension_weights (programme_id, purpose, dimension_code, weight) VALUES (NULL, ?, ?, ?)');
  for (const d of dims) {
    insertDim.run(d.code, d.name, d.short_name, d.description, d.weight);
    insertWeight.run('Institutional Holistic', d.code, d.weight);
  }

  // 5. Dimension Parameters (Institution-wide + Programme-specific examples)
  const paramsByDim = {
    A: [
      ['academic_perf', 'Academic Performance'],
      ['subject_knowledge', 'Subject Knowledge'],
      ['conceptual_understanding', 'Conceptual Understanding'],
      ['exam_performance', 'Examination Performance'],
      ['academic_consistency', 'Academic Consistency'],
      ['backlog_status', 'Backlog Status & Clearance'],
      ['sem_improvement', 'Semester-wise Improvement'],
      ['credit_completion', 'Credit Accumulation & Completion'],
      ['sgpa_cgpa_prog', 'SGPA & CGPA Progression'],
      ['prog_completion', 'Programme Completion Readiness'],
    ],
    B: [
      ['programming_skills', 'Programming Skills'],
      ['database_skills', 'Database Skills'],
      ['problem_solving', 'Problem-Solving Ability'],
      ['software_proficiency', 'Software Proficiency'],
      ['project_dev', 'Project Development'],
      ['tech_docs', 'Technical Documentation'],
      ['lab_performance', 'Laboratory Performance'],
      ['practical_impl', 'Practical Implementation'],
      ['tool_proficiency', 'Tool & Technology Proficiency'],
      ['theory_application', 'Ability to Apply Theoretical Concepts'],
    ],
    C: [
      ['communication', 'Communication'],
      ['presentation', 'Presentation'],
      ['teamwork', 'Teamwork'],
      ['leadership', 'Leadership'],
      ['critical_thinking', 'Critical Thinking'],
      ['time_management', 'Time Management'],
      ['prof_behaviour', 'Professional Behaviour'],
      ['soft_problem_solving', 'Problem-Solving'],
      ['collaboration', 'Collaboration'],
      ['conflict_mgmt', 'Conflict Management'],
    ],
    D: [
      ['event_participation', 'Co-curricular Participation Breadth'],
      ['contribution_depth', 'Depth of Contribution & Role'],
      ['club_involvement', 'Departmental Club Engagement'],
      ['experiential_learning', 'Experiential & Industrial Learning'],
      ['leadership_events', 'Event Coordination & Leadership'],
    ],
    E: [
      ['research_awareness', 'Research Awareness'],
      ['problem_id', 'Problem Identification'],
      ['data_collection', 'Data Collection'],
      ['data_analysis', 'Data Analysis'],
      ['interpretation', 'Interpretation of Findings'],
      ['innovation', 'Innovation'],
      ['project_execution', 'Project Development'],
      ['tech_presentation', 'Technical Presentation'],
      ['research_docs', 'Research Documentation'],
      ['prototype_dev', 'Prototype Development'],
    ],
    F: [
      ['career_awareness', 'Career Awareness'],
      ['higher_ed_awareness', 'Higher Education Awareness'],
      ['pathway_id', 'Career Pathway Identification'],
      ['comp_exam_prep', 'Competitive Examination Preparation'],
      ['employability', 'Employability Skills'],
      ['interview_readiness', 'Interview Readiness'],
      ['certifications', 'Professional Certifications'],
      ['entrepreneurship', 'Entrepreneurship'],
      ['internship_exp', 'Internship Experience'],
      ['placement_readiness', 'Placement Readiness'],
    ],
    G: [
      ['self_confidence', 'Self-Confidence'],
      ['independent_learning', 'Independent Learning'],
      ['digital_literacy', 'Digital Literacy'],
      ['decision_making', 'Decision-Making'],
      ['adaptability', 'Adaptability'],
      ['ethical_behaviour', 'Ethical Behaviour'],
      ['social_responsibility', 'Social Responsibility'],
      ['prof_awareness', 'Professional Awareness'],
      ['self_learning', 'Self-Learning Habits'],
      ['initiative', 'Initiative & Responsibility'],
    ],
    H: [
      ['teaching_learning', 'Teaching-Learning Methods'],
      ['lab_facilities', 'Laboratory Facilities'],
      ['library_facilities', 'Library Facilities'],
      ['mentoring_effectiveness', 'Mentoring Effectiveness'],
      ['workshops_lectures', 'Workshops & Expert Lectures'],
      ['remedial_teaching', 'Remedial Teaching'],
      ['curriculum_relevance', 'Curriculum Relevance'],
      ['practical_opportunities', 'Practical Learning Opportunities'],
      ['faculty_support', 'Faculty Support'],
      ['overall_satisfaction', 'Overall Programme Satisfaction'],
    ],
  };

  const insertParam = db.prepare(`
    INSERT INTO dimension_parameters (dimension_code, programme_id, parameter_key, parameter_name, description)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const [dimCode, list] of Object.entries(paramsByDim)) {
    for (const [key, name] of list) {
      insertParam.run(dimCode, null, key, name, `Standard institutional parameter for ${name}`);
    }
  }

  // Programme-specific Dimension B parameters for B.Com. & B.Com. A&F (non-IT practical competencies)
  const commerceBParams = [
    ['accounting_tally', 'Accounting & Tally ERP Proficiency'],
    ['financial_modeling', 'Spreadsheet & Financial Modelling'],
    ['taxation_gst', 'Taxation & GST Practical Filing'],
    ['audit_case_study', 'Audit & Case-Study Analysis'],
  ];
  for (const comCode of ['BCOM', 'BCOM-AF']) {
    for (const [key, name] of commerceBParams) {
      insertParam.run('B', progIds[comCode], key, name, `Commerce-specific practical competency: ${name}`);
    }
  }

  // 6. Default Questionnaires (reusable across Entry and Exit)
  const q1 = db.prepare(`
    INSERT INTO questionnaires (title, questionnaire_type, dimension_code, reusable_entry_exit, description, is_demo)
    VALUES (?, ?, ?, 1, ?, 0)
  `).run(
    'Personal Development & Self-Confidence Questionnaire (Entry / Exit)',
    'Student Self-Assessment',
    'G',
    'Standardised entry and exit questionnaire measuring confidence, independent learning, digital literacy, and responsibility.'
  );
  const insertQItem = db.prepare(`
    INSERT INTO questionnaire_questions (questionnaire_id, question_text, question_type, options_json, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  const gQuestions = [
    'I feel confident expressing my ideas and participating in academic discussions.',
    'I can plan and pursue independent self-learning beyond classroom lectures.',
    'I am comfortable using digital tools and academic software for my coursework.',
    'I can evaluate alternatives and make responsible academic/career decisions.',
    'I actively take initiative and demonstrate ethical and social responsibility.',
  ];
  gQuestions.forEach((qt, idx) => insertQItem.run(q1.lastInsertRowid, qt, 'five_point', null, idx + 1));

  const q2 = db.prepare(`
    INSERT INTO questionnaires (title, questionnaire_type, dimension_code, reusable_entry_exit, description, is_demo)
    VALUES (?, ?, ?, 1, ?, 0)
  `).run(
    'Institutional Contribution & Student Satisfaction Survey',
    'Student Satisfaction Survey',
    'H',
    'Evaluates teaching-learning effectiveness, laboratories, library, mentoring, and remedial support.'
  );
  const hQuestions = [
    'Teaching-learning methods effectively helped me understand core concepts.',
    'Laboratory and practical facilities were adequate and accessible.',
    'Mentoring and faculty support contributed positively to my progression.',
    'Workshops, expert lectures, and remedial sessions enhanced my readiness.',
  ];
  hQuestions.forEach((qt, idx) => insertQItem.run(q2.lastInsertRowid, qt, 'five_point', null, idx + 1));

  ensureDegreeCollegeFramework();
  ensureRoleUsers();
}

function seedDemoData() {
  const existingDemo = db.prepare('SELECT COUNT(*) as c FROM students WHERE is_demo = 1').get().c;
  if (existingDemo > 0) return { seeded: false, message: 'Demonstration data already present.' };

  const progs = db.prepare('SELECT id, code, department_id FROM programmes').all();
  const progByCode = Object.fromEntries(progs.map(p => [p.code, p]));
  const mentor = db.prepare("SELECT id FROM users WHERE role = 'Faculty / Mentor' LIMIT 1").get();
  const mentorId = mentor ? mentor.id : 1;

  const demoStudents = [
    // Cohort 2024-25 (now in TY 2026-27!)
    { code: 'SIA24IT001', name: 'Aarav Kulkarni', gender: 'Male', cohort: '2024-25', prog: 'BSC-IT', year: 'TY', sem: 5, status: 'Active', hsc: 82.4 },
    { code: 'SIA24IT002', name: 'Sneha Iyer', gender: 'Female', cohort: '2024-25', prog: 'BSC-IT', year: 'TY', sem: 5, status: 'Active', hsc: 88.0 },
    { code: 'SIA24IT003', name: 'Rohan Deshmukh', gender: 'Male', cohort: '2024-25', prog: 'BSC-IT', year: 'TY', sem: 5, status: 'Active', hsc: 64.5, atRisk: true },
    { code: 'SIA24DS001', name: 'Meera Nair', gender: 'Female', cohort: '2024-25', prog: 'BSC-DS', year: 'TY', sem: 5, status: 'Active', hsc: 91.2 },
    { code: 'SIA24COM01', name: 'Siddharth Joshi', gender: 'Male', cohort: '2024-25', prog: 'BCOM', year: 'TY', sem: 5, status: 'Active', hsc: 76.0 },
    { code: 'SIA24AF001', name: 'Priya Menon', gender: 'Female', cohort: '2024-25', prog: 'BCOM-AF', year: 'TY', sem: 5, status: 'Active', hsc: 85.6 },
    { code: 'SIA24BMS01', name: 'Karan Shetty', gender: 'Male', cohort: '2024-25', prog: 'BMS', year: 'TY', sem: 5, status: 'Active', hsc: 79.3 },

    // Cohort 2023-24 (Graduated in 2025-26)
    { code: 'SIA23IT001', name: 'Ananya Subramanian', gender: 'Female', cohort: '2023-24', prog: 'BSC-IT', year: 'Graduated', sem: 6, status: 'Graduated', hsc: 89.5 },
    { code: 'SIA23DS001', name: 'Vikram Rao', gender: 'Male', cohort: '2023-24', prog: 'BSC-DS', year: 'Graduated', sem: 6, status: 'Graduated', hsc: 84.0 },
    { code: 'SIA23COM01', name: 'Pooja Kamat', gender: 'Female', cohort: '2023-24', prog: 'BCOM', year: 'Graduated', sem: 6, status: 'Graduated', hsc: 78.2 },

    // Cohort 2025-26 (now in SY 2026-27)
    { code: 'SIA25IT001', name: 'Tanvi Patil', gender: 'Female', cohort: '2025-26', prog: 'BSC-IT', year: 'SY', sem: 3, status: 'Active', hsc: 80.1 },
    { code: 'SIA25MSC01', name: 'Aditya Gokhale', gender: 'Male', cohort: '2025-26', prog: 'MSC-IT', year: 'PG2', sem: 3, status: 'Active', hsc: 86.4 },
    { code: 'SIA25MCOM1', name: 'Divya Krishnan', gender: 'Female', cohort: '2025-26', prog: 'MCOM', year: 'PG2', sem: 3, status: 'Active', hsc: 83.0 },

    // Cohort 2026-27 (FY Entry)
    { code: 'SIA26IT001', name: 'Nikhil Sawant', gender: 'Male', cohort: '2026-27', prog: 'BSC-IT', year: 'FY', sem: 1, status: 'Active', hsc: 74.8 },
    { code: 'SIA26DS001', name: 'Ishita Verma', gender: 'Female', cohort: '2026-27', prog: 'BSC-DS', year: 'FY', sem: 1, status: 'Active', hsc: 87.2 },

    // Additional Degree College Departments (BBI, BAF, AI, BAMMC) & CC Component assignments
    { code: 'SIA26BBI01', name: 'Rohan Parab', gender: 'Male', cohort: '2026-27', prog: 'BBI', year: 'FY', sem: 1, status: 'Active', hsc: 78.4, cc: 'DLLE' },
    { code: 'SIA25BBI01', name: 'Shreya Naik', gender: 'Female', cohort: '2025-26', prog: 'BBI', year: 'SY', sem: 3, status: 'Active', hsc: 81.2, cc: 'NSS' },
    { code: 'SIA26AI001', name: 'Aryan Tiwari', gender: 'Male', cohort: '2026-27', prog: 'BSC-AI', year: 'FY', sem: 1, status: 'Active', hsc: 86.0, cc: 'Programme' },
    { code: 'SIA25AI001', name: 'Kavya Nair', gender: 'Female', cohort: '2025-26', prog: 'BSC-AI', year: 'SY', sem: 3, status: 'Active', hsc: 89.4, cc: 'Programme' },
    { code: 'SIA26MMC01', name: 'Zoya Khan', gender: 'Female', cohort: '2026-27', prog: 'BAMMC', year: 'FY', sem: 1, status: 'Active', hsc: 82.0, cc: 'Cultural' },
    { code: 'SIA25MMC01', name: 'Yash Mane', gender: 'Male', cohort: '2025-26', prog: 'BAMMC', year: 'SY', sem: 3, status: 'Active', hsc: 79.5, cc: 'Sports' },
    { code: 'SIA24DS002', name: 'Kunal Chavan', gender: 'Male', cohort: '2024-25', prog: 'BSC-DS', year: 'TY', sem: 5, status: 'Active', hsc: 82.0, cc: 'Sports' },
    { code: 'SIA25BMS01', name: 'Neha Rane', gender: 'Female', cohort: '2025-26', prog: 'BMS', year: 'SY', sem: 3, status: 'Active', hsc: 80.5, cc: 'Cultural' },
    { code: 'SIA25AF001', name: 'Rutuja Mahajan', gender: 'Female', cohort: '2025-26', prog: 'BCOM-AF', year: 'SY', sem: 3, status: 'Active', hsc: 84.8, cc: 'DLLE' },
  ];

  const insertStudent = db.prepare(`
    INSERT INTO students (student_code, full_name, email, phone, gender, admission_cohort, programme_id, department_id, current_year, current_semester, status, hsc_percentage, mentor_id, cc_component, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const insertProgRec = db.prepare(`
    INSERT INTO academic_progression (student_id, admission_cohort, academic_year, programme_id, year_of_study, semester, sgpa, cgpa, marks_percentage, credits_earned, credits_required, result_status, promotion_status, backlog_count, backlogs_cleared, graduation_status, completion_year, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const insertAssess = db.prepare(`
    INSERT INTO assessments (student_id, dimension_code, parameter_id, academic_year, semester, stage, assessor_type, assessor_id, score, is_na, remarks, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1)
  `);

  const allParams = db.prepare('SELECT * FROM dimension_parameters WHERE programme_id IS NULL').all();
  const paramsByDim = {};
  for (const p of allParams) {
    if (!paramsByDim[p.dimension_code]) paramsByDim[p.dimension_code] = [];
    paramsByDim[p.dimension_code].push(p);
  }

  for (const st of demoStudents) {
    const pInfo = progByCode[st.prog];
    const email = `${st.code.toLowerCase()}@siacollege.edu.in`;
    const res = insertStudent.run(
      st.code, st.name, email, '9820012345', st.gender, st.cohort,
      pInfo.id, pInfo.department_id, st.year, st.sem, st.status, st.hsc, mentorId, st.cc || null
    );
    const sid = Number(res.lastInsertRowid);

    // Historical academic progression
    if (st.cohort === '2024-25') {
      const baseSgpa = st.atRisk ? 5.2 : 7.4;
      insertProgRec.run(sid, '2024-25', '2024-25', pInfo.id, 'FY', 1, baseSgpa, baseSgpa, baseSgpa * 9.5, st.atRisk ? 16 : 20, 20, st.atRisk ? 'ATKT' : 'Pass', st.atRisk ? 'Promoted with ATKT' : 'Promoted', st.atRisk ? 2 : 0, 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2024-25', '2024-25', pInfo.id, 'FY', 2, baseSgpa + 0.3, baseSgpa + 0.15, (baseSgpa + 0.3) * 9.5, 20, 20, st.atRisk ? 'ATKT' : 'Pass', st.atRisk ? 'Promoted with ATKT' : 'Promoted', st.atRisk ? 2 : 0, st.atRisk ? 1 : 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2024-25', '2025-26', pInfo.id, 'SY', 3, baseSgpa + 0.6, baseSgpa + 0.35, (baseSgpa + 0.6) * 9.5, 20, 20, 'Pass', 'Promoted', st.atRisk ? 1 : 0, st.atRisk ? 1 : 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2024-25', '2025-26', pInfo.id, 'SY', 4, baseSgpa + 0.9, baseSgpa + 0.55, (baseSgpa + 0.9) * 9.5, 20, 20, 'Pass', 'Promoted', 0, st.atRisk ? 2 : 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2024-25', '2026-27', pInfo.id, 'TY', 5, st.atRisk ? 6.1 : 8.6, st.atRisk ? 5.9 : 8.1, (st.atRisk ? 6.1 : 8.6) * 9.5, 20, 20, 'Pass', 'In Progress', 0, 0, 'Not Graduated', null);
    } else if (st.cohort === '2023-24') {
      insertProgRec.run(sid, '2023-24', '2023-24', pInfo.id, 'FY', 1, 7.6, 7.6, 72.2, 20, 20, 'Pass', 'Promoted', 0, 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2023-24', '2024-25', pInfo.id, 'SY', 3, 8.2, 7.9, 77.9, 20, 20, 'Pass', 'Promoted', 0, 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2023-24', '2025-26', pInfo.id, 'TY', 6, 8.9, 8.4, 84.5, 20, 20, 'Pass', 'Graduated', 0, 0, 'Graduated', '2025-26');
    } else if (st.cohort === '2025-26') {
      const yr1 = st.year === 'PG2' ? 'PG1' : 'FY';
      const yr2 = st.year === 'PG2' ? 'PG2' : 'SY';
      insertProgRec.run(sid, '2025-26', '2025-26', pInfo.id, yr1, 1, 7.8, 7.8, 74.1, 20, 20, 'Pass', 'Promoted', 0, 0, 'Not Graduated', null);
      insertProgRec.run(sid, '2025-26', '2026-27', pInfo.id, yr2, 3, 8.3, 8.05, 78.8, 20, 20, 'Pass', 'In Progress', 0, 0, 'Not Graduated', null);
    } else {
      insertProgRec.run(sid, '2026-27', '2026-27', pInfo.id, 'FY', 1, 7.5, 7.5, 71.2, 20, 20, 'Pass', 'In Progress', 0, 0, 'Not Graduated', null);
    }

    // 8-Dimension Entry & Exit/Periodic Assessments
    for (const dimCode of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
      const pList = (paramsByDim[dimCode] || []).slice(0, 4);
      for (const param of pList) {
        const entryVal = st.atRisk ? 2 : (st.hsc > 85 ? 3 : 2.5);
        insertAssess.run(sid, dimCode, param.id, st.cohort, 1, 'Entry', 'Faculty', mentorId, Math.round(entryVal), 'Demo entry baseline');

        if (st.cohort === '2024-25' || st.cohort === '2023-24') {
          const exitVal = st.atRisk ? 2.5 : (st.hsc > 85 ? 4.6 : 4.1);
          const exitYear = st.cohort === '2023-24' ? '2025-26' : '2026-27';
          insertAssess.run(sid, dimCode, param.id, exitYear, st.cohort === '2023-24' ? 6 : 5, 'Exit', 'Faculty', mentorId, Math.min(5, Math.round(exitVal)), 'Demo exit evaluation');
        } else if (st.cohort === '2025-26') {
          insertAssess.run(sid, dimCode, param.id, '2026-27', 3, 'Periodic', 'Faculty', mentorId, 4, 'Demo periodic evaluation');
        }
      }
    }
  }

  // Co-curricular activities (Dimension D)
  const firstStudent = db.prepare("SELECT id FROM students WHERE student_code = 'SIA24IT001'").get();
  const secondStudent = db.prepare("SELECT id FROM students WHERE student_code = 'SIA24IT002'").get();
  const gradStudent = db.prepare("SELECT id FROM students WHERE student_code = 'SIA23IT001'").get();

  if (firstStudent && secondStudent && gradStudent) {
    const insertAct = db.prepare(`
      INSERT INTO cocurricular_activities (student_id, activity_name, category, activity_date, academic_year, organising_department, participation_level, participation_label, role_of_student, achievement, faculty_coordinator, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertAct.run(firstStudent.id, 'Tech-Know Club Coding Workshop', 'Technical Events', '2024-09-14', '2024-25', 'Information Technology', 2, 'Participant', 'Attendee & Lab Participant', 'Completion Certificate', 'Prof. P. Sharma');
    insertAct.run(firstStudent.id, 'Nova-Tech Intercollegiate Fest', 'Technical Events', '2025-12-10', '2025-26', 'Information Technology', 7, 'Event coordinator', 'Technical Event Coordinator', 'Successfully led 40+ participants', 'Dr. R. Subramanian');
    insertAct.run(secondStudent.id, 'Smart India Hackathon Internal Round', 'Hackathons', '2025-08-22', '2025-26', 'Information Technology', 5, 'Prize winner or achiever', 'Team Lead', '1st Prize Winner', 'Prof. P. Sharma');
    insertAct.run(gradStudent.id, 'DLLE Community Literacy Drive', 'Extension Activities', '2025-01-18', '2024-25', 'NSS / DLLE', 8, 'Team leader', 'Student Team Leader', 'Best Volunteer Award', 'Dr. S. Iyer');

    // Research & Projects (Dimension E)
    const insertProj = db.prepare(`
      INSERT INTO research_projects (student_id, title, project_type, academic_year, stage, domain, guide_name, rubric_score, innovation_score, status, publication_details, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertProj.run(firstStudent.id, 'Smart Campus Attendance & Analytics Portal', 'Major Project', '2026-27', 'TY', 'Full-Stack Web & Analytics', 'Dr. R. Subramanian', 4.5, 4.2, 'Completed', 'Presented at SIA Tech Symposium 2026');
    insertProj.run(secondStudent.id, 'AI-Based Early Dropout Prediction Model', 'Research Paper', '2026-27', 'TY', 'Machine Learning', 'Prof. A. Kulkarni', 4.8, 4.7, 'Published', 'Published in University UG Research Journal');
    insertProj.run(gradStudent.id, 'Automated Grievance Redressal Chatbot', 'Prototype', '2025-26', 'TY', 'NLP & Automation', 'Dr. R. Subramanian', 4.6, 4.5, 'Awarded', 'Best TY Project Award');

    // Career Outcomes (Dimension F - Higher Ed & Competitive Exams distinctly tracked)
    const insertOutcome = db.prepare(`
      INSERT INTO career_outcomes (student_id, academic_year, stage, career_pathway, internship_company, internship_duration, certifications, competitive_exam_prep, higher_ed_applied, outcome_category, organization_or_institution, package_or_details, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertOutcome.run(gradStudent.id, '2025-26', 'Post-Graduation', 'Employment', 'TCS Digital', '3 Months', 'AWS Cloud Practitioner', null, null, 'Employment', 'Tata Consultancy Services', '7.0 LPA', );
    const gradDs = db.prepare("SELECT id FROM students WHERE student_code = 'SIA23DS001'").get();
    if (gradDs) {
      insertOutcome.run(gradDs.id, '2025-26', 'Post-Graduation', 'Higher Education', 'Fractal Analytics', '2 Months', 'Python for Data Science', 'MAH-MCA-CET / GATE', 'M.Sc. Data Science (University of Mumbai)', 'Higher Education', 'University of Mumbai - Kalina', 'Admitted to M.Sc. Data Science');
    }
    const gradCom = db.prepare("SELECT id FROM students WHERE student_code = 'SIA23COM01'").get();
    if (gradCom) {
      insertOutcome.run(gradCom.id, '2025-26', 'Post-Graduation', 'Competitive Examination', null, null, 'Tally Prime & GST', 'CA Intermediate / MPSC', 'M.Com.', 'Competitive Examination', 'ICAI / MPSC', 'Preparing for CA Intermediate & MPSC');
    }

    // Intervention record for at-risk student
    const atRiskStudent = db.prepare("SELECT id FROM students WHERE student_code = 'SIA24IT003'").get();
    if (atRiskStudent) {
      db.prepare(`
        INSERT INTO interventions (student_id, mentor_id, mentor_name, intervention_date, trigger_reason, identified_issue, support_provided, remedial_action, counselling_notes, follow_up_date, improvement_observed, closure_status, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `).run(
        atRiskStudent.id, mentorId, 'Prof. P. Sharma', '2025-07-15',
        'Multiple active backlogs (2)',
        'Difficulty in Data Structures & Discrete Mathematics during FY',
        'Weekly peer-assisted lab sessions and extra faculty mentoring',
        'Assigned structured remedial worksheets and mock practicals',
        'Student responded positively; improved confidence in coding',
        '2026-01-20', 'Cleared both FY backlogs by SY Sem 4; SGPA improved from 5.2 to 6.1', 'Closed'
      );
    }

    // Seed subject_records, attendance_records, student_skills, and student_feedback for SIA24IT001
    const insSub = db.prepare(`
      INSERT INTO subject_records (student_id, academic_year, semester, subject_code, subject_name, subject_type, category, prerequisite_code, internal_marks, internal_max, external_marks, external_max, total_marks, total_max, grade, grade_points, credits, attempts, result_status, class_avg_marks, class_topper_marks, unit_test_pct, mid_sem_pct, end_sem_pct, practical_exam_pct, journal_pct, viva_pct, lab_attendance_pct, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insSub.run(firstStudent.id, '2024-25', 1, 'USIT101', 'Imperative Programming', 'theory', 'programming', null, 20, 25, 56, 75, 76, 100, 'A', 8, 4, 1, 'Pass', 64, 92, 72, 74, 75, 84, 88, 82, 92);
    insSub.run(firstStudent.id, '2024-25', 1, 'USIT102', 'Discrete Mathematics', 'theory', 'math', null, 18, 25, 48, 75, 66, 100, 'B+', 7, 4, 1, 'Pass', 60, 89, 64, 65, 64, null, null, null, null);
    insSub.run(firstStudent.id, '2024-25', 2, 'USIT201', 'Object Oriented Programming', 'practical', 'programming', 'USIT101', 22, 25, 62, 75, 84, 100, 'O', 9, 4, 1, 'Pass', 68, 95, 78, 80, 83, 88, 90, 86, 94);
    insSub.run(firstStudent.id, '2025-26', 3, 'USIT301', 'Database Management Systems', 'practical', 'core', 'USIT101', 23, 25, 64, 75, 87, 100, 'O', 9, 4, 1, 'Pass', 70, 96, 82, 85, 85, 90, 92, 88, 95);
    insSub.run(firstStudent.id, '2025-26', 4, 'USIT401', 'Software Engineering', 'theory', 'management', null, 21, 25, 60, 75, 81, 100, 'A+', 9, 4, 1, 'Pass', 69, 91, 76, 78, 80, null, null, null, null);
    insSub.run(firstStudent.id, '2026-27', 5, 'USIT501', 'Enterprise Java & Cloud', 'project', 'programming', 'USIT201', 24, 25, 65, 75, 89, 100, 'O', 10, 4, 1, 'Pass', 72, 95, 84, 86, 87, 92, 90, 90, 96);

    const insAtt = db.prepare(`
      INSERT INTO attendance_records (student_id, academic_year, semester, overall_pct, theory_pct, practical_pct, shortage_flag, detention_flag, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, 1)
    `);
    insAtt.run(firstStudent.id, '2024-25', 1, 86, 84, 90);
    insAtt.run(firstStudent.id, '2024-25', 2, 88, 86, 92);
    insAtt.run(firstStudent.id, '2025-26', 3, 91, 89, 94);
    insAtt.run(firstStudent.id, '2025-26', 4, 92, 90, 95);
    insAtt.run(firstStudent.id, '2026-27', 5, 94, 92, 96);

    const insSkill = db.prepare(`
      INSERT INTO student_skills (student_id, skill_name, skill_group, proficiency_pct, evidence_type, evidence_details, target_role, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insSkill.run(firstStudent.id, 'Java & Spring Boot', 'Technical', 85, 'project', 'Smart Campus Portal Major Project', 'Full-Stack Developer');
    insSkill.run(firstStudent.id, 'SQL & Relational Databases', 'Domain', 88, 'certification', 'Oracle SQL Foundations Certificate', 'Full-Stack Developer');
    insSkill.run(firstStudent.id, 'Git & Docker', 'Tools', 78, 'project', 'Used in TY Major Project CI workflow', 'Full-Stack Developer');
    insSkill.run(firstStudent.id, 'Technical Documentation', 'Professional', 80, 'self_declared', 'Project report writing', 'Full-Stack Developer');

    db.prepare(`
      INSERT INTO student_feedback (student_id, academic_year, stage, source, remarks, goals, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(firstStudent.id, '2026-27', 'Periodic', 'Mentor', 'Consistent upward progression from FY to TY; demonstrated leadership as Nova-Tech coordinator.', 'Target full-stack developer role or M.Sc. IT');
  }

  ensureRoleUsers();
  return { seeded: true, message: 'Demonstration data seeded successfully.' };
}

module.exports = { seedCoreFramework, seedDemoData };
