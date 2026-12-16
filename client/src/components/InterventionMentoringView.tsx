import React, { useEffect, useState } from 'react';
import { HeartHandshake, AlertTriangle, Plus, CheckCircle } from 'lucide-react';
import { apiFetch } from '../api';
import type { Student } from '../types';

export const InterventionMentoringView: React.FC = () => {
  const [flagged, setFlagged] = useState<any[]>([]);
  const [interventions, setInterventions] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [msg, setMsg] = useState('');

  const [form, setForm] = useState({
    student_id: '',
    intervention_date: new Date().toISOString().slice(0, 10),
    trigger_reason: 'Multiple active backlogs',
    identified_issue: '',
    support_provided: '',
    remedial_action: '',
    counselling_notes: '',
    follow_up_date: '',
    closure_status: 'Open',
  });

  const loadData = async () => {
    const [fl, iv, sts] = await Promise.all([
      apiFetch('/api/interventions/flagged'),
      apiFetch('/api/interventions'),
      apiFetch<Student[]>('/api/students'),
    ]);
    setFlagged(fl);
    setInterventions(iv);
    setStudents(sts);
    if (!form.student_id && sts.length) setForm(f => ({ ...f, student_id: String(sts[0].id) }));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/interventions', { method: 'POST', body: JSON.stringify(form) });
    setMsg('Mentoring intervention logged.');
    setForm({ ...form, identified_issue: '', support_provided: '', remedial_action: '', counselling_notes: '' });
    loadData();
  };

  const handleClose = async (id: number) => {
    await apiFetch(`/api/interventions/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ closure_status: 'Closed', improvement_observed: 'Verified improvement during mentor follow-up.' }),
    });
    loadData();
  };

  return (
    <div className="space-y-6">
      {/* Transparent Rule-Based Support Detection */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-base font-bold text-[#0f2744] mb-1 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#c9a227]" /> Students Identified for Academic &amp; Holistic Support ({flagged.length})
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Identified using transparent institutional rules (backlogs, declining SGPA, low holistic scores, or incomplete assessments) to provide timely mentoring — never for negative labelling.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {flagged.map(f => (
            <div key={f.student_id} className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 text-xs">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-bold text-[#0f2744]">{f.full_name}</div>
                  <div className="text-slate-500">{f.student_code} • {f.programme_code} ({f.current_year})</div>
                </div>
                <button
                  onClick={() => setForm({ ...form, student_id: String(f.student_id), trigger_reason: f.triggers[0] || 'Mentoring Support' })}
                  className="px-2 py-1 rounded bg-[#0f2744] text-white text-[11px] cursor-pointer"
                >
                  Log Support
                </button>
              </div>
              <ul className="mt-2 space-y-1 text-slate-700 list-disc list-inside">
                {f.triggers.map((t: string, i: number) => <li key={i}>{t}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Log Intervention Form */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-base font-bold text-[#0f2744] mb-3 flex items-center gap-2">
          <HeartHandshake className="w-4 h-4 text-[#c9a227]" /> Record Mentoring / Remedial Intervention
        </h3>
        {msg && <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{msg}</div>}
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select value={form.student_id} onChange={e => setForm({ ...form, student_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {students.map(s => <option key={s.id} value={s.id}>{s.student_code} — {s.full_name}</option>)}
          </select>
          <input type="date" value={form.intervention_date} onChange={e => setForm({ ...form, intervention_date: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <input type="text" placeholder="Trigger Reason" value={form.trigger_reason} onChange={e => setForm({ ...form, trigger_reason: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <input type="text" placeholder="Identified Learning / Personal Need *" value={form.identified_issue} onChange={e => setForm({ ...form, identified_issue: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <input type="text" placeholder="Support Provided" value={form.support_provided} onChange={e => setForm({ ...form, support_provided: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="text" placeholder="Remedial Action" value={form.remedial_action} onChange={e => setForm({ ...form, remedial_action: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
          <input type="text" placeholder="Counselling / Mentoring Notes" value={form.counselling_notes} onChange={e => setForm({ ...form, counselling_notes: e.target.value })} className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg" />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Save Intervention
          </button>
        </form>
      </div>

      {/* Interventions History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Student</th>
              <th className="py-2.5 px-3">Trigger &amp; Issue</th>
              <th className="py-2.5 px-3">Support &amp; Remedial Action</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {interventions.map(iv => (
              <tr key={iv.id}>
                <td className="py-2.5 px-3">{iv.intervention_date}</td>
                <td className="py-2.5 px-3 font-medium text-[#0f2744]">{iv.student_code} • {iv.full_name}</td>
                <td className="py-2.5 px-3">
                  <div className="font-semibold">{iv.trigger_reason}</div>
                  <div className="text-slate-500">{iv.identified_issue}</div>
                </td>
                <td className="py-2.5 px-3">{iv.support_provided || '—'} {iv.remedial_action ? `• ${iv.remedial_action}` : ''}</td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-full font-medium ${iv.closure_status === 'Closed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {iv.closure_status}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  {iv.closure_status !== 'Closed' && (
                    <button onClick={() => handleClose(iv.id)} className="inline-flex items-center gap-1 text-emerald-700 hover:underline cursor-pointer">
                      <CheckCircle className="w-3.5 h-3.5" /> Mark Closed
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
