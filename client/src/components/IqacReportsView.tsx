import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Printer, Download } from 'lucide-react';
import { apiFetch, getDownloadUrl } from '../api';
import type { FrameworkMeta } from '../types';
import { EntireProgressionReportView } from './EntireProgressionReportView';
import { StudentCvView } from './StudentCvView';

interface Props {
  meta: FrameworkMeta;
}

export const IqacReportsView: React.FC<Props> = ({ meta }) => {
  const [tab, setTab] = useState<'institutional' | 'individual' | 'cv'>('institutional');
  const [catalog, setCatalog] = useState<Array<{ id: string; title: string; dimension: string }>>([]);
  const [selectedId, setSelectedId] = useState('holistic-eight-dim');
  const [progFilter, setProgFilter] = useState('');
  const [cohortFilter, setCohortFilter] = useState('');
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    apiFetch('/api/reports/catalog').then(setCatalog);
  }, []);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (progFilter) qs.set('programme_id', progFilter);
    if (cohortFilter) qs.set('admission_cohort', cohortFilter);
    apiFetch(`/api/reports/${selectedId}?${qs.toString()}`).then(setReport);
  }, [selectedId, progFilter, cohortFilter]);

  const exportQs = new URLSearchParams();
  if (progFilter) exportQs.set('programme_id', progFilter);
  if (cohortFilter) exportQs.set('admission_cohort', cohortFilter);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 no-print">
        <button
          onClick={() => setTab('institutional')}
          className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'institutional' ? 'bg-[#0f2744] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Institutional IQAC Reports (18)
        </button>
        <button
          onClick={() => setTab('individual')}
          className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'individual' ? 'bg-[#0f2744] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Entire Student Progression Report (11th to PG)
        </button>
        <button
          onClick={() => setTab('cv')}
          className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'cv' ? 'bg-[#0f2744] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Student CV / Resume Generator
        </button>
      </div>

      {tab === 'individual' ? (
        <EntireProgressionReportView />
      ) : tab === 'cv' ? (
        <StudentCvView />
      ) : (
        <>
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3 no-print">
        <select
          value={selectedId}
          onChange={e => setSelectedId(e.target.value)}
          className="text-sm font-medium border border-slate-300 rounded-lg px-3 py-2 bg-white flex-1 min-w-[260px]"
        >
          {catalog.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
        </select>

        <select value={progFilter} onChange={e => setProgFilter(e.target.value)} className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white">
          <option value="">All Programmes</option>
          {meta.programmes.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
        </select>

        <select value={cohortFilter} onChange={e => setCohortFilter(e.target.value)} className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white">
          <option value="">All Cohorts</option>
          {meta.cohorts.map(c => <option key={c} value={c}>{c}</option>)}
        </select>

        <a
          href={getDownloadUrl(`/api/reports/${selectedId}/export?format=xlsx&${exportQs.toString()}`)}
          className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx)
        </a>
        <a
          href={getDownloadUrl(`/api/reports/${selectedId}/export?format=csv&${exportQs.toString()}`)}
          className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" /> CSV
        </a>
        <button
          onClick={() => window.print()}
          className="px-3 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Print / PDF
        </button>
      </div>

      {report && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5 print-card">
          <div className="border-b border-slate-200 pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#c9a227]">{report.institution}</p>
            <h2 className="text-xl font-bold text-[#0f2744] mt-1">{report.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{report.affiliation} • Generated: {new Date(report.generated_at).toLocaleString()}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Students Covered</div>
              <div className="text-lg font-bold text-[#0f2744] mt-0.5">{report.summary_metrics.total_students}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Assessment Coverage</div>
              <div className="text-lg font-bold text-[#0f2744] mt-0.5">{report.summary_metrics.assessment_coverage_pct}%</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Entry → Exit (Δ)</div>
              <div className="text-lg font-bold text-[#0f2744] mt-0.5">
                {report.summary_metrics.entry_score ?? '—'} → {report.summary_metrics.exit_score ?? '—'}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Supporting Evidence</div>
              <div className="text-lg font-bold text-[#0f2744] mt-0.5">{report.summary_metrics.supporting_evidence_count} Files</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  {report.columns.map((col: string) => <th key={col} className="py-2.5 px-3">{col}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.length === 0 ? (
                  <tr><td colSpan={report.columns.length} className="py-6 text-center text-slate-400">No records found for selected filters.</td></tr>
                ) : report.rows.map((row: any, idx: number) => (
                  <tr key={idx}>
                    {report.columns.map((col: string) => (
                      <td key={col} className="py-2 px-3">{row[col]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-semibold text-[#0f2744] mb-1">IQAC Interpretation</div>
              <p className="text-slate-600 leading-relaxed">{report.interpretation}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-amber-50/60 border border-amber-200">
              <div className="font-semibold text-[#0f2744] mb-1">Areas Requiring Institutional Improvement</div>
              <p className="text-slate-700 leading-relaxed">{report.areas_for_improvement}</p>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
