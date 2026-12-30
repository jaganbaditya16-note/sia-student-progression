import React, { useEffect, useState } from 'react';
import { Plus, Award, FlaskConical, Briefcase } from 'lucide-react';
import { apiFetch } from '../api';
import type { FrameworkMeta, Student, User } from '../types';
import { EightDimensionView } from './EightDimensionView';

interface Props {
  mode: 'cocurricular' | 'research' | 'career-readiness' | 'graduate-outcomes' | 'technical-skills' | 'soft-skills' | 'personal-development' | 'student-satisfaction';
  meta: FrameworkMeta;
  user: User;
}

export const DimensionModulesView: React.FC<Props> = ({ mode, meta, user }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [ccStatus, setCcStatus] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  // Co-curricular form
  const [ccForm, setCcForm] = useState({
    student_id: '',
    activity_name: '',
    category: 'Technical Events',
    activity_date: '2026-09-15',
    academic_year: '2026-27',
    organising_department: 'Information Technology',
    participation_level: '2',
    role_of_student: '',
    achievement: '',
    faculty_coordinator: '',
  });

  // Research form
  const [resForm, setResForm] = useState({
    student_id: '',
    title: '',
    project_type: 'Major Project',
    academic_year: '2026-27',
    stage: 'TY',
    domain: '',
    guide_name: '',
    rubric_score: '4',
    innovation_score: '4',
    status: 'Completed',
    publication_details: '',
  });

  // Career / Outcomes form
  const [carForm, setCarForm] = useState({
    student_id: '',
    academic_year: '2026-27',
    stage: 'TY',
    career_pathway: 'Employment',
    internship_company: '',
    internship_duration: '',
    certifications: '',
    competitive_exam_prep: '',
    higher_ed_applied: '',
    outcome_category: 'Employment',
    organization_or_institution: '',
    package_or_details: '',
  });

  const loadModuleData = async () => {
    const sts = await apiFetch<Student[]>('/api/students');
    setStudents(sts);
    const defaultSid = sts.length ? String(sts[0].id) : '';
    setCcForm(f => ({ ...f, student_id: f.student_id || defaultSid }));
    setResForm(f => ({ ...f, student_id: f.student_id || defaultSid }));
    setCarForm(f => ({ ...f, student_id: f.student_id || defaultSid }));

    if (mode === 'cocurricular') {
      const [ccRows, statusRows] = await Promise.all([
        apiFetch('/api/cocurricular'),
        apiFetch<any[]>('/api/cocurricular/cc-status').catch(() => []),
      ]);
      setRows(ccRows);
      setCcStatus(statusRows);
    } else if (mode === 'research') {
      setRows(await apiFetch('/api/research'));
    } else if (mode === 'career-readiness' || mode === 'graduate-outcomes') {
      setRows(await apiFetch('/api/career'));
    }
  };

  useEffect(() => {
    setMsg('');
    loadModuleData();
  }, [mode]);

  if (mode === 'technical-skills') return <EightDimensionView meta={meta} user={user} initialDimension="B" />;
  if (mode === 'soft-skills') return <EightDimensionView meta={meta} user={user} initialDimension="C" />;
  if (mode === 'personal-development') return <EightDimensionView meta={meta} user={user} initialDimension="G" />;
  if (mode === 'student-satisfaction') return <EightDimensionView meta={meta} user={user} initialDimension="H" />;

  if (mode === 'cocurricular') {
    const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      await apiFetch('/api/cocurricular', { method: 'POST', body: JSON.stringify(ccForm) });
      setMsg('Co-curricular activity recorded.');
      setCcForm({ ...ccForm, activity_name: '', role_of_student: '', achievement: '' });
      loadModuleData();
    };
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-bold text-[#0f2744] mb-1 flex items-center gap-2">
            <Award className="w-4 h-4 text-[#c9a227]" /> Log Co-curricular &amp; Experiential Learning (Dimension D)
          </h3>
          <p className="text-xs text-slate-500 mb-4">Tracks transition from Level 1 (Attendee) to Level 9 (Organiser) across clubs, hackathons, Nova-Tech, cultural, sports &amp; extension activities.</p>
          {msg && <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select value={ccForm.student_id} onChange={e => setCcForm({ ...ccForm, student_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
            </select>
            <input type="text" placeholder="Activity Name (e.g., Nova-Tech)" value={ccForm.activity_name} onChange={e => setCcForm({ ...ccForm, activity_name: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
            <select value={ccForm.category} onChange={e => setCcForm({ ...ccForm, category: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {['Technical Events', 'Workshops', 'Seminars', 'Guest Lectures', 'Hackathons', 'Departmental Clubs', 'Cultural Activities', 'Sports', 'Community Engagement', 'Competitions', 'Extension Activities', 'Student Council', 'Industrial Visits'].map(c => <option key={c}>{c}</option>)}
            </select>
            <select value={ccForm.participation_level} onChange={e => setCcForm({ ...ccForm, participation_level: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {meta.participation_levels.map(l => <option key={l.level} value={l.level}>Level {l.level}: {l.label}</option>)}
            </select>
            <input type="date" value={ccForm.activity_date} onChange={e => setCcForm({ ...ccForm, activity_date: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
            <input type="text" placeholder="Academic Year (e.g. 2026-27)" value={ccForm.academic_year} onChange={e => setCcForm({ ...ccForm, academic_year: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
            <input type="text" placeholder="Role of Student" value={ccForm.role_of_student} onChange={e => setCcForm({ ...ccForm, role_of_student: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Achievement / Award" value={ccForm.achievement} onChange={e => setCcForm({ ...ccForm, achievement: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" /> Add Activity
            </button>
          </form>
        </div>

        {/* CC Component Enrollment & At-Risk Students */}
        {ccStatus.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#0f2744]">
                  CC Component Participation &amp; At-Risk Students ({ccStatus.filter(c => c.at_risk).length} At Risk)
                </h4>
                <p className="text-xs text-slate-500">
                  Coordinators only see and manage students enrolled in their own CC unit. Students below required activities are flagged as At Risk.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Programme</th>
                    <th className="py-2 px-3">CC Unit</th>
                    <th className="py-2 px-3 text-right">Completed / Required</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ccStatus.map(cs => (
                    <tr key={cs.student_id}>
                      <td className="py-2 px-3 font-medium text-[#0f2744]">{cs.student_code} • {cs.full_name}</td>
                      <td className="py-2 px-3">{cs.programme_code} ({cs.current_year})</td>
                      <td className="py-2 px-3 font-semibold">{cs.cc_component}</td>
                      <td className="py-2 px-3 text-right font-bold">{cs.completed_activities} / {cs.required_activities}</td>
                      <td className="py-2 px-3">
                        {cs.at_risk ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                            At Risk ({cs.shortfall} short)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">On Track</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Activity</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Year / Date</th>
                <th className="py-2.5 px-3">Participation Level</th>
                <th className="py-2.5 px-3">Achievement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(r => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-medium text-[#0f2744]">{r.student_code} • {r.full_name}</td>
                  <td className="py-2.5 px-3 font-semibold">{r.activity_name}</td>
                  <td className="py-2.5 px-3">{r.category}</td>
                  <td className="py-2.5 px-3">{r.academic_year} ({r.activity_date})</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-[#0f2744]/10 text-[#0f2744] font-medium">
                      L{r.participation_level}: {r.participation_label}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">{r.achievement || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'research') {
    const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      await apiFetch('/api/research', { method: 'POST', body: JSON.stringify(resForm) });
      setMsg('Research / Project record saved.');
      setResForm({ ...resForm, title: '', publication_details: '' });
      loadModuleData();
    };
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-bold text-[#0f2744] mb-1 flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[#c9a227]" /> Research, Innovation &amp; Project Development (Dimension E)
          </h3>
          <p className="text-xs text-slate-500 mb-4">Record mini-projects, major projects, research papers, publications, prototypes, and patent/IP achievements.</p>
          {msg && <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select value={resForm.student_id} onChange={e => setResForm({ ...resForm, student_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
            </select>
            <input type="text" placeholder="Project / Research Title" value={resForm.title} onChange={e => setResForm({ ...resForm, title: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
            <select value={resForm.project_type} onChange={e => setResForm({ ...resForm, project_type: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {['Mini-Project', 'Major Project', 'Research Paper', 'Publication', 'Prototype', 'Hackathon', 'Patent/IP', 'Exhibition'].map(t => <option key={t}>{t}</option>)}
            </select>
            <select value={resForm.stage} onChange={e => setResForm({ ...resForm, stage: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {['FY', 'SY', 'TY', 'PG'].map(s => <option key={s}>{s}</option>)}
            </select>
            <input type="text" placeholder="Guide Name" value={resForm.guide_name} onChange={e => setResForm({ ...resForm, guide_name: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="number" step="0.1" min="1" max="5" placeholder="Rubric Score (1-5)" value={resForm.rubric_score} onChange={e => setResForm({ ...resForm, rubric_score: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Publication / Exhibition Details" value={resForm.publication_details} onChange={e => setResForm({ ...resForm, publication_details: e.target.value })} className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" /> Save Project / Research
            </button>
          </form>
        </div>

        {/* CC Component Enrollment & At-Risk Students */}
        {ccStatus.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#0f2744]">
                  CC Component Participation &amp; At-Risk Students ({ccStatus.filter(c => c.at_risk).length} At Risk)
                </h4>
                <p className="text-xs text-slate-500">
                  Coordinators only see and manage students enrolled in their own CC unit. Students below required activities are flagged as At Risk.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Programme</th>
                    <th className="py-2 px-3">CC Unit</th>
                    <th className="py-2 px-3 text-right">Completed / Required</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ccStatus.map(cs => (
                    <tr key={cs.student_id}>
                      <td className="py-2 px-3 font-medium text-[#0f2744]">{cs.student_code} • {cs.full_name}</td>
                      <td className="py-2 px-3">{cs.programme_code} ({cs.current_year})</td>
                      <td className="py-2 px-3 font-semibold">{cs.cc_component}</td>
                      <td className="py-2 px-3 text-right font-bold">{cs.completed_activities} / {cs.required_activities}</td>
                      <td className="py-2 px-3">
                        {cs.at_risk ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                            At Risk ({cs.shortfall} short)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">On Track</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Stage</th>
                <th className="py-2.5 px-3">Rubric</th>
                <th className="py-2.5 px-3">Status &amp; Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(r => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-medium text-[#0f2744]">{r.student_code} • {r.full_name}</td>
                  <td className="py-2.5 px-3 font-semibold">{r.title}</td>
                  <td className="py-2.5 px-3">{r.project_type}</td>
                  <td className="py-2.5 px-3">{r.stage} ({r.academic_year})</td>
                  <td className="py-2.5 px-3 font-semibold">{r.rubric_score ?? '—'}/5</td>
                  <td className="py-2.5 px-3">{r.status} {r.publication_details ? `• ${r.publication_details}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Career Readiness & Graduate Outcomes (Dimension F)
  const handleSaveCareer = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/career', { method: 'POST', body: JSON.stringify(carForm) });
    setMsg('Career readiness / graduate outcome saved.');
    loadModuleData();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-base font-bold text-[#0f2744] mb-1 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#c9a227]" /> Career Readiness &amp; Graduate Outcomes (Dimension F)
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Students pursuing <strong>Higher Education</strong> or preparing for <strong>Competitive Examinations</strong> are captured separately and never misclassified as unemployed.
        </p>
        {msg && <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
        <form onSubmit={handleSaveCareer} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select value={carForm.student_id} onChange={e => setCarForm({ ...carForm, student_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
          </select>
          <select value={carForm.outcome_category} onChange={e => setCarForm({ ...carForm, outcome_category: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {['Employment', 'Higher Education', 'Competitive Examination', 'Entrepreneurship', 'Self-Employment', 'Freelancing', 'Professional Certification', 'Other', 'In Progress'].map(o => <option key={o}>{o}</option>)}
          </select>
          <select value={carForm.stage} onChange={e => setCarForm({ ...carForm, stage: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {['FY', 'SY', 'TY', 'PG', 'Post-Graduation'].map(s => <option key={s}>{s}</option>)}
          </select>
          <input type="text" placeholder="Organisation / University" value={carForm.organization_or_institution} onChange={e => setCarForm({ ...carForm, organization_or_institution: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="text" placeholder="Higher Ed Applied (e.g. M.Sc. IT, MBA)" value={carForm.higher_ed_applied} onChange={e => setCarForm({ ...carForm, higher_ed_applied: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="text" placeholder="Competitive Exam Prep (e.g. GATE, MPSC, CA)" value={carForm.competitive_exam_prep} onChange={e => setCarForm({ ...carForm, competitive_exam_prep: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="text" placeholder="Internship Company" value={carForm.internship_company} onChange={e => setCarForm({ ...carForm, internship_company: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="text" placeholder="Certifications / Package / Details" value={carForm.package_or_details} onChange={e => setCarForm({ ...carForm, package_or_details: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Record Outcome
          </button>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <th className="py-2.5 px-3">Student</th>
              <th className="py-2.5 px-3">Stage</th>
              <th className="py-2.5 px-3">Outcome Category</th>
              <th className="py-2.5 px-3">Organisation / Institution</th>
              <th className="py-2.5 px-3">Higher Ed / Competitive Exam</th>
              <th className="py-2.5 px-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(r => (
              <tr key={r.id}>
                <td className="py-2.5 px-3 font-medium text-[#0f2744]">{r.student_code} • {r.full_name}</td>
                <td className="py-2.5 px-3">{r.stage} ({r.academic_year})</td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">{r.outcome_category}</span>
                </td>
                <td className="py-2.5 px-3">{r.organization_or_institution || r.internship_company || '—'}</td>
                <td className="py-2.5 px-3">{r.higher_ed_applied || r.competitive_exam_prep || '—'}</td>
                <td className="py-2.5 px-3">{r.package_or_details || r.certifications || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
