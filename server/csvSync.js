const fs = require('node:fs');
const path = require('node:path');
const XLSX = require('xlsx');
const { db } = require('./db');

const CSV_DIR = process.env.SIA_CSV_DIR || path.join(__dirname, 'csv_records');
if (!fs.existsSync(CSV_DIR)) fs.mkdirSync(CSV_DIR, { recursive: true });

const CSV_DATASETS = [
  {
    key: 'students',
    filename: 'students.csv',
    label: 'Student Master Records (11th to PG)',
    fields: [
      'id', 'student_code', 'full_name', 'email', 'phone', 'gender',
      'admission_cohort', 'programme_code', 'department_code', 'current_year',
      'current_semester', 'status', 'hsc_percentage', 'admission_type', 'grading_scale', 'is_demo',
    ],
    query: () => db.prepare(`
      SELECT s.id, s.student_code, s.full_name, s.email, s.phone, s.gender,
             s.admission_cohort, p.code AS programme_code, d.code AS department_code,
             s.current_year, s.current_semester, s.status, s.hsc_percentage,
             s.admission_type, s.grading_scale, s.is_demo
      FROM students s
      JOIN programmes p ON s.programme_id = p.id
      JOIN departments d ON s.department_id = d.id
      ORDER BY s.id
    `).all(),
  },
  {
    key: 'academic_progression',
    filename: 'academic_progression.csv',
    label: 'Semester & Cohort Academic Progression',
    fields: [
      'id', 'student_code', 'full_name', 'admission_cohort', 'academic_year',
      'programme_code', 'year_of_study', 'semester', 'sgpa', 'cgpa',
      'marks_percentage', 'credits_earned', 'credits_required', 'result_status',
      'promotion_status', 'backlog_count', 'backlogs_cleared', 'graduation_status', 'completion_year',
    ],
    query: () => db.prepare(`
      SELECT ap.id, s.student_code, s.full_name, ap.admission_cohort, ap.academic_year,
             p.code AS programme_code, ap.year_of_study, ap.semester, ap.sgpa, ap.cgpa,
             ap.marks_percentage, ap.credits_earned, ap.credits_required, ap.result_status,
             ap.promotion_status, ap.backlog_count, ap.backlogs_cleared, ap.graduation_status, ap.completion_year
      FROM academic_progression ap
      JOIN students s ON ap.student_id = s.id
      JOIN programmes p ON ap.programme_id = p.id
      ORDER BY ap.id
    `).all(),
  },
  {
    key: 'subject_records',
    filename: 'subject_records.csv',
    label: 'Subject-Wise Marks, Exams & Practicals',
    fields: [
      'id', 'student_code', 'academic_year', 'semester', 'subject_code', 'subject_name',
      'subject_type', 'category', 'internal_marks', 'external_marks', 'total_marks',
      'grade', 'credits', 'attempts', 'result_status', 'practical_exam_pct',
      'journal_pct', 'viva_pct', 'lab_attendance_pct',
    ],
    query: () => db.prepare(`
      SELECT sr.id, s.student_code, sr.academic_year, sr.semester, sr.subject_code, sr.subject_name,
             sr.subject_type, sr.category, sr.internal_marks, sr.external_marks, sr.total_marks,
             sr.grade, sr.credits, sr.attempts, sr.result_status, sr.practical_exam_pct,
             sr.journal_pct, sr.viva_pct, sr.lab_attendance_pct
      FROM subject_records sr
      JOIN students s ON sr.student_id = s.id
      ORDER BY sr.id
    `).all(),
  },
  {
    key: 'attendance_records',
    filename: 'attendance_records.csv',
    label: 'Semester Attendance Records',
    fields: ['id', 'student_code', 'academic_year', 'semester', 'overall_pct', 'theory_pct', 'practical_pct', 'shortage_flag', 'detention_flag'],
    query: () => db.prepare(`
      SELECT ar.id, s.student_code, ar.academic_year, ar.semester, ar.overall_pct,
             ar.theory_pct, ar.practical_pct, ar.shortage_flag, ar.detention_flag
      FROM attendance_records ar
      JOIN students s ON ar.student_id = s.id
      ORDER BY ar.id
    `).all(),
  },
  {
    key: 'assessments',
    filename: 'assessments.csv',
    label: 'Eight-Dimension Rubric Assessments',
    fields: [
      'id', 'student_code', 'dimension_code', 'parameter_key', 'parameter_name',
      'academic_year', 'semester', 'stage', 'assessor_type', 'score', 'is_na', 'remarks', 'assessed_at',
    ],
    query: () => db.prepare(`
      SELECT a.id, s.student_code, a.dimension_code, dp.parameter_key, dp.parameter_name,
             a.academic_year, a.semester, a.stage, a.assessor_type, a.score, a.is_na, a.remarks, a.assessed_at
      FROM assessments a
      JOIN students s ON a.student_id = s.id
      JOIN dimension_parameters dp ON a.parameter_id = dp.id
      ORDER BY a.id
    `).all(),
  },
  {
    key: 'cocurricular_activities',
    filename: 'cocurricular_activities.csv',
    label: 'Co-curricular & Experiential Activities (Dim D)',
    fields: [
      'id', 'student_code', 'activity_name', 'category', 'activity_date', 'academic_year',
      'organising_department', 'participation_level', 'participation_label', 'role_of_student', 'achievement',
    ],
    query: () => db.prepare(`
      SELECT ca.id, s.student_code, ca.activity_name, ca.category, ca.activity_date, ca.academic_year,
             ca.organising_department, ca.participation_level, ca.participation_label, ca.role_of_student, ca.achievement
      FROM cocurricular_activities ca
      JOIN students s ON ca.student_id = s.id
      ORDER BY ca.id
    `).all(),
  },
  {
    key: 'research_projects',
    filename: 'research_projects.csv',
    label: 'Research, Innovation & Projects (Dim E)',
    fields: [
      'id', 'student_code', 'title', 'project_type', 'academic_year', 'stage',
      'domain', 'guide_name', 'rubric_score', 'innovation_score', 'status', 'publication_details',
    ],
    query: () => db.prepare(`
      SELECT rp.id, s.student_code, rp.title, rp.project_type, rp.academic_year, rp.stage,
             rp.domain, rp.guide_name, rp.rubric_score, rp.innovation_score, rp.status, rp.publication_details
      FROM research_projects rp
      JOIN students s ON rp.student_id = s.id
      ORDER BY rp.id
    `).all(),
  },
  {
    key: 'career_outcomes',
    filename: 'career_outcomes.csv',
    label: 'Career Readiness & Graduate Outcomes (Dim F)',
    fields: [
      'id', 'student_code', 'academic_year', 'stage', 'career_pathway', 'internship_company',
      'certifications', 'competitive_exam_prep', 'higher_ed_applied', 'outcome_category',
      'organization_or_institution', 'package_or_details',
    ],
    query: () => db.prepare(`
      SELECT co.id, s.student_code, co.academic_year, co.stage, co.career_pathway, co.internship_company,
             co.certifications, co.competitive_exam_prep, co.higher_ed_applied, co.outcome_category,
             co.organization_or_institution, co.package_or_details
      FROM career_outcomes co
      JOIN students s ON co.student_id = s.id
      ORDER BY co.id
    `).all(),
  },
  {
    key: 'interventions',
    filename: 'interventions.csv',
    label: 'Mentoring & Remedial Interventions',
    fields: [
      'id', 'student_code', 'mentor_name', 'intervention_date', 'trigger_reason',
      'identified_issue', 'support_provided', 'remedial_action', 'follow_up_date',
      'improvement_observed', 'closure_status',
    ],
    query: () => db.prepare(`
      SELECT iv.id, s.student_code, iv.mentor_name, iv.intervention_date, iv.trigger_reason,
             iv.identified_issue, iv.support_provided, iv.remedial_action, iv.follow_up_date,
             iv.improvement_observed, iv.closure_status
      FROM interventions iv
      JOIN students s ON iv.student_id = s.id
      ORDER BY iv.id
    `).all(),
  },
  {
    key: 'student_skills',
    filename: 'student_skills.csv',
    label: 'Student Technical & Professional Skills',
    fields: ['id', 'student_code', 'skill_name', 'skill_group', 'proficiency_pct', 'evidence_type', 'evidence_details', 'target_role'],
    query: () => db.prepare(`
      SELECT sk.id, s.student_code, sk.skill_name, sk.skill_group, sk.proficiency_pct,
             sk.evidence_type, sk.evidence_details, sk.target_role
      FROM student_skills sk
      JOIN students s ON sk.student_id = s.id
      ORDER BY sk.id
    `).all(),
  },
];

