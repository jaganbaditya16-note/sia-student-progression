const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');

// Use isolated test database
const TEST_DB = path.join(os.tmpdir(), `sia_test_${Date.now()}.db`);
process.env.SIA_DB_PATH = TEST_DB;

const app = require('./index');

let server;
let baseUrl;
let adminToken;
let hodItToken;
let deoToken;

async function req(method, urlPath, body = null, token = adminToken, isFormData = false) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body && !isFormData) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const r1 = await req('POST', '/api/auth/login', { username: 'admin', password: 'Sia@2026' }, null);
  assert.equal(r1.status, 200);
  adminToken = r1.data.token;

  const r2 = await req('POST', '/api/auth/login', { username: 'hod_it', password: 'Sia@2026' }, null);
  assert.equal(r2.status, 200);
  hodItToken = r2.data.token;

  const r3 = await req('POST', '/api/auth/login', { username: 'deo', password: 'Sia@2026' }, null);
  assert.equal(r3.status, 200);
  deoToken = r3.data.token;
});

test.after(() => {
  if (server) server.close();
  try { fs.unlinkSync(TEST_DB); } catch {}
});

test('1 & 14 & 15. Student registration, duplicate prevention, editing, and RBAC', async () => {
  const fw = await req('GET', '/api/meta/framework');
  assert.equal(fw.status, 200);
  const bscIt = fw.data.programmes.find(p => p.code === 'BSC-IT');
  assert.ok(bscIt);

  // Create student
  const create = await req('POST', '/api/students', {
    student_code: 'SIA26TEST01',
    full_name: 'Test Student One',
    admission_cohort: '2026-27',
    programme_id: bscIt.id,
    current_year: 'FY',
    current_semester: 1,
    hsc_percentage: 81.5,
  });
  assert.equal(create.status, 201);
  const sid = create.data.id;

  // Duplicate prevention
  const dup = await req('POST', '/api/students', {
    student_code: 'SIA26TEST01',
    full_name: 'Duplicate Student',
    admission_cohort: '2026-27',
    programme_id: bscIt.id,
  });
  assert.equal(dup.status, 409);

  // Edit student
  const upd = await req('PUT', `/api/students/${sid}`, { full_name: 'Test Student Updated' });
  assert.equal(upd.status, 200);

  // RBAC: Data Entry Operator cannot access audit logs or weightages
  const forbidden = await req('GET', '/api/admin/audit-logs', null, deoToken);
  assert.equal(forbidden.status, 403);

  // RBAC: HOD IT only sees IT department students
  const hodStudents = await req('GET', '/api/students', null, hodItToken);
  assert.equal(hodStudents.status, 200);
  assert.ok(hodStudents.data.every(s => s.department_id === bscIt.department_id));
});

test('2 & 10. Historical cohort progression across academic years', async () => {
  const sts = await req('GET', '/api/students?search=SIA26TEST01');
  const sid = sts.data[0].id;

  const p1 = await req('POST', '/api/progression', {
    student_id: sid,
    academic_year: '2026-27',
    year_of_study: 'FY',
    semester: 1,
    sgpa: 7.5,
    cgpa: 7.5,
    result_status: 'Pass',
    promotion_status: 'Promoted',
  });
  assert.equal(p1.status, 200);

  const p2 = await req('POST', '/api/progression', {
    student_id: sid,
    academic_year: '2027-28',
    year_of_study: 'SY',
    semester: 3,
    sgpa: 8.5,
    cgpa: 8.0,
    result_status: 'Pass',
    promotion_status: 'Promoted',
  });
  assert.equal(p2.status, 200);

  const prof = await req('GET', `/api/students/${sid}/profile`);
  assert.equal(prof.status, 200);
  assert.equal(prof.data.academic_progression.length, 2);
});

