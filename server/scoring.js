const { db } = require('./db');

const RUBRIC_LEVELS = [
  { score: 1, label: 'Beginning', description: 'Requires substantial guidance' },
  { score: 2, label: 'Developing', description: 'Demonstrates basic ability with support' },
  { score: 3, label: 'Competent', description: 'Demonstrates expected ability independently' },
  { score: 4, label: 'Proficient', description: 'Demonstrates strong application' },
  { score: 5, label: 'Advanced', description: 'Demonstrates independent, consistent and exemplary performance' },
];

const PARTICIPATION_LEVELS = [
  { level: 1, label: 'Attendee' },
  { level: 2, label: 'Participant' },
  { level: 3, label: 'Active contributor' },
  { level: 4, label: 'Competition participant' },
  { level: 5, label: 'Prize winner or achiever' },
  { level: 6, label: 'Volunteer' },
  { level: 7, label: 'Event coordinator' },
  { level: 8, label: 'Team leader' },
  { level: 9, label: 'Organiser' },
];

function round2(val) {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  return Math.round(val * 100) / 100;
}

function getEffectiveWeights(programmeId = null, purpose = 'Institutional Holistic') {
  const dims = db.prepare('SELECT code, name, short_name, default_weight FROM dimensions ORDER BY code').all();
  let rows = [];
  if (programmeId) {
    rows = db.prepare('SELECT dimension_code, weight FROM dimension_weights WHERE programme_id = ? AND purpose = ?').all(programmeId, purpose);
  }
  if (!rows.length) {
    rows = db.prepare('SELECT dimension_code, weight FROM dimension_weights WHERE programme_id IS NULL AND purpose = ?').all(purpose);
  }
  const map = {};
  for (const d of dims) map[d.code] = d.default_weight;
  for (const r of rows) map[r.dimension_code] = r.weight;
  return map;
}

function getParametersForDimension(dimensionCode, programmeId = null) {
  // Get institution-wide parameters + programme-specific parameters
  const rows = db.prepare(`
    SELECT * FROM dimension_parameters
    WHERE dimension_code = ? AND is_active = 1
      AND (programme_id IS NULL OR programme_id = ?)
    ORDER BY programme_id NULLS FIRST, id
  `).all(dimensionCode, programmeId);
  // If a programme overrides a parameter_key, prefer the programme-specific one
  const byKey = new Map();
  for (const r of rows) {
    byKey.set(r.parameter_key, r);
  }
  return Array.from(byKey.values());
}

/**
 * Compute detailed 8-dimension profile for a single student.
 * Strictly follows Section 5:
 * - Missing assessments are never treated as 0.
 * - Improvement is only computed when both Entry and Exit valid scores exist.
 * - Coverage is always returned alongside percentages.
 */
