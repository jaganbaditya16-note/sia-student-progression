const express = require('express');
const XLSX = require('xlsx');
const { db } = require('../db');
const { computeAggregateAnalytics, round2 } = require('../scoring');
const { requireAuth, getEffectiveDeptFilter } = require('../middleware/auth');

const router = express.Router();

const REPORT_CATALOG = [
  { id: 'academic-progression', title: '1. Student Academic Progression Report', dimension: 'A' },
  { id: 'cohort-progression', title: '2. Cohort-wise Progression Report', dimension: 'A' },
  { id: 'academic-improvement', title: '3. Academic Performance Improvement Report', dimension: 'A' },
  { id: 'backlog-clearance', title: '4. Backlog and ATKT Clearance Report', dimension: 'A' },
  { id: 'technical-skills', title: '5. Technical and Practical Skill Development Report', dimension: 'B' },
  { id: 'soft-skills', title: '6. Communication and Soft Skill Development Report', dimension: 'C' },
  { id: 'cocurricular-participation', title: '7. Co-curricular Participation Report', dimension: 'D' },
  { id: 'research-innovation', title: '8. Research and Innovation Report', dimension: 'E' },
  { id: 'career-readiness', title: '9. Career Readiness Report', dimension: 'F' },
  { id: 'higher-education', title: '10. Higher Education Progression Report', dimension: 'F' },
  { id: 'graduate-outcomes', title: '11. Graduate Outcome Report', dimension: 'F' },
  { id: 'personal-development', title: '12. Personal Development Report', dimension: 'G' },
  { id: 'student-satisfaction', title: '13. Student Satisfaction Report', dimension: 'H' },
  { id: 'entry-vs-exit', title: '14. Entry versus Exit Assessment Report', dimension: 'ALL' },
  { id: 'holistic-eight-dim', title: '15. Eight-Dimension Holistic Student Progression Report', dimension: 'ALL' },
  { id: 'programme-comparison', title: '16. Programme-wise Comparative Analysis', dimension: 'ALL' },
  { id: 'department-comparison', title: '17. Department-wise Comparative Analysis', dimension: 'ALL' },
  { id: 'institutional-annual', title: '18. Institutional Annual Student Progression Report', dimension: 'ALL' },
];

router.get('/catalog', requireAuth, (req, res) => {
  res.json(REPORT_CATALOG);
});

