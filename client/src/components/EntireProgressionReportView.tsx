import React, { useEffect, useState } from 'react';
import { FileCode2, Printer, Download, ShieldAlert, CheckCircle2, Sparkles, TrendingUp, BookOpen } from 'lucide-react';
import { apiFetch } from '../api';
import type { Student } from '../types';

interface Props {
  initialStudentId?: number | null;
  onBack?: () => void;
}

export const EntireProgressionReportView: React.FC<Props> = ({ initialStudentId = null, onBack }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState<string>(initialStudentId ? String(initialStudentId) : '');
  const [audience, setAudience] = useState<'student' | 'parent' | 'mentor' | 'administration'>('mentor');
  const [report, setReport] = useState<any>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<Student[]>('/api/students').then(sts => {
      setStudents(sts);
      if (!studentId && sts.length) {
        setStudentId(String(sts[0].id));
      }
    });
  }, []);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    apiFetch(`/api/students/${studentId}/progression-report?audience=${audience}`)
      .then(setReport)
      .finally(() => setLoading(false));
  }, [studentId, audience]);

  const downloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SIA_Progression_Report_${report.profile_and_entry?.roll_no?.replace('[FACT] ', '') || studentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          {onBack && (
            <button onClick={onBack} className="text-xs font-semibold text-[#0f2744] underline cursor-pointer">
              ← Back
            </button>
          )}
          <select
            value={studentId}
            onChange={e => setStudentId(e.target.value)}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white min-w-[260px]"
          >
            {students.map(s => (
              <option key={s.id} value={s.id}>
                {s.student_code} — {s.full_name} ({s.programme_code} • {s.current_year})
              </option>
            ))}
          </select>

          <select
            value={audience}
            onChange={e => setAudience(e.target.value as any)}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="mentor">Audience: Mentor / Faculty</option>
            <option value="student">Audience: Student</option>
            <option value="parent">Audience: Parent</option>
            <option value="administration">Audience: Administration</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowRawJson(!showRawJson)}
            className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" /> {showRawJson ? 'Structured View' : 'View Strict JSON'}
          </button>
          <button
            onClick={downloadJson}
            className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export JSON
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Running 16-step auditable progression analysis...
        </div>
      ) : !report ? null : showRawJson ? (
        <div className="bg-slate-900 text-slate-100 rounded-xl p-5 overflow-x-auto text-xs font-mono">
          <pre>{JSON.stringify(report, null, 2)}</pre>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Header & Profile */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs print-card">
            <div className="flex flex-wrap justify-between items-start gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#c9a227]">
                  {report.metadata.institution} • Entire Student Progression Report
                </p>
                <h2 className="text-2xl font-bold text-[#0f2744] mt-1">
                  {report.profile_and_entry.name.replace('[FACT] ', '')}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Roll No: <strong>{report.profile_and_entry.roll_no.replace('[FACT] ', '')}</strong> •{' '}
                  {report.profile_and_entry.program.replace('[FACT] ', '')} •{' '}
                  {report.profile_and_entry.level.replace('[FACT] ', '')}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Batch: {report.profile_and_entry.batch_admission_year.replace('[FACT] ', '')} •{' '}
                  Status: {report.profile_and_entry.current_status.replace('[FACT] ', '')} •{' '}
                  Entry Score: {report.profile_and_entry.entry_score.replace('[FACT] ', '')}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Holistic Development Index (HDI)</div>
                <div className="text-3xl font-bold text-[#0f2744]">
                  {report.step10_holistic_development_index.hdi_score}
                  <span className="text-sm font-normal text-slate-500"> / 100</span>
                </div>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#f5ecd2] text-[#0f2744]">
                  {report.step10_holistic_development_index.hdi_band} (Confidence: {report.step10_holistic_development_index.confidence})
                </span>
              </div>
            </div>

            {/* Step 0: Data Audit */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-semibold text-[#0f2744]">Step 0: Data Completeness</div>
                <div className="text-lg font-bold mt-1">{report.step0_data_audit.data_completeness_pct}%</div>
                <div className="text-slate-500 mt-0.5">
                  {report.step0_data_audit.data_gaps.length} missing data group(s) marked NOT_PROVIDED
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-semibold text-[#0f2744]">CGPA Audit (Recomputed vs Reported)</div>
                <div className="text-lg font-bold mt-1">
                  {report.step0_data_audit.cgpa_recomputed} vs {report.step0_data_audit.cgpa_reported}
                </div>
                <div className="text-slate-500 mt-0.5 truncate" title={report.step0_data_audit.cgpa_formula_and_inputs}>
                  {report.step0_data_audit.cgpa_formula_and_inputs}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50/50 border border-amber-200">
                <div className="font-semibold text-[#0f2744] flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#c9a227]" /> Support Need Band (Step 14)
                </div>
                <div className="text-lg font-bold mt-1">
                  {report.step14_risk_and_support_needs.support_band} ({report.step14_risk_and_support_needs.support_need_score}/100)
                </div>
                <div className="text-slate-600 mt-0.5">
                  {report.step14_risk_and_support_needs.flagged_needs_with_support.length} support item(s) identified
                </div>
              </div>
            </div>
          </div>

          {/* Step 1 Academic Core + Step 10 HDI Components */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card text-xs space-y-3">
              <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#c9a227]" /> Step 1: Academic Core &amp; Trajectory
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded bg-slate-50">Trend: <strong>{report.step1_academic_core.trend_classification}</strong> (slope: {report.step1_academic_core.trend_slope})</div>
                <div className="p-2.5 rounded bg-slate-50">Consistency: <strong>{report.step1_academic_core.consistency_band}</strong> (σ: {report.step1_academic_core.sgpa_stddev})</div>
                <div className="p-2.5 rounded bg-slate-50">Credits: <strong>{report.step1_academic_core.credits_earned} / {report.step1_academic_core.credits_registered}</strong> (Ratio: {report.step1_academic_core.credit_completion_ratio})</div>
                <div className="p-2.5 rounded bg-slate-50">Backlogs: <strong>{report.step1_academic_core.backlog_count}</strong> (Cleared: {report.step1_academic_core.backlogs_cleared})</div>
              </div>
              {report.step1_academic_core.delta_sgpa.length > 0 && (
                <div className="space-y-1 pt-1">
                  {report.step1_academic_core.delta_sgpa.map((d: any, i: number) => (
                    <div key={i} className="text-slate-600">{d.statement}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card text-xs space-y-3">
              <h3 className="text-sm font-bold text-[#0f2744]">Step 10: Holistic Development Index Breakdown</h3>
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5">Component</th>
                    <th className="py-1.5 text-right">Weight</th>
                    <th className="py-1.5 text-right">Score (0-100)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.step10_holistic_development_index.components.map((c: any) => (
                    <tr key={c.name}>
                      <td className="py-1.5 font-medium text-[#0f2744]">{c.name}</td>
                      <td className="py-1.5 text-right">{c.weight}%</td>
                      <td className="py-1.5 text-right font-semibold">{c.score ?? 'NOT_PROVIDED'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Step 2 Subject Analysis */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card text-xs">
            <h3 className="text-sm font-bold text-[#0f2744] mb-3 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#c9a227]" /> Step 2: Subject-Wise Performance Analysis
            </h3>
            {report.step2_subject_analysis.subjects.length === 0 ? (
              <p className="text-slate-500">NOT_PROVIDED — No subject-level marks recorded for this student yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 px-2">Sem</th>
                      <th className="py-2 px-2">Subject</th>
                      <th className="py-2 px-2 text-right">Marks %</th>
                      <th className="py-2 px-2 text-right">Int vs Ext Gap</th>
                      <th className="py-2 px-2 text-right">Rel Pos %</th>
                      <th className="py-2 px-2">Diagnosis</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.step2_subject_analysis.subjects.map((s: any, idx: number) => (
                      <tr key={idx}>
                        <td className="py-2 px-2">{s.semester}</td>
                        <td className="py-2 px-2 font-medium text-[#0f2744]">{s.subject_code} — {s.subject_name}</td>
                        <td className="py-2 px-2 text-right font-semibold">{s.marks_pct ?? 'NOT_PROVIDED'}% ({s.grade})</td>
                        <td className="py-2 px-2 text-right">{s.internal_vs_external_gap ?? '—'}</td>
                        <td className="py-2 px-2 text-right">{s.class_relative_position_pct}</td>
                        <td className="py-2 px-2 text-slate-600">{s.diagnosis}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Steps 4-9 Indices + Step 15 Outlook + Step 16 Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card space-y-2">
              <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Verified Strengths &amp; Outlook (Steps 15–16)
              </h3>
              <ul className="space-y-1.5 list-disc list-inside text-slate-700">
                {report.step16_recommendations.strengths.map((st: string, i: number) => <li key={i}>{st}</li>)}
              </ul>
              <div className="pt-2 border-t border-slate-100">
                <div className="font-semibold text-[#0f2744]">Projected CGPA Range:</div>
                {typeof report.step15_graduation_and_future_outlook.projected_cgpa_range === 'object' ? (
                  <p className="text-slate-600 mt-0.5">
                    Likely: <strong>{report.step15_graduation_and_future_outlook.projected_cgpa_range.likely}</strong>{' '}
                    (Range: {report.step15_graduation_and_future_outlook.projected_cgpa_range.worst_case} – {report.step15_graduation_and_future_outlook.projected_cgpa_range.best_case}).{' '}
                    {report.step15_graduation_and_future_outlook.projected_cgpa_range.formula}
                  </p>
                ) : (
                  <p className="text-slate-600 mt-0.5">{report.step15_graduation_and_future_outlook.projected_cgpa_range}</p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card space-y-2">
              <h3 className="text-sm font-bold text-[#0f2744] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#c9a227]" /> Actionable SMART Recommendations
              </h3>
              <div className="space-y-2">
                {report.step16_recommendations.smart_recommendations.map((rec: any, i: number) => (
                  <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-semibold text-[#0f2744]">[{rec.horizon}] {rec.action}</div>
                    <div className="text-slate-600 mt-0.5">{rec.reason} → <em>{rec.expected_benefit}</em> ({rec.owner})</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