function computeStudentHolisticProfile(studentId) {
  const student = db.prepare(`
    SELECT s.*, p.code AS programme_code, p.name AS programme_name, p.level AS programme_level,
           d.code AS department_code, d.name AS department_name
    FROM students s
    JOIN programmes p ON s.programme_id = p.id
    JOIN departments d ON s.department_id = d.id
    WHERE s.id = ?
  `).get(studentId);
  if (!student) return null;

  const dimensions = db.prepare('SELECT * FROM dimensions ORDER BY code').all();
  const weights = getEffectiveWeights(student.programme_id);
  const allAssessments = db.prepare(`
    SELECT a.*, dp.parameter_key, dp.parameter_name
    FROM assessments a
    JOIN dimension_parameters dp ON a.parameter_id = dp.id
    WHERE a.student_id = ?
    ORDER BY a.academic_year, a.assessed_at
  `).all(studentId);

  const dimensionResults = [];
  let weightedSum = 0;
  let validWeightSum = 0;

  for (const dim of dimensions) {
    const params = getParametersForDimension(dim.code, student.programme_id);
    const dimAssessments = allAssessments.filter(a => a.dimension_code === dim.code && !a.is_na && a.score !== null);

    const byStage = { Entry: [], Periodic: [], Exit: [], 'Post-Graduation': [] };
    for (const a of dimAssessments) {
      if (byStage[a.stage]) byStage[a.stage].push(a);
    }

    const avgStage = (arr) => arr.length ? arr.reduce((s, x) => s + x.score, 0) / arr.length : null;
    const entryScore = round2(avgStage(byStage.Entry));
    const periodicScore = round2(avgStage(byStage.Periodic));
    const exitScore = round2(avgStage(byStage.Exit));

    // Overall valid score for this dimension (prefer Exit if available, else latest Periodic, else Entry, or overall average)
    const overallScore = round2(avgStage(dimAssessments));
    const percentage = overallScore !== null ? round2((overallScore / 5) * 100) : null;
    const improvement = (entryScore !== null && exitScore !== null) ? round2(exitScore - entryScore) : null;

    // Parameter-level breakdown
    const parameterBreakdown = params.map(p => {
      const pAssess = dimAssessments.filter(a => a.parameter_id === p.id);
      const pEntry = avgStage(pAssess.filter(a => a.stage === 'Entry'));
      const pPeriodic = avgStage(pAssess.filter(a => a.stage === 'Periodic'));
      const pExit = avgStage(pAssess.filter(a => a.stage === 'Exit'));
      const pImprovement = (pEntry !== null && pExit !== null) ? round2(pExit - pEntry) : null;
      return {
        parameter_id: p.id,
        parameter_key: p.parameter_key,
        parameter_name: p.parameter_name,
        entry_score: round2(pEntry),
        periodic_score: round2(pPeriodic),
        exit_score: round2(pExit),
        improvement: pImprovement,
        observations: pAssess.length,
      };
    });

    const assessedParamCount = parameterBreakdown.filter(p => p.observations > 0).length;
    const totalParams = params.length;
    const coveragePct = totalParams > 0 ? round2((assessedParamCount / totalParams) * 100) : 0;

    const weight = weights[dim.code] ?? dim.default_weight;
    if (overallScore !== null) {
      weightedSum += (overallScore / 5) * 100 * weight;
      validWeightSum += weight;
    }

    dimensionResults.push({
      code: dim.code,
      name: dim.name,
      short_name: dim.short_name,
      weight,
      entry_score: entryScore,
      periodic_score: periodicScore,
      exit_score: exitScore,
      overall_score: overallScore,
      percentage,
      improvement,
      valid_observations: dimAssessments.length,
      assessed_parameters: assessedParamCount,
      total_parameters: totalParams,
      coverage_pct: coveragePct,
      parameters: parameterBreakdown,
    });
  }

  const holisticIndex = validWeightSum > 0 ? round2(weightedSum / validWeightSum) : null;

  return {
    student,
    dimensions: dimensionResults,
    holistic_index: holisticIndex,
    valid_weight_coverage: round2(validWeightSum),
  };
}

/**
 * Aggregate institutional / department / programme / cohort analytics
 * Never fabricates missing data. Reports valid observation counts and coverage.
 */