function buildReportData(reportId, filters) {
  const analytics = computeAggregateAnalytics(filters);
  const meta = REPORT_CATALOG.find(r => r.id === reportId) || REPORT_CATALOG[14];

  const evidenceCount = db.prepare('SELECT COUNT(*) as c FROM evidence_files WHERE is_public_approved = 1').get().c;
  const dimEvidenceCount = meta.dimension !== 'ALL'
    ? db.prepare('SELECT COUNT(*) as c FROM evidence_files WHERE dimension_code = ? AND is_public_approved = 1').get(meta.dimension).c
    : evidenceCount;

  let dimStat = null;
  if (meta.dimension !== 'ALL') {
    dimStat = analytics.dimensions.find(d => d.code === meta.dimension) || null;
  }

  let columns = [];
  let rows = [];
  let interpretation = '';
  let areasForImprovement = '';

  if (reportId === 'cohort-progression' || reportId === 'academic-progression') {
    columns = ['Cohort', 'Admitted', 'FY/PG1', 'SY/PG2', 'TY', 'Graduated', 'Discontinued', 'FY→SY %', 'SY→TY %', 'Graduation %', 'Avg CGPA'];
    rows = analytics.cohort_progression.map(c => ({
      Cohort: c.cohort,
      Admitted: c.admitted,
      'FY/PG1': c.fy_reached,
      'SY/PG2': c.sy_reached,
      TY: c.ty_reached,
      Graduated: c.graduated,
      Discontinued: c.discontinued,
      'FY→SY %': c.fy_to_sy_rate ?? 'N/A',
      'SY→TY %': c.sy_to_ty_rate ?? 'N/A',
      'Graduation %': c.graduation_rate ?? 'N/A',
      'Avg CGPA': c.avg_cgpa ?? 'N/A',
    }));
    interpretation = `Cohort tracking covers ${analytics.summary.total_students} students with an average CGPA of ${analytics.summary.avg_cgpa ?? 'N/A'} and pass rate of ${analytics.summary.pass_percentage ?? 'N/A'}%.`;
    areasForImprovement = analytics.summary.total_backlogs > 0
      ? `Focus remedial mentoring on ${analytics.summary.total_backlogs} pending/historical backlogs and track ATKT clearance.`
      : 'Maintain continuous semester-wise monitoring for early identification of learning gaps.';
  } else if (reportId === 'backlog-clearance' || reportId === 'academic-improvement') {
    const progs = db.prepare(`
      SELECT s.student_code, s.full_name, p.code as programme, ap.academic_year, ap.year_of_study, ap.semester, ap.sgpa, ap.cgpa, ap.result_status, ap.backlog_count, ap.backlogs_cleared
      FROM academic_progression ap
      JOIN students s ON ap.student_id = s.id
      JOIN programmes p ON ap.programme_id = p.id
      ORDER BY s.student_code, ap.semester
    `).all();
    columns = ['Student ID', 'Name', 'Programme', 'Academic Year', 'Year', 'Sem', 'SGPA', 'CGPA', 'Result', 'Backlogs', 'Cleared'];
    rows = progs.map(r => ({
      'Student ID': r.student_code,
      Name: r.full_name,
      Programme: r.programme,
      'Academic Year': r.academic_year,
      Year: r.year_of_study,
      Sem: r.semester,
      SGPA: r.sgpa ?? 'N/A',
      CGPA: r.cgpa ?? 'N/A',
      Result: r.result_status,
      Backlogs: r.backlog_count,
      Cleared: r.backlogs_cleared,
    }));
    interpretation = `Overall backlog clearance rate stands at ${analytics.summary.backlog_clearance_rate ?? 'N/A'}% (${analytics.summary.total_backlogs_cleared} cleared).`;
    areasForImprovement = 'Ensure timely remedial sessions for ATKT students before subsequent semester examinations.';
  } else if (reportId === 'cocurricular-participation') {
    const acts = db.prepare(`
      SELECT s.student_code, s.full_name, p.code as programme, ca.activity_name, ca.category, ca.academic_year, ca.participation_level, ca.participation_label, ca.achievement
      FROM cocurricular_activities ca
      JOIN students s ON ca.student_id = s.id
      JOIN programmes p ON s.programme_id = p.id
      ORDER BY ca.activity_date DESC
    `).all();
    columns = ['Student ID', 'Name', 'Programme', 'Activity', 'Category', 'Academic Year', 'Level', 'Participation Role', 'Achievement'];
    rows = acts.map(a => ({
      'Student ID': a.student_code,
      Name: a.full_name,
      Programme: a.programme,
      Activity: a.activity_name,
      Category: a.category,
      'Academic Year': a.academic_year,
      Level: a.participation_level,
      'Participation Role': a.participation_label,
      Achievement: a.achievement || '-',
    }));
    interpretation = `${acts.length} co-curricular & experiential learning records documented across clubs, hackathons, and extension activities.`;
    areasForImprovement = 'Encourage students at Level 1-2 (Attendee/Participant) to transition to Level 5-9 (Achiever/Coordinator/Organiser).';
  } else if (reportId === 'research-innovation') {
    const projs = db.prepare(`
      SELECT s.student_code, s.full_name, p.code as programme, rp.title, rp.project_type, rp.stage, rp.rubric_score, rp.innovation_score, rp.status, rp.publication_details
      FROM research_projects rp
      JOIN students s ON rp.student_id = s.id
      JOIN programmes p ON s.programme_id = p.id
    `).all();
    columns = ['Student ID', 'Name', 'Programme', 'Title', 'Type', 'Stage', 'Rubric Score', 'Innovation Score', 'Status', 'Publication/Details'];
    rows = projs.map(p => ({
      'Student ID': p.student_code,
      Name: p.full_name,
      Programme: p.programme,
      Title: p.title,
      Type: p.project_type,
      Stage: p.stage,
      'Rubric Score': p.rubric_score ?? 'N/A',
      'Innovation Score': p.innovation_score ?? 'N/A',
      Status: p.status,
      'Publication/Details': p.publication_details || '-',
    }));
    interpretation = `${projs.length} research, prototype, and major/mini project records tracked with rubric-based evaluation.`;
    areasForImprovement = 'Increase student research paper publications and patent/IP filings in TY and PG programmes.';
  } else if (reportId === 'career-readiness' || reportId === 'higher-education' || reportId === 'graduate-outcomes') {
    const outcomes = db.prepare(`
      SELECT s.student_code, s.full_name, p.code as programme, co.academic_year, co.stage, co.outcome_category, co.organization_or_institution, co.higher_ed_applied, co.competitive_exam_prep, co.certifications, co.package_or_details
      FROM career_outcomes co
      JOIN students s ON co.student_id = s.id
      JOIN programmes p ON s.programme_id = p.id
    `).all();
    columns = ['Student ID', 'Name', 'Programme', 'Academic Year', 'Stage', 'Outcome Category', 'Organisation / Institution', 'Higher Ed', 'Competitive Exams', 'Certifications', 'Details'];
    rows = outcomes.map(o => ({
      'Student ID': o.student_code,
      Name: o.full_name,
      Programme: o.programme,
      'Academic Year': o.academic_year,
      Stage: o.stage,
      'Outcome Category': o.outcome_category,
      'Organisation / Institution': o.organization_or_institution || '-',
      'Higher Ed': o.higher_ed_applied || '-',
      'Competitive Exams': o.competitive_exam_prep || '-',
      Certifications: o.certifications || '-',
      Details: o.package_or_details || '-',
    }));
    interpretation = 'Higher education and competitive examination pathways are tracked separately from employment to ensure accurate institutional outcome reporting.';
    areasForImprovement = 'Expand industry certification and interview readiness workshops in SY/TY across all UG and PG programmes.';
  } else if (reportId === 'programme-comparison') {
    columns = ['Programme Code', 'Programme Name', 'Department', 'Students', 'Avg CGPA', 'Avg Holistic Score (1-5)'];
    rows = analytics.programme_comparison.map(p => ({
      'Programme Code': p.programme_code,
      'Programme Name': p.programme_name,
      Department: p.department_name,
      Students: p.student_count,
      'Avg CGPA': p.avg_cgpa ?? 'N/A',
      'Avg Holistic Score (1-5)': p.avg_dimension_score ?? 'N/A',
    }));
    interpretation = `Compares ${analytics.programme_comparison.length} active programmes across academic and holistic dimensions.`;
    areasForImprovement = 'Standardise assessment coverage across non-IT and PG programmes.';
  } else if (reportId === 'department-comparison') {
    const depts = db.prepare('SELECT id, code, name, hod_name FROM departments').all();
    columns = ['Dept Code', 'Department Name', 'HOD', 'Students', 'Avg CGPA', 'Avg Holistic Score'];
    rows = depts.map(d => {
      const dAnalytics = computeAggregateAnalytics({ ...filters, department_id: d.id });
      const validDims = dAnalytics.dimensions.filter(x => x.overall_score !== null);
      const avgDim = validDims.length ? round2(validDims.reduce((s, x) => s + x.overall_score, 0) / validDims.length) : null;
      return {
        'Dept Code': d.code,
        'Department Name': d.name,
        HOD: d.hod_name || '-',
        Students: dAnalytics.summary.total_students,
        'Avg CGPA': dAnalytics.summary.avg_cgpa ?? 'N/A',
        'Avg Holistic Score': avgDim ?? 'N/A',
      };
    });
    interpretation = `Department-wise comparative summary across ${depts.length} academic departments.`;
    areasForImprovement = 'Share best practices from high-performing departments in mentoring and co-curricular leadership.';
  } else {
    // 8-Dimension Holistic, Entry vs Exit, Institutional Annual, or Dimension-specific
    const targetDims = meta.dimension !== 'ALL'
      ? analytics.dimensions.filter(d => d.code === meta.dimension)
      : analytics.dimensions;
    columns = ['Code', 'Dimension', 'Entry Score', 'Periodic Score', 'Exit Score', 'Improvement', 'Paired n', 'Overall %', 'Coverage %', 'Valid Obs'];
    rows = targetDims.map(d => ({
      Code: d.code,
      Dimension: d.name,
      'Entry Score': d.entry_score ?? 'N/A',
      'Periodic Score': d.periodic_score ?? 'N/A',
      'Exit Score': d.exit_score ?? 'N/A',
      Improvement: d.improvement !== null ? (d.improvement >= 0 ? `+${d.improvement}` : `${d.improvement}`) : 'N/A (Incomplete)',
      'Paired n': d.paired_count,
      'Overall %': d.percentage !== null ? `${d.percentage}%` : 'N/A',
      'Coverage %': `${d.coverage_pct}% (${d.covered_students}/${d.total_students})`,
      'Valid Obs': d.valid_observations,
    }));
    interpretation = dimStat
      ? `${dimStat.name}: Overall score ${dimStat.overall_score ?? 'N/A'}/5 (${dimStat.percentage ?? 'N/A'}%), Entry ${dimStat.entry_score ?? 'N/A'} → Exit ${dimStat.exit_score ?? 'N/A'} (Δ ${dimStat.improvement ?? 'N/A'}). Coverage: ${dimStat.coverage_pct}%.`
      : `Institutional holistic assessment across all 8 dimensions with average coverage of ${analytics.summary.avg_holistic_coverage}%.`;
    areasForImprovement = 'Prioritise completing missing Entry/Exit observations where coverage is below 80% and attach verifiable IQAC evidence.';
  }

  return {
    report_id: reportId,
    title: meta.title,
    institution: "The South Indian Association's The S.I.A. College of Higher Education (Autonomous)",
    affiliation: 'Affiliated to University of Mumbai | Reaccredited B+ by NAAC | Dombivli East, Maharashtra',
    generated_at: new Date().toISOString(),
    filters,
    summary_metrics: {
      total_students: analytics.summary.total_students,
      assessment_coverage_pct: dimStat ? dimStat.coverage_pct : analytics.summary.avg_holistic_coverage,
      entry_score: dimStat ? dimStat.entry_score : null,
      exit_score: dimStat ? dimStat.exit_score : null,
      improvement: dimStat ? dimStat.improvement : null,
      supporting_evidence_count: dimEvidenceCount,
    },
    interpretation,
    areas_for_improvement: areasForImprovement,
    columns,
    rows,
  };
}

router.get('/:reportId', requireAuth, (req, res) => {
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const filters = {
    academic_year: req.query.academic_year || null,
    programme_id: req.query.programme_id || null,
    department_id: deptId,
    admission_cohort: req.query.admission_cohort || null,
  };
  const report = buildReportData(req.params.reportId, filters);
  res.json(report);
});

router.get('/:reportId/export', requireAuth, (req, res) => {
  const format = (req.query.format || 'xlsx').toLowerCase();
  const deptId = getEffectiveDeptFilter(req, req.query.department_id);
  const filters = {
    academic_year: req.query.academic_year || null,
    programme_id: req.query.programme_id || null,
    department_id: deptId,
    admission_cohort: req.query.admission_cohort || null,
  };
  const report = buildReportData(req.params.reportId, filters);

  const ws = XLSX.utils.json_to_sheet(report.rows.length ? report.rows : [{ Note: 'No records available for selected filters' }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'IQAC_Report');

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="SIA_${req.params.reportId}.csv"`);
    return res.send(csv);
  }

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="SIA_${req.params.reportId}.xlsx"`);
  res.send(buf);
});

module.exports = router;
