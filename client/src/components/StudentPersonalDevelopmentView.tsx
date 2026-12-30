import React, { useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Award, CalendarCheck, TrendingUp,
  UserCheck, Lightbulb, HeartHandshake, Lock,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { User } from '../types';

interface Props {
  user: User;
}

export const StudentPersonalDevelopmentView: React.FC<Props> = ({ user }) => {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user.student_id) {
      setLoading(false);
      return;
    }
    apiFetch(`/api/students/${user.student_id}/profile`)
      .then(setProfile)
      .finally(() => setLoading(false));
  }, [user.student_id]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Loading your Personal Development &amp; Skill Profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-rose-700">
        Student profile not linked. Please contact your Department Coordinator.
      </div>
    );
  }

  const st = profile.student;
  const dims = profile.dimensions || [];
  const dimG = dims.find((d: any) => d.code === 'G');
  const skills = profile.student_skills || [];
  const attendance = profile.attendance_records || [];
  const prog = profile.academic_progression || [];
  const assessmentLog = profile.assessment_log || [];
  const interventions = profile.interventions || [];

  const avgAttendance = attendance.length
    ? Math.round((attendance.reduce((s: number, a: any) => s + (a.overall_pct || 0), 0) / attendance.length) * 10) / 10
    : null;
  const latestCgpa = [...prog].reverse().find((p: any) => p.cgpa !== null)?.cgpa ?? null;
  const totalBacklogs = prog.reduce((s: number, p: any) => s + (p.backlog_count || 0), 0);
  const ccCompleted = (profile.cocurricular_activities || []).length;
  const ccRequired = st.cc_required_activities || 3;
  const ccComponent = st.cc_component || 'Co-Curricular (CC)';

  // Build actionable alerts (Red = Critical, Amber = Warning)
  const alerts: Array<{ level: 'critical' | 'warning'; title: string; detail: string; action: string }> = [];

  if (avgAttendance !== null && avgAttendance < 65) {
    alerts.push({
      level: 'critical',
      title: `Critically Low Attendance (${avgAttendance}%)`,
      detail: 'Your attendance is well below the University of Mumbai 75% minimum requirement and risks exam detention.',
      action: 'Attend all upcoming lectures & practicals immediately, meet your Faculty Mentor this week, and submit medical/condonation proof if applicable.',
    });
  } else if (avgAttendance !== null && avgAttendance < 75) {
    alerts.push({
      level: 'warning',
      title: `Low Attendance Warning (${avgAttendance}%)`,
      detail: 'Your attendance is below the 75% institutional threshold.',
      action: 'Prioritize regular lecture and lab attendance to avoid ATKT/detention risk.',
    });
  }

  if (latestCgpa !== null && latestCgpa < 5.0) {
    alerts.push({
      level: 'critical',
      title: `Critically Low CGPA (${latestCgpa} / 10)`,
      detail: 'Your current cumulative grade point average requires urgent academic support.',
      action: 'Enroll in departmental remedial coaching, create a weekly revision schedule with your Mentor, and solve past question papers.',
    });
  } else if (latestCgpa !== null && latestCgpa < 6.0) {
    alerts.push({
      level: 'warning',
      title: `Low CGPA Alert (${latestCgpa} / 10)`,
      detail: 'Improving your CGPA above 6.5 will unlock stronger placement and higher-education eligibility.',
      action: 'Focus on high-credit core subjects and seek faculty office-hour guidance on weaker topics.',
    });
  }

  if (totalBacklogs > 0) {
    alerts.push({
      level: totalBacklogs >= 2 ? 'critical' : 'warning',
      title: `Active Backlogs / ATKT (${totalBacklogs})`,
      detail: 'Pending backlogs affect semester promotion and graduation readiness.',
      action: 'Attend remedial sessions and register for the upcoming ATKT clearance examination.',
    });
  }

  const lowSkills = skills.filter((sk: any) => sk.proficiency_pct < 65);
  for (const sk of lowSkills) {
    alerts.push({
      level: sk.proficiency_pct < 50 ? 'critical' : 'warning',
      title: `Skill Needs Improvement: ${sk.skill_name} (${sk.proficiency_pct}%)`,
      detail: `Rated by ${sk.updated_by_name || 'Faculty Mentor'} under ${sk.skill_group}.`,
      action: `Complete a guided mini-project, lab practice module, or verified certification in ${sk.skill_name} to reach ≥75%.`,
    });
  }

  const lowDims = dims.filter((d: any) => d.overall_score !== null && d.overall_score < 3.0);
  for (const d of lowDims) {
    alerts.push({
      level: d.overall_score < 2.0 ? 'critical' : 'warning',
      title: `Low Dimension Score: ${d.name} (${d.overall_score} / 5)`,
      detail: 'Evaluated below the Competent (3.0) benchmark.',
      action: `Discuss a 30-day improvement plan with your Mentor for ${d.short_name}.`,
    });
  }

  if (ccCompleted < ccRequired) {
    alerts.push({
      level: ccCompleted === 0 ? 'critical' : 'warning',
      title: `CC Component Shortfall: ${ccComponent} (${ccCompleted} / ${ccRequired} activities)`,
      detail: `You are enrolled in ${ccComponent} and need ${ccRequired - ccCompleted} more verified activity(ies) to meet Co-Curricular credit requirements.`,
      action: `Participate in upcoming ${ccComponent} events/camps/workshops and upload your certificate for Coordinator verification.`,
    });
  }

  const skillSuggestion = (sk: any) => {
    if (sk.proficiency_pct >= 80) return 'Strong mastery — consider mentoring peers or building a capstone project.';
    if (sk.proficiency_pct >= 65) return 'Good foundation — earn an industry certification or deploy a portfolio project.';
    return `Action needed: Practice weekly exercises and complete a guided assignment in ${sk.skill_name}.`;
  };

  return (
    <div className="space-y-6">
      {/* Read-Only Notice */}
      <div className="bg-[#0f2744] text-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#c9a227] font-semibold flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> Read-Only Student Evaluation View
          </p>
          <h2 className="text-lg font-bold mt-0.5">{st.full_name} ({st.student_code}) — Personal Development &amp; Skills</h2>
          <p className="text-xs text-slate-300 mt-1">
            All skill ratings, attendance, and personal development scores are evaluated and updated exclusively by your Mentors, Faculty, and HOD.
          </p>
        </div>
        <div className="text-right text-xs">
          <div>Average Attendance: <strong className={avgAttendance !== null && avgAttendance < 75 ? 'text-rose-300' : 'text-emerald-300'}>{avgAttendance !== null ? `${avgAttendance}%` : 'Not Recorded'}</strong></div>
          <div>Latest CGPA: <strong className={latestCgpa !== null && latestCgpa < 6 ? 'text-rose-300' : 'text-emerald-300'}>{latestCgpa ?? 'N/A'}</strong></div>
          <div>Holistic Index: <strong className="text-[#c9a227]">{profile.holistic_index ?? 'N/A'}%</strong></div>
        </div>
      </div>

      {/* Early Warning Alerts & Suggested Actions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#c9a227]" /> Academic, Attendance &amp; Skill Alerts ({alerts.length})
        </h3>
        {alerts.length === 0 ? (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Great job! Your attendance, CGPA, and evaluated skills are currently on track.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {alerts.map((al, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  al.level === 'critical'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>{al.title}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold ${
                    al.level === 'critical' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                  }`}>
                    {al.level === 'critical' ? 'Action Required' : 'Needs Attention'}
                  </span>
                </div>
                <p className="opacity-90">{al.detail}</p>
                <div className="pt-1 border-t border-black/10 flex items-start gap-1.5 font-medium">
                  <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span><strong>Suggested Action:</strong> {al.action}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mentor/HOD Evaluated Skills */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#c9a227]" /> Evaluated Skills &amp; Improvement Guidance
        </h3>
        {skills.length === 0 ? (
          <p className="text-xs text-slate-500">No skill ratings recorded by your Mentor/HOD yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2.5 px-3">Skill</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Score / Rating</th>
                  <th className="py-2.5 px-3">Evaluated By</th>
                  <th className="py-2.5 px-3">Suggested Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {skills.map((sk: any) => (
                  <tr key={sk.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#0f2744]">{sk.skill_name}</td>
                    <td className="py-2.5 px-3">{sk.skill_group}</td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full font-bold ${
                        sk.proficiency_pct < 50 ? 'bg-rose-100 text-rose-800' :
                        sk.proficiency_pct < 70 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {sk.proficiency_pct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {sk.updated_by_name ? `${sk.updated_by_name} (${sk.updated_by_role})` : 'Institutional Faculty'}
                      {sk.updated_at && <div className="text-[10px] text-slate-400">{new Date(sk.updated_at).toLocaleDateString()}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{skillSuggestion(sk)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Attendance & Dimension G Parameters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-[#c9a227]" /> Semester Attendance Record
          </h3>
          {attendance.length === 0 ? (
            <p className="text-xs text-slate-500">No semester attendance records uploaded yet.</p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 px-2">Sem / Year</th>
                  <th className="py-2 px-2 text-right">Overall %</th>
                  <th className="py-2 px-2 text-right">Theory / Lab</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((a: any) => (
                  <tr key={a.id}>
                    <td className="py-2 px-2 font-medium">Sem {a.semester} ({a.academic_year})</td>
                    <td className={`py-2 px-2 text-right font-bold ${
                      a.overall_pct < 65 ? 'text-rose-700' : a.overall_pct < 75 ? 'text-amber-700' : 'text-emerald-700'
                    }`}>
                      {a.overall_pct}%
                    </td>
                    <td className="py-2 px-2 text-right text-slate-500">
                      {a.theory_pct ?? '—'}% / {a.practical_pct ?? '—'}%
                    </td>
                    <td className="py-2 px-2">
                      {a.overall_pct < 65 ? (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">Critical Shortage</span>
                      ) : a.overall_pct < 75 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Below 75%</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Satisfactory</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#c9a227]" /> Dimension G: Personal Development Ratings (1–5)
          </h3>
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 px-2">Parameter</th>
                <th className="py-2 px-2 text-right">Entry</th>
                <th className="py-2 px-2 text-right">Periodic</th>
                <th className="py-2 px-2 text-right">Exit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(dimG?.parameters || []).map((p: any) => (
                <tr key={p.parameter_id}>
                  <td className="py-2 px-2 font-medium text-[#0f2744]">{p.parameter_name}</td>
                  <td className="py-2 px-2 text-right">{p.entry_score ?? '—'}</td>
                  <td className="py-2 px-2 text-right">{p.periodic_score ?? '—'}</td>
                  <td className="py-2 px-2 text-right font-semibold">{p.exit_score ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Faculty / Mentor Updates & Mentoring Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#c9a227]" /> Recent Mentor &amp; HOD Evaluations
          </h3>
          {assessmentLog.length === 0 ? (
            <p className="text-xs text-slate-500">No recent rubric evaluations recorded.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
              {assessmentLog.slice(0, 12).map((log: any) => (
                <div key={log.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#0f2744]">Dim {log.dimension_code}: {log.parameter_name} — {log.is_na ? 'N/A' : `${log.score}/5`}</div>
                    <div className="text-slate-500">Updated by <strong>{log.assessor_name}</strong> ({log.assessor_role}) • {log.stage}</div>
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0">{new Date(log.assessed_at).toLocaleDateString()}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-[#c9a227]" /> Mentoring &amp; Support Plan
          </h3>
          {interventions.length === 0 ? (
            <p className="text-xs text-slate-500">No active mentoring interventions.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {interventions.map((iv: any) => (
                <div key={iv.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-[#0f2744]">{iv.trigger_reason} ({iv.closure_status})</div>
                  <div className="text-slate-600 mt-0.5">Mentor: {iv.mentor_name || 'Assigned Mentor'} • {iv.support_provided}</div>
                  {iv.follow_up_date && <div className="text-slate-500 mt-0.5">Next Follow-up: {iv.follow_up_date}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
