import React, { useEffect, useState } from 'react';
import { Users, CalendarCheck, BookOpen, Award, Plus, Edit2, X, Clock } from 'lucide-react';
import { apiFetch } from '../api';
import type { FrameworkMeta, User } from '../types';

interface Props {
  user: User;
  meta: FrameworkMeta;
}

export const DepartmentMentorsView: React.FC<Props> = ({ user, meta }) => {
  const [faculty, setFaculty] = useState<any[]>([]);
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [msg, setMsg] = useState('');

  const isSpectator = user.role === 'IQAC Coordinator' || user.role === 'Principal';
  const canEdit = user.role === 'HOD / Department Coordinator' || user.role === 'Administrator';

  const [form, setForm] = useState({
    department_id: String(user.department_id || meta.departments[0]?.id || ''),
    employee_code: '',
    full_name: '',
    designation: 'Assistant Professor',
    qualification: '',
    specialization: '',
    working_days: '180',
    days_present: '172',
    leaves_taken: '4',
    pending_leave_requests: '0',
    leave_type_summary: 'CL: 2, ML: 1, EL: 1',
    assigned_mentees_count: '16',
    mentor_meetings_conducted: '6',
    lectures_planned: '120',
    lectures_taken: '114',
    syllabus_completion_pct: '95',
    research_papers_count: '2',
    fdp_attended_count: '2',
    status: 'Active',
    remarks: '',
  });

  const loadFaculty = async () => {
    setLoading(true);
    try {
      const qs = deptFilter ? `?department_id=${deptFilter}` : '';
      const rows = await apiFetch<any[]>(`/api/faculty${qs}`);
      setFaculty(rows);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFaculty();
  }, [deptFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      department_id: String(user.department_id || meta.departments[0]?.id || ''),
      employee_code: '',
      full_name: '',
      designation: 'Assistant Professor',
      qualification: '',
      specialization: '',
      working_days: '180',
      days_present: '172',
      leaves_taken: '4',
      pending_leave_requests: '0',
      leave_type_summary: 'CL: 2, ML: 1',
      assigned_mentees_count: '16',
      mentor_meetings_conducted: '6',
      lectures_planned: '120',
      lectures_taken: '114',
      syllabus_completion_pct: '95',
      research_papers_count: '2',
      fdp_attended_count: '2',
      status: 'Active',
      remarks: '',
    });
    setShowModal(true);
  };

  const openEdit = (f: any) => {
    setEditing(f);
    setForm({
      department_id: String(f.department_id),
      employee_code: f.employee_code,
      full_name: f.full_name,
      designation: f.designation,
      qualification: f.qualification || '',
      specialization: f.specialization || '',
      working_days: String(f.working_days),
      days_present: String(f.days_present),
      leaves_taken: String(f.leaves_taken),
      pending_leave_requests: String(f.pending_leave_requests),
      leave_type_summary: f.leave_type_summary || '',
      assigned_mentees_count: String(f.assigned_mentees_count),
      mentor_meetings_conducted: String(f.mentor_meetings_conducted),
      lectures_planned: String(f.lectures_planned),
      lectures_taken: String(f.lectures_taken),
      syllabus_completion_pct: String(f.syllabus_completion_pct),
      research_papers_count: String(f.research_papers_count),
      fdp_attended_count: String(f.fdp_attended_count),
      status: f.status,
      remarks: f.remarks || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await apiFetch(`/api/faculty/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
      setMsg(`Updated record for ${form.full_name}.`);
    } else {
      await apiFetch('/api/faculty', { method: 'POST', body: JSON.stringify(form) });
      setMsg(`Added mentor ${form.full_name}.`);
    }
    setShowModal(false);
    loadFaculty();
  };

  const avgAttendance = faculty.length
    ? Math.round((faculty.reduce((s, f) => s + (f.attendance_pct || 0), 0) / faculty.length) * 10) / 10
    : 0;
  const totalPendingLeaves = faculty.reduce((s, f) => s + (f.pending_leave_requests || 0), 0);
  const avgSyllabus = faculty.length
    ? Math.round((faculty.reduce((s, f) => s + (f.syllabus_completion_pct || 0), 0) / faculty.length) * 10) / 10
    : 0;
  const totalMentees = faculty.reduce((s, f) => s + (f.assigned_mentees_count || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#0f2744]">Department Faculty &amp; Mentors Overview</h3>
          <p className="text-xs text-slate-500">
            Tracks mentor attendance, working days, leave balance, mentee load, syllabus completion, and NAAC FDP/research metrics.
            {isSpectator && ' (View-Only Spectator Mode)'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {user.role !== 'HOD / Department Coordinator' && (
            <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
              <option value="">All Departments</option>
              {meta.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          )}
          {canEdit && (
            <button onClick={openAdd} className="px-4 py-2 rounded-lg bg-[#0f2744] hover:bg-[#1a3a5f] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" /> Add Department Mentor
            </button>
          )}
        </div>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{msg}</div>}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex justify-between text-xs text-slate-500">Department Mentors <Users className="w-4 h-4 text-[#0f2744]" /></div>
          <div className="text-2xl font-bold text-[#0f2744] mt-1">{faculty.length}</div>
          <div className="text-xs text-slate-500 mt-0.5">{totalMentees} assigned student mentees</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex justify-between text-xs text-slate-500">Avg Faculty Attendance <CalendarCheck className="w-4 h-4 text-emerald-600" /></div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{avgAttendance}%</div>
          <div className="text-xs text-slate-500 mt-0.5">Across academic working days</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex justify-between text-xs text-slate-500">Pending Leave Requests <Clock className="w-4 h-4 text-amber-600" /></div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{totalPendingLeaves}</div>
          <div className="text-xs text-slate-500 mt-0.5">Awaiting HOD review</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex justify-between text-xs text-slate-500">Avg Syllabus Completion <BookOpen className="w-4 h-4 text-[#c9a227]" /></div>
          <div className="text-2xl font-bold text-[#0f2744] mt-1">{avgSyllabus}%</div>
          <div className="text-xs text-slate-500 mt-0.5">Lectures &amp; mentoring tracker</div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-3 px-3">Mentor / Faculty</th>
                <th className="py-3 px-3">Dept</th>
                <th className="py-3 px-3 text-right">Working / Present</th>
                <th className="py-3 px-3 text-right">Leaves (Pending)</th>
                <th className="py-3 px-3 text-right">Mentees / Meetings</th>
                <th className="py-3 px-3 text-right">Syllabus %</th>
                <th className="py-3 px-3 text-right">NAAC (Papers/FDP)</th>
                <th className="py-3 px-3">Status</th>
                {canEdit && <th className="py-3 px-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">Loading faculty records...</td></tr>
              ) : faculty.map(f => (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-[#0f2744]">{f.full_name}</div>
                    <div className="text-[11px] text-slate-500">{f.employee_code} • {f.designation} • {f.qualification}</div>
                  </td>
                  <td className="py-2.5 px-3 font-medium">{f.department_code}</td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="font-semibold">{f.days_present} / {f.working_days}</div>
                    <div className="text-[11px] text-emerald-700 font-medium">{f.attendance_pct}%</div>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="font-semibold">{f.leaves_taken} {f.pending_leave_requests > 0 && <span className="text-rose-600">({f.pending_leave_requests} pending)</span>}</div>
                    <div className="text-[10px] text-slate-500">{f.leave_type_summary}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {f.assigned_mentees_count} mentees<br />
                    <span className="text-[10px] text-slate-500">{f.mentor_meetings_conducted} meetings</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold">
                    {f.syllabus_completion_pct}%<br />
                    <span className="text-[10px] text-slate-500 font-normal">{f.lectures_taken}/{f.lectures_planned} lec</span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <span className="inline-flex items-center gap-1"><Award className="w-3 h-3 text-[#c9a227]" /> {f.research_papers_count} / {f.fdp_attended_count}</span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full font-medium ${
                      f.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {f.status}
                    </span>
                  </td>
                  {canEdit && (
                    <td className="py-2.5 px-3 text-right">
                      <button onClick={() => openEdit(f)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer">
                        <Edit2 className="w-3.5 h-3.5" /> Update
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Update Mentor Modal */}
      {showModal && canEdit && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-[#0f2744]">
                {editing ? `Update Mentor Record — ${editing.full_name}` : 'Add Department Mentor / Faculty'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-2 gap-3 text-xs">
              {!editing && (
                <>
                  <div>
                    <label className="font-semibold text-slate-600">Employee Code *</label>
                    <input type="text" value={form.employee_code} onChange={e => setForm({ ...form, employee_code: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" required />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Full Name *</label>
                    <input type="text" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" required />
                  </div>
                </>
              )}
              <div>
                <label className="font-semibold text-slate-600">Working Days</label>
                <input type="number" value={form.working_days} onChange={e => setForm({ ...form, working_days: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Days Present</label>
                <input type="number" value={form.days_present} onChange={e => setForm({ ...form, days_present: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Leaves Taken</label>
                <input type="number" value={form.leaves_taken} onChange={e => setForm({ ...form, leaves_taken: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Pending Leave Requests</label>
                <input type="number" value={form.pending_leave_requests} onChange={e => setForm({ ...form, pending_leave_requests: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Leave Breakdown</label>
                <input type="text" value={form.leave_type_summary} onChange={e => setForm({ ...form, leave_type_summary: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Syllabus Completion %</label>
                <input type="number" step="0.5" value={form.syllabus_completion_pct} onChange={e => setForm({ ...form, syllabus_completion_pct: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Assigned Mentees</label>
                <input type="number" value={form.assigned_mentees_count} onChange={e => setForm({ ...form, assigned_mentees_count: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Status</label>
                <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="w-full mt-1 px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  <option>Active</option><option>On Leave</option><option>Deputation</option>
                </select>
              </div>
              <div className="col-span-2 flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium cursor-pointer">Save Mentor Record</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
