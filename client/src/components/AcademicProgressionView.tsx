import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiFetch } from '../api';
import type { FrameworkMeta, Student } from '../types';

interface Props {
  meta: FrameworkMeta;
}

export const AcademicProgressionView: React.FC<Props> = ({ meta }) => {
  const [records, setRecords] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [cohortFilter, setCohortFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    student_id: '',
    academic_year: '2026-27',
    year_of_study: 'FY',
    semester: '1',
    sgpa: '',
    cgpa: '',
    credits_earned: '20',
    credits_required: '20',
    result_status: 'Pass',
    promotion_status: 'Promoted',
    backlog_count: '0',
    backlogs_cleared: '0',
    graduation_status: 'Not Graduated',
    completion_year: '',
    remarks: '',
  });

  const loadData = async () => {
    const qs = cohortFilter ? `?admission_cohort=${encodeURIComponent(cohortFilter)}` : '';
    const [recs, sts] = await Promise.all([
      apiFetch(`/api/progression${qs}`),
      apiFetch<Student[]>('/api/students'),
    ]);
    setRecords(recs);
    setStudents(sts);
    if (!form.student_id && sts.length) {
      setForm(f => ({ ...f, student_id: String(sts[0].id) }));
    }
  };

  useEffect(() => {
    loadData();
  }, [cohortFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/progression', { method: 'POST', body: JSON.stringify(form) });
    setShowModal(false);
    await loadData();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0f2744]">Historical Cohort &amp; Academic Progression (Dimension A)</h3>
          <p className="text-xs text-slate-500">Traceable semester-by-semester progression across FY → SY → TY / PG1 → PG2, ATKT &amp; credit completion</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={cohortFilter}
            onChange={e => setCohortFilter(e.target.value)}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="">All Cohorts</option>
            {meta.cohorts.map(c => <option key={c} value={c}>Cohort {c}</option>)}
          </select>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 rounded-lg bg-[#0f2744] hover:bg-[#1a3a5f] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Record Semester Progression
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <th className="py-3 px-3">Student ID</th>
                <th className="py-3 px-3">Name</th>
                <th className="py-3 px-3">Cohort</th>
                <th className="py-3 px-3">Academic Year</th>
                <th className="py-3 px-3">Year / Sem</th>
                <th className="py-3 px-3 text-right">SGPA</th>
                <th className="py-3 px-3 text-right">CGPA</th>
                <th className="py-3 px-3 text-right">Credits</th>
                <th className="py-3 px-3">Result</th>
                <th className="py-3 px-3">Promotion</th>
                <th className="py-3 px-3 text-right">Backlogs (Cleared)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-semibold text-[#0f2744]">{r.student_code}</td>
                  <td className="py-2.5 px-3 font-medium">{r.full_name}</td>
                  <td className="py-2.5 px-3">{r.admission_cohort}</td>
                  <td className="py-2.5 px-3">{r.academic_year}</td>
                  <td className="py-2.5 px-3">{r.year_of_study} • Sem {r.semester}</td>
                  <td className="py-2.5 px-3 text-right font-semibold">{r.sgpa ?? '—'}</td>
                  <td className="py-2.5 px-3 text-right font-semibold">{r.cgpa ?? '—'}</td>
                  <td className="py-2.5 px-3 text-right">{r.credits_earned}/{r.credits_required}</td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full font-medium ${
                      r.result_status === 'Pass' ? 'bg-emerald-100 text-emerald-800' :
                      r.result_status === 'ATKT' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {r.result_status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">{r.promotion_status}</td>
                  <td className="py-2.5 px-3 text-right">{r.backlog_count} ({r.backlogs_cleared})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-lg font-bold text-[#0f2744]">Record Semester Academic Progression</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-600">Student</label>
                <select value={form.student_id} onChange={e => setForm({ ...form, student_id: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name} ({s.programme_code})</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Academic Year</label>
                <input type="text" value={form.academic_year} onChange={e => setForm({ ...form, academic_year: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" required />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Year of Study</label>
                <select value={form.year_of_study} onChange={e => setForm({ ...form, year_of_study: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {['11th', '12th', 'FY', 'SY', 'TY', 'PG1', 'PG2'].map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Semester</label>
                <input type="number" min={1} max={6} value={form.semester} onChange={e => setForm({ ...form, semester: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" required />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">SGPA</label>
                <input type="number" step="0.01" min={0} max={10} value={form.sgpa} onChange={e => setForm({ ...form, sgpa: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">CGPA</label>
                <input type="number" step="0.01" min={0} max={10} value={form.cgpa} onChange={e => setForm({ ...form, cgpa: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Result Status</label>
                <select value={form.result_status} onChange={e => setForm({ ...form, result_status: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {['Pass', 'ATKT', 'Fail', 'Pending'].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Promotion Status</label>
                <select value={form.promotion_status} onChange={e => setForm({ ...form, promotion_status: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {['Promoted', 'Promoted with ATKT', 'Repeated', 'Graduated', 'Discontinued', 'Transferred', 'In Progress'].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Active Backlogs</label>
                <input type="number" min={0} value={form.backlog_count} onChange={e => setForm({ ...form, backlog_count: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Backlogs Cleared</label>
                <input type="number" min={0} value={form.backlogs_cleared} onChange={e => setForm({ ...form, backlogs_cleared: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Credits Earned</label>
                <input type="number" min={0} value={form.credits_earned} onChange={e => setForm({ ...form, credits_earned: e.target.value })} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="col-span-2 flex justify-end gap-2 mt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white text-sm font-medium cursor-pointer">Save Progression</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