function writeDatasetCsv(datasetKey) {
  const ds = CSV_DATASETS.find(d => d.key === datasetKey);
  if (!ds) return null;
  const rows = ds.query();
  const ws = rows.length
    ? XLSX.utils.json_to_sheet(rows, { header: ds.fields })
    : XLSX.utils.aoa_to_sheet([ds.fields]);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const filePath = path.join(CSV_DIR, ds.filename);
  fs.writeFileSync(filePath, csv, 'utf8');
  return { ...ds, filePath, row_count: rows.length, size_bytes: Buffer.byteLength(csv, 'utf8') };
}

function syncAllCsvRecords() {
  const results = [];
  for (const ds of CSV_DATASETS) {
    const info = writeDatasetCsv(ds.key);
    results.push({
      key: info.key,
      filename: info.filename,
      label: info.label,
      fields: info.fields,
      row_count: info.row_count,
      size_bytes: info.size_bytes,
      updated_at: new Date().toISOString(),
    });
  }
  return results;
}

function getCsvCatalog() {
  return CSV_DATASETS.map(ds => {
    const filePath = path.join(CSV_DIR, ds.filename);
    let exists = fs.existsSync(filePath);
    if (!exists) {
      writeDatasetCsv(ds.key);
      exists = true;
    }
    const stat = fs.statSync(filePath);
    const rowCount = ds.query().length;
    return {
      key: ds.key,
      filename: ds.filename,
      label: ds.label,
      fields: ds.fields,
      row_count: rowCount,
      size_bytes: stat.size,
      updated_at: stat.mtime.toISOString(),
    };
  });
}

module.exports = {
  CSV_DIR,
  CSV_DATASETS,
  writeDatasetCsv,
  syncAllCsvRecords,
  getCsvCatalog,
};
