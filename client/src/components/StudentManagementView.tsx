import React, { useEffect, useState } from 'react';
import {
  Search, Plus, Eye, Edit2, Printer, ArrowLeft, CheckCircle2, Clock, Award, FileText, X,
} from 'lucide-react';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, Tooltip, Legend,
} from 'recharts';
import { apiFetch, getDownloadUrl } from '../api';
import type { FrameworkMeta, Student } from '../types';
import { EntireProgressionReportView } from './EntireProgressionReportView';
import { StudentCvView } from './StudentCvView';

interface Props {
  meta: FrameworkMeta;
}

export const StudentManagementView: React.FC<Props> = ({ meta }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState('');
  const [progFilter, setProgFilter] = useState('');
  const [cohortFilter, setCohortFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [reportStudentId, setReportStudentId] = useState<number | null>(null);
  const [cvStudentId, setCvStudentId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    student_code: '',
    full_name: '',
    email: '',
    phone: '',
    gender: 'Female',
    admission_cohort: '2026-27',
    programme_id: String(meta.programmes[0]?.id || ''),
    current_year: 'FY',
    current_semester: '1',
    status: 'Active',
    hsc_percentage: '',
  });

  const loadStudents = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (progFilter) qs.set('programme_id', progFilter);
      if (cohortFilter) qs.set('admission_cohort', cohortFilter);
      const data = await apiFetch<Student[]>(`/api/students?${qs.toString()}`);
      setStudents(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [progFilter, cohortFilter]);

  const openProfile = async (studentId: number) => {
    const profile = await apiFetch(`/api/students/${studentId}/profile`);
    setSelectedProfile(profile);
  };

  const openNewModal = () => {
    setEditingStudent(null);
    setFormError('');
    setForm({
      student_code: '',
      full_name: '',
      email: '',
      phone: '',
      gender: 'Female',
      admission_cohort: '2026-27',
      programme_id: String(meta.programmes[0]?.id || ''),
      current_year: 'FY',
      current_semester: '1',
      status: 'Active',
      hsc_percentage: '',
    });
    setShowModal(true);
  };

  const openEditModal = (st: Student) => {
    setEditingStudent(st);
    setFormError('');
    setForm({
      student_code: st.student_code,
      full_name: st.full_name,
      email: st.email || '',
      phone: st.phone || '',
      gender: st.gender || 'Female',
      admission_cohort: st.admission_cohort,
      programme_id: String(st.programme_id),
      current_year: st.current_year,
      current_semester: String(st.current_semester),
      status: st.status,
      hsc_percentage: st.hsc_percentage !== null && st.hsc_percentage !== undefined ? String(st.hsc_percentage) : '',
    });
    setShowModal(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    try {
      if (editingStudent) {
        await apiFetch(`/api/students/${editingStudent.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiFetch('/api/students', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setShowModal(false);
      await loadStudents();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save student');
    }
  };

  if (reportStudentId) {
    return (
      <EntireProgressionReportView
        initialStudentId={reportStudentId}
        onBack={() => setReportStudentId(null)}
      />
    );
  }

  if (cvStudentId) {
    return (
      <StudentCvView
        initialStudentId={cvStudentId}
        onBack={() => setCvStudentId(null)}
      />
    );
  }

  // Individual Student Holistic Progression Profile View
  if (selectedProfile) {
    const st = selectedProfile.student;
    const dims = selectedProfile.dimensions || [];
    const radarData = dims.map((d: any) => ({
      dim: `${d.code}: ${d.short_name}`,
      Entry: d.entry_score ?? 0,
      Exit: d.exit_score ?? 0,
    }));

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between no-print">
          <button
            onClick={() => setSelectedProfile(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#0f2744] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Student Directory
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0f2744] text-white text-sm font-medium hover:bg-[#1a3a5f] cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF Progression Report
          </button>
        </div>

        {/* Print Header */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs print-card">
          <div className="border-b border-slate-200 pb-4 mb-4 flex flex-wrap justify-between items-start gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#c9a227]">
                The S.I.A. College of Higher Education (Autonomous) • Individual Holistic Progression Profile
              </p>
              <h2 className="text-2xl font-bold text-[#0f2744] mt-1">{st.full_name}</h2>
              <p className="text-sm text-slate-600">
                PRN / Student ID: <span className="font-semibold text-[#0f2744]">{st.student_code}</span> • {st.programme_name} ({st.programme_code}) • {st.department_name}
              </p>
            </div>
            <div className="text-right">
              <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                st.status === 'Graduated' ? 'bg-emerald-100 text-emerald-800' :
                st.status === 'Active' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'
              }`}>
                {st.status} ({st.current_year} • Sem {st.current_semester})
              </span>
              <div className="text-xs text-slate-500 mt-2">
                Admission Cohort: <strong>{st.admission_cohort}</strong> • HSC: <strong>{st.hsc_percentage ?? 'N/A'}%</strong>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Weighted Holistic Index: <strong className="text-[#0f2744]">{selectedProfile.holistic_index ?? 'N/A'}%</strong> (Weight coverage: {selectedProfile.valid_weight_coverage}%)
              </div>
            </div>
          </div>

          {/* Visual Admission-to-Graduation Timeline */}
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Visual Progression Timeline (Admission to Graduation)
          </h4>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <div>
                <div className="font-semibold text-[#0f2744]">Admission ({st.admission_cohort})</div>
                <div className="text-slate-500">HSC: {st.hsc_percentage ?? 'N/A'}%</div>
              </div>
            </div>
            {(selectedProfile.academic_progression || []).map((ap: any) => (
              <div key={ap.id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                {ap.result_status === 'Pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600" />
                )}
                <div>
                  <div className="font-semibold text-[#0f2744]">{ap.year_of_study} Sem {ap.semester} ({ap.academic_year})</div>
                  <div className="text-slate-500">
                    SGPA: {ap.sgpa ?? 'N/A'} • {ap.result_status} {ap.backlog_count > 0 ? `(${ap.backlog_count} ATKT)` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 8-Dimension Entry vs Exit Radar & Table */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card">
            <h3 className="text-base font-semibold text-[#0f2744] mb-2">Entry vs. Exit Holistic Radar</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="dim" tick={{ fontSize: 10 }} />
                  <PolarRadiusAxis domain={[0, 5]} tick={{ fontSize: 9 }} />
                  <Radar name="Entry" dataKey="Entry" stroke="#64748b" fill="#64748b" fillOpacity={0.25} />
                  <Radar name="Exit" dataKey="Exit" stroke="#0f2744" fill="#0f2744" fillOpacity={0.35} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card">
            <h3 className="text-base font-semibold text-[#0f2744] mb-3">Eight-Dimension Assessment Summary</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                    <th className="py-2 px-2">Dimension</th>
                    <th className="py-2 px-2 text-right">Entry</th>
                    <th className="py-2 px-2 text-right">Periodic</th>
                    <th className="py-2 px-2 text-right">Exit</th>
                    <th className="py-2 px-2 text-right">Δ</th>
                    <th className="py-2 px-2 text-right">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dims.map((d: any) => (
                    <tr key={d.code}>
                      <td className="py-2 px-2 font-medium text-[#0f2744]">{d.code}. {d.short_name}</td>
                      <td className="py-2 px-2 text-right">{d.entry_score ?? 'N/A'}</td>
                      <td className="py-2 px-2 text-right">{d.periodic_score ?? 'N/A'}</td>
                      <td className="py-2 px-2 text-right">{d.exit_score ?? 'N/A'}</td>
                      <td className="py-2 px-2 text-right font-semibold">
                        {d.improvement !== null ? (d.improvement >= 0 ? `+${d.improvement}` : d.improvement) : 'N/A'}
                      </td>
                      <td className="py-2 px-2 text-right">{d.coverage_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Co-curricular, Research, Career, Evidence & Mentoring */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card">
            <h3 className="text-sm font-semibold text-[#0f2744] mb-3 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#c9a227]" /> Co-curricular &amp; Research Achievements
            </h3>
            <div className="space-y-2 text-xs">
              {(selectedProfile.cocurricular_activities || []).map((a: any) => (
                <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="font-semibold text-[#0f2744]">{a.activity_name} ({a.academic_year})</div>
                  <div className="text-slate-600">Level {a.participation_level}: {a.participation_label} • {a.achievement || a.category}</div>
                </div>
              ))}
              {(selectedProfile.research_projects || []).map((r: any) => (
                <div key={r.id} className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-100">
                  <div className="font-semibold text-[#0f2744]">{r.title} ({r.project_type})</div>
                  <div className="text-slate-600">Stage: {r.stage} • Status: {r.status} • Rubric: {r.rubric_score ?? 'N/A'}/5</div>
                </div>
              ))}
              {!selectedProfile.cocurricular_activities?.length && !selectedProfile.research_projects?.length && (
                <p className="text-slate-400">No co-curricular or research records logged yet.</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs print-card">
            <h3 className="text-sm font-semibold text-[#0f2744] mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#c9a227]" /> Career Outcomes, Mentoring &amp; Evidence
            </h3>
            <div className="space-y-2 text-xs">
              {(selectedProfile.career_outcomes || []).map((c: any) => (
                <div key={c.id} className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100">
                  <div className="font-semibold text-[#0f2744]">Outcome: {c.outcome_category} ({c.stage})</div>
                  <div className="text-slate-600">{c.organization_or_institution || c.higher_ed_applied || c.competitive_exam_prep || c.package_or_details}</div>
                </div>
              ))}
              {(selectedProfile.interventions || []).map((iv: any) => (
                <div key={iv.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-[#0f2744]">Mentoring ({iv.intervention_date}) — {iv.closure_status}</div>
                  <div className="text-slate-600">{iv.identified_issue} • Support: {iv.support_provided}</div>
                </div>
              ))}
              {(selectedProfile.evidence_files || []).map((ev: any) => (
                <div key={ev.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <span>{ev.title} ({ev.file_name})</span>
                  <a href={getDownloadUrl(`/api/evidence/${ev.id}/download`)} className="text-[#0f2744] underline font-medium no-print">
                    Download
                  </a>
                </div>
              ))}
              {!selectedProfile.career_outcomes?.length && !selectedProfile.interventions?.length && !selectedProfile.evidence_files?.length && (
                <p className="text-slate-400">No career outcome, mentoring, or evidence files attached yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Student ID (PRN), name, or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && loadStudents()}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={progFilter}
          onChange={e => setProgFilter(e.target.value)}
          className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
        >
          <option value="">All Programmes</option>
          {meta.programmes.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
        </select>
        <select
          value={cohortFilter}
          onChange={e => setCohortFilter(e.target.value)}
          className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
        >
          <option value="">All Cohorts</option>
          {meta.cohorts.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <button
          onClick={loadStudents}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
        >
          Search
        </button>
        <button
          onClick={openNewModal}
          className="px-4 py-2 text-sm rounded-lg bg-[#0f2744] hover:bg-[#1a3a5f] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Register Student
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <th className="py-3 px-4">Student ID</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Programme</th>
                <th className="py-3 px-4">Cohort</th>
                <th className="py-3 px-4">Year / Sem</th>
                <th className="py-3 px-4">CGPA</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">Loading students...</td></tr>
              ) : students.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">No students match your criteria.</td></tr>
              ) : students.map(st => (
                <tr key={st.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-[#0f2744]">
                    {st.student_code}
                    {st.is_demo === 1 && (
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">DEMO</span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-medium">{st.full_name}</td>
                  <td className="py-3 px-4 text-slate-600">{st.programme_code}</td>
                  <td className="py-3 px-4 text-slate-600">{st.admission_cohort}</td>
                  <td className="py-3 px-4 text-slate-600">{st.current_year} • Sem {st.current_semester}</td>
                  <td className="py-3 px-4 font-semibold">{st.latest_cgpa ?? '—'}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      st.status === 'Graduated' ? 'bg-emerald-100 text-emerald-800' :
                      st.status === 'Active' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {st.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      onClick={() => openProfile(st.id)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-[#0f2744]/10 text-[#0f2744] hover:bg-[#0f2744]/20 font-medium cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Profile
                    </button>
                    <button
                      onClick={() => setReportStudentId(st.id)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-[#f5ecd2] text-[#0f2744] hover:bg-[#c9a227]/30 font-medium cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Full Report
                    </button>
                    <button
                      onClick={() => setCvStudentId(st.id)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-medium cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" /> CV
                    </button>
                    <button
                      onClick={() => openEditModal(st)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Registration / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-lg font-bold text-[#0f2744]">
                {editingStudent ? 'Edit Student Record' : 'Register New Student'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {formError && <div className="mb-3 p-2.5 rounded bg-red-50 text-red-700 text-xs">{formError}</div>}
            <form onSubmit={handleSaveStudent} className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="text-xs font-semibold text-slate-600">Student ID / PRN *</label>
                <input
                  type="text"
                  value={form.student_code}
                  disabled={!!editingStudent}
                  onChange={e => setForm({ ...form, student_code: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Full Name *</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={e => setForm({ ...form, full_name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Programme *</label>
                <select
                  value={form.programme_id}
                  onChange={e => setForm({ ...form, programme_id: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {meta.programmes.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Admission Cohort *</label>
                <input
                  type="text"
                  value={form.admission_cohort}
                  onChange={e => setForm({ ...form, admission_cohort: e.target.value })}
                  placeholder="e.g. 2026-27"
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Current Year</label>
                <select
                  value={form.current_year}
                  onChange={e => setForm({ ...form, current_year: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {['11th', '12th', 'FY', 'SY', 'TY', 'PG1', 'PG2', 'Graduated', 'Discontinued', 'Transferred'].map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Current Semester</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={form.current_semester}
                  onChange={e => setForm({ ...form, current_semester: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Status</label>
                <select
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {['Active', 'Graduated', 'Repeating', 'Discontinued', 'Transferred'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">HSC / Entry %</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.hsc_percentage}
                  onChange={e => setForm({ ...form, hsc_percentage: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Gender</label>
                <select
                  value={form.gender}
                  onChange={e => setForm({ ...form, gender: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="col-span-2 flex justify-end gap-2 mt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white text-sm font-medium cursor-pointer">
                  {editingStudent ? 'Update Student' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
