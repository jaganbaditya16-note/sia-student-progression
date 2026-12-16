import React, { useEffect, useState } from 'react';
import { Settings, Shield, Trash2, RefreshCw, Save, Plus } from 'lucide-react';
import { apiFetch } from '../api';
import type { FrameworkMeta } from '../types';

interface Props {
  meta: FrameworkMeta;
  onRefreshMeta: () => void;
}

export const AdministrationView: React.FC<Props> = ({ meta, onRefreshMeta }) => {
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [weightProgId, setWeightProgId] = useState<string>('');
  const [weightMsg, setWeightMsg] = useState('');
  const [weightErr, setWeightErr] = useState('');

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [demoMsg, setDemoMsg] = useState('');

  // Programme-specific parameter creation
  const [paramForm, setParamForm] = useState({
    dimension_code: 'B',
    programme_id: String(meta.programmes[0]?.id || ''),
    parameter_key: '',
    parameter_name: '',
  });
  const [paramMsg, setParamMsg] = useState('');

  useEffect(() => {
    const qs = weightProgId ? `?programme_id=${weightProgId}` : '';
    apiFetch<Record<string, number>>(`/api/meta/weights${qs}`).then(setWeights);
  }, [weightProgId]);

  useEffect(() => {
    apiFetch('/api/admin/audit-logs').then(setAuditLogs).catch(() => {});
    apiFetch('/api/auth/users').then(setUsers).catch(() => {});
  }, []);

  const totalWeight = Object.values(weights).reduce((s, v) => s + Number(v || 0), 0);

  const handleSaveWeights = async () => {
    setWeightMsg('');
    setWeightErr('');
    try {
      await apiFetch('/api/meta/weights', {
        method: 'PUT',
        body: JSON.stringify({
          programme_id: weightProgId ? Number(weightProgId) : null,
          weights,
        }),
      });
      setWeightMsg('Dimension weightages updated successfully.');
    } catch (err: any) {
      setWeightErr(err.message);
    }
  };

  const handleAddParam = async (e: React.FormEvent) => {
    e.preventDefault();
    setParamMsg('');
    await apiFetch('/api/meta/parameters', {
      method: 'POST',
      body: JSON.stringify({
        ...paramForm,
        programme_id: paramForm.programme_id ? Number(paramForm.programme_id) : null,
      }),
    });
    setParamMsg('Programme-specific parameter added.');
    setParamForm({ ...paramForm, parameter_key: '', parameter_name: '' });
  };

  const handleClearDemo = async () => {
    const res = await apiFetch('/api/admin/demo-data', { method: 'DELETE' });
    setDemoMsg(res.message);
    onRefreshMeta();
  };

  const handleSeedDemo = async () => {
    const res = await apiFetch('/api/admin/demo-data', { method: 'POST' });
    setDemoMsg(res.message);
    onRefreshMeta();
  };

  return (
    <div className="space-y-6">
      {/* Weightage Configuration */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#c9a227]" /> Eight-Dimension Weightage Configuration
            </h3>
            <p className="text-xs text-slate-500">Customise weights institution-wide or per programme. Total must equal 100%.</p>
          </div>
          <select value={weightProgId} onChange={e => setWeightProgId(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
            <option value="">Institution-wide Default</option>
            {meta.programmes.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
          </select>
        </div>

        {weightMsg && <div className="p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{weightMsg}</div>}
        {weightErr && <div className="p-2.5 rounded bg-rose-50 text-rose-800 text-xs">{weightErr}</div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {meta.dimensions.map(d => (
            <div key={d.code} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <label className="font-semibold text-[#0f2744] block mb-1">{d.code}. {d.short_name}</label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weights[d.code] ?? 0}
                  onChange={e => setWeights({ ...weights, [d.code]: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                />
                <span>%</span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className={`text-xs font-semibold ${Math.abs(totalWeight - 100) < 0.01 ? 'text-emerald-700' : 'text-rose-700'}`}>
            Total Weightage: {totalWeight}% (Must equal 100%)
          </span>
          <button onClick={handleSaveWeights} className="px-4 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <Save className="w-4 h-4" /> Save Weights
          </button>
        </div>
      </div>

      {/* Programme-Specific Parameter Builder */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-[#0f2744]">Add Programme-Specific Assessment Parameter</h3>
        <p className="text-xs text-slate-500">Configure discipline-specific competencies (e.g., Tally/GST for B.Com., Clinical/Lab tools, or Cloud DevOps for B.Sc. IT).</p>
        {paramMsg && <div className="p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{paramMsg}</div>}
        <form onSubmit={handleAddParam} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <select value={paramForm.dimension_code} onChange={e => setParamForm({ ...paramForm, dimension_code: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            {meta.dimensions.map(d => <option key={d.code} value={d.code}>Dim {d.code}: {d.short_name}</option>)}
          </select>
          <select value={paramForm.programme_id} onChange={e => setParamForm({ ...paramForm, programme_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">All Programmes</option>
            {meta.programmes.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
          </select>
          <input type="text" placeholder="Key (e.g. cloud_devops)" value={paramForm.parameter_key} onChange={e => setParamForm({ ...paramForm, parameter_key: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <input type="text" placeholder="Parameter Name" value={paramForm.parameter_name} onChange={e => setParamForm({ ...paramForm, parameter_name: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" required />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Parameter
          </button>
        </form>
      </div>

      {/* Demo Data & Users & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#c9a227]" /> Institutional Roles &amp; Demonstration Data
          </h3>
          {demoMsg && <div className="p-2.5 rounded bg-sky-50 text-sky-800 text-xs">{demoMsg}</div>}
          <div className="flex gap-2">
            <button onClick={handleClearDemo} className="px-3 py-2 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
              <Trash2 className="w-3.5 h-3.5" /> Clear Demonstration Data
            </button>
            <button onClick={handleSeedDemo} className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" /> Re-seed Demo Cohort
            </button>
          </div>
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2">User</th>
                  <th className="py-2">Role</th>
                  <th className="py-2">Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map(u => (
                  <tr key={u.id}>
                    <td className="py-2 font-medium">{u.full_name}</td>
                    <td className="py-2">{u.role}</td>
                    <td className="py-2 text-slate-500">{u.department_name || 'Institution-wide'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-base font-bold text-[#0f2744]">Recent Security &amp; Data Audit Logs</h3>
          <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
            {auditLogs.map(log => (
              <div key={log.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between gap-2">
                <div>
                  <span className="font-semibold text-[#0f2744]">{log.action}</span> • {log.entity_type}
                  <div className="text-slate-500">{log.username} ({log.role})</div>
                </div>
                <div className="text-[11px] text-slate-400 shrink-0">{log.created_at}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