test('3, 4, 5, 6, 7. Eight-dimension rubric scoring, N/A handling, improvement math & weights', async () => {
  const sts = await req('GET', '/api/students?search=SIA26TEST01');
  const sid = sts.data[0].id;
  const params = await req('GET', '/api/meta/parameters?dimension_code=B');
  assert.ok(params.data.length >= 2);

  // Entry score = 2, second param N/A (must NOT be treated as 0)
  const entryRes = await req('POST', '/api/assessments/bulk', {
    student_id: sid,
    dimension_code: 'B',
    academic_year: '2026-27',
    stage: 'Entry',
    scores: [
      { parameter_id: params.data[0].id, score: 2, is_na: false },
      { parameter_id: params.data[1].id, score: null, is_na: true },
    ],
  });
  assert.equal(entryRes.status, 201);

  // Exit score = 4
  const exitRes = await req('POST', '/api/assessments/bulk', {
    student_id: sid,
    dimension_code: 'B',
    academic_year: '2028-29',
    stage: 'Exit',
    scores: [
      { parameter_id: params.data[0].id, score: 4, is_na: false },
    ],
  });
  assert.equal(exitRes.status, 201);

  const prof = await req('GET', `/api/students/${sid}/profile`);
  const dimB = prof.data.dimensions.find(d => d.code === 'B');
  const dimC = prof.data.dimensions.find(d => d.code === 'C');
  assert.equal(dimB.entry_score, 2);
  assert.equal(dimB.exit_score, 4);
  assert.equal(dimB.improvement, 2);
  // Missing Dimension C must have null improvement, never 0
  assert.equal(dimC.improvement, null);

  // Weightage validation: must sum to 100%
  const badWeights = await req('PUT', '/api/meta/weights', {
    weights: { A: 50, B: 10, C: 10, D: 10, E: 10, F: 10, G: 10, H: 10 },
  });
  assert.equal(badWeights.status, 400);
});

