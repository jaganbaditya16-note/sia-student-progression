import React, { useEffect, useState } from 'react';
import { Printer, Download, EyeOff, Eye, GraduationCap, Briefcase, Award, Code2, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';
import type { Student } from '../types';

interface Props {
  initialStudentId?: number | null;
  lockedStudent?: boolean;
  onBack?: () => void;
}

export const StudentCvView: React.FC<Props> = ({ initialStudentId = null, lockedStudent = false, onBack }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState<string>(initialStudentId ? String(initialStudentId) : '');
  const [cv, setCv] = useState<any>(null);
  const [template, setTemplate] = useState<'academic' | 'minimal'>('academic');
  const [hideContact, setHideContact] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lockedStudent && initialStudentId) {
      setStudentId(String(initialStudentId));
      return;
    }
    apiFetch<Student[]>('/api/students').then(sts => {
      setStudents(sts);
      if (!studentId && sts.length) setStudentId(String(sts[0].id));
    });
  }, [initialStudentId, lockedStudent]);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    apiFetch(`/api/students/${studentId}/cv`).then(setCv).finally(() => setLoading(false));
  }, [studentId]);

  const downloadHtmlCv = () => {
    const el = document.getElementById('sia-cv-sheet');
    if (!el || !cv) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${cv.header.full_name} - CV</title>
<style>body{font-family:Inter,Arial,sans-serif;max-width:850px;margin:24px auto;padding:24px;color:#0f172a;line-height:1.5;}
h1{margin:0;color:#0f2744;}h2{font-size:13px;text-transform:uppercase;letter-spacing:1px;border-bottom:2px solid #0f2744;padding-bottom:4px;margin-top:20px;color:#0f2744;}
.meta{color:#475569;font-size:13px;}.badge{display:inline-block;background:#f1f5f9;padding:3px 8px;border-radius:4px;font-size:12px;margin:2px 4px 2px 0;}</style>
</head><body>${el.innerHTML}</body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cv.header.student_code}_${cv.header.full_name.replace(/\s+/g, '_')}_CV.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          {onBack && (
            <button onClick={onBack} className="text-xs font-semibold text-[#0f2744] underline cursor-pointer">
              ← Back
            </button>
          )}
          {!lockedStudent && (
            <select
              value={studentId}
              onChange={e => setStudentId(e.target.value)}
              className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white min-w-[250px]"
            >
              {students.map(s => (
                <option key={s.id} value={s.id}>
                  {s.student_code} — {s.full_name} ({s.programme_code})
                </option>
              ))}
            </select>
          )}
          <select
            value={template}
            onChange={e => setTemplate(e.target.value as any)}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="academic">Template: Academic Navy &amp; Gold</option>
            <option value="minimal">Template: Modern ATS Minimal</option>
          </select>
          <button
            onClick={() => setHideContact(!hideContact)}
            className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {hideContact ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {hideContact ? 'Show Contact' : 'Hide Contact'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={downloadHtmlCv}
            className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download HTML CV
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Composing verified institutional CV...
        </div>
      ) : !cv ? null : (
        <div
          id="sia-cv-sheet"
          className="bg-white rounded-xl border border-slate-200 shadow-sm max-w-4xl mx-auto overflow-hidden print-card"
        >
          {/* CV Header */}
          <div className={template === 'academic' ? 'bg-[#0f2744] text-white p-7' : 'border-b-2 border-slate-900 p-7'}>
            <div className="flex flex-wrap justify-between items-start gap-4">
              <div>
                <h1 className={`text-2xl font-bold ${template === 'academic' ? 'text-white' : 'text-slate-900'}`}>
                  {cv.header.full_name}
                </h1>
                <p className={`text-sm font-medium mt-1 ${template === 'academic' ? 'text-[#c9a227]' : 'text-slate-700'}`}>
                  {cv.header.programme_name} ({cv.header.programme_code}) • {cv.header.department_name}
                </p>
                <p className={`text-xs mt-1 ${template === 'academic' ? 'text-slate-300' : 'text-slate-500'}`}>
                  {cv.institution.name} • {cv.institution.affiliation}
                </p>
              </div>
              <div className={`text-xs text-right ${template === 'academic' ? 'text-slate-200' : 'text-slate-600'}`}>
                <div><strong>PRN / Roll No:</strong> {cv.header.student_code}</div>
                {!hideContact && cv.header.email && <div>{cv.header.email}</div>}
                {!hideContact && cv.header.phone && <div>{cv.header.phone}</div>}
                {cv.summary.latest_cgpa !== null && (
                  <div className="mt-1 font-semibold">CGPA: {cv.summary.latest_cgpa} / 10</div>
                )}
              </div>
            </div>
          </div>

          <div className="p-7 space-y-6 text-sm text-slate-800">
            {/* Academic Profile Summary */}
            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#c9a227]" /> Academic &amp; Career Profile
              </h2>
              <p className="text-xs leading-relaxed text-slate-700">
                {cv.header.current_year} student in {cv.header.programme_name} (Cohort {cv.summary.admission_cohort}) at{' '}
                {cv.institution.name}
                {cv.summary.latest_cgpa !== null ? ` with a cumulative CGPA of ${cv.summary.latest_cgpa}/10` : ''}
                {cv.summary.holistic_index !== null ? ` and an institutional Holistic Development Index of ${cv.summary.holistic_index}%` : ''}.
                {cv.summary.target_role ? ` Focused on ${cv.summary.target_role}.` : ''}
              </p>
            </section>

            {/* Education */}
            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#c9a227]" /> Education
              </h2>
              <div className="space-y-2.5">
                {cv.education.map((ed: any, idx: number) => (
                  <div key={idx} className="flex flex-wrap justify-between items-start gap-2 text-xs">
                    <div>
                      <div className="font-bold text-[#0f2744]">{ed.title}</div>
                      <div className="text-slate-500">{ed.institution}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">{ed.score}</div>
                      <div className="text-slate-500">{ed.period}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Technical & Domain Skills */}
            {cv.skills.length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5 flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-[#c9a227]" /> Verified Technical &amp; Professional Skills
                </h2>
                <div className="flex flex-wrap gap-2">
                  {cv.skills.map((s: any, idx: number) => (
                    <span key={idx} className="text-xs px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800">
                      <strong>{s.skill_name}</strong> ({s.skill_group}) • {s.proficiency_pct}%{' '}
                      <span className="text-[10px] text-slate-500">[{s.evidence_type}]</span>
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Projects & Research */}
            {cv.projects.length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#c9a227]" /> Academic Projects &amp; Research
                </h2>
                <div className="space-y-2.5 text-xs">
                  {cv.projects.map((p: any, idx: number) => (
                    <div key={idx}>
                      <div className="flex justify-between font-bold text-[#0f2744]">
                        <span>{p.title} ({p.project_type})</span>
                        <span className="text-slate-500 font-normal">{p.stage} • {p.academic_year}</span>
                      </div>
                      <div className="text-slate-600">
                        {p.domain ? `Domain: ${p.domain} • ` : ''}Status: {p.status}
                        {p.publication_details ? ` • ${p.publication_details}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Internships & Certifications */}
            {cv.internships_and_certifications.length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5">
                  Internships, Certifications &amp; Career Pathways
                </h2>
                <div className="space-y-2 text-xs">
                  {cv.internships_and_certifications.map((c: any, idx: number) => (
                    <div key={idx}>
                      {c.internship_company && (
                        <div><strong>Internship:</strong> {c.internship_company} ({c.internship_duration || 'Completed'})</div>
                      )}
                      {c.certifications && (
                        <div><strong>Certifications:</strong> {c.certifications}</div>
                      )}
                      {c.outcome_category && c.outcome_category !== 'In Progress' && (
                        <div><strong>Outcome ({c.outcome_category}):</strong> {c.organization_or_institution || c.academic_year}</div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Leadership & Co-curricular */}
            {cv.leadership_and_cocurricular.length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#c9a227]" /> Leadership, Co-curricular &amp; Achievements
                </h2>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                  {cv.leadership_and_cocurricular.map((a: any, idx: number) => (
                    <li key={idx}>
                      <strong>{a.activity_name}</strong> ({a.academic_year}) — {a.participation_label}
                      {a.role_of_student ? ` (${a.role_of_student})` : ''}
                      {a.achievement ? ` • ${a.achievement}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Interpersonal Strengths */}
            {cv.interpersonal_competencies.length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0f2744] border-b border-slate-200 pb-1.5 mb-2.5">
                  Assessed Interpersonal &amp; Professional Competencies
                </h2>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {cv.interpersonal_competencies.map((c: string) => (
                    <span key={c} className="px-2.5 py-0.5 rounded-full bg-[#f5ecd2] text-[#0f2744] font-medium">
                      {c}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
