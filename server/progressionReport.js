const { db } = require('./db');

const round2 = (v) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 100) / 100);
const round1 = (v) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 10) / 10);

function linearSlope(points) {
  // points: [{ x, y }]
  const n = points.length;
  if (n < 3) return null;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function stdDev(values) {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function pearsonCorr(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 4) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const denom = Math.sqrt(dx * dy);
  return denom === 0 ? 0 : num / denom;
}

function generateEntireProgressionReport(studentId, options = {}) {
  const audience = ['student', 'parent', 'mentor', 'administration'].includes(options.audience)
    ? options.audience
    : 'mentor';

  const student = db.prepare(`
    SELECT s.*, p.code AS programme_code, p.name AS programme_name, p.level AS programme_level,
           p.duration_years, p.total_semesters, p.total_credits,
           d.code AS department_code, d.name AS department_name
    FROM students s
    JOIN programmes p ON s.programme_id = p.id
    JOIN departments d ON s.department_id = d.id
    WHERE s.id = ?
  `).get(Number(studentId));

  if (!student) return null;

  const gradingScale = Number(student.grading_scale || 10);
  const progRecords = db.prepare(`
    SELECT * FROM academic_progression WHERE student_id = ? ORDER BY academic_year, semester
  `).all(student.id);
  const subjects = db.prepare(`
    SELECT * FROM subject_records WHERE student_id = ? ORDER BY semester, subject_code
  `).all(student.id);
  const attendance = db.prepare(`
    SELECT * FROM attendance_records WHERE student_id = ? ORDER BY academic_year, semester
  `).all(student.id);
  const skills = db.prepare(`
    SELECT * FROM student_skills WHERE student_id = ? ORDER BY proficiency_pct DESC
  `).all(student.id);
  const assessments = db.prepare(`
    SELECT a.*, dp.parameter_name FROM assessments a
    JOIN dimension_parameters dp ON a.parameter_id = dp.id
    WHERE a.student_id = ? AND a.is_na = 0 AND a.score IS NOT NULL
  `).all(student.id);
  const activities = db.prepare(`
    SELECT * FROM cocurricular_activities WHERE student_id = ? ORDER BY activity_date
  `).all(student.id);
  const projects = db.prepare(`
    SELECT * FROM research_projects WHERE student_id = ? ORDER BY academic_year
  `).all(student.id);
  const career = db.prepare(`
    SELECT * FROM career_outcomes WHERE student_id = ? ORDER BY academic_year
  `).all(student.id);
  const interventions = db.prepare(`
    SELECT * FROM interventions WHERE student_id = ? ORDER BY intervention_date
  `).all(student.id);
  const feedback = db.prepare(`
    SELECT * FROM student_feedback WHERE student_id = ? ORDER BY created_at DESC
  `).all(student.id);

  // ==================== STEP 0: DATA AUDIT ====================
  const anomalies = [];
  const dataGaps = [];

  for (const r of progRecords) {
    if (r.sgpa !== null && (r.sgpa < 0 || r.sgpa > gradingScale)) {
      anomalies.push(`[FACT] Semester ${r.semester} SGPA (${r.sgpa}) outside grading scale 0-${gradingScale}.`);
    }
  }
  for (const a of attendance) {
    if (a.overall_pct !== null && (a.overall_pct < 0 || a.overall_pct > 100)) {
      anomalies.push(`[FACT] Semester ${a.semester} attendance (${a.overall_pct}%) outside 0-100%.`);
    }
  }

  // Recompute CGPA = sum(SGPA_i * credits_i) / sum(credits_i)
  const validSgpaWithCred = progRecords.filter(r => r.sgpa !== null && (r.credits_earned || r.credits_required));
  let recomputedCgpa = null;
  let cgpaFormulaInputs = 'NOT_PROVIDED';
  if (validSgpaWithCred.length > 0) {
    let num = 0;
    let den = 0;
    const parts = [];
    for (const r of validSgpaWithCred) {
      const cr = r.credits_earned > 0 ? r.credits_earned : (r.credits_required || 20);
      num += r.sgpa * cr;
      den += cr;
      parts.push(`Sem${r.semester}(${r.sgpa}×${cr})`);
    }
    recomputedCgpa = den > 0 ? round2(num / den) : null;
    cgpaFormulaInputs = `Σ(SGPA_i × credits_i) / Σ(credits_i) = [${parts.join(' + ')}] / ${den} = ${recomputedCgpa}`;
  }
  const latestReportedCgpa = [...progRecords].reverse().find(r => r.cgpa !== null)?.cgpa ?? null;
  const cgpaMismatch = (recomputedCgpa !== null && latestReportedCgpa !== null && Math.abs(recomputedCgpa - latestReportedCgpa) > 0.05)
    ? round2(Math.abs(recomputedCgpa - latestReportedCgpa))
    : null;
  if (cgpaMismatch !== null) {
    anomalies.push(`[CALCULATED] Reported CGPA (${latestReportedCgpa}) differs from recomputed CGPA (${recomputedCgpa}) by ${cgpaMismatch} (>0.05 threshold).`);
  }

  const softAss = assessments.filter(a => a.dimension_code === 'C');
  const behavAss = assessments.filter(a => a.dimension_code === 'G');
  const examDataPresent = subjects.some(s => s.unit_test_pct !== null || s.mid_sem_pct !== null || s.end_sem_pct !== null);
  const labDataPresent = subjects.some(s => s.practical_exam_pct !== null || s.journal_pct !== null || s.viva_pct !== null || s.lab_attendance_pct !== null);
  const internPresent = career.some(c => c.internship_company);

  const completenessTable = [
    { group: '1. Profile & Entry', status: student.hsc_percentage !== null ? 'present' : 'partial' },
    { group: '2. Academic Record (per semester)', status: progRecords.length > 0 ? 'present' : 'missing' },
    { group: '3. Examination Performance', status: examDataPresent ? 'present' : 'missing' },
    { group: '4. Subject-wise Performance', status: subjects.length > 0 ? 'present' : 'missing' },
    { group: '5. Practicals & Labs', status: labDataPresent ? 'present' : 'missing' },
    { group: '6. Attendance', status: attendance.length > 0 ? 'present' : 'missing' },
    { group: '7. Skill-based Data', status: skills.length > 0 ? 'present' : 'missing' },
    { group: '8. Projects & Research', status: projects.length > 0 ? 'present' : 'missing' },
    { group: '9. Internships & Industry Exposure', status: internPresent ? 'present' : 'missing' },
    { group: '10. Extracurricular & Co-curricular', status: activities.length > 0 ? 'present' : 'missing' },
    { group: '11. Soft & Interpersonal Skills', status: softAss.length > 0 ? 'present' : 'missing' },
    { group: '12. Behavior & Engagement', status: (behavAss.length > 0 || interventions.length > 0) ? 'present' : 'missing' },
    { group: '13. Placement / Higher-Studies Readiness', status: career.length > 0 ? 'present' : 'missing' },
    { group: '14. Feedback & Goals', status: feedback.length > 0 ? 'present' : 'missing' },
    { group: '15. Institution Config', status: 'present' },
  ];

  for (const c of completenessTable) {
    if (c.status === 'missing') dataGaps.push(`${c.group}: NOT_PROVIDED`);
  }
  const presentWeight = completenessTable.reduce((s, c) => s + (c.status === 'present' ? 1 : c.status === 'partial' ? 0.5 : 0), 0);
  const dataCompletenessPct = round1((presentWeight / 15) * 100);

  // ==================== STEP 1: ACADEMIC CORE ====================
  const sgpaPoints = progRecords.filter(r => r.sgpa !== null).map((r, idx) => ({
    x: idx + 1,
    y: r.sgpa,
    semester: r.semester,
    academic_year: r.academic_year,
    year_of_study: r.year_of_study,
  }));

  const deltaSgpa = [];
  for (let i = 1; i < sgpaPoints.length; i++) {
    deltaSgpa.push({
      from_sem: sgpaPoints[i - 1].semester,
      to_sem: sgpaPoints[i].semester,
      delta: round2(sgpaPoints[i].y - sgpaPoints[i - 1].y),
      statement: `[CALCULATED] Sem ${sgpaPoints[i - 1].semester} (${sgpaPoints[i - 1].y}) → Sem ${sgpaPoints[i].semester} (${sgpaPoints[i].y}): Δ = ${round2(sgpaPoints[i].y - sgpaPoints[i - 1].y)}`,
    });
  }

  let trendResult = 'insufficient data for trend';
  let trendSlope = null;
  if (sgpaPoints.length >= 3) {
    trendSlope = round2(linearSlope(sgpaPoints));
    if (trendSlope > 0.15) trendResult = 'Strong upward';
    else if (trendSlope >= 0.05) trendResult = 'Upward';
    else if (trendSlope >= -0.05) trendResult = 'Stable';
    else if (trendSlope >= -0.15) trendResult = 'Declining';
    else trendResult = 'Sharp decline';
  }

  const sgpaVals = sgpaPoints.map(p => p.y);
  const sgpaStdDev = sgpaVals.length >= 2 ? round2(stdDev(sgpaVals)) : null;
  const consistencyBand = sgpaStdDev === null ? 'insufficient data' : (sgpaStdDev < 0.4 ? 'Consistent' : sgpaStdDev <= 0.8 ? 'Moderate' : 'Volatile');

  const totalEarned = progRecords.reduce((s, r) => s + (r.credits_earned || 0), 0);
  const totalReg = progRecords.reduce((s, r) => s + (r.credits_required || 0), 0);
  const creditRatio = totalReg > 0 ? round2(totalEarned / totalReg) : null;
  const totalBacklogs = progRecords.reduce((s, r) => s + (r.backlog_count || 0), 0);
  const clearedBacklogs = progRecords.reduce((s, r) => s + (r.backlogs_cleared || 0), 0);
  const clearanceRate = (totalBacklogs + clearedBacklogs) > 0 ? round1((clearedBacklogs / (totalBacklogs + clearedBacklogs)) * 100) : null;

  const fyVsFinalGap = sgpaPoints.length >= 2 ? round2(sgpaPoints[sgpaPoints.length - 1].y - sgpaPoints[0].y) : null;

  // ==================== STEP 2: SUBJECT-LEVEL ANALYSIS ====================
  const subjectAnalysis = subjects.map(sub => {
    const pct = (sub.total_marks !== null && sub.total_max) ? round1((sub.total_marks / sub.total_max) * 100) : null;
    const intPct = (sub.internal_marks !== null && sub.internal_max) ? round1((sub.internal_marks / sub.internal_max) * 100) : null;
    const extPct = (sub.external_marks !== null && sub.external_max) ? round1((sub.external_marks / sub.external_max) * 100) : null;
    const intExtGap = (intPct !== null && extPct !== null) ? round1(extPct - intPct) : null;
    const relPos = (sub.class_avg_marks && sub.total_marks !== null)
      ? round1(((sub.total_marks - sub.class_avg_marks) / sub.class_avg_marks) * 100)
      : 'NOT_PROVIDED';

    let diagnosis = '[FACT] Subject recorded.';
    if (pct !== null && pct >= 75) diagnosis = `[CALCULATED] Strong mastery (${pct}%).`;
    else if (intExtGap !== null && intExtGap < -15) diagnosis = `[INFERENCE] Internal (${intPct}%) exceeds external (${extPct}%) by ${Math.abs(intExtGap)} pts — suggests end-sem exam pressure or technique support need.`;
    else if (intExtGap !== null && intExtGap > 15) diagnosis = `[INFERENCE] External (${extPct}%) exceeds internal (${intPct}%) — strong final prep despite irregular coursework.`;
    else if (pct !== null && pct < 50) diagnosis = `[CALCULATED] Scored ${pct}% — warrants targeted conceptual reinforcement.`;

    return {
      semester: sub.semester,
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
      category: sub.category,
      marks_pct: pct,
      grade: sub.grade || 'NOT_PROVIDED',
      internal_pct: intPct,
      external_pct: extPct,
      internal_vs_external_gap: intExtGap,
      attempts: sub.attempts || 1,
      class_relative_position_pct: relPos,
      diagnosis,
    };
  });

  const catMap = {};
  for (const s of subjectAnalysis) {
    if (s.marks_pct === null) continue;
    if (!catMap[s.category]) catMap[s.category] = [];
    catMap[s.category].push(s.marks_pct);
  }
  const categoryAggregates = Object.entries(catMap).map(([cat, vals]) => ({
    category: cat,
    avg_pct: round1(vals.reduce((a, b) => a + b, 0) / vals.length),
    subject_count: vals.length,
  }));

  const sortedSubs = [...subjectAnalysis].filter(s => s.marks_pct !== null).sort((a, b) => b.marks_pct - a.marks_pct);
  const top3Strongest = sortedSubs.slice(0, 3);
  const top3Support = [...sortedSubs].reverse().slice(0, 3);

  // ==================== STEP 3: EXAMINATION BEHAVIOR ====================
  const examSubs = subjects.filter(s => s.unit_test_pct !== null || s.mid_sem_pct !== null || s.end_sem_pct !== null);
  const absentTotal = subjects.reduce((s, r) => s + (r.absent_count || 0), 0);
  const reexamCount = subjects.filter(s => s.is_reexam === 1 || (s.attempts && s.attempts > 1)).length;
  const revalGains = subjects.filter(s => s.revaluation_gain && s.revaluation_gain > 0).map(s => `${s.subject_code}: +${s.revaluation_gain}`);

  // ==================== STEP 4: PRACTICAL & LAB COMPETENCE ====================
  const labSubs = subjects.filter(s => s.practical_exam_pct !== null || s.journal_pct !== null || s.viva_pct !== null || s.lab_attendance_pct !== null);
  let practicalIndex = null;
  let practicalFormula = 'NOT_PROVIDED';
  if (labSubs.length > 0) {
    const avgOf = (key) => {
      const vals = labSubs.map(s => s[key]).filter(v => v !== null && v !== undefined);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    const components = [
      { key: 'practical_exam_pct', w: 0.35, val: avgOf('practical_exam_pct'), label: 'Practical Exam' },
      { key: 'journal_pct', w: 0.25, val: avgOf('journal_pct'), label: 'Journal' },
      { key: 'viva_pct', w: 0.20, val: avgOf('viva_pct'), label: 'Viva' },
      { key: 'lab_attendance_pct', w: 0.20, val: avgOf('lab_attendance_pct'), label: 'Lab Attendance' },
    ].filter(c => c.val !== null);

    if (components.length > 0) {
      const wSum = components.reduce((s, c) => s + c.w, 0);
      const raw = components.reduce((s, c) => s + (c.w / wSum) * c.val, 0);
      practicalIndex = round2(raw);
      practicalFormula = `[CALCULATED] Renormalized weights over provided components: ${components.map(c => `${round2(c.w / wSum)}×${round1(c.val)}% (${c.label})`).join(' + ')} = ${practicalIndex}`;
    }
  }
  const theorySubs = subjectAnalysis.filter(s => s.marks_pct !== null);
  const theoryAvgPct = theorySubs.length ? round1(theorySubs.reduce((s, x) => s + x.marks_pct, 0) / theorySubs.length) : null;
  const theoryPracticalGap = (practicalIndex !== null && theoryAvgPct !== null) ? round1(practicalIndex - theoryAvgPct) : null;

  // ==================== STEP 5: ATTENDANCE DISCIPLINE ====================
  const attVals = attendance.filter(a => a.overall_pct !== null).map(a => a.overall_pct);
  const avgAttendancePct = attVals.length ? round1(attVals.reduce((a, b) => a + b, 0) / attVals.length) : null;
  const attSlope = attendance.length >= 3 ? round2(linearSlope(attendance.map((a, i) => ({ x: i + 1, y: a.overall_pct })))) : 'insufficient data for trend';
  let attSgpaCorr = 'insufficient data (<4 semesters)';
  if (attendance.length >= 4 && sgpaPoints.length >= 4) {
    const pairedAtt = [];
    const pairedSgpa = [];
    for (const a of attendance) {
      const match = sgpaPoints.find(p => p.semester === a.semester && p.academic_year === a.academic_year);
      if (match && a.overall_pct !== null) {
        pairedAtt.push(a.overall_pct);
        pairedSgpa.push(match.y);
      }
    }
    if (pairedAtt.length >= 4) {
      attSgpaCorr = `${round2(pearsonCorr(pairedAtt, pairedSgpa))} (directional correlation only; n=${pairedAtt.length})`;
    }
  }

  // ==================== STEP 6: SKILLS PROFILE ====================
  const evWeights = { certification: 1.0, internship: 0.9, project: 0.8, self_declared: 0.3 };
  let skillIndex = null;
  let skillFormula = 'NOT_PROVIDED';
  if (skills.length > 0) {
    let num = 0;
    let den = 0;
    for (const sk of skills) {
      const ew = evWeights[sk.evidence_type] ?? 0.3;
      num += sk.proficiency_pct * ew;
      den += ew;
    }
    skillIndex = den > 0 ? round2(num / den) : null;
    skillFormula = `[CALCULATED] Evidence-weighted average across ${skills.length} skills (cert=1.0, intern=0.9, project=0.8, self=0.3) = ${skillIndex}`;
  }

  // ==================== STEP 7: PROJECTS, RESEARCH & INDUSTRY ====================
  const projectScores = projects.map(p => p.rubric_score).filter(v => v !== null);
  const projectIndex = projectScores.length ? round2((projectScores.reduce((a, b) => a + b, 0) / projectScores.length / 5) * 100) : (internPresent ? 70 : null);

  // ==================== STEP 8: EXTRACURRICULAR INDEX ====================
  let extraIndex = null;
  let extraFormula = 'NOT_PROVIDED';
  if (activities.length > 0) {
    let rawPts = 0;
    const domains = new Set();
    const years = new Set();
    activities.forEach((a, idx) => {
      domains.add(a.category);
      years.add(a.academic_year);
      let base = 1;
      if (a.participation_level >= 7) base = 3;
      else if (a.participation_level === 5) base = 2;
      if (a.achievement && /state|national/i.test(a.achievement)) base = 4;
      // Diminishing returns: 1 / (1 + 0.15 * idx)
      rawPts += base / (1 + 0.15 * idx);
    });
    extraIndex = round2(Math.min(100, (rawPts / 10) * 100));
    extraFormula = `[CALCULATED] Diminishing-return weighted sum (${round2(rawPts)} pts across ${activities.length} activities) normalized to 0-100 = ${extraIndex}`;
  }

  // ==================== STEP 9: SOFT & INTERPERSONAL SKILLS ====================
  let softIndex = null;
  let perceptionGaps = [];
  if (softAss.length > 0) {
    const bySource = {};
    for (const a of softAss) {
      if (!bySource[a.assessor_type]) bySource[a.assessor_type] = [];
      bySource[a.assessor_type].push((a.score / 5) * 100);
    }
    const sourceAvgs = Object.entries(bySource).map(([src, vals]) => ({
      source: src,
      avg_0_100: round2(vals.reduce((a, b) => a + b, 0) / vals.length),
    }));
    const allSoft = softAss.map(a => (a.score / 5) * 100);
    softIndex = round2(allSoft.reduce((a, b) => a + b, 0) / allSoft.length);
    for (let i = 0; i < sourceAvgs.length; i++) {
      for (let j = i + 1; j < sourceAvgs.length; j++) {
        if (Math.abs(sourceAvgs[i].avg_0_100 - sourceAvgs[j].avg_0_100) > 20) {
          perceptionGaps.push(`${sourceAvgs[i].source} (${sourceAvgs[i].avg_0_100}) vs ${sourceAvgs[j].source} (${sourceAvgs[j].avg_0_100})`);
        }
      }
    }
  }

  // ==================== STEP 10: HOLISTIC DEVELOPMENT INDEX (HDI) ====================
  const academicCoreScore = latestReportedCgpa !== null
    ? round2((latestReportedCgpa / gradingScale) * 100)
    : (recomputedCgpa !== null ? round2((recomputedCgpa / gradingScale) * 100) : null);

  const hdiComponents = [
    { name: 'Academic Core', weight: 35, score: academicCoreScore },
    { name: 'Practical & Lab Competence', weight: 10, score: practicalIndex },
    { name: 'Skills', weight: 15, score: skillIndex },
    { name: 'Projects, Research & Internships', weight: 15, score: projectIndex },
    { name: 'Extracurricular', weight: 7.5, score: extraIndex },
    { name: 'Soft Skills', weight: 10, score: softIndex },
    { name: 'Attendance & Discipline', weight: 7.5, score: avgAttendancePct },
  ];
  const validHdi = hdiComponents.filter(c => c.score !== null);
  const validWeightTotal = validHdi.reduce((s, c) => s + c.weight, 0);
  const hdiScore = validWeightTotal > 0
    ? round2(validHdi.reduce((s, c) => s + (c.weight / validWeightTotal) * c.score, 0))
    : null;
  const hdiBand = hdiScore === null ? 'NOT_PROVIDED'
    : hdiScore >= 85 ? 'Exceptional'
    : hdiScore >= 70 ? 'Strong'
    : hdiScore >= 55 ? 'Developing'
    : hdiScore >= 40 ? 'Needs structured support'
    : 'Needs intensive support';
  const hdiConfidence = validWeightTotal >= 85 ? 'High' : validWeightTotal >= 55 ? 'Medium' : 'Low';

  // ==================== STEP 11: JOURNEY PHASES ====================
  const turningPoints = [];
  for (const d of deltaSgpa) {
    if (Math.abs(d.delta) >= 0.8) {
      turningPoints.push(`[CALCULATED] Sem ${d.from_sem}→${d.to_sem}: SGPA shifted by ${d.delta >= 0 ? '+' : ''}${d.delta}.`);
    }
  }
  for (const r of progRecords) {
    if (r.backlog_count > 0) turningPoints.push(`[FACT] Sem ${r.semester} (${r.academic_year}): ${r.backlog_count} backlog(s) recorded.`);
  }
  for (const a of activities) {
    if (a.participation_level >= 5) turningPoints.push(`[FACT] ${a.academic_year}: ${a.participation_label} in ${a.activity_name}.`);
  }

  // ==================== STEP 14: RISK & SUPPORT NEEDS ====================
  let supportScore = 0;
  const flaggedNeeds = [];
  if (trendSlope !== null && trendSlope < -0.05) {
    supportScore += 25;
    flaggedNeeds.push({
      need: `[CALCULATED] Declining SGPA slope (${trendSlope})`,
      support: 'Schedule bi-weekly academic mentoring and review study-plan pacing.',
    });
  }
  if (totalBacklogs > 0) {
    supportScore += Math.min(30, totalBacklogs * 15);
    flaggedNeeds.push({
      need: `[FACT] ${totalBacklogs} backlog(s) recorded`,
      support: 'Enroll in targeted remedial sessions and past-paper practice before re-examination.',
    });
  }
  if (avgAttendancePct !== null && avgAttendancePct < 75) {
    supportScore += 25;
    flaggedNeeds.push({
      need: `[FACT] Average attendance (${avgAttendancePct}%) below 75% threshold`,
      support: 'Mentor check-in to identify scheduling, commute, or health support needs.',
    });
  }
  if (dataCompletenessPct < 50) {
    supportScore += 10;
    flaggedNeeds.push({
      need: `[CALCULATED] Data completeness is ${dataCompletenessPct}%`,
      support: 'Collect missing skill, attendance, and soft-skill observations for holistic mentoring.',
    });
  }
  supportScore = Math.min(100, supportScore);
  const supportBand = supportScore >= 70 ? 'Critical' : supportScore >= 45 ? 'High' : supportScore >= 20 ? 'Moderate' : 'Low';

  // ==================== STEP 15: OUTLOOK & PROJECTION ====================
  let projectedCgpa = 'Skipped (Graduated)';
  if (student.status !== 'Graduated') {
    if (latestReportedCgpa !== null && sgpaPoints.length >= 2) {
      const slopeVal = trendSlope ?? 0;
      const likely = round2(Math.min(gradingScale, Math.max(0, latestReportedCgpa + slopeVal * 0.5)));
      const best = round2(Math.min(gradingScale, likely + 0.35));
      const worst = round2(Math.max(0, likely - 0.35));
      projectedCgpa = {
        likely,
        best_case: best,
        worst_case: worst,
        formula: `[CALCULATED] Current CGPA (${latestReportedCgpa}) adjusted by 0.5 × trend slope (${slopeVal}) ± 0.35`,
        assumptions: 'Assumes consistent credit load and no new un-cleared backlogs.',
      };
    } else {
      projectedCgpa = 'NOT_PROVIDED (insufficient semester history)';
    }
  }

  // ==================== STEP 16: STRENGTHS & SMART RECOMMENDATIONS ====================
  const strengths = [];
  if (trendResult === 'Strong upward' || trendResult === 'Upward') {
    strengths.push(`[CALCULATED] ${trendResult} SGPA trajectory (slope ${trendSlope}) across ${sgpaPoints.length} semesters.`);
  }
  if (top3Strongest.length > 0) {
    strengths.push(`[FACT] Strongest subject performance in ${top3Strongest[0].subject_name} (${top3Strongest[0].marks_pct}%).`);
  }
  if (avgAttendancePct !== null && avgAttendancePct >= 85) {
    strengths.push(`[FACT] Consistent attendance discipline (${avgAttendancePct}% average).`);
  }
  if (activities.length > 0) {
    strengths.push(`[FACT] Active co-curricular engagement (${activities.length} documented activities).`);
  }
  if (projects.length > 0) {
    strengths.push(`[FACT] Applied project/research output (${projects[0].title}).`);
  }
  if (strengths.length === 0) {
    strengths.push('[FACT] Enrolled and progressing within institutional academic framework.');
  }

  const recommendations = [];
  if (totalBacklogs > 0) {
    recommendations.push({
      horizon: 'next_30_days',
      action: 'Complete topic-wise backlog revision plan with subject faculty.',
      reason: `[FACT] ${totalBacklogs} active backlog(s) recorded.`,
      expected_benefit: 'Timely backlog clearance and credit recovery.',
      owner: 'student + faculty',
    });
  }
  if (dataCompletenessPct < 70) {
    recommendations.push({
      horizon: 'next_30_days',
      action: 'Update missing skill certifications, attendance, and mentor rubric records.',
      reason: `[CALCULATED] Current data completeness is ${dataCompletenessPct}%.`,
      expected_benefit: 'Higher-confidence holistic progression tracking.',
      owner: 'mentor + student',
    });
  }
  if (student.programme_level === 'JC') {
    recommendations.push({
      horizon: 'current_semester',
      action: 'Align 11th/12th board preparation with target UG/CET/career entrance milestones.',
      reason: `[FACT] Student is in Junior College (${student.current_year}, ${student.programme_name}).`,
      expected_benefit: 'Smooth transition from Junior College to Degree/Professional programmes.',
      owner: 'student + mentor',
    });
  } else {
    recommendations.push({
      horizon: 'till_completion',
      action: 'Add at least one verified industry certification or internship/project portfolio artifact.',
      reason: `[CALCULATED] Skill Index is ${skillIndex ?? 'NOT_PROVIDED'} with ${skills.length} logged skills.`,
      expected_benefit: 'Strengthens employability and higher-education readiness.',
      owner: 'student + placement cell',
    });
  }

  return {
    metadata: {
      institution: "The South Indian Association's The S.I.A. College of Higher Education (Autonomous)",
      report_type: 'Entire Student Progression & Holistic Development Report',
      audience,
      educational_level: student.programme_level,
      grading_scale: gradingScale,
      generated_at: new Date().toISOString(),
    },
    profile_and_entry: {
      name: `[FACT] ${student.full_name}`,
      roll_no: `[FACT] ${student.student_code}`,
      program: `[FACT] ${student.programme_name} (${student.programme_code})`,
      level: `[FACT] ${student.programme_level} (${student.programme_level === 'JC' ? 'Junior College 11th-12th' : student.programme_level === 'UG' ? 'Undergraduate' : 'Postgraduate'})`,
      branch: `[FACT] ${student.branch || student.department_name}`,
      batch_admission_year: `[FACT] ${student.admission_cohort}`,
      admission_type: `[FACT] ${student.admission_type || 'Regular'}`,
      entry_score: student.hsc_percentage !== null ? `[FACT] ${student.hsc_percentage}%` : 'NOT_PROVIDED',
      entry_rank_or_score: student.entry_rank_or_score || 'NOT_PROVIDED',
      current_status: `[FACT] ${student.status} (${student.current_year}, Sem ${student.current_semester})`,
      expected_graduation_year: student.expected_graduation_year || 'NOT_PROVIDED',
    },
    step0_data_audit: {
      data_completeness_pct: dataCompletenessPct,
      completeness_table: completenessTable,
      cgpa_recomputed: recomputedCgpa ?? 'NOT_PROVIDED',
      cgpa_reported: latestReportedCgpa ?? 'NOT_PROVIDED',
      cgpa_formula_and_inputs: cgpaFormulaInputs,
      cgpa_mismatch: cgpaMismatch ?? 0,
      anomalies,
      data_gaps: dataGaps,
    },
    step1_academic_core: {
      sgpa_series: sgpaPoints,
      delta_sgpa: deltaSgpa,
      trend_slope: trendSlope ?? 'NOT_PROVIDED',
      trend_classification: trendResult,
      sgpa_stddev: sgpaStdDev ?? 'NOT_PROVIDED',
      consistency_band: consistencyBand,
      credit_completion_ratio: creditRatio ?? 'NOT_PROVIDED',
      credits_earned: totalEarned,
      credits_registered: totalReg,
      backlog_count: totalBacklogs,
      backlogs_cleared: clearedBacklogs,
      backlog_clearance_rate_pct: clearanceRate ?? 'NOT_PROVIDED',
      fy_or_entry_vs_latest_gap: fyVsFinalGap ?? 'NOT_PROVIDED',
      peer_position: 'NOT_PROVIDED (batch distribution statistics not supplied)',
    },
    step2_subject_analysis: {
      subjects: subjectAnalysis,
      category_aggregates: categoryAggregates,
      top_3_strongest: top3Strongest,
      top_3_needing_support: top3Support,
    },
    step3_exam_behavior: {
      analyzed_subjects_count: examSubs.length,
      absent_instances: absentTotal,
      reexam_count: reexamCount,
      revaluation_gains: revalGains.length ? revalGains : 'NOT_PROVIDED',
    },
    step4_practical_lab_competence: {
      practical_index: practicalIndex ?? 'NOT_PROVIDED',
      formula_and_inputs: practicalFormula,
      theory_avg_pct: theoryAvgPct ?? 'NOT_PROVIDED',
      theory_practical_gap: theoryPracticalGap ?? 'NOT_PROVIDED',
      gap_flag: theoryPracticalGap !== null && Math.abs(theoryPracticalGap) > 10,
    },
    step5_attendance_discipline: {
      semester_records: attendance,
      avg_attendance_pct: avgAttendancePct ?? 'NOT_PROVIDED',
      trend_slope: attSlope,
      sgpa_correlation: attSgpaCorr,
    },
    step6_skills_profile: {
      skills_count: skills.length,
      skill_index: skillIndex ?? 'NOT_PROVIDED',
      formula_and_inputs: skillFormula,
      inventory: skills,
    },
    step7_projects_research_industry: {
      projects_count: projects.length,
      projects,
      internships: career.filter(c => c.internship_company),
      project_index: projectIndex ?? 'NOT_PROVIDED',
    },
    step8_extracurricular_index: {
      activities_count: activities.length,
      index_0_100: extraIndex ?? 'NOT_PROVIDED',
      formula_and_inputs: extraFormula,
      activities,
    },
    step9_soft_skills_index: {
      observations_count: softAss.length,
      index_0_100: softIndex ?? 'NOT_PROVIDED',
      perception_gaps: perceptionGaps.length ? perceptionGaps : 'None (>20 pt threshold)',
    },
    step10_holistic_development_index: {
      hdi_score: hdiScore ?? 'NOT_PROVIDED',
      hdi_band: hdiBand,
      confidence: hdiConfidence,
      valid_weight_coverage_pct: round1(validWeightTotal),
      components: hdiComponents,
    },
    step11_journey_phases: {
      turning_points: turningPoints,
    },
    step12_entry_vs_exit_value_added: {
      entry_indicator: student.hsc_percentage !== null ? `${student.hsc_percentage}%` : 'NOT_PROVIDED',
      exit_or_current_cgpa: latestReportedCgpa ?? 'NOT_PROVIDED',
      limitation: '[INFERENCE] Cohort-wide entry-to-exit benchmark regression not supplied; value-added comparison limited to individual baseline vs current attainment.',
    },
    step13_relationships_and_drivers: {
      sample_size_warning: `Observational analysis based on ${sgpaPoints.length} semester(s) and ${attendance.length} attendance record(s). Correlation does not imply causation.`,
      attendance_sgpa_relationship: attSgpaCorr,
    },
    step14_risk_and_support_needs: {
      support_need_score: supportScore,
      support_band: supportBand,
      flagged_needs_with_support: flaggedNeeds,
    },
    step15_graduation_and_future_outlook: {
      projected_cgpa_range: projectedCgpa,
      career_and_higher_ed_records: career,
    },
    step16_recommendations: {
      strengths,
      smart_recommendations: recommendations.slice(0, 7),
    },
  };
}

module.exports = { generateEntireProgressionReport };