test('8, 9, 11, 12, 13. Evidence upload, Dashboard, Reports, Import & Backup/Restore', async () => {
  // Evidence upload
  const fd = new FormData();
  fd.append('title', 'Test Certificate');
  fd.append('dimension_code', 'D');
  fd.append('academic_year', '2026-27');
  fd.append('file', new Blob(['PDF-CONTENT'], { type: 'application/pdf' }), 'cert.pdf');
  const ev = await req('POST', '/api/evidence', fd, adminToken, true);
  assert.equal(ev.status, 201);

  // Dashboard analytics
  const dash = await req('GET', '/api/analytics/dashboard');
  assert.equal(dash.status, 200);
  assert.ok(dash.data.summary.total_students >= 16);

  // Report generation + XLSX export
  const rep = await req('GET', '/api/reports/holistic-eight-dim');
  assert.equal(rep.status, 200);
  assert.equal(rep.data.rows.length, 8);

  const repExport = await fetch(`${baseUrl}/api/reports/cohort-progression/export?format=csv`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(repExport.status, 200);

  // Bulk import commit
  const imp = await req('POST', '/api/import/commit', {
    import_type: 'students',
    rows: [
      { student_code: 'SIA26IMP01', full_name: 'Imported Student', programme_code: 'BCOM', admission_cohort: '2026-27' },
    ],
  });
  assert.equal(imp.status, 200);
  assert.equal(imp.data.inserted, 1);

  // Backup & Restore
  const backup = await req('GET', '/api/backup/export');
  assert.equal(backup.status, 200);
  assert.ok(backup.data.data.students.length >= 17);

  const restore = await req('POST', '/api/backup/restore', backup.data);
  assert.equal(restore.status, 200);
  assert.equal(restore.data.ok, true);
});

test('16. Degree College Programmes (10) & 16-Step Entire Student Progression Report', async () => {
  const fw = await req('GET', '/api/meta/framework');
  const codes = fw.data.programmes.map(p => p.code);
  for (const reqCode of ['BSC-IT', 'BBI', 'BCOM-AF', 'BCOM', 'MCOM', 'MSC-IT', 'BMS', 'BSC-DS', 'BSC-AI', 'BAMMC']) {
    assert.ok(codes.includes(reqCode), `Missing programme: ${reqCode}`);
  }
  assert.ok(!fw.data.programmes.some(p => p.level === 'JC'), 'Junior College must not be in Degree College system');

  const bbiProg = fw.data.programmes.find(p => p.code === 'BBI');
  const fyCreate = await req('POST', '/api/students', {
    student_code: 'SIA26BBITEST',
    full_name: 'FY BBI Student',
    email: 'private@example.com',
    phone: '9999988888',
    gender: 'Female',
    admission_cohort: '2026-27',
    programme_id: bbiProg.id,
    current_year: 'FY',
    current_semester: 1,
    hsc_percentage: 85.0,
  });
  assert.equal(fyCreate.status, 201);
  const fyId = fyCreate.data.id;

  // Report with < 3 semesters must report insufficient data for trend & enforce privacy
  const fyRep = await req('GET', `/api/students/${fyId}/progression-report?audience=parent`);
  assert.equal(fyRep.status, 200);
  assert.equal(fyRep.data.metadata.educational_level, 'UG');
  assert.equal(fyRep.data.step1_academic_core.trend_classification, 'insufficient data for trend');
  assert.equal(fyRep.data.profile_and_entry.phone, undefined);
  assert.equal(fyRep.data.profile_and_entry.email, undefined);
  assert.equal(fyRep.data.profile_and_entry.gender, undefined);

  // Full report on seeded SIA24IT001 (has 5 semesters, subjects, attendance, skills, activities, projects)
  const sts = await req('GET', '/api/students?search=SIA24IT001');
  const fullRep = await req('GET', `/api/students/${sts.data[0].id}/progression-report?audience=mentor`);
  assert.equal(fullRep.status, 200);
  assert.ok(fullRep.data.step0_data_audit.data_completeness_pct > 70);
  assert.ok(fullRep.data.step1_academic_core.trend_classification.includes('upward'));
  assert.ok(fullRep.data.step2_subject_analysis.subjects.length >= 6);
  assert.ok(fullRep.data.step4_practical_lab_competence.practical_index > 80);
  assert.ok(fullRep.data.step6_skills_profile.skill_index > 75);
  assert.ok(fullRep.data.step10_holistic_development_index.hdi_score > 75);
});

test('17. Student & Developer role login and strict RBAC enforcement', async () => {
  const stLogin = await req('POST', '/api/auth/login', { username: 'student', password: 'Sia@2026' }, null);
  assert.equal(stLogin.status, 200);
  assert.equal(stLogin.data.user.role, 'Student');
  const stToken = stLogin.data.token;
  const ownId = stLogin.data.user.student_id;
  assert.ok(ownId);

  // Student sees only self in /api/students
  const stList = await req('GET', '/api/students', null, stToken);
  assert.equal(stList.status, 200);
  assert.equal(stList.data.length, 1);
  assert.equal(stList.data[0].id, ownId);

  // Student cannot view another student's profile or report
  const otherId = ownId === 1 ? 2 : 1;
  const forbidProf = await req('GET', `/api/students/${otherId}/profile`, null, stToken);
  assert.equal(forbidProf.status, 403);
  const forbidRep = await req('GET', `/api/students/${otherId}/progression-report`, null, stToken);
  assert.equal(forbidRep.status, 403);

  // Student cannot access system stats
  const forbidStats = await req('GET', '/api/admin/system-stats', null, stToken);
  assert.equal(forbidStats.status, 403);

  // Developer login & system-stats access
  const devLogin = await req('POST', '/api/auth/login', { username: 'developer', password: 'Sia@2026' }, null);
  assert.equal(devLogin.status, 200);
  assert.equal(devLogin.data.user.role, 'Developer');
  const devStats = await req('GET', '/api/admin/system-stats', null, devLogin.data.token);
  assert.equal(devStats.status, 200);
  assert.ok(devStats.data.counts.students >= 16);
});

test('18. Live CSV file records catalog, sync, download & template', async () => {
  const cat = await req('GET', '/api/csv/catalog');
  assert.equal(cat.status, 200);
  assert.equal(cat.data.length, 10);

  const syncRes = await req('POST', '/api/csv/sync');
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.data.ok, true);

  const dl = await fetch(`${baseUrl}/api/csv/download/students`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(dl.status, 200);
  const csvText = await dl.text();
  assert.ok(csvText.includes('student_code,full_name'));
  assert.ok(csvText.includes('SIA24IT001'));

  const tpl = await fetch(`${baseUrl}/api/csv/template/academic_progression`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(tpl.status, 200);
  const tplText = await tpl.text();
  assert.ok(tplText.includes('sgpa,cgpa'));
});

test('19. Strict Department Hierarchy (HOD/Mentor Isolation) & Student CV Generator', async () => {
  const bbiHodLogin = await req('POST', '/api/auth/login', { username: 'hod_bbi', password: 'Sia@2026' }, null);
  assert.equal(bbiHodLogin.status, 200);
  const bbiToken = bbiHodLogin.data.token;
  const bbiDeptId = bbiHodLogin.data.user.department_id;

  // HOD BBI sees ONLY BBI students
  const bbiStudents = await req('GET', '/api/students', null, bbiToken);
  assert.equal(bbiStudents.status, 200);
  assert.ok(bbiStudents.data.length >= 2);
  assert.ok(bbiStudents.data.every(s => s.department_id === bbiDeptId));

  // HOD IT cannot access BBI student profile or CV (403)
  const bbiStudentId = bbiStudents.data[0].id;
  const crossProfile = await req('GET', `/api/students/${bbiStudentId}/profile`, null, hodItToken);
  assert.equal(crossProfile.status, 403);
  const crossCv = await req('GET', `/api/students/${bbiStudentId}/cv`, null, hodItToken);
  assert.equal(crossCv.status, 403);

  // HOD IT can create a Faculty/Mentor in IT, but NOT in BBI (403)
  const goodMentor = await req('POST', '/api/auth/users', {
    username: 'mentor_it_test2',
    full_name: 'IT Mentor Two',
    email: 'mentor2.it@siacollege.edu.in',
    password: 'Password123',
    role: 'Faculty / Mentor',
  }, hodItToken);
  assert.equal(goodMentor.status, 201);

  const crossMentor = await req('POST', '/api/auth/users', {
    username: 'mentor_bbi_forbid',
    full_name: 'Forbidden Cross Mentor',
    email: 'forbid@siacollege.edu.in',
    password: 'Password123',
    role: 'Faculty / Mentor',
    department_id: bbiDeptId,
  }, hodItToken);
  assert.equal(crossMentor.status, 403);

  // Student CV Generator returns verified data for SIA24IT001
  const itSt = await req('GET', '/api/students?search=SIA24IT001', null, hodItToken);
  const cvRes = await req('GET', `/api/students/${itSt.data[0].id}/cv`, null, hodItToken);
  assert.equal(cvRes.status, 200);
  assert.equal(cvRes.data.header.student_code, 'SIA24IT001');
  assert.ok(cvRes.data.skills.length >= 1);
  assert.ok(cvRes.data.projects.length >= 1);
});

test('20. Multi-level Document Verification (Teacher->HOD->Principal & MU Coordinators)', async () => {
  const stLogin = await req('POST', '/api/auth/login', { username: 'student', password: 'Sia@2026' }, null);
  const stToken = stLogin.data.token;
  const mentorLogin = await req('POST', '/api/auth/login', { username: 'mentor_it', password: 'Sia@2026' }, null);
  const mentorToken = mentorLogin.data.token;
  const prinLogin = await req('POST', '/api/auth/login', { username: 'principal', password: 'Sia@2026' }, null);
  const prinToken = prinLogin.data.token;
  const nssLogin = await req('POST', '/api/auth/login', { username: 'nss_po', password: 'Sia@2026' }, null);
  const nssToken = nssLogin.data.token;
  const dlleLogin = await req('POST', '/api/auth/login', { username: 'dlle_coord', password: 'Sia@2026' }, null);
  const dlleToken = dlleLogin.data.token;

  // A) General Document: Student -> Teacher -> HOD -> Principal
  const fd1 = new FormData();
  fd1.append('title', 'IT Internship Letter');
  fd1.append('doc_category', 'General');
  fd1.append('dimension_code', 'F');
  fd1.append('academic_year', '2026-27');
  fd1.append('file', new Blob(['GEN'], { type: 'application/pdf' }), 'intern.pdf');
  const up1 = await req('POST', '/api/evidence', fd1, stToken, true);
  assert.equal(up1.status, 201);
  assert.equal(up1.data.verification_status, 'Pending Teacher');
  assert.equal(up1.data.is_public_approved, 0);

  // Principal cannot skip Teacher stage
  const skip = await req('POST', `/api/evidence/${up1.data.id}/verify`, { action: 'approve' }, prinToken);
  assert.equal(skip.status, 403);

  // Teacher verifies -> Pending HOD
  const v1 = await req('POST', `/api/evidence/${up1.data.id}/verify`, { action: 'approve' }, mentorToken);
  assert.equal(v1.status, 200);
  assert.equal(v1.data.verification_status, 'Pending HOD');

  // HOD verifies -> Pending Principal
  const v2 = await req('POST', `/api/evidence/${up1.data.id}/verify`, { action: 'approve' }, hodItToken);
  assert.equal(v2.status, 200);
  assert.equal(v2.data.verification_status, 'Pending Principal');

  // Principal is a read-only spectator (403); Administrator performs final approval -> Approved
  const prinBlocked1 = await req('POST', `/api/evidence/${up1.data.id}/verify`, { action: 'approve' }, prinToken);
  assert.equal(prinBlocked1.status, 403);
  const v3 = await req('POST', `/api/evidence/${up1.data.id}/verify`, { action: 'approve' }, adminToken);
  assert.equal(v3.status, 200);
  assert.equal(v3.data.verification_status, 'Approved');
  assert.equal(v3.data.is_public_approved, 1);

  // B) NSS Certificate: Student -> NSS PO -> Admin Final Approval
  const fd2 = new FormData();
  fd2.append('title', 'MU NSS 7-Day Camp Certificate');
  fd2.append('doc_category', 'NSS');
  fd2.append('dimension_code', 'D');
  fd2.append('academic_year', '2026-27');
  fd2.append('file', new Blob(['NSS'], { type: 'application/pdf' }), 'nss_camp.pdf');
  const up2 = await req('POST', '/api/evidence', fd2, stToken, true);
  assert.equal(up2.status, 201);
  assert.equal(up2.data.verification_status, 'Pending Coordinator');

  // DLLE coordinator cannot verify NSS certificate
  const wrongCoord = await req('POST', `/api/evidence/${up2.data.id}/verify`, { action: 'approve' }, dlleToken);
  assert.equal(wrongCoord.status, 403);

  // NSS PO verifies -> Pending Principal
  const nssVer = await req('POST', `/api/evidence/${up2.data.id}/verify`, { action: 'approve' }, nssToken);
  assert.equal(nssVer.status, 200);
  assert.equal(nssVer.data.verification_status, 'Pending Principal');

  // Administrator performs final approval -> Approved
  const nssAdmin = await req('POST', `/api/evidence/${up2.data.id}/verify`, { action: 'approve' }, adminToken);
  assert.equal(nssAdmin.status, 200);
  assert.equal(nssAdmin.data.verification_status, 'Approved');
  assert.equal(nssAdmin.data.is_public_approved, 1);
});

test('21. Student Self-Scoring Blocked & Mentor/HOD Attribution + Attendance Alerts', async () => {
  const stLogin = await req('POST', '/api/auth/login', { username: 'student', password: 'Sia@2026' }, null);
  const stToken = stLogin.data.token;
  const stId = stLogin.data.user.student_id;

  const mentorLogin = await req('POST', '/api/auth/login', { username: 'mentor_it', password: 'Sia@2026' }, null);
  const mentorToken = mentorLogin.data.token;

  // Student CANNOT rate their own skills (403)
  const selfSkill = await req('POST', `/api/students/${stId}/skills`, {
    skill_name: 'Self Rated Python',
    proficiency_pct: 99,
  }, stToken);
  assert.equal(selfSkill.status, 403);

  // Student CANNOT score Dimension G (Personal Development) even as Self (403)
  const paramsG = await req('GET', '/api/meta/parameters?dimension_code=G', null, stToken);
  const selfDimG = await req('POST', '/api/assessments/bulk', {
    student_id: stId,
    dimension_code: 'G',
    academic_year: '2026-27',
    stage: 'Periodic',
    assessor_type: 'Self',
    scores: [{ parameter_id: paramsG.data[0].id, score: 5 }],
  }, stToken);
  assert.equal(selfDimG.status, 403);

  // Student CAN submit Dimension H (Student Satisfaction)
  const paramsH = await req('GET', '/api/meta/parameters?dimension_code=H', null, stToken);
  const selfDimH = await req('POST', '/api/assessments/bulk', {
    student_id: stId,
    dimension_code: 'H',
    academic_year: '2026-27',
    stage: 'Periodic',
    assessor_type: 'Self',
    scores: [{ parameter_id: paramsH.data[0].id, score: 4 }],
  }, stToken);
  assert.equal(selfDimH.status, 201);

  // Mentor CAN rate skill & update attendance with attribution
  const mentorSkill = await req('POST', `/api/students/${stId}/skills`, {
    skill_name: 'Cloud Deployment',
    skill_group: 'Tools',
    proficiency_pct: 55,
    remarks: 'Needs Docker practice',
  }, mentorToken);
  assert.equal(mentorSkill.status, 201);
  assert.ok(mentorSkill.data.updated_by_name.includes('Sharma'));

  const mentorAtt = await req('POST', `/api/students/${stId}/attendance`, {
    academic_year: '2026-27',
    semester: 6,
    overall_pct: 62,
  }, mentorToken);
  assert.equal(mentorAtt.status, 200);

  // Profile reflects evaluator attribution, skills & attendance
  const prof = await req('GET', `/api/students/${stId}/profile`, null, stToken);
  assert.equal(prof.status, 200);
  const ratedSkill = prof.data.student_skills.find(s => s.skill_name === 'Cloud Deployment');
  assert.ok(ratedSkill);
  assert.equal(ratedSkill.proficiency_pct, 55);
  assert.ok(ratedSkill.updated_by_name.includes('Sharma'));
  assert.ok(prof.data.attendance_records.some(a => a.semester === 6 && a.overall_pct === 62));
});

test('22. HOD Read-Only/Delete on Dim H & student_risk / student_jc accounts', async () => {
  const stLogin = await req('POST', '/api/auth/login', { username: 'student', password: 'Sia@2026' }, null);
  const stToken = stLogin.data.token;
  const stId = stLogin.data.user.student_id;

  // Student submits Dimension H feedback
  const paramsH = await req('GET', '/api/meta/parameters?dimension_code=H', null, stToken);
  const subH = await req('POST', '/api/assessments/bulk', {
    student_id: stId,
    dimension_code: 'H',
    academic_year: '2026-27',
    stage: 'Periodic',
    assessor_type: 'Self',
    scores: [{ parameter_id: paramsH.data[0].id, score: 2, remarks: 'Lab computers slow' }],
  }, stToken);
  assert.equal(subH.status, 201);

  // HOD CANNOT submit or alter Dimension H feedback (403)
  const hodSubmitH = await req('POST', '/api/assessments/bulk', {
    student_id: stId,
    dimension_code: 'H',
    academic_year: '2026-27',
    stage: 'Periodic',
    assessor_type: 'Faculty',
    scores: [{ parameter_id: paramsH.data[0].id, score: 5 }],
  }, hodItToken);
  assert.equal(hodSubmitH.status, 403);

  // HOD can view & delete Dimension H entry in own dept, but NOT from another dept
  const hRows = await req('GET', `/api/assessments?dimension_code=H&student_id=${stId}`, null, hodItToken);
  assert.equal(hRows.status, 200);
  const targetH = hRows.data.find(r => r.remarks === 'Lab computers slow');
  assert.ok(targetH);

  const hodComLogin = await req('POST', '/api/auth/login', { username: 'hod_com', password: 'Sia@2026' }, null);
  const crossDel = await req('DELETE', `/api/assessments/${targetH.id}`, null, hodComLogin.data.token);
  assert.equal(crossDel.status, 403);

  const ownDel = await req('DELETE', `/api/assessments/${targetH.id}`, null, hodItToken);
  assert.equal(ownDel.status, 200);

  // student_risk has low attendance/skills & CC shortfall seeded
  const riskLogin = await req('POST', '/api/auth/login', { username: 'student_risk', password: 'Sia@2026' }, null);
  assert.equal(riskLogin.status, 200);
  const riskProf = await req('GET', `/api/students/${riskLogin.data.user.student_id}/profile`, null, riskLogin.data.token);
  assert.ok(riskProf.data.attendance_records.some(a => a.overall_pct < 65));
  assert.ok(riskProf.data.student_skills.some(s => s.proficiency_pct < 50));

  // CC Component Scoping & At-Risk check for NSS PO
  const nssLogin = await req('POST', '/api/auth/login', { username: 'nss_po', password: 'Sia@2026' }, null);
  const nssToken = nssLogin.data.token;
  const ccStatus = await req('GET', '/api/cocurricular/cc-status', null, nssToken);
  assert.equal(ccStatus.status, 200);
  assert.ok(ccStatus.data.every(r => r.cc_component === 'NSS'));
  assert.ok(ccStatus.data.some(r => r.student_code === 'SIA24IT003' && r.at_risk === true));

  // NSS PO cannot log CC activity for a DLLE student (403)
  const dlleSt = await req('GET', '/api/students?search=SIA24DS001');
  const forbidCc = await req('POST', '/api/cocurricular', {
    student_id: dlleSt.data[0].id,
    activity_name: 'Cross Unit Event',
    category: 'Extension Activities',
    activity_date: '2026-10-01',
    academic_year: '2026-27',
    participation_level: 2,
  }, nssToken);
  assert.equal(forbidCc.status, 403);
});

test('23. Principal/IQAC Spectator Mode, HOD Department Mentors & Zero JC Check', async () => {
  const iqacLogin = await req('POST', '/api/auth/login', { username: 'iqac', password: 'Sia@2026' }, null);
  const iqacToken = iqacLogin.data.token;
  const prinLogin = await req('POST', '/api/auth/login', { username: 'principal', password: 'Sia@2026' }, null);
  const prinToken = prinLogin.data.token;

  // Both IQAC and Principal can VIEW analytics, faculty, and reports
  const iqacDash = await req('GET', '/api/analytics/dashboard', null, iqacToken);
  assert.equal(iqacDash.status, 200);
  const prinFac = await req('GET', '/api/faculty', null, prinToken);
  assert.equal(prinFac.status, 200);
  assert.ok(prinFac.data.length >= 16);

  // Both IQAC and Principal are BLOCKED from modifying anything (403)
  const iqacWrite = await req('PUT', '/api/meta/weights', { weights: { A: 20, B: 15, C: 10, D: 10, E: 10, F: 15, G: 10, H: 10 } }, iqacToken);
  assert.equal(iqacWrite.status, 403);
  const prinWrite = await req('POST', '/api/students', { student_code: 'SIA99X', full_name: 'Blocked', admission_cohort: '2026-27', programme_id: 1 }, prinToken);
  assert.equal(prinWrite.status, 403);

  // HOD IT sees ONLY IT mentors and can update them, but CANNOT update DS/BBI mentors (403)
  const itFac = await req('GET', '/api/faculty', null, hodItToken);
  assert.equal(itFac.status, 200);
  assert.ok(itFac.data.length >= 2);
  assert.ok(itFac.data.every(f => f.department_code === 'IT'));

  const updItFac = await req('PUT', `/api/faculty/${itFac.data[0].id}`, { days_present: 175, pending_leave_requests: 0 }, hodItToken);
  assert.equal(updItFac.status, 200);

  const otherFac = prinFac.data.find(f => f.department_code === 'BBI');
  assert.ok(otherFac);
  const crossUpd = await req('PUT', `/api/faculty/${otherFac.id}`, { days_present: 100 }, hodItToken);
  assert.equal(crossUpd.status, 403);

  // Zero JC anywhere in framework
  const fw = await req('GET', '/api/meta/framework', null, iqacToken);
  assert.ok(!fw.data.departments.some(d => d.code === 'JC'));
  assert.ok(!fw.data.programmes.some(p => p.level === 'JC' || p.code.startsWith('JC-')));
});