function computeAggregateAnalytics(filters = {}) {
  const { academic_year, programme_id, department_id, admission_cohort, year_of_study } = filters;

  const whereClauses = [];
  const params = [];
  if (programme_id) { whereClauses.push('s.programme_id = ?'); params.push(Number(programme_id)); }
  if (department_id) { whereClauses.push('s.department_id = ?'); params.push(Number(department_id)); }
  if (admission_cohort) { whereClauses.push('s.admission_cohort = ?'); params.push(admission_cohort); }
  if (year_of_study) { whereClauses.push('s.current_year = ?'); params.push(year_of_study); }

  const studentWhere = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const students = db.prepare(`
    SELECT s.*, p.code AS programme_code, p.name AS programme_name, d.code AS department_code, d.name AS department_name
    FROM students s
    JOIN programmes p ON s.programme_id = p.id
    JOIN departments d ON s.department_id = d.id
    ${studentWhere}
  `).all(...params);

  const studentIds = students.map(s => s.id);
  const totalStudents = students.length;
  const activeStudents = students.filter(s => s.status === 'Active' || s.status === 'Repeating').length;
  const graduatedStudents = students.filter(s => s.status === 'Graduated').length;

  if (totalStudents === 0) {
    return {
      summary: {
        total_students: 0, active_students: 0, graduated_students: 0,
        avg_cgpa: null, pass_percentage: null, backlog_clearance_rate: null,
        avg_holistic_coverage: 0,
      },
      dimensions: [],
      programme_comparison: [],
      cohort_progression: [],
      graduate_outcomes: [],
    };
  }

  const placeholders = studentIds.map(() => '?').join(',');
  const ayClause = academic_year ? ' AND academic_year = ?' : '';
  const ayParams = academic_year ? [...studentIds, academic_year] : studentIds;

  // Academic progression metrics
  const progRecords = db.prepare(`
    SELECT * FROM academic_progression
    WHERE student_id IN (${placeholders}) ${ayClause}
  `).all(...ayParams);

  const validCgpa = progRecords.filter(r => r.cgpa !== null && r.cgpa !== undefined);
  const avgCgpa = validCgpa.length ? round2(validCgpa.reduce((s, r) => s + r.cgpa, 0) / validCgpa.length) : null;

  const decidedResults = progRecords.filter(r => r.result_status !== 'Pending');
  const passedResults = decidedResults.filter(r => r.result_status === 'Pass');
  const passPct = decidedResults.length ? round2((passedResults.length / decidedResults.length) * 100) : null;

  const totalBacklogs = progRecords.reduce((s, r) => s + (r.backlog_count || 0), 0);
  const totalCleared = progRecords.reduce((s, r) => s + (r.backlogs_cleared || 0), 0);
  const backlogClearanceRate = (totalBacklogs + totalCleared) > 0
    ? round2((totalCleared / (totalBacklogs + totalCleared)) * 100)
    : null;

  // 8-Dimension aggregate
  const dimensions = db.prepare('SELECT * FROM dimensions ORDER BY code').all();
  const assessRows = db.prepare(`
    SELECT * FROM assessments
    WHERE student_id IN (${placeholders}) AND is_na = 0 AND score IS NOT NULL ${ayClause}
  `).all(...ayParams);

  const dimAnalytics = dimensions.map(dim => {
    const rows = assessRows.filter(r => r.dimension_code === dim.code);
    const entryRows = rows.filter(r => r.stage === 'Entry');
    const periodicRows = rows.filter(r => r.stage === 'Periodic');
    const exitRows = rows.filter(r => r.stage === 'Exit');

    const avg = (arr) => arr.length ? arr.reduce((s, x) => s + x.score, 0) / arr.length : null;
    const entryAvg = round2(avg(entryRows));
    const periodicAvg = round2(avg(periodicRows));
    const exitAvg = round2(avg(exitRows));
    const overallAvg = round2(avg(rows));

    // Only compute improvement for students who have BOTH entry and exit scores in this dimension
    const studentEntryMap = new Map();
    const studentExitMap = new Map();
    for (const r of entryRows) {
      if (!studentEntryMap.has(r.student_id)) studentEntryMap.set(r.student_id, []);
      studentEntryMap.get(r.student_id).push(r.score);
    }
    for (const r of exitRows) {
      if (!studentExitMap.has(r.student_id)) studentExitMap.set(r.student_id, []);
      studentExitMap.get(r.student_id).push(r.score);
    }
    let pairedImprovements = [];
    for (const [sid, eScores] of studentEntryMap.entries()) {
      if (studentExitMap.has(sid)) {
        const xScores = studentExitMap.get(sid);
        const eAvg = eScores.reduce((a, b) => a + b, 0) / eScores.length;
        const xAvg = xScores.reduce((a, b) => a + b, 0) / xScores.length;
        pairedImprovements.push(xAvg - eAvg);
      }
    }
    const improvement = pairedImprovements.length
      ? round2(pairedImprovements.reduce((a, b) => a + b, 0) / pairedImprovements.length)
      : null;

    const coveredStudents = new Set(rows.map(r => r.student_id)).size;
    const coveragePct = round2((coveredStudents / totalStudents) * 100);

    return {
      code: dim.code,
      name: dim.name,
      short_name: dim.short_name,
      default_weight: dim.default_weight,
      entry_score: entryAvg,
      periodic_score: periodicAvg,
      exit_score: exitAvg,
      overall_score: overallAvg,
      percentage: overallAvg !== null ? round2((overallAvg / 5) * 100) : null,
      improvement,
      paired_count: pairedImprovements.length,
      valid_observations: rows.length,
      covered_students: coveredStudents,
      total_students: totalStudents,
      coverage_pct: coveragePct,
    };
  });

  // Programme-wise comparison
  const progGroups = new Map();
  for (const s of students) {
    if (!progGroups.has(s.programme_id)) {
      progGroups.set(s.programme_id, {
        programme_id: s.programme_id,
        programme_code: s.programme_code,
        programme_name: s.programme_name,
        department_name: s.department_name,
        student_ids: [],
      });
    }
    progGroups.get(s.programme_id).student_ids.push(s.id);
  }

  const programmeComparison = Array.from(progGroups.values()).map(pg => {
    const pAssess = assessRows.filter(a => pg.student_ids.includes(a.student_id));
    const pProg = progRecords.filter(r => pg.student_ids.includes(r.student_id) && r.cgpa !== null);
    const pAvgCgpa = pProg.length ? round2(pProg.reduce((s, r) => s + r.cgpa, 0) / pProg.length) : null;
    const pOverall = pAssess.length ? round2(pAssess.reduce((s, a) => s + a.score, 0) / pAssess.length) : null;
    const dimScores = {};
    for (const d of dimensions) {
      const dRows = pAssess.filter(a => a.dimension_code === d.code);
      dimScores[d.code] = dRows.length ? round2(dRows.reduce((s, a) => s + a.score, 0) / dRows.length) : null;
    }
    return {
      programme_id: pg.programme_id,
      programme_code: pg.programme_code,
      programme_name: pg.programme_name,
      department_name: pg.department_name,
      student_count: pg.student_ids.length,
      avg_cgpa: pAvgCgpa,
      avg_dimension_score: pOverall,
      dimension_scores: dimScores,
    };
  });

  // Cohort progression summary
  const cohorts = [...new Set(students.map(s => s.admission_cohort))].sort();
  const cohortProgression = cohorts.map(cohort => {
    const cStudents = students.filter(s => s.admission_cohort === cohort);
    const cIds = cStudents.map(s => s.id);
    const cProg = progRecords.filter(r => cIds.includes(r.student_id));
    const fyCount = new Set(cProg.filter(r => r.year_of_study === 'FY' || r.year_of_study === 'PG1' || r.year_of_study === '11th').map(r => r.student_id)).size;
    const syCount = new Set(cProg.filter(r => r.year_of_study === 'SY' || r.year_of_study === 'PG2' || r.year_of_study === '12th').map(r => r.student_id)).size;
    const tyCount = new Set(cProg.filter(r => r.year_of_study === 'TY').map(r => r.student_id)).size;
    const gradCount = cStudents.filter(s => s.status === 'Graduated').length;
    const discontCount = cStudents.filter(s => s.status === 'Discontinued').length;
    const cgpas = cProg.filter(r => r.cgpa !== null);
    const avgCohortCgpa = cgpas.length ? round2(cgpas.reduce((s, r) => s + r.cgpa, 0) / cgpas.length) : null;
    return {
      cohort,
      admitted: cStudents.length,
      fy_reached: fyCount,
      sy_reached: syCount,
      ty_reached: tyCount,
      graduated: gradCount,
      discontinued: discontCount,
      fy_to_sy_rate: fyCount > 0 ? round2((syCount / fyCount) * 100) : null,
      sy_to_ty_rate: syCount > 0 ? round2((tyCount / syCount) * 100) : null,
      graduation_rate: cStudents.length > 0 ? round2((gradCount / cStudents.length) * 100) : null,
      avg_cgpa: avgCohortCgpa,
    };
  });

  // Graduate outcomes (Higher Ed and Competitive Exams tracked distinctly, never labeled unemployed)
  const outcomes = db.prepare(`
    SELECT outcome_category, COUNT(*) as count
    FROM career_outcomes
    WHERE student_id IN (${placeholders}) ${ayClause}
    GROUP BY outcome_category
  `).all(...ayParams);

  const avgHolisticCoverage = dimAnalytics.length
    ? round2(dimAnalytics.reduce((s, d) => s + d.coverage_pct, 0) / dimAnalytics.length)
    : 0;

  return {
    summary: {
      total_students: totalStudents,
      active_students: activeStudents,
      graduated_students: graduatedStudents,
      avg_cgpa: avgCgpa,
      pass_percentage: passPct,
      backlog_clearance_rate: backlogClearanceRate,
      total_backlogs: totalBacklogs,
      total_backlogs_cleared: totalCleared,
      avg_holistic_coverage: avgHolisticCoverage,
    },
    dimensions: dimAnalytics,
    programme_comparison: programmeComparison,
    cohort_progression: cohortProgression,
    graduate_outcomes: outcomes,
  };
}

