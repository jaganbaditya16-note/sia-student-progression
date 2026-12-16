import React, { useEffect, useState } from 'react';
import { Upload, Download, DatabaseBackup, CheckCircle2, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { apiFetch, getDownloadUrl } from '../api';

export const ImportExportView: React.FC = () => {
  const [importType, setImportType] = useState<'students' | 'progression'>('students');
  const [file, setFile] = useState<File | null>(null);
  const [previewData, setPreviewData] = useState<any>(null);
  const [commitResult, setCommitResult] = useState<any>(null);
  const [restoreMsg, setRestoreMsg] = useState('');
  const [csvCatalog, setCsvCatalog] = useState<any[]>([]);
  const [syncMsg, setSyncMsg] = useState('');

  const loadCsvCatalog = async () => {
    const data = await apiFetch<any[]>('/api/csv/catalog').catch(() => []);
    setCsvCatalog(data);
  };

  useEffect(() => {
    loadCsvCatalog();
  }, []);

  const handleSyncCsv = async () => {
    await apiFetch('/api/csv/sync', { method: 'POST' });
    setSyncMsg('All 10 CSV files in server/csv_records/ synced with latest database records.');
    loadCsvCatalog();
  };

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setCommitResult(null);
    const fd = new FormData();
    fd.append('import_type', importType);
    fd.append('file', file);
    const res = await apiFetch('/api/import/preview', { method: 'POST', body: fd });
    setPreviewData(res);
  };

  const handleCommit = async () => {
    if (!previewData?.rows) return;
    const res = await apiFetch('/api/import/commit', {
      method: 'POST',
      body: JSON.stringify({ import_type: importType, rows: previewData.rows }),
    });
    setCommitResult(res);
    setPreviewData(null);
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const json = JSON.parse(text);
    const res = await apiFetch('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(json),
    });
    setRestoreMsg(`Institutional backup restored (${res.restored_students} student records).`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#0f2744]">Bulk CSV / Excel (.xlsx) Import</h3>
          <p className="text-xs text-slate-500">
            Supports preview, duplicate student detection, field validation, and error reporting before committing.
            Expected columns for students: <code>student_code, full_name, programme_code, admission_cohort, current_year, current_semester, hsc_percentage</code>.
          </p>
        </div>

        <form onSubmit={handlePreview} className="flex flex-wrap items-center gap-3 text-xs">
          <select value={importType} onChange={e => setImportType(e.target.value as any)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="students">Student Master Records</option>
            <option value="progression">Semester Academic Progression</option>
          </select>
          <input type="file" accept=".csv,.xlsx,.xls" onChange={e => setFile(e.target.files?.[0] || null)} className="px-3 py-1.5 border border-slate-300 rounded-lg bg-slate-50" required />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0f2744] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" /> Preview &amp; Validate
          </button>
        </form>

        {commitResult && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            <CheckCircle2 className="w-4 h-4 inline mr-1.5" />
            Import completed: <strong>{commitResult.inserted}</strong> inserted/updated, <strong>{commitResult.skipped}</strong> skipped.
            {commitResult.errors?.length > 0 && (
              <div className="mt-1 text-rose-700">{commitResult.errors.slice(0, 5).join(' | ')}</div>
            )}
          </div>
        )}

        {previewData && (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs">
              <span>
                Total Rows: <strong>{previewData.total_rows}</strong> • Valid: <strong className="text-emerald-700">{previewData.valid_count}</strong> • Issues: <strong className="text-rose-700">{previewData.error_count}</strong>
              </span>
              <button onClick={handleCommit} className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer">
                Commit Valid Records
              </button>
            </div>
            <div className="overflow-x-auto max-h-64 border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3">Row</th>
                    <th className="py-2 px-3">Validation</th>
                    <th className="py-2 px-3">Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.preview.map((p: any) => (
                    <tr key={p.row}>
                      <td className="py-1.5 px-3">{p.row}</td>
                      <td className="py-1.5 px-3">
                        <span className={`px-2 py-0.5 rounded font-medium ${p.status === 'Valid' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                          {p.status} {p.issue ? `(${p.issue})` : ''}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 font-mono text-[11px]">{JSON.stringify(p.data)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Institutional Backup & Restore */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
          <DatabaseBackup className="w-4 h-4 text-[#c9a227]" /> Institutional Backup &amp; Restore
        </h3>
        <p className="text-xs text-slate-500">
          Export a complete JSON snapshot of all students, historical progression, 8-dimension assessments, projects, outcomes, and mentoring logs, or restore from a previous backup.
        </p>
        {restoreMsg && <div className="p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{restoreMsg}</div>}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <a
            href={getDownloadUrl('/api/backup/export')}
            className="px-4 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Download Full Institutional Backup (.json)
          </a>
          <label className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium cursor-pointer">
            Restore from Backup JSON
            <input type="file" accept=".json" onChange={handleRestore} className="hidden" />
          </label>
        </div>
      </div>

      {/* Maintained Live CSV File Records */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#c9a227]" /> Maintained CSV File Records (<code>server/csv_records/</code>)
            </h3>
            <p className="text-xs text-slate-500">
              Automatically synchronized with every database create/update/import. Download any live CSV dataset or blank import template.
            </p>
          </div>
          <button
            onClick={handleSyncCsv}
            className="px-3 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync All CSVs Now
          </button>
        </div>

        {syncMsg && <div className="p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{syncMsg}</div>}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2.5 px-3">CSV File</th>
                <th className="py-2.5 px-3">Dataset</th>
                <th className="py-2.5 px-3">Columns / Fields</th>
                <th className="py-2.5 px-3 text-right">Rows</th>
                <th className="py-2.5 px-3 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {csvCatalog.map(c => (
                <tr key={c.key} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#0f2744]">{c.filename}</td>
                  <td className="py-2.5 px-3 font-medium">{c.label}</td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-500 max-w-md">{c.fields.join(', ')}</td>
                  <td className="py-2.5 px-3 text-right font-semibold">{c.row_count}</td>
                  <td className="py-2.5 px-3 text-right space-x-2 whitespace-nowrap">
                    <a
                      href={getDownloadUrl(`/api/csv/download/${c.key}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0f2744]/10 text-[#0f2744] hover:bg-[#0f2744]/20 font-medium"
                    >
                      <Download className="w-3 h-3" /> CSV
                    </a>
                    <a
                      href={getDownloadUrl(`/api/csv/template/${c.key}`)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"
                    >
                      Template
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