/**
 * Transparent rule-based Student Intervention Detection (Section 13)
 * Never labels students negatively; surfaces actionable support triggers.
 */
function detectStudentsRequiringSupport(departmentId = null) {
  const where = departmentId ? 'WHERE s.department_id = ?' : '';
  const params = departmentId ? [Number(departmentId)] : [];
  const students = db.prepare(`
    SELECT s.*, p.code AS programme_code, p.name AS programme_name, d.name AS department_name
    FROM students s
    JOIN programmes p ON s.programme_id = p.id
    JOIN departments d ON s.department_id = d.id
    ${where}
  `).all(...params);

  const flagged = [];
  for (const s of students) {
    if (s.status === 'Graduated' || s.status === 'Transferred') continue;
    const triggers = [];

    const progs = db.prepare('SELECT * FROM academic_progression WHERE student_id = ? ORDER BY academic_year, semester').all(s.id);
    const totalBacklogs = progs.reduce((sum, r) => sum + (r.backlog_count || 0), 0);
    const failCount = progs.filter(r => r.result_status === 'Fail').length;
    if (failCount >= 1) triggers.push('Academic failure recorded in semester');
    if (totalBacklogs >= 2) triggers.push(`Multiple active backlogs (${totalBacklogs})`);

    if (progs.length >= 2) {
      const validSgpa = progs.filter(r => r.sgpa !== null);
      if (validSgpa.length >= 2) {
        const last = validSgpa[validSgpa.length - 1].sgpa;
        const prev = validSgpa[validSgpa.length - 2].sgpa;
        if (last - prev <= -0.8) triggers.push(`Declining SGPA (${prev} → ${last})`);
      }
    }

    const assess = db.prepare('SELECT AVG(score) as avg_score, COUNT(*) as cnt FROM assessments WHERE student_id = ? AND is_na = 0 AND score IS NOT NULL').get(s.id);
    if (assess && assess.cnt > 0 && assess.avg_score < 2.5) {
      triggers.push(`Low holistic rubric average (${round2(assess.avg_score)} / 5.0)`);
    }
    if (!assess || assess.cnt < 4) {
      triggers.push(`Incomplete holistic assessments (${assess ? assess.cnt : 0} recorded)`);
    }

    const activities = db.prepare('SELECT COUNT(*) as cnt FROM cocurricular_activities WHERE student_id = ?').get(s.id);
    if (!activities || activities.cnt === 0) {
      triggers.push('No co-curricular participation recorded');
    }

    if (s.status === 'Discontinued' || s.status === 'Repeating') {
      triggers.push(`Status: ${s.status}`);
    }

    if (triggers.length > 0) {
      const openInterventions = db.prepare("SELECT COUNT(*) as cnt FROM interventions WHERE student_id = ? AND closure_status != 'Closed'").get(s.id).cnt;
      flagged.push({
        student_id: s.id,
        student_code: s.student_code,
        full_name: s.full_name,
        programme_code: s.programme_code,
        department_name: s.department_name,
        current_year: s.current_year,
        admission_cohort: s.admission_cohort,
        triggers,
        open_interventions: openInterventions,
      });
    }
  }
  return flagged;
}

module.exports = {
  RUBRIC_LEVELS,
  PARTICIPATION_LEVELS,
  round2,
  getEffectiveWeights,
  getParametersForDimension,
  computeStudentHolisticProfile,
  computeAggregateAnalytics,
  detectStudentsRequiringSupport,
};
